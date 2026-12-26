import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { createInitialChessState, applyChessMove, resignChess } from './src/game/chessRules.ts';
import { createInitialPingPongState, hitPingPongBall } from './src/game/pingPongPhysics.ts';
import type { BiomeType, ChessColor, ChessPromotionType, ChessState, PingPongState, PlayerData } from './src/types.ts';

interface RoomState {
  id: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  hostName: string;
  players: Map<string, PlayerData>;
  pingPong: PingPongState;
  chess: ChessState;
  chat: { id: string; senderId: string; sender: string; text: string; timestamp: number; kind?: string }[];
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen).replace(/[<>]/g, '');
}

function sanitizeRoomId(input: unknown): string {
  const raw = typeof input === 'string' ? input.trim().toUpperCase() : 'BOSQUE-1';
  const cleaned = raw.replace(/[^A-Z0-9\-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'BOSQUE-1';
}

function isValidBiome(b: unknown): b is BiomeType {
  return b === 'lobby' || b === 'tropical' || b === 'nocturnal' || b === 'autumn' || b === 'snowy';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = createServer(app);
  const io = new Server(server, {
    cors: { origin: '*' },
    pingTimeout: 20000,
  });

  const PORT = Number(process.env.PORT) || 3000;
  const rooms = new Map<string, RoomState>();

  function getOrCreateRoom(roomId: string, name?: string, isPrivate = false, hostId = '', hostName = 'Anfitrión'): RoomState {
    let room = rooms.get(roomId);
    if (!room) {
      room = {
        id: roomId,
        name: sanitizeText(name || roomId, 28) || roomId,
        isPrivate,
        hostId,
        hostName: sanitizeText(hostName, 28) || 'Anfitrión',
        players: new Map(),
        pingPong: createInitialPingPongState(),
        chess: createInitialChessState(),
        chat: [],
      };
      rooms.set(roomId, room);
    }
    return room;
  }

  // Ensure default public lobby rooms always exist
  getOrCreateRoom('BOSQUE-1', 'Claro Principal', false, 'server', 'Casa del Árbol');
  getOrCreateRoom('COPA-2', 'Refugio del Viento', false, 'server', 'Casa del Árbol');

  function getPublicRoomList() {
    const list: { id: string; name: string; isPrivate: boolean; playerCount: number; biome: BiomeType; hostName: string }[] = [];
    rooms.forEach((room) => {
      if (!room.isPrivate) {
        const firstPlayer = room.players.values().next().value;
        list.push({
          id: room.id,
          name: room.name,
          isPrivate: false,
          playerCount: room.players.size,
          biome: firstPlayer?.biome ?? 'lobby',
          hostName: room.hostName,
        });
      }
    });
    return list;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicRoomList() });
  });

  io.on('connection', (socket) => {
    let currentRoomId: string | null = null;

    const leaveCurrentRoom = () => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (room) {
        const departing = room.players.get(socket.id);
        room.players.delete(socket.id);
        // Free chess seat if the departing player held one
        let seatChanged = false;
        if (room.chess.seats.w?.id === socket.id) { room.chess.seats.w = null; seatChanged = true; }
        if (room.chess.seats.b?.id === socket.id) { room.chess.seats.b = null; seatChanged = true; }
        socket.leave(currentRoomId);
        io.to(currentRoomId).emit('player_left', socket.id);
        io.to(currentRoomId).emit('players_update', Array.from(room.players.values()));
        if (seatChanged) io.to(currentRoomId).emit('chess_update', room.chess);
        if (departing) {
          io.to(currentRoomId).emit('chat_message', {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            senderId: 'system',
            sender: 'Sistema',
            text: `${departing.displayName} salió de la sala.`,
            timestamp: Date.now(),
            kind: 'system',
          });
        }
        if (room.players.size === 0 && room.id !== 'BOSQUE-1' && room.id !== 'COPA-2') {
          rooms.delete(room.id);
        }
      }
      currentRoomId = null;
      io.emit('rooms_update', getPublicRoomList());
    };

    const joinRoom = (payload: {
      roomId?: string;
      roomName?: string;
      isPrivate?: boolean;
      playerData: Partial<PlayerData>;
    }) => {
      leaveCurrentRoom();
      const targetId = sanitizeRoomId(payload?.roomId || 'BOSQUE-1');
      const displayName = sanitizeText(payload?.playerData?.displayName || 'Petauro', 24) || 'Petauro';
      const room = getOrCreateRoom(targetId, payload?.roomName, Boolean(payload?.isPrivate), socket.id, displayName);
      currentRoomId = targetId;
      socket.join(targetId);

      const safePlayer: PlayerData = {
        id: socket.id,
        uid: sanitizeText(payload?.playerData?.uid || socket.id, 64),
        displayName,
        friendCode: sanitizeText(payload?.playerData?.friendCode || 'SG-0000', 16),
        roomId: targetId,
        x: typeof payload?.playerData?.x === 'number' ? payload.playerData.x : 0,
        y: typeof payload?.playerData?.y === 'number' ? payload.playerData.y : 0,
        z: typeof payload?.playerData?.z === 'number' ? payload.playerData.z : 18,
        rotY: typeof payload?.playerData?.rotY === 'number' ? payload.playerData.rotY : Math.PI,
        anim: 'idle',
        biome: isValidBiome(payload?.playerData?.biome) ? payload.playerData.biome : 'lobby',
        customization: payload?.playerData?.customization || {
          furColor: '#8b6240',
          bellyColor: '#f4e9d6',
          eyeColor: '#1c1b1d',
          earStyle: 'pointed',
          accessory: 'leaf',
          pattern: 'classic',
        },
        coins: typeof payload?.playerData?.coins === 'number' ? Math.max(0, Math.floor(payload.playerData.coins)) : 0,
        highScore: typeof payload?.playerData?.highScore === 'number' ? Math.max(0, Math.floor(payload.playerData.highScore)) : 0,
        carryingFruit: false,
        speaking: false,
        voiceChannel: 'off',
      };

      room.players.set(socket.id, safePlayer);

      socket.emit('room_joined', {
        roomId: room.id,
        roomName: room.name,
        isPrivate: room.isPrivate,
        players: Array.from(room.players.values()),
        pingPong: room.pingPong,
        chess: room.chess,
        chat: room.chat.slice(-40),
        rooms: getPublicRoomList(),
      });

      socket.to(targetId).emit('players_update', Array.from(room.players.values()));
      io.emit('rooms_update', getPublicRoomList());
    };

    socket.on('join_game', (data) => joinRoom({ roomId: data?.roomId || 'BOSQUE-1', playerData: data }));
    socket.on('join_room', (data) => joinRoom(data));
    socket.on('get_rooms', () => socket.emit('rooms_update', getPublicRoomList()));

    socket.on('player_move', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.players.get(socket.id);
      if (!room || !p) return;
      if (typeof data?.x === 'number' && Number.isFinite(data.x)) p.x = Math.max(-85, Math.min(85, data.x));
      if (typeof data?.y === 'number' && Number.isFinite(data.y)) p.y = Math.max(-5, Math.min(50, data.y));
      if (typeof data?.z === 'number' && Number.isFinite(data.z)) p.z = Math.max(-85, Math.min(85, data.z));
      if (typeof data?.rotY === 'number' && Number.isFinite(data.rotY)) p.rotY = data.rotY;
      if (typeof data?.anim === 'string') p.anim = data.anim.slice(0, 16) as PlayerData['anim'];
      if (isValidBiome(data?.biome)) p.biome = data.biome;
      if (typeof data?.carryingFruit === 'boolean') p.carryingFruit = data.carryingFruit;
      socket.to(currentRoomId).emit('player_moved', {
        id: p.id,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        anim: p.anim,
        biome: p.biome,
        carryingFruit: p.carryingFruit,
      });
    });

    socket.on('update_profile', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.players.get(socket.id);
      if (!room || !p) return;
      if (data?.displayName) p.displayName = sanitizeText(data.displayName, 24) || p.displayName;
      if (data?.customization) p.customization = data.customization;
      if (typeof data?.coins === 'number') p.coins = Math.max(0, Math.floor(data.coins));
      if (typeof data?.highScore === 'number') p.highScore = Math.max(0, Math.floor(data.highScore));
      io.to(currentRoomId).emit('players_update', Array.from(room.players.values()));
    });

    socket.on('send_chat', (msg) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.players.get(socket.id);
      if (!room || !p) return;
      const text = sanitizeText(msg?.text, 240);
      if (!text) return;
      const chatEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: socket.id,
        sender: p.displayName,
        text,
        timestamp: Date.now(),
        kind: msg?.kind === 'emote' || msg?.kind === 'share' ? msg.kind : 'chat',
      };
      room.chat.push(chatEntry);
      if (room.chat.length > 60) room.chat.shift();
      io.to(currentRoomId).emit('chat_message', chatEntry);
    });

    socket.on('send_emote', (emote) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.players.get(socket.id);
      if (!room || !p) return;
      const safeEmote = sanitizeText(emote, 20);
      if (!safeEmote) return;
      p.lastEmote = { type: safeEmote, at: Date.now() };
      io.to(currentRoomId).emit('player_emote', { id: socket.id, emote: safeEmote, sender: p.displayName });
    });

    socket.on('share_fruit', () => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const sender = room?.players.get(socket.id);
      if (!room || !sender) return;
      let receiver: PlayerData | null = null;
      let bestDist = 8;
      room.players.forEach((other) => {
        if (other.id === socket.id || other.biome !== sender.biome) return;
        const d = Math.hypot(other.x - sender.x, other.z - sender.z);
        if (d < bestDist) {
          bestDist = d;
          receiver = other;
        }
      });
      if (receiver) {
        io.to((receiver as PlayerData).id).emit('fruit_received', { from: sender.displayName, coins: 15 });
        io.to(currentRoomId).emit('chat_message', {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: 'system',
          sender: 'Árbol',
          text: `${sender.displayName} compartió una fruta con ${(receiver as PlayerData).displayName}.`,
          timestamp: Date.now(),
          kind: 'share',
        });
      }
    });

    // Musical marimba sync
    socket.on('play_note', (data) => {
      if (!currentRoomId) return;
      const freq = Number(data?.freq);
      if (!Number.isFinite(freq) || freq < 100 || freq > 2000) return;
      socket.to(currentRoomId).emit('note_played', { freq, barIndex: Number(data?.barIndex) || 0 });
    });

    // Tag (La Mancha) real-time sync
    socket.on('tag_transfer', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const itId = typeof data?.itId === 'string' ? sanitizeText(data.itId, 64) : null;
      const itName = typeof data?.itName === 'string' ? sanitizeText(data.itName, 28) : null;
      if (!itId) return;
      io.to(currentRoomId).emit('tag_update', { itId, itName: itName || 'Petauro' });
    });

    // Ping Pong real-time sync
    socket.on('pingpong_hit', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const hx = typeof data?.x === 'number' ? data.x : room.pingPong.x;
      const hz = typeof data?.z === 'number' ? data.z : room.pingPong.z;
      room.pingPong = hitPingPongBall(room.pingPong, hx, hz, socket.id, 6.2);
      io.to(currentRoomId).emit('pingpong_update', room.pingPong);
    });

    socket.on('pingpong_sync', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room || !data) return;
      if (typeof data.x === 'number' && typeof data.y === 'number' && typeof data.z === 'number') {
        room.pingPong = {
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
        socket.to(currentRoomId).emit('pingpong_update', room.pingPong);
      }
    });

    // Server-validated Chess sync with seats, promotion, and resign
    socket.on('chess_seat', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const player = room?.players.get(socket.id);
      if (!room || !player) return;
      const requested = data?.color as ChessColor | 'spectator';
      // Vacate any seat currently held by this socket
      if (room.chess.seats.w?.id === socket.id) room.chess.seats.w = null;
      if (room.chess.seats.b?.id === socket.id) room.chess.seats.b = null;
      if (requested === 'w' && (!room.chess.seats.w || room.chess.seats.w.id === socket.id)) {
        room.chess.seats.w = { id: socket.id, name: player.displayName };
      } else if (requested === 'b' && (!room.chess.seats.b || room.chess.seats.b.id === socket.id)) {
        room.chess.seats.b = { id: socket.id, name: player.displayName };
      }
      io.to(currentRoomId).emit('chess_update', room.chess);
    });

    socket.on('chess_move', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const seatsTaken = Boolean(room.chess.seats.w || room.chess.seats.b);
      if (seatsTaken) {
        const expectedSeat = room.chess.turn === 'w' ? room.chess.seats.w : room.chess.seats.b;
        if (!expectedSeat || expectedSeat.id !== socket.id) {
          socket.emit('chess_update', room.chess);
          return;
        }
      }
      const promoRaw = data?.promotion;
      const promotion: ChessPromotionType =
        promoRaw === 'r' || promoRaw === 'b' || promoRaw === 'n' || promoRaw === 'q' ? promoRaw : 'q';
      const next = applyChessMove(
        room.chess,
        Number(data?.fromR),
        Number(data?.fromC),
        Number(data?.toR),
        Number(data?.toC),
        promotion,
      );
      if (next) {
        room.chess = next;
        io.to(currentRoomId).emit('chess_update', room.chess);
      } else {
        socket.emit('chess_update', room.chess);
      }
    });

    socket.on('chess_resign', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const seatColor: ChessColor | null =
        room.chess.seats.w?.id === socket.id
          ? 'w'
          : room.chess.seats.b?.id === socket.id
            ? 'b'
            : data?.color === 'w' || data?.color === 'b'
              ? data.color
              : null;
      if (!seatColor) return;
      room.chess = resignChess(room.chess, seatColor);
      io.to(currentRoomId).emit('chess_update', room.chess);
    });

    socket.on('chess_reset', () => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;
      const prevSeats = room.chess.seats;
      room.chess = createInitialChessState();
      room.chess.seats = { w: prevSeats.w, b: prevSeats.b };
      io.to(currentRoomId).emit('chess_update', room.chess);
    });

    // WebRTC Voice Signaling (audio never goes through Firebase or Socket server!)
    socket.on('voice_state', (data) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.players.get(socket.id);
      if (!room || !p) return;
      if (data?.channel === 'off' || data?.channel === 'proximity' || data?.channel === 'party') {
        p.voiceChannel = data.channel;
      }
      if (typeof data?.speaking === 'boolean') p.speaking = data.speaking;
      socket.to(currentRoomId).emit('voice_peer_state', {
        id: socket.id,
        voiceChannel: p.voiceChannel,
        speaking: p.speaking,
      });
    });

    socket.on('voice_signal', (data) => {
      if (!currentRoomId || typeof data?.to !== 'string') return;
      const room = rooms.get(currentRoomId);
      if (!room?.players.has(data.to)) return;
      io.to(data.to).emit('voice_signal', {
        from: socket.id,
        signal: data.signal,
      });
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist', 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sugar Gliders Online server running at http://localhost:${PORT}`);
  });
}

startServer();
