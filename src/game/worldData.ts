import type { AccessoryType, BiomeType, EarStyleType, MinigameId, PatternType } from '../types.ts';

export interface PlatformBox {
  id: string;
  x: number;
  y: number; // top surface Y
  z: number;
  rx: number; // half width X
  rz: number; // half depth Z
  thickness: number;
  kind: 'wood' | 'branch' | 'leaf' | 'stone' | 'mushroom' | 'ice' | 'ramp';
  round?: boolean;
  radius?: number;
  bounceVy?: number;
  slopeAxis?: 'x' | 'z';
  slopeLowY?: number;
}

export interface ClimbTrunk {
  id: string;
  x: number;
  z: number;
  radius: number;
  baseY: number;
  topY: number;
}

export interface HangBranch {
  id: string;
  x: number;
  y: number;
  z: number;
  length: number;
  rotY: number;
}

export interface SwingVine {
  id: string;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  length: number;
  color: string;
}

export interface CustomStation {
  id: string;
  x: number;
  y: number;
  z: number;
  kind: 'fur' | 'belly' | 'eye' | 'pattern' | 'accessory' | 'ear' | 'mirror';
  value: string;
  label: string;
  color?: string;
}

export interface BiomePortal {
  id: BiomeType;
  x: number;
  y: number;
  z: number;
  name: string;
  color: string;
  accent: string;
}

export interface BiomeMeta {
  id: BiomeType;
  name: string;
  shortName: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  groundAccent: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  foliageColors: string[];
  trunkColor: string;
  ambientKind: 'lobby' | 'tropical' | 'nocturnal' | 'autumn' | 'snowy';
  friction: number;
}

export const BIOME_META: Record<BiomeType, BiomeMeta> = {
  lobby: {
    id: 'lobby',
    name: 'Casa del Árbol',
    shortName: 'Casa',
    skyTop: '#5aa7d8',
    skyHorizon: '#d9efc9',
    fogColor: '#cfe8c7',
    fogDensity: 0.0052,
    groundColor: '#568d4c',
    groundAccent: '#3d6b37',
    sunColor: '#fff1d1',
    sunIntensity: 1.55,
    hemiSky: '#a8d6f0',
    hemiGround: '#4a5a35',
    hemiIntensity: 0.85,
    foliageColors: ['#4a8e43', '#60a64b', '#3a7538', '#79b555'],
    trunkColor: '#694731',
    ambientKind: 'lobby',
    friction: 1.0,
  },
  tropical: {
    id: 'tropical',
    name: 'Bosque Tropical',
    shortName: 'Tropical',
    skyTop: '#2b95b8',
    skyHorizon: '#c5ead5',
    fogColor: '#b5e3cf',
    fogDensity: 0.0062,
    groundColor: '#2d7a47',
    groundAccent: '#1f5a33',
    sunColor: '#fff4c8',
    sunIntensity: 1.65,
    hemiSky: '#98e2d8',
    hemiGround: '#244d31',
    hemiIntensity: 0.9,
    foliageColors: ['#218348', '#33a356', '#1b6d3c', '#5eb84f'],
    trunkColor: '#5a3d28',
    ambientKind: 'tropical',
    friction: 1.0,
  },
  nocturnal: {
    id: 'nocturnal',
    name: 'Bosque Nocturno',
    shortName: 'Nocturno',
    skyTop: '#0b1630',
    skyHorizon: '#1d3257',
    fogColor: '#162848',
    fogDensity: 0.0076,
    groundColor: '#1f3640',
    groundAccent: '#16262f',
    sunColor: '#b8d4ff',
    sunIntensity: 1.05,
    hemiSky: '#4e77b8',
    hemiGround: '#1a2736',
    hemiIntensity: 0.78,
    foliageColors: ['#2a5669', '#2f6f79', '#394f85', '#4ca1a3'],
    trunkColor: '#363242',
    ambientKind: 'nocturnal',
    friction: 1.0,
  },
  autumn: {
    id: 'autumn',
    name: 'Bosque Otoñal',
    shortName: 'Otoño',
    skyTop: '#6b7aa1',
    skyHorizon: '#f0b882',
    fogColor: '#e2b58e',
    fogDensity: 0.0058,
    groundColor: '#9f6c36',
    groundAccent: '#7c4d24',
    sunColor: '#ffd499',
    sunIntensity: 1.5,
    hemiSky: '#f2caa0',
    hemiGround: '#5d3e24',
    hemiIntensity: 0.85,
    foliageColors: ['#c85a2c', '#df8532', '#a83c2a', '#e8af38'],
    trunkColor: '#593b29',
    ambientKind: 'autumn',
    friction: 1.0,
  },
  snowy: {
    id: 'snowy',
    name: 'Bosque Nevado',
    shortName: 'Nieve',
    skyTop: '#5b82ab',
    skyHorizon: '#dfebf4',
    fogColor: '#d7e6f0',
    fogDensity: 0.006,
    groundColor: '#e6eff5',
    groundAccent: '#c4d8e8',
    sunColor: '#fff6ea',
    sunIntensity: 1.45,
    hemiSky: '#c6dff2',
    hemiGround: '#7a95ab',
    hemiIntensity: 0.95,
    foliageColors: ['#365f5b', '#44726c', '#c8dde8', '#2a4d4c'],
    trunkColor: '#4c3e37',
    ambientKind: 'snowy',
    friction: 0.42,
  },
};

