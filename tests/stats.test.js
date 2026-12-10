'use strict';

const assert = require('node:assert/strict');
const Stats = require('../stats.js');

function game(id, result, level, overrides) {
  return Object.assign({
    id,
    playedAt: '2026-12-09T12:00:00.000Z',
    result,
    reason: result === 'draw' ? 'stalemate' : 'mate',
    level,
    plies: 24,
    durationSeconds: 420,
    userColor: 'w'
  }, overrides || {});
}

function memoryStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
    data
  };
}

(function testLocalStorageRoundTrip() {
  const storage = memoryStorage();
  const results = [game('one', 'win', 1), game('two', 'draw', 3)];
  Stats.save(storage, results);
  assert.deepEqual(Array.from(storage.data.keys()), [Stats.STORAGE_KEY]);
  assert.deepEqual(Stats.load(storage), results);
  Stats.clear(storage);
  assert.equal(storage.data.has(Stats.STORAGE_KEY), false);
  assert.deepEqual(Stats.load(storage), []);
})();

(function testCorruptAndMalformedDataIsIgnored() {
  const storage = memoryStorage({ [Stats.STORAGE_KEY]: '{not json' });
  assert.deepEqual(Stats.load(storage), []);
  const parsed = Stats.parse(JSON.stringify({
    version: 1,
    games: [game('ok', 'win', 2), game('<bad>', 'win', 2), game('bad-result', 'cheat', 2)]
  }));
  assert.deepEqual(parsed.map(record => record.id), ['ok']);
})();

(function testSummaryAndCurrentWinningStreak() {
  const results = [
    game('a', 'win', 1),
    game('b', 'draw', 1),
    game('c', 'loss', 2),
    game('d', 'win', 5),
    game('e', 'win', 5)
  ];
  const summary = Stats.summarize(results);
  assert.equal(summary.total, 5);
  assert.equal(summary.wins, 3);
  assert.equal(summary.draws, 1);
  assert.equal(summary.losses, 1);
  assert.equal(summary.winRate, 60);
  assert.equal(summary.currentWinStreak, 2);
  assert.deepEqual(summary.levels[5], { total: 2, wins: 2, draws: 0, losses: 0 });
})();

(function testAppendRemoveAndRetentionLimit() {
  const appended = Stats.append([game('first', 'loss', 1)], game('first', 'win', 4));
  assert.equal(appended.length, 1);
  assert.equal(appended[0].result, 'win');
  assert.deepEqual(Stats.remove(appended, 'first'), []);
  assert.equal(Stats.remove(appended, 'missing').length, 1);

  const many = Array.from({ length: Stats.MAX_GAMES + 2 }, (_, index) => game(`id-${index}`, 'draw', 3));
  const limited = Stats.parse(Stats.serialize(many));
  assert.equal(limited.length, Stats.MAX_GAMES);
  assert.equal(limited[0].id, 'id-2');
})();

(function testRussianPluralForms() {
  const form = (count, one, few, many) => Stats.russianPlural(count, one, few, many);
  assert.equal(form(1, 'поражение', 'поражения', 'поражений'), 'поражение');
  assert.equal(form(2, 'поражение', 'поражения', 'поражений'), 'поражения');
  assert.equal(form(5, 'поражение', 'поражения', 'поражений'), 'поражений');
  assert.equal(form(11, 'поражение', 'поражения', 'поражений'), 'поражений');
  assert.equal(form(21, 'поражение', 'поражения', 'поражений'), 'поражение');
})();

(function testUnavailableStorageIsReportedByTheAdapter() {
  assert.throws(() => Stats.load(null), TypeError);
  assert.throws(() => Stats.save(null, []), TypeError);
})();

console.log('All local statistics tests passed.');
