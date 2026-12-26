import type {
  ChessCastlingRights,
  ChessColor,
  ChessMoveRecord,
  ChessPiece,
  ChessPieceType,
  ChessPromotionType,
  ChessState,
} from '../types.ts';

export interface LegalMove {
  r: number;
  c: number;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
  isPromotion?: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_SAN: Record<ChessPieceType, string> = {
  p: '',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
  k: 'K',
};

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Lightweight piece-square tables (white perspective; flipped vertically for black)
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 27, 27, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_PST = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

function squareName(r: number, c: number): string {
  return `${FILES[c]}${8 - r}`;
}

export function getPositionKey(
  board: (ChessPiece | null)[][],
  turn: ChessColor,
  castling: ChessCastlingRights,
  enPassantTarget: { r: number; c: number } | null,
): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rowStr = '';
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }
  const cStr =
    `${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}` || '-';
  const epStr = enPassantTarget ? squareName(enPassantTarget.r, enPassantTarget.c) : '-';
  return `${rows.join('/')} ${turn} ${cStr} ${epStr}`;
}

export function createInitialChessState(): ChessState {
  const backRank: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, () => Array<ChessPiece | null>(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: backRank[c], color: 'b' };
    board[1][c] = { type: 'p', color: 'b' };
    board[6][c] = { type: 'p', color: 'w' };
    board[7][c] = { type: backRank[c], color: 'w' };
  }
  const castling: ChessCastlingRights = { wK: true, wQ: true, bK: true, bQ: true };
  const key = getPositionKey(board, 'w', castling, null);
  return {
    board,
    turn: 'w',
    selected: null,
    lastMove: null,
    status: 'playing',
    winner: null,
    drawReason: null,
    moveCount: 0,
    castling,
    enPassantTarget: null,
    halfMoveClock: 0,
    positionCounts: { [key]: 1 },
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
    seats: { w: null, b: null },
  };
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function cloneBoard(board: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function isGameOver(state: ChessState): boolean {
  return (
    state.status === 'checkmate' ||
    state.status === 'stalemate' ||
    state.status === 'draw' ||
    state.status === 'resigned'
  );
}

export function findKing(board: (ChessPiece | null)[][], color: ChessColor): { r: number; c: number } | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') return { r, c };
    }
  }
  return null;
}

export function isSquareAttacked(
  board: (ChessPiece | null)[][],
  targetR: number,
  targetC: number,
  byColor: ChessColor,
): boolean {
  // Pawns
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const r = targetR + pawnDir;
    const c = targetC + dc;
    if (inBounds(r, c)) {
      const p = board[r][c];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }
  // Knights
  const knightOffsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const r = targetR + dr;
    const c = targetC + dc;
    if (inBounds(r, c)) {
      const p = board[r][c];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }
  // King adjacency
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = targetR + dr;
      const c = targetC + dc;
      if (inBounds(r, c)) {
        const p = board[r][c];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }
  // Sliding orthogonals (rook, queen)
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  // Sliding diagonals (bishop, queen)
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return false;
}

export function isInCheck(board: (ChessPiece | null)[][], color: ChessColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.r, king.c, color === 'w' ? 'b' : 'w');
}

