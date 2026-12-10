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

for (let level = 1; level <= 5; level++) {
  const move = Chess.chooseMove(initial, level);
  assert.ok(move, `bot level ${level} returns a move`);
  assert.ok(Chess.getLegalMoves(initial).some(candidate => candidate.from === move.from && candidate.to === move.to &&
    (candidate.promotion || '') === (move.promotion || '')), `bot level ${level} returns a legal move`);
}

console.log('Chess engine checks passed: perft, castling, en passant, promotions, mate-in-one, and bot levels 1–5.');
