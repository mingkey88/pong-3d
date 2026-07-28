import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from '../src/camera.js';

const near = (a, b, tol = 1e-6) => Math.abs(a - b) < tol;

// A camera at height 0 derives a pitch of 0, so this is the simplest case to
// reason about: pure perspective divide, nothing else.
const flat = () => createCamera({ back: 1000, height: 0, lookAtZ: 0, focal: 900, near: 60 });

// project() now returns coordinates around the camera's own optical centre.
// Where that centre lands on a screen is viewport.js's decision, not this
// file's — which is what allows the frame to adapt to a phone at all.
test('a point at the arena centre projects to the optical centre', () => {
  const p = flat().project({ x: 0, y: 0, z: 0 });
  assert.ok(p);
  assert.ok(near(p.sx, 0));
  assert.ok(near(p.sy, 0));
});

test('perspective divide shrinks offsets with distance', () => {
  const camera = flat();
  const nearPoint = camera.project({ x: 100, y: 0, z: 0 }); // 1000 away
  const farPoint = camera.project({ x: 100, y: 0, z: 1000 }); // 2000 away
  assert.ok(near(nearPoint.sx, (100 * 900) / 1000)); // 90
  assert.ok(near(farPoint.sx, (100 * 900) / 2000)); // 45
  assert.ok(farPoint.sx < nearPoint.sx, 'farther should be closer to centre');
});

test('world Y points up, so a raised point draws HIGHER on screen', () => {
  const p = flat().project({ x: 0, y: 100, z: 0 });
  assert.ok(p.sy < 0, 'screen Y grows downward; +Y world must reduce it');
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

// This is the assertion that catches a flipped pitch sign. Merely checking
// "the view moved" passes for BOTH signs — one of them aims at the ceiling and
// slides the arena off the bottom of the screen, which looks like a rendering
// bug and isn't one. Pinning the aim point is what makes the test worth having.
test('an elevated camera aims exactly at its lookAt point', () => {
  const raised = createCamera({ back: 1000, height: 500, lookAtZ: 1200, focal: 900, near: 60 });
  const target = raised.project({ x: 0, y: 0, z: 1200 });
  assert.ok(target, 'the aim point must be visible');
  assert.ok(near(target.sx, 0, 1e-9), `aim point drifted horizontally to ${target.sx}`);
  assert.ok(near(target.sy, 0, 1e-9), `aim point should be dead centre, was ${target.sy}`);
});

test('raising the camera derives a downward tilt, not an upward one', () => {
  const raised = createCamera({ back: 1000, height: 500, lookAtZ: 1200, focal: 900, near: 60 });
  assert.ok(raised.pitch > 0, 'an elevated camera must tilt down');

  // Looking down, the floor beneath you appears LOW and the far wall appears
  // HIGH. If the sign were flipped, these two would swap.
  const floorNearby = raised.project({ x: 0, y: -300, z: 0 });
  const farWallTop = raised.project({ x: 0, y: 300, z: 2400 });
  assert.ok(floorNearby.sy > 0, 'nearby floor should be below centre');
  assert.ok(farWallTop.sy < 0, 'the top of the far wall should be above centre');
});

test('a camera at zero height derives zero pitch', () => {
  assert.equal(createCamera({ back: 1000, height: 0, lookAtZ: 1200 }).pitch, 0);
});