export interface MinigameMeta {
  id: MinigameId;
  name: string;
  shortName: string;
  biome: BiomeType;
  duration: number;
  target: number;
  description: string;
}

export const MINIGAMES: MinigameMeta[] = [
  {
    id: 'tag',
    name: 'La Mancha (Tag)',
    shortName: 'Tag',
    biome: 'lobby',
    duration: 60,
    target: 45,
    description: 'Escapa o atrapa petauros usando árboles, ramas, lianas y planeo. Juega solo con bots u online.',
  },
  {
    id: 'hide_seek',
    name: 'Escondite',
    shortName: 'Escondite',
    biome: 'nocturnal',
    duration: 75,
    target: 6,
    description: 'Encuentra los 6 petauros escondidos tras troncos, setas y rocas del bosque nocturno.',
  },
  {
    id: 'vine_relay',
    name: 'Balanceo Aéreo',
    shortName: 'Lianas',
    biome: 'tropical',
    duration: 70,
    target: 7,
    description: 'Escala árboles y balancéate por lianas y ramas cruzando los aros de la selva.',
  },
  {
    id: 'glide_race',
    name: 'Carrera de Planeo',
    shortName: 'Planeo',
    biome: 'tropical',
    duration: 75,
    target: 10,
    description: 'Cruza los 10 aros luminosos planeando entre copas de árboles gigantes.',
  },
  {
    id: 'fruit_frenzy',
    name: 'Recolección de Frutas',
    shortName: 'Frutas',
    biome: 'autumn',
    duration: 65,
    target: 15,
    description: 'Recoge 15 frutas doradas y rojas repartidas por el gran bosque otoñal.',
  },
  {
    id: 'obstacle_course',
    name: 'Circuito de Obstáculos',
    shortName: 'Obstáculos',
    biome: 'lobby',
    duration: 75,
    target: 8,
    description: 'Rebota en setas, escala y usa ramas para alcanzar todos los puntos de control.',
  },
  {
    id: 'climb_race',
    name: 'Escalada al Gran Árbol',
    shortName: 'Escalada',
    biome: 'tropical',
    duration: 65,
    target: 8,
    description: 'Escala los troncos gigantes recogiendo los néctares brillantes en las copas.',
  },
  {
    id: 'coop_survival',
    name: 'Supervivencia Cooperativa',
    shortName: 'Supervivencia',
    biome: 'snowy',
    duration: 65,
    target: 8,
    description: 'Reúne brasas cálidas y resiste las ráfagas heladas del bosque nevado.',
  },
  {
    id: 'group_explore',
    name: 'Exploración Grupal',
    shortName: 'Exploración',
    biome: 'nocturnal',
    duration: 95,
    target: 6,
    description: 'Enciende los 6 tótems antiguos dispersos por el gran bosque nocturno.',
  },
];

export const FUR_SWATCHES = [
  { hex: '#8b6240', label: 'Canela' },
  { hex: '#7a7f86', label: 'Plata' },
  { hex: '#c8a984', label: 'Arena' },
  { hex: '#4f4642', label: 'Nocturno' },
  { hex: '#d87a52', label: 'Zorro' },
  { hex: '#e9e2d8', label: 'Blanco' },
];

export const BELLY_SWATCHES = [
  { hex: '#f4e9d6', label: 'Crema' },
  { hex: '#fffdf7', label: 'Nube' },
  { hex: '#f3d9bf', label: 'Melocotón' },
  { hex: '#d9e3e8', label: 'Hielo' },
];

export const EYE_SWATCHES = [
  { hex: '#1c1b1d', label: 'Ébano' },
  { hex: '#59361d', label: 'Ámbar' },
  { hex: '#2e6f7a', label: 'Turquesa' },
  { hex: '#6c4987', label: 'Violeta' },
];

export const PATTERNS: { value: PatternType; label: string }[] = [
  { value: 'classic', label: 'Clásico' },
  { value: 'frosted', label: 'Escarchado' },
  { value: 'creamino', label: 'Creamino' },
  { value: 'mosaic', label: 'Mosaico' },
  { value: 'starry', label: 'Estelar' },
];

