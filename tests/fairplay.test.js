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

(function testMoveQualityLabelsAreTrainingOnly() {
  assert.equal(FairPlay.classifyMoveReview({ ok: true, complete: true, lossCp: 12 }).key, 'top');
  assert.equal(FairPlay.classifyMoveReview({ ok: true, complete: true, lossCp: 65 }).key, 'near');
  assert.equal(FairPlay.classifyMoveReview({ ok: true, complete: true, lossCp: 150 }).key, 'review');
  assert.equal(FairPlay.classifyMoveReview({ ok: true, complete: true, lossCp: 350 }).key, 'wide');
  assert.equal(FairPlay.classifyMoveReview({ ok: true, forced: true, legalMoveCount: 1 }).key, 'forced');
  assert.equal(FairPlay.classifyMoveReview({ ok: true, complete: false, lossCp: null }).key, 'partial');
})();

(function testSummaryExcludesForcedAndPartialMovesFromComparativeMetrics() {
  const summary = FairPlay.summarizeReviews([
    { ok: true, complete: true, forced: false, legalMoveCount: 12, lossCp: 0 },
    { ok: true, complete: true, forced: false, legalMoveCount: 20, lossCp: 60 },
    { ok: true, complete: true, forced: false, legalMoveCount: 8, lossCp: 120 },
    { ok: true, complete: true, forced: true, legalMoveCount: 1, lossCp: 0 },
    { ok: true, complete: false, forced: false, legalMoveCount: 30, lossCp: null }
  ], 7);
  assert.equal(summary.totalPlayerMoves, 7);
  assert.equal(summary.received, 5);
  assert.equal(summary.coverage, 71);
  assert.equal(summary.completeComparisons, 3);
  assert.equal(summary.forced, 1);
  assert.equal(summary.partial, 1);
  assert.equal(summary.averageGapCp, 60);
  assert.equal(summary.closeRate, 67);
})();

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

console.log('Fair Play Lab checks passed: training labels, summary, and full move-log replay.');
