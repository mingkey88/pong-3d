import test from 'node:test';
import assert from 'node:assert/strict';
import { createCamera } from '../src/camera.js';
import { arenaBounds, planeBounds, fitViewport } from '../src/viewport.js';
import { ARENA, VIEWPORT } from '../src/config.js';

const camera = createCamera();
const bounds = arenaBounds(camera, ARENA);
const fit = (width, height) => fitViewport({ width, height, bounds });

// The old renderer's scale, verbatim, so the no-regression tests below compare
// against the real thing rather than against numbers copied out by hand.
const oldScale = (width, height) => Math.min(width / 1600, height / 900);

test('the arena bounding box is measured, not assumed', () => {
  assert.ok(bounds.width > 0 && bounds.height > 0);
  // Symmetric in x, because the camera sits on the centre line.
  assert.ok(Math.abs(bounds.centreX) < 1e-9, `arena is off-centre by ${bounds.centreX}`);
  // Wider than tall — this is why portrait is the hard case.
  assert.ok(bounds.width > bounds.height);
});

// ─────────────────────────────────────────────────────────────────────────────
// The claim that made this change safe to make: 16:9 screens are untouched.
// Argued in the spec, asserted here, because "I checked the arithmetic once" is
// not a thing that survives someone tuning CAMERA.focal in six months.
// ─────────────────────────────────────────────────────────────────────────────
for (const [width, height] of [
  [1600, 900],
  [1920, 1080],
  [1280, 720],
  [2560, 1440],
  [800, 450],
]) {
  test(`${width}x${height} renders at exactly the scale it did before`, () => {
    assert.ok(
      Math.abs(fit(width, height).scale - oldScale(width, height)) < 1e-9,
      `expected ${oldScale(width, height)}, got ${fit(width, height).scale}`
    );
  });
}

test('wider-than-16:9 windows are also unchanged, since height still binds', () => {
  // An ultra-wide window has spare width, so the old code was height-limited
  // and so is the new ceiling. Same answer, for the same reason.
  assert.ok(Math.abs(fit(2560, 900).scale - oldScale(2560, 900)) < 1e-9);
});

// ─────────────────────────────────────────────────────────────────────────────
// And the case that prompted all of this.
// ─────────────────────────────────────────────────────────────────────────────
test('a portrait phone gets a far bigger arena than the old letterbox gave it', () => {
  const view = fit(390, 844);
  assert.ok(
    view.scale > oldScale(390, 844) * 1.5,
    `portrait scale ${view.scale} is no better than the old ${oldScale(390, 844)}`
  );
});

for (const [name, width, height] of [
  ['portrait phone', 390, 844],
  ['landscape phone', 844, 390],
  ['small portrait phone', 320, 568],
  ['tablet portrait', 768, 1024],
  ['tall desktop window', 700, 1200],
]) {
  test(`${name} (${width}x${height}) fits the whole arena on screen`, () => {
    const view = fit(width, height);
    const left = view.originX + bounds.minX * view.scale;
    const right = view.originX + bounds.maxX * view.scale;
    const top = view.originY + bounds.minY * view.scale;
    const bottom = view.originY + bounds.maxY * view.scale;

    assert.ok(left >= -0.5, `arena runs off the left by ${-left}px`);
    assert.ok(right <= width + 0.5, `arena runs off the right by ${right - width}px`);
    assert.ok(top >= -0.5, `arena runs off the top by ${-top}px`);
    assert.ok(bottom <= height + 0.5, `arena runs off the bottom by ${bottom - height}px`);
  });

  test(`${name} keeps the arena clear of the thumb band at the bottom`, () => {
    const view = fit(width, height);
    const bottom = view.originY + bounds.maxY * view.scale;
    assert.ok(
      bottom <= height - view.uiBottom + 0.5,
      `arena reaches ${bottom}px, into the ${view.uiBottom}px thumb band`
    );
  });
}

test('the zoom ceiling is anchored to height alone', () => {
  // This is the trap the first draft fell into: a width-anchored ceiling looks
  // identical on every desktop and silently reinstates the portrait bug, since
  // no phone can honour a 1600-wide reference.
  const portrait = fit(390, 844);
  const widthAnchored = Math.min(390 / VIEWPORT.referenceWidth, 844 / VIEWPORT.referenceHeight);
  assert.ok(portrait.scale > widthAnchored * 1.5);
});

test('a degenerate window does not produce NaN or a negative scale', () => {
  for (const [w, h] of [[0, 0], [1, 1], [10, 4000]]) {
    const view = fit(w, h);
    assert.ok(Number.isFinite(view.scale), `scale was ${view.scale} at ${w}x${h}`);
    assert.ok(view.scale > 0, `scale was ${view.scale} at ${w}x${h}`);
    assert.ok(Number.isFinite(view.originX) && Number.isFinite(view.originY));
  }
});

test('a camera pointed away from the arena degrades instead of dividing by zero', () => {
  // Every corner behind the near plane: nothing to fit. The game should still
  // run and be visibly misconfigured, not crash or emit NaN.
  const backwards = createCamera({ back: -6000 });
  const empty = arenaBounds(backwards, ARENA);
  assert.ok(empty.width > 0 && Number.isFinite(empty.width));
  assert.ok(Number.isFinite(fitViewport({ width: 800, height: 600, bounds: empty }).scale));
});

test('the player plane is measured separately, and sits inside the whole arena', () => {
  const plane = planeBounds(camera, ARENA, 0);
  // The near face is the biggest thing in the box, so it sets the box's width.
  assert.ok(Math.abs(plane.width - bounds.width) < 1e-9);
  // But not its height: the far wall's top edge rides above the near face.
  assert.ok(plane.height < bounds.height);
});
