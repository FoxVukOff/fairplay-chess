'use strict';

const assert = require('node:assert/strict');
const Chess = require('../engine.js');
const FairPlay = require('../fairplay.js');

function moveNamed(state, from, to) {
  const fromSquare = from.charCodeAt(0) - 97 + (Number(from[1]) - 1) * 8;
  const toSquare = to.charCodeAt(0) - 97 + (Number(to[1]) - 1) * 8;
  return Chess.getLegalMoves(state).find(move => move.from === fromSquare && move.to === toSquare);
}

function applyWithHistory(state, move) {
  const next = Chess.makeMove(state, move);
  next.positionCounts = Object.assign({}, state.positionCounts || {});
  const key = Chess.positionKey(next);
  next.positionCounts[key] = (next.positionCounts[key] || 0) + 1;
  return next;
}

(function testReplayChecksLegalMovesMetadataAndFullPositionHistory() {
  const initial = Chess.createGame();
  const move = moveNamed(initial, 'e2', 'e4');
  const finalState = applyWithHistory(initial, move);
  const record = {
    san: 'e4', color: 'w', from: move.from, to: move.to, capture: false,
    promotion: null, castle: null
  };
  const result = FairPlay.auditMoveLog(Chess, [record], finalState, () => 'e4');
  assert.equal(result.ok, true);
  assert.equal(result.plies, 1);
  assert.match(result.message, /история повторений совпадают/);

  const badCapture = Object.assign({}, record, { capture: true });
  const metadataMismatch = FairPlay.auditMoveLog(Chess, [badCapture], finalState, () => 'e4');
  assert.equal(metadataMismatch.ok, false);
  assert.equal(metadataMismatch.issue, 'capture-metadata');

  const badHistory = Object.assign({}, finalState, { positionCounts: {} });
  const historyMismatch = FairPlay.auditMoveLog(Chess, [record], badHistory, () => 'e4');
  assert.equal(historyMismatch.ok, false);
  assert.equal(historyMismatch.issue, 'repetition-history-mismatch');
})();

(function testReplayHandlesCastlingAndFullMoveHistory() {
  let state = Chess.createGame();
  const records = [];
  const sequence = [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'e2'], ['g8', 'f6'], ['e1', 'g1']];
  for (const [from, to] of sequence) {
    const move = moveNamed(state, from, to);
    assert.ok(move, `expected legal move ${from}-${to}`);
    records.push({
      color: state.side, from: move.from, to: move.to,
      capture: Boolean(state.board[move.to] || move.enPassant),
      promotion: move.promotion || null, castle: move.castle || null
    });
    state = applyWithHistory(state, move);
  }
  assert.equal(FairPlay.auditMoveLog(Chess, records, state).ok, true, 'full replay accepts legal castling history');
  const tampered = records.map(record => Object.assign({}, record));
  tampered[tampered.length - 1].castle = 'Q';
  assert.equal(FairPlay.auditMoveLog(Chess, tampered, state).issue, 'castle-metadata');
})();

(function testLocalGameHistoryRoundTripAndReviewUpdate() {
  const data = new Map();
  const storage = {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
  const record = {
    id: 'local-game-1', playedAt: '2026-12-09T12:00:00.000Z', result: 'win', reason: 'mate',
    level: 3, userColor: 'w', moves: [
      { color: 'w', san: 'e4', from: 12, to: 28, capture: false, review: null },
      { color: 'b', san: 'e5', from: 52, to: 36, capture: false, review: null }
    ]
  };
  let history = FairPlay.appendHistory([], record);
  history = FairPlay.updateHistoryReview(history, record.id, 0, {
    ok: true, complete: true, forced: false, legalMoveCount: 20, comparedMoveCount: 20,
    rank: 1, lossCp: 12, depth: 3, analysisVersion: FairPlay.ANALYSIS_VERSION,
    positionFingerprint: '0000000000000001'
  });
  FairPlay.saveHistory(storage, history);
  const loaded = FairPlay.loadHistory(storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].moves[0].review.lossCp, 12);
  assert.equal(loaded[0].moves[0].review.analysisVersion, FairPlay.ANALYSIS_VERSION);
  assert.equal(loaded[0].moves[0].review.positionFingerprint, '0000000000000001');
  assert.equal(FairPlay.removeHistoryGame(loaded, record.id).length, 0);
})();