function getPseudoMoves(state: ChessState, r: number, c: number): LegalMove[] {
  const board = state.board;
  const p = board[r][c];
  if (!p) return [];
  const moves: LegalMove[] = [];
  const enemy: ChessColor = p.color === 'w' ? 'b' : 'w';

  if (p.type === 'p') {
    const dir = p.color === 'w' ? -1 : 1;
    const startRow = p.color === 'w' ? 6 : 1;
    const promoRow = p.color === 'w' ? 0 : 7;

    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push({ r: r + dir, c, isPromotion: r + dir === promoRow });
      if (r === startRow && inBounds(r + dir * 2, c) && !board[r + dir * 2][c]) {
        moves.push({ r: r + dir * 2, c });
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      if (board[nr][nc]?.color === enemy) {
        moves.push({ r: nr, c: nc, isPromotion: nr === promoRow });
      } else if (
        state.enPassantTarget &&
        state.enPassantTarget.r === nr &&
        state.enPassantTarget.c === nc &&
        board[r][nc]?.color === enemy &&
        board[r][nc]?.type === 'p'
      ) {
        moves.push({ r: nr, c: nc, isEnPassant: true });
      }
    }
  } else if (p.type === 'n') {
    const offs = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (const [dr, dc] of offs) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc]?.color !== p.color) moves.push({ r: nr, c: nc });
    }
  } else if (p.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc]?.color !== p.color) moves.push({ r: nr, c: nc });
      }
    }
    // Castling
    const homeRow = p.color === 'w' ? 7 : 0;
    if (r === homeRow && c === 4 && !isSquareAttacked(board, homeRow, 4, enemy)) {
      const canK = p.color === 'w' ? state.castling.wK : state.castling.bK;
      const canQ = p.color === 'w' ? state.castling.wQ : state.castling.bQ;
      if (
        canK &&
        board[homeRow][7]?.type === 'r' &&
        board[homeRow][7]?.color === p.color &&
        !board[homeRow][5] &&
        !board[homeRow][6] &&
        !isSquareAttacked(board, homeRow, 5, enemy) &&
        !isSquareAttacked(board, homeRow, 6, enemy)
      ) {
        moves.push({ r: homeRow, c: 6, isCastle: 'K' });
      }
      if (
        canQ &&
        board[homeRow][0]?.type === 'r' &&
        board[homeRow][0]?.color === p.color &&
        !board[homeRow][1] &&
        !board[homeRow][2] &&
        !board[homeRow][3] &&
        !isSquareAttacked(board, homeRow, 3, enemy) &&
        !isSquareAttacked(board, homeRow, 2, enemy)
      ) {
        moves.push({ r: homeRow, c: 2, isCastle: 'Q' });
      }
    }
  } else {
    const dirs: [number, number][] = [];
    if (p.type === 'r' || p.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    if (p.type === 'b' || p.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const occ = board[nr][nc];
        if (!occ) {
          moves.push({ r: nr, c: nc });
        } else {
          if (occ.color === enemy) moves.push({ r: nr, c: nc });
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  }
  return moves;
}

export function getLegalMoves(state: ChessState, r: number, c: number): LegalMove[] {
  if (!inBounds(r, c)) return [];
  const p = state.board[r][c];
  if (!p || p.color !== state.turn || isGameOver(state)) {
    return [];
  }
  return getPseudoMoves(state, r, c).filter((to) => {
    const next = cloneBoard(state.board);
    const moving = next[r][c]!;
    if (to.isEnPassant) {
      next[r][to.c] = null;
    }
    if (to.isCastle === 'K') {
      next[r][5] = next[r][7];
      next[r][7] = null;
    } else if (to.isCastle === 'Q') {
      next[r][3] = next[r][0];
      next[r][0] = null;
    }
    next[to.r][to.c] = moving;
    next[r][c] = null;
    return !isInCheck(next, p.color);
  });
}

export function hasAnyLegalMove(state: ChessState, color: ChessColor): boolean {
  const checkState: ChessState = { ...state, turn: color, status: 'playing', drawReason: null };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (state.board[r][c]?.color === color && getLegalMoves(checkState, r, c).length > 0) {
        return true;
      }
    }
  }
  return false;
}

export function isInsufficientMaterial(board: (ChessPiece | null)[][]): boolean {
  const minors: { type: ChessPieceType; color: ChessColor; dark: boolean }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === 'k') continue;
      if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
      minors.push({ type: p.type, color: p.color, dark: (r + c) % 2 === 1 });
    }
  }
  if (minors.length === 0) return true; // K vs K
  if (minors.length === 1) return true; // K+B vs K or K+N vs K
  if (
    minors.length === 2 &&
    minors[0].type === 'b' &&
    minors[1].type === 'b' &&
    minors[0].color !== minors[1].color &&
    minors[0].dark === minors[1].dark
  ) {
    return true; // K+B vs K+B same color bishops
  }
  return false;
}

