import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, serve, stepWorld } from '../src/game.js';
import { ARENA, BALL } from '../src/config.js';

// Worlds start frozen for the countdown; every test that needs the ball to
// actually travel has to thaw it first.
function playing(difficulty = 'normal') {
  const world = createWorld(difficulty);
  world.frozen = false;
  return world;
}

const step = (world, intent = null) => stepWorld(world, 1 / 120, intent);

test('a new world starts level, with the ball at the centre', () => {
  const world = createWorld('normal');
  assert.equal(world.score.player, 0);
  assert.equal(world.score.ai, 0);
  assert.equal(world.ball.pos.z, ARENA.depth / 2);
});

test('the ball bounces off the side wall instead of leaving the arena', () => {
  const world = playing();
  world.ball.pos = { x: 480, y: 0, z: ARENA.depth / 2 };
  world.ball.vel = { x: 900, y: 0, z: 10 };
  const events = [];
  for (let i = 0; i < 40; i++) events.push(...step(world));
  assert.ok(world.ball.pos.x <= ARENA.width / 2, 'ball escaped through the wall');
  assert.ok(events.includes('wall'), 'no wall event was reported');
  assert.ok(world.ball.vel.x < 0, 'x velocity should have reversed');
});

test('the ball bounces off the floor', () => {
  const world = playing();
  world.ball.pos = { x: 0, y: -280, z: ARENA.depth / 2 };
  world.ball.vel = { x: 0, y: -900, z: 10 };
  for (let i = 0; i < 40; i++) step(world);
  assert.ok(world.ball.pos.y >= -ARENA.height / 2, 'ball fell through the floor');
  assert.ok(world.ball.vel.y > 0, 'y velocity should have reversed');
});

test('a ball reaching the player back wall scores for the AI', () => {
  const world = playing();
  world.ball.pos = { x: 0, y: 0, z: 60 };
  world.ball.vel = { x: 0, y: 0, z: -1200 };
  // Park the player paddle in a corner so it cannot intercept.
  world.player.x = 300;
  world.player.y = 180;
  const events = [];
  for (let i = 0; i < 30; i++) events.push(...step(world));
  assert.equal(world.score.ai, 1);
  assert.ok(events.includes('scoreAi'));
});

test('a ball reaching the far back wall scores for the player', () => {
  const world = playing();
  world.ball.pos = { x: 0, y: 0, z: ARENA.depth - 60 };
  world.ball.vel = { x: 0, y: 0, z: 1200 };
  world.ai.x = 300;
  world.ai.y = 180;
  world.aiTarget = { x: 300, y: 180 };
  world.aiTimer = 999; // stop it reacting and saving itself
  const events = [];
  for (let i = 0; i < 30; i++) events.push(...step(world));
  assert.equal(world.score.player, 1);
  assert.ok(events.includes('scorePlayer'));
});

test('serve sends the ball toward whoever was scored on', () => {
  const world = createWorld('normal');
  serve(world, true);
  assert.ok(world.ball.vel.z < 0, 'serving toward the player means negative z');
  serve(world, false);
  assert.ok(world.ball.vel.z > 0);
});

test('keyboard intent moves the player paddle and the walls contain it', () => {
  const world = playing();
  const startX = world.player.x;
  for (let i = 0; i < 60; i++) step(world, { x: 1, y: 0 });
  assert.ok(world.player.x > startX, 'paddle did not move right');
  for (let i = 0; i < 600; i++) step(world, { x: 1, y: 0 });
  assert.ok(world.player.x <= ARENA.width / 2, 'paddle left the arena');
});

// ---------------------------------------------------------------------------
// Task 6: paddle returns, bounce steering, AI behaviour
// ---------------------------------------------------------------------------

test('the player paddle returns a ball instead of letting it through', () => {
  const world = playing();
  world.player.x = 0;
  world.player.y = 0;
  world.ball.pos = { x: 0, y: 0, z: 400 };
  world.ball.vel = { x: 0, y: 0, z: -1400 };
  const events = [];
  for (let i = 0; i < 60; i++) events.push(...step(world, { x: 0, y: 0 }));
  assert.ok(events.includes('paddle'), 'paddle never registered a hit');
  assert.equal(world.score.ai, 0, 'ball got through a paddle sitting right in front of it');
  assert.ok(world.ball.vel.z > 0, 'ball should be heading back down the arena');
});

test('striking off-centre steers the return toward that side', () => {
  const world = playing();
  world.player.x = 0;
  world.player.y = 0;
  // Aim at the right-hand part of the paddle face.
  world.ball.pos = { x: 100, y: 0, z: 400 };
  world.ball.vel = { x: 0, y: 0, z: -1400 };
  for (let i = 0; i < 60; i++) step(world, { x: 0, y: 0 });
  assert.ok(world.ball.vel.x > 0, 'a hit right of centre should send the ball right');
});

test('a paddle hit speeds the ball up but never past the cap', () => {
  const world = playing();
  world.player.x = 0;
  world.player.y = 0;
  world.ball.pos = { x: 0, y: 0, z: 400 };
  world.ball.vel = { x: 0, y: 0, z: -BALL.maxSpeed * 2 };
  for (let i = 0; i < 60; i++) step(world, { x: 0, y: 0 });
  const speed = Math.hypot(world.ball.vel.x, world.ball.vel.y, world.ball.vel.z);
  assert.ok(speed <= BALL.maxSpeed + 1e-6, `speed ${speed} exceeded the cap`);
});

test('the AI tracks an incoming ball and saves it', () => {
  const world = playing('hard');
  world.ai.x = 0;
  world.ball.pos = { x: 300, y: 0, z: 1200 };
  world.ball.vel = { x: 0, y: 0, z: 900 };

  // Only measure while the ball is still INCOMING. Once the AI has made its
  // save the ball heads away, and returning to centre is then the correct
  // behaviour — not a tracking failure. (Asserting at the end of the run
  // catches the AI back at x=0 and looks like a bug when it isn't.)
  let closest = Infinity;
  const events = [];
  for (let i = 0; i < 240; i++) {
    if (world.ball.vel.z > 0) closest = Math.min(closest, Math.abs(world.ai.x - 300));
    events.push(...step(world));
  }

  assert.ok(closest < 120, `AI never got closer than ${closest.toFixed(0)} units to the ball`);
  assert.ok(events.includes('paddle'), 'the hard AI should have saved a ball aimed straight at it');
  assert.equal(world.score.player, 0, 'ball got past the hard AI');
});

test('the easy AI is meaningfully worse than the hard AI', () => {
  const settle = (difficulty) => {
    const world = playing(difficulty);
    world.ai.x = 0;
    world.ball.pos = { x: 400, y: 0, z: 1200 };
    world.ball.vel = { x: 0, y: 0, z: 900 };
    for (let i = 0; i < 120; i++) step(world);
    return Math.abs(world.ai.x - 400);
  };
  // Averaged, because both AIs aim with deliberate random error.
  let easyTotal = 0;
  let hardTotal = 0;
  for (let i = 0; i < 20; i++) {
    easyTotal += settle('easy');
    hardTotal += settle('hard');
  }
  assert.ok(easyTotal / 20 > hardTotal / 20, 'easy AI should be further off on average');
});
