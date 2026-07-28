/**
 * game.js — the rules of 3D Pong.
 *
 * No canvas. No DOM. No sound. This file could run on a server, in a test
 * runner, or on a machine with no screen attached, and it would play a
 * perfectly correct game that nobody could see.
 *
 * That constraint is not purity for its own sake. It's what lets you answer the
 * only question that matters when something looks wrong: "is the simulation
 * broken, or just the picture of it?" You can always answer that here, because
 * this file has no picture.
 *
 * Communication with the outside world is one-way and deliberately thin:
 * stepWorld returns a list of things that HAPPENED ('wall', 'paddle',
 * 'scorePlayer', 'scoreAi'). main.js decides those should make noise and shake
 * the screen. This file has no opinion about that whatsoever.
 */

import { ARENA, BALL, PADDLE, RULES, AI_PRESETS } from './config.js';
import { sweptAABB3, paddleBox3, predictArrival } from './physics3.js';
import { clamp, length, normalize, scale } from './vec3.js';

const halfW = ARENA.width / 2;
const halfH = ARENA.height / 2;

function makePaddle(z) {
  return { x: 0, y: 0, z, w: PADDLE.w, h: PADDLE.h, thickness: PADDLE.thickness };
}

export function createWorld(difficulty = 'normal') {
  const world = {
    ball: { pos: { x: 0, y: 0, z: ARENA.depth / 2 }, vel: { x: 0, y: 0, z: 0 } },
    player: makePaddle(0),
    ai: makePaddle(ARENA.depth),
    aiTimer: 0,
    aiTarget: { x: 0, y: 0 },
    score: { player: 0, ai: 0 },
    difficulty,
    preset: AI_PRESETS[difficulty] ?? AI_PRESETS.normal,
    rally: 0,
    frozen: true, // the countdown holds the ball still
  };
  serve(world, Math.random() < 0.5);
  return world;
}

/**
 * Put the ball back at the centre, heading toward one end.
 *
 * Serves are deliberately shallow — most of the speed goes into z. A serve that
 * launched at a wild angle would be unreadable, and the very first thing a
 * player has to learn in this game is how to read depth. Don't fight them while
 * they're learning it.
 */
export function serve(world, towardPlayer) {
  const spread = 0.25;
  const vx = (Math.random() * 2 - 1) * BALL.startSpeed * spread;
  const vy = (Math.random() * 2 - 1) * BALL.startSpeed * spread * 0.6;
  const vz = BALL.startSpeed * (towardPlayer ? -1 : 1);
  world.ball.pos = { x: 0, y: 0, z: ARENA.depth / 2 };
  world.ball.vel = { x: vx, y: vy, z: vz };
  world.rally = 0;
}

function movePaddle(paddle, dt, speed, intent) {
  if (!intent) return;

  if (intent.targetX !== undefined && intent.targetX !== null) {
    // Absolute pointing: the paddle chases where you're pointing, but it can't
    // teleport — it still moves at a finite speed, so aim still costs time and
    // a wild swing across the arena is still a commitment.
    const maxStep = speed * dt;
    paddle.x += clamp(intent.targetX - paddle.x, -maxStep, maxStep);
    paddle.y += clamp(intent.targetY - paddle.y, -maxStep, maxStep);
  } else {
    paddle.x += (intent.x ?? 0) * speed * dt;
    paddle.y += (intent.y ?? 0) * speed * dt;
  }

  paddle.x = clamp(paddle.x, -halfW + paddle.w / 2, halfW - paddle.w / 2);
  paddle.y = clamp(paddle.y, -halfH + paddle.h / 2, halfH - paddle.h / 2);
}

/**
 * Advance the world by exactly dt seconds. Returns what happened.
 */
export function stepWorld(world, dt, intent) {
  const events = [];
  movePaddle(world.player, dt, PADDLE.speed, intent);
  stepAi(world, dt);
  if (world.frozen) return events;

  const ball = world.ball;
  let remaining = dt;

  // The step may be consumed in pieces: travel until something is struck,
  // resolve that, then continue with whatever time is left. Without this, a
  // ball that hits two surfaces within one step would only ever register the
  // first, and the second would be silently skipped.
  let guard = 0;
  while (remaining > 0 && guard++ < 8) {
    const dx = ball.vel.x * remaining;
    const dy = ball.vel.y * remaining;
    const dz = ball.vel.z * remaining;

    const hit = nearestPaddleHit(world, dx, dy, dz);
    if (!hit) {
      ball.pos.x += dx;
      ball.pos.y += dy;
      ball.pos.z += dz;
      break;
    }

    ball.pos.x += dx * hit.t;
    ball.pos.y += dy * hit.t;
    ball.pos.z += dz * hit.t;
    bounceOffPaddle(world, hit.paddle);
    events.push('paddle');
    remaining *= 1 - hit.t;
  }

  // Walls. Reflect, then nudge the ball back onto the surface rather than
  // leaving it embedded — an embedded ball would re-trigger the bounce next
  // step and buzz against the wall forever.
  if (ball.pos.x < -halfW + BALL.radius) {
    ball.pos.x = -halfW + BALL.radius;
    ball.vel.x = Math.abs(ball.vel.x);
    events.push('wall');
  } else if (ball.pos.x > halfW - BALL.radius) {
    ball.pos.x = halfW - BALL.radius;
    ball.vel.x = -Math.abs(ball.vel.x);
    events.push('wall');
  }

  if (ball.pos.y < -halfH + BALL.radius) {
    ball.pos.y = -halfH + BALL.radius;
    ball.vel.y = Math.abs(ball.vel.y);
    events.push('wall');
  } else if (ball.pos.y > halfH - BALL.radius) {
    ball.pos.y = halfH - BALL.radius;
    ball.vel.y = -Math.abs(ball.vel.y);
    events.push('wall');
  }

  // The back walls — the only way to score.
  if (ball.pos.z < 0) {
    world.score.ai += 1;
    events.push('scoreAi');
    serve(world, false);
  } else if (ball.pos.z > ARENA.depth) {
    world.score.player += 1;
    events.push('scorePlayer');
    serve(world, true);
  }

  return events;
}

