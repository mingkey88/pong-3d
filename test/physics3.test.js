import test from 'node:test';
import assert from 'node:assert/strict';
import { sweptAABB3, paddleBox3, fold, predictArrival, pointInRect } from '../src/physics3.js';

const near = (a, b, tol = 1e-6) => Math.abs(a - b) < tol;

// The whole reason this function exists. The ball starts in front of the paddle
// and ends up well behind it, never overlapping at either sampled moment.
// Checking only the destination would let it sail through solid matter.
test('detects a ball that tunnels clean through the paddle in one step', () => {
  const box = { minX: -130, maxX: 130, minY: -90, maxY: 90, minZ: 0, maxZ: 24 };
  const hit = sweptAABB3(0, 0, -50, 0, 0, 300, box);
  assert.ok(hit, 'tunnelling ball was missed entirely');
  assert.ok(near(hit.t, 50 / 300, 1e-9), `expected t≈0.1667, got ${hit.t}`);
  assert.equal(hit.nz, -1, 'should enter through the near face');
  assert.equal(hit.nx, 0);
  assert.equal(hit.ny, 0);
});

test('returns null when the path passes beside the box', () => {
  const box = { minX: -130, maxX: 130, minY: -90, maxY: 90, minZ: 0, maxZ: 24 };
  assert.equal(sweptAABB3(0, 200, -50, 0, 0, 300, box), null);
});

test('returns null when the step stops short of the box', () => {
  const box = { minX: -130, maxX: 130, minY: -90, maxY: 90, minZ: 0, maxZ: 24 };
  assert.equal(sweptAABB3(0, 0, -500, 0, 0, 100, box), null);
});

test('paddleBox3 grows the paddle by the ball radius on every axis', () => {
  const box = paddleBox3({ x: 0, y: 0, z: 0, w: 260, h: 180, thickness: 24 }, 18);
  assert.equal(box.minX, -130 - 18);
  assert.equal(box.maxX, 130 + 18);
  assert.equal(box.minY, -90 - 18);
  assert.equal(box.maxY, 90 + 18);
  assert.equal(box.minZ, -12 - 18);
  assert.equal(box.maxZ, 12 + 18);
});

test('fold reflects an out-of-bounds coordinate back inside', () => {
  assert.equal(fold(0, 500), 0);
  assert.equal(fold(300, 500), 300);
  // Travel 1200 from centre: hits +500 at 500, turns around, is at -200 by 1200.
  assert.equal(fold(1200, 500), -200);
  assert.equal(fold(-1200, 500), 200);
  // A full round trip returns you to the start.
  assert.ok(near(fold(2000, 500), 0));
});

test('predictArrival returns the straight-line landing point when no wall is hit', () => {
  const ball = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 1000 } };
  const arrival = predictArrival(ball, 2400, { width: 1000, height: 600, depth: 2400 });
  assert.ok(arrival);
  assert.ok(near(arrival.x, 0));
  assert.ok(near(arrival.y, 0));
});

test('predictArrival accounts for bounces off the side walls', () => {
  // 2.4s of flight, drifting +500/s in x ⇒ 1200 units of unfolded travel.
  const ball = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 500, y: 0, z: 1000 } };
  const arrival = predictArrival(ball, 2400, { width: 1000, height: 600, depth: 2400 });
  assert.ok(arrival);
  assert.ok(near(arrival.x, -200), `expected x≈-200, got ${arrival.x}`);
});

test('predictArrival returns null when the ball is moving away from the plane', () => {
  const ball = { pos: { x: 0, y: 0, z: 1000 }, vel: { x: 0, y: 0, z: -1000 } };
  assert.equal(predictArrival(ball, 2400, { width: 1000, height: 600, depth: 2400 }), null);
});

test('pointInRect hit-tests a UI rectangle', () => {
  const r = { x: 10, y: 20, w: 100, h: 50 };
  assert.equal(pointInRect(50, 40, r), true);
  assert.equal(pointInRect(5, 40, r), false);
});
