import test from 'node:test';
import assert from 'node:assert/strict';
import { v3, add, sub, scale, length, normalize, clamp } from '../src/vec3.js';

test('length of a 3-4-0 triangle is 5', () => {
  assert.equal(length(v3(3, 4, 0)), 5);
});

test('normalize produces a unit vector in the same direction', () => {
  const n = normalize(v3(0, 0, 7));
  assert.equal(n.x, 0);
  assert.equal(n.y, 0);
  assert.equal(n.z, 1);
});

test('normalize of a zero vector returns zero rather than NaN', () => {
  const n = normalize(v3(0, 0, 0));
  assert.equal(n.x, 0);
  assert.equal(n.y, 0);
  assert.equal(n.z, 0);
});

test('add, sub and scale operate componentwise', () => {
  assert.deepEqual(add(v3(1, 2, 3), v3(10, 20, 30)), { x: 11, y: 22, z: 33 });
  assert.deepEqual(sub(v3(10, 20, 30), v3(1, 2, 3)), { x: 9, y: 18, z: 27 });
  assert.deepEqual(scale(v3(1, -2, 3), 2), { x: 2, y: -4, z: 6 });
});

test('clamp bounds a value on both sides', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
});
