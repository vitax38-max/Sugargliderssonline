import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PeerRoomClient } from './net/peerRoom';
import { DEFAULT_PUBLIC_ROOMS, MAX_ROOM_PLAYERS, buildInviteUrl, sanitizeRoomCode } from './net/roomLogic';
import type { User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  testConnection,
  generateFriendCode,
  loadOrCreatePlayerRecord,
  saveProfileToCloud,
  saveStatsToCloud,
  recordMatchToCloud,
  loadFriends,
  addFriendByCode,
  removeFriend,
} from './firebase';
import { GameCanvas, type GameControllerHandle } from './game/GameCanvas';
import { TitleScreen } from './components/TitleScreen';
import { GameHUD } from './components/GameHUD';
import { ChessModal } from './components/ChessModal';
import { TouchControls } from './components/TouchControls';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SpatialVoiceManager } from './audio/voiceChat';
import { soundFX } from './audio/soundFX';
import { createInitialChessState } from './game/chessRules';
import { createInitialPingPongState } from './game/pingPongPhysics';
import { MINIGAMES } from './game/worldData';
import { Pause as PauseIcon, Play as PlayIcon, RotateCw, SkipBack, SkipForward, Volume2, X } from 'lucide-react';
import type {
  BiomeType,
  ChatMessage,
  ChessColor,
  ChessPromotionType,
  ChessState,
  Customization,
  FriendEntry,
  GliderAnim,
  MinigameId,
  MinigameState,
  MusicSnapshot,
  PingPongState,
  PlayerData,
  PlayerStats,
  RoomInfo,
  VoiceChannel,
} from './types';

type AppState = 'title' | 'playing' | 'paused' | 'gameover';

const LOCAL_PROFILE_KEY = 'sugar_gliders_local_v1';

const DEFAULT_CUSTOMIZATION: Customization = {
  furColor: '#8b6240',
  bellyColor: '#f4e9d6',
  eyeColor: '#1c1b1d',
  earStyle: 'pointed',
  accessory: 'leaf',
  pattern: 'classic',
};

function readLocalSave(): {
  displayName: string;
  friendCode: string;
  customization: Customization;
  coins: number;
  highScore: number;
} {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        displayName: String(parsed.displayName || 'Petauro'),
        friendCode: String(parsed.friendCode || generateFriendCode()),
        customization: { ...DEFAULT_CUSTOMIZATION, ...(parsed.customization || {}) },
        coins: Number(parsed.coins) || 50,
        highScore: Number(parsed.highScore) || 0,
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return {
    displayName: 'Petauro',
    friendCode: generateFriendCode(),
    customization: DEFAULT_CUSTOMIZATION,
    coins: 50,
    highScore: 0,
  };
}

