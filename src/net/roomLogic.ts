import type { BiomeType, PlayerData } from '../types.ts';

export const MAX_ROOM_PLAYERS = 5;

export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen).replace(/[<>]/g, '');
}

export function sanitizeRoomCode(input: unknown): string {
  const raw = typeof input === 'string' ? input.trim().toUpperCase() : 'BOSQUE-1';
  const cleaned = raw.replace(/[^A-Z0-9-]/g, '').slice(0, 16);
  return cleaned.length >= 2 ? cleaned : 'BOSQUE-1';
}

export function isValidBiome(b: unknown): b is BiomeType {
  return b === 'lobby' || b === 'tropical' || b === 'nocturnal' || b === 'autumn' || b === 'snowy';
}

export function getHostPeerId(roomCode: string): string {
  return `sgo-v1-${sanitizeRoomCode(roomCode).toLowerCase()}-host`;
}

export function generateGuestPeerId(roomCode: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `sgo-v1-${sanitizeRoomCode(roomCode).toLowerCase()}-${rand}`;
}

export function canJoinRoom(
  existingIds: Iterable<string>,
  candidateId: string,
  maxPlayers = MAX_ROOM_PLAYERS,
): boolean {
  let count = 0;
  for (const id of existingIds) {
    if (id === candidateId) return true;
    count += 1;
  }
  return count < maxPlayers;
}

export function createSanitizedPlayer(
  id: string,
  roomId: string,
  data?: Partial<PlayerData>,
): PlayerData {
  return {
    id,
    uid: sanitizeText(data?.uid || id, 64) || id,
    displayName: sanitizeText(data?.displayName || 'Petauro', 24) || 'Petauro',
    friendCode: sanitizeText(data?.friendCode || 'SG-0000', 16) || 'SG-0000',
    roomId,
    x: typeof data?.x === 'number' && Number.isFinite(data.x) ? Math.max(-85, Math.min(85, data.x)) : 0,
    y: typeof data?.y === 'number' && Number.isFinite(data.y) ? Math.max(-5, Math.min(50, data.y)) : 0,
    z: typeof data?.z === 'number' && Number.isFinite(data.z) ? Math.max(-85, Math.min(85, data.z)) : 18,
    rotY: typeof data?.rotY === 'number' && Number.isFinite(data.rotY) ? data.rotY : Math.PI,
    anim: typeof data?.anim === 'string' ? (data.anim.slice(0, 16) as PlayerData['anim']) : 'idle',
    biome: isValidBiome(data?.biome) ? data.biome : 'lobby',
    customization: data?.customization || {
      furColor: '#8b6240',
      bellyColor: '#f4e9d6',
      eyeColor: '#1c1b1d',
      earStyle: 'pointed',
      accessory: 'leaf',
      pattern: 'classic',
    },
    coins: typeof data?.coins === 'number' && Number.isFinite(data.coins) ? Math.max(0, Math.floor(data.coins)) : 0,
    highScore: typeof data?.highScore === 'number' && Number.isFinite(data.highScore) ? Math.max(0, Math.floor(data.highScore)) : 0,
    carryingFruit: Boolean(data?.carryingFruit),
    speaking: false,
    voiceChannel: data?.voiceChannel === 'proximity' || data?.voiceChannel === 'party' ? data.voiceChannel : 'off',
  };
}

export function buildInviteUrl(roomCode: string, href?: string): string {
  const safeCode = sanitizeRoomCode(roomCode);
  const base = href || (typeof window !== 'undefined' ? window.location.href : 'http://localhost:3000/');
  try {
    const url = new URL(base);
    url.searchParams.set('sala', safeCode);
    url.searchParams.delete('autostart');
    return url.toString();
  } catch {
    return `?sala=${safeCode}`;
  }
}

export const DEFAULT_PUBLIC_ROOMS = [
  { id: 'BOSQUE-1', name: 'Claro Principal' },
  { id: 'COPA-2', name: 'Refugio del Viento' },
  { id: 'SELVA-3', name: 'Dosel Tropical' },
  { id: 'LUNA-4', name: 'Claro Nocturno' },
];
