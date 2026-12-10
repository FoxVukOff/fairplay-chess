(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChessStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORAGE_KEY = 'fairplay-chess-stats-v1';
  const MAX_GAMES = 1000;
  const VALID_RESULTS = new Set(['win', 'draw', 'loss']);
  const VALID_REASONS = new Set(['mate', 'stalemate', 'material', 'fifty', 'repetition', 'timeout', 'resign']);

  function normalizeRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
    if (typeof record.id !== 'string' || !/^[a-zA-Z0-9._-]{1,64}$/.test(record.id)) return null;
    if (!VALID_RESULTS.has(record.result) || !VALID_REASONS.has(record.reason)) return null;

    const level = Number(record.level);
    const timestamp = typeof record.playedAt === 'string' ? Date.parse(record.playedAt) : NaN;
    if (!Number.isInteger(level) || level < 1 || level > 5 || !Number.isFinite(timestamp)) return null;

    const plies = Number(record.plies);
    const durationSeconds = Number(record.durationSeconds);
    const userColor = record.userColor === 'b' ? 'b' : record.userColor === 'w' ? 'w' : null;
    if (!Number.isInteger(plies) || plies < 0 || plies > 10000) return null;
    if (!Number.isInteger(durationSeconds) || durationSeconds < 0 || durationSeconds > 31536000) return null;
    if (!userColor) return null;

    return {
      id: record.id,
      playedAt: new Date(timestamp).toISOString(),
      result: record.result,
      reason: record.reason,
      level,
      plies,
      durationSeconds,
      userColor
    };
  }

  function parse(serialized) {
    if (typeof serialized !== 'string' || !serialized) return [];
    try {
      const payload = JSON.parse(serialized);
      if (!payload || payload.version !== 1 || !Array.isArray(payload.games)) return [];
      const games = payload.games.map(normalizeRecord).filter(Boolean);
      return games.slice(-MAX_GAMES);
    } catch (_) {
      return [];
    }
  }

  function load(storage) {
    if (!storage || typeof storage.getItem !== 'function') {
      throw new TypeError('A local storage-compatible object is required.');
    }
    return parse(storage.getItem(STORAGE_KEY));
  }

  function serialize(games) {
    const safeGames = (Array.isArray(games) ? games : [])
      .map(normalizeRecord)
      .filter(Boolean)
      .slice(-MAX_GAMES);
    return JSON.stringify({ version: 1, games: safeGames });
  }

  function save(storage, games) {
    if (!storage || typeof storage.setItem !== 'function') {
      throw new TypeError('A local storage-compatible object is required.');
    }
    storage.setItem(STORAGE_KEY, serialize(games));
  }

  function clear(storage) {
    if (!storage || typeof storage.removeItem !== 'function') {
      throw new TypeError('A local storage-compatible object is required.');
    }
    storage.removeItem(STORAGE_KEY);
  }

  function append(games, record) {
    const normalized = normalizeRecord(record);
    if (!normalized) throw new TypeError('Cannot save an invalid game result.');
    const existing = Array.isArray(games) ? games.filter(game => game && game.id !== normalized.id) : [];
    return existing.concat(normalized).slice(-MAX_GAMES);
  }

  function remove(games, id) {
    if (!Array.isArray(games)) return [];
    return games.filter(game => game && game.id !== id).slice(-MAX_GAMES);
  }

  function russianPlural(count, one, few, many) {
    const absolute = Math.abs(Math.trunc(Number(count) || 0)) % 100;
    const lastDigit = absolute % 10;
    if (absolute > 10 && absolute < 20) return many;
    if (lastDigit === 1) return one;
    if (lastDigit >= 2 && lastDigit <= 4) return few;
    return many;
  }

  function summarize(games) {
    const safeGames = (Array.isArray(games) ? games : []).map(normalizeRecord).filter(Boolean);
    const summary = {
      total: safeGames.length,
      wins: 0,
      draws: 0,
      losses: 0,
      winRate: 0,
      currentWinStreak: 0,
      levels: Object.create(null)
    };

    for (let level = 1; level <= 5; level++) {
      summary.levels[level] = { total: 0, wins: 0, draws: 0, losses: 0 };
    }

    for (const game of safeGames) {
      summary[game.result === 'win' ? 'wins' : game.result === 'draw' ? 'draws' : 'losses']++;
      const levelSummary = summary.levels[game.level];
      levelSummary.total++;
      levelSummary[game.result === 'win' ? 'wins' : game.result === 'draw' ? 'draws' : 'losses']++;
    }

    summary.winRate = summary.total ? Math.round((summary.wins / summary.total) * 100) : 0;
    for (let index = safeGames.length - 1; index >= 0 && safeGames[index].result === 'win'; index--) {
      summary.currentWinStreak++;
    }
    return summary;
  }

  return {
    STORAGE_KEY,
    MAX_GAMES,
    normalizeRecord,
    parse,
    load,
    serialize,
    save,
    clear,
    append,
    remove,
    summarize,
    russianPlural
  };
});
