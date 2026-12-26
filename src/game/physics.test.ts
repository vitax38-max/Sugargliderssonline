import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialPhysicsState, stepPhysics } from './physics';
import { groundHeightAt, LOBBY_TRUNKS } from './worldData';

const neutralInput = {
  moveX: 0,
  moveZ: 0,
  sprint: false,
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  interactJustPressed: false,
};

test('jump takeoff applies upward velocity and squash-stretch', () => {
  const s = createInitialPhysicsState(0, 0, 18);
  stepPhysics(s, { ...neutralInput, jumpHeld: true, jumpJustPressed: true }, 0.016, 'lobby');
  assert.equal(s.justJumped, true);
  assert.ok(s.vy > 8, 'expected upward velocity after jump');
  assert.ok(s.squashY > 1.05, 'expected vertical stretch on takeoff');
  assert.equal(s.grounded, false);
});

test('gliding slows vertical descent compared to freefall', () => {
  const fall = createInitialPhysicsState(5, 14, 15);
  fall.grounded = false;
  fall.vy = -2;
  const glide = createInitialPhysicsState(5, 14, 15);
  glide.grounded = false;
  glide.vy = -2;

  for (let i = 0; i < 25; i++) {
    stepPhysics(fall, neutralInput, 0.02, 'lobby');
    stepPhysics(glide, { ...neutralInput, jumpHeld: true, moveZ: -1 }, 0.02, 'lobby');
  }
  assert.ok(glide.y > fall.y + 1.5, `expected glide (${glide.y}) to stay higher than freefall (${fall.y})`);
  assert.equal(glide.isGliding, true);
});

test('bounce mushroom launches glider upward', () => {
  const s = createInitialPhysicsState(19, 3.0, 6);
  s.grounded = false;
  s.vy = -6;
  for (let i = 0; i < 20; i++) {
    stepPhysics(s, neutralInput, 0.02, 'lobby');
    if (s.justBounced) break;
  }
  assert.equal(s.justBounced, true);
  assert.ok(s.vy > 10, 'expected bounce mushroom upward impulse');
});

test('trunk climbing prevents clipping inside trunk', () => {
  const trunk = LOBBY_TRUNKS[0];
  const s = createInitialPhysicsState(trunk.x + 1, 2, trunk.z);
  s.grounded = false;
  stepPhysics(s, neutralInput, 0.016, 'lobby');
  const dist = Math.hypot(s.x - trunk.x, s.z - trunk.z);
  assert.ok(dist >= trunk.radius + 0.5, 'expected glider pushed outside trunk radius');
});

test('ground height is flat inside lobby glade', () => {
  assert.equal(groundHeightAt(0, 0, 'lobby'), 0);
  assert.equal(groundHeightAt(12, -10, 'lobby'), 0);
  assert.ok(groundHeightAt(72, 0, 'lobby') > 1, 'expected hills outside expanded lobby glade');
});

test('glider grabs swing vine, pumps pendulum, and launches forward', () => {
  // First lobby vine is anchored at (16, 16.5, 12), length 8.5 -> tipY = 8.0
  const s = createInitialPhysicsState(16, 8.2, 12.2);
  s.grounded = false;
  s.vz = 4;
  stepPhysics(s, { ...neutralInput, interactJustPressed: true }, 0.02, 'lobby');
  assert.equal(s.isVineSwinging, true);
  assert.equal(s.justGrabbedVine, true);

  for (let i = 0; i < 12; i++) {
    stepPhysics(s, { ...neutralInput, moveZ: 1 }, 0.02, 'lobby');
  }
  assert.ok(Math.abs(s.vineAngleX) > 0.05, 'expected vine pendulum angle to swing when pumping');

  stepPhysics(s, { ...neutralInput, jumpJustPressed: true, moveZ: 1 }, 0.02, 'lobby');
  assert.equal(s.isVineSwinging, false);
  assert.equal(s.justJumped, true);
  assert.ok(s.vy > 8, 'expected upward impulse when launching off vine');
});

test('glider shimmies along hanging branch in tropical biome', () => {
  const s = createInitialPhysicsState(0, 13.0, -16);
  s.grounded = false;
  s.isHanging = true;
  s.hangBranchId = 'tr_br_3';
  s.hangOffset = 0;
  for (let i = 0; i < 10; i++) {
    stepPhysics(s, { ...neutralInput, moveZ: -1 }, 0.02, 'tropical');
  }
  assert.ok(Math.abs(s.hangOffset) > 0.3, 'expected glider to shimmy along branch');
});
