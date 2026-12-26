import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import { applyChessMove, createInitialChessState, resignChess } from '../game/chessRules.ts';
import { hitPingPongBall, createInitialPingPongState } from '../game/pingPongPhysics.ts';
import type {
  BiomeType,
  ChatMessage,
  ChessColor,
  ChessPromotionType,
  ChessState,
  PingPongState,
  PlayerData,
  RoomInfo,
} from '../types.ts';
import {
  DEFAULT_PUBLIC_ROOMS,
  MAX_ROOM_PLAYERS,
  canJoinRoom,
  createSanitizedPlayer,
  generateGuestPeerId,
  getHostPeerId,
  isValidBiome,
  sanitizeRoomCode,
  sanitizeText,
} from './roomLogic.ts';

export interface RealtimeSocketLike {
  readonly id: string | undefined;
  emit(event: string, payload?: unknown): void;
  on(event: string, handler: (...args: unknown[]) => void): void;
  off(event: string, handler?: (...args: unknown[]) => void): void;
  disconnect(): void;
}

export type PeerRoomStatus = 'idle' | 'connecting' | 'host' | 'guest' | 'full' | 'offline';

interface WireEnvelope {
  type: 'event';
  event: string;
  payload?: unknown;
}

const PEER_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

type EventHandler = (...args: unknown[]) => void;

export class PeerRoomClient implements RealtimeSocketLike {
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private listeners = new Map<string, Set<EventHandler>>();
  private incomingCallHandlers = new Set<(call: MediaConnection) => void>();
  private statusHandlers = new Set<(status: PeerRoomStatus, detail?: string) => void>();

  private myId: string | undefined = undefined;
  private role: 'none' | 'host' | 'guest' = 'none';
  private roomId = 'BOSQUE-1';
  private roomName = 'Claro Principal';
  private roomIsPrivate = false;
  private lastJoinPayload: {
    roomId?: string;
    roomName?: string;
    isPrivate?: boolean;
    playerData?: Partial<PlayerData>;
  } | null = null;

  private players = new Map<string, PlayerData>();
  private pingPong: PingPongState = createInitialPingPongState();
  private chess: ChessState = createInitialChessState();
  private chat: ChatMessage[] = [];
  private disposed = false;
  private rejoinTimer: number | null = null;
  private status: PeerRoomStatus = 'idle';
  private connectToken = 0;

  get id(): string | undefined {
    return this.myId;
  }

  getPeer(): Peer | null {
    return this.peer;
  }

  getRole(): 'none' | 'host' | 'guest' {
    return this.role;
  }

  getStatus(): PeerRoomStatus {
    return this.status;
  }

  getConnectedPeerIds(): string[] {
    const out: string[] = [];
    this.players.forEach((p) => {
      if (p.id !== this.myId) out.push(p.id);
    });
    return out;
  }

  onIncomingCall(cb: (call: MediaConnection) => void): () => void {
    this.incomingCallHandlers.add(cb);
    return () => this.incomingCallHandlers.delete(cb);
  }

  onStatusChange(cb: (status: PeerRoomStatus, detail?: string) => void): () => void {
    this.statusHandlers.add(cb);
    cb(this.status);
    return () => this.statusHandlers.delete(cb);
  }

