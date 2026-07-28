/**
 * render.js — draws the world. Never changes it.
 *
 * Every function here takes the world and produces pixels. None of them move a
 * ball, score a point, or decide anything at all. Delete this file and the
 * simulation runs perfectly — invisibly, but perfectly. That one-way arrow is
 * what lets you always answer "is the simulation wrong, or just the picture?"
 *
 * WHY THERE IS NO Z-BUFFER
 * Real 3D engines decide what's in front per-pixel, storing a depth for every
 * one. We have about a dozen things to draw, so we use the painter's algorithm
 * instead: draw far things first and let near things paint over them. It's the
 * oldest trick in 3D graphics, and for a scene this simple it is exactly right.
 * The draw order in draw() below IS the depth sort.
 */

import {
  ARENA,
  BALL,
  COLORS,
  VIRTUAL_WIDTH,
  VIRTUAL_HEIGHT,
  RULES,
  UI,
} from './config.js';
import { STATE } from './state.js';
import { drawCues } from './depthcues.js';

const halfW = ARENA.width / 2;
const halfH = ARENA.height / 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  /**
   * Fit the 1600x900 virtual picture into whatever the browser gave us,
   * letterboxing to preserve the aspect ratio.
   *
   * Same idea as the 2D game: the game thinks in virtual units and reality is
   * accommodated here, at the last possible moment. devicePixelRatio is what
   * keeps the lines crisp on a retina display instead of softly doubled.
   */
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(w / VIRTUAL_WIDTH, h / VIRTUAL_HEIGHT);
    offsetX = (w - VIRTUAL_WIDTH * scale) / 2;
    offsetY = (h - VIRTUAL_HEIGHT * scale) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function beginVirtual(shakeX, shakeY) {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(offsetX + shakeX, offsetY + shakeY);
    ctx.scale(scale, scale);
  }

  function background() {
    const g = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
    g.addColorStop(0, COLORS.bgTop);
    g.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(-9999, -9999, 99999, 99999);
  }

  /** A line between two world points, drawn only if both are in front. */
  function worldLine(camera, a, b, colour, width = 2) {
    const pa = camera.project(a);
    const pb = camera.project(b);
    if (!pa || !pb) return;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pa.sx, pa.sy);
    ctx.lineTo(pb.sx, pb.sy);
    ctx.stroke();
  }

  /**
   * The arena as a wireframe: a ring at each end plus the four long edges.
   *
   * The far ring is drawn brighter than the near one. That's not a style
   * choice — it's another depth cue. The eye reads the brighter, smaller
   * rectangle as "the end of the tunnel" immediately.
   */
  function arena(camera) {
    const corners = (z) => [
      { x: -halfW, y: -halfH, z },
      { x: halfW, y: -halfH, z },
      { x: halfW, y: halfH, z },
      { x: -halfW, y: halfH, z },
    ];

    const nearRing = corners(0);
    const farRing = corners(ARENA.depth);

    for (let i = 0; i < 4; i++) {
      worldLine(camera, farRing[i], farRing[(i + 1) % 4], COLORS.wallFar, 3);
      worldLine(camera, nearRing[i], nearRing[(i + 1) % 4], COLORS.wall, 2);
      worldLine(camera, nearRing[i], farRing[i], COLORS.wall, 2);
    }
  }

  /** A paddle: a translucent filled rectangle on its own plane. */
  function paddle(camera, p, colour) {
    const corners = [
      { x: p.x - p.w / 2, y: p.y - p.h / 2, z: p.z },
      { x: p.x + p.w / 2, y: p.y - p.h / 2, z: p.z },
      { x: p.x + p.w / 2, y: p.y + p.h / 2, z: p.z },
      { x: p.x - p.w / 2, y: p.y + p.h / 2, z: p.z },
    ].map((c) => camera.project(c));

    if (corners.some((c) => !c)) return;

    ctx.beginPath();
    ctx.moveTo(corners[0].sx, corners[0].sy);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].sx, corners[i].sy);
    ctx.closePath();

    // Translucent fill so your own paddle doesn't hide the ball behind it.
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function ball(camera, world, juice) {
    // The trail, oldest first, so newer segments paint over older ones.
    for (let i = 0; i < juice.trail.length; i++) {
      const p = camera.project(juice.trail[i]);
      if (!p) continue;
      const fade = (i + 1) / juice.trail.length;
      ctx.globalAlpha = fade * 0.35;
      ctx.fillStyle = COLORS.ballGlow;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, BALL.radius * p.scale * fade, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const p = camera.project(world.ball.pos);
    if (!p) return;
    const r = BALL.radius * p.scale;

    const glow = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, r * 3);
    glow.addColorStop(0, COLORS.ballGlow);
    glow.addColorStop(1, 'rgba(130,220,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COLORS.ball;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function particles(camera, juice) {
    for (const particle of juice.particles) {
      const p = camera.project(particle.pos);
      if (!p) continue;
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.colour;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 5 * p.scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function text(str, x, y, size, colour = COLORS.text, align = 'center') {
    ctx.fillStyle = colour;
    ctx.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function button(rect, label) {
    ctx.fillStyle = COLORS.button;
    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fill();
    ctx.stroke();
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2, 34);
  }

  function hud(world) {
    text(`${world.score.player}`, 80, 60, 54, COLORS.player, 'left');
    text(`${world.score.ai}`, VIRTUAL_WIDTH - 240, 60, 54, COLORS.ai, 'right');
    text(`first to ${RULES.winScore}`, VIRTUAL_WIDTH / 2, 46, 24, COLORS.textDim);
    if (world.rally > 2) {
      text(`rally ${world.rally}`, VIRTUAL_WIDTH / 2, 82, 22, COLORS.textDim);
    }
    button(UI.hud.pause, '❚❚');
    button(UI.hud.mute, '♪');
  }

  function overlay() {
    ctx.fillStyle = COLORS.overlay;
    ctx.fillRect(-9999, -9999, 99999, 99999);
  }

  function menu() {
    overlay();
    text('3D PONG', VIRTUAL_WIDTH / 2, 290, 110);
    text(
      'the ball comes at you — watch its shadow to judge distance',
      VIRTUAL_WIDTH / 2,
      395,
      30,
      COLORS.textDim
    );
    text('choose a difficulty', VIRTUAL_WIDTH / 2, 495, 26, COLORS.textDim);
    button(UI.menu.easy, 'EASY');
    button(UI.menu.normal, 'NORMAL');
    button(UI.menu.hard, 'HARD');
    text(
      'harder opponents also dim the aiming reticle — HARD turns it off entirely',
      VIRTUAL_WIDTH / 2,
      730,
      24,
      COLORS.textDim
    );
  }

  function countdown(machine) {
    const remaining = Math.max(0, RULES.countdown - machine.time);
    text(String(Math.ceil(remaining)), VIRTUAL_WIDTH / 2, VIRTUAL_HEIGHT / 2, 160);
  }

  function paused() {
    overlay();
    text('PAUSED', VIRTUAL_WIDTH / 2, 320, 90);
    button(UI.paused.resume, 'RESUME');
    button(UI.paused.restart, 'RESTART');
    button(UI.paused.menu, 'MENU');
  }

  function gameover(world) {
    overlay();
    const won = world.score.player > world.score.ai;
    text(
      won ? 'YOU WIN' : 'YOU LOSE',
      VIRTUAL_WIDTH / 2,
      330,
      100,
      won ? COLORS.player : COLORS.ai
    );
    text(`${world.score.player} — ${world.score.ai}`, VIRTUAL_WIDTH / 2, 450, 64, COLORS.textDim);
    button(UI.gameover.rematch, 'REMATCH');
    button(UI.gameover.menu, 'MENU');
  }

  return {
    resize,

    draw(world, machine, camera, juice) {
      beginVirtual(juice.shakeX, juice.shakeY);
      background();

      if (machine.is(STATE.COUNTDOWN, STATE.PLAYING, STATE.PAUSED, STATE.GAMEOVER)) {
        // Painter's algorithm: back to front. The far paddle goes down before
        // the cues and the ball, and your own paddle goes last because it is
        // nearest the camera.
        arena(camera);
        paddle(camera, world.ai, COLORS.ai);
        drawCues(ctx, camera, world);
        particles(camera, juice);
        ball(camera, world, juice);
        paddle(camera, world.player, COLORS.player);
        hud(world);
      }

      if (machine.is(STATE.MENU)) menu();
      if (machine.is(STATE.COUNTDOWN)) countdown(machine);
      if (machine.is(STATE.PAUSED)) paused();
      if (machine.is(STATE.GAMEOVER)) gameover(world);
    },
  };
}
