import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from '../src/camera.js';

const near = (a, b, tol = 1e-6) => Math.abs(a - b) < tol;

// A camera with no tilt, 1000 units behind the origin, is the simplest case to
// reason about: pure perspective divide, nothing else.
const flat = () => createCamera({ back: 1000, height: 0, pitch: 0, focal: 900, near: 60 });

test('a point at the arena centre projects to the centre of the screen', () => {
  const p = flat().project({ x: 0, y: 0, z: 0 });
  assert.ok(p);
  assert.ok(near(p.sx, 800));
  assert.ok(near(p.sy, 450));
});

test('perspective divide shrinks offsets with distance', () => {
  const camera = flat();
  const nearPoint = camera.project({ x: 100, y: 0, z: 0 }); // 1000 away
  const farPoint = camera.project({ x: 100, y: 0, z: 1000 }); // 2000 away
  assert.ok(near(nearPoint.sx, 800 + (100 * 900) / 1000)); // 890
  assert.ok(near(farPoint.sx, 800 + (100 * 900) / 2000)); // 845
  assert.ok(farPoint.sx < nearPoint.sx, 'farther should be closer to centre');
});

test('world Y points up, so a raised point draws HIGHER on screen', () => {
  const p = flat().project({ x: 0, y: 100, z: 0 });
  assert.ok(p.sy < 450, 'screen Y grows downward; +Y world must reduce it');
});

test('scale halves when a point is twice as far away', () => {
  const camera = flat();
  const a = camera.project({ x: 0, y: 0, z: 0 });
  const b = camera.project({ x: 0, y: 0, z: 1000 });
  assert.ok(near(b.scale, a.scale / 2));
});

test('points at or behind the near plane are culled instead of dividing by zero', () => {
  const camera = flat();
  assert.equal(camera.project({ x: 0, y: 0, z: -1000 }), null); // exactly at camera
  assert.equal(camera.project({ x: 0, y: 0, z: -2000 }), null); // behind camera
  assert.equal(camera.project({ x: 0, y: 0, z: -990 }), null); // inside near plane
});

test('pitch tilts the view without moving the depth axis origin', () => {
  const tilted = createCamera({ back: 1000, height: 0, pitch: 0.3, focal: 900, near: 60 });
  const p = tilted.project({ x: 0, y: 0, z: 0 });
  assert.ok(p, 'centre should still be visible when tilted');
  assert.ok(p.sy > 450, 'tilting the camera down pushes the centre lower on screen');
});