  on(event: string, handler: EventHandler): void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
  }

  off(event: string, handler?: EventHandler): void {
    if (!handler) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.get(event)?.delete(handler);
  }

  private dispatchLocal(event: string, ...args: unknown[]) {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(...args);
      } catch (err) {
        console.warn(`PeerRoom handler error [${event}]:`, err);
      }
    });
  }

  private setStatus(next: PeerRoomStatus, detail?: string) {
    this.status = next;
    this.statusHandlers.forEach((fn) => fn(next, detail));
  }

  private buildRoomList(): RoomInfo[] {
    const list: RoomInfo[] = DEFAULT_PUBLIC_ROOMS.map((r) => ({
      id: r.id,
      name: r.name,
      isPrivate: false,
      playerCount: r.id === this.roomId ? this.players.size : 0,
      biome: r.id === this.roomId ? (this.players.values().next().value?.biome ?? 'lobby') : 'lobby',
      hostName: r.id === this.roomId ? (this.players.values().next().value?.displayName ?? 'Anfitrión') : 'Libre',
    }));
    if (this.roomIsPrivate && !list.some((r) => r.id === this.roomId)) {
      list.unshift({
        id: this.roomId,
        name: this.roomName,
        isPrivate: true,
        playerCount: this.players.size,
        biome: this.players.values().next().value?.biome ?? 'lobby',
        hostName: this.players.values().next().value?.displayName ?? 'Anfitrión',
      });
    }
    return list;
  }

  private teardownPeer(keepRejoin = false) {
    if (!keepRejoin && this.rejoinTimer !== null) {
      window.clearTimeout(this.rejoinTimer);
      this.rejoinTimer = null;
    }
    this.guestConns.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.guestConns.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = 'none';
    this.myId = undefined;
  }

  private joinRoom(payload: {
    roomId?: string;
    roomName?: string;
    isPrivate?: boolean;
    playerData?: Partial<PlayerData>;
  }) {
    this.connectToken += 1;
    const token = this.connectToken;
    this.disposed = false;
    this.lastJoinPayload = payload;
    this.roomId = sanitizeRoomCode(payload.roomId || 'BOSQUE-1');
    this.roomName = sanitizeText(payload.roomName || this.roomId, 28) || this.roomId;
    this.roomIsPrivate = Boolean(payload.isPrivate);

    // Prepare immediate local solo state so the player sees their room right away even if signaling is slow
    this.teardownPeer();
    this.players.clear();
    this.chat = [];
    this.pingPong = createInitialPingPongState();
    this.chess = createInitialChessState();
    this.setStatus('connecting', `Conectando a ${this.roomId}...`);

    const hostPeerId = getHostPeerId(this.roomId);
    const localPlayerData = payload.playerData || {};

    const createHostPeer = () => {
      if (this.disposed || token !== this.connectToken) return;
      const peer = new Peer(hostPeerId, { config: PEER_RTC_CONFIG, debug: 0 });
      this.peer = peer;

      const openTimeout = window.setTimeout(() => {
        if (token !== this.connectToken || this.role !== 'none') return;
        // Offline / PeerJS signaling unreachable — stay playable offline as local room
        this.enterLocalOfflineFallback(localPlayerData);
      }, 6500);

      peer.on('open', (id) => {
        window.clearTimeout(openTimeout);
        if (this.disposed || token !== this.connectToken) {
          peer.destroy();
          return;
        }
        this.role = 'host';
        this.myId = id;
        const selfPlayer = createSanitizedPlayer(id, this.roomId, localPlayerData);
        this.players.set(id, selfPlayer);
        this.setStatus('host', `Sala ${this.roomId} (Anfitrión · 1/${MAX_ROOM_PLAYERS})`);
        this.dispatchLocal('room_joined', {
          roomId: this.roomId,
          roomName: this.roomName,
          isPrivate: this.roomIsPrivate,
          players: Array.from(this.players.values()),
          pingPong: this.pingPong,
          chess: this.chess,
          chat: this.chat,
          rooms: this.buildRoomList(),
          isHost: true,
        });
      });

      peer.on('call', (call) => {
        this.incomingCallHandlers.forEach((cb) => cb(call));
      });

      peer.on('connection', (conn) => {
        if (this.disposed || token !== this.connectToken || this.role !== 'host') {
          conn.close();
          return;
        }
        this.setupGuestConnectionOnHost(conn);
      });

      peer.on('error', (err) => {
        window.clearTimeout(openTimeout);
        if (this.disposed || token !== this.connectToken) return;
        const errType = (err as { type?: string }).type;
        if (errType === 'unavailable-id') {
          // Another player is already hosting this room code — connect as guest!
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          if (this.peer === peer) this.peer = null;
          connectAsGuest(token, hostPeerId, localPlayerData);
          return;
        }
        if (this.role === 'none') {
          this.enterLocalOfflineFallback(localPlayerData);
        } else {
          this.setStatus('offline', 'Reconectando señal P2P...');
        }
      });

      peer.on('disconnected', () => {
        if (this.disposed || token !== this.connectToken) return;
        try {
          peer.reconnect();
        } catch {
          // ignore
        }
      });
    };

    const connectAsGuest = (activeToken: number, targetHostId: string, pData: Partial<PlayerData>) => {
      if (this.disposed || activeToken !== this.connectToken) return;
      const guestId = generateGuestPeerId(this.roomId);
      const peer = new Peer(guestId, { config: PEER_RTC_CONFIG, debug: 0 });
      this.peer = peer;

      const connectTimeout = window.setTimeout(() => {
        if (activeToken !== this.connectToken || this.role !== 'none') return;
        // Host may have gone stale right before disconnect completed — try claiming host once
        this.teardownPeer();
        createHostPeer();
      }, 6500);

      peer.on('open', (id) => {
        if (this.disposed || activeToken !== this.connectToken) {
          peer.destroy();
          return;
        }
        this.myId = id;
        const conn = peer.connect(targetHostId, { reliable: true, serialization: 'json' });
        this.hostConn = conn;

        conn.on('open', () => {
          window.clearTimeout(connectTimeout);
          if (this.disposed || activeToken !== this.connectToken) return;
          this.role = 'guest';
          conn.send({
            type: 'event',
            event: 'join_room',
            payload: {
              roomId: this.roomId,
              roomName: this.roomName,
              isPrivate: this.roomIsPrivate,
              playerData: { ...pData, id },
            },
          } satisfies WireEnvelope);
        });

        conn.on('data', (raw) => {
          const msg = raw as WireEnvelope;
          if (!msg || msg.type !== 'event') return;
          if (msg.event === 'room_full') {
            this.setStatus('full', `Sala ${this.roomId} llena (máx. ${MAX_ROOM_PLAYERS})`);
            this.dispatchLocal('room_full', msg.payload);
            this.teardownPeer();
            this.enterLocalOfflineFallback(pData, true);
            return;
          }
          if (msg.event === 'room_joined') {
            const joined = msg.payload as {
              roomId: string;
              players: PlayerData[];
              rooms?: RoomInfo[];
            };
            this.players.clear();
            (joined.players || []).forEach((p) => this.players.set(p.id, p));
            this.setStatus('guest', `Conectado a ${this.roomId} (${this.players.size}/${MAX_ROOM_PLAYERS})`);
          } else if (msg.event === 'players_update') {
            const list = msg.payload as PlayerData[];
            this.players.clear();
            (list || []).forEach((p) => this.players.set(p.id, p));
            this.setStatus('guest', `Conectado a ${this.roomId} (${this.players.size}/${MAX_ROOM_PLAYERS})`);
          } else if (msg.event === 'player_left') {
            this.players.delete(msg.payload as string);
          }
          this.dispatchLocal(msg.event, msg.payload);
        });

        conn.on('close', () => {
          if (this.disposed || activeToken !== this.connectToken) return;
          if (this.role === 'guest') {
            this.setStatus('connecting', 'El anfitrión salió. Reorganizando sala...');
            this.dispatchLocal('chat_message', {
              id: `${Date.now()}-host-left`,
              senderId: 'system',
              sender: 'Sistema',
              text: 'El anfitrión se desconectó. Intentando mantener la sala activa...',
              timestamp: Date.now(),
              kind: 'system',
            } satisfies ChatMessage);
            this.rejoinTimer = window.setTimeout(() => {
              if (!this.disposed && this.lastJoinPayload) {
                this.joinRoom(this.lastJoinPayload);
              }
            }, 900 + Math.floor(Math.random() * 1400));
          }
        });

        conn.on('error', () => {
          window.clearTimeout(connectTimeout);
          if (this.disposed || activeToken !== this.connectToken) return;
          if (this.role === 'none') {
            this.enterLocalOfflineFallback(pData);
          }
        });
      });

      peer.on('call', (call) => {
        this.incomingCallHandlers.forEach((cb) => cb(call));
      });

      peer.on('error', (err) => {
        window.clearTimeout(connectTimeout);
        if (this.disposed || activeToken !== this.connectToken) return;
        const errType = (err as { type?: string }).type;
        if (errType === 'peer-unavailable' && this.role === 'none') {
          // Host disconnected between check and connect; reclaim host!
          this.teardownPeer();
          createHostPeer();
          return;
        }
        if (this.role === 'none') {
          this.enterLocalOfflineFallback(pData);
        }
      });
    };

    createHostPeer();
  }

  private enterLocalOfflineFallback(pData: Partial<PlayerData>, keepFullStatus = false) {
    if (!this.myId) this.myId = `local-${Math.random().toString(36).slice(2, 8)}`;
    this.role = 'host';
    const selfPlayer = createSanitizedPlayer(this.myId, this.roomId, pData);
    this.players.set(this.myId, selfPlayer);
    if (!keepFullStatus) {
      this.setStatus('offline', 'Modo local (sin señal P2P)');
    }
    this.dispatchLocal('room_joined', {
      roomId: this.roomId,
      roomName: this.roomName,
      isPrivate: this.roomIsPrivate,
      players: Array.from(this.players.values()),
      pingPong: this.pingPong,
      chess: this.chess,
      chat: this.chat,
      rooms: this.buildRoomList(),
      isHost: true,
    });
  }

  private setupGuestConnectionOnHost(conn: DataConnection) {
    const guestId = conn.peer;

    conn.on('open', () => {
      if (!canJoinRoom(this.players.keys(), guestId, MAX_ROOM_PLAYERS)) {
        try {
          conn.send({
            type: 'event',
            event: 'room_full',
            payload: { roomId: this.roomId, maxPlayers: MAX_ROOM_PLAYERS },
          } satisfies WireEnvelope);
        } catch {
          // ignore
        }
        window.setTimeout(() => conn.close(), 120);
        return;
      }
      this.guestConns.set(guestId, conn);
    });

    conn.on('data', (raw) => {
      const msg = raw as WireEnvelope;
      if (!msg || msg.type !== 'event') return;
      this.handleEventOnHost(guestId, msg.event, msg.payload);
    });

    const handleLeave = () => {
      if (!this.guestConns.has(guestId) && !this.players.has(guestId)) return;
      this.guestConns.delete(guestId);
      const departing = this.players.get(guestId);
      this.players.delete(guestId);

      let seatChanged = false;
      if (this.chess.seats.w?.id === guestId) {
        this.chess.seats.w = null;
        seatChanged = true;
      }
      if (this.chess.seats.b?.id === guestId) {
        this.chess.seats.b = null;
        seatChanged = true;
      }

      this.broadcastFromHost('player_left', guestId);
      this.broadcastFromHost('players_update', Array.from(this.players.values()));
      this.broadcastFromHost('rooms_update', this.buildRoomList());
      if (seatChanged) this.broadcastFromHost('chess_update', this.chess);
      if (departing) {
        const sysMsg: ChatMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: 'system',
          sender: 'Sistema',
          text: `${departing.displayName} salió de la sala.`,
          timestamp: Date.now(),
          kind: 'system',
        };
        this.chat.push(sysMsg);
        if (this.chat.length > 60) this.chat.shift();
        this.broadcastFromHost('chat_message', sysMsg);
      }
      this.setStatus('host', `Sala ${this.roomId} (Anfitrión · ${this.players.size}/${MAX_ROOM_PLAYERS})`);
    };

    conn.on('close', handleLeave);
    conn.on('error', handleLeave);
  }

  private sendToPeer(peerId: string, event: string, payload?: unknown) {
    if (peerId === this.myId) {
      this.dispatchLocal(event, payload);
      return;
    }
    const conn = this.guestConns.get(peerId);
    if (conn && conn.open) {
      conn.send({ type: 'event', event, payload } satisfies WireEnvelope);
    }
  }

  private broadcastFromHost(event: string, payload?: unknown, exceptId?: string) {
    if (exceptId !== this.myId) {
      this.dispatchLocal(event, payload);
    }
    this.guestConns.forEach((conn, id) => {
      if (id === exceptId || !conn.open) return;
      conn.send({ type: 'event', event, payload } satisfies WireEnvelope);
    });
  }

  private handleEventOnHost(senderId: string, event: string, rawPayload: unknown) {
    const data = (rawPayload || {}) as Record<string, unknown>;

    if (event === 'join_room' || event === 'join_game') {
      if (!canJoinRoom(this.players.keys(), senderId, MAX_ROOM_PLAYERS)) {
        this.sendToPeer(senderId, 'room_full', { roomId: this.roomId, maxPlayers: MAX_ROOM_PLAYERS });
        return;
      }
      const pData = (data.playerData || data) as Partial<PlayerData>;
      const safePlayer = createSanitizedPlayer(senderId, this.roomId, pData);
      this.players.set(senderId, safePlayer);

      const joinPayload = {
        roomId: this.roomId,
        roomName: this.roomName,
        isPrivate: this.roomIsPrivate,
        players: Array.from(this.players.values()),
        pingPong: this.pingPong,
        chess: this.chess,
        chat: this.chat.slice(-40),
        rooms: this.buildRoomList(),
      };
      this.sendToPeer(senderId, 'room_joined', joinPayload);
      this.broadcastFromHost('players_update', Array.from(this.players.values()), senderId);
      this.broadcastFromHost('rooms_update', this.buildRoomList());

      const welcome: ChatMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: 'system',
        sender: 'Sistema',
        text: `${safePlayer.displayName} se unió a la sala (${this.players.size}/${MAX_ROOM_PLAYERS}).`,
        timestamp: Date.now(),
        kind: 'system',
      };
      this.chat.push(welcome);
      if (this.chat.length > 60) this.chat.shift();
      this.broadcastFromHost('chat_message', welcome);
      this.setStatus('host', `Sala ${this.roomId} (Anfitrión · ${this.players.size}/${MAX_ROOM_PLAYERS})`);
      return;
    }

    if (event === 'get_rooms') {
      this.sendToPeer(senderId, 'rooms_update', this.buildRoomList());
      return;
    }

    const p = this.players.get(senderId);
    if (!p) return;

    if (event === 'player_move') {
      if (typeof data.x === 'number' && Number.isFinite(data.x)) p.x = Math.max(-85, Math.min(85, data.x));
      if (typeof data.y === 'number' && Number.isFinite(data.y)) p.y = Math.max(-5, Math.min(50, data.y));
      if (typeof data.z === 'number' && Number.isFinite(data.z)) p.z = Math.max(-85, Math.min(85, data.z));
      if (typeof data.rotY === 'number' && Number.isFinite(data.rotY)) p.rotY = data.rotY;
      if (typeof data.anim === 'string') p.anim = data.anim.slice(0, 16) as PlayerData['anim'];
      if (isValidBiome(data.biome)) p.biome = data.biome as BiomeType;
      if (typeof data.carryingFruit === 'boolean') p.carryingFruit = data.carryingFruit;
      this.broadcastFromHost(
        'player_moved',
        {
          id: p.id,
          x: p.x,
          y: p.y,
          z: p.z,
          rotY: p.rotY,
          anim: p.anim,
          biome: p.biome,
          carryingFruit: p.carryingFruit,
        },
        senderId,
      );
      return;
    }

    if (event === 'update_profile') {
      if (data.displayName) p.displayName = sanitizeText(data.displayName, 24) || p.displayName;
      if (data.customization) p.customization = data.customization as PlayerData['customization'];
      if (typeof data.coins === 'number') p.coins = Math.max(0, Math.floor(data.coins));
      if (typeof data.highScore === 'number') p.highScore = Math.max(0, Math.floor(data.highScore));
      this.broadcastFromHost('players_update', Array.from(this.players.values()));
      return;
    }

    if (event === 'send_chat') {
      const text = sanitizeText(data.text, 240);
      if (!text) return;
      const entry: ChatMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId,
        sender: p.displayName,
        text,
        timestamp: Date.now(),
        kind: data.kind === 'emote' || data.kind === 'share' ? data.kind : 'chat',
      };
      this.chat.push(entry);
      if (this.chat.length > 60) this.chat.shift();
      this.broadcastFromHost('chat_message', entry);
      return;
    }

    if (event === 'send_emote') {
      const safeEmote = sanitizeText(rawPayload, 20);
      if (!safeEmote) return;
      p.lastEmote = { type: safeEmote, at: Date.now() };
      this.broadcastFromHost('player_emote', { id: senderId, emote: safeEmote, sender: p.displayName });
      return;
    }

    if (event === 'share_fruit') {
      let receiver: PlayerData | null = null;
      let bestDist = 8;
      this.players.forEach((other) => {
        if (other.id === senderId || other.biome !== p.biome) return;
        const d = Math.hypot(other.x - p.x, other.z - p.z);
        if (d < bestDist) {
          bestDist = d;
          receiver = other;
        }
      });
      if (receiver) {
        const rec = receiver as PlayerData;
        this.sendToPeer(rec.id, 'fruit_received', { from: p.displayName, coins: 15 });
        const sysMsg: ChatMessage = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: 'system',
          sender: 'Árbol',
          text: `${p.displayName} compartió una fruta con ${rec.displayName}.`,
          timestamp: Date.now(),
          kind: 'share',
        };
        this.chat.push(sysMsg);
        if (this.chat.length > 60) this.chat.shift();
        this.broadcastFromHost('chat_message', sysMsg);
      }
      return;
    }

    if (event === 'play_note') {
      const freq = Number(data.freq);
      if (!Number.isFinite(freq) || freq < 100 || freq > 2000) return;
      this.broadcastFromHost('note_played', { freq, barIndex: Number(data.barIndex) || 0 }, senderId);
      return;
    }

    if (event === 'tag_transfer') {
      const itId = typeof data.itId === 'string' ? sanitizeText(data.itId, 64) : null;
      const itName = typeof data.itName === 'string' ? sanitizeText(data.itName, 28) : 'Petauro';
      if (!itId) return;
      this.broadcastFromHost('tag_update', { itId, itName });
      return;
    }

    if (event === 'pingpong_hit') {
      const hx = typeof data.x === 'number' ? data.x : this.pingPong.x;
      const hz = typeof data.z === 'number' ? data.z : this.pingPong.z;
      this.pingPong = hitPingPongBall(this.pingPong, hx, hz, senderId, 6.2);
      this.broadcastFromHost('pingpong_update', this.pingPong);
      return;
    }

    if (event === 'pingpong_sync') {
      if (typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number') {
        this.pingPong = {
          x: data.x,
          y: data.y,
          z: data.z,
          vx: Number(data.vx) || 0,
          vy: Number(data.vy) || 0,
          vz: Number(data.vz) || 0,
          scoreA: Math.max(0, Math.min(99, Number(data.scoreA) || 0)),
          scoreB: Math.max(0, Math.min(99, Number(data.scoreB) || 0)),
          lastHitter: typeof data.lastHitter === 'string' ? data.lastHitter : null,
          active: Boolean(data.active),
        };
        this.broadcastFromHost('pingpong_update', this.pingPong, senderId);
      }
      return;
    }

    if (event === 'chess_seat') {
      const requested = data.color as ChessColor | 'spectator';
      if (this.chess.seats.w?.id === senderId) this.chess.seats.w = null;
      if (this.chess.seats.b?.id === senderId) this.chess.seats.b = null;
      if (requested === 'w' && (!this.chess.seats.w || this.chess.seats.w.id === senderId)) {
        this.chess.seats.w = { id: senderId, name: p.displayName };
      } else if (requested === 'b' && (!this.chess.seats.b || this.chess.seats.b.id === senderId)) {
        this.chess.seats.b = { id: senderId, name: p.displayName };
      }
      this.broadcastFromHost('chess_update', this.chess);
      return;
    }

    if (event === 'chess_move') {
      const seatsTaken = Boolean(this.chess.seats.w || this.chess.seats.b);
      if (seatsTaken) {
        const expected = this.chess.turn === 'w' ? this.chess.seats.w : this.chess.seats.b;
        if (!expected || expected.id !== senderId) {
          this.sendToPeer(senderId, 'chess_update', this.chess);
          return;
        }
      }
      const promoRaw = data.promotion;
      const promotion: ChessPromotionType =
        promoRaw === 'r' || promoRaw === 'b' || promoRaw === 'n' || promoRaw === 'q' ? promoRaw : 'q';
      const next = applyChessMove(
        this.chess,
        Number(data.fromR),
        Number(data.fromC),
        Number(data.toR),
        Number(data.toC),
        promotion,
      );
      if (next) {
        this.chess = next;
        this.broadcastFromHost('chess_update', this.chess);
      } else {
        this.sendToPeer(senderId, 'chess_update', this.chess);
      }
      return;
    }

    if (event === 'chess_resign') {
      const seatColor: ChessColor | null =
        this.chess.seats.w?.id === senderId
          ? 'w'
          : this.chess.seats.b?.id === senderId
            ? 'b'
            : data.color === 'w' || data.color === 'b'
              ? data.color
              : null;
      if (!seatColor) return;
      this.chess = resignChess(this.chess, seatColor);
      this.broadcastFromHost('chess_update', this.chess);
      return;
    }

    if (event === 'chess_reset') {
      const prevSeats = this.chess.seats;
      this.chess = createInitialChessState();
      this.chess.seats = { w: prevSeats.w, b: prevSeats.b };
      this.broadcastFromHost('chess_update', this.chess);
      return;
    }

    if (event === 'voice_state') {
      if (data.channel === 'off' || data.channel === 'proximity' || data.channel === 'party') {
        p.voiceChannel = data.channel;
      }
      if (typeof data.speaking === 'boolean') p.speaking = data.speaking;
      this.broadcastFromHost(
        'voice_peer_state',
        { id: senderId, voiceChannel: p.voiceChannel, speaking: p.speaking },
        senderId,
      );
    }
  }

  emit(event: string, payload?: unknown): void {
    if (event === 'join_room' || event === 'join_game') {
      this.joinRoom(
        (payload || {}) as {
          roomId?: string;
          roomName?: string;
          isPrivate?: boolean;
          playerData?: Partial<PlayerData>;
        },
      );
      return;
    }

    if (event === 'get_rooms') {
      this.dispatchLocal('rooms_update', this.buildRoomList());
      return;
    }

    if (this.role === 'host' && this.myId) {
      this.handleEventOnHost(this.myId, event, payload);
      return;
    }

    if (this.role === 'guest' && this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'event', event, payload } satisfies WireEnvelope);
      return;
    }

    // If offline/before host connection opened, keep chat & local actions responsive
    if (event === 'send_chat') {
      const d = (payload || {}) as { text?: string };
      const text = sanitizeText(d.text, 240);
      if (text) {
        this.dispatchLocal('chat_message', {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: this.myId || 'local',
          sender: this.lastJoinPayload?.playerData?.displayName || 'Petauro',
          text,
          timestamp: Date.now(),
          kind: 'chat',
        } satisfies ChatMessage);
      }
    }
  }

  disconnect(): void {
    this.disposed = true;
    this.teardownPeer();
    this.listeners.clear();
    this.incomingCallHandlers.clear();
    this.statusHandlers.clear();
  }
}
