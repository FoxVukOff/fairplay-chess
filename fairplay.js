(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FairPlayLab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Descriptive cutoffs for local engine comparisons. They are not calibrated
  // probabilities and cannot establish the source or intent behind a move.
  const GAP_BANDS = Object.freeze({ top: 20, near: 80 });
  const LOCAL_SIGNAL_RULES = Object.freeze({
    minimumGames: 5,
    minimumMovesPerGame: 8,
    minimumComparableMoves: 60,
    minimumLegalOptions: 4,
    minimumDecisionSpreadCp: 100,
    maximumAverageGapCp: 28,
    minimumTopRate: .78,
    minimumNearRate: .95
  });
  // Bump this when the stored review metadata or its interpretation changes.
  // Successful older reviews are upgraded with fingerprints during replay.
  const ANALYSIS_VERSION = 2;

  function positionFingerprint(signature) {
    if (typeof signature !== 'string' || !signature) return null;
    let first = 0x811c9dc5;
    let second = 0x9e3779b9;
    for (let index = 0; index < signature.length; index++) {
      const code = signature.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193);
      second = Math.imul(second ^ code, 0x85ebca6b);
    }
    return (first >>> 0).toString(16).padStart(8, '0') + (second >>> 0).toString(16).padStart(8, '0');
  }

  function samePositionCounts(left, right) {
    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key, index) => key === rightKeys[index] && Number(left[key]) === Number(right[key]));
  }

  function failure(index, reason, message) {
    return { ok: false, issue: reason, failedAt: index + 1, message: `Расхождение на полуходе ${index + 1}: ${message}` };
  }

  /* Replay the move list from the initial position and compare its complete state
     with the live board. This detects accidental inconsistencies, not tampering. */
  function auditMoveLog(core, records, finalState, formatSan) {
    if (!core || typeof core.createGame !== 'function' || typeof core.getLegalMoves !== 'function' ||
        typeof core.makeMove !== 'function' || typeof core.positionKey !== 'function') {
      throw new TypeError('A compatible chess core is required.');
    }
    if (!Array.isArray(records) || !finalState || !Array.isArray(finalState.board)) {
      return { ok: false, issue: 'invalid-input', failedAt: 0, message: 'Невозможно сверить журнал: данные партии некорректны.' };
    }

    let replay = core.createGame();
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      if (!record || typeof record !== 'object') return failure(index, 'invalid-record', 'запись хода повреждена.');
      if (record.color !== replay.side) return failure(index, 'wrong-side', 'сторона хода не совпала с журналом.');

      const legal = core.getLegalMoves(replay);
      const move = legal.find(candidate => candidate.from === record.from && candidate.to === record.to &&
        (candidate.promotion || '') === (record.promotion || ''));
      if (!move) return failure(index, 'illegal-move', 'ход отсутствует среди легальных.');

      const expectedCapture = Boolean(replay.board[move.to] || move.enPassant);
      if (Object.prototype.hasOwnProperty.call(record, 'capture') && Boolean(record.capture) !== expectedCapture) {
        return failure(index, 'capture-metadata', 'признак взятия не совпал с позицией.');
      }
      if (Object.prototype.hasOwnProperty.call(record, 'promotion') && (record.promotion || '') !== (move.promotion || '')) {
        return failure(index, 'promotion-metadata', 'превращение не совпало с легальным ходом.');
      }
      if (Object.prototype.hasOwnProperty.call(record, 'castle') && (record.castle || null) !== (move.castle || null)) {
        return failure(index, 'castle-metadata', 'рокировка не совпала с легальным ходом.');
      }

      const next = core.makeMove(replay, move);
      next.positionCounts = Object.assign({}, replay.positionCounts || {});
      const nextKey = core.positionKey(next);
      next.positionCounts[nextKey] = (next.positionCounts[nextKey] || 0) + 1;
      if (typeof formatSan === 'function' && typeof record.san === 'string') {
        const expectedSan = formatSan(replay, move, legal, next);
        if (record.san !== expectedSan) return failure(index, 'notation-metadata', 'запись нотации не совпала с ходом.');
      }
      replay = next;
    }

    if (core.positionKey(replay) !== core.positionKey(finalState) || replay.halfmove !== finalState.halfmove ||
        replay.fullmove !== finalState.fullmove) {
      return { ok: false, issue: 'position-mismatch', failedAt: records.length, message: 'Журнал ходов легален, но итоговая позиция или счётчики не совпали с доской.' };
    }
    if (finalState.positionCounts && !samePositionCounts(replay.positionCounts, finalState.positionCounts)) {
      return { ok: false, issue: 'repetition-history-mismatch', failedAt: records.length, message: 'Доска совпадает, но история повторений не совпала с журналом.' };
    }
    if (!records.length) {
      return { ok: true, issue: null, plies: 0, message: 'Стартовая позиция совпадает; сверка запускается автоматически после каждого хода.' };
    }
    return {
      ok: true,
      issue: null,
      plies: records.length,
      message: `${records.length} ${russianPlural(records.length, 'полуход', 'полухода', 'полуходов')} автоматически проверено; журнал, позиция и история повторений совпадают.`
    };
  }

  function russianPlural(count, one, few, many) {
    const absolute = Math.abs(Math.trunc(Number(count) || 0)) % 100;
    const lastDigit = absolute % 10;
    if (absolute > 10 && absolute < 20) return many;
    if (lastDigit === 1) return one;
    if (lastDigit >= 2 && lastDigit <= 4) return few;
    return many;
  }

  const HISTORY_STORAGE_KEY = 'fairplay-chess-local-fairplay-v1';
  const MAX_HISTORY_GAMES = 40;
  const VALID_RESULTS = new Set(['win', 'draw', 'loss']);
  const VALID_REASONS = new Set(['mate', 'stalemate', 'material', 'fifty', 'repetition', 'timeout', 'resign']);

  function normalizeReview(review) {
    if (!review || typeof review !== 'object') return null;
    const legalMoveCount = Math.max(0, Math.min(256, Math.floor(Number(review.legalMoveCount) || 0)));
    const comparedMoveCount = Math.max(0, Math.min(256, Math.floor(Number(review.comparedMoveCount) || 0)));
    const loss = review.lossCp === null || review.lossCp === undefined ? null : Number(review.lossCp);
    const analysisVersion = Number(review.analysisVersion);
    const fingerprint = typeof review.positionFingerprint === 'string' && /^[0-9a-f]{16}$/i.test(review.positionFingerprint)
      ? review.positionFingerprint.toLowerCase() : null;
    return {
      ok: review.ok !== false,
      complete: Boolean(review.complete),
      forced: Boolean(review.forced),
      legalMoveCount,
      comparedMoveCount,
      rank: Number.isInteger(Number(review.rank)) && Number(review.rank) > 0 ? Math.min(256, Number(review.rank)) : null,
      lossCp: Number.isFinite(loss) ? Math.max(0, Math.min(500_000, Math.round(loss))) : null,
      scoreSpreadCp: review.scoreSpreadCp === null || review.scoreSpreadCp === undefined || !Number.isFinite(Number(review.scoreSpreadCp))
        ? null : Math.max(0, Math.min(500_000, Math.round(Number(review.scoreSpreadCp)))),
      depth: Math.max(0, Math.min(8, Math.floor(Number(review.depth) || 0))),
      analysisVersion: Number.isInteger(analysisVersion) && analysisVersion > 0 ? Math.min(999, analysisVersion) : 0,
      positionFingerprint: fingerprint
    };
  }

  function normalizeHistoryMove(move) {
    if (!move || typeof move !== 'object' || Array.isArray(move)) return null;
    const from = Number(move.from);
    const to = Number(move.to);
    const promotion = move.promotion ? String(move.promotion).toUpperCase() : null;
    const castle = move.castle === 'K' || move.castle === 'Q' ? move.castle : null;
    if (!Number.isInteger(from) || from < 0 || from > 63 || !Number.isInteger(to) || to < 0 || to > 63) return null;
    if (move.color !== 'w' && move.color !== 'b') return null;
    if (promotion && !['Q', 'R', 'B', 'N'].includes(promotion)) return null;
    return {
      color: move.color,
      san: typeof move.san === 'string' ? move.san.slice(0, 24) : '',
      from,
      to,
      capture: Boolean(move.capture),
      promotion,
      castle,
      review: normalizeReview(move.review)
    };
  }

  function normalizeHistoryGame(game) {
    if (!game || typeof game !== 'object' || Array.isArray(game)) return null;
    if (typeof game.id !== 'string' || !/^[a-zA-Z0-9._-]{1,64}$/.test(game.id)) return null;
    if (!VALID_RESULTS.has(game.result) || !VALID_REASONS.has(game.reason)) return null;
    const level = Number(game.level);
    const playedAt = typeof game.playedAt === 'string' ? Date.parse(game.playedAt) : NaN;
    if (!Number.isInteger(level) || level < 1 || level > 5 || !Number.isFinite(playedAt)) return null;
    if (game.userColor !== 'w' && game.userColor !== 'b') return null;
    if (!Array.isArray(game.moves) || game.moves.length === 0 || game.moves.length > 1000) return null;
    const moves = game.moves.map(normalizeHistoryMove);
    if (moves.some(move => !move)) return null;
    return {
      id: game.id,
      playedAt: new Date(playedAt).toISOString(),
      result: game.result,
      reason: game.reason,
      level,
      userColor: game.userColor,
      moves
    };
  }

  function parseHistory(serialized) {
    if (typeof serialized !== 'string' || !serialized) return [];
    try {
      const payload = JSON.parse(serialized);
      if (!payload || payload.version !== 1 || !Array.isArray(payload.games)) return [];
      return payload.games.map(normalizeHistoryGame).filter(Boolean).slice(-MAX_HISTORY_GAMES);
    } catch (_) {
      return [];
    }
  }

  function loadHistory(storage) {
    if (!storage || typeof storage.getItem !== 'function') throw new TypeError('A local storage-compatible object is required.');
    return parseHistory(storage.getItem(HISTORY_STORAGE_KEY));
  }

  function saveHistory(storage, games) {
    if (!storage || typeof storage.setItem !== 'function') throw new TypeError('A local storage-compatible object is required.');
    const safeGames = (Array.isArray(games) ? games : []).map(normalizeHistoryGame).filter(Boolean).slice(-MAX_HISTORY_GAMES);
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, games: safeGames }));
    return safeGames;
  }

  function appendHistory(games, game) {
    const normalized = normalizeHistoryGame(game);
    if (!normalized) throw new TypeError('Cannot save an invalid Fair Play game record.');
    const existing = Array.isArray(games) ? games.filter(item => item && item.id !== normalized.id) : [];
    return existing.concat(normalized).slice(-MAX_HISTORY_GAMES);
  }

  function updateHistoryReview(games, gameId, plyIndex, review) {
    if (!Array.isArray(games) || !Number.isInteger(plyIndex) || plyIndex < 0) return Array.isArray(games) ? games.slice() : [];
    const normalizedReview = normalizeReview(review);
    if (!normalizedReview) return games.slice();
    return games.map(game => {
      if (!game || game.id !== gameId || !Array.isArray(game.moves) || !game.moves[plyIndex]) return game;
      const moves = game.moves.slice();
      moves[plyIndex] = Object.assign({}, moves[plyIndex], { review: normalizedReview });
      return Object.assign({}, game, { moves });
    });
  }

  function removeHistoryGame(games, gameId) {
    return (Array.isArray(games) ? games : []).filter(game => game && game.id !== gameId).slice(-MAX_HISTORY_GAMES);
  }

  function summarizeLocalHistory(games) {
    const safeGames = (Array.isArray(games) ? games : []).map(normalizeHistoryGame).filter(Boolean);
    const analyzedGameIds = new Set();
    const globallySeenPositions = new Set();
    const gameSamples = [];
    let totalPlayerMoves = 0;
    let pendingMoves = 0;
    let failedMoves = 0;
    let duplicateMoves = 0;

    for (const game of safeGames) {
      const gameComparables = [];
      let gameHasSuccessfulReview = false;
      for (const move of game.moves) {
        if (move.color !== game.userColor) continue;
        totalPlayerMoves++;
        const review = move.review;
        if (!review || review.analysisVersion !== ANALYSIS_VERSION || !review.positionFingerprint) {
          pendingMoves++;
          continue;
        }
        if (!review.ok) {
          failedMoves++;
          continue;
        }
        gameHasSuccessfulReview = true;
        const isComparable = review.complete && !review.forced &&
          Number.isFinite(review.lossCp) &&
          Number.isFinite(review.scoreSpreadCp) &&
          review.scoreSpreadCp >= LOCAL_SIGNAL_RULES.minimumDecisionSpreadCp &&
          review.legalMoveCount >= LOCAL_SIGNAL_RULES.minimumLegalOptions;
        if (!isComparable) continue;

        // A repeated decision context is not independent evidence. Count it once
        // across the retained history and keep the first chronological sample.
        if (globallySeenPositions.has(review.positionFingerprint)) {
          duplicateMoves++;
          continue;
        }
        globallySeenPositions.add(review.positionFingerprint);
        gameComparables.push({ gameId: game.id, lossCp: review.lossCp });
      }
      if (gameHasSuccessfulReview) analyzedGameIds.add(game.id);
      gameSamples.push({ gameId: game.id, items: gameComparables });
    }

    const qualifyingSamples = gameSamples.filter(sample => sample.items.length >= LOCAL_SIGNAL_RULES.minimumMovesPerGame);
    const signalSample = qualifyingSamples.flatMap(sample => sample.items);
    const topMatches = signalSample.filter(item => item.lossCp <= GAP_BANDS.top).length;
    const nearMatches = signalSample.filter(item => item.lossCp <= GAP_BANDS.near).length;
    const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const perGameAverageGaps = qualifyingSamples.map(sample =>
      sample.items.reduce((sum, item) => sum + item.lossCp, 0) / sample.items.length);
    const perGameTopRates = qualifyingSamples.map(sample =>
      sample.items.filter(item => item.lossCp <= GAP_BANDS.top).length / sample.items.length);
    const perGameNearRates = qualifyingSamples.map(sample =>
      sample.items.filter(item => item.lossCp <= GAP_BANDS.near).length / sample.items.length);
    const averageGapCp = average(perGameAverageGaps);
    const topRate = average(perGameTopRates);
    const nearRate = average(perGameNearRates);
    const enoughSample = qualifyingSamples.length >= LOCAL_SIGNAL_RULES.minimumGames &&
      signalSample.length >= LOCAL_SIGNAL_RULES.minimumComparableMoves;
    const patternSignal = Boolean(enoughSample && averageGapCp !== null &&
      averageGapCp <= LOCAL_SIGNAL_RULES.maximumAverageGapCp &&
      ((topRate !== null && topRate >= LOCAL_SIGNAL_RULES.minimumTopRate) ||
        (nearRate !== null && nearRate >= LOCAL_SIGNAL_RULES.minimumNearRate)));

    return {
      games: safeGames.length,
      analyzedGames: analyzedGameIds.size,
      qualifyingGames: qualifyingSamples.length,
      totalPlayerMoves,
      comparableMoves: globallySeenPositions.size,
      sampleMoves: signalSample.length,
      duplicateMoves,
      pendingMoves,
      failedMoves,
      topMatches,
      nearMatches,
      topRate: topRate === null ? null : Math.round(topRate * 100),
      nearRate: nearRate === null ? null : Math.round(nearRate * 100),
      averageGapCp: averageGapCp === null ? null : Math.round(averageGapCp),
      enoughSample,
      patternSignal
    };
  }

  return {
    GAP_BANDS,
    LOCAL_SIGNAL_RULES,
    ANALYSIS_VERSION,
    positionFingerprint,
    HISTORY_STORAGE_KEY,
    MAX_HISTORY_GAMES,
    auditMoveLog,
    normalizeHistoryGame,
    parseHistory,
    loadHistory,
    saveHistory,
    appendHistory,
    updateHistoryReview,
    removeHistoryGame,
    summarizeLocalHistory
  };
});
