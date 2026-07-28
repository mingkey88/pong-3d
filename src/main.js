/**
 * main.js — wires the modules together and owns the loop.
 *
 * Every other file does one job and knows nothing about the others. This is the
 * single place that knows they all exist, and its entire job is translation:
 *
 *   input  →  an intent the game understands
 *   game   →  events that become sound and screen shake
 *   world  →  pixels, via the renderer
 *
 * Keeping all the wiring here is precisely what lets the rest of them stay
 * ignorant of each other — which is what made three of them portable from the
 * 2D game without a single edit.
 */

import { ARENA, RULES, TOUCH } from './config.js';
import { startLoop } from './loop.js';
import { STATE, createStateMachine } from './state.js';
import { createInput } from './input.js';
import { createCamera } from './camera.js';
import { createWorld, stepWorld, hasWinner } from './game.js';
import { createRenderer } from './render.js';
import { createJuice } from './juice.js';
import { pointInRect } from './physics3.js';
import { clamp } from './vec3.js';
import { arenaBounds, planeBounds, fitViewport } from './viewport.js';
import { layout } from './layout.js';
import { unlock, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const camera = createCamera();
const machine = createStateMachine(STATE.MENU);
const juice = createJuice();
const input = createInput(canvas, unlock);

let world = createWorld('normal');
let lastCountdownSecond = -1;

// The arena's projected size never changes — the camera is fixed — so measure
// it once rather than on every resize.
const bounds = arenaBounds(camera, ARENA);
const playerPlane = planeBounds(camera, ARENA, 0);

let view = null;
let ui = null;

/**
 * Recompute where everything goes. Called on every event that can change the
 * size of the window, which on a phone is more of them than you'd expect.
 */
function relayout() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  view = fitViewport({ width, height, bounds });
  ui = layout(width, height);
  renderer.resize(view, ui);
}

relayout();

// Three listeners for one question, because mobile browsers disagree about
// which of them fires when the address bar slides away:
//
//   resize            — the reliable one on a desktop, unreliable on iOS
//   orientationchange — fires BEFORE the new size is readable, hence the rAF
//   visualViewport    — the only one that reports the address bar at all
//
// Recomputing twice is harmless; missing the change leaves the game drawn to a
// window that no longer exists.
const scheduleRelayout = () => requestAnimationFrame(relayout);
window.addEventListener('resize', scheduleRelayout);
window.addEventListener('orientationchange', scheduleRelayout);
window.visualViewport?.addEventListener('resize', scheduleRelayout);

// Switching apps, locking the phone or changing tabs shouldn't cost you a
// point. loop.js already refuses to simulate the whole missing gap, so the ball
// won't teleport — but it will still be mid-flight, unwatched, when you get
// back. Pause instead.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && machine.is(STATE.PLAYING)) machine.set(STATE.PAUSED);
});

const halfW = ARENA.width / 2;
const halfH = ARENA.height / 2;

// Where the drag began, in world units, and which gesture it belongs to.
let dragAnchor = null;
let dragGesture = -1;

/**
 * How many world units the paddle should move per CSS pixel of finger travel.
 *
 * The player's plane is drawn `playerPlane.width * view.scale` pixels across
 * and is `ARENA.width` units wide, so this is just those two divided — a gain
 * of 1 would mean the paddle tracks your thumb exactly as far as it appears to
 * move on screen.
 */
function worldPerPixel() {
  return (ARENA.width / playerPlane.width / view.scale) * TOUCH.gain;
}

/**
 * Turn raw input into what the game asks for: "where does the player want the
 * paddle?" The game never learns whether that came from a key, a mouse or a
 * thumb — which is exactly why adding the thumb changed nothing downstream.
 */
function readIntent() {
  const drag = input.drag();
  if (drag) {
    // A new contact re-anchors to wherever the paddle actually is, so lifting
    // and re-placing your thumb continues from here rather than snapping back
    // to where the previous drag started.
    if (drag.gesture !== dragGesture) {
      dragGesture = drag.gesture;
      dragAnchor = { x: world.player.x, y: world.player.y };
    }
    const perPixel = worldPerPixel();
    // Clamped here rather than left to game.js so that dragging past the wall
    // and back doesn't wind up an invisible surplus you then have to unwind.
    dragAnchor.x = clamp(dragAnchor.x, -halfW, halfW);
    dragAnchor.y = clamp(dragAnchor.y, -halfH, halfH);
    return {
      targetX: clamp(dragAnchor.x + drag.dx * perPixel, -halfW, halfW),
      targetY: clamp(dragAnchor.y - drag.dy * perPixel, -halfH, halfH),
    };
  }

  const pointer = input.pointer();
  if (pointer) {
    // Absolute pointing, mapped against the player's plane as actually drawn
    // rather than against the whole window. The old code mapped against the
    // window and called itself "deliberately approximate"; measuring the plane
    // costs one projection at startup and removes the approximation.
    const fx = (pointer.x - view.originX - playerPlane.minX * view.scale) / (playerPlane.width * view.scale);
    const fy = (pointer.y - view.originY - playerPlane.minY * view.scale) / (playerPlane.height * view.scale);
    return {
      targetX: clamp((fx * 2 - 1) * halfW, -halfW, halfW),
      targetY: clamp(-(fy * 2 - 1) * halfH, -halfH, halfH),
    };
  }

  return { x: input.axisX(), y: input.axisY() };
}

