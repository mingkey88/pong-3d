/**
 * loop.js — the heartbeat.
 *
 * This is the most important file in the project, and it is 30 lines long.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE PROBLEM WITH THE OBVIOUS APPROACH
 *
 * Almost every tutorial starts like this:
 *
 *     function frame() {
 *       ball.x += ball.speed;     // move a bit
 *       draw();
 *       requestAnimationFrame(frame);
 *     }
 *
 * It works on your machine. Then someone opens it on a 144Hz gaming monitor and
 * the ball moves 2.4× faster, because "a bit" happens 144 times a second instead
 * of 60. The game is literally harder on better hardware. On a slow phone it
 * turns to slow motion.
 *
 * The fix people reach for next is multiplying by delta time (`ball.x += speed *
 * dt`). Better — speed is now consistent — but physics becomes non-deterministic:
 * one hitchy 200ms frame teleports the ball across the field, straight through a
 * paddle, and the same replay produces different results on different machines.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE FIX: FIXED TIMESTEP WITH AN ACCUMULATOR
 *
 * Separate the two rates completely:
 *
 *   • The SIMULATION advances in identical slices (here, 1/120th of a second).
 *     Always exactly that. Never more, never less.
 *   • RENDERING happens once per frame, as often as the display allows.
 *
 * Real time flows into an accumulator. Whenever it holds at least one whole
 * slice, we spend it on one update. Leftover time waits for next frame.
 *
 *   Slow 30Hz frame  → accumulator holds ~4 slices → run update() 4 times
 *   Fast 144Hz frame → accumulator often holds 0   → run update() 0 times
 *
 * Either way the ball has moved the same distance per real-world second, and
 * every physics step saw the same dt. Identical behaviour on every machine.
 *
 * This pattern is in essentially every commercial game engine. Learn it once and
 * you own it forever.
 */

import { FIXED_DT, MAX_FRAME_TIME } from './config.js';

export function startLoop({ update, render }) {
  let previous = performance.now() / 1000;
  let accumulator = 0;

  function frame(nowMs) {
    // Ask for the next frame first, so an exception in our code below doesn't
    // silently kill the loop forever.
    requestAnimationFrame(frame);

    const now = nowMs / 1000; // rAF gives milliseconds; seconds are easier to reason about
    let elapsed = now - previous;
    previous = now;

    // Guard against huge gaps (tab was hidden, laptop was asleep, breakpoint hit
    // in the debugger). Without this, returning to the tab after a minute would
    // try to simulate 7,200 steps in one frame and lock up the page.
    if (elapsed > MAX_FRAME_TIME) elapsed = MAX_FRAME_TIME;

    accumulator += elapsed;

    while (accumulator >= FIXED_DT) {
      update(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    // Render gets the real frame time, because visual effects (particles, screen
    // shake, trails) are decoration, not simulation — they don't need to be
    // deterministic, they just need to look smooth.
    render(elapsed);
  }

  requestAnimationFrame(frame);
}
