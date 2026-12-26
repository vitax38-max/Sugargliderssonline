import React, { useEffect, useMemo, useState } from 'react';
import { Bot, FlipVertical2, Flag, RotateCcw, Users, X } from 'lucide-react';
import type { ChessColor, ChessPiece, ChessPieceType, ChessPromotionType, ChessState } from '../types';
import {
  applyChessMove,
  createInitialChessState,
  findKing,
  getBestBotMove,
  getLegalMoves,
  isGameOver,
  isPromotionMove,
  materialScore,
  resignChess,
} from '../game/chessRules';
import { soundFX } from '../audio/soundFX';

interface ChessModalProps {
  chess: ChessState;
  mySocketId: string;
  myName: string;
  onMove: (fromR: number, fromC: number, toR: number, toC: number, promotion?: ChessPromotionType) => void;
  onSeat: (color: ChessColor | 'spectator') => void;
  onResign: (color: ChessColor) => void;
  onReset: () => void;
  onClose: () => void;
}

const PieceSVG: React.FC<{ piece: ChessPiece; small?: boolean }> = ({ piece, small = false }) => {
  const fill = piece.color === 'w' ? '#fbf5e6' : '#261e18';
  const accent = piece.color === 'w' ? '#e3d1ae' : '#4d3b2d';
  const stroke = piece.color === 'w' ? '#3a2a1d' : '#e0c79c';
  const cls = small ? 'w-4 h-4 shrink-0' : 'w-8 h-8 sm:w-9 sm:h-9 drop-shadow-sm';
  return (
    <svg viewBox="0 0 40 40" className={cls} aria-hidden="true">
      {piece.type === 'p' && (
        <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round">
          <circle cx="20" cy="12" r="5.2" />
          <path d="M13 31 C14 23 16 19 20 18 C24 19 26 23 27 31 Z" />
          <rect x="10" y="31" width="20" height="4" rx="2" fill={accent} />
        </g>
      )}
      {piece.type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round">
          <path d="M11 8 H15.5 V12.5 H18 V8 H22 V12.5 H24.5 V8 H29 V15.5 L25.5 19 V29.5 H14.5 V19 L11 15.5 Z" />
          <rect x="10" y="29.5" width="20" height="5" rx="2" fill={accent} />
        </g>
      )}
      {piece.type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round">
          <path d="M12 31 L14 21 L10 17 L13 11 L18 7 L25 9 L28 15 L24 17 L26 23 L29 31 Z" />
          <path d="M17 12 L20 10" strokeLinecap="round" />
          <circle cx="16.5" cy="14" r="1.4" fill={stroke} stroke="none" />
          <rect x="10" y="30.5" width="20" height="4.5" rx="2" fill={accent} />
        </g>
      )}
      {piece.type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round">
          <circle cx="20" cy="7" r="2.4" />
          <path d="M20 9.5 C13.5 14 13 21.5 15 29.5 H25 C27 21.5 26.5 14 20 9.5 Z" />
          <path d="M17.5 16 L22.5 21" strokeLinecap="round" />
          <rect x="10" y="29.5" width="20" height="5" rx="2" fill={accent} />
        </g>
      )}
      {piece.type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round">
          <path d="M8 14 L13 27 H27 L32 14 L24.5 21 L20 10 L15.5 21 Z" />
          <circle cx="8" cy="12" r="2.2" />
          <circle cx="20" cy="7.5" r="2.2" />
          <circle cx="32" cy="12" r="2.2" />
          <rect x="10" y="27" width="20" height="5" rx="2" fill={accent} />
          <rect x="9" y="32" width="22" height="3.2" rx="1.5" />
        </g>
      )}
      {piece.type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round">
          <path d="M20 4.5 V12 M16 8 H24" strokeLinecap="round" strokeWidth="2.4" />
          <path d="M11 19 C11 12.5 29 12.5 29 19 L26 29.5 H14 Z" />
          <rect x="10" y="29.5" width="20" height="5" rx="2" fill={accent} />
        </g>
      )}
    </svg>
  );
};

const DRAW_LABELS: Record<string, string> = {
  stalemate: 'Tablas por ahogado',
  fifty_move: 'Tablas (regla de 50 jugadas)',
  insufficient_material: 'Tablas por material insuficiente',
  threefold_repetition: 'Tablas por triple repetición',
  agreement: 'Tablas por acuerdo',
};