export const ACCESSORIES: { value: AccessoryType; label: string; color: string }[] = [
  { value: 'none', label: 'Sin accesorio', color: '#8a8275' },
  { value: 'leaf', label: 'Hoja', color: '#5ca34b' },
  { value: 'crown', label: 'Corona', color: '#e8b948' },
  { value: 'scarf', label: 'Bufanda', color: '#cf5545' },
  { value: 'goggles', label: 'Gafas', color: '#458fb8' },
  { value: 'acorn', label: 'Bellota', color: '#8d5b34' },
  { value: 'cape', label: 'Capa', color: '#6b53a0' },
];

export const EAR_STYLES: { value: EarStyleType; label: string }[] = [
  { value: 'pointed', label: 'Puntiagudas' },
  { value: 'rounded', label: 'Redondeadas' },
  { value: 'tufted', label: 'Con mechón' },
];

// Key Lobby Landmark Positions (shared between 3D renderer, physics, and interactions)
export const LOBBY_SPOTS = {
  spawn: { x: 0, y: 0, z: 24 },
  mirror: { x: -13.5, y: 0, z: 14.5 },
  campfire: { x: 0, y: 0, z: 16.5 },
  swings: { x: 14.5, y: 0, z: 12 },
  pingPong: { x: 15, y: 0, z: -2 },
  chess: { x: -14.5, y: 0, z: -3 },
  marimba: { x: 0, y: 0, z: -13 },
  hammockA: { x: -8.5, y: 7.5, z: -7 },
  hammockB: { x: 8.5, y: 7.5, z: -7 },
  portalCenter: { x: 0, y: 0, z: -26 },
  treeDeckY: 7.5,
  highDeckY: 14.5,
};

// Terrain ground height (smooth sweeping rolling hills across expanded 260x260 world)
export function groundHeightAt(x: number, z: number, biome: BiomeType): number {
  const dist = Math.hypot(x, z);
  if (biome === 'lobby') {
    if (dist < 38) return 0;
    const t = Math.min(1, (dist - 38) / 55);
    return t * t * (2.2 * Math.sin(x * 0.055) + 1.8 * Math.cos(z * 0.05) + 5.8);
  }
  const flatRadius = 12;
  const blend = Math.max(0, Math.min(1, (dist - flatRadius) / 26));
  if (biome === 'snowy') {
    // Huge frozen skating pond
    if (Math.hypot(x - 14, z + 10) < 15) return -0.05;
    return blend * (2.8 + 2.2 * Math.sin(x * 0.055) * Math.cos(z * 0.05) + 0.0012 * dist * dist);
  }
  if (biome === 'tropical') {
    if (Math.hypot(x + 18, z + 14) < 11) return -0.15; // turquoise lagoon
    return blend * (1.8 * Math.sin(x * 0.055 + 1) + 1.6 * Math.cos(z * 0.055) + 0.0011 * dist * dist);
  }
  if (biome === 'nocturnal') {
    if (Math.hypot(x - 16, z - 6) < 9.5) return -0.1; // starlight pond
    return blend * (1.6 * Math.sin(x * 0.06) + 1.9 * Math.cos(z * 0.05) + 0.001 * dist * dist);
  }
  return blend * (2.0 * Math.sin(x * 0.052) + 1.7 * Math.cos(z * 0.058) + 0.0011 * dist * dist);
}