export function isPromotionMove(state: ChessState, fromR: number, fromC: number, toR: number): boolean {
  const p = state.board[fromR]?.[fromC];
  if (!p || p.type !== 'p') return false;
  return (p.color === 'w' && toR === 0) || (p.color === 'b' && toR === 7);
}

export function materialScore(captured: ChessPieceType[]): number {
  const vals: Record<ChessPieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  return captured.reduce((acc, t) => acc + vals[t], 0);
}

function buildSan(
  prevState: ChessState,
  fromR: number,
  fromC: number,
  toR: number,
  toC: number,
  pieceType: ChessPieceType,
  captured: ChessPieceType | undefined,
  moveMeta: LegalMove,
  promotion: ChessPromotionType | undefined,
  nextStatus: ChessState['status'],
): string {
  if (moveMeta.isCastle === 'K') {
    const suffix = nextStatus === 'checkmate' ? '#' : nextStatus === 'check' ? '+' : '';
    return `O-O${suffix}`;
  }
  if (moveMeta.isCastle === 'Q') {
    const suffix = nextStatus === 'checkmate' ? '#' : nextStatus === 'check' ? '+' : '';
    return `O-O-O${suffix}`;
  }

  let disambig = '';
  if (pieceType !== 'p' && pieceType !== 'k') {
    const peers: { r: number; c: number }[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (r === fromR && c === fromC) continue;
        const p = prevState.board[r][c];
        if (p && p.color === prevState.turn && p.type === pieceType) {
          if (getLegalMoves(prevState, r, c).some((m) => m.r === toR && m.c === toC)) {
            peers.push({ r, c });
          }
        }
      }
    }
    if (peers.length > 0) {
      const sameFile = peers.some((pt) => pt.c === fromC);
      const sameRank = peers.some((pt) => pt.r === fromR);
      if (!sameFile) disambig = FILES[fromC];
      else if (!sameRank) disambig = String(8 - fromR);
      else disambig = squareName(fromR, fromC);
    }
  }

  let san = PIECE_SAN[pieceType] + disambig;
  if (captured) {
    if (pieceType === 'p') san += FILES[fromC];
    san += 'x';
  }
  san += squareName(toR, toC);
  if (promotion) san += `=${promotion.toUpperCase()}`;
  if (nextStatus === 'checkmate') san += '#';
  else if (nextStatus === 'check') san += '+';
  return san;
}

