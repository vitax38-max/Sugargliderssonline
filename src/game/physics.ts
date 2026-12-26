import { BiomeType } from '../types';
import {
  BIOME_HANG_BRANCHES,
  BIOME_META,
  BIOME_PLATFORMS,
  BIOME_SWING_VINES,
  BIOME_TRUNKS,
  PlatformBox,
  groundHeightAt,
} from './worldData';

export interface PhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  grounded: boolean;
  isGliding: boolean;
  isClimbing: boolean;
  isHanging: boolean;
  isVineSwinging: boolean;
  isSwinging: boolean;
  climbTrunkId: string | null;
  hangBranchId: string | null;
  hangOffset: number;
  vineId: string | null;
  vineAngleX: number;
  vineAngleZ: number;
  vineVelX: number;
  vineVelZ: number;
  vineCooldown: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stamina: number; // 0..100
  squashX: number;
  squashY: number;
  onIce: boolean;
  justLanded: boolean;
  justBounced: boolean;
  justJumped: boolean;
  justGrabbedVine: boolean;
}

export interface PhysicsInput {
  moveX: number; // camera-relative or world-space normalized -1..1
  moveZ: number;
  sprint: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  interactJustPressed: boolean;
  windX?: number;
  windZ?: number;
}

export const WORLD_RADIUS = 84;
export const GRAVITY = 24;
export const JUMP_VELOCITY = 10.6;
export const WALK_SPEED = 7.8;
export const RUN_SPEED = 12.6;
export const GLIDE_SPEED = 14.2;
export const GLIDE_SINK = -1.55;
export const CLIMB_SPEED = 6.8;

export function createInitialPhysicsState(x = 0, y = 0, z = 18): PhysicsState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: Math.PI, // face north toward treehouse landmark
    grounded: true,
    isGliding: false,
    isClimbing: false,
    isHanging: false,
    isVineSwinging: false,
    isSwinging: false,
    climbTrunkId: null,
    hangBranchId: null,
    hangOffset: 0,
    vineId: null,
    vineAngleX: 0,
    vineAngleZ: 0,
    vineVelX: 0,
    vineVelZ: 0,
    vineCooldown: 0,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    stamina: 100,
    squashX: 1,
    squashY: 1,
    onIce: false,
    justLanded: false,
    justBounced: false,
    justJumped: false,
    justGrabbedVine: false,
  };
}

export function platformSurfaceYAt(p: PlatformBox, x: number, z: number): number | null {
  if (p.round && p.radius) {
    if (Math.hypot(x - p.x, z - p.z) <= p.radius + 0.35) {
      return p.y;
    }
    return null;
  }
  if (Math.abs(x - p.x) <= p.rx + 0.35 && Math.abs(z - p.z) <= p.rz + 0.35) {
    if (p.kind === 'ramp' && p.slopeAxis === 'z' && p.slopeLowY !== undefined) {
      // south edge (z = p.z + p.rz) is low, north edge (z = p.z - p.rz) is high (7.5)
      const highY = p.y * 2 - p.slopeLowY;
      const t = Math.max(0, Math.min(1, (p.z + p.rz - z) / (p.rz * 2)));
      return p.slopeLowY + t * (highY - p.slopeLowY);
    }
    return p.y;
  }
  return null;
}

export function supportHeightAt(
  x: number,
  y: number,
  z: number,
  biome: BiomeType,
  prevY: number,
): { height: number; platform: PlatformBox | null } {
  let bestHeight = groundHeightAt(x, z, biome);
  let bestPlatform: PlatformBox | null = null;
  const platforms = BIOME_PLATFORMS[biome] || [];
  const stepTolerance = 1.15;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    const py = platformSurfaceYAt(p, x, z);
    if (py === null) continue;
    // Accept landing from above or gently walking up ramps
    if ((prevY >= py - stepTolerance || y >= py - stepTolerance) && py >= bestHeight && py <= Math.max(prevY, y) + stepTolerance) {
      bestHeight = py;
      bestPlatform = p;
    }
  }
  return { height: bestHeight, platform: bestPlatform };
}