export const LOBBY_PLATFORMS: PlatformBox[] = [
  // Giant treehouse mid canopy deck (circular around central trunk)
  { id: 'main_deck', x: 0, y: 7.5, z: 0, rx: 13.5, rz: 13.5, thickness: 0.7, kind: 'wood', round: true, radius: 13.5 },
  // Upper lookout deck
  { id: 'upper_deck', x: 0, y: 14.5, z: 0, rx: 7.5, rz: 7.5, thickness: 0.6, kind: 'wood', round: true, radius: 7.5 },
  // Wide wooden ramp from ground up to main deck (positioned cleanly to the east of campfire!)
  { id: 'ramp_1', x: 6.2, y: 3.75, z: 16.5, rx: 2.3, rz: 5.0, thickness: 0.45, kind: 'ramp', slopeAxis: 'z', slopeLowY: 0 },
  // Secondary observatory treehouse tower deck (west)
  { id: 'west_tower_deck', x: -34, y: 9.0, z: -12, rx: 6.5, rz: 6.5, thickness: 0.6, kind: 'wood', round: true, radius: 6.5 },
  // East canopy platform & bridge hub
  { id: 'east_canopy_deck', x: 34, y: 9.5, z: -10, rx: 6.0, rz: 6.0, thickness: 0.6, kind: 'wood', round: true, radius: 6.0 },
  // North lookout platform overlooking portals
  { id: 'north_deck', x: 0, y: 11.5, z: -42, rx: 5.5, rz: 5.5, thickness: 0.6, kind: 'wood', round: true, radius: 5.5 },
  // South-east picnic clearing deck
  { id: 'picnic_deck', x: 26, y: 0.3, z: 22, rx: 6.0, rz: 5.0, thickness: 0.35, kind: 'wood' },
  // Elevated canopy bridges connecting main deck -> side towers
  { id: 'bridge_west_1', x: -20.5, y: 8.1, z: -6, rx: 7.2, rz: 1.5, thickness: 0.35, kind: 'wood' },
  { id: 'bridge_east_1', x: 20.5, y: 8.3, z: -5, rx: 7.2, rz: 1.5, thickness: 0.35, kind: 'wood' },
  // Bounce mushrooms across the huge glade
  { id: 'mush_1', x: 19.5, y: 1.6, z: 5.5, rx: 2.0, rz: 2.0, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.0, bounceVy: 13.5 },
  { id: 'mush_2', x: -19.5, y: 1.6, z: 4, rx: 2.0, rz: 2.0, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.0, bounceVy: 13.5 },
  { id: 'mush_3', x: -6.5, y: 8.9, z: 9.2, rx: 1.7, rz: 1.7, thickness: 0.45, kind: 'mushroom', round: true, radius: 1.7, bounceVy: 12.0 },
  { id: 'mush_4', x: 38, y: 2.0, z: 12, rx: 2.4, rz: 2.4, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.4, bounceVy: 15.0 },
  { id: 'mush_5', x: -38, y: 2.0, z: 10, rx: 2.4, rz: 2.4, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.4, bounceVy: 15.0 },
  { id: 'mush_6', x: 0, y: 2.0, z: -36, rx: 2.4, rz: 2.4, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.4, bounceVy: 16.0 },
  // Stepping platforms & glide circuit around the glade
  { id: 'parkour_1', x: 18, y: 5.2, z: 16, rx: 2.5, rz: 2.5, thickness: 0.5, kind: 'leaf', round: true, radius: 2.5 },
  { id: 'parkour_2', x: 12, y: 9.2, z: 15, rx: 2.4, rz: 2.4, thickness: 0.5, kind: 'leaf', round: true, radius: 2.4 },
  { id: 'parkour_3', x: -14, y: 5.2, z: -12, rx: 2.8, rz: 2.8, thickness: 0.5, kind: 'branch' },
  { id: 'parkour_4', x: -9, y: 10.6, z: -12, rx: 2.6, rz: 2.6, thickness: 0.5, kind: 'leaf', round: true, radius: 2.6 },
  { id: 'parkour_5', x: 0, y: 11.4, z: -14, rx: 3.0, rz: 2.5, thickness: 0.5, kind: 'branch' },
  { id: 'parkour_6', x: 9, y: 12.5, z: -11, rx: 2.6, rz: 2.6, thickness: 0.5, kind: 'leaf', round: true, radius: 2.6 },
  { id: 'parkour_7', x: 24, y: 12.0, z: -28, rx: 3.2, rz: 3.2, thickness: 0.5, kind: 'leaf', round: true, radius: 3.2 },
  { id: 'parkour_8', x: -24, y: 12.0, z: -28, rx: 3.2, rz: 3.2, thickness: 0.5, kind: 'leaf', round: true, radius: 3.2 },
  // Ping-pong table deck height so player can hop onto table or stand next to it
  { id: 'pingpong_table', x: 15, y: 1.2, z: -2, rx: 2.2, rz: 3.8, thickness: 0.2, kind: 'stone' },
  // Chess table base
  { id: 'chess_table', x: -14.5, y: 1.0, z: -3, rx: 2.1, rz: 2.1, thickness: 0.2, kind: 'wood' },
  // Marimba stage
  { id: 'marimba_stage', x: 0, y: 0.35, z: -13, rx: 6.2, rz: 2.2, thickness: 0.35, kind: 'wood' },
];

export const LOBBY_TRUNKS: ClimbTrunk[] = [
  { id: 'main_trunk', x: 0, z: 0, radius: 3.0, baseY: 0, topY: 25 },
  { id: 'climb_east', x: 24, z: -10, radius: 1.35, baseY: 0, topY: 16 },
  { id: 'climb_west', x: -24, z: -10, radius: 1.35, baseY: 0, topY: 16 },
  { id: 'climb_north', x: 10, z: -24, radius: 1.25, baseY: 0, topY: 15 },
  { id: 'climb_nw_tower', x: -34, z: -12, radius: 1.9, baseY: 0, topY: 21 },
  { id: 'climb_ne_tower', x: 34, z: -10, radius: 1.85, baseY: 0, topY: 21 },
  { id: 'climb_far_n', x: 0, z: -42, radius: 1.8, baseY: 0, topY: 22 },
  { id: 'climb_se_grove', x: 36, z: 26, radius: 1.5, baseY: 0, topY: 19 },
  { id: 'climb_sw_grove', x: -34, z: 26, radius: 1.5, baseY: 0, topY: 19 },
  { id: 'climb_far_e', x: 52, z: -2, radius: 1.65, baseY: 0, topY: 20 },
  { id: 'climb_far_w', x: -52, z: -2, radius: 1.65, baseY: 0, topY: 20 },
];