export function applyChessMove(
  state: ChessState,
  fromR: number,
  fromC: number,
  toR: number,
  toC: number,
  promotion: ChessPromotionType = 'q',
): ChessState | null {
  if (isGameOver(state)) return null;
  const legal = getLegalMoves(state, fromR, fromC);
  const moveMeta = legal.find((m) => m.r === toR && m.c === toC);
  if (!moveMeta) return null;

  const nextBoard = cloneBoard(state.board);
  const movingOrig = nextBoard[fromR][fromC]!;
  const origType = movingOrig.type;
  const color = movingOrig.color;
  const enemy: ChessColor = color === 'w' ? 'b' : 'w';

  let captured: ChessPieceType | undefined;
  if (moveMeta.isEnPassant) {
    captured = nextBoard[fromR][toC]?.type ?? 'p';
    nextBoard[fromR][toC] = null;
  } else if (nextBoard[toR][toC]) {
    captured = nextBoard[toR][toC]!.type;
  }

  if (moveMeta.isCastle === 'K') {
    nextBoard[fromR][5] = nextBoard[fromR][7];
    nextBoard[fromR][7] = null;
  } else if (moveMeta.isCastle === 'Q') {
    nextBoard[fromR][3] = nextBoard[fromR][0];
    nextBoard[fromR][0] = null;
  }

  const chosenPromo: ChessPromotionType | undefined = moveMeta.isPromotion
    ? (['q', 'r', 'b', 'n'].includes(promotion) ? promotion : 'q')
    : undefined;

  nextBoard[toR][toC] = {
    type: chosenPromo ?? origType,
    color,
  };
  nextBoard[fromR][fromC] = null;

  // Update castling rights
  const castling: ChessCastlingRights = { ...state.castling };
  if (origType === 'k') {
    if (color === 'w') { castling.wK = false; castling.wQ = false; }
    else { castling.bK = false; castling.bQ = false; }
  }
  if (fromR === 7 && fromC === 0) castling.wQ = false;
  if (fromR === 7 && fromC === 7) castling.wK = false;
  if (fromR === 0 && fromC === 0) castling.bQ = false;
  if (fromR === 0 && fromC === 7) castling.bK = false;
  if (toR === 7 && toC === 0) castling.wQ = false;
  if (toR === 7 && toC === 7) castling.wK = false;
  if (toR === 0 && toC === 0) castling.bQ = false;
  if (toR === 0 && toC === 7) castling.bK = false;

  // Update en passant target
  let enPassantTarget: { r: number; c: number } | null = null;
  if (origType === 'p' && Math.abs(toR - fromR) === 2) {
    enPassantTarget = { r: (fromR + toR) / 2, c: fromC };
  }

  const halfMoveClock = origType === 'p' || captured ? 0 : state.halfMoveClock + 1;
  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (captured) {
    if (color === 'w') capturedByWhite.push(captured);
    else capturedByBlack.push(captured);
  }

  const posKey = getPositionKey(nextBoard, enemy, castling, enPassantTarget);
  const positionCounts = { ...state.positionCounts, [posKey]: (state.positionCounts[posKey] || 0) + 1 };

  const nextCheck = isInCheck(nextBoard, enemy);
  const draft: ChessState = {
    board: nextBoard,
    turn: enemy,
    selected: null,
    lastMove: { from: [fromR, fromC], to: [toR, toC] },
    status: 'playing',
    winner: null,
    drawReason: null,
    moveCount: state.moveCount + 1,
    castling,
    enPassantTarget,
    halfMoveClock,
    positionCounts,
    history: [...state.history],
    capturedByWhite,
    capturedByBlack,
    seats: { w: state.seats.w ? { ...state.seats.w } : null, b: state.seats.b ? { ...state.seats.b } : null },
  };

  const anyMove = hasAnyLegalMove(draft, enemy);
  if (!anyMove) {
    if (nextCheck) {
      draft.status = 'checkmate';
      draft.winner = color;
    } else {
      draft.status = 'stalemate';
      draft.drawReason = 'stalemate';
    }
  } else if (isInsufficientMaterial(nextBoard)) {
    draft.status = 'draw';
    draft.drawReason = 'insufficient_material';
  } else if (halfMoveClock >= 100) {
    draft.status = 'draw';
    draft.drawReason = 'fifty_move';
  } else if (positionCounts[posKey] >= 3) {
    draft.status = 'draw';
    draft.drawReason = 'threefold_repetition';
  } else if (nextCheck) {
    draft.status = 'check';
  }

  const san = buildSan(state, fromR, fromC, toR, toC, origType, captured, moveMeta, chosenPromo, draft.status);
  const record: ChessMoveRecord = {
    from: [fromR, fromC],
    to: [toR, toC],
    piece: origType,
    color,
    captured,
    promotion: chosenPromo,
    san,
    isCastle: moveMeta.isCastle,
    isEnPassant: moveMeta.isEnPassant,
  };
  draft.history.push(record);
  return draft;
}

