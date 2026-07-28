/**
 * depthcues.js — the module that makes the game FAIR.
 *
 * In the 2D game, juice.js was deletable: remove it and the game still played
 * correctly, it just felt dead. This file is NOT like that, and confusing the
 * two would be the single biggest mistake you could make reading this project.
 *
 * Delete this file and the game becomes genuinely unfair. A ball flying
 * straight at you down the z axis is just a dot slowly getting bigger, and
 * humans are bad at judging that — it's a well-known limit of human vision, not
 * a skill you can practise your way out of. Everything here exists to answer
 * the one question the raw picture cannot: HOW FAR AWAY IS IT?
 *
 * Four cues, in descending order of how much they actually help:
 *
 *   1. The shadow. Strongest by a wide margin. Its position tells you the
 *      ball's x and z; its size tells you the ball's height.
 *   2. The drop-line joining ball to shadow, removing height ambiguity.
 *   3. The floor grid. Perspective squeezes the lines together with distance,
 *      so they work as a ruler rather than as decoration.
 *   4. The arrival reticle — where the ball will reach your plane.
 *
 * The reticle is the delicate one, and the most easily got wrong. Too strong
 * and the game plays itself; too weak and it's guesswork. So: it appears only
 * while the ball is coming toward you, it fades in over the last stretch of the
 * approach, and it re-predicts live as the ball bounces. You still have to read
 * the ball — the reticle only confirms your read at the end. On Hard it is
 * switched off entirely.
 */

import { ARENA, BALL, CUES, COLORS } from './config.js';
import { predictArrival } from './physics3.js';

const halfW = ARENA.width / 2;
const floorY = -ARENA.height / 2;

/**
 * Lines across the floor at regular intervals in z.
 *
 * They're evenly spaced in the WORLD, which means perspective bunches them up
 * as they recede. That bunching is the whole point: it turns the floor into an
 * absolute ruler, so "the shadow is between the third and fourth line" is a
 * real measurement rather than a vague impression.
 */
function floorGrid(ctx, camera) {
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= CUES.gridLines; i++) {
    const z = (ARENA.depth / CUES.gridLines) * i;
    const a = camera.project({ x: -halfW, y: floorY, z });
    const b = camera.project({ x: halfW, y: floorY, z });
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }
}

function shadow(ctx, camera, world) {
  const ball = world.ball;
  const p = camera.project({ x: ball.pos.x, y: floorY, z: ball.pos.z });
  if (!p) return;

  // Height above the floor, 0..1. A ball resting on the floor casts a tight,
  // bright, definite mark; a ball near the ceiling casts a big faint one. That
  // contrast is doing real work — it's how you read height at a glance, the
  // same way you do in life.
  const height = (ball.pos.y - floorY) / ARENA.height;
  const radius = BALL.radius * p.scale * (1 + height * 1.6);

  // Floor at 1.0 down to ceiling at 0.35: always visible, never so strong at
  // altitude that it competes with the ball itself for your attention.
  ctx.globalAlpha = CUES.shadowAlpha * (1 - height * 0.65);
  ctx.fillStyle = COLORS.shadow;
  ctx.beginPath();
  // Squashed vertically, because we're looking at the floor at a shallow angle.
  ctx.ellipse(p.sx, p.sy, radius, radius * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function dropLine(ctx, camera, world) {
  const ball = world.ball;
  const top = camera.project(ball.pos);
  const bottom = camera.project({ x: ball.pos.x, y: floorY, z: ball.pos.z });
  if (!top || !bottom) return;

  ctx.globalAlpha = CUES.dropLineAlpha;
  ctx.strokeStyle = COLORS.ball;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(top.sx, top.sy);
  ctx.lineTo(bottom.sx, bottom.sy);
  ctx.stroke();
  ctx.setLineDash([]); // dashes are sticky on a 2D context — always reset them
  ctx.globalAlpha = 1;
}

function reticle(ctx, camera, world) {
  const strength = world.preset.reticle;
  if (strength <= 0) return; // Hard: no training wheels
  if (world.ball.vel.z >= 0) return; // only while it's actually coming at you

  const arrival = predictArrival(world.ball, 0, ARENA);
  if (!arrival) return;

  // How far through the approach are we? 1 = just left the far end, 0 = here.
  const progress = world.ball.pos.z / ARENA.depth;
  if (progress > CUES.reticleFadeFrom) return; // too early — read it yourself

  const fade = 1 - progress / CUES.reticleFadeFrom;
  const p = camera.project({ x: arrival.x, y: arrival.y, z: 0 });
  if (!p) return;

  // A thin ring, not a filled bullseye: enough to locate, not enough that you
  // stare at it instead of the ball.
  ctx.globalAlpha = fade * strength;
  ctx.strokeStyle = COLORS.reticle;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, CUES.reticleRadius * p.scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawCues(ctx, camera, world) {
  floorGrid(ctx, camera);
  shadow(ctx, camera, world);
  dropLine(ctx, camera, world);
  reticle(ctx, camera, world);
}