// Branches extend outward FROM trunks so players can hang & shimmy across the canopy
export const LOBBY_HANG_BRANCHES: HangBranch[] = [
  { id: 'branch_south', x: 0, y: 10.8, z: 6.5, length: 9.0, rotY: Math.PI / 2 },
  { id: 'branch_west', x: -7.5, y: 11.4, z: 0, length: 11.0, rotY: 0 },
  { id: 'branch_east', x: 7.5, y: 11.4, z: 0, length: 11.0, rotY: 0 },
  { id: 'branch_nw_bridge', x: -29, y: 13.5, z: -11, length: 10.5, rotY: 0 },
  { id: 'branch_ne_bridge', x: 29, y: 13.5, z: -10, length: 10.5, rotY: 0 },
  { id: 'branch_far_n', x: 0, y: 15.2, z: -34, length: 12.0, rotY: Math.PI / 2 },
];

export const BIOME_HANG_BRANCHES: Record<BiomeType, HangBranch[]> = {
  lobby: LOBBY_HANG_BRANCHES,
  tropical: [
    { id: 'tr_br_1', x: 7, y: 10.2, z: -11, length: 13.0, rotY: 0.4 },
    { id: 'tr_br_2', x: -7, y: 10.5, z: -10, length: 13.0, rotY: -0.35 },
    { id: 'tr_br_3', x: 0, y: 13.8, z: -16, length: 14.0, rotY: Math.PI / 2 },
    { id: 'tr_br_4', x: 22, y: 11.0, z: -22, length: 12.0, rotY: 0.6 },
    { id: 'tr_br_5', x: -22, y: 11.0, z: -22, length: 12.0, rotY: -0.6 },
  ],
  nocturnal: [
    { id: 'no_br_1', x: 0, y: 10.5, z: -18, length: 12.0, rotY: 0 },
    { id: 'no_br_2', x: 16, y: 9.5, z: -16, length: 11.0, rotY: 0.7 },
    { id: 'no_br_3', x: -16, y: 9.5, z: -16, length: 11.0, rotY: -0.7 },
  ],
  autumn: [
    { id: 'au_br_1', x: 0, y: 9.5, z: -10, length: 14.0, rotY: 0 },
    { id: 'au_br_2', x: 16, y: 10.2, z: -12, length: 12.0, rotY: 0.5 },
    { id: 'au_br_3', x: -16, y: 10.2, z: -12, length: 12.0, rotY: -0.5 },
  ],
  snowy: [
    { id: 'sn_br_1', x: 0, y: 9.8, z: -16, length: 12.0, rotY: 0.4 },
    { id: 'sn_br_2', x: -18, y: 10.0, z: -18, length: 11.0, rotY: -0.5 },
  ],
};

// Swinging pendulum vines connecting trees across every biome
export const BIOME_SWING_VINES: Record<BiomeType, SwingVine[]> = {
  lobby: [
    { id: 'lv_1', anchorX: 16, anchorY: 16.5, anchorZ: 12, length: 8.5, color: '#5c8f43' },
    { id: 'lv_2', anchorX: -16, anchorY: 16.5, anchorZ: 11, length: 8.5, color: '#5c8f43' },
    { id: 'lv_3', anchorX: 28, anchorY: 17.5, anchorZ: 6, length: 9.0, color: '#4d7e39' },
    { id: 'lv_4', anchorX: -28, anchorY: 17.5, anchorZ: 6, length: 9.0, color: '#4d7e39' },
    { id: 'lv_5', anchorX: 0, anchorY: 18.5, anchorZ: -20, length: 8.8, color: '#699f48' },
    { id: 'lv_6', anchorX: 18, anchorY: 17.8, anchorZ: -26, length: 8.8, color: '#5c8f43' },
    { id: 'lv_7', anchorX: -18, anchorY: 17.8, anchorZ: -26, length: 8.8, color: '#5c8f43' },
  ],
  tropical: [
    { id: 'tv_1', anchorX: 0, anchorY: 17.5, anchorZ: 4, length: 8.5, color: '#39a350' },
    { id: 'tv_2', anchorX: 9, anchorY: 18.0, anchorZ: -6, length: 8.8, color: '#2e8e44' },
    { id: 'tv_3', anchorX: -9, anchorY: 18.0, anchorZ: -6, length: 8.8, color: '#2e8e44' },
    { id: 'tv_4', anchorX: 0, anchorY: 19.5, anchorZ: -16, length: 9.2, color: '#4ab85a' },
    { id: 'tv_5', anchorX: 16, anchorY: 19.0, anchorZ: -24, length: 9.2, color: '#39a350' },
    { id: 'tv_6', anchorX: -16, anchorY: 19.0, anchorZ: -24, length: 9.2, color: '#39a350' },
    { id: 'tv_7', anchorX: 0, anchorY: 20.0, anchorZ: -36, length: 9.4, color: '#4ab85a' },
    { id: 'tv_8', anchorX: 28, anchorY: 18.5, anchorZ: -10, length: 9.0, color: '#2e8e44' },
  ],
  nocturnal: [
    { id: 'nv_1', anchorX: 0, anchorY: 16.5, anchorZ: -10, length: 8.5, color: '#52e2d4' },
    { id: 'nv_2', anchorX: 12, anchorY: 17.0, anchorZ: -20, length: 8.8, color: '#7ea2ff' },
    { id: 'nv_3', anchorX: -12, anchorY: 17.0, anchorZ: -20, length: 8.8, color: '#52e2d4' },
    { id: 'nv_4', anchorX: 0, anchorY: 18.5, anchorZ: -34, length: 9.0, color: '#8ef5c8' },
  ],
  autumn: [
    { id: 'av_1', anchorX: 8, anchorY: 17.0, anchorZ: -14, length: 8.5, color: '#d4903f' },
    { id: 'av_2', anchorX: -8, anchorY: 17.0, anchorZ: -14, length: 8.5, color: '#c46c35' },
    { id: 'av_3', anchorX: 0, anchorY: 18.0, anchorZ: -26, length: 9.0, color: '#e6b148' },
    { id: 'av_4', anchorX: 24, anchorY: 17.5, anchorZ: -6, length: 8.8, color: '#d4903f' },
  ],
  snowy: [
    { id: 'sv_1', anchorX: -12, anchorY: 16.5, anchorZ: -10, length: 8.4, color: '#9cd0eb' },
    { id: 'sv_2', anchorX: 0, anchorY: 17.5, anchorZ: -24, length: 8.8, color: '#b7dff5' },
    { id: 'sv_3', anchorX: 14, anchorY: 16.8, anchorZ: -28, length: 8.6, color: '#9cd0eb' },
  ],
};

