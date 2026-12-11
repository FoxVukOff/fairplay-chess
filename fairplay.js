(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FairPlayLab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Training labels only: they describe this local engine's evaluation gap,
  // never a probability or verdict about a player's conduct.
  const GAP_BANDS = Object.freeze({ top: 20, near: 80, review: 200 });

  function classifyMoveReview(review) {
    if (!review || !review.ok) return { key: 'unavailable', label: 'Нет расчёта', tone: 'muted', comparable: false };
    if (review.forced || review.legalMoveCount === 1) {
      return { key: 'forced', label: 'Вынужденный ход', tone: 'neutral', comparable: false };
    }
    if (!review.complete || typeof review.lossCp !== 'number' || !Number.isFinite(review.lossCp)) {
      return { key: 'partial', label: 'Неполный расчёт', tone: 'muted', comparable: false };
    }
    const gap = Math.max(0, Number(review.lossCp));
    if (gap <= GAP_BANDS.top) return { key: 'top', label: 'Один из лучших вариантов', tone: 'positive', comparable: true };
    if (gap <= GAP_BANDS.near) return { key: 'near', label: 'Рядом с лидером', tone: 'positive', comparable: true };
    if (gap <= GAP_BANDS.review) return { key: 'review', label: 'Есть альтернатива с более высокой оценкой', tone: 'review', comparable: true };
    return { key: 'wide', label: 'Заметная разница оценки', tone: 'review', comparable: true };
  }

  function summarizeReviews(reviews, totalPlayerMoves) {
    const items = (Array.isArray(reviews) ? reviews : []).map(entry => entry && entry.analysis ? entry.analysis : entry)
      .filter(Boolean);
    const classified = items.map(analysis => ({ analysis, grade: classifyMoveReview(analysis) }));
    const comparable = classified.filter(item => item.grade.comparable);
    const summary = {
      totalPlayerMoves: Math.max(0, Math.floor(Number(totalPlayerMoves) || 0)),
      received: classified.filter(item => item.analysis.ok).length,
      completeComparisons: comparable.length,
      forced: classified.filter(item => item.grade.key === 'forced').length,
      partial: classified.filter(item => item.grade.key === 'partial').length,
      unavailable: classified.filter(item => item.grade.key === 'unavailable').length,
      top: comparable.filter(item => item.grade.key === 'top').length,
      near: comparable.filter(item => item.grade.key === 'near').length,
      review: comparable.filter(item => item.grade.key === 'review').length,
      wide: comparable.filter(item => item.grade.key === 'wide').length,
      averageGapCp: null,
      closeRate: null,
      coverage: 0
    };
    if (summary.totalPlayerMoves) {
      summary.coverage = Math.min(100, Math.round((summary.received / summary.totalPlayerMoves) * 100));
    }
    if (comparable.length) {
      const totalGap = comparable.reduce((sum, item) => sum + Math.max(0, Number(item.analysis.lossCp) || 0), 0);
      summary.averageGapCp = Math.round(totalGap / comparable.length);
      summary.closeRate = Math.round(((summary.top + summary.near) / comparable.length) * 100);
    }
    return summary;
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

  return { GAP_BANDS, classifyMoveReview, summarizeReviews, auditMoveLog };
});