function startGame(difficulty) {
  world = createWorld(difficulty);
  world.frozen = true;
  juice.clear();
  lastCountdownSecond = -1;
  machine.set(STATE.COUNTDOWN);
  input.clearPending();
  sfx.ui();
}

function beginCountdown() {
  world.frozen = true;
  lastCountdownSecond = -1;
  machine.set(STATE.COUNTDOWN);
}

function handleEvents(events) {
  for (const event of events) {
    if (event === 'paddle') {
      // sfx.paddle takes the raw rally count and clamps it internally, so the
      // pitch climbs as the exchange goes on and tension becomes audible.
      sfx.paddle(world.rally);
      juice.shake(9);
      juice.burst(world.ball.pos);
    } else if (event === 'wall') {
      sfx.wall();
      juice.shake(3);
    } else if (event === 'scorePlayer' || event === 'scoreAi') {
      juice.shake(18);
      juice.clear();
      if (hasWinner(world)) {
        sfx.win();
        machine.set(STATE.GAMEOVER);
      } else {
        sfx.score();
        beginCountdown();
      }
    }
  }
}

/**
 * Taps arrive in CSS pixels and layout.js positions buttons in CSS pixels, so
 * they are compared directly. That equality is the whole fix for the tap bug —
 * there is no longer a conversion between the two that could disagree.
 */
function handleTaps() {
  for (const tap of input.drainTaps()) {
    const hit = (rect) => pointInRect(tap.x, tap.y, rect);

    if (machine.is(STATE.MENU)) {
      if (hit(ui.menu.buttons.easy)) startGame('easy');
      else if (hit(ui.menu.buttons.normal)) startGame('normal');
      else if (hit(ui.menu.buttons.hard)) startGame('hard');
    } else if (machine.is(STATE.PAUSED)) {
      if (hit(ui.paused.buttons.resume)) machine.set(STATE.PLAYING);
      else if (hit(ui.paused.buttons.restart)) startGame(world.difficulty);
      else if (hit(ui.paused.buttons.menu)) machine.set(STATE.MENU);
    } else if (machine.is(STATE.GAMEOVER)) {
      if (hit(ui.gameover.buttons.rematch)) startGame(world.difficulty);
      else if (hit(ui.gameover.buttons.menu)) machine.set(STATE.MENU);
    } else if (machine.is(STATE.PLAYING) || machine.is(STATE.COUNTDOWN)) {
      if (hit(ui.hud.pause)) machine.set(STATE.PAUSED);
      else if (hit(ui.hud.mute)) toggleMute();
    }
  }
}

function update(dt) {
  // A zero-sized window — real, and briefly, on the way through an orientation
  // change — leaves nothing sensible to lay out, so relayout() declines to
  // guess. Everything below reads that layout, so skip the frame rather than
  // dereference it. The loop keeps running and the next resize fills it in.
  if (!view || !ui) return;

  machine.tick(dt);
  handleTaps();

  if (input.consume('mute')) toggleMute();
  if (input.consume('restart') && !machine.is(STATE.MENU)) startGame(world.difficulty);

  if (machine.is(STATE.MENU)) {
    if (input.consume('easy')) startGame('easy');
    else if (input.consume('hard')) startGame('hard');
    else if (input.consume('normal') || input.consume('confirm')) startGame('normal');
    return;
  }

  if (input.consume('pause')) {
    machine.set(machine.is(STATE.PAUSED) ? STATE.PLAYING : STATE.PAUSED);
  }

  if (machine.is(STATE.PAUSED)) return;

  if (machine.is(STATE.GAMEOVER)) {
    if (input.consume('confirm')) startGame(world.difficulty);
    return;
  }

  if (machine.is(STATE.COUNTDOWN)) {
    // Paddles still move during the countdown, so you can get set before the
    // serve rather than being caught flat-footed by it.
    stepWorld(world, dt, readIntent());

    const secondsLeft = Math.ceil(Math.max(0, RULES.countdown - machine.time));
    if (secondsLeft !== lastCountdownSecond) {
      lastCountdownSecond = secondsLeft;
      if (secondsLeft > 0) sfx.countdown(secondsLeft === 1);
    }

    if (machine.time >= RULES.countdown) {
      world.frozen = false;
      machine.set(STATE.PLAYING);
    }
    return;
  }

  handleEvents(stepWorld(world, dt, readIntent()));
}

function render(frameTime) {
  juice.update(frameTime, world);
  renderer.draw(world, machine, camera, juice);
}

startLoop({ update, render });