function nearestPaddleHit(world, dx, dy, dz) {
  let best = null;
  for (const paddle of [world.player, world.ai]) {
    const box = paddleBox3(paddle, BALL.radius);
    const hit = sweptAABB3(world.ball.pos.x, world.ball.pos.y, world.ball.pos.z, dx, dy, dz, box);
    // Only a hit on the FACE counts. Clipping the thin edge of a paddle
    // shouldn't be a return — it would send the ball somewhere absurd and feel
    // like the game cheating.
    if (hit && hit.nz !== 0 && (!best || hit.t < best.t)) best = { ...hit, paddle };
  }
  return best;
}

/**
 * The rule that makes this Pong rather than air hockey.
 *
 * Where you strike the ball on the paddle face steers where it goes. In the 2D
 * game that was one offset steering one angle. Here it's a 2D offset steering
 * two angles at once — so the paddle is a surface you aim WITH, not merely a
 * wall you block with.
 *
 * Set BALL.maxBounceAngle to 0 and this all collapses into a flat rebound. Play
 * one round like that and you'll feel the entire game die. That single constant
 * is Pong, in three dimensions exactly as much as in two.
 */
function bounceOffPaddle(world, paddle) {
  const ball = world.ball;
  const offsetX = clamp((ball.pos.x - paddle.x) / (paddle.w / 2), -1, 1);
  const offsetY = clamp((ball.pos.y - paddle.y) / (paddle.h / 2), -1, 1);

  const angleX = offsetX * BALL.maxBounceAngle;
  const angleY = offsetY * BALL.maxBounceAngle;

  const speed = Math.min(length(ball.vel) * BALL.speedUp, BALL.maxSpeed);
  const towardFar = paddle === world.player;

  const direction = normalize({
    x: Math.sin(angleX),
    y: Math.sin(angleY),
    z: (towardFar ? 1 : -1) * Math.cos(Math.max(Math.abs(angleX), Math.abs(angleY))),
  });

  ball.vel = scale(direction, speed);

  // Push the ball clear of the face so it can't immediately re-collide with the
  // paddle it just left.
  ball.pos.z = paddle.z + (towardFar ? 1 : -1) * (paddle.thickness / 2 + BALL.radius + 1);
  world.rally += 1;
}

/**
 * The opponent.
 *
 * It sees the future through exactly the same predictArrival the on-screen
 * reticle uses, so it can never be secretly better informed than the display
 * suggests. What makes it beatable is that it only LOOKS every `reaction`
 * seconds, and then aims at a point up to `error` units off target.
 *
 * Remove both and it becomes literally unbeatable — which is not a game, it's a
 * screensaver.
 */
function stepAi(world, dt) {
  const preset = world.preset;

  world.aiTimer -= dt;
  if (world.aiTimer <= 0) {
    world.aiTimer = preset.reaction;
    const arrival = predictArrival(world.ball, ARENA.depth, ARENA);
    world.aiTarget = arrival
      ? {
          x: arrival.x + (Math.random() * 2 - 1) * preset.error,
          y: arrival.y + (Math.random() * 2 - 1) * preset.error,
        }
      : { x: 0, y: 0 }; // ball is heading away — drift back to centre
  }

  const maxStep = preset.speed * dt;
  world.ai.x += clamp(world.aiTarget.x - world.ai.x, -maxStep, maxStep);
  world.ai.y += clamp(world.aiTarget.y - world.ai.y, -maxStep, maxStep);
  world.ai.x = clamp(world.ai.x, -halfW + world.ai.w / 2, halfW - world.ai.w / 2);
  world.ai.y = clamp(world.ai.y, -halfH + world.ai.h / 2, halfH - world.ai.h / 2);
}

export function hasWinner(world) {
  return world.score.player >= RULES.winScore || world.score.ai >= RULES.winScore;
}
