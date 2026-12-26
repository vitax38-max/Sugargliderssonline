import type { PingPongState } from '../types.ts';
import { LOBBY_SPOTS } from './worldData.ts';

export const PINGPONG_TABLE = {
  cx: LOBBY_SPOTS.pingPong.x,
  cz: LOBBY_SPOTS.pingPong.z,
  topY: 1.2,
  halfX: 2.0,
  halfZ: 3.6,
  netHeight: 0.42,
  ballRadius: 0.14,
};

export function createInitialPingPongState(): PingPongState {
  return {
    x: PINGPONG_TABLE.cx,
    y: PINGPONG_TABLE.topY + 0.9,
    z: PINGPONG_TABLE.cz,
    vx: 0,
    vy: 0,
    vz: 0,
    scoreA: 0,
    scoreB: 0,
    lastHitter: null,
    active: false,
  };
}

export function resetPingPongRally(state: PingPongState, towardSide: 1 | -1): PingPongState {
  return {
    ...state,
    x: PINGPONG_TABLE.cx,
    y: PINGPONG_TABLE.topY + 1.15,
    z: PINGPONG_TABLE.cz - towardSide * 1.4,
    vx: (Math.random() - 0.5) * 0.8,
    vy: 2.2,
    vz: towardSide * 4.4,
    active: true,
    lastHitter: null,
  };
}

export function stepPingPongBall(
  state: PingPongState,
  dt: number,
): { state: PingPongState; bouncedTable: boolean; bouncedNet: boolean; scored: 'A' | 'B' | null } {
  const next = { ...state };
  let bouncedTable = false;
  let bouncedNet = false;
  let scored: 'A' | 'B' | null = null;

  if (!next.active) {
    return { state: next, bouncedTable, bouncedNet, scored };
  }

  const cDt = Math.min(dt, 0.05);
  const prevZ = next.z - PINGPONG_TABLE.cz;

  next.vy -= 12.5 * cDt;
  next.x += next.vx * cDt;
  next.y += next.vy * cDt;
  next.z += next.vz * cDt;

  const lx = next.x - PINGPONG_TABLE.cx;
  const lz = next.z - PINGPONG_TABLE.cz;

  // Table bounce
  if (
    next.y <= PINGPONG_TABLE.topY + PINGPONG_TABLE.ballRadius &&
    next.vy < 0 &&
    Math.abs(lx) <= PINGPONG_TABLE.halfX &&
    Math.abs(lz) <= PINGPONG_TABLE.halfZ
  ) {
    next.y = PINGPONG_TABLE.topY + PINGPONG_TABLE.ballRadius;
    next.vy = Math.abs(next.vy) * 0.84;
    if (next.vy < 2.2) next.vy = 2.6;
    bouncedTable = true;
  }

  // Net collision
  if (
    prevZ * lz <= 0 &&
    Math.abs(lx) <= PINGPONG_TABLE.halfX + 0.1 &&
    next.y <= PINGPONG_TABLE.topY + PINGPONG_TABLE.netHeight
  ) {
    next.vz = -next.vz * 0.45;
    next.vy = Math.max(next.vy, 1.4);
    bouncedNet = true;
  }

  // Out of bounds scoring
  if (next.y < 0.15 || Math.abs(lx) > PINGPONG_TABLE.halfX + 4.5 || Math.abs(lz) > PINGPONG_TABLE.halfZ + 4.5) {
    if (lz >= 0) {
      next.scoreA = next.scoreA >= 10 ? 0 : next.scoreA + 1;
      if (next.scoreA === 0) next.scoreB = 0;
      scored = 'A';
    } else {
      next.scoreB = next.scoreB >= 10 ? 0 : next.scoreB + 1;
      if (next.scoreB === 0) next.scoreA = 0;
      scored = 'B';
    }
    next.active = false;
    next.x = PINGPONG_TABLE.cx;
    next.y = PINGPONG_TABLE.topY + 0.9;
    next.z = PINGPONG_TABLE.cz;
    next.vx = 0;
    next.vy = 0;
    next.vz = 0;
  }

  return { state: next, bouncedTable, bouncedNet, scored };
}

export function hitPingPongBall(
  state: PingPongState,
  hitterX: number,
  hitterZ: number,
  hitterId: string,
  power = 5.6,
): PingPongState {
  const lz = hitterZ - PINGPONG_TABLE.cz;
  const dirZ = lz >= 0 ? -1 : 1;
  const aimX = Math.max(-2.2, Math.min(2.2, (PINGPONG_TABLE.cx - hitterX) * 0.65 + (Math.random() - 0.5) * 0.9));
  return {
    ...state,
    x: state.active ? state.x : PINGPONG_TABLE.cx,
    y: Math.max(state.y, PINGPONG_TABLE.topY + 0.65),
    z: state.active ? state.z : PINGPONG_TABLE.cz - dirZ * 2.1,
    vx: aimX,
    vy: 4.15,
    vz: dirZ * power,
    lastHitter: hitterId,
    active: true,
  };
}