function writeLocalSave(data: {
  displayName: string;
  friendCode: string;
  customization: Customization;
  coins: number;
  highScore: number;
}) {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

function MainGame() {
  const initialLocal = useRef(readLocalSave());
  const [gameState, setGameState] = useState<AppState>('title');
  const [dockOpen, setDockOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(initialLocal.current.displayName);
  const [friendCode, setFriendCode] = useState(initialLocal.current.friendCode);
  const [customization, setCustomization] = useState<Customization>(initialLocal.current.customization);
  const [coins, setCoins] = useState(initialLocal.current.coins);
  const [highScore, setHighScore] = useState(initialLocal.current.highScore);
  const [stats, setStats] = useState<PlayerStats>({
    uid: 'guest',
    glidesTotal: 0,
    fruitsCollected: 0,
    bubblesPopped: 0,
    minigamesWon: 0,
    minigamesPlayed: 0,
  });
  const [friends, setFriends] = useState<FriendEntry[]>([]);

  const initialInvitedRoom = (() => {
    try {
      const s = new URLSearchParams(window.location.search).get('sala');
      return s ? sanitizeRoomCode(s) : 'BOSQUE-1';
    } catch {
      return 'BOSQUE-1';
    }
  })();
  const [roomId, setRoomId] = useState(initialInvitedRoom);
  const [roomStatusLabel, setRoomStatusLabel] = useState(`Conectando a ${initialInvitedRoom}...`);
  const [rooms, setRooms] = useState<RoomInfo[]>(
    DEFAULT_PUBLIC_ROOMS.map((r) => ({
      id: r.id,
      name: r.name,
      isPrivate: false,
      playerCount: r.id === initialInvitedRoom ? 1 : 0,
      biome: 'lobby',
      hostName: r.id === initialInvitedRoom ? 'Tú' : 'Libre',
    })),
  );
  const [players, setPlayers] = useState<PlayerData[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [biome, setBiome] = useState<BiomeType>('lobby');
  const [cameraMode, setCameraMode] = useState<'third' | 'first'>('third');
  const [stamina, setStamina] = useState(100);
  const [nearbyPrompt, setNearbyPrompt] = useState<string | null>(null);
  const [nearbyStationLabel, setNearbyStationLabel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicSnap, setMusicSnap] = useState<MusicSnapshot>(() => soundFX.getMusicSnapshot());
  const [isSwinging, setIsSwinging] = useState(false);
  const [isVineSwinging, setIsVineSwinging] = useState(false);
  const [isResting, setIsResting] = useState(false);
  const [isHanging, setIsHanging] = useState(false);
  const [isClimbing, setIsClimbing] = useState(false);
  const [carryingFruit, setCarryingFruit] = useState(false);
  const [playingPingPong, setPlayingPingPong] = useState(false);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [showRotateHint, setShowRotateHint] = useState(false);
  const [rotateHintDismissed, setRotateHintDismissed] = useState(false);

  const [chess, setChess] = useState<ChessState>(createInitialChessState);
  const [chessOpen, setChessOpen] = useState(false);
  const [pingPong, setPingPong] = useState<PingPongState>(createInitialPingPongState);
  const [minigame, setMinigame] = useState<MinigameState>({
    id: null,
    phase: 'idle',
    timeLeft: 0,
    duration: 0,
    score: 0,
    target: 0,
    biome: 'lobby',
    leaderboard: [],
  });
  const [lastResult, setLastResult] = useState<{
    id: MinigameId;
    score: number;
    won: boolean;
    durationSec: number;
  } | null>(null);

  const [voiceChannel, setVoiceChannel] = useState<VoiceChannel>('off');
  const [micMuted, setMicMuted] = useState(true);
  const [voiceVolume, setVoiceVolume] = useState(0.85);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const gameRef = useRef<GameControllerHandle>(null);
  const socketRef = useRef<PeerRoomClient | null>(null);
  const voiceRef = useRef<SpatialVoiceManager | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Mirror state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  // Online/offline listeners & music state subscription
  useEffect(() => {
    const onOn = () => setIsOffline(false);
    const onOff = () => setIsOffline(true);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    const unsubMusic = soundFX.subscribeMusic((snap) => {
      setMusicSnap(snap);
      setMusicEnabled(snap.enabled);
    });
    const checkOrientation = () => {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      const portrait = window.innerHeight > window.innerWidth;
      setShowRotateHint(coarse && portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      unsubMusic();
    };
  }, []);

  // Verify Firestore connection & listen to Firebase Auth
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) return;
      try {
        const rec = await loadOrCreatePlayerRecord(fbUser, customization);
        setDisplayName(rec.displayName);
        setFriendCode(rec.friendCode);
        setCustomization(rec.customization);
        setCoins(rec.coins);
        setHighScore(rec.highScore);
        setStats(rec.stats);
        gameRef.current?.applyCustomizationLocal(rec.customization);
        const fList = await loadFriends(fbUser.uid);
        setFriends(fList);
      } catch (err) {
        console.warn('No se pudo cargar el perfil en la nube:', err);
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced save to localStorage + Firestore
  const scheduleSave = useCallback(
    (next: { displayName: string; friendCode: string; customization: Customization; coins: number; highScore: number }) => {
      writeLocalSave(next);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        if (auth.currentUser) {
          saveProfileToCloud(auth.currentUser.uid, {
            displayName: next.displayName,
            customization: next.customization,
            coins: next.coins,
            highScore: next.highScore,
          }).catch(() => {});
        }
      }, 1200);
    },
    [],
  );

  // Initialize PeerJS P2P 5-player room transport + WebRTC spatial voice manager
  useEffect(() => {
    const room = new PeerRoomClient();
    socketRef.current = room;

    const voice = new SpatialVoiceManager(() => {});
    voice.attachPeerRoom(room);
    voiceRef.current = voice;

    const unsubStatus = room.onStatusChange((status, detail) => {
      if (detail) setRoomStatusLabel(detail);
      else if (status === 'idle') setRoomStatusLabel('Listo para conectar');
    });

    room.on('room_full', (raw) => {
      const info = raw as { roomId?: string; maxPlayers?: number };
      showToast(`La sala ${info?.roomId || ''} está llena (máx. ${info?.maxPlayers || MAX_ROOM_PLAYERS} jugadores). Crea una sala privada.`);
    });

    room.on('room_joined', (raw) => {
      const data = raw as {
        roomId: string;
        players?: PlayerData[];
        rooms?: RoomInfo[];
        chat?: ChatMessage[];
        pingPong?: PingPongState;
        chess?: ChessState;
      };
      setRoomId(data.roomId);
      setPlayers(data.players || []);
      if (data.rooms) setRooms(data.rooms);
      setChatMessages(data.chat || []);
      if (data.pingPong) {
        setPingPong(data.pingPong);
        gameRef.current?.syncPingPongFromServer(data.pingPong);
      }
      if (data.chess) {
        setChess(data.chess);
        gameRef.current?.syncChessFromServer(data.chess);
      }
      gameRef.current?.syncRemotePlayers(data.players || [], room.id || '');
    });

    room.on('rooms_update', (list) => setRooms(list as RoomInfo[]));
    room.on('players_update', (list) => {
      const arr = list as PlayerData[];
      setPlayers(arr);
      gameRef.current?.syncRemotePlayers(arr, room.id || '');
    });
    room.on('player_moved', (data) => {
      gameRef.current?.handleRemoteMoved(data as Partial<PlayerData> & { id: string });
    });
    room.on('player_emote', (raw) => {
      const { id, emote, sender } = raw as { id: string; emote: string; sender?: string };
      gameRef.current?.handleRemoteEmote(id, emote);
      setChatMessages((prev) => [
        ...prev.slice(-49),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: id,
          sender: sender || 'Petauro',
          text: `hizo un gesto (${emote})`,
          timestamp: Date.now(),
          kind: 'emote',
        },
      ]);
    });
    room.on('chat_message', (msg) => {
      setChatMessages((prev) => [...prev.slice(-49), msg as ChatMessage]);
    });
    room.on('pingpong_update', (pp) => {
      const state = pp as PingPongState;
      setPingPong(state);
      gameRef.current?.syncPingPongFromServer(state);
    });
    room.on('chess_update', (ch) => {
      const state = ch as ChessState;
      setChess(state);
      gameRef.current?.syncChessFromServer(state);
      soundFX.playChessClack();
    });
    room.on('note_played', (raw) => {
      const { barIndex, freq } = raw as { barIndex: number; freq: number };
      gameRef.current?.playRemoteNote(barIndex, freq);
    });
    room.on('tag_update', (raw) => {
      const { itId, itName } = raw as { itId?: string | null; itName?: string | null };
      gameRef.current?.syncTagFromServer(itId ?? null, itName ?? null);
    });
    room.on('voice_peer_state', (raw) => {
      const { id, voiceChannel: ch, speaking } = raw as { id: string; voiceChannel?: VoiceChannel; speaking?: boolean };
      setPlayers((prev) =>
        prev.map((p) => (p.id === id ? { ...p, voiceChannel: ch ?? p.voiceChannel, speaking: speaking ?? p.speaking } : p)),
      );
    });
    room.on('fruit_received', (raw) => {
      const { from, coins: bonus } = raw as { from: string; coins?: number };
      soundFX.playFruit();
      setCoins((c) => c + (bonus || 15));
      showToast(`${from} compartió una fruta contigo (+${bonus || 15} monedas).`);
    });

    return () => {
      unsubStatus();
      voice.dispose();
      room.disconnect();
    };
  }, [showToast]);

  // Escape / P pause shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (document.activeElement?.tagName === 'INPUT') return;
        if (chessOpen) {
          setChessOpen(false);
          return;
        }
        setGameState((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chessOpen]);

  const enterGame = useCallback(
    (chosenName: string, targetRoom: string, activeUser?: User | null, fromGesture = true) => {
      const finalName = chosenName.trim().slice(0, 24) || 'Petauro';
      const finalRoom = targetRoom.trim().toUpperCase() || 'BOSQUE-1';
      setDisplayName(finalName);
      setRoomId(finalRoom);
      if (fromGesture) soundFX.unlock();
      (document.activeElement as HTMLElement | null)?.blur?.();
      setGameState('playing');
      socketRef.current?.emit('join_room', {
        roomId: finalRoom,
        playerData: {
          uid: activeUser?.uid || user?.uid || 'guest',
          displayName: finalName,
          friendCode,
          customization,
          coins,
          highScore,
          biome,
        },
      });
      scheduleSave({ displayName: finalName, friendCode, customization, coins, highScore });
    },
    [user, friendCode, customization, coins, highScore, biome, scheduleSave],
  );

  // Support ?autostart=1 for instant entry & automated browser verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      enterGame(displayName, roomId, undefined, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleSignIn = async (targetRoom: string) => {
    setAuthError(null);
    setLoadingAuth(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const rec = await loadOrCreatePlayerRecord(result.user, customization);
      setUser(result.user);
      setDisplayName(rec.displayName);
      setFriendCode(rec.friendCode);
      setCustomization(rec.customization);
      setCoins(rec.coins);
      setHighScore(rec.highScore);
      setStats(rec.stats);
      gameRef.current?.applyCustomizationLocal(rec.customization);
      const fList = await loadFriends(result.user.uid);
      setFriends(fList);
      enterGame(rec.displayName, targetRoom, result.user);
    } catch {
      setAuthError('No se pudo abrir Google Sign-In. Puedes jugar como invitado ahora.');
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleCustomizationChanged = useCallback(
    (next: Customization, label: string) => {
      setCustomization(next);
      showToast(`Aplicado: ${label}`);
      socketRef.current?.emit('update_profile', { displayName, customization: next, coins, highScore });
      scheduleSave({ displayName, friendCode, customization: next, coins, highScore });
    },
    [displayName, friendCode, coins, highScore, scheduleSave, showToast],
  );

  const handleFruitCollected = useCallback(
    (amount: number, golden: boolean) => {
      setCoins((prev) => {
        const nextCoins = prev + amount;
        const nextHigh = Math.max(highScore, nextCoins);
        if (nextHigh > highScore) setHighScore(nextHigh);
        scheduleSave({ displayName, friendCode, customization, coins: nextCoins, highScore: nextHigh });
        return nextCoins;
      });
      setStats((prev) => {
        const ns = { ...prev, fruitsCollected: prev.fruitsCollected + 1 };
        if (auth.currentUser) saveStatsToCloud(ns).catch(() => {});
        return ns;
      });
      showToast(golden ? `Fruta dorada (+${amount} monedas)` : `Fruta recogida (+${amount} monedas)`);
    },
    [displayName, friendCode, customization, highScore, scheduleSave, showToast],
  );

  const handleBubblePopped = useCallback(() => {
    setCoins((c) => c + 3);
    setStats((prev) => {
      const ns = { ...prev, bubblesPopped: prev.bubblesPopped + 1 };
      if (auth.currentUser) saveStatsToCloud(ns).catch(() => {});
      return ns;
    });
  }, []);

  const handleGlideCount = useCallback(() => {
    setStats((prev) => {
      const ns = { ...prev, glidesTotal: prev.glidesTotal + 1 };
      if (auth.currentUser) saveStatsToCloud(ns).catch(() => {});
      return ns;
    });
  }, []);

  const handleMinigameFinished = useCallback(
    (res: { id: MinigameId; biome: BiomeType; score: number; won: boolean; durationSec: number }) => {
      const reward = res.won ? 60 : 15;
      setCoins((prev) => {
        const nextCoins = prev + reward;
        const nextHigh = Math.max(highScore, nextCoins);
        setHighScore(nextHigh);
        scheduleSave({ displayName, friendCode, customization, coins: nextCoins, highScore: nextHigh });
        return nextCoins;
      });
      setStats((prev) => {
        const ns = {
          ...prev,
          minigamesPlayed: prev.minigamesPlayed + 1,
          minigamesWon: prev.minigamesWon + (res.won ? 1 : 0),
        };
        if (auth.currentUser) {
          saveStatsToCloud(ns).catch(() => {});
          recordMatchToCloud(auth.currentUser.uid, res.id, res.biome, res.score, res.won, res.durationSec).catch(() => {});
        }
        return ns;
      });
      setLastResult({ id: res.id, score: res.score, won: res.won, durationSec: res.durationSec });
      setGameState('gameover');
    },
    [displayName, friendCode, customization, highScore, scheduleSave],
  );

  const handleChangeVoiceChannel = async (channel: VoiceChannel) => {
    setVoiceError(null);
    if (!voiceRef.current) return;
    const peerIds = players.filter((p) => p.id !== socketRef.current?.id).map((p) => p.id);
    const res = await voiceRef.current.setChannel(channel, peerIds);
    if (!res.ok) {
      setVoiceError(res.error || 'No se pudo activar la voz.');
      setVoiceChannel('off');
      setMicMuted(true);
      return;
    }
    setVoiceChannel(channel);
    setMicMuted(channel === 'off');
    showToast(channel === 'off' ? 'Voz desactivada' : channel === 'proximity' ? 'Voz de proximidad activa' : 'Voz normal de sala activa');
  };

  const handleToggleMicMute = () => {
    if (voiceChannel === 'off') {
      handleChangeVoiceChannel('proximity');
      return;
    }
    const next = !micMuted;
    setMicMuted(next);
    voiceRef.current?.setMuted(next);
  };

  const handleAddFriend = async (code: string) => {
    if (!auth.currentUser) {
      showToast('Inicia sesión con Google para guardar amigos.');
      return;
    }
    const added = await addFriendByCode(auth.currentUser.uid, code);
    if (!added) {
      showToast('No se encontró ningún petauro con ese código.');
      return;
    }
    setFriends((prev) => (prev.some((f) => f.friendUid === added.friendUid) ? prev : [...prev, added]));
    showToast(`${added.displayName} añadido a tus amigos.`);
  };

  const handleRemoveFriend = async (friendUid: string) => {
    if (!auth.currentUser) return;
    await removeFriend(auth.currentUser.uid, friendUid);
    setFriends((prev) => prev.filter((f) => f.friendUid !== friendUid));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#182b20]">
      <GameCanvas
        ref={gameRef}
        gameState={gameState}
        initialCustomization={customization}
        displayName={displayName}
        socketRef={socketRef}
        voiceRef={voiceRef}
        onHUDTick={(snap) => {
          setBiome(snap.biome);
          setCameraMode(snap.cameraMode);
          setStamina(snap.stamina);
          setIsSwinging(snap.isSwinging);
          setIsVineSwinging(snap.isVineSwinging);
          setIsResting(snap.isResting);
          setIsHanging(snap.isHanging);
          setIsClimbing(snap.isClimbing);
          setCarryingFruit(snap.carryingFruit);
          setPlayingPingPong(snap.playingPingPong);
          setNearbyPrompt(snap.nearbyPrompt);
          setNearbyStationLabel(snap.nearbyStationLabel);
          setPingPong(snap.pingPong);
          setMinigame(snap.minigame);
        }}
        onCustomizationChanged={handleCustomizationChanged}
        onFruitCollected={handleFruitCollected}
        onBubblePopped={handleBubblePopped}
        onGlideCount={handleGlideCount}
        onMinigameFinished={handleMinigameFinished}
        onOpenChess={() => setChessOpen(true)}
        onToast={showToast}
      />

      {gameState === 'title' && (
        <TitleScreen
          onStartGuest={(name, code) => enterGame(name, code)}
          onSignInGoogle={handleGoogleSignIn}
          userEmail={user?.email}
          defaultName={displayName}
          loadingAuth={loadingAuth}
          authError={authError}
        />
      )}

      {gameState === 'playing' && (
        <>
          <GameHUD
            roomId={roomId}
            roomStatusLabel={roomStatusLabel}
            rooms={rooms}
            players={players}
            biome={biome}
            coins={coins}
            highScore={highScore}
            stamina={stamina}
            cameraMode={cameraMode}
            friendCode={friendCode}
            signedIn={Boolean(user)}
            friends={friends}
            chatMessages={chatMessages}
            minigame={minigame}
            pingPong={pingPong}
            nearbyPrompt={nearbyPrompt}
            nearbyStationLabel={nearbyStationLabel}
            toast={toast}
            voiceChannel={voiceChannel}
            micMuted={micMuted}
            voiceVolume={voiceVolume}
            voiceError={voiceError}
            musicEnabled={musicEnabled}
            music={musicSnap}
            isSwinging={isSwinging}
            isVineSwinging={isVineSwinging}
            isResting={isResting}
            isHanging={isHanging}
            isClimbing={isClimbing}
            carryingFruit={carryingFruit}
            playingPingPong={playingPingPong}
            isOffline={isOffline}
            onToggleCamera={() => gameRef.current?.toggleCamera()}
            onToggleMusic={() => soundFX.togglePlayPause()}
            onMusicPrev={() => soundFX.prevTrack()}
            onMusicNext={() => soundFX.nextTrack()}
            onMusicSelect={(idx) => { soundFX.unlock(); soundFX.setMusicEnabled(true); soundFX.selectTrack(idx, true); }}
            onMusicVolume={(v) => soundFX.setMusicVolume(v)}
            onExitActivity={(kind) => gameRef.current?.exitActivity(kind)}
            onPause={() => setGameState('paused')}
            onSendChat={(text) => socketRef.current?.emit('send_chat', { text })}
            onEmote={(emote: GliderAnim) => gameRef.current?.triggerEmote(emote)}
            onChangeBiome={(b) => { gameRef.current?.setBiome(b); setBiome(b); }}
            onStartMinigame={(id) => gameRef.current?.startMinigame(id)}
            onCancelMinigame={() => gameRef.current?.cancelMinigame()}
            onOpenChess={() => setChessOpen(true)}
            onJoinRoom={(rId, isPrivate, rName) => {
              socketRef.current?.emit('join_room', {
                roomId: rId,
                roomName: rName,
                isPrivate,
                playerData: {
                  uid: user?.uid || 'guest',
                  displayName,
                  friendCode,
                  customization,
                  coins,
                  highScore,
                  biome,
                },
              });
              showToast(`Conectando a sala ${rId} (máx. ${MAX_ROOM_PLAYERS})...`);
            }}
            onCopyInvite={() => {
              const link = buildInviteUrl(roomId);
              if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(link).then(
                  () => showToast(`Enlace copiado para la sala ${roomId}`),
                  () => showToast(`Comparte el código de sala: ${roomId}`),
                );
              } else {
                showToast(`Comparte el código de sala: ${roomId}`);
              }
            }}
            onAddFriend={handleAddFriend}
            onRemoveFriend={handleRemoveFriend}
            onChangeVoiceChannel={handleChangeVoiceChannel}
            onToggleMicMute={handleToggleMicMute}
            onChangeVoiceVolume={(v) => { setVoiceVolume(v); voiceRef.current?.setVolume(v); }}
            onInteract={() => gameRef.current?.triggerInteract()}
            onDockOpenChange={setDockOpen}
          />

          {!dockOpen && (
            <TouchControls
              onMove={(x, z) => gameRef.current?.setTouchMove(x, z)}
              onJump={(held) => gameRef.current?.setTouchJump(held)}
              onSprint={(held) => gameRef.current?.setTouchSprint(held)}
              onInteract={() => gameRef.current?.triggerInteract()}
              onToggleCamera={() => gameRef.current?.toggleCamera()}
              activeActionHint={isClimbing || isHanging || isVineSwinging || Boolean(nearbyPrompt)}
            />
          )}

          {showRotateHint && !rotateHintDismissed && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 hud-surface-warm rounded-xl px-3.5 py-2 flex items-center gap-2.5 text-xs text-[#f8e7c2] shadow-lg max-w-[92vw]">
              <RotateCw className="w-4 h-4 text-[#f4c15d] shrink-0" />
              <span className="font-medium">Gira tu dispositivo en horizontal para jugar mejor.</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await document.documentElement.requestFullscreen?.();
                    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
                    await orientation?.lock?.('landscape').catch(() => {});
                  } catch {
                    // ignore
                  }
                  setRotateHintDismissed(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#4f8f54] hover:bg-[#5ca562] text-white font-semibold shrink-0 cursor-pointer"
              >
                Girar
              </button>
              <button
                type="button"
                onClick={() => setRotateHintDismissed(true)}
                className="p-1 text-[#d9cfb9] hover:text-white cursor-pointer"
                aria-label="Cerrar aviso de rotación"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      {chessOpen && gameState === 'playing' && (
        <ChessModal
          chess={chess}
          mySocketId={socketRef.current?.id || ''}
          myName={displayName}
          onMove={(fromR, fromC, toR, toC, promotion?: ChessPromotionType) => {
            soundFX.playChessClack();
            socketRef.current?.emit('chess_move', { fromR, fromC, toR, toC, promotion });
          }}
          onSeat={(color: ChessColor | 'spectator') => socketRef.current?.emit('chess_seat', { color })}
          onResign={(color: ChessColor) => socketRef.current?.emit('chess_resign', { color })}
          onReset={() => socketRef.current?.emit('chess_reset')}
          onClose={() => setChessOpen(false)}
        />
      )}

      {gameState === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
          <div className="hud-surface-warm max-w-sm w-full rounded-2xl p-6 text-[#f6efe4]">
            <h2 className="font-display text-2xl font-bold text-[#f4c15d] mb-1">Pausa</h2>
            <p className="text-xs text-[#dfd5c1] mb-4">
              {displayName} · Código {friendCode}
            </p>
            <div className="grid grid-cols-3 gap-2 mb-5 text-center">
              <div className="bg-black/25 rounded-xl p-2.5">
                <div className="text-lg font-display font-bold tabular-nums">{stats.fruitsCollected}</div>
                <div className="text-[11px] text-[#cfc4ae]">Frutas</div>
              </div>
              <div className="bg-black/25 rounded-xl p-2.5">
                <div className="text-lg font-display font-bold tabular-nums">{stats.glidesTotal}</div>
                <div className="text-[11px] text-[#cfc4ae]">Planeos</div>
              </div>
              <div className="bg-black/25 rounded-xl p-2.5">
                <div className="text-lg font-display font-bold tabular-nums">{stats.minigamesWon}</div>
                <div className="text-[11px] text-[#cfc4ae]">Victorias</div>
              </div>
            </div>
            {/* Compact Music Player in Pause Menu */}
            <div className="bg-black/25 rounded-xl p-3 mb-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-[#f4c15d] font-semibold">Música del bosque</div>
                  <div className="text-xs font-semibold truncate">{musicSnap.trackTitle}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => soundFX.prevTrack()}
                    className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    aria-label="Canción anterior"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => soundFX.togglePlayPause()}
                    className="w-8 h-7 rounded-lg bg-[#4f8f54] hover:bg-[#5ea463] flex items-center justify-center text-white cursor-pointer"
                    aria-label={musicSnap.enabled && musicSnap.isPlaying ? 'Pausar música' : 'Reproducir música'}
                  >
                    {musicSnap.enabled && musicSnap.isPlaying ? <PauseIcon className="w-3.5 h-3.5" /> : <PlayIcon className="w-3.5 h-3.5 fill-current" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => soundFX.nextTrack()}
                    className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    aria-label="Siguiente canción"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Volume2 className="w-3.5 h-3.5 text-[#f4c15d] shrink-0" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={musicSnap.volume}
                  onChange={(e) => soundFX.setMusicVolume(Number(e.target.value))}
                  className="flex-1 accent-[#f4c15d]"
                  aria-label="Volumen de música"
                />
                <span className="text-[11px] tabular-nums w-8 text-right">{Math.round(musicSnap.volume * 100)}%</span>
              </div>
            </div>
            <div className="space-y-2">
              <button
                onClick={() => setGameState('playing')}
                className="w-full py-2.5 rounded-xl bg-[#4f8f54] hover:bg-[#5ea463] font-bold text-white cursor-pointer"
              >
                Reanudar
              </button>
              <PWAInstallButton className="w-full py-2.5" />
              <button
                onClick={() => { gameRef.current?.setBiome('lobby'); setGameState('playing'); }}
                className="w-full py-2.5 rounded-xl bg-[#2e4938] hover:bg-[#3a5c46] font-semibold text-[#f6efe4] cursor-pointer"
              >
                Volver a la Casa del Árbol
              </button>
              <button
                onClick={() => {
                  if (user) signOut(auth).catch(() => {});
                  setGameState('title');
                }}
                className="w-full py-2 rounded-xl bg-black/25 hover:bg-black/40 text-xs font-semibold text-[#e0d4be]"
              >
                {user ? 'Cerrar sesión y volver al inicio' : 'Pantalla de título'}
              </button>
            </div>
          </div>
        </div>
      )}

      {gameState === 'gameover' && lastResult && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="hud-surface-warm max-w-sm w-full rounded-2xl p-6 text-center text-[#f6efe4]">
            <h2 className="font-display text-2xl font-bold text-[#f4c15d] mb-1">
              {lastResult.won ? 'Desafío completado' : 'Tiempo finalizado'}
            </h2>
            <p className="text-sm text-[#e5dac6] mb-5">
              {MINIGAMES.find((m) => m.id === lastResult.id)?.name}
            </p>
            <div className="grid grid-cols-3 gap-2 mb-5">
              <div className="bg-black/25 rounded-xl p-2.5">
                <div className="text-xl font-display font-bold tabular-nums">{lastResult.score}</div>
                <div className="text-[11px] text-[#cfc4ae]">Objetivos</div>
              </div>
              <div className="bg-black/25 rounded-xl p-2.5">
                <div className="text-xl font-display font-bold tabular-nums">{lastResult.durationSec}s</div>
                <div className="text-[11px] text-[#cfc4ae]">Tiempo</div>
              </div>
              <div className="bg-black/25 rounded-xl p-2.5">
                <div className="text-xl font-display font-bold tabular-nums text-[#f4c15d]">+{lastResult.won ? 60 : 15}</div>
                <div className="text-[11px] text-[#cfc4ae]">Monedas</div>
              </div>
            </div>
            <div className="space-y-2">
              <button
                data-start="true"
                onClick={() => {
                  setGameState('playing');
                  gameRef.current?.startMinigame(lastResult.id);
                }}
                className="w-full py-2.5 rounded-xl bg-[#4f8f54] hover:bg-[#5ea463] font-bold text-white"
              >
                Jugar de nuevo
              </button>
              <button
                onClick={() => {
                  gameRef.current?.cancelMinigame();
                  gameRef.current?.setBiome('lobby');
                  setGameState('playing');
                }}
                className="w-full py-2.5 rounded-xl bg-[#2e4938] hover:bg-[#3a5c46] font-semibold text-[#f6efe4]"
              >
                Regresar al Lobby
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainGame />
    </ErrorBoundary>
  );
}