export const BIOME_PLATFORMS: Record<BiomeType, PlatformBox[]> = {
  lobby: LOBBY_PLATFORMS,
  tropical: [
    { id: 't_1', x: 0, y: 5.5, z: -8, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'wood', round: true, radius: 5.0 },
    { id: 't_2', x: 14, y: 8.0, z: -14, rx: 4.5, rz: 4.5, thickness: 0.5, kind: 'leaf', round: true, radius: 4.5 },
    { id: 't_3', x: -14, y: 9.0, z: -12, rx: 4.5, rz: 4.5, thickness: 0.5, kind: 'leaf', round: true, radius: 4.5 },
    { id: 't_4', x: 0, y: 12.5, z: -24, rx: 5.5, rz: 5.5, thickness: 0.6, kind: 'wood', round: true, radius: 5.5 },
    { id: 't_5', x: 28, y: 11.0, z: -26, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'wood', round: true, radius: 5.0 },
    { id: 't_6', x: -28, y: 11.0, z: -26, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'wood', round: true, radius: 5.0 },
    { id: 't_7', x: 0, y: 14.5, z: -46, rx: 6.0, rz: 6.0, thickness: 0.6, kind: 'wood', round: true, radius: 6.0 },
    { id: 't_bridge_1', x: 0, y: 9.0, z: -16, rx: 1.8, rz: 5.5, thickness: 0.35, kind: 'wood' },
    { id: 't_m1', x: 8, y: 1.5, z: 6, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 15.0 },
    { id: 't_m2', x: -8, y: 1.5, z: 6, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 15.0 },
    { id: 't_m3', x: 0, y: 1.5, z: 12, rx: 2.4, rz: 2.4, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.4, bounceVy: 15.5 },
    { id: 't_m4', x: 24, y: 1.8, z: -4, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 16.0 },
    { id: 't_m5', x: -24, y: 1.8, z: -4, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 16.0 },
  ],
  nocturnal: [
    { id: 'n_1', x: 0, y: 3.5, z: -6, rx: 4.0, rz: 4.0, thickness: 0.6, kind: 'mushroom', round: true, radius: 4.0, bounceVy: 13 },
    { id: 'n_2', x: 16, y: 5.8, z: -14, rx: 3.8, rz: 3.8, thickness: 0.6, kind: 'mushroom', round: true, radius: 3.8, bounceVy: 14 },
    { id: 'n_3', x: -16, y: 6.2, z: -12, rx: 3.8, rz: 3.8, thickness: 0.6, kind: 'mushroom', round: true, radius: 3.8, bounceVy: 14 },
    { id: 'n_4', x: 0, y: 8.8, z: -24, rx: 5.2, rz: 5.2, thickness: 0.6, kind: 'stone', round: true, radius: 5.2 },
    { id: 'n_5', x: 28, y: 7.5, z: -28, rx: 4.2, rz: 4.2, thickness: 0.6, kind: 'stone', round: true, radius: 4.2 },
    { id: 'n_6', x: -28, y: 7.5, z: -28, rx: 4.2, rz: 4.2, thickness: 0.6, kind: 'stone', round: true, radius: 4.2 },
    { id: 'n_7', x: 0, y: 11.5, z: -44, rx: 5.5, rz: 5.5, thickness: 0.6, kind: 'stone', round: true, radius: 5.5 },
  ],
  autumn: [
    { id: 'a_1', x: 0, y: 4.0, z: -10, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'wood', round: true, radius: 5.0 },
    { id: 'a_2', x: 16, y: 6.8, z: -6, rx: 3.6, rz: 3.6, thickness: 0.5, kind: 'leaf', round: true, radius: 3.6 },
    { id: 'a_3', x: -16, y: 6.8, z: -6, rx: 3.6, rz: 3.6, thickness: 0.5, kind: 'leaf', round: true, radius: 3.6 },
    { id: 'a_4', x: 24, y: 8.5, z: -26, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'wood', round: true, radius: 5.0 },
    { id: 'a_5', x: -24, y: 8.5, z: -26, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'wood', round: true, radius: 5.0 },
    { id: 'a_6', x: 0, y: 10.5, z: -38, rx: 5.5, rz: 5.5, thickness: 0.6, kind: 'wood', round: true, radius: 5.5 },
    { id: 'a_m1', x: 0, y: 1.5, z: 5, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 14.5 },
    { id: 'a_m2', x: 18, y: 1.6, z: 10, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 14.5 },
    { id: 'a_m3', x: -18, y: 1.6, z: 10, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 14.5 },
  ],
  snowy: [
    { id: 's_ice', x: 14, y: 0.05, z: -10, rx: 14.5, rz: 14.5, thickness: 0.25, kind: 'ice', round: true, radius: 14.5 },
    { id: 's_1', x: -8, y: 4.5, z: -12, rx: 4.4, rz: 4.4, thickness: 0.6, kind: 'stone', round: true, radius: 4.4 },
    { id: 's_2', x: 6, y: 7.2, z: -24, rx: 4.2, rz: 4.2, thickness: 0.6, kind: 'stone', round: true, radius: 4.2 },
    { id: 's_3', x: -24, y: 8.8, z: -26, rx: 4.8, rz: 4.8, thickness: 0.6, kind: 'stone', round: true, radius: 4.8 },
    { id: 's_4', x: 28, y: 9.5, z: -32, rx: 5.0, rz: 5.0, thickness: 0.6, kind: 'stone', round: true, radius: 5.0 },
    { id: 's_m1', x: -14, y: 1.6, z: 4, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 14.5 },
    { id: 's_m2', x: 30, y: 1.6, z: 6, rx: 2.2, rz: 2.2, thickness: 0.5, kind: 'mushroom', round: true, radius: 2.2, bounceVy: 15.0 },
  ],
};

