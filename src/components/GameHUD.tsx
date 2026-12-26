import React, { useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Copy,
  Gamepad2,
  Hand,
  LogOut,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Music,
  Pause,
  Play,
  Plus,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type {
  BiomeType,
  ChatMessage,
  FriendEntry,
  GliderAnim,
  MinigameId,
  MinigameState,
  MusicSnapshot,
  PingPongState,
  PlayerData,
  RoomInfo,
  VoiceChannel,
} from '../types';
import { GAME_MUSIC_TRACKS } from '../audio/soundFX';
import { BIOME_META, MINIGAMES } from '../game/worldData';
import { PWAInstallButton } from './PWAInstallButton';

interface GameHUDProps {
  roomId: string;
  roomStatusLabel: string;
  rooms: RoomInfo[];
  players: PlayerData[];
  biome: BiomeType;
  coins: number;
  highScore: number;
  stamina: number;
  cameraMode: 'third' | 'first';
  friendCode: string;
  signedIn: boolean;
  friends: FriendEntry[];
  chatMessages: ChatMessage[];
  minigame: MinigameState;
  pingPong: PingPongState;
  nearbyPrompt: string | null;
  nearbyStationLabel: string | null;
  toast: string | null;
  voiceChannel: VoiceChannel;
  micMuted: boolean;
  voiceVolume: number;
  voiceError: string | null;
  musicEnabled: boolean;
  music: MusicSnapshot;
  isSwinging: boolean;
  isVineSwinging: boolean;
  isResting: boolean;
  isHanging: boolean;
  isClimbing: boolean;
  carryingFruit: boolean;
  playingPingPong: boolean;
  isOffline: boolean;
  onToggleCamera: () => void;
  onToggleMusic: () => void;
  onMusicPrev: () => void;
  onMusicNext: () => void;
  onMusicSelect: (idx: number) => void;
  onMusicVolume: (v: number) => void;
  onExitActivity: (kind: 'swing' | 'vine' | 'rest' | 'hang' | 'climb' | 'fruit' | 'pingpong') => void;
  onPause: () => void;
  onSendChat: (text: string) => void;
  onEmote: (emote: GliderAnim) => void;
  onChangeBiome: (biome: BiomeType) => void;
  onStartMinigame: (id: MinigameId) => void;
  onCancelMinigame: () => void;
  onOpenChess: () => void;
  onJoinRoom: (roomId: string, isPrivate?: boolean, roomName?: string) => void;
  onCopyInvite: () => void;
  onAddFriend: (code: string) => void;
  onRemoveFriend: (friendUid: string) => void;
  onChangeVoiceChannel: (channel: VoiceChannel) => void;
  onToggleMicMute: () => void;
  onChangeVoiceVolume: (v: number) => void;
  onInteract: () => void;
  onDockOpenChange?: (open: boolean) => void;
}

type DockTab = 'chat' | 'voice' | 'music' | 'rooms' | 'friends' | 'maps' | 'games' | 'emotes';

export const GameHUD: React.FC<GameHUDProps> = ({
  roomId,
  roomStatusLabel,
  rooms,
  players,
  biome,
  coins,
  stamina,
  cameraMode,
  friendCode,
  signedIn,
  friends,
  chatMessages,
  minigame,
  pingPong,
  nearbyPrompt,
  nearbyStationLabel,
  toast,
  voiceChannel,
  micMuted,
  voiceVolume,
  voiceError,
  musicEnabled,
  music,
  isSwinging,
  isVineSwinging,
  isResting,
  isHanging,
  isClimbing,
  carryingFruit,
  playingPingPong,
  isOffline,
  onToggleCamera,
  onToggleMusic,
  onMusicPrev,
  onMusicNext,
  onMusicSelect,
  onMusicVolume,
  onExitActivity,
  onPause,
  onSendChat,
  onEmote,
  onChangeBiome,
  onStartMinigame,
  onCancelMinigame,
  onOpenChess,
  onJoinRoom,
  onCopyInvite,
  onAddFriend,
  onRemoveFriend,
  onChangeVoiceChannel,
  onToggleMicMute,
  onChangeVoiceVolume,
  onInteract,
  onDockOpenChange,
}) => {
  const [dockOpen, setDockOpen] = useState(false);
  const toggleDock = (next: boolean) => {
    setDockOpen(next);
    onDockOpenChange?.(next);
  };
  const [tab, setTab] = useState<DockTab>('chat');
  const [chatText, setChatText] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [friendInput, setFriendInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  React.useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreenLandscape = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        await orientation?.lock?.('landscape').catch(() => {});
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // fullscreen/orientation lock may be blocked on some browsers
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const tabs: { id: DockTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'chat', label: 'Chat', Icon: MessageSquare },
    { id: 'voice', label: 'Voz', Icon: Mic },
    { id: 'music', label: 'Música', Icon: Music },
    { id: 'rooms', label: 'Salas', Icon: Users },
    { id: 'friends', label: 'Amigos', Icon: UserPlus },
    { id: 'maps', label: 'Mapas', Icon: Compass },
    { id: 'games', label: 'Juegos', Icon: Gamepad2 },
    { id: 'emotes', label: 'Gestos', Icon: Sparkles },
  ];

  const emotes: { id: GliderAnim; label: string }[] = [
    { id: 'wave', label: 'Saludar' },
    { id: 'cheer', label: 'Saltar' },
    { id: 'scratch', label: 'Rascarse' },
    { id: 'stretch', label: 'Estirarse' },
    { id: 'sleep', label: 'Dormir' },
  ];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Compact perimeter clusters */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-left player readout */}
        <div className="hud-surface rounded-xl px-3.5 py-2 pointer-events-auto flex items-center gap-3.5 text-[#f6efe4]">
          <div>
            <div className="text-[11px] font-medium text-[#d4ccb9] tracking-wide">
              {BIOME_META[biome].shortName} · {roomId} · <span className="tabular-nums">{Math.min(5, players.length || 1)}/5</span>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <div className="flex items-center gap-1 text-sm font-bold text-[#f4c15d] tabular-nums">
                <Coins className="w-4 h-4" />
                <span>{coins}</span>
              </div>
              <div className="flex items-center gap-1.5" aria-label={`Energía ${stamina}%`}>
                <Wind className="w-3.5 h-3.5 text-[#9ee6b8]" />
                <div className="w-16 h-2 rounded-full bg-black/40 overflow-hidden">
                  <div
                    className="h-full bg-[#73c987] transition-all duration-150"
                    style={{ width: `${stamina}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Center active minigame / ping pong badge */}
        {minigame.phase === 'active' && minigame.id ? (
          <div
            className={`rounded-xl px-4 py-2 pointer-events-auto flex items-center gap-3 sm:gap-4 text-[#f6efe4] ${
              minigame.id === 'tag' && minigame.tagIsLocalIt
                ? 'bg-[#6e2420]/95 border border-[#ff9b8f]/60 shadow-lg'
                : 'hud-surface-warm'
            }`}
          >
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-[#f4c15d] font-semibold flex items-center gap-1.5">
                <span>{MINIGAMES.find((m) => m.id === minigame.id)?.shortName}</span>
                {minigame.id === 'tag' && minigame.tagIsLocalIt && (
                  <span className="px-1.5 py-0.5 rounded bg-[#a8322a] text-[9px] text-white font-bold">
                    ERES LA MANCHA
                  </span>
                )}
              </div>
              <div className="text-lg font-display font-bold tabular-nums leading-tight">
                {minigame.score}/{minigame.target}
              </div>
              {minigame.hintText && (
                <div className="text-[11px] font-semibold text-[#ffe8bd] truncate max-w-[160px] sm:max-w-[220px]">
                  {minigame.hintText}
                </div>
              )}
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] uppercase tracking-wider text-[#d9cfb9]">Tiempo</div>
              <div className="text-lg font-mono font-semibold tabular-nums leading-tight">
                {Math.ceil(minigame.timeLeft)}s
              </div>
            </div>
            <button
              onClick={onCancelMinigame}
              className="text-xs px-2.5 py-1.5 rounded-lg bg-[#593629] hover:bg-[#704434] text-[#f6efe4] cursor-pointer shrink-0"
            >
              Salir
            </button>
          </div>
        ) : pingPong.active ? (
          <div className="hud-surface rounded-xl px-3.5 py-1.5 text-xs text-[#f6efe4] tabular-nums">
            Ping Pong · {pingPong.scoreA} - {pingPong.scoreB}
          </div>
        ) : null}

        {/* Top-right compact square utility icons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <PWAInstallButton compact className="h-10 hidden sm:flex" />
          <button
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); toggleFullscreenLandscape(); }}
            className="hud-surface w-10 h-10 rounded-xl flex items-center justify-center text-[#f6efe4] hover:bg-[#2a4534] cursor-pointer"
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa horizontal'}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Activar pantalla completa horizontal'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onToggleCamera(); }}
            className="hud-surface w-10 h-10 rounded-xl flex items-center justify-center text-[#f6efe4] hover:bg-[#2a4534]"
            title={`Cambiar cámara (${cameraMode === 'third' ? '3ra' : '1ra'} persona) [V]`}
            aria-label="Cambiar cámara primera o tercera persona"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onToggleMicMute(); }}
            className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
              voiceChannel === 'off'
                ? 'hud-surface text-[#c7beaa]'
                : micMuted
                  ? 'bg-[#8f3831] border-[#e88a7d]/40 text-white'
                  : 'bg-[#367549] border-[#a8ebb6]/40 text-white'
            }`}
            aria-label={micMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
          >
            {micMuted || voiceChannel === 'off' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onToggleMusic(); }}
            className={`hud-surface w-10 h-10 rounded-xl flex items-center justify-center hover:bg-[#2a4534] ${musicEnabled ? 'text-[#f4c15d]' : 'text-[#9ea89e]'}`}
            aria-label={musicEnabled ? 'Silenciar música' : 'Activar música'}
          >
            {musicEnabled ? <Music className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            tabIndex={-1}
            onClick={(e) => { e.currentTarget.blur(); onPause(); }}
            className="hud-surface w-10 h-10 rounded-xl flex items-center justify-center text-[#f6efe4] hover:bg-[#2a4534]"
            aria-label="Pausa"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Offline banner */}
      {isOffline && (
        <div className="self-center hud-surface-warm px-3.5 py-1.5 rounded-lg text-xs text-[#ffd79e]">
          Sin conexión · Usando modo local en caché
        </div>
      )}

      {/* Toast, explicit stop-activity buttons & contextual world prompt */}
      <div className="flex flex-col items-center gap-2 mt-auto mb-2 pointer-events-none">
        {toast && (
          <div className="hud-surface-warm px-4 py-2 rounded-xl text-xs font-semibold text-[#f8e7c2]">
            {toast}
          </div>
        )}
        {nearbyStationLabel && (
          <div className="hud-surface px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#f4c15d]">
            {nearbyStationLabel}
          </div>
        )}
        {(isSwinging || isVineSwinging || isResting || isHanging || isClimbing || carryingFruit || playingPingPong) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
            {isSwinging && (
              <button
                type="button"
                onClick={() => onExitActivity('swing')}
                className="px-4 py-2 rounded-xl bg-[#a64739] hover:bg-[#be5242] border border-[#f8d0a8]/40 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Dejar de amacarse</span>
              </button>
            )}
            {isVineSwinging && (
              <button
                type="button"
                onClick={() => onExitActivity('vine')}
                className="px-4 py-2 rounded-xl bg-[#a64739] hover:bg-[#be5242] border border-[#f8d0a8]/40 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Soltar liana</span>
              </button>
            )}
            {isResting && (
              <button
                type="button"
                onClick={() => onExitActivity('rest')}
                className="px-4 py-2 rounded-xl bg-[#a64739] hover:bg-[#be5242] border border-[#f8d0a8]/40 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Dejar de descansar</span>
              </button>
            )}
            {isHanging && (
              <button
                type="button"
                onClick={() => onExitActivity('hang')}
                className="px-4 py-2 rounded-xl bg-[#a64739] hover:bg-[#be5242] border border-[#f8d0a8]/40 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Soltar rama</span>
              </button>
            )}
            {isClimbing && (
              <button
                type="button"
                onClick={() => onExitActivity('climb')}
                className="px-4 py-2 rounded-xl bg-[#a64739] hover:bg-[#be5242] border border-[#f8d0a8]/40 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Bajar del tronco</span>
              </button>
            )}
            {playingPingPong && (
              <button
                type="button"
                onClick={() => onExitActivity('pingpong')}
                className="px-3.5 py-2 rounded-xl bg-[#8f4c31] hover:bg-[#a65a3c] border border-[#f4c15d]/35 text-xs font-semibold text-white flex items-center gap-1.5 shadow cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir de Ping Pong</span>
              </button>
            )}
            {carryingFruit && (
              <button
                type="button"
                onClick={() => onExitActivity('fruit')}
                className="px-3.5 py-2 rounded-xl bg-[#5c482c] hover:bg-[#735935] border border-[#f4c15d]/35 text-xs font-semibold text-[#f8e7c2] flex items-center gap-1.5 shadow cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Soltar fruta</span>
              </button>
            )}
          </div>
        )}
        {nearbyPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto hud-surface-warm px-4 py-2 rounded-xl text-xs font-semibold text-[#f6efe4] flex items-center gap-2 hover:bg-[#3d2d20] cursor-pointer"
          >
            <Hand className="w-3.5 h-3.5 text-[#f4c15d]" />
            <span>{nearbyPrompt}</span>
          </button>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="flex flex-col items-center w-full max-w-3xl mx-auto pointer-events-auto">
        <button
          onClick={() => toggleDock(!dockOpen)}
          className="hud-surface rounded-t-xl border-b-0 px-4 py-1.5 text-xs font-semibold text-[#efe4cf] flex items-center gap-1.5 hover:bg-[#274031] cursor-pointer"
          aria-expanded={dockOpen}
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'Ocultar panel' : 'Chat, Voz, Salas y Juegos'}</span>
        </button>

        {dockOpen && (
          <div className="hud-surface w-full rounded-2xl p-3 text-[#f6efe4]">
            <div className="flex gap-1 overflow-x-auto pb-2 mb-2 border-b border-[#ebe0c8]/15">
              {tabs.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    tab === id
                      ? 'bg-[#4f8f54] text-white'
                      : 'text-[#d9d0be] hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {tab === 'chat' && (
              <div className="space-y-2">
                <div className="h-28 overflow-y-auto custom-scroll bg-black/25 rounded-lg p-2.5 space-y-1 text-xs">
                  {chatMessages.length === 0 ? (
                    <p className="text-[#c5baa3] text-center py-6">Saluda a otros petauros en esta sala.</p>
                  ) : (
                    chatMessages.map((m) => (
                      <div key={m.id} className={m.kind === 'system' ? 'text-[#a5d9ae]' : m.kind === 'share' ? 'text-[#f4c15d]' : 'text-[#f2eadb]'}>
                        <span className="font-semibold text-[#f4c15d]">{m.sender}: </span>
                        <span>{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Escribe un mensaje..."
                    className="flex-1 rounded-lg bg-black/30 border border-[#ebe0c8]/25 px-3 py-2 text-xs text-[#f6efe4] placeholder-[#c5baa3]/60"
                  />
                  <button
                    type="submit"
                    aria-label="Enviar mensaje"
                    className="px-3.5 py-2 rounded-lg bg-[#4f8f54] hover:bg-[#5ca562] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Enviar
                  </button>
                </form>
              </div>
            )}

            {tab === 'voice' && (
              <div className="space-y-3 text-xs">
                <div className="flex gap-2">
                  {([
                    { id: 'off', label: 'Apagado' },
                    { id: 'proximity', label: 'Voz de proximidad' },
                    { id: 'party', label: 'Voz normal (sala)' },
                  ] as { id: VoiceChannel; label: string }[]).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onChangeVoiceChannel(opt.id)}
                      className={`flex-1 py-2 px-2 rounded-lg font-semibold transition cursor-pointer ${
                        voiceChannel === opt.id
                          ? 'bg-[#4f8f54] text-white'
                          : 'bg-black/25 text-[#d9d0be] hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <Volume2 className="w-4 h-4 text-[#f4c15d] shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={voiceVolume}
                    onChange={(e) => onChangeVoiceVolume(Number(e.target.value))}
                    className="flex-1 accent-[#f4c15d]"
                    aria-label="Volumen de voz"
                  />
                  <span className="w-10 text-right tabular-nums">{Math.round(voiceVolume * 100)}%</span>
                </div>
                <p className="text-[11px] text-[#cdc3b0]">
                  Voz P2P directa con <strong>PeerJS + WebRTC</strong> (audio espacial HRTF en proximidad, sin servidor y sin pasar por Firebase).
                </p>
                {voiceError && <p className="text-[11px] text-[#f6b19a]">{voiceError}</p>}
              </div>
            )}

            {tab === 'music' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2 bg-black/25 rounded-xl p-2.5">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#f4c15d] font-semibold">Reproduciendo</div>
                    <div className="font-semibold text-[#f6efe4] truncate">{music.trackTitle}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={onMusicPrev}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      aria-label="Canción anterior"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleMusic}
                      className="w-9 h-8 rounded-lg bg-[#4f8f54] hover:bg-[#5ca562] flex items-center justify-center text-white cursor-pointer"
                      aria-label={music.enabled && music.isPlaying ? 'Pausar música' : 'Reproducir música'}
                    >
                      {music.enabled && music.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                    </button>
                    <button
                      type="button"
                      onClick={onMusicNext}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      aria-label="Siguiente canción"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Volume2 className="w-4 h-4 text-[#f4c15d] shrink-0" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={music.volume}
                    onChange={(e) => onMusicVolume(Number(e.target.value))}
                    className="flex-1 accent-[#f4c15d]"
                    aria-label="Volumen de música"
                  />
                  <span className="w-10 text-right tabular-nums">{Math.round(music.volume * 100)}%</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {GAME_MUSIC_TRACKS.map((tr, idx) => (
                    <button
                      key={tr.src}
                      type="button"
                      onClick={() => onMusicSelect(idx)}
                      className={`px-2.5 py-2 rounded-lg text-left border transition cursor-pointer ${
                        music.trackIndex === idx
                          ? 'bg-[#366642] border-[#f4c15d]/60 text-white font-semibold'
                          : 'bg-black/25 border-white/10 text-[#d8ceb8] hover:bg-white/10'
                      }`}
                    >
                      <div className="text-[10px] text-[#f4c15d]">Pista {idx + 1}</div>
                      <div className="truncate">{tr.title}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'rooms' && (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 bg-black/25 rounded-lg px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#f4c15d] font-semibold">Sala actual (PeerJS · Máx. 5)</div>
                    <div className="text-xs font-semibold truncate">{roomStatusLabel || `${roomId} · ${Math.min(5, players.length || 1)}/5`}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onCopyInvite();
                      setCopiedInvite(true);
                      window.setTimeout(() => setCopiedInvite(false), 1800);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#4f8f54] hover:bg-[#5ca562] text-white font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedInvite ? 'Copiado' : 'Invitar'}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-24 overflow-y-auto custom-scroll">
                  {rooms.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => onJoinRoom(r.id, false, r.name)}
                      className={`p-2 rounded-lg text-left border transition cursor-pointer ${
                        roomId === r.id
                          ? 'bg-[#366642] border-[#f4c15d]/50'
                          : 'bg-black/25 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-semibold text-[#f6efe4]">{r.name}</div>
                      <div className="text-[11px] text-[#cfc5b0]">{r.id} · <span className="tabular-nums">{r.playerCount}/5</span> jugadores</div>
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Código privado"
                    className="flex-1 min-w-[120px] rounded-lg bg-black/30 border border-[#ebe0c8]/25 px-2.5 py-1.5 font-mono text-xs"
                  />
                  <button
                    onClick={() => { if (joinCode.trim()) { onJoinRoom(joinCode.trim(), true); setJoinCode(''); } }}
                    className="px-3 py-1.5 rounded-lg bg-[#3e6b4f] hover:bg-[#497e5d] font-semibold"
                  >
                    Unirse
                  </button>
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="Nueva sala"
                    className="flex-1 min-w-[120px] rounded-lg bg-black/30 border border-[#ebe0c8]/25 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    onClick={() => {
                      const code = `PRIV-${Math.floor(100 + Math.random() * 899)}`;
                      onJoinRoom(code, true, newRoomName.trim() || 'Sala Privada');
                      setNewRoomName('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#b3783b] hover:bg-[#c68746] text-white font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Privada
                  </button>
                </div>
              </div>
            )}

            {tab === 'friends' && (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-[#e6d5b5]">
                  <span>Tu código: <strong className="font-mono text-[#f4c15d]">{friendCode}</strong></span>
                  {!signedIn && <span className="text-[11px] text-[#c7beaa]">Inicia con Google para sincronizar</span>}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={friendInput}
                    onChange={(e) => setFriendInput(e.target.value.toUpperCase())}
                    placeholder="Código SG-XXXX"
                    className="flex-1 rounded-lg bg-black/30 border border-[#ebe0c8]/25 px-3 py-1.5 font-mono text-xs"
                  />
                  <button
                    onClick={() => { if (friendInput.trim()) { onAddFriend(friendInput.trim()); setFriendInput(''); } }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#4f8f54] hover:bg-[#5ca562] text-white font-semibold"
                  >
                    Agregar
                  </button>
                </div>
                <div className="max-h-24 overflow-y-auto custom-scroll space-y-1">
                  {friends.length === 0 ? (
                    <p className="text-[#c5baa3] py-2">Aún no tienes amigos guardados.</p>
                  ) : (
                    friends.map((f) => (
                      <div key={f.friendUid} className="flex items-center justify-between bg-black/25 rounded-lg px-3 py-1.5">
                        <span><strong>{f.displayName}</strong> · <span className="font-mono text-[#f4c15d]">{f.friendCode}</span></span>
                        <button
                          onClick={() => onRemoveFriend(f.friendUid)}
                          className="text-[#e6a496] hover:text-white"
                          aria-label={`Eliminar amigo ${f.displayName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'maps' && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                {(['lobby', 'tropical', 'nocturnal', 'autumn', 'snowy'] as BiomeType[]).map((b) => (
                  <button
                    key={b}
                    onClick={() => onChangeBiome(b)}
                    className={`py-2.5 px-2 rounded-lg font-semibold transition cursor-pointer ${
                      biome === b
                        ? 'bg-[#4f8f54] text-white'
                        : 'bg-black/25 text-[#dfd6c3] hover:bg-white/10'
                    }`}
                  >
                    {BIOME_META[b].shortName}
                  </button>
                ))}
                <p className="col-span-full text-[11px] text-[#cdc3b0] pt-1">
                  Personaliza tu petauro caminando y saltando sobre el espejo, tazones de tinte, palanca y percheros al oeste de la fogata.
                </p>
              </div>
            )}

            {tab === 'games' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto custom-scroll text-xs">
                <button
                  onClick={() => { onOpenChess(); toggleDock(false); }}
                  className="text-left p-2.5 rounded-lg bg-[#4a3723] hover:bg-[#5f472e] border border-[#f4c15d]/35 transition cursor-pointer sm:col-span-2"
                >
                  <div className="font-semibold text-[#f4c15d]">Ajedrez del Árbol (Online y vs Bot)</div>
                  <div className="text-[11px] text-[#e5d9c3]">En tiempo real: enroque, captura al paso, coronación y modo contra Bot.</div>
                </button>
                {MINIGAMES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => { onStartMinigame(m.id); toggleDock(false); }}
                    className="text-left p-2.5 rounded-lg bg-black/25 hover:bg-[#356341] border border-white/10 transition cursor-pointer"
                  >
                    <div className="font-semibold text-[#f4c15d]">{m.name}</div>
                    <div className="text-[11px] text-[#d9d0be] line-clamp-1">{m.description}</div>
                  </button>
                ))}
              </div>
            )}

            {tab === 'emotes' && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs">
                {emotes.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => onEmote(e.id)}
                    className="py-2.5 px-2 rounded-lg bg-black/25 hover:bg-[#4f8f54] text-[#f6efe4] font-semibold transition cursor-pointer"
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
};
