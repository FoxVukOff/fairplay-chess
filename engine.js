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
  function hasLegalEnPassantCapture(state) {
    const ep = state.ep;
    if (!Number.isInteger(ep) || ep < 0 || ep > 63 || state.board[ep]) return false;
    const color = state.side;
    const file = ep & 7;
    const rank = ep >> 3;
    if ((color === 'w' && rank !== 5) || (color === 'b' && rank !== 2)) return false;
    const sourceRank = rank + (color === 'w' ? -1 : 1);
    const capturedSquare = ep + (color === 'w' ? -8 : 8);
    if (sourceRank < 0 || sourceRank > 7 || capturedSquare < 0 || capturedSquare > 63) return false;
    const pawn = color === 'w' ? 'P' : 'p';
    const capturedPawn = color === 'w' ? 'p' : 'P';
    if (state.board[capturedSquare] !== capturedPawn) return false;

    for (const df of [-1, 1]) {
      const sourceFile = file + df;
      if (sourceFile < 0 || sourceFile > 7) continue;
      const from = sourceRank * 8 + sourceFile;
      if (state.board[from] !== pawn) continue;
      const board = state.board.slice();
      board[from] = null;
      board[capturedSquare] = null;
      board[ep] = pawn;
      const kingSquare = findKing(board, color);
      if (kingSquare >= 0 && !isSquareAttacked(board, kingSquare, other(color))) return true;
    }
    return false;
  }

  function positionKey(state) {
    let placement = '';
    for (let i = 0; i < 64; i++) placement += state.board[i] || '.';
    // En-passant changes which moves are possible only when a legal capture exists.
    const ep = hasLegalEnPassantCapture(state) ? state.ep : -1;
    return placement + '|' + state.side + '|' + state.castling + '|' + ep;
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
            const enPassantRank = color === 'w' ? 5 : 2;
            const capturedSquare = to + (color === 'w' ? -8 : 8);
            const isEnPassant = to === state.ep && oneRank === enPassantRank && !target &&
              board[capturedSquare] === (color === 'w' ? 'p' : 'P');
            if ((target && pieceColor(target) !== color && target.toLowerCase() !== 'k') || isEnPassant) {
              addPawnMove(moves, from, to, color, isEnPassant ? { enPassant: true } : undefined);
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
      fullmove: state.fullmove + (color === 'b' ? 1 : 0),
      noRepetition: Boolean(state.noRepetition)
    };
  }

  function makeNullMove(state) {
    return {
      board: state.board,
      side: other(state.side),
      castling: state.castling,
      ep: -1,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      noRepetition: true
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

  const MG_VALUES = { p: 100, n: 325, b: 335, r: 500, q: 975, k: 0 };
  const EG_VALUES = { p: 120, n: 310, b: 330, r: 520, q: 940, k: 0 };
  const PHASE_WEIGHTS = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };
  const MAX_PHASE = 24;

  function recordAttack(attacks, color, square) {
    attacks[color][square]++;
  }

  function collectPieceActivity(board, square, piece, attacks) {
    const type = piece.toLowerCase();
    const color = pieceColor(piece);
    const file = square & 7;
    const rank = square >> 3;
    let mobility = 0;

    if (type === 'p') {
      const attackRank = rank + (color === 'w' ? 1 : -1);
      for (const df of [-1, 1]) {
        const targetFile = file + df;
        if (inside(targetFile, attackRank)) recordAttack(attacks, color, attackRank * 8 + targetFile);
      }
      return 0;
    }

    if (type === 'n' || type === 'k') {
      const steps = type === 'n' ? KNIGHT_STEPS : KING_STEPS;
      for (const [df, dr] of steps) {
        const targetFile = file + df, targetRank = rank + dr;
        if (!inside(targetFile, targetRank)) continue;
        const target = targetRank * 8 + targetFile;
        recordAttack(attacks, color, target);
        if (!board[target] || pieceColor(board[target]) !== color) mobility++;
      }
      return mobility;
    }

    const directions = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
    for (const [df, dr] of directions) {
      let targetFile = file + df, targetRank = rank + dr;
      while (inside(targetFile, targetRank)) {
        const target = targetRank * 8 + targetFile;
        recordAttack(attacks, color, target);
        if (!board[target]) mobility++;
        else {
          if (pieceColor(board[target]) !== color) mobility++;
          break;
        }
        targetFile += df;
        targetRank += dr;
      }
    }
    return mobility;
  }

  function pawnSupportsSquare(board, square, color) {
    const file = square & 7;
    const rank = square >> 3;
    const sourceRank = rank + (color === 'w' ? -1 : 1);
    if (sourceRank < 0 || sourceRank > 7) return false;
    const pawn = color === 'w' ? 'P' : 'p';
    return (file > 0 && board[sourceRank * 8 + file - 1] === pawn) ||
      (file < 7 && board[sourceRank * 8 + file + 1] === pawn);
  }

  function enemyPawnCanChallenge(board, square, enemyColor) {
    const file = square & 7;
    const rank = square >> 3;
    const sourceRank = rank + (enemyColor === 'w' ? -1 : 1);
    if (sourceRank < 0 || sourceRank > 7) return false;
    const pawn = enemyColor === 'w' ? 'P' : 'p';
    return (file > 0 && board[sourceRank * 8 + file - 1] === pawn) ||
      (file < 7 && board[sourceRank * 8 + file + 1] === pawn);
  }

  function alignedAndClear(board, from, to) {
    const fromFile = from & 7, fromRank = from >> 3;
    const toFile = to & 7, toRank = to >> 3;
    if (fromFile !== toFile && fromRank !== toRank) return false;
    const df = Math.sign(toFile - fromFile), dr = Math.sign(toRank - fromRank);
    let file = fromFile + df, rank = fromRank + dr;
    while (file !== toFile || rank !== toRank) {
      if (board[rank * 8 + file]) return false;
      file += df;
      rank += dr;
    }
    return true;
  }

  function evaluateWhite(state) {
    const board = state.board;
    const attacks = { w: Array(64).fill(0), b: Array(64).fill(0) };
    const mobility = { w: { n: 0, b: 0, r: 0, q: 0 }, b: { n: 0, b: 0, r: 0, q: 0 } };
    const pawns = { w: [], b: [] };
    const pawnFiles = { w: Array(8).fill(0), b: Array(8).fill(0) };
    const bishops = { w: [], b: [] };
    const rooks = { w: [], b: [] };
    const kings = { w: -1, b: -1 };
    let middleGame = 0;
    let endGame = 0;
    let phase = 0;

    for (let square = 0; square < 64; square++) {
      const piece = board[square];
      if (!piece) continue;
      const type = piece.toLowerCase();
      const color = pieceColor(piece);
      const sign = color === 'w' ? 1 : -1;
      const file = square & 7;
      const rank = square >> 3;
      const relativeRank = color === 'w' ? rank : 7 - rank;
      const fileCenter = 3.5 - Math.abs(3.5 - file);
      const center = 7 - (Math.abs(3.5 - file) + Math.abs(3.5 - rank));
      let mgPosition = 0;
      let egPosition = 0;

      middleGame += sign * (MG_VALUES[type] || 0);
      endGame += sign * (EG_VALUES[type] || 0);
      phase += PHASE_WEIGHTS[type] || 0;

      if (type === 'p') {
        pawns[color].push(square);
        pawnFiles[color][file]++;
        mgPosition += relativeRank * 5 + fileCenter * 2 + (file >= 2 && file <= 5 && relativeRank >= 3 ? 6 : 0);
        egPosition += relativeRank * 9 + fileCenter * 3;
      } else if (type === 'n') {
        mgPosition += center * 7 - (relativeRank === 0 ? 14 : 0);
        egPosition += center * 5;
      } else if (type === 'b') {
        bishops[color].push(square);
        mgPosition += center * 4 + relativeRank * 1.5;
        egPosition += center * 4;
      } else if (type === 'r') {
        rooks[color].push(square);
        mgPosition += relativeRank === 6 ? 18 : relativeRank >= 3 ? 4 : 0;
        egPosition += relativeRank === 6 ? 22 : relativeRank >= 4 ? 5 : 0;
      } else if (type === 'q') {
        mgPosition += center * 2;
        egPosition += center * 3;
      } else if (type === 'k') {
        kings[color] = square;
        mgPosition -= center * 8;
        egPosition += center * 10;
        const homeRank = color === 'w' ? 0 : 7;
        if (rank === homeRank && (file === 6 || file === 2)) mgPosition += 28;
        else if (rank === homeRank && file === 4) mgPosition += 7;
      }

      middleGame += sign * mgPosition;
      endGame += sign * egPosition;
      const pieceMobility = collectPieceActivity(board, square, piece, attacks);
      if (Object.prototype.hasOwnProperty.call(mobility[color], type)) mobility[color][type] += pieceMobility;
    }

    phase = Math.min(MAX_PHASE, phase);

    for (const color of ['w', 'b']) {
      const sign = color === 'w' ? 1 : -1;
      const enemy = other(color);
      if (bishops[color].length >= 2) {
        middleGame += sign * 32;
        endGame += sign * 44;
      }

      for (let file = 0; file < 8; file++) {
        const count = pawnFiles[color][file];
        if (count > 1) {
          middleGame -= sign * (count - 1) * 14;
          endGame -= sign * (count - 1) * 18;
        }
        if (count && (file === 0 || pawnFiles[color][file - 1] === 0) && (file === 7 || pawnFiles[color][file + 1] === 0)) {
          middleGame -= sign * count * 12;
          endGame -= sign * count * 16;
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

        const connected = pawns[color].some(otherSquare => {
          if (otherSquare === square || Math.abs((otherSquare & 7) - file) !== 1) return false;
          const otherRank = otherSquare >> 3;
          const otherRelativeRank = color === 'w' ? otherRank : 7 - otherRank;
          return Math.abs(otherRelativeRank - relativeRank) <= 1;
        });
        if (connected) {
          middleGame += sign * 5;
          endGame += sign * 8;
        }

        if (passed && relativeRank >= 3) {
          const mgBonus = [0, 0, 0, 5, 10, 18, 30, 0][relativeRank];
          let egBonus = [0, 0, 0, 12, 23, 43, 72, 0][relativeRank];
          const direction = color === 'w' ? 1 : -1;
          const blockedSquare = square + direction * 8;
          if (blockedSquare >= 0 && blockedSquare < 64 && board[blockedSquare]) egBonus = Math.round(egBonus * .55);
          if (pawnSupportsSquare(board, square, color)) egBonus += 8;
          const enemyKing = kings[enemy];
          if (enemyKing >= 0) {
            const promotionSquare = color === 'w' ? 56 + file : file;
            const enemyDistance = Math.max(Math.abs((enemyKing & 7) - file), Math.abs((enemyKing >> 3) - (promotionSquare >> 3)));
            const pawnSteps = 7 - relativeRank;
            egBonus += enemyDistance > pawnSteps ? 16 : -Math.min(20, (pawnSteps - enemyDistance) * 5);
          }
          middleGame += sign * mgBonus;
          endGame += sign * egBonus;
        }
      }

      for (const bishopSquare of bishops[color]) {
        const complex = ((bishopSquare & 7) + (bishopSquare >> 3)) & 1;
        const sameColorPawns = pawns[color].reduce((count, pawnSquare) =>
          count + ((((pawnSquare & 7) + (pawnSquare >> 3)) & 1) === complex ? 1 : 0), 0);
        middleGame -= sign * Math.min(12, sameColorPawns * 2);
        if ((bishopSquare >> 3) > 0 && (bishopSquare >> 3) < 7 && pawnSupportsSquare(board, bishopSquare, color) && !enemyPawnCanChallenge(board, bishopSquare, enemy)) {
          middleGame += sign * 10;
          endGame += sign * 7;
        }
      }

      for (const rookSquare of rooks[color]) {
        const file = rookSquare & 7;
        const ownPawns = pawnFiles[color][file];
        const enemyPawns = pawnFiles[enemy][file];
        if (ownPawns === 0 && enemyPawns === 0) {
          middleGame += sign * 18;
          endGame += sign * 22;
        } else if (ownPawns === 0) {
          middleGame += sign * 10;
          endGame += sign * 14;
        }
        const relativeRank = color === 'w' ? (rookSquare >> 3) : 7 - (rookSquare >> 3);
        if (relativeRank === 6) {
          middleGame += sign * 18;
          endGame += sign * 22;
        }
      }

      if (rooks[color].length >= 2 && alignedAndClear(board, rooks[color][0], rooks[color][1])) {
        middleGame += sign * 12;
        endGame += sign * 15;
      }

      const kingSquare = kings[color];
      if (kingSquare >= 0 && phase > 0) {
        const kingFile = kingSquare & 7;
        const kingRank = kingSquare >> 3;
        let pressure = 0;
        for (let df = -1; df <= 1; df++) {
          for (let dr = -1; dr <= 1; dr++) {
            const targetFile = kingFile + df, targetRank = kingRank + dr;
            if (!inside(targetFile, targetRank)) continue;
            const hits = attacks[enemy][targetRank * 8 + targetFile];
            pressure += Math.min(3, hits) * (df === 0 && dr === 0 ? 1.5 : 1);
          }
        }
        middleGame -= sign * Math.round(pressure * 4 * (phase / MAX_PHASE));

        const forwardRank = kingRank + (color === 'w' ? 1 : -1);
        if (forwardRank >= 0 && forwardRank < 8) {
          for (let df = -1; df <= 1; df++) {
            const pawnFile = kingFile + df;
            if (pawnFile < 0 || pawnFile > 7) continue;
            const pawn = color === 'w' ? 'P' : 'p';
            if (board[forwardRank * 8 + pawnFile] === pawn) middleGame += sign * 8;
            else if (pawnFiles[color][pawnFile] === 0) middleGame -= sign * 4;
          }
        }
      }

      const mobilityWeightsMG = { n: 3, b: 3, r: 2, q: 1 };
      const mobilityWeightsEG = { n: 3, b: 3, r: 2, q: 1 };
      for (const type of ['n', 'b', 'r', 'q']) {
        middleGame += sign * mobility[color][type] * mobilityWeightsMG[type];
        endGame += sign * mobility[color][type] * mobilityWeightsEG[type];
      }
    }

    for (const square of [27, 28, 35, 36]) {
      middleGame += Math.min(2, attacks.w[square]) * 2 - Math.min(2, attacks.b[square]) * 2;
    }

    return Math.round((middleGame * phase + endGame * (MAX_PHASE - phase)) / MAX_PHASE);
  }

  function evaluate(state) {
    const whiteScore = evaluateWhite(state);
    return (state.side === 'w' ? whiteScore : -whiteScore) + 8;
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

  function leastValuableAttacker(board, target, color) {
    const file = target & 7;
    const rank = target >> 3;
    const pawnRank = rank + (color === 'w' ? -1 : 1);
    const pawn = color === 'w' ? 'P' : 'p';
    if (pawnRank >= 0 && pawnRank < 8) {
      for (const df of [-1, 1]) {
        const pawnFile = file + df;
        if (pawnFile >= 0 && pawnFile < 8) {
          const square = pawnRank * 8 + pawnFile;
          if (board[square] === pawn) return { square, piece: pawn };
        }
      }
    }

    let best = null;
    const knight = color === 'w' ? 'N' : 'n';
    for (const [df, dr] of KNIGHT_STEPS) {
      const attackerFile = file + df, attackerRank = rank + dr;
      if (inside(attackerFile, attackerRank)) {
        const square = attackerRank * 8 + attackerFile;
        if (board[square] === knight) best = { square, piece: knight, value: VALUES.n };
      }
    }

    const king = color === 'w' ? 'K' : 'k';
    for (const [df, dr] of KING_STEPS) {
      const attackerFile = file + df, attackerRank = rank + dr;
      if (inside(attackerFile, attackerRank)) {
        const square = attackerRank * 8 + attackerFile;
        if (board[square] === king && !best) best = { square, piece: king, value: 20_000 };
      }
    }

    for (const [df, dr] of QUEEN_DIRS) {
      let attackerFile = file + df, attackerRank = rank + dr;
      while (inside(attackerFile, attackerRank)) {
        const square = attackerRank * 8 + attackerFile;
        const piece = board[square];
        if (piece) {
          if (pieceColor(piece) === color) {
            const type = piece.toLowerCase();
            const diagonal = df !== 0 && dr !== 0;
            if (type === 'q' || (diagonal && type === 'b') || (!diagonal && type === 'r')) {
              const value = VALUES[type] || 0;
              if (!best || value < best.value) best = { square, piece, value };
            }
          }
          break;
        }
        attackerFile += df;
        attackerRank += dr;
      }
    }
    return best && { square: best.square, piece: best.piece };
  }

  function exchangePieceValue(piece) {
    return piece && piece.toLowerCase() === 'k' ? 20_000 : piece ? VALUES[piece.toLowerCase()] || 0 : 0;
  }

  /* Fast static exchange estimate for capture ordering; pinned attackers are intentionally ignored. */
  function staticExchangeEval(state, move) {
    const moving = state.board[move.from];
    if (!moving) return 0;
    const color = pieceColor(moving);
    const target = state.board[move.to] || (move.enPassant ? (color === 'w' ? 'p' : 'P') : null);
    if (!target && !move.promotion) return 0;

    const board = state.board.slice();
    let promotionBonus = 0;
    let occupant = moving;
    if (move.promotion) {
      const promotedType = move.promotion.toLowerCase();
      promotionBonus = (VALUES[promotedType] || 0) - (VALUES.p || 0);
      occupant = color === 'w' ? move.promotion.toUpperCase() : move.promotion.toLowerCase();
    }
    const gains = [(target ? VALUES[target.toLowerCase()] || 0 : 0) + promotionBonus];
    board[move.from] = null;
    if (move.enPassant) board[move.to + (color === 'w' ? -8 : 8)] = null;
    board[move.to] = occupant;

    let side = other(color);
    let depth = 0;
    while (depth < 30) {
      const attacker = leastValuableAttacker(board, move.to, side);
      if (!attacker) break;
      depth++;
      gains[depth] = exchangePieceValue(occupant) - gains[depth - 1];
      board[attacker.square] = null;
      occupant = attacker.piece;
      const rank = move.to >> 3;
      if (occupant.toLowerCase() === 'p' && ((side === 'w' && rank === 7) || (side === 'b' && rank === 0))) {
        const promoted = side === 'w' ? 'Q' : 'q';
        gains[depth] += VALUES.q - VALUES.p;
        occupant = promoted;
      }
      board[move.to] = occupant;
      side = other(side);
    }

    while (depth > 0) {
      gains[depth - 1] = -Math.max(-gains[depth - 1], gains[depth]);
      depth--;
    }
    return gains[0];
  }

  function moveOrderValue(state, move, preferredKey, ctx, ply) {
    const key = moveKey(move);
    if (key === preferredKey) return 1_000_000;
    let score = 0;
    const target = state.board[move.to];
    const capture = Boolean(target || move.enPassant);
    if (capture) {
      const victim = target || (state.side === 'w' ? 'p' : 'P');
      const exchange = staticExchangeEval(state, move);
      score += 12_000 + exchange * 14 + Math.min(500, (VALUES[victim.toLowerCase()] || 0));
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
    const timeCheckMask = Number.isInteger(ctx.timeCheckMask) ? ctx.timeCheckMask : 2047;
    if (ctx.nodes > ctx.maxNodes || ((ctx.nodes & timeCheckMask) === 0 && Date.now() >= ctx.deadline)) throw NODE_LIMIT;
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
    const ep = hasLegalEnPassantCapture(state) ? state.ep : -1;
    return placement + state.side + state.castling + ':' + ep + ':' + Math.min(100, state.halfmove || 0);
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
  function withPosition(ctx, state, search) {
    if (!ctx.repetitionCounts || state.noRepetition) return search();
    const key = positionKey(state);
    const previous = ctx.repetitionCounts.get(key) || 0;
    ctx.repetitionCounts.set(key, previous + 1);
    try {
      return search();
    } finally {
      if (previous) ctx.repetitionCounts.set(key, previous);
      else ctx.repetitionCounts.delete(key);
    }
  }

  function quiescence(state, alpha, beta, ply, qdepth, ctx) {
    visitNode(ctx);
    const repetitionKey = positionKey(state);
    if (!state.noRepetition && ctx.repetitionCounts && ctx.repetitionCounts.get(repetitionKey) >= 3) {
      ctx.repetitionHits++;
      return 0;
    }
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
      if (qdepth === 0) {
        const legal = getLegalMoves(state);
        candidates = legal.filter(move => isCapture(state, move) || move.promotion);
        let checkingMoves = 0;
        for (const move of legal) {
          if (isCapture(state, move) || move.promotion || checkingMoves >= 4) continue;
          const next = makeMove(state, move);
          if (isInCheck(next, next.side)) {
            candidates.push(move);
            checkingMoves++;
          }
        }
        if (candidates.length === 0) return legal.length ? alpha : 0;
      } else {
        candidates = getLegalMoves(state, true);
        if (candidates.length === 0) return getLegalMoves(state).length ? alpha : 0;
      }
    }

    orderMoves(state, candidates, null, ctx, ply);
    for (const move of candidates) {
      const next = makeMove(state, move);
      const score = withPosition(ctx, next, () => -quiescence(next, -beta, -alpha, ply + 1, qdepth + 1, ctx));
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(state, depth, alpha, beta, ply, ctx, allowNullMove) {
    visitNode(ctx);
    const repetitionHitsAtStart = ctx.repetitionHits;
    const repetitionKey = positionKey(state);
    if (!state.noRepetition && ctx.repetitionCounts && ctx.repetitionCounts.get(repetitionKey) >= 3) {
      ctx.repetitionHits++;
      return 0;
    }
    if (state.halfmove >= 100) {
      if (isInCheck(state, state.side) && getLegalMoves(state).length === 0) return -MATE + ply;
      return 0;
    }
    if (insufficientMaterial(state)) return 0;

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
      const score = withPosition(ctx, next, () => {
        if (moveIndex === 0) {
          return -negamax(next, childDepth, -beta, -alpha, ply + 1, ctx);
        }
        const reduction = searchDepth >= 3 && moveIndex >= 4 && quiet && !checked ? 1 : 0;
        let candidateScore = -negamax(next, Math.max(0, childDepth - reduction), -alpha - 1, -alpha, ply + 1, ctx);
        if (candidateScore > alpha && reduction) {
          candidateScore = -negamax(next, childDepth, -alpha - 1, -alpha, ply + 1, ctx);
        }
        if (candidateScore > alpha && candidateScore < beta) {
          candidateScore = -negamax(next, childDepth, -beta, -alpha, ply + 1, ctx);
        }
        return candidateScore;
      });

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
    if (ctx.repetitionHits === repetitionHitsAtStart && ctx.table.size < 220_000) {
      ctx.table.set(key, { depth, score: scoreToTable(best, ply), flag, bestMove });
    }
    return best;
  }

  function createAnalysisContext(state, maxNodes, timeMs) {
    const repetitionCounts = new Map();
    if (state.positionCounts && typeof state.positionCounts === 'object') {
      for (const [key, value] of Object.entries(state.positionCounts)) {
        const count = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
        if (count) repetitionCounts.set(key, count);
      }
    }
    const rootPositionKey = positionKey(state);
    if (!repetitionCounts.has(rootPositionKey)) repetitionCounts.set(rootPositionKey, 1);
    return {
      nodes: 0,
      maxNodes,
      deadline: Date.now() + timeMs,
      timeCheckMask: 255,
      repetitionHits: 0,
      table: new Map(),
      killers: [],
      history: Object.create(null),
      repetitionCounts
    };
  }

  /*
   * Transparent, bounded post-move comparison for the local Fair Play monitor.
   * This uses the project's own approximate search; it is only one statistical
   * signal and cannot establish outside-engine use or intent.
   */
  function analyzeMove(state, requestedMove, options) {
    const startedAt = Date.now();
    if (!requestedMove || typeof requestedMove !== 'object' || !Number.isInteger(requestedMove.from) || !Number.isInteger(requestedMove.to)) {
      return { ok: false, error: 'invalid-move' };
    }
    const legal = getLegalMoves(state);
    const actualMove = legal.find(candidate => candidate.from === requestedMove.from &&
      candidate.to === requestedMove.to &&
      (candidate.promotion || '') === (requestedMove.promotion || '') &&
      (!requestedMove.castle || (candidate.castle || '') === requestedMove.castle));
    if (!actualMove) return { ok: false, error: 'illegal-move' };

    if (legal.length === 1) {
      return {
        ok: true,
        forced: true,
        complete: true,
        legalMoveCount: 1,
        comparedMoveCount: 1,
        rank: 1,
        lossCp: 0,
        scoreSpreadCp: 0,
        depth: 0,
        nodes: 0,
        elapsedMs: Date.now() - startedAt
      };
    }

    const settings = options && typeof options === 'object' ? options : {};
    const depth = Math.max(1, Math.min(4, Math.floor(Number(settings.depth) || 2)));
    const maxNodes = Math.max(2_000, Math.min(120_000, Math.floor(Number(settings.maxNodes) || 18_000)));
    const timeMs = Math.max(50, Math.min(800, Math.floor(Number(settings.timeMs) || 180)));
    const ctx = createAnalysisContext(state, maxNodes, timeMs);
    const ordered = orderMoves(state, legal.slice(), null, ctx, 0);
    const actualIndex = ordered.findIndex(candidate => candidate.from === actualMove.from &&
      candidate.to === actualMove.to && (candidate.promotion || '') === (actualMove.promotion || ''));
    if (actualIndex > 0) ordered.unshift(ordered.splice(actualIndex, 1)[0]);

    const scores = [];
    for (const move of ordered) {
      const next = makeMove(state, move);
      try {
        const score = withPosition(ctx, next, () => -negamax(next, depth - 1, -INF, INF, 1, ctx));
        scores.push({ move, score });
      } catch (error) {
        if (error !== NODE_LIMIT) throw error;
        break;
      }
    }

    const actualScore = scores.find(item => item.move.from === actualMove.from &&
      item.move.to === actualMove.to && (item.move.promotion || '') === (actualMove.promotion || ''));
    if (!actualScore) {
      const next = makeMove(state, actualMove);
      scores.unshift({ move: actualMove, score: -evaluate(next), staticFallback: true });
    }
    scores.sort((a, b) => b.score - a.score);
    const best = scores[0];
    const played = scores.find(item => item.move.from === actualMove.from &&
      item.move.to === actualMove.to && (item.move.promotion || '') === (actualMove.promotion || ''));
    const complete = scores.length >= legal.length && !scores.some(item => item.staticFallback);
    const rank = complete ? scores.findIndex(item => item.move.from === actualMove.from &&
      item.move.to === actualMove.to && (item.move.promotion || '') === (actualMove.promotion || '')) + 1 : null;

    return {
      ok: true,
      forced: false,
      complete,
      legalMoveCount: legal.length,
      comparedMoveCount: scores.filter(item => !item.staticFallback).length,
      rank: rank || null,
      lossCp: complete ? Math.max(0, Math.round(best.score - played.score)) : null,
      scoreSpreadCp: complete ? Math.max(0, Math.round(best.score - scores[scores.length - 1].score)) : null,
      depth,
      nodes: ctx.nodes,
      elapsedMs: Date.now() - startedAt
    };
  }

  function chooseMove(state, level) {
    const legal = getLegalMoves(state);
    if (!legal.length) return null;
    const difficulty = Math.max(1, Math.min(5, Number(level) || 1));
    if (difficulty === 1) {
      const scores = legal.map(move => {
        const next = makeMove(state, move);
        const replies = getLegalMoves(next);
        const score = replies.length === 0
          ? (isInCheck(next, next.side) ? MATE : 0)
          : -evaluate(next);
        return { move, score };
      });
      const top = Math.max.apply(null, scores.map(item => item.score));
      const casualCandidates = scores.filter(item => item.score >= top - 360);
      return casualCandidates[Math.floor(Math.random() * casualCandidates.length)].move;
    }

    const config = {
      2: { depth: 2, nodes: 30_000, timeMs: 320, noise: 145 },
      3: { depth: 3, nodes: 160_000, timeMs: 700, noise: 50 },
      4: { depth: 5, nodes: 720_000, timeMs: 1_500, noise: 14 },
      5: { depth: 7, nodes: 1_800_000, timeMs: 2_350, noise: 2 }
    }[difficulty];
    const repetitionCounts = new Map();
    if (state.positionCounts && typeof state.positionCounts === 'object') {
      for (const [key, value] of Object.entries(state.positionCounts)) {
        const count = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
        if (count) repetitionCounts.set(key, count);
      }
    }
    const rootPositionKey = positionKey(state);
    if (!repetitionCounts.has(rootPositionKey)) repetitionCounts.set(rootPositionKey, 1);
    const ctx = {
      nodes: 0,
      maxNodes: config.nodes,
      deadline: Date.now() + config.timeMs,
      repetitionHits: 0,
      table: new Map(),
      killers: [],
      history: Object.create(null),
      repetitionCounts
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
            const score = withPosition(ctx, next, () => {
              if (index === 0) return -negamax(next, depth - 1, -rootBeta, -alpha, 1, ctx);
              let candidateScore = -negamax(next, depth - 1, -alpha - 1, -alpha, 1, ctx);
              const refineMargin = Math.max(12, config.noise * 1.5);
              if (candidateScore >= alpha - refineMargin && candidateScore < rootBeta) {
                candidateScore = -negamax(next, depth - 1, -rootBeta, -alpha, 1, ctx);
              }
              return candidateScore;
            });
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
    analyzeMove,
    findKing,
    evaluate,
    staticExchangeEval
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ChessCore = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