(function testLocalPatternSignalNeedsIndependentGamesAndMeaningfulPositions() {
  function generatedGame(id, humanMoves, spread = 250, lossCp = 0, fingerprintStart = 0) {
    const moves = [];
    for (let index = 0; index < humanMoves; index++) {
      moves.push({
        color: 'w', san: 'Nf3', from: 1, to: 18, capture: false,
        review: { ok: true, complete: true, forced: false, legalMoveCount: 20,
          comparedMoveCount: 20, rank: 1, lossCp, scoreSpreadCp: spread, depth: 3,
          analysisVersion: FairPlay.ANALYSIS_VERSION,
          positionFingerprint: (fingerprintStart + index).toString(16).padStart(16, '0') }
      });
      moves.push({ color: 'b', san: 'Nf6', from: 57, to: 42, capture: false, review: null });
    }
    return { id, playedAt: '2026-12-09T12:00:00.000Z', result: 'draw', reason: 'repetition', level: 3, userColor: 'w', moves };
  }
  const enough = Array.from({ length: 5 }, (_, index) => generatedGame(`signal-${index}`, 12, 250, 0, index * 100));
  const signal = FairPlay.summarizeLocalHistory(enough);
  assert.equal(signal.analyzedGames, 5);
  assert.equal(signal.comparableMoves, 60);
  assert.equal(signal.sampleMoves, 60);
  assert.equal(signal.topRate, 100);
  assert.equal(signal.patternSignal, true, 'high engine alignment across multiple games requests review');
  assert.equal(FairPlay.summarizeLocalHistory(enough.slice(0, 4)).patternSignal, false,
    'a small number of games cannot trigger the local pattern signal');
  assert.equal(FairPlay.summarizeLocalHistory(Array.from({ length: 5 }, (_, i) => generatedGame(`small-${i}`, 11, 250, 0, 1_000 + i * 100))).patternSignal, false,
    'too few comparable positions cannot trigger the local pattern signal');
  const lowSpread = FairPlay.summarizeLocalHistory(Array.from({ length: 5 }, (_, i) => generatedGame(`flat-${i}`, 12, 99, 0, 2_000 + i * 100)));
  assert.equal(lowSpread.comparableMoves, 0, 'positions without a meaningful evaluation spread are excluded');
  assert.equal(lowSpread.patternSignal, false);
  assert.equal(FairPlay.summarizeLocalHistory(Array.from({ length: 4 }, (_, i) => generatedGame(`four-${i}`, 15, 250, 0, 3_000 + i * 100))).enoughSample, false,
    'a high match rate in fewer than five games is not enough');

  const repeatedPosition = Array.from({ length: 5 }, (_, index) => generatedGame(`repeat-${index}`, 12, 250, 0, 4_000));
  const deduplicated = FairPlay.summarizeLocalHistory(repeatedPosition);
  assert.equal(deduplicated.comparableMoves, 12, 'the same decision contexts are counted once across games');
  assert.equal(deduplicated.duplicateMoves, 48);
  assert.equal(deduplicated.qualifyingGames, 1, 'repeated openings do not make several independent qualifying games');
  assert.equal(deduplicated.patternSignal, false);

  const uneven = [generatedGame('long-game', 100, 250, 100, 10_000)];
  for (let index = 0; index < 4; index++) {
    uneven.push(generatedGame(`short-${index}`, 15, 250, 0, 11_000 + index * 100));
  }
  const balanced = FairPlay.summarizeLocalHistory(uneven);
  assert.equal(balanced.sampleMoves, 160);
  assert.equal(balanced.topRate, 80, 'each qualifying game contributes equally instead of long games dominating');
  assert.equal(balanced.averageGapCp, 20);
  assert.equal(balanced.patternSignal, true);

  const legacy = generatedGame('legacy-review', 12);
  legacy.moves.forEach(move => {
    if (move.review) {
      move.review.analysisVersion = 1;
      move.review.positionFingerprint = null;
    }
  });
  const stale = FairPlay.summarizeLocalHistory([legacy]);
  assert.equal(stale.pendingMoves, 12, 'old or un-fingerprinted analyses are queued for recalculation');
  assert.equal(stale.comparableMoves, 0);

  const fingerprint = FairPlay.positionFingerprint('board|side|repetition-context');
  assert.match(fingerprint, /^[0-9a-f]{16}$/);
  assert.equal(FairPlay.positionFingerprint('board|side|repetition-context'), fingerprint);
  assert.notEqual(FairPlay.positionFingerprint('another-position'), fingerprint);
})();

(function testReplayRejectsIllegalAndWrongSideMoves() {
  const initial = Chess.createGame();
  const impossible = { color: 'w', from: 12, to: 36, promotion: null };
  const illegal = FairPlay.auditMoveLog(Chess, [impossible], initial);
  assert.equal(illegal.ok, false);
  assert.equal(illegal.issue, 'illegal-move');

  const wrongSide = FairPlay.auditMoveLog(Chess, [{ color: 'b', from: 12, to: 28 }], initial);
  assert.equal(wrongSide.ok, false);
  assert.equal(wrongSide.issue, 'wrong-side');
})();

console.log('Fair Play checks passed: bounded move comparisons, multi-game signal thresholds, local history, and move-log replay.');
