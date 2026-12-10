(function (root) {
  'use strict';

  const WK = 1;
  const WQ = 2;
  const BK = 4;
  const BQ = 8;
  const INF = 1_000_000;
  const MATE = 100_000;
  const MAX_PLY = 64;
  const MAX_QUIESCENCE_DEPTH = 8;
  const VALUES = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
  const KNIGHT_STEPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const KING_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const QUEEN_DIRS = BISHOP_DIRS.concat(ROOK_DIRS);
  const PROMOTIONS = ['Q', 'R', 'B', 'N'];

  function other(color) { return color === 'w' ? 'b' : 'w'; }
  function pieceColor(piece) {
    if (!piece) return null;
    return piece === piece.toUpperCase() ? 'w' : 'b';
  }
  function inside(file, rank) { return file >= 0 && file < 8 && rank >= 0 && rank < 8; }
  function squareName(square) {
    return String.fromCharCode(97 + (square & 7)) + String((square >> 3) + 1);
  }
  function makeInitialBoard() {
    const board = Array(64).fill(null);
    const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    for (let f = 0; f < 8; f++) {
      board[f] = back[f];
      board[8 + f] = 'P';
      board[48 + f] = 'p';
      board[56 + f] = back[f].toLowerCase();
    }
    return board;
  }
  function createGame() {
    const state = { board: makeInitialBoard(), side: 'w', castling: WK | WQ | BK | BQ, ep: -1, halfmove: 0, fullmove: 1 };
    state.positionCounts = {};
    state.positionCounts[positionKey(state)] = 1;
    return state;
  }
  function positionKey(state) {
    let placement = '';
    for (let i = 0; i < 64; i++) placement += state.board[i] || '.';
    return placement + '|' + state.side + '|' + state.castling + '|' + state.ep;
  }
  function findKing(board, color) {
    const king = color === 'w' ? 'K' : 'k';
    for (let i = 0; i < 64; i++) if (board[i] === king) return i;
    return -1;
  }

  function isSquareAttacked(board, square, byColor) {
    const file = square & 7;
    const rank = square >> 3;

    // A pawn's attack direction is opposite the direction in which it advances.
    const pawnRank = rank + (byColor === 'w' ? -1 : 1);
    if (pawnRank >= 0 && pawnRank < 8) {
      const pawn = byColor === 'w' ? 'P' : 'p';
      for (const df of [-1, 1]) {
        const pawnFile = file + df;
        if (pawnFile >= 0 && pawnFile < 8 && board[pawnRank * 8 + pawnFile] === pawn) return true;
      }
    }

    const knight = byColor === 'w' ? 'N' : 'n';
    for (const [df, dr] of KNIGHT_STEPS) {
      const f = file + df, r = rank + dr;
      if (inside(f, r) && board[r * 8 + f] === knight) return true;
    }

    const king = byColor === 'w' ? 'K' : 'k';
    for (const [df, dr] of KING_STEPS) {
      const f = file + df, r = rank + dr;
      if (inside(f, r) && board[r * 8 + f] === king) return true;
    }

    for (const [df, dr] of QUEEN_DIRS) {
      let f = file + df, r = rank + dr, distance = 1;
      while (inside(f, r)) {
        const piece = board[r * 8 + f];
        if (piece) {
          if (pieceColor(piece) === byColor) {
            const type = piece.toLowerCase();
            if (type === 'q' || (distance >= 1 && (Math.abs(df) + Math.abs(dr) === 1) && type === 'r') ||
                (distance >= 1 && Math.abs(df) === 1 && Math.abs(dr) === 1 && type === 'b')) return true;
          }
          break;
        }
        f += df; r += dr; distance++;
      }
    }
    return false;
  }

  function isInCheck(state, color) {
    const targetColor = color || state.side;
    const kingSquare = findKing(state.board, targetColor);
    return kingSquare >= 0 && isSquareAttacked(state.board, kingSquare, other(targetColor));
  }

  function addPawnMove(moves, from, to, color, extra) {
    const promotionRank = color === 'w' ? 7 : 0;
    if ((to >> 3) === promotionRank) {
      for (const promotion of PROMOTIONS) moves.push(Object.assign({ from, to, promotion }, extra || {}));
    } else {
      moves.push(Object.assign({ from, to }, extra || {}));
    }
  }

  function generatePseudoMoves(state, capturesOnly) {
    const board = state.board;
    const color = state.side;
    const moves = [];

    for (let from = 0; from < 64; from++) {
      const piece = board[from];
      if (!piece || pieceColor(piece) !== color) continue;
      const type = piece.toLowerCase();
      const file = from & 7;
      const rank = from >> 3;

      if (type === 'p') {
        const direction = color === 'w' ? 1 : -1;
        const startRank = color === 'w' ? 1 : 6;
        const oneRank = rank + direction;
        if (oneRank >= 0 && oneRank < 8) {
          const one = oneRank * 8 + file;
          if (!board[one]) {
            if (!capturesOnly || oneRank === 7 || oneRank === 0) addPawnMove(moves, from, one, color);
            const twoRank = rank + direction * 2;
            if (!capturesOnly && rank === startRank && !board[twoRank * 8 + file]) {
              moves.push({ from, to: twoRank * 8 + file, doublePawn: true });
            }
          }
          for (const df of [-1, 1]) {
            const targetFile = file + df;
            if (targetFile < 0 || targetFile > 7) continue;
            const to = oneRank * 8 + targetFile;
            const target = board[to];
            if ((target && pieceColor(target) !== color && target.toLowerCase() !== 'k') || to === state.ep) {
              addPawnMove(moves, from, to, color, to === state.ep && !target ? { enPassant: true } : undefined);
            }
          }
        }
        continue;
      }

      if (type === 'n' || type === 'k') {
        const steps = type === 'n' ? KNIGHT_STEPS : KING_STEPS;
        for (const [df, dr] of steps) {
          const f = file + df, r = rank + dr;
          if (!inside(f, r)) continue;
          const to = r * 8 + f;
          const target = board[to];
          if (target && (pieceColor(target) === color || target.toLowerCase() === 'k')) continue;
          if (!capturesOnly || target) moves.push({ from, to });
        }
        if (type === 'k' && !capturesOnly) addCastlingMoves(state, from, moves);
        continue;
      }

      const directions = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
      for (const [df, dr] of directions) {
        let f = file + df, r = rank + dr;
        while (inside(f, r)) {
          const to = r * 8 + f;
          const target = board[to];
          if (!target) {
            if (!capturesOnly) moves.push({ from, to });
          } else {
            if (pieceColor(target) !== color && target.toLowerCase() !== 'k') moves.push({ from, to });
            break;
          }
          f += df; r += dr;
        }
      }
    }
    return moves;
  }

  function addCastlingMoves(state, from, moves) {
    const board = state.board;
    const color = state.side;
    const enemy = other(color);
    if (color === 'w' && from === 4 && board[4] === 'K' && !isSquareAttacked(board, 4, enemy)) {
      if ((state.castling & WK) && board[5] == null && board[6] == null && board[7] === 'R' &&
          !isSquareAttacked(board, 5, enemy) && !isSquareAttacked(board, 6, enemy)) {
        moves.push({ from: 4, to: 6, castle: 'K' });
      }
      if ((state.castling & WQ) && board[3] == null && board[2] == null && board[1] == null && board[0] === 'R' &&
          !isSquareAttacked(board, 3, enemy) && !isSquareAttacked(board, 2, enemy)) {
        moves.push({ from: 4, to: 2, castle: 'Q' });
      }
    } else if (color === 'b' && from === 60 && board[60] === 'k' && !isSquareAttacked(board, 60, enemy)) {
      if ((state.castling & BK) && board[61] == null && board[62] == null && board[63] === 'r' &&
          !isSquareAttacked(board, 61, enemy) && !isSquareAttacked(board, 62, enemy)) {
        moves.push({ from: 60, to: 62, castle: 'K' });
      }
      if ((state.castling & BQ) && board[59] == null && board[58] == null && board[57] == null && board[56] === 'r' &&
          !isSquareAttacked(board, 59, enemy) && !isSquareAttacked(board, 58, enemy)) {
        moves.push({ from: 60, to: 58, castle: 'Q' });
      }
    }
  }

  function makeMove(state, move) {
    const board = state.board.slice();
    const piece = board[move.from];
    if (!piece) return state;
    const color = pieceColor(piece);
    const target = board[move.to];
    board[move.from] = null;
    if (move.enPassant) board[move.to + (color === 'w' ? -8 : 8)] = null;

    let placedPiece = piece;
    if (move.promotion) placedPiece = color === 'w' ? move.promotion.toUpperCase() : move.promotion.toLowerCase();
    board[move.to] = placedPiece;

    if (move.castle) {
      const rookFrom = move.castle === 'K' ? move.from + 3 : move.from - 4;
      const rookTo = move.castle === 'K' ? move.from + 1 : move.from - 1;
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }

    let castling = state.castling;
    if (piece === 'K') castling &= ~(WK | WQ);
    if (piece === 'k') castling &= ~(BK | BQ);
    if (move.from === 0 || move.to === 0) castling &= ~WQ;
    if (move.from === 7 || move.to === 7) castling &= ~WK;
    if (move.from === 56 || move.to === 56) castling &= ~BQ;
    if (move.from === 63 || move.to === 63) castling &= ~BK;

    const ep = piece.toLowerCase() === 'p' && Math.abs(move.to - move.from) === 16 ? (move.from + move.to) >> 1 : -1;
    const halfmove = piece.toLowerCase() === 'p' || target || move.enPassant ? 0 : state.halfmove + 1;
    return {
      board,
      side: other(color),
      castling,
      ep,
      halfmove,
      fullmove: state.fullmove + (color === 'b' ? 1 : 0)
    };
  }

  function makeNullMove(state) {
    return {
      board: state.board,
      side: other(state.side),
      castling: state.castling,
      ep: -1,
      halfmove: state.halfmove + 1,
      fullmove: state.fullmove + (state.side === 'b' ? 1 : 0)
    };
  }

  function hasNullMoveMaterial(state) {
    let material = 0;
    let pawns = 0;
    let majorPiece = false;
    for (const piece of state.board) {
      if (!piece || pieceColor(piece) !== state.side) continue;
      const type = piece.toLowerCase();
      if (type === 'p') pawns++;
      else if (type !== 'k') {
        material += VALUES[type] || 0;
        if (type === 'r' || type === 'q') majorPiece = true;
      }
    }
    return material >= 600 && (majorPiece || pawns > 0);
  }

  function getLegalMoves(state, capturesOnly) {
    const color = state.side;
    const pseudo = generatePseudoMoves(state, Boolean(capturesOnly));
    const legal = [];
    for (const move of pseudo) {
      const next = makeMove(state, move);
      const kingSquare = findKing(next.board, color);
      if (kingSquare >= 0 && !isSquareAttacked(next.board, kingSquare, other(color))) legal.push(move);
    }
    return legal;
  }

  function insufficientMaterial(state) {
    const minors = [];
    for (let i = 0; i < 64; i++) {
      const piece = state.board[i];
      if (!piece || piece.toLowerCase() === 'k') continue;
      const type = piece.toLowerCase();
      if (type === 'p' || type === 'r' || type === 'q') return false;
      minors.push({ type, square: i });
    }
    if (minors.length === 0) return true;
    if (minors.length === 1) return minors[0].type === 'b' || minors[0].type === 'n';
    if (minors.every(piece => piece.type === 'b')) {
      const colors = new Set(minors.map(piece => ((piece.square & 7) + (piece.square >> 3)) & 1));
      return colors.size === 1;
    }
    return false;
  }

  function evaluateWhite(state) {
    let score = 0;
    let nonPawnMaterial = 0;
    const pawns = { w: [], b: [] };
    const pawnFiles = { w: Array(8).fill(0), b: Array(8).fill(0) };
    const bishops = { w: 0, b: 0 };
    const rooks = { w: [], b: [] };
    const kings = { w: -1, b: -1 };

    for (const piece of state.board) {
      if (piece && !['p', 'P', 'k', 'K'].includes(piece)) nonPawnMaterial += VALUES[piece.toLowerCase()] || 0;
    }
    const endgame = nonPawnMaterial <= 2500;

    for (let square = 0; square < 64; square++) {
      const piece = state.board[square];
      if (!piece) continue;
      const type = piece.toLowerCase();
      const color = pieceColor(piece);
      const sign = color === 'w' ? 1 : -1;
      const file = square & 7;
      const rank = square >> 3;
      const relativeRank = color === 'w' ? rank : 7 - rank;
      const center = 7 - (Math.abs(3.5 - file) + Math.abs(3.5 - rank));
      let positional = 0;

      if (type === 'p') {
        pawns[color].push(square);
        pawnFiles[color][file]++;
        positional += relativeRank * 8 + Math.max(0, 3 - Math.abs(3.5 - file)) * 2;
        if (file >= 2 && file <= 5 && relativeRank >= 3) positional += 7;
      } else if (type === 'n') {
        positional += center * 12 - (relativeRank === 0 ? 10 : 0);
        if (center >= 5 && relativeRank >= 3 && relativeRank <= 5) positional += 8;
      } else if (type === 'b') {
        bishops[color]++;
        positional += center * 6 + relativeRank * 1.4;
      } else if (type === 'r') {
        rooks[color].push(square);
        positional += relativeRank === 6 ? 18 : 0;
        positional += relativeRank > 1 ? 3 : 0;
      } else if (type === 'q') {
        positional += center * 2;
      } else if (type === 'k') {
        kings[color] = square;
        positional += endgame ? center * 8 : -center * 6;
        if (!endgame && (file === 6 || file === 2) && (rank === 0 || rank === 7)) positional += 23;
      }
      score += sign * ((VALUES[type] || 0) + positional);
    }

    for (const color of ['w', 'b']) {
      const sign = color === 'w' ? 1 : -1;
      const enemy = other(color);
      if (bishops[color] >= 2) score += sign * 28;

      for (let file = 0; file < 8; file++) {
        const count = pawnFiles[color][file];
        if (count > 1) score -= sign * (count - 1) * 13;
        if (count && (file === 0 || pawnFiles[color][file - 1] === 0) && (file === 7 || pawnFiles[color][file + 1] === 0) && !endgame) {
          score -= sign * count * 10;
        }
      }

      for (const square of pawns[color]) {
        const file = square & 7;
        const rank = square >> 3;
        const relativeRank = color === 'w' ? rank : 7 - rank;
        let passed = true;
        for (const enemySquare of pawns[enemy]) {
          const enemyFile = enemySquare & 7;
          const enemyRank = enemySquare >> 3;
          const isAhead = color === 'w' ? enemyRank > rank : enemyRank < rank;
          if (isAhead && Math.abs(enemyFile - file) <= 1) { passed = false; break; }
        }
        if (passed && relativeRank >= 3) {
          const bonus = [0, 0, 0, 7, 14, 25, 42, 0][relativeRank];
          score += sign * bonus;
        }
      }

      for (const square of rooks[color]) {
        const file = square & 7;
        if (pawnFiles[color][file] === 0) score += sign * 11;
        if (pawnFiles[enemy][file] === 0) score += sign * 11;
      }

      const kingSquare = kings[color];
      if (kingSquare >= 0 && !endgame) {
        const file = kingSquare & 7;
        const rank = kingSquare >> 3;
        const forwardRank = rank + (color === 'w' ? 1 : -1);
        let shield = 0;
        if (forwardRank >= 0 && forwardRank < 8) {
          for (let df = -1; df <= 1; df++) {
            const pawnFile = file + df;
            if (pawnFile >= 0 && pawnFile < 8 && state.board[forwardRank * 8 + pawnFile] === (color === 'w' ? 'P' : 'p')) shield++;
          }
        }
        score += sign * (shield * 5);
      }
    }
    return score;
  }

  function evaluate(state) {
    const whiteScore = evaluateWhite(state);
    return state.side === 'w' ? whiteScore : -whiteScore;
  }

  function isCapture(state, move) {
    return Boolean(state.board[move.to] || move.enPassant);
  }
  function moveKey(move) {
    return move.from + '-' + move.to + (move.promotion || '') + (move.castle || '');
  }
  function orderMoves(state, moves, preferred, ctx, ply) {
    const preferredKey = preferred ? moveKey(preferred) : '';
    return moves.sort((a, b) => moveOrderValue(state, b, preferredKey, ctx, ply) - moveOrderValue(state, a, preferredKey, ctx, ply));
  }
  function historyKey(state, move) {
    return state.side + ':' + move.from + ':' + move.to;
  }
  function moveOrderValue(state, move, preferredKey, ctx, ply) {
    const key = moveKey(move);
    if (key === preferredKey) return 1_000_000;
    let score = 0;
    const moving = state.board[move.from];
    const target = state.board[move.to];
    const capture = Boolean(target || move.enPassant);
    if (capture) {
      const victim = target || (state.side === 'w' ? 'p' : 'P');
      score += 12_000 + (VALUES[victim.toLowerCase()] || 0) * 10 - (VALUES[moving.toLowerCase()] || 0);
    }
    if (move.promotion) score += 9_000 + (VALUES[move.promotion.toLowerCase()] || 0);
    if (move.castle) score += 180;
    if (!capture && ctx) {
      const killers = ctx.killers[ply] || [];
      if (killers[0] === key) score += 8_000;
      else if (killers[1] === key) score += 7_000;
      score += Math.min(5_000, ctx.history[historyKey(state, move)] || 0);
    }
    return score;
  }
  function visitNode(ctx) {
    ctx.nodes++;
    if (ctx.nodes > ctx.maxNodes || ((ctx.nodes & 2047) === 0 && Date.now() >= ctx.deadline)) throw NODE_LIMIT;
  }
  function rememberQuietCutoff(ctx, state, move, ply, depth) {
    const key = moveKey(move);
    const killers = ctx.killers[ply] || (ctx.killers[ply] = []);
    if (killers[0] !== key) {
      killers[1] = killers[0];
      killers[0] = key;
    }
    const historyKeyValue = historyKey(state, move);
    ctx.history[historyKeyValue] = Math.min(20_000, (ctx.history[historyKeyValue] || 0) + depth * depth * 3);
  }
  function stateKey(state) {
    let placement = '';
    for (let i = 0; i < 64; i++) placement += state.board[i] || '.';
    return placement + state.side + state.castling + ':' + state.ep + ':' + Math.min(100, state.halfmove || 0);
  }

  function scoreToTable(score, ply) {
    if (score > MATE - MAX_PLY) return score + ply;
    if (score < -MATE + MAX_PLY) return score - ply;
    return score;
  }

  function scoreFromTable(score, ply) {
    if (score > MATE - MAX_PLY) return score - ply;
    if (score < -MATE + MAX_PLY) return score + ply;
    return score;
  }

  const NODE_LIMIT = {};
  function quiescence(state, alpha, beta, ply, qdepth, ctx) {
    visitNode(ctx);
    if (state.halfmove >= 100 || insufficientMaterial(state)) return 0;
    const checked = isInCheck(state, state.side);
    let candidates;

    if (checked) {
      candidates = getLegalMoves(state);
      if (candidates.length === 0) return -MATE + ply;
      if (qdepth >= MAX_QUIESCENCE_DEPTH) {
        let best = -INF;
        for (const move of candidates) {
          const next = makeMove(state, move);
          const replies = getLegalMoves(next);
          const score = replies.length === 0 && isInCheck(next, next.side)
            ? MATE - ply - 1
            : replies.length === 0 ? 0 : -evaluate(next);
          if (score > best) best = score;
        }
        return best;
      }
    } else {
      const standPat = evaluate(state);
      if (standPat >= beta) return standPat;
      if (standPat > alpha) alpha = standPat;
      if (qdepth >= MAX_QUIESCENCE_DEPTH) return getLegalMoves(state).length ? alpha : 0;
      candidates = getLegalMoves(state, true);
      if (candidates.length === 0) return getLegalMoves(state).length ? alpha : 0;
    }

    orderMoves(state, candidates, null, ctx, ply);
    for (const move of candidates) {
      const score = -quiescence(makeMove(state, move), -beta, -alpha, ply + 1, qdepth + 1, ctx);
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(state, depth, alpha, beta, ply, ctx, allowNullMove) {
    visitNode(ctx);
    if (state.halfmove >= 100 || insufficientMaterial(state)) return 0;

    const key = stateKey(state);
    const originalAlpha = alpha;
    const originalBeta = beta;
    const cached = ctx.table.get(key);
    if (cached && cached.depth >= depth) {
      const cachedScore = scoreFromTable(cached.score, ply);
      if (cached.flag === 'exact') return cachedScore;
      if (cached.flag === 'lower' && cachedScore >= beta) return cachedScore;
      if (cached.flag === 'upper' && cachedScore <= alpha) return cachedScore;
    }

    const checked = isInCheck(state, state.side);
    if (depth <= 0) return quiescence(state, alpha, beta, ply, 0, ctx);
    const moves = getLegalMoves(state);
    if (moves.length === 0) return checked ? -MATE + ply : 0;
    const searchDepth = depth + (checked && depth < 5 ? 1 : 0);

    if (allowNullMove !== false && depth >= 3 && !checked && state.halfmove < 90 &&
        beta > -MATE + MAX_PLY && beta < MATE - MAX_PLY && hasNullMoveMaterial(state)) {
      const reduction = 2 + Math.floor(depth / 4);
      const nullState = makeNullMove(state);
      const nullScore = -negamax(nullState, Math.max(0, depth - 1 - reduction), -beta, -beta + 1, ply + 1, ctx, false);
      if (nullScore >= beta) {
        if (depth >= 6) {
          const verified = negamax(state, depth - 1 - reduction, beta - 1, beta, ply, ctx, false);
          if (verified >= beta) return verified;
        } else {
          return nullScore;
        }
      }
    }

    const ordered = orderMoves(state, moves, cached && cached.bestMove, ctx, ply);
    let best = -INF;
    let bestMove = null;
    let moveIndex = 0;

    for (const move of ordered) {
      const next = makeMove(state, move);
      const quiet = !isCapture(state, move) && !move.promotion;
      const childDepth = searchDepth - 1;
      let score;

      if (moveIndex === 0) {
        score = -negamax(next, childDepth, -beta, -alpha, ply + 1, ctx);
      } else {
        const reduction = searchDepth >= 3 && moveIndex >= 4 && quiet && !checked ? 1 : 0;
        score = -negamax(next, Math.max(0, childDepth - reduction), -alpha - 1, -alpha, ply + 1, ctx);
        if (score > alpha && reduction) {
          score = -negamax(next, childDepth, -alpha - 1, -alpha, ply + 1, ctx);
        }
        if (score > alpha && score < beta) {
          score = -negamax(next, childDepth, -beta, -alpha, ply + 1, ctx);
        }
      }

      if (score > best) { best = score; bestMove = move; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (quiet) rememberQuietCutoff(ctx, state, move, ply, searchDepth);
        break;
      }
      moveIndex++;
    }

    let flag = 'exact';
    if (best <= originalAlpha) flag = 'upper';
    else if (best >= originalBeta) flag = 'lower';
    if (ctx.table.size < 220_000) ctx.table.set(key, { depth, score: scoreToTable(best, ply), flag, bestMove });
    return best;
  }

  function chooseMove(state, level) {
    const legal = getLegalMoves(state);
    if (!legal.length) return null;
    const difficulty = Math.max(1, Math.min(5, Number(level) || 1));
    if (difficulty === 1) return legal[Math.floor(Math.random() * legal.length)];

    const config = {
      2: { depth: 1, nodes: 12_000, timeMs: 180, noise: 190 },
      3: { depth: 2, nodes: 65_000, timeMs: 420, noise: 82 },
      4: { depth: 5, nodes: 360_000, timeMs: 1_050, noise: 24 },
      5: { depth: 6, nodes: 1_100_000, timeMs: 1_850, noise: 5 }
    }[difficulty];
    const ctx = {
      nodes: 0,
      maxNodes: config.nodes,
      deadline: Date.now() + config.timeMs,
      table: new Map(),
      killers: [],
      history: Object.create(null)
    };
    let bestCompleted = legal[0];
    let principalMove = legal[0];
    let previousScore = 0;
    let completedScores = null;

    for (let depth = 1; depth <= config.depth; depth++) {
      let rootScores = null;
      try {
        let window = depth === 1 ? INF : Math.max(25, config.noise * 2);
        while (!rootScores) {
          const rootAlpha = depth === 1 ? -INF : Math.max(-INF, previousScore - window);
          const rootBeta = depth === 1 ? INF : Math.min(INF, previousScore + window);
          const attemptScores = [];
          let alpha = rootAlpha;
          let rootCutoff = false;
          const ordered = orderMoves(state, legal.slice(), principalMove, ctx, 0);

          for (let index = 0; index < ordered.length; index++) {
            const move = ordered[index];
            const next = makeMove(state, move);
            let score;
            if (index === 0) {
              score = -negamax(next, depth - 1, -rootBeta, -alpha, 1, ctx);
            } else {
              score = -negamax(next, depth - 1, -alpha - 1, -alpha, 1, ctx);
              const refineMargin = Math.max(12, config.noise * 1.5);
              if (score >= alpha - refineMargin && score < rootBeta) {
                score = -negamax(next, depth - 1, -rootBeta, -alpha, 1, ctx);
              }
            }
            attemptScores.push({ move, score });
            if (score > alpha) alpha = score;
            if (alpha >= rootBeta) { rootCutoff = true; break; }
          }

          const top = attemptScores.length
            ? Math.max.apply(null, attemptScores.map(item => item.score))
            : -INF;
          const failedLow = depth > 1 && rootAlpha > -INF && top <= rootAlpha;
          const failedHigh = depth > 1 && rootBeta < INF && (rootCutoff || top >= rootBeta);
          if (failedLow || failedHigh) {
            window = Math.min(INF * 2, window * 2);
            continue;
          }
          if (attemptScores.length !== legal.length) break;
          rootScores = attemptScores;
        }

        if (!rootScores) break;
        completedScores = rootScores;
        const top = Math.max.apply(null, rootScores.map(item => item.score));
        previousScore = top;
        principalMove = rootScores.find(item => item.score === top).move;
        const finalists = rootScores.filter(item => item.score >= top - Math.max(0, config.noise * .65));
        bestCompleted = finalists[Math.floor(Math.random() * finalists.length)].move;
        if (Math.abs(top) > MATE - 100) break;
      } catch (error) {
        if (error !== NODE_LIMIT) throw error;
        break;
      }
    }

    if (completedScores && completedScores.length) {
      const noisy = completedScores.map(item => ({
        move: item.move,
        value: item.score + (Math.random() * 2 - 1) * config.noise
      }));
      noisy.sort((a, b) => b.value - a.value);
      bestCompleted = noisy[0].move;
    }
    return bestCompleted;
  }

  const api = {
    createGame,
    getLegalMoves,
    makeMove,
    isInCheck,
    isSquareAttacked,
    insufficientMaterial,
    positionKey,
    squareName,
    pieceColor,
    chooseMove,
    findKing,
    evaluate
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ChessCore = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
