export type BiomeType = 'lobby' | 'tropical' | 'nocturnal' | 'autumn' | 'snowy';

export type PatternType = 'classic' | 'frosted' | 'creamino' | 'mosaic' | 'starry';
export type AccessoryType = 'none' | 'leaf' | 'crown' | 'scarf' | 'goggles' | 'acorn' | 'cape';
export type EarStyleType = 'pointed' | 'rounded' | 'tufted';

export type GliderAnim =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'glide'
  | 'climb'
  | 'hang'
  | 'sleep'
  | 'scratch'
  | 'stretch'
  | 'wave'
  | 'cheer'
  | 'swing';

export type MinigameId =
  | 'tag'
  | 'hide_seek'
  | 'vine_relay'
  | 'glide_race'
  | 'fruit_frenzy'
  | 'obstacle_course'
  | 'climb_race'
  | 'coop_survival'
  | 'group_explore';

export interface Customization {
  furColor: string;
  bellyColor: string;
  eyeColor: string;
  earStyle: EarStyleType;
  accessory: AccessoryType;
  pattern: PatternType;
}

export interface PlayerData {
  id: string;
  uid: string;
  displayName: string;
  friendCode: string;
  roomId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx?: number;
  vy?: number;
  vz?: number;
  anim: GliderAnim;
  biome: BiomeType;
  customization: Customization;
  coins: number;
  highScore: number;
  carryingFruit?: boolean;
  speaking?: boolean;
  voiceChannel?: VoiceChannel;
  lastEmote?: { type: string; at: number };
}

export interface RoomInfo {
  id: string;
  name: string;
  isPrivate: boolean;
  playerCount: number;
  biome: BiomeType;
  hostName: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  sender: string;
  text: string;
  timestamp: number;
  kind?: 'chat' | 'system' | 'emote' | 'share';
}

export type VoiceChannel = 'off' | 'proximity' | 'party';

export interface FriendEntry {
  friendUid: string;
  displayName: string;
  friendCode: string;
  addedAt: string;
}

export interface PlayerStats {
  uid: string;
  glidesTotal: number;
  fruitsCollected: number;
  bubblesPopped: number;
  minigamesWon: number;
  minigamesPlayed: number;
}

export interface MatchRecord {
  id: string;
  uid: string;
  minigame: MinigameId;
  biome: BiomeType;
  score: number;
  won: boolean;
  durationSec: number;
  createdAt: string;
}

export interface PingPongState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scoreA: number;
  scoreB: number;
  lastHitter: string | null;
  active: boolean;
}

export type ChessColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessPromotionType = 'q' | 'r' | 'b' | 'n';
export type ChessDrawReason = 'stalemate' | 'fifty_move' | 'insufficient_material' | 'threefold_repetition' | 'agreement' | null;

export interface ChessPiece {
  type: ChessPieceType;
  color: ChessColor;
}

export interface ChessCastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessMoveRecord {
  from: [number, number];
  to: [number, number];
  piece: ChessPieceType;
  color: ChessColor;
  captured?: ChessPieceType;
  promotion?: ChessPromotionType;
  san: string;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
}

export interface ChessSeats {
  w: { id: string; name: string } | null;
  b: { id: string; name: string } | null;
}

export interface ChessState {
  board: (ChessPiece | null)[][]; // 8x8, row 0 = rank 8 (black back rank)
  turn: ChessColor;
  selected: { r: number; c: number } | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  status: 'playing' | 'check' | 'checkmate' | 'stalemate' | 'draw' | 'resigned';
  winner: ChessColor | null;
  drawReason: ChessDrawReason;
  moveCount: number;
  castling: ChessCastlingRights;
  enPassantTarget: { r: number; c: number } | null;
  halfMoveClock: number;
  positionCounts: Record<string, number>;
  history: ChessMoveRecord[];
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  seats: ChessSeats;
}

export interface MusicSnapshot {
  enabled: boolean;
  isPlaying: boolean;
  volume: number;
  trackIndex: number;
  trackTitle: string;
  trackCount: number;
  currentTime: number;
  duration: number;
}

export interface MinigameState {
  id: MinigameId | null;
  phase: 'idle' | 'countdown' | 'active' | 'finished';
  timeLeft: number;
  duration: number;
  score: number;
  target: number;
  biome: BiomeType;
  leaderboard: { id: string; name: string; score: number }[];
  message?: string;
  tagItId?: string | null;
  tagItName?: string | null;
  tagIsLocalIt?: boolean;
  hintText?: string | null;
}

export interface GameHUDState {
  connected: boolean;
  roomId: string;
  roomIsPrivate: boolean;
  rooms: RoomInfo[];
  playerCount: number;
  players: PlayerData[];
  biome: BiomeType;
  coins: number;
  highScore: number;
  stats: PlayerStats;
  cameraMode: 'third' | 'first';
  anim: GliderAnim;
  stamina: number;
  isGliding: boolean;
  isClimbing: boolean;
  isHanging: boolean;
  isVineSwinging: boolean;
  isSwinging: boolean;
  isResting: boolean;
  carryingFruit: boolean;
  playingPingPong: boolean;
  nearbyPrompt: string | null;
  nearbyStationLabel: string | null;
  customization: Customization;
  minigame: MinigameState;
  pingPong: PingPongState;
  chess: ChessState;
  chessOpen: boolean;
  chatMessages: ChatMessage[];
  activeEmote: string | null;
  toast: string | null;
  biomeTransition: boolean;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  friends: FriendEntry[];
  recentMatches: MatchRecord[];
}