export const BIOME_TRUNKS: Record<BiomeType, ClimbTrunk[]> = {
  lobby: LOBBY_TRUNKS,
  tropical: [
    { id: 'tr_main', x: 0, z: -8, radius: 1.9, baseY: 0, topY: 24 },
    { id: 'tr_e', x: 14, z: -14, radius: 1.4, baseY: 0, topY: 20 },
    { id: 'tr_w', x: -14, z: -12, radius: 1.4, baseY: 0, topY: 20 },
    { id: 'tr_n', x: 0, z: -24, radius: 1.75, baseY: 0, topY: 22 },
    { id: 'tr_ne', x: 28, z: -26, radius: 1.65, baseY: 0, topY: 22 },
    { id: 'tr_nw', x: -28, z: -26, radius: 1.65, baseY: 0, topY: 22 },
    { id: 'tr_far_n', x: 0, z: -46, radius: 2.2, baseY: 0, topY: 26 },
    { id: 'tr_se', x: 26, z: 10, radius: 1.5, baseY: 0, topY: 19 },
    { id: 'tr_sw', x: -26, z: 10, radius: 1.5, baseY: 0, topY: 19 },
  ],
  nocturnal: [
    { id: 'no_e', x: 16, z: -14, radius: 1.35, baseY: 0, topY: 18 },
    { id: 'no_w', x: -16, z: -12, radius: 1.35, baseY: 0, topY: 18 },
    { id: 'no_n', x: 0, z: -24, radius: 1.85, baseY: 0, topY: 22 },
    { id: 'no_ne', x: 28, z: -28, radius: 1.6, baseY: 0, topY: 20 },
    { id: 'no_nw', x: -28, z: -28, radius: 1.6, baseY: 0, topY: 20 },
    { id: 'no_far_n', x: 0, z: -44, radius: 2.2, baseY: 0, topY: 25 },
  ],
  autumn: [
    { id: 'au_c', x: 0, z: -10, radius: 1.85, baseY: 0, topY: 20 },
    { id: 'au_e', x: 16, z: -6, radius: 1.35, baseY: 0, topY: 18 },
    { id: 'au_w', x: -16, z: -6, radius: 1.35, baseY: 0, topY: 18 },
    { id: 'au_ne', x: 24, z: -26, radius: 1.65, baseY: 0, topY: 21 },
    { id: 'au_nw', x: -24, z: -26, radius: 1.65, baseY: 0, topY: 21 },
    { id: 'au_n', x: 0, z: -38, radius: 1.9, baseY: 0, topY: 23 },
  ],
  snowy: [
    { id: 'sn_w', x: -8, z: -12, radius: 1.4, baseY: 0, topY: 18 },
    { id: 'sn_n', x: 6, z: -24, radius: 1.5, baseY: 0, topY: 19 },
    { id: 'sn_nw', x: -24, z: -26, radius: 1.6, baseY: 0, topY: 20 },
    { id: 'sn_ne', x: 28, z: -32, radius: 1.6, baseY: 0, topY: 21 },
    { id: 'sn_sw', x: -30, z: 12, radius: 1.4, baseY: 0, topY: 18 },
  ],
};