export function resignChess(state: ChessState, color: ChessColor): ChessState {
  if (isGameOver(state)) return state;
  return {
    ...state,
    status: 'resigned',
    winner: color === 'w' ? 'b' : 'w',
    selected: null,
  };
}

export function getAllLegalMoves(
  state: ChessState,
): { fromR: number; fromC: number; toR: number; toC: number; isPromotion?: boolean }[] {
  const result: { fromR: number; fromC: number; toR: number; toC: number; isPromotion?: boolean }[] = [];
  if (isGameOver(state)) return result;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== state.turn) continue;
      const legal = getLegalMoves(state, r, c);
      for (const m of legal) {
        result.push({ fromR: r, fromC: c, toR: m.r, toC: m.c, isPromotion: m.isPromotion });
      }
    }
  }
  return result;
}

function evaluateBoard(state: ChessState): number {
  if (state.status === 'checkmate') {
    return state.winner === 'w' ? 99999 : -99999;
  }
  if (state.status === 'stalemate' || state.status === 'draw') return 0;

  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const idx = p.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      let pst = 0;
      switch (p.type) {
        case 'p': pst = PAWN_PST[idx]; break;
        case 'n': pst = KNIGHT_PST[idx]; break;
        case 'b': pst = BISHOP_PST[idx]; break;
        case 'r': pst = ROOK_PST[idx]; break;
        case 'q': pst = QUEEN_PST[idx]; break;
        case 'k': pst = KING_PST[idx]; break;
      }
      const val = PIECE_VALUES[p.type] + pst;
      score += p.color === 'w' ? val : -val;
    }
  }
  return score;
}

function minimax(
  state: ChessState,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
): number {
  if (depth === 0 || isGameOver(state)) {
    return evaluateBoard(state);
  }
  const moves = getAllLegalMoves(state);
  if (moves.length === 0) return evaluateBoard(state);

  // Order captures first for better alpha-beta pruning
  moves.sort((a, b) => {
    const capA = state.board[a.toR][a.toC] ? PIECE_VALUES[state.board[a.toR][a.toC]!.type] : 0;
    const capB = state.board[b.toR][b.toC] ? PIECE_VALUES[state.board[b.toR][b.toC]!.type] : 0;
    return capB - capA;
  });

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const next = applyChessMove(state, m.fromR, m.fromC, m.toR, m.toC, 'q');
      if (!next) continue;
      const val = minimax(next, depth - 1, alpha, beta, false);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const next = applyChessMove(state, m.fromR, m.fromC, m.toR, m.toC, 'q');
      if (!next) continue;
      const val = minimax(next, depth - 1, alpha, beta, true);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function getBestBotMove(
  state: ChessState,
  depth = 2,
): { fromR: number; fromC: number; toR: number; toC: number; promotion?: ChessPromotionType } | null {
  const moves = getAllLegalMoves(state);
  if (moves.length === 0) return null;

  const maximizing = state.turn === 'w';
  let bestVal = maximizing ? -Infinity : Infinity;
  let bestMoves: typeof moves = [];

  for (const m of moves) {
    const next = applyChessMove(state, m.fromR, m.fromC, m.toR, m.toC, 'q');
    if (!next) continue;
    const val = minimax(next, depth - 1, -Infinity, Infinity, !maximizing);
    // Tiny tie-breaker randomness so matches feel fresh
    if (Math.abs(val - bestVal) <= 4) {
      bestMoves.push(m);
      if (maximizing ? val > bestVal : val < bestVal) bestVal = val;
    } else if (maximizing ? val > bestVal : val < bestVal) {
      bestVal = val;
      bestMoves = [m];
    }
  }
  const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)] || moves[0];
  return {
    fromR: chosen.fromR,
    fromC: chosen.fromC,
    toR: chosen.toR,
    toC: chosen.toC,
    promotion: chosen.isPromotion ? 'q' : undefined,
  };
}
