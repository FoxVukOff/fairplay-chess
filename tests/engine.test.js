'use strict';

const assert = require('node:assert/strict');
const Chess = require('../engine.js');

function square(name) {
  return name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8;
}

function play(state, from, to, promotion) {
  const move = Chess.getLegalMoves(state).find(candidate =>
    candidate.from === square(from) && candidate.to === square(to) &&
    (candidate.promotion || '') === (promotion || '')
  );
  assert.ok(move, `Expected legal move ${from}-${to}`);
  return Chess.makeMove(state, move);
}

function perft(state, depth) {
  if (depth === 0) return 1;
  return Chess.getLegalMoves(state).reduce((count, move) => count + perft(Chess.makeMove(state, move), depth - 1), 0);
}

const initial = Chess.createGame();
assert.equal(Chess.getLegalMoves(initial).length, 20, 'initial position has 20 legal moves');
assert.equal(perft(initial, 3), 8902, 'initial-position perft depth 3');

let castling = Chess.createGame();
for (const [from, to] of [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'e2'], ['g8', 'f6'], ['e1', 'g1']]) {
  castling = play(castling, from, to);
}
assert.equal(castling.board[square('g1')], 'K', 'white king castles to g1');
assert.equal(castling.board[square('f1')], 'R', 'rook moves to f1');
assert.equal(castling.castling & 3, 0, 'white castling rights are cleared');

let enPassant = Chess.createGame();
for (const [from, to] of [['e2', 'e4'], ['a7', 'a6'], ['e4', 'e5'], ['d7', 'd5']]) enPassant = play(enPassant, from, to);
enPassant = play(enPassant, 'e5', 'd6');
assert.equal(enPassant.board[square('d6')], 'P', 'en-passant pawn lands on d6');
assert.equal(enPassant.board[square('d5')], null, 'captured pawn is removed from d5');

function enPassantPosition(ep, pinned = false, hasAdjacentPawn = true) {
  const state = { board: Array(64).fill(null), side: 'w', castling: 0, ep, halfmove: 0, fullmove: 1 };
  state.board[square('e1')] = 'K';
  state.board[square('a8')] = 'k';
  state.board[square('d5')] = 'p';
  if (hasAdjacentPawn) state.board[square('e5')] = 'P';
  if (pinned) state.board[square('e8')] = 'r';
  return state;
}
assert.equal(Chess.positionKey(enPassantPosition(square('d6'), false, false)),
  Chess.positionKey(enPassantPosition(-1, false, false)),
  'an irrelevant en-passant target does not distinguish repeated positions');
assert.notEqual(Chess.positionKey(enPassantPosition(square('d6'))),
  Chess.positionKey(enPassantPosition(-1)),
  'a legal en-passant capture distinguishes repeated positions');
assert.equal(Chess.positionKey(enPassantPosition(square('d6'), true)),
  Chess.positionKey(enPassantPosition(-1, true)),
  'a pinned pawn does not make an illegal en-passant right repetition-relevant');
const malformedEnPassant = { board: Array(64).fill(null), side: 'w', castling: 0, ep: square('d7'), halfmove: 0, fullmove: 1 };
malformedEnPassant.board[square('h1')] = 'K';
malformedEnPassant.board[square('h8')] = 'k';
malformedEnPassant.board[square('e6')] = 'P';
malformedEnPassant.board[square('d6')] = 'p';
assert.equal(Chess.getLegalMoves(malformedEnPassant).some(move => move.from === square('e6') && move.to === square('d7')), false,
  'an en-passant target on the wrong rank does not create an illegal move');

let foolsMate = Chess.createGame();
for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) foolsMate = play(foolsMate, from, to);
assert.equal(Chess.isInCheck(foolsMate, 'w'), true, 'Fool’s Mate checks White');
assert.equal(Chess.getLegalMoves(foolsMate).length, 0, 'Fool’s Mate has no legal reply');

const promotionPosition = { board: Array(64).fill(null), side: 'w', castling: 0, ep: -1, halfmove: 0, fullmove: 1 };
promotionPosition.board[square('e1')] = 'K';
promotionPosition.board[square('e8')] = 'k';
promotionPosition.board[square('a7')] = 'P';
assert.deepEqual(
  Chess.getLegalMoves(promotionPosition).filter(move => move.from === square('a7') && move.to === square('a8')).map(move => move.promotion).sort(),
  ['B', 'N', 'Q', 'R'],
  'promotion offers queen, rook, bishop, and knight'
);
assert.deepEqual(
  Chess.getLegalMoves(promotionPosition, true).filter(move => move.from === square('a7') && move.to === square('a8')).map(move => move.promotion).sort(),
  ['B', 'N', 'Q', 'R'],
  'quiescence move generation keeps quiet promotions'
);

