import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA, CAMERA, BALL, AI_PRESETS } from '../src/config.js';

test('arena is deep enough for ~2.4s of flight at serve speed', () => {
  const flightSeconds = ARENA.depth / BALL.startSpeed;
  assert.ok(flightSeconds >= 2.2, `flight was ${flightSeconds}s, too twitchy`);
  assert.ok(flightSeconds <= 3.0, `flight was ${flightSeconds}s, too sluggish`);
});

test('camera sits behind the player plane and above centre', () => {
  assert.ok(CAMERA.back > 0, 'camera must be behind z=0');
  assert.ok(CAMERA.height > 0, 'camera must be above arena centre to see the floor');
});

test('every AI preset carries a reticle strength', () => {
  for (const name of ['easy', 'normal', 'hard']) {
    const preset = AI_PRESETS[name];
    assert.ok(preset, `missing preset ${name}`);
    assert.equal(typeof preset.reticle, 'number');
    assert.ok(preset.reticle >= 0 && preset.reticle <= 1);
  }
  assert.equal(AI_PRESETS.hard.reticle, 0, 'hard removes the training wheels');
});
