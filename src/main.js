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

import {
  ARENA,
  RULES,
  UI,
  VIRTUAL_WIDTH,
  VIRTUAL_HEIGHT,
} from './config.js';
import { startLoop } from './loop.js';
import { STATE, createStateMachine } from './state.js';
import { createInput } from './input.js';
import { createCamera } from './camera.js';
import { createWorld, stepWorld, hasWinner } from './game.js';
import { createRenderer } from './render.js';
import { createJuice } from './juice.js';
import { pointInRect } from './physics3.js';
import { unlock, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const camera = createCamera();
const machine = createStateMachine(STATE.MENU);
const juice = createJuice();
const input = createInput(canvas, unlock);

let world = createWorld('normal');
let lastCountdownSecond = -1;

renderer.resize();
window.addEventListener('resize', () => renderer.resize());

/**
 * Turn raw input into what the game asks for: "where does the player want the
 * paddle?" The game never learns whether that came from a key or a mouse.
 *
 * The pointer wins when it's present, because if you're using the mouse you're
 * using the mouse. The screen-to-world conversion is deliberately approximate —
 * mapping the cursor exactly onto the player's plane would need a full inverse
 * projection, and since the paddle chases at a finite speed anyway, nobody can
 * tell the difference. (Building that inverse is a good exercise; see README.)
 */
function readIntent() {
  const pointer = input.pointer();
  if (pointer) {
    return {
      targetX: ((pointer.x / VIRTUAL_WIDTH) * 2 - 1) * (ARENA.width / 2),
      targetY: -((pointer.y / VIRTUAL_HEIGHT) * 2 - 1) * (ARENA.height / 2),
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

function handleTaps() {
  for (const tap of input.drainTaps()) {
    if (machine.is(STATE.MENU)) {
      if (pointInRect(tap.x, tap.y, UI.menu.easy)) startGame('easy');
      else if (pointInRect(tap.x, tap.y, UI.menu.normal)) startGame('normal');
      else if (pointInRect(tap.x, tap.y, UI.menu.hard)) startGame('hard');
    } else if (machine.is(STATE.PAUSED)) {
      if (pointInRect(tap.x, tap.y, UI.paused.resume)) machine.set(STATE.PLAYING);
      else if (pointInRect(tap.x, tap.y, UI.paused.restart)) startGame(world.difficulty);
      else if (pointInRect(tap.x, tap.y, UI.paused.menu)) machine.set(STATE.MENU);
    } else if (machine.is(STATE.GAMEOVER)) {
      if (pointInRect(tap.x, tap.y, UI.gameover.rematch)) startGame(world.difficulty);
      else if (pointInRect(tap.x, tap.y, UI.gameover.menu)) machine.set(STATE.MENU);
    } else if (machine.is(STATE.PLAYING)) {
      if (pointInRect(tap.x, tap.y, UI.hud.pause)) machine.set(STATE.PAUSED);
      else if (pointInRect(tap.x, tap.y, UI.hud.mute)) toggleMute();
    }
  }
}

function update(dt) {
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