const PROMO_OPTIONS: { type: ChessPromotionType; label: string }[] = [
  { type: 'q', label: 'Dama' },
  { type: 'r', label: 'Torre' },
  { type: 'b', label: 'Alfil' },
  { type: 'n', label: 'Caballo' },
];

const PIECE_ORDER: Record<ChessPieceType, number> = { q: 0, r: 1, b: 2, n: 3, p: 4, k: 5 };

export const ChessModal: React.FC<ChessModalProps> = ({
  chess,
  mySocketId,
  myName,
  onMove,
  onSeat,
  onResign,
  onReset,
  onClose,
}) => {
  const [mode, setMode] = useState<'online' | 'bot'>('online');
  const [botColor, setBotColor] = useState<ChessColor>('b');
  const [botState, setBotState] = useState<ChessState>(() => createInitialChessState());
  const [botThinking, setBotThinking] = useState(false);
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [pendingPromo, setPendingPromo] = useState<{ fromR: number; fromC: number; toR: number; toC: number } | null>(null);

  const activeChess = mode === 'bot' ? botState : chess;
  const gameOver = isGameOver(activeChess);

  const myOnlineColor: ChessColor | null =
    chess.seats?.w?.id === mySocketId ? 'w' : chess.seats?.b?.id === mySocketId ? 'b' : null;
  const myTurnColor: ChessColor | 'any' =
    mode === 'bot'
      ? botColor === 'w' ? 'b' : 'w'
      : myOnlineColor ?? 'any';

  // Bot turn calculation
  useEffect(() => {
    if (mode !== 'bot' || isGameOver(botState) || botState.turn !== botColor) return;
    setBotThinking(true);
    const timer = window.setTimeout(() => {
      const move = getBestBotMove(botState, 2);
      if (move) {
        const next = applyChessMove(botState, move.fromR, move.fromC, move.toR, move.toC, move.promotion || 'q');
        if (next) {
          setBotState(next);
          soundFX.playChessClack();
        }
      }
      setBotThinking(false);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [mode, botState, botColor]);

  // Auto-clear selection if turn switches away
  useEffect(() => {
    setSelected(null);
  }, [activeChess.turn, mode]);

  const legalMoves = useMemo(
    () => (selected ? getLegalMoves(activeChess, selected.r, selected.c) : []),
    [activeChess, selected],
  );

  const checkKingPos = useMemo(() => {
    if (activeChess.status !== 'check' && activeChess.status !== 'checkmate') return null;
    return findKing(activeChess.board, activeChess.turn);
  }, [activeChess]);

  const canInteract = (color: ChessColor) => {
    if (gameOver || botThinking) return false;
    if (mode === 'bot') return color !== botColor && activeChess.turn === color;
    if (myOnlineColor) return color === myOnlineColor && activeChess.turn === myOnlineColor;
    // Allow moving if both seats are open so players can try the board seamlessly
    const seatsTaken = Boolean(chess.seats?.w || chess.seats?.b);
    return !seatsTaken && activeChess.turn === color;
  };

  const commitMove = (fromR: number, fromC: number, toR: number, toC: number, promotion: ChessPromotionType = 'q') => {
    if (mode === 'bot') {
      const next = applyChessMove(botState, fromR, fromC, toR, toC, promotion);
      if (next) {
        setBotState(next);
        soundFX.playChessClack();
      }
    } else {
      soundFX.playChessClack();
      onMove(fromR, fromC, toR, toC, promotion);
    }
    setSelected(null);
    setPendingPromo(null);
  };

  const handleSquare = (r: number, c: number) => {
    if (gameOver || botThinking) return;
    const piece = activeChess.board[r][c];
    if (selected && legalMoves.some((m) => m.r === r && m.c === c)) {
      if (isPromotionMove(activeChess, selected.r, selected.c, r)) {
        setPendingPromo({ fromR: selected.r, fromC: selected.c, toR: r, toC: c });
        return;
      }
      commitMove(selected.r, selected.c, r, c);
      return;
    }
    if (piece && piece.color === activeChess.turn && canInteract(piece.color)) {
      setSelected({ r, c });
    } else {
      setSelected(null);
    }
  };

  const handleResign = () => {
    if (gameOver) return;
    if (mode === 'bot') {
      setBotState(resignChess(botState, botColor === 'w' ? 'b' : 'w'));
    } else {
      const resignSide = myOnlineColor ?? activeChess.turn;
      onResign(resignSide);
    }
  };

  const handleReset = () => {
    setSelected(null);
    setPendingPromo(null);
    if (mode === 'bot') {
      setBotState(createInitialChessState());
    } else {
      onReset();
    }
  };

  const statusText = useMemo(() => {
    if (activeChess.status === 'checkmate') {
      return `Jaque mate · Ganan ${activeChess.winner === 'w' ? 'Blancas' : 'Negras'}`;
    }
    if (activeChess.status === 'resigned') {
      return `Abandono · Ganan ${activeChess.winner === 'w' ? 'Blancas' : 'Negras'}`;
    }
    if (activeChess.status === 'stalemate' || activeChess.status === 'draw') {
      return DRAW_LABELS[activeChess.drawReason || 'stalemate'] || 'Tablas';
    }
    const side = activeChess.turn === 'w' ? 'Blancas' : 'Negras';
    if (botThinking) return 'Bot pensando...';
    if (activeChess.status === 'check') return `Jaque · Turno de ${side}`;
    return `Turno de ${side}`;
  }, [activeChess, botThinking]);

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const whiteCaptured = [...(activeChess.capturedByWhite || [])].sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b]);
  const blackCaptured = [...(activeChess.capturedByBlack || [])].sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b]);
  const matDiff = materialScore(whiteCaptured) - materialScore(blackCaptured);

  const historyPairs: { num: number; w?: string; b?: string }[] = [];
  (activeChess.history || []).forEach((mv, idx) => {
    if (idx % 2 === 0) historyPairs.push({ num: idx / 2 + 1, w: mv.san });
    else historyPairs[historyPairs.length - 1].b = mv.san;
  });

  const promoColor: ChessColor = pendingPromo ? (activeChess.board[pendingPromo.fromR]?.[pendingPromo.fromC]?.color || 'w') : 'w';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="hud-surface-warm rounded-2xl p-3 sm:p-5 max-w-[740px] w-full max-h-[95vh] overflow-y-auto custom-scroll text-[#f6efe4]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#f4c15d] leading-tight">Ajedrez del Árbol</h2>
            <p className="text-xs text-[#e0d4be]">
              {statusText} · Jugada <span className="tabular-nums">{Math.ceil((activeChess.moveCount + 1) / 2)}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => { setMode('online'); setFlipped(myOnlineColor === 'b'); }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                mode === 'online' ? 'bg-[#4f8f54] text-white' : 'bg-[#3e2f22] text-[#e0d4be] hover:bg-[#4e3b2b]'
              }`}
              aria-label="Modo multijugador online"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Online</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('bot');
                setBotState(createInitialChessState());
                setBotColor('b');
                setFlipped(false);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                mode === 'bot' ? 'bg-[#4f8f54] text-white' : 'bg-[#3e2f22] text-[#e0d4be] hover:bg-[#4e3b2b]'
              }`}
              aria-label="Jugar contra bot"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>vs Bot</span>
            </button>
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="p-2 rounded-lg bg-[#3e2f22] hover:bg-[#4e3b2b] text-[#f0dfc0] cursor-pointer"
              aria-label="Girar tablero"
              title="Girar tablero"
            >
              <FlipVertical2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResign}
              disabled={gameOver || (mode === 'online' && !myOnlineColor && Boolean(chess.seats?.w || chess.seats?.b))}
              className="p-2 rounded-lg bg-[#59302a] hover:bg-[#733c34] disabled:opacity-40 text-[#ffd8ce] cursor-pointer"
              aria-label="Rendirse"
              title="Rendirse"
            >
              <Flag className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-2 rounded-lg bg-[#3e2f22] hover:bg-[#4e3b2b] text-[#f0dfc0] cursor-pointer"
              aria-label="Nueva partida de ajedrez"
              title="Nueva partida"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-[#3e2f22] hover:bg-[#4e3b2b] text-[#f0dfc0] cursor-pointer"
              aria-label="Cerrar ajedrez"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Online seats or Bot side selector */}
        <div className="flex flex-wrap items-center gap-2 mb-3 text-xs">
          {mode === 'online' ? (
            <>
              <button
                type="button"
                onClick={() => { onSeat('w'); setFlipped(false); }}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                  myOnlineColor === 'w'
                    ? 'bg-[#efe1c2] text-[#2a1f16] border-[#f4c15d] font-bold'
                    : 'bg-black/25 text-[#e6d7bd] border-white/15 hover:bg-white/10'
                }`}
              >
                Blancas: {chess.seats?.w ? (chess.seats.w.id === mySocketId ? `${myName} (tú)` : chess.seats.w.name) : 'Libre'}
              </button>
              <button
                type="button"
                onClick={() => { onSeat('b'); setFlipped(true); }}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                  myOnlineColor === 'b'
                    ? 'bg-[#362920] text-[#f8ecd6] border-[#f4c15d] font-bold'
                    : 'bg-black/25 text-[#e6d7bd] border-white/15 hover:bg-white/10'
                }`}
              >
                Negras: {chess.seats?.b ? (chess.seats.b.id === mySocketId ? `${myName} (tú)` : chess.seats.b.name) : 'Libre'}
              </button>
              {myOnlineColor && (
                <button
                  type="button"
                  onClick={() => onSeat('spectator')}
                  className="px-2 py-1 rounded-lg bg-black/25 text-[#c8bba4] hover:text-white cursor-pointer"
                >
                  Levantarme
                </button>
              )}
              {!myOnlineColor && (chess.seats?.w || chess.seats?.b) && (
                <span className="text-[11px] text-[#f4c15d]">Modo espectador · elige un asiento libre</span>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-[#d9cbb2]">Juegas con:</span>
              <button
                type="button"
                onClick={() => { setBotColor('b'); setFlipped(false); setBotState(createInitialChessState()); }}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                  botColor === 'b' ? 'bg-[#efe1c2] text-[#2a1f16] border-[#f4c15d] font-bold' : 'bg-black/25 text-[#e6d7bd] border-white/15'
                }`}
              >
                Blancas
              </button>
              <button
                type="button"
                onClick={() => { setBotColor('w'); setFlipped(true); setBotState(createInitialChessState()); }}
                className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                  botColor === 'w' ? 'bg-[#362920] text-[#f8ecd6] border-[#f4c15d] font-bold' : 'bg-black/25 text-[#e6d7bd] border-white/15'
                }`}
              >
                Negras
              </button>
              <span className="text-[11px] text-[#b9aa90] ml-1">
                {myTurnColor === activeChess.turn ? 'Tu turno' : 'Turno del Bot'}
              </span>
            </div>
          )}
        </div>

        {/* Main Layout: Board + Side Panel */}
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_210px] gap-3 sm:gap-4 items-start">
          {/* Board with coordinates */}
          <div className="relative">
            {/* Top captured row (opponent of bottom side) */}
            <div className="flex items-center justify-between min-h-[22px] mb-1 px-1 text-[11px] text-[#ded1b9]">
              <div className="flex items-center flex-wrap gap-0.5">
                {(flipped ? whiteCaptured : blackCaptured).map((pt, i) => (
                  <PieceSVG key={`${pt}-${i}`} piece={{ type: pt, color: flipped ? 'b' : 'w' }} small />
                ))}
              </div>
              {flipped ? matDiff > 0 && <span className="tabular-nums font-bold text-[#f4c15d]">+{matDiff}</span> : matDiff < 0 && <span className="tabular-nums font-bold text-[#f4c15d]">+{-matDiff}</span>}
            </div>

            <div className="grid grid-cols-8 rounded-lg overflow-hidden border-2 border-[#7b5332] aspect-square w-full max-w-[440px] mx-auto shadow-inner">
              {rows.map((r, ri) =>
                cols.map((c, ci) => {
                  const piece = activeChess.board[r][c];
                  const light = (r + c) % 2 === 0;
                  const isSel = selected?.r === r && selected?.c === c;
                  const legalMove = legalMoves.find((m) => m.r === r && m.c === c);
                  const isLast =
                    (activeChess.lastMove?.from[0] === r && activeChess.lastMove?.from[1] === c) ||
                    (activeChess.lastMove?.to[0] === r && activeChess.lastMove?.to[1] === c);
                  const isCheckedKing = checkKingPos?.r === r && checkKingPos?.c === c;
                  const coordFile = ri === 7 ? String.fromCharCode(97 + c) : null;
                  const coordRank = ci === 0 ? String(8 - r) : null;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquare(r, c)}
                      aria-label={`Casilla ${String.fromCharCode(97 + c)}${8 - r}${piece ? ` ${piece.color === 'w' ? 'blanca' : 'negra'} ${piece.type}` : ''}`}
                      className="relative flex items-center justify-center w-full h-full cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isCheckedKing
                          ? '#b53f34'
                          : isSel
                            ? '#d9a441'
                            : isLast
                              ? light ? '#e7d08c' : '#9c7838'
                              : light ? '#eeddbe' : '#7a5234',
                      }}
                    >
                      {coordRank && (
                        <span
                          className="absolute top-0.5 left-1 text-[9px] font-bold leading-none pointer-events-none select-none"
                          style={{ color: light ? '#7a5234' : '#eeddbe' }}
                        >
                          {coordRank}
                        </span>
                      )}
                      {coordFile && (
                        <span
                          className="absolute bottom-0.5 right-1 text-[9px] font-bold leading-none pointer-events-none select-none"
                          style={{ color: light ? '#7a5234' : '#eeddbe' }}
                        >
                          {coordFile}
                        </span>
                      )}
                      {piece && <PieceSVG piece={piece} />}
                      {legalMove && (
                        <span
                          className="absolute rounded-full pointer-events-none"
                          style={{
                            width: piece || legalMove.isEnPassant ? '86%' : '30%',
                            height: piece || legalMove.isEnPassant ? '86%' : '30%',
                            border: piece || legalMove.isEnPassant ? '3px solid rgba(46, 138, 72, 0.9)' : 'none',
                            backgroundColor: piece || legalMove.isEnPassant ? 'transparent' : 'rgba(46, 138, 72, 0.72)',
                          }}
                        />
                      )}
                    </button>
                  );
                }),
              )}
            </div>

            {/* Bottom captured row */}
            <div className="flex items-center justify-between min-h-[22px] mt-1 px-1 text-[11px] text-[#ded1b9]">
              <div className="flex items-center flex-wrap gap-0.5">
                {(flipped ? blackCaptured : whiteCaptured).map((pt, i) => (
                  <PieceSVG key={`${pt}-${i}`} piece={{ type: pt, color: flipped ? 'w' : 'b' }} small />
                ))}
              </div>
              {flipped ? matDiff < 0 && <span className="tabular-nums font-bold text-[#f4c15d]">+{-matDiff}</span> : matDiff > 0 && <span className="tabular-nums font-bold text-[#f4c15d]">+{matDiff}</span>}
            </div>

            {/* Pawn promotion picker overlay */}
            {pendingPromo && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/65 rounded-lg">
                <div className="hud-surface-warm rounded-xl p-4 text-center">
                  <p className="text-xs font-bold text-[#f4c15d] mb-2.5">Elige coronación</p>
                  <div className="flex gap-2">
                    {PROMO_OPTIONS.map((opt) => (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => commitMove(pendingPromo.fromR, pendingPromo.fromC, pendingPromo.toR, pendingPromo.toC, opt.type)}
                        className="flex flex-col items-center gap-1 p-2 rounded-lg bg-[#3b2d21] hover:bg-[#523f2e] border border-[#f4c15d]/30 cursor-pointer"
                        aria-label={`Promover a ${opt.label}`}
                      >
                        <PieceSVG piece={{ type: opt.type, color: promoColor }} />
                        <span className="text-[10px]">{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Side panel: Move History */}
          <div className="bg-black/25 rounded-xl border border-[#ebe0c8]/15 p-3 flex flex-col h-full max-h-[440px]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#f4c15d] mb-2">
              Historial ({activeChess.history?.length || 0})
            </div>
            <div className="flex-1 overflow-y-auto custom-scroll space-y-0.5 text-xs font-mono min-h-[110px]">
              {historyPairs.length === 0 ? (
                <p className="text-[#bfb29b] font-sans text-[11px] py-3">
                  Haz tu primera jugada. Incluye enroque, captura al paso y coronación.
                </p>
              ) : (
                historyPairs.map((pair) => (
                  <div key={pair.num} className="grid grid-cols-[28px_1fr_1fr] gap-1 px-1.5 py-0.5 rounded odd:bg-white/5 tabular-nums">
                    <span className="text-[#a89b85]">{pair.num}.</span>
                    <span className="text-[#f7eedc]">{pair.w || ''}</span>
                    <span className="text-[#dfd0b4]">{pair.b || ''}</span>
                  </div>
                ))
              )}
            </div>
            {gameOver && (
              <button
                type="button"
                onClick={handleReset}
                className="mt-3 w-full py-2 rounded-lg bg-[#4f8f54] hover:bg-[#5da662] text-white text-xs font-bold cursor-pointer"
              >
                Jugar revancha
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
