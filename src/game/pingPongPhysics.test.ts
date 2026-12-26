import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialPingPongState, hitPingPongBall, stepPingPongBall, PINGPONG_TABLE } from './pingPongPhysics';

test('hitting ball activates rally toward opposite side', () => {
  const init = createInitialPingPongState();
  const hit = hitPingPongBall(init, PINGPONG_TABLE.cx, PINGPONG_TABLE.cz + 3, 'p1', 6);
  assert.equal(hit.active, true);
  assert.ok(hit.vz < 0, 'ball hit from south side should travel north');
});

test('ball bounces off table surface', () => {
  let s = hitPingPongBall(createInitialPingPongState(), PINGPONG_TABLE.cx, PINGPONG_TABLE.cz + 2, 'p1', 3);
  s.vy = -5;
  s.y = PINGPONG_TABLE.topY + PINGPONG_TABLE.ballRadius + 0.02;
  const res = stepPingPongBall(s, 0.02);
  assert.equal(res.bouncedTable, true);
  assert.ok(res.state.vy > 0);
});

test('ball going out of bounds scores point and resets rally', () => {
  let s = createInitialPingPongState();
  s.active = true;
  s.z = PINGPONG_TABLE.cz + PINGPONG_TABLE.halfZ + 6;
  s.y = 0.1;
  const res = stepPingPongBall(s, 0.02);
  assert.equal(res.scored, 'A');
  assert.equal(res.state.scoreA, 1);
  assert.equal(res.state.active, false);
});
