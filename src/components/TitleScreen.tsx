import React, { useEffect, useState } from 'react';
import { LogIn, Play, Users } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  onStartGuest: (displayName: string, roomCode: string) => void;
  onSignInGoogle: (roomCode: string) => void;
  userEmail?: string | null;
  defaultName: string;
  loadingAuth: boolean;
  authError: string | null;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGuest,
  onSignInGoogle,
  userEmail,
  defaultName,
  loadingAuth,
  authError,
}) => {
  const invitedCode = (() => {
    try {
      const s = new URLSearchParams(window.location.search).get('sala');
      return s ? s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) : '';
    } catch {
      return '';
    }
  })();
  const [name, setName] = useState(defaultName);
  const [roomCode, setRoomCode] = useState(invitedCode || 'BOSQUE-1');
  const [showRoom, setShowRoom] = useState(Boolean(invitedCode));

  useEffect(() => {
    setName(defaultName);
  }, [defaultName]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartGuest(name.trim() || 'Petauro', roomCode.trim().toUpperCase() || 'BOSQUE-1');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [name, roomCode, onStartGuest]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none p-6 md:p-10">
      {/* Asymmetric left scrim for guaranteed contrast over the live 3D treehouse tour */}
      <div
        className="fixed inset-y-0 left-0 w-full md:w-[54%] pointer-events-none"
        style={{
          background: 'linear-gradient(90deg, rgba(16,28,21,0.82) 0%, rgba(16,28,21,0.48) 58%, rgba(16,28,21,0) 100%)',
        }}
      />

      <div className="relative z-10 flex items-center justify-end pointer-events-auto">
        <PWAInstallButton />
      </div>

      {/* Left-aligned Title Lockup & Actions */}
      <div className="relative z-10 max-w-md pointer-events-auto my-auto">
        {/* Bespoke inline SVG crest lockup */}
        <svg viewBox="0 0 420 118" className="w-full max-w-[380px] h-auto mb-3" role="img" aria-label="Sugar Gliders Online">
          <defs>
            <linearGradient id="crestWood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8e8c8" />
              <stop offset="100%" stopColor="#f0bd5e" />
            </linearGradient>
          </defs>
          {/* Minimal gliding wing silhouette */}
          <path
            d="M12 30 C32 10 56 12 68 24 C80 12 104 10 124 30 C102 39 84 40 68 35 C52 40 34 39 12 30 Z"
            fill="#f4c15d"
            opacity="0.92"
          />
          <circle cx="68" cy="24" r="10" fill="#5e3d22" />
          <circle cx="64.5" cy="22.5" r="2" fill="#ffffff" />
          <circle cx="71.5" cy="22.5" r="2" fill="#ffffff" />
          <text
            x="8"
            y="78"
            fontFamily="Fredoka, sans-serif"
            fontSize="44"
            fontWeight="700"
            fill="url(#crestWood)"
            stroke="#16261c"
            strokeWidth="5"
            paintOrder="stroke fill"
            letterSpacing="0.5"
          >
            Sugar Gliders
          </text>
          <text
            x="10"
            y="108"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="20"
            fontWeight="700"
            fill="#cfe8cb"
            stroke="#16261c"
            strokeWidth="3.5"
            paintOrder="stroke fill"
            letterSpacing="5"
          >
            ONLINE
          </text>
        </svg>

        <p className="text-sm text-[#e8dfd0] hud-text-shadow mb-5 leading-relaxed max-w-sm">
          Casa del árbol interactiva, planeo 3D, minijuegos, personalización física y voz de proximidad con amigos.
        </p>

        <div className="space-y-3 max-w-xs">
          <div>
            <label htmlFor="player-name-input" className="block text-xs font-semibold text-[#e6d5b5] mb-1">
              Nombre de tu petauro
            </label>
            <input
              id="player-name-input"
              type="text"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Nube, Canela, Eco"
              className="w-full rounded-lg bg-[#15241b]/90 border border-[#ebe0c8]/30 px-3.5 py-2.5 text-sm text-[#f6efe4] placeholder-[#b9ccb8]/60"
            />
          </div>

          {showRoom && (
            <div>
              <label htmlFor="room-code-input" className="block text-xs font-semibold text-[#e6d5b5] mb-1">
                Código de sala
              </label>
              <input
                id="room-code-input"
                type="text"
                maxLength={16}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="BOSQUE-1"
                className="w-full rounded-lg bg-[#15241b]/90 border border-[#ebe0c8]/30 px-3.5 py-2 text-sm font-mono uppercase text-[#f6efe4]"
              />
              {invitedCode && (
                <p className="text-[11px] text-[#f4c15d] mt-1">
                  Enlace de invitación detectado: entrarás a la sala {roomCode} (máx. 5 jugadores).
                </p>
              )}
            </div>
          )}

          <button
            data-start="true"
            onClick={() => onStartGuest(name.trim() || 'Petauro', roomCode.trim().toUpperCase() || 'BOSQUE-1')}
            className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-[#549a56] hover:bg-[#61ad63] active:scale-[0.98] px-5 py-3 text-base font-bold text-white shadow-lg transition cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Jugar ahora
          </button>

          <div className="flex gap-2">
            <button
              onClick={() => onSignInGoogle(roomCode.trim().toUpperCase() || 'BOSQUE-1')}
              disabled={loadingAuth}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#273d30]/95 hover:bg-[#334f3e] border border-[#ebe0c8]/25 px-3 py-2.5 text-xs font-semibold text-[#f6efe4] transition cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              {loadingAuth ? 'Conectando...' : userEmail ? 'Entrar con cuenta' : 'Entrar con Google'}
            </button>
            <button
              onClick={() => setShowRoom((prev) => !prev)}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#273d30]/95 hover:bg-[#334f3e] border border-[#ebe0c8]/25 px-3 py-2.5 text-xs font-semibold text-[#e6d5b5] transition cursor-pointer"
              aria-label="Elegir código de sala"
            >
              <Users className="w-3.5 h-3.5" />
              Sala
            </button>
          </div>

          {authError && (
            <p className="text-xs text-[#f6b19a] hud-text-shadow">{authError}</p>
          )}
        </div>
      </div>

      {/* Bottom flat inline control hint */}
      <div className="relative z-10 text-xs text-[#e2dacb]/90 hud-text-shadow tracking-wide">
        WASD Moverse · Espacio Saltar / Planear · Shift Correr · E Interactuar · V Cámara · Esc Pausa
      </div>
    </div>
  );
};
