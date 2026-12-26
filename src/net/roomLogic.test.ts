import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ROOM_PLAYERS,
  buildInviteUrl,
  canJoinRoom,
  createSanitizedPlayer,
  getHostPeerId,
  sanitizeRoomCode,
} from './roomLogic.ts';

test('room code sanitization strips invalid chars and uppercases', () => {
  assert.equal(sanitizeRoomCode(' bosque 1!! '), 'BOSQUE1');
  assert.equal(sanitizeRoomCode('priv-42'), 'PRIV-42');
  assert.equal(sanitizeRoomCode('x'), 'BOSQUE-1');
});

test('host peer id is deterministic per room code', () => {
  assert.equal(getHostPeerId('bosque-1'), getHostPeerId('BOSQUE-1'));
  assert.equal(getHostPeerId('COPA-2'), 'sgo-v1-copa-2-host');
});

test('5-player room cap allows up to 5 distinct players and rejects 6th', () => {
  assert.equal(MAX_ROOM_PLAYERS, 5);
  const four = ['p1', 'p2', 'p3', 'p4'];
  assert.equal(canJoinRoom(four, 'p5'), true);
  const five = ['p1', 'p2', 'p3', 'p4', 'p5'];
  assert.equal(canJoinRoom(five, 'p6'), false);
  // Existing player reconnecting is allowed even when full
  assert.equal(canJoinRoom(five, 'p3'), true);
});

test('createSanitizedPlayer clamps coordinates and sanitizes display name', () => {
  const p = createSanitizedPlayer('p1', 'BOSQUE-1', {
    displayName: '<script>Nube</script>',
    x: 999,
    z: -999,
    biome: 'invalid' as 'lobby',
  });
  assert.equal(p.displayName, 'scriptNube/script');
  assert.equal(p.x, 85);
  assert.equal(p.z, -85);
  assert.equal(p.biome, 'lobby');
});

test('buildInviteUrl sets sala query param cleanly', () => {
  const link = buildInviteUrl('priv-7', 'https://example.github.io/sugar-gliders/?autostart=1');
  assert.equal(link, 'https://example.github.io/sugar-gliders/?sala=PRIV-7');
});