const mateInOne = { board: Array(64).fill(null), side: 'w', castling: 0, ep: -1, halfmove: 0, fullmove: 1 };
mateInOne.board[square('f6')] = 'K';
mateInOne.board[square('g6')] = 'Q';
mateInOne.board[square('h8')] = 'k';
const matingMove = Chess.chooseMove(mateInOne, 2);
assert.equal(Chess.squareName(matingMove.from), 'g6', 'bot finds the mating queen move');
assert.equal(Chess.squareName(matingMove.to), 'g7', 'bot finds mate in one');
const afterMate = Chess.makeMove(mateInOne, matingMove);
assert.equal(Chess.isInCheck(afterMate, 'b'), true, 'mating move gives check');
assert.equal(Chess.getLegalMoves(afterMate).length, 0, 'mating move leaves no legal reply');
const easyMateMove = Chess.chooseMove(mateInOne, 1);
assert.equal(Chess.getLegalMoves(Chess.makeMove(mateInOne, easyMateMove)).length, 0, 'even the easy bot takes mate in one');
const mateAtFiftyMove = Object.assign({}, mateInOne, { board: mateInOne.board.slice(), halfmove: 99 });
const fiftyRuleMate = Chess.chooseMove(mateAtFiftyMove, 2);
assert.equal(Chess.getLegalMoves(Chess.makeMove(mateAtFiftyMove, fiftyRuleMate)).length, 0,
  'checkmate still takes priority over the fifty-move draw');

const exchangePosition = { board: Array(64).fill(null), side: 'w', castling: 0, ep: -1, halfmove: 0, fullmove: 1 };
exchangePosition.board[square('d1')] = 'R';
exchangePosition.board[square('d5')] = 'q';
exchangePosition.board[square('e6')] = 'p';
assert.equal(Chess.staticExchangeEval(exchangePosition, { from: square('d1'), to: square('d5') }), 400,
  'exchange evaluator counts a queen-for-rook capture on a defended square');
exchangePosition.board[square('d5')] = 'p';
assert.equal(Chess.staticExchangeEval(exchangePosition, { from: square('d1'), to: square('d5') }), -400,
  'exchange evaluator flags a rook taking a defended pawn as losing material');

let repetition = Chess.createGame();
for (let cycle = 0; cycle < 2; cycle++) {
  for (const [from, to] of [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']]) {
    const previous = repetition;
    repetition = play(previous, from, to);
    repetition.positionCounts = Object.assign({}, previous.positionCounts || {});
    const key = Chess.positionKey(repetition);
    repetition.positionCounts[key] = (repetition.positionCounts[key] || 0) + 1;
  }
}
assert.equal(repetition.positionCounts[Chess.positionKey(repetition)], 3, 'position history records a threefold repetition');

const reviewMove = Chess.getLegalMoves(initial).find(move => Chess.squareName(move.from) === 'e2' && Chess.squareName(move.to) === 'e4');
const moveReview = Chess.analyzeMove(initial, reviewMove, { depth: 1, maxNodes: 120_000, timeMs: 800 });
assert.equal(moveReview.ok, true, 'local move review accepts a legal move');
assert.equal(moveReview.legalMoveCount, 20, 'local review counts legal alternatives');
assert.ok(moveReview.comparedMoveCount > 0, 'local review searches alternatives');
assert.ok(moveReview.complete, 'the bounded shallow opening review finishes its full comparison');
assert.ok(moveReview.lossCp >= 0, 'review reports a non-negative evaluation gap');
assert.ok(moveReview.scoreSpreadCp >= 0, 'comparison reports how meaningful the position was');
assert.equal('bestMove' in moveReview, false, 'local monitor does not return a per-move training suggestion');
assert.equal('leadingMoves' in moveReview, false, 'local monitor returns aggregates rather than a move list');
assert.equal(Chess.analyzeMove(initial, { from: 0, to: 63 }, { depth: 1 }).ok, false,
  'local move review rejects an illegal move');
const forcedPosition = { board: Array(64).fill(null), side: 'b', castling: 0, ep: -1, halfmove: 0, fullmove: 1 };
forcedPosition.board[square('a1')] = 'K';
forcedPosition.board[square('c1')] = 'k';
forcedPosition.board[square('b1')] = 'Q';
const forcedMoves = Chess.getLegalMoves(forcedPosition);
assert.equal(forcedMoves.length, 1, 'test position has a single legal reply');
const forcedReview = Chess.analyzeMove(forcedPosition, forcedMoves[0]);
assert.equal(forcedReview.forced, true, 'review marks a forced reply separately');
assert.equal(forcedReview.lossCp, 0, 'forced replies have no comparative evaluation gap');

for (let level = 1; level <= 5; level++) {
  const move = Chess.chooseMove(initial, level);
  assert.ok(move, `bot level ${level} returns a move`);
  assert.ok(Chess.getLegalMoves(initial).some(candidate => candidate.from === move.from && candidate.to === move.to &&
    (candidate.promotion || '') === (move.promotion || '')), `bot level ${level} returns a legal move`);
}

console.log('Chess engine checks passed: perft, special moves, mate-in-one, bot levels 1–5, and bounded local move comparisons.');