export function stepPhysics(
  state: PhysicsState,
  input: PhysicsInput,
  dt: number,
  biome: BiomeType,
): PhysicsState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  state.justLanded = false;
  state.justBounced = false;
  state.justJumped = false;
  state.justGrabbedVine = false;
  state.vineCooldown = Math.max(0, state.vineCooldown - clampedDt);

  const meta = BIOME_META[biome];
  const prevY = state.y;

  // Recover squash & stretch smoothly
  const squashRecover = 1 - Math.exp(-12 * clampedDt);
  state.squashX += (1 - state.squashX) * squashRecover;
  state.squashY += (1 - state.squashY) * squashRecover;

  // Jump input buffer
  if (input.jumpJustPressed) {
    state.jumpBufferTimer = 0.14;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - clampedDt);
  }

  // Coyote timer
  if (state.grounded || state.isClimbing || state.isHanging || state.isVineSwinging) {
    state.coyoteTimer = 0.14;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - clampedDt);
  }

  // Stamina regeneration when grounded/resting
  if (state.grounded) {
    state.stamina = Math.min(100, state.stamina + 36 * clampedDt);
  }

  // Swinging pendulum vine state (tree-to-tree swinging across all biomes!)
  const vines = BIOME_SWING_VINES[biome] || [];
  if (state.isVineSwinging && state.vineId) {
    const vn = vines.find((v) => v.id === state.vineId);
    if (!vn) {
      state.isVineSwinging = false;
      state.vineId = null;
    } else {
      // Pump pendulum using directional input
      const pumpStrength = 4.6;
      state.vineVelX += (-Math.sin(state.vineAngleX) * 6.8 + input.moveZ * pumpStrength) * clampedDt;
      state.vineVelZ += (-Math.sin(state.vineAngleZ) * 6.8 - input.moveX * pumpStrength) * clampedDt;
      const damp = Math.exp(-0.55 * clampedDt);
      state.vineVelX *= damp;
      state.vineVelZ *= damp;
      state.vineAngleX = Math.max(-1.05, Math.min(1.05, state.vineAngleX + state.vineVelX * clampedDt));
      state.vineAngleZ = Math.max(-1.05, Math.min(1.05, state.vineAngleZ + state.vineVelZ * clampedDt));

      const sinX = Math.sin(state.vineAngleX);
      const sinZ = Math.sin(state.vineAngleZ);
      const cosA = Math.sqrt(Math.max(0.25, 1 - Math.min(0.75, sinX * sinX + sinZ * sinZ)));
      state.x = vn.anchorX - sinZ * vn.length;
      state.z = vn.anchorZ + sinX * vn.length;
      state.y = vn.anchorY - cosA * vn.length - 0.55;
      state.vx = -state.vineVelZ * vn.length;
      state.vz = state.vineVelX * vn.length;
      state.vy = 0;

      if (Math.hypot(input.moveX, input.moveZ) > 0.12) {
        state.rotY = Math.atan2(input.moveX, input.moveZ);
      } else if (Math.hypot(state.vx, state.vz) > 0.6) {
        state.rotY = Math.atan2(state.vx, state.vz);
      }

      if (state.jumpBufferTimer > 0) {
        // Launch powerfully forward along swing tangent or move direction!
        state.isVineSwinging = false;
        state.vineId = null;
        state.vineCooldown = 0.52;
        const launchDirX = Math.hypot(input.moveX, input.moveZ) > 0.2 ? input.moveX : Math.sin(state.rotY);
        const launchDirZ = Math.hypot(input.moveX, input.moveZ) > 0.2 ? input.moveZ : Math.cos(state.rotY);
        const lLen = Math.hypot(launchDirX, launchDirZ) || 1;
        state.vx = state.vx * 0.72 + (launchDirX / lLen) * 10.5;
        state.vz = state.vz * 0.72 + (launchDirZ / lLen) * 10.5;
        state.vy = JUMP_VELOCITY * 1.12;
        state.jumpBufferTimer = 0;
        state.justJumped = true;
        state.grounded = false;
        state.squashX = 0.8;
        state.squashY = 1.24;
      } else if (input.interactJustPressed) {
        state.isVineSwinging = false;
        state.vineId = null;
        state.vineCooldown = 0.45;
        state.vy = -1.2;
      }
      return state;
    }
  }

  // Horizontal branch hanging & shimmying state (ALL biomes!)
  const branches = BIOME_HANG_BRANCHES[biome] || [];
  if (state.isHanging && state.hangBranchId) {
    const br = branches.find((b) => b.id === state.hangBranchId);
    if (!br) {
      state.isHanging = false;
      state.hangBranchId = null;
    } else {
      const cos = Math.cos(br.rotY);
      const sin = Math.sin(br.rotY);
      // Project player move vector onto branch axis so A/D or joystick shimmies cleanly along the branch
      const axisMove = input.moveX * cos + input.moveZ * -sin;
      state.hangOffset = Math.max(
        -br.length * 0.46,
        Math.min(br.length * 0.46, state.hangOffset + axisMove * 4.8 * clampedDt),
      );
      state.x = br.x + state.hangOffset * cos;
      state.z = br.z - state.hangOffset * sin;
      state.y = br.y - 0.88;
      state.vx = 0;
      state.vy = 0;
      state.vz = 0;
      if (Math.abs(axisMove) > 0.15) {
        state.rotY = Math.atan2(cos * Math.sign(axisMove), -sin * Math.sign(axisMove));
      }

      if (state.jumpBufferTimer > 0) {
        state.isHanging = false;
        state.hangBranchId = null;
        state.vx = input.moveX * 9.5;
        state.vz = input.moveZ * 9.5;
        state.vy = JUMP_VELOCITY * 0.98;
        state.jumpBufferTimer = 0;
        state.justJumped = true;
        state.grounded = false;
        state.squashX = 0.84;
        state.squashY = 1.18;
      } else if (input.interactJustPressed) {
        state.isHanging = false;
        state.hangBranchId = null;
        state.vy = -1.5;
      }
      return state;
    }
  }

  // Check trunk climbing
  const trunks = BIOME_TRUNKS[biome] || [];
  let nearTrunk = null;
  for (let i = 0; i < trunks.length; i++) {
    const tr = trunks[i];
    const dist = Math.hypot(state.x - tr.x, state.z - tr.z);
    if (dist <= tr.radius + 1.05 && state.y >= tr.baseY - 0.5 && state.y <= tr.topY + 0.6) {
      nearTrunk = tr;
      break;
    }
  }

  if (!state.isClimbing && nearTrunk && (Math.abs(input.moveZ) > 0.15 || Math.abs(input.moveX) > 0.15 || input.interactJustPressed)) {
    const toTrunkX = nearTrunk.x - state.x;
    const toTrunkZ = nearTrunk.z - state.z;
    const len = Math.hypot(toTrunkX, toTrunkZ) || 1;
    const dot = (input.moveX * toTrunkX + input.moveZ * toTrunkZ) / len;
    if (input.interactJustPressed || (dot > 0.45 && (!state.grounded || state.stamina > 12))) {
      state.isClimbing = true;
      state.isGliding = false;
      state.grounded = false;
      state.climbTrunkId = nearTrunk.id;
    }
  }

  if (state.isClimbing && nearTrunk) {
    // Push directly into trunk or hold jump to climb up, pull away to climb down
    const toTrunkX = nearTrunk.x - state.x;
    const toTrunkZ = nearTrunk.z - state.z;
    const len = Math.hypot(toTrunkX, toTrunkZ) || 1;
    const towardDot = (input.moveX * toTrunkX + input.moveZ * toTrunkZ) / len;
    const climbDir = input.jumpHeld ? 1 : towardDot > 0.25 ? 0.95 : towardDot < -0.25 ? -0.95 : 0;
    state.vy = climbDir * CLIMB_SPEED;
    state.y += state.vy * clampedDt;
    const tangentMove = (input.moveX * -toTrunkZ + input.moveZ * toTrunkX) / len;
    const angle = Math.atan2(state.x - nearTrunk.x, state.z - nearTrunk.z) + tangentMove * 2.4 * clampedDt;
    const r = nearTrunk.radius + 0.55;
    state.x = nearTrunk.x + Math.sin(angle) * r;
    state.z = nearTrunk.z + Math.cos(angle) * r;
    state.rotY = angle + Math.PI;
    state.stamina = Math.max(0, state.stamina - 3.2 * clampedDt);

    if (input.interactJustPressed || (climbDir < 0 && state.y <= groundHeightAt(state.x, state.z, biome) + 0.08)) {
      state.isClimbing = false;
      state.climbTrunkId = null;
      state.vy = 0;
    } else if (input.jumpJustPressed) {
      // Leap away from trunk!
      state.isClimbing = false;
      state.climbTrunkId = null;
      state.vx = Math.sin(angle) * 10.2;
      state.vz = Math.cos(angle) * 10.2;
      state.vy = JUMP_VELOCITY * 0.95;
      state.jumpBufferTimer = 0;
      state.justJumped = true;
    } else if (state.y >= nearTrunk.topY + 0.25) {
      state.y = nearTrunk.topY + 0.25;
      state.isClimbing = false;
      state.climbTrunkId = null;
      state.vy = 6.0;
    }
    return state;
  } else if (state.isClimbing) {
    state.isClimbing = false;
    state.climbTrunkId = null;
  }

  // Horizontal movement
  const mag = Math.hypot(input.moveX, input.moveZ);
  const nx = mag > 1 ? input.moveX / mag : input.moveX;
  const nz = mag > 1 ? input.moveZ / mag : input.moveZ;

  const canSprint = input.sprint && state.stamina > 4;
  if (canSprint && mag > 0.1 && state.grounded) {
    state.stamina = Math.max(0, state.stamina - 16 * clampedDt);
  }

  const targetSpeed = state.isGliding ? GLIDE_SPEED : canSprint ? RUN_SPEED : WALK_SPEED;
  const windX = input.windX ?? 0;
  const windZ = input.windZ ?? 0;

  let desiredVx = nx * targetSpeed + windX;
  let desiredVz = nz * targetSpeed + windZ;

  if (state.isGliding && mag < 0.08) {
    // Keep graceful forward momentum while gliding
    desiredVx = Math.sin(state.rotY) * (GLIDE_SPEED * 0.55) + windX;
    desiredVz = Math.cos(state.rotY) * (GLIDE_SPEED * 0.55) + windZ;
  }

  const frictionScale = state.onIce && state.grounded ? 0.22 : state.isGliding ? 0.38 : meta.friction;
  const accel = state.grounded ? 11.5 * frictionScale : 4.2;
  const blend = 1 - Math.exp(-accel * clampedDt);
  state.vx += (desiredVx - state.vx) * blend;
  state.vz += (desiredVz - state.vz) * blend;

  // Smooth facing rotation toward movement velocity
  if (mag > 0.1) {
    const targetRot = Math.atan2(nx, nz);
    let diff = targetRot - state.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    state.rotY += diff * (1 - Math.exp(-12 * clampedDt));
  }

  // Jump takeoff with coyote time & input buffer
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    state.isGliding = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.justJumped = true;
    state.squashX = 0.82;
    state.squashY = 1.22;
  }

  // Variable jump height cut on early release
  if (input.jumpJustReleased && state.vy > 3.5 && !state.isGliding) {
    state.vy *= 0.48;
  }

  // Aerodynamic gliding when airborne and holding Space
  const groundBelow = supportHeightAt(state.x, state.y, state.z, biome, prevY).height;
  const heightAboveGround = state.y - groundBelow;

  if (!state.grounded && input.jumpHeld && state.vy < 1.2 && heightAboveGround > 0.85) {
    state.isGliding = true;
  } else if (!input.jumpHeld || state.grounded) {
    state.isGliding = false;
  }

  if (state.isGliding) {
    const targetSink = GLIDE_SINK + (mag > 0.1 ? 0.35 : 0);
    state.vy += (targetSink - state.vy) * (1 - Math.exp(-8 * clampedDt));
  } else {
    state.vy -= GRAVITY * clampedDt;
  }

  // Integrate position
  state.x += state.vx * clampedDt;
  state.z += state.vz * clampedDt;
  state.y += state.vy * clampedDt;

  // Keep inside natural world radius with soft bounce back
  const distFromCenter = Math.hypot(state.x, state.z);
  if (distFromCenter > WORLD_RADIUS) {
    const s = WORLD_RADIUS / distFromCenter;
    state.x *= s;
    state.z *= s;
  }

  // Soft horizontal push-out against solid trunks so glider doesn't pass through them
  for (let i = 0; i < trunks.length; i++) {
    const tr = trunks[i];
    if (state.y >= tr.baseY && state.y <= tr.topY - 0.5) {
      const dx = state.x - tr.x;
      const dz = state.z - tr.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const minDist = tr.radius + 0.52;
      if (dist < minDist) {
        state.x = tr.x + (dx / dist) * minDist;
        state.z = tr.z + (dz / dist) * minDist;
      }
    }
  }

  // Check swinging vine grab (ALL biomes — press E or fly close to vine grab ring!)
  if (!state.grounded && state.vineCooldown <= 0) {
    for (let i = 0; i < vines.length; i++) {
      const vn = vines[i];
      const tipY = vn.anchorY - vn.length;
      const dist = Math.hypot(state.x - vn.anchorX, state.z - vn.anchorZ);
      if (dist <= 3.0 && state.y >= tipY - 2.6 && state.y <= vn.anchorY - 1.5) {
        if (input.interactJustPressed || (dist <= 1.85 && Math.abs(state.y - tipY) <= 1.8)) {
          state.isVineSwinging = true;
          state.isGliding = false;
          state.vineId = vn.id;
          state.vineAngleX = Math.max(-0.55, Math.min(0.55, (state.z - vn.anchorZ) / vn.length));
          state.vineAngleZ = Math.max(-0.55, Math.min(0.55, -(state.x - vn.anchorX) / vn.length));
          state.vineVelX = Math.max(-3.0, Math.min(3.0, state.vz / vn.length));
          state.vineVelZ = Math.max(-3.0, Math.min(3.0, -state.vx / vn.length));
          state.justGrabbedVine = true;
          return state;
        }
      }
    }
  }

  // Check horizontal hanging branch grab (ALL biomes!)
  if (!state.grounded && state.vy < 3.0) {
    for (let i = 0; i < branches.length; i++) {
      const br = branches[i];
      const cos = Math.cos(br.rotY);
      const sin = Math.sin(br.rotY);
      const dx = state.x - br.x;
      const dz = state.z - br.z;
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;
      if (Math.abs(localX) <= br.length * 0.5 && Math.abs(localZ) <= 1.2 && Math.abs(state.y - (br.y - 0.88)) <= 1.15) {
        if (input.interactJustPressed || (input.jumpHeld && state.vy < -0.5)) {
          state.isHanging = true;
          state.isGliding = false;
          state.hangBranchId = br.id;
          state.hangOffset = Math.max(-br.length * 0.46, Math.min(br.length * 0.46, localX));
          state.y = br.y - 0.88;
          state.vx = 0;
          state.vy = 0;
          state.vz = 0;
          return state;
        }
      }
    }
  }

  // Support / ground / platform landing
  const support = supportHeightAt(state.x, state.y, state.z, biome, prevY);
  if (state.y <= support.height) {
    const impactVy = Math.abs(state.vy);
    state.y = support.height;

    if (support.platform?.bounceVy) {
      state.vy = support.platform.bounceVy;
      state.grounded = false;
      state.isGliding = false;
      state.justBounced = true;
      state.squashX = 0.72;
      state.squashY = 1.35;
    } else {
      if (!state.grounded && impactVy > 3.5) {
        state.justLanded = true;
        state.squashX = 1.24;
        state.squashY = 0.76;
      }
      state.vy = 0;
      state.grounded = true;
      state.isGliding = false;
      state.onIce = support.platform?.kind === 'ice';
    }
  } else if (state.grounded && state.y - support.height > 0.45) {
    state.grounded = false;
    state.onIce = false;
  }

  return state;
}