// Physical customization stations in the Lobby (glider walks/steps/jumps on pads directly!)
export const CUSTOM_STATIONS: CustomStation[] = [
  // Mirror zone (west-south glade, clearly lit and cozy)
  { id: 'mirror_main', x: -16, y: 0, z: 11, kind: 'mirror', value: 'look', label: 'Espejo' },

  // Fur dye bowls arranged in a crescent facing the mirror
  ...FUR_SWATCHES.map((s, i) => {
    const angle = -0.9 + i * 0.36;
    return {
      id: `fur_${i}`,
      x: -11.5 + Math.cos(angle) * 2.2,
      y: 0,
      z: 7.5 + i * 1.45,
      kind: 'fur' as const,
      value: s.hex,
      label: `Pelaje: ${s.label}`,
      color: s.hex,
    };
  }),

  // Belly dye pads
  ...BELLY_SWATCHES.map((s, i) => ({
    id: `belly_${i}`,
    x: -15.5 + i * 1.7,
    y: 0,
    z: 4.5,
    kind: 'belly' as const,
    value: s.hex,
    label: `Pecho: ${s.label}`,
    color: s.hex,
  })),

  // Eye color gems
  ...EYE_SWATCHES.map((s, i) => ({
    id: `eye_${i}`,
    x: -19.2,
    y: 0,
    z: 7.5 + i * 1.7,
    kind: 'eye' as const,
    value: s.hex,
    label: `Ojos: ${s.label}`,
    color: s.hex,
  })),

  // Pattern lever pedestal & ear style pedestal
  { id: 'pattern_pedestal', x: -11.4, y: 0, z: 14.8, kind: 'pattern', value: 'next', label: 'Palanca de Patrón' },
  { id: 'ear_pedestal', x: -16.2, y: 0, z: 16.0, kind: 'ear', value: 'next', label: 'Estilo de Orejas' },

  // Accessory coat rack stepping pads
  ...ACCESSORIES.map((acc, i) => ({
    id: `acc_${acc.value}`,
    x: -20.5 + (i % 4) * 1.8,
    y: 0,
    z: 16.2 + Math.floor(i / 4) * 2.0,
    kind: 'accessory' as const,
    value: acc.value,
    label: acc.label,
    color: acc.color,
  })),
];

export const BIOME_PORTALS: BiomePortal[] = [
  { id: 'tropical', x: -8.5, y: 0, z: -24, name: 'Bosque Tropical', color: '#2ea861', accent: '#98f5c1' },
  { id: 'nocturnal', x: -2.9, y: 0, z: -26.5, name: 'Bosque Nocturno', color: '#4567c9', accent: '#8be8ff' },
  { id: 'autumn', x: 2.9, y: 0, z: -26.5, name: 'Bosque Otoñal', color: '#de792a', accent: '#ffd27a' },
  { id: 'snowy', x: 8.5, y: 0, z: -24, name: 'Bosque Nevado', color: '#64a9db', accent: '#e5f5ff' },
];

// Musical marimba bars (pentatonic C major scale across 2 octaves)
export const MARIMBA_NOTES = [
  { freq: 261.63, label: 'Do', color: '#d8664e' },
  { freq: 293.66, label: 'Re', color: '#e18a3e' },
  { freq: 329.63, label: 'Mi', color: '#e6b843' },
  { freq: 392.0, label: 'Sol', color: '#6cb057' },
  { freq: 440.0, label: 'La', color: '#4396b8' },
  { freq: 523.25, label: 'Do+', color: '#6569bd' },
  { freq: 587.33, label: 'Re+', color: '#9c5ea8' },
  { freq: 659.25, label: 'Mi+', color: '#cf6189' },
];
