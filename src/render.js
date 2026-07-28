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

import { ARENA, BALL, COLORS, RULES, UI } from './config.js';
import { STATE } from './state.js';
import { drawCues } from './depthcues.js';

const halfW = ARENA.width / 2;
const halfH = ARENA.height / 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // Both handed in by main.js on every resize: `view` is where the arena sits,
  // `ui` is where the controls sit. Sensible identity defaults so a draw before
  // the first resize renders something rather than throwing.
  let view = { scale: 1, originX: 0, originY: 0, width: 1, height: 1 };
  let ui = null;

  /**
   * TWO TRANSFORMS, NOT ONE
   *
   * The old renderer had a single transform: scale the whole 1600x900 picture,
   * UI and all, to fit the window. That is exactly what made the HUD buttons
   * 15 pixels wide on a phone — the controls were being treated as part of the
   * scenery.
   *
   * So the scenery and the controls now get their own spaces. World space is
   * scaled and centred on the camera's optical centre; UI space is plain CSS
   * pixels with the origin at the top-left, which is the space layout.js works
   * in and the space a tap arrives in. No conversion, so nothing to get wrong.
   *
   * devicePixelRatio is applied to both and nowhere else — one multiplication
   * at the very edge is what keeps lines crisp on a retina display instead of
   * softly doubled.
   */
  function resize(nextView, nextUi) {
    view = nextView;
    ui = nextUi;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(view.width * dpr);
    canvas.height = Math.round(view.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function beginWorld(shakeX, shakeY) {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(view.originX + shakeX, view.originY + shakeY);
    ctx.scale(view.scale, view.scale);
  }

  function beginUI(shakeX, shakeY) {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(shakeX, shakeY);
  }

  function background() {
    const g = ctx.createLinearGradient(0, 0, 0, view.height);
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
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, UI.radius);
    ctx.fill();
    ctx.stroke();
    // Shrink the label if the button had to shrink to fit a narrow screen —
    // otherwise "REMATCH" runs out over both edges on a phone.
    const size = Math.min(ui.font(34), (rect.w * 0.8) / (label.length * 0.6));
    text(label, rect.x + rect.w / 2, rect.y + rect.h / 2, size);
  }

  function hud(world) {
    const { scoreY, playerX, aiX, titleX } = ui.hud;
    text(`${world.score.player}`, playerX, scoreY, ui.font(54), COLORS.player, 'left');
    text(`${world.score.ai}`, aiX, scoreY, ui.font(54), COLORS.ai, 'right');
    // On a phone the score and the two buttons already fill the top row, so the
    // "first to 7" caption drops below them rather than colliding with them.
    const captionY = ui.stacked ? scoreY + ui.font(34) : scoreY - ui.font(8);
    text(`first to ${RULES.winScore}`, titleX, captionY, ui.font(24), COLORS.textDim);
    if (world.rally > 2) {
      text(`rally ${world.rally}`, titleX, captionY + ui.font(30), ui.font(22), COLORS.textDim);
    }
    button(ui.hud.pause, '❚❚');
    button(ui.hud.mute, '♪');
  }

  function overlay() {
    ctx.fillStyle = COLORS.overlay;
    ctx.fillRect(-9999, -9999, 99999, 99999);
  }

  /**
   * Text that wraps to the available width.
   *
   * The menu's explanatory lines are the whole reason a first-time player knows
   * to watch the shadow instead of the ball, and the shadow is not optional —
   * see depthcues.js. On a phone those lines are two or three times the width
   * of the screen, so wrapping them is not typographic politeness, it's the
   * difference between the game teaching you how to play it and not.
   */
  function wrapped(str, x, y, size, colour, maxWidth, lineHeight) {
    ctx.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const words = str.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);

    // Grow upward and downward from the anchor so the block stays centred.
    const top = y - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((l, i) => text(l, x, top + i * lineHeight, size, colour));
    return lines.length;
  }

  function menu() {
    overlay();
    const cx = view.width / 2;
    const maxWidth = view.width - ui.pad * 2;
    text('3D PONG', cx, ui.menu.titleY, ui.font(110));
    wrapped(
      'the ball comes at you — watch its shadow to judge distance',
      cx,
      ui.menu.blurbY,
      ui.font(30),
      COLORS.textDim,
      maxWidth,
      ui.menu.blurbLine
    );
    text('choose a difficulty', cx, ui.menu.promptY, ui.font(26), COLORS.textDim);
    button(ui.menu.buttons.easy, 'EASY');
    button(ui.menu.buttons.normal, 'NORMAL');
    button(ui.menu.buttons.hard, 'HARD');
    wrapped(
      'harder opponents also dim the aiming reticle — HARD turns it off entirely',
      cx,
      ui.menu.footerY,
      ui.font(24),
      COLORS.textDim,
      maxWidth,
      ui.font(30)
    );
  }

  function countdown(machine) {
    const remaining = Math.max(0, RULES.countdown - machine.time);
    text(String(Math.ceil(remaining)), view.width / 2, view.height / 2, ui.font(160));
  }

  function paused() {
    overlay();
    text('PAUSED', view.width / 2, ui.paused.titleY, ui.font(90));
    button(ui.paused.buttons.resume, 'RESUME');
    button(ui.paused.buttons.restart, 'RESTART');
    button(ui.paused.buttons.menu, 'MENU');
  }

  function gameover(world) {
    overlay();
    const won = world.score.player > world.score.ai;
    const cx = view.width / 2;
    text(
      won ? 'YOU WIN' : 'YOU LOSE',
      cx,
      ui.gameover.titleY,
      ui.font(100),
      won ? COLORS.player : COLORS.ai
    );
    text(
      `${world.score.player} — ${world.score.ai}`,
      cx,
      ui.gameover.scoreY,
      ui.font(64),
      COLORS.textDim
    );
    button(ui.gameover.buttons.rematch, 'REMATCH');
    button(ui.gameover.buttons.menu, 'MENU');
  }

  return {
    resize,

    draw(world, machine, camera, juice) {
      if (!ui) return; // never drawn before the first resize, but be explicit

      beginUI(juice.shakeX, juice.shakeY);
      background();

      const inPlay = machine.is(STATE.COUNTDOWN, STATE.PLAYING, STATE.PAUSED, STATE.GAMEOVER);

      if (inPlay) {
        beginWorld(juice.shakeX, juice.shakeY);
        // Painter's algorithm: back to front. The far paddle goes down before
        // the cues and the ball, and your own paddle goes last because it is
        // nearest the camera.
        arena(camera);
        paddle(camera, world.ai, COLORS.ai);
        drawCues(ctx, camera, world);
        particles(camera, juice);
        ball(camera, world, juice);
        paddle(camera, world.player, COLORS.player);
      }

      // Everything from here is a control or a caption, so it goes back into
      // pixel space where a finger-sized thing stays finger-sized.
      beginUI(juice.shakeX, juice.shakeY);
      if (inPlay) hud(world);
      if (machine.is(STATE.MENU)) menu();
      if (machine.is(STATE.COUNTDOWN)) countdown(machine);
      if (machine.is(STATE.PAUSED)) paused();
      if (machine.is(STATE.GAMEOVER)) gameover(world);
    },
  };
}
