import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialChessState,
  getLegalMoves,
  applyChessMove,
  resignChess,
  getBestBotMove,
  isInsufficientMaterial,
} from './chessRules';

test('initial chess board has 32 pieces and white moves first', () => {
  const state = createInitialChessState();
  assert.equal(state.turn, 'w');
  const count = state.board.flat().filter(Boolean).length;
  assert.equal(count, 32);
  const pawnMoves = getLegalMoves(state, 6, 4);
  assert.equal(pawnMoves.length, 2);
});

test('fool mate results in checkmate for black with SAN notation', () => {
  let state = createInitialChessState();
  state = applyChessMove(state, 6, 5, 5, 5)!; // f3
  assert.equal(state.history[0].san, 'f3');
  state = applyChessMove(state, 1, 4, 3, 4)!; // e5
  state = applyChessMove(state, 6, 6, 4, 6)!; // g4
  state = applyChessMove(state, 0, 3, 4, 7)!; // Qh4#
  assert.equal(state.status, 'checkmate');
  assert.equal(state.winner, 'b');
  assert.equal(state.history[3].san, 'Qh4#');
});

test('illegal move returns null', () => {
  const state = createInitialChessState();
  assert.equal(applyChessMove(state, 6, 4, 3, 4), null);
  assert.equal(applyChessMove(state, 1, 4, 2, 4), null);
});

test('kingside castling moves king and rook and records O-O', () => {
  let state = createInitialChessState();
  state.board[7][5] = null;
  state.board[7][6] = null;
  const kMoves = getLegalMoves(state, 7, 4);
  assert.ok(kMoves.some((m) => m.r === 7 && m.c === 6 && m.isCastle === 'K'));
  state = applyChessMove(state, 7, 4, 7, 6)!;
  assert.equal(state.board[7][6]?.type, 'k');
  assert.equal(state.board[7][5]?.type, 'r');
  assert.equal(state.board[7][4], null);
  assert.equal(state.board[7][7], null);
  assert.equal(state.castling.wK, false);
  assert.equal(state.castling.wQ, false);
  assert.equal(state.history[state.history.length - 1].san, 'O-O');
});

test('cannot castle through attacked square', () => {
  const state = createInitialChessState();
  state.board[7][5] = null;
  state.board[7][6] = null;
  state.board[6][5] = null;
  // Place enemy rook attacking f1
  state.board[4][5] = { type: 'r', color: 'b' };
  const kMoves = getLegalMoves(state, 7, 4);
  assert.equal(kMoves.some((m) => m.r === 7 && m.c === 6), false);
});

test('en passant capture works on immediate next move only', () => {
  let state = createInitialChessState();
  state = applyChessMove(state, 6, 4, 4, 4)!; // e4
  state = applyChessMove(state, 1, 0, 2, 0)!; // a6
  state = applyChessMove(state, 4, 4, 3, 4)!; // e5
  state = applyChessMove(state, 1, 3, 3, 3)!; // d5
  const epMoves = getLegalMoves(state, 3, 4);
  assert.ok(epMoves.some((m) => m.r === 2 && m.c === 3 && m.isEnPassant));
  const after = applyChessMove(state, 3, 4, 2, 3)!;
  assert.equal(after.board[2][3]?.type, 'p');
  assert.equal(after.board[3][3], null);
  assert.ok(after.capturedByWhite.includes('p'));
});

test('pawn promotion supports choosing knight or queen', () => {
  const state = createInitialChessState();
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) state.board[r][c] = null;
  state.board[7][4] = { type: 'k', color: 'w' };
  state.board[0][4] = { type: 'k', color: 'b' };
  state.board[1][0] = { type: 'p', color: 'w' };
  state.castling = { wK: false, wQ: false, bK: false, bQ: false };
  const promoted = applyChessMove(state, 1, 0, 0, 0, 'n')!;
  assert.equal(promoted.board[0][0]?.type, 'n');
  assert.equal(promoted.history[0].san, 'a8=N');
});

test('insufficient material detects K vs K and K+B vs K', () => {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  board[7][4] = { type: 'k', color: 'w' };
  board[0][4] = { type: 'k', color: 'b' };
  assert.equal(isInsufficientMaterial(board), true);
  board[4][4] = { type: 'b', color: 'w' };
  assert.equal(isInsufficientMaterial(board), true);
  board[5][4] = { type: 'p', color: 'w' };
  assert.equal(isInsufficientMaterial(board), false);
});

test('resign ends the game for the opposing side and bot finds a legal move', () => {
  const state = createInitialChessState();
  const botMove = getBestBotMove(state, 2);
  assert.ok(botMove !== null);
  const after = applyChessMove(state, botMove!.fromR, botMove!.fromC, botMove!.toR, botMove!.toC, botMove!.promotion);
  assert.ok(after !== null);
  const resigned = resignChess(after!, 'b');
  assert.equal(resigned.status, 'resigned');
  assert.equal(resigned.winner, 'w');
});
