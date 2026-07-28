/**
 * input.js — keyboards and fingers, turned into one shared vocabulary.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHAT CARRIED OVER: EVENTS ARE NOT STATE
 *
 * The architecture here is copied straight from the 2D game, because the idea
 * behind it was never about dimensions. The browser tells you the *instant* a
 * key goes down. The game needs to know whether it's held *right now*. So event
 * handlers RECORD into a little book, and the loop READS that book on its own
 * schedule. Nothing in this file ever moves a paddle.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHAT DIDN'T: THE VOCABULARY
 *
 * This is the one ported module that needed real work, and it's worth being
 * honest about why. The 2D game had two players who each moved on one axis, so
 * it offered `axis(player)` and split the screen down the middle for touch.
 * This game has one player who moves on two axes, so it offers `axisX()`,
 * `axisY()`, and a single unified `pointer()`. The screen-halving logic is gone
 * entirely.
 *
 * Clean boundaries made three of the eight modules port over for free. They did
 * not make this one free — they made it a CONTAINED change instead of a tangled
 * one. Nothing outside this file had to know. That's the honest version of the
 * lesson, and more useful than the tidy one.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * AND THEN A PHONE ARRIVED, AND THE UNIFICATION SPLIT AGAIN
 *
 * `pointer()` treated mouse and touch as the same thing, on the reasoning that
 * a Pointer Event is a Pointer Event. That reasoning is right about the plumbing
 * and wrong about the meaning. A mouse cursor is a thing you look at; a finger
 * is a thing that sits ON the screen and hides what's under it — and what's
 * under it here is the ball's shadow, which is the only reliable depth cue the
 * game has.
 *
 * So there are now two verbs. `pointer()` is absolute, for a mouse. `drag()` is
 * relative, for a finger. Same events, same handlers, different questions.
 */

import { TOUCH } from './config.js';

// Keys that fire a one-shot ACTION (menus, pause) rather than being held.
const ACTION_KEYS = {
  Space: 'confirm',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  Escape: 'pause',
  KeyP: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Digit1: 'easy',
  Numpad1: 'easy',
  Digit2: 'normal',
  Numpad2: 'normal',
  Digit3: 'hard',
  Numpad3: 'hard',
};

// Stop the page scrolling when someone plays with the arrow keys or space.
const SWALLOW = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createInput(canvas, onFirstInteraction) {
  const heldKeys = new Set(); // continuous: "is this key down right now?"
  const actions = new Set(); // one-shot: "was this pressed since we last looked?"
  const taps = []; // one-shot: where the screen was clicked or touched
  let pointerPos = null; // {x, y} in CSS pixels, or null — mouse-style pointing
  let pointerDown = false;
  let interacted = false;

  // A touch gesture in progress. `gesture` counts up on every new contact, so
  // the game can tell "still the same drag" from "a fresh one" and re-anchor.
  let dragStart = null;
  let dragNow = null;
  let gesture = 0;

  // Browsers refuse to play audio until the user has interacted with the page.
  // The first key or touch is our cue to wake the audio system up.
  function noteInteraction() {
    if (interacted) return;
    interacted = true;
    onFirstInteraction?.();
  }

  // --- keyboard -------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    if (SWALLOW.has(e.code)) e.preventDefault();
    noteInteraction();
    // `repeat` is the OS auto-repeating a held key. We already know it's held —
    // counting repeats would make menus scroll at the OS's key-repeat rate.
    if (e.repeat) return;
    heldKeys.add(e.code);
    const action = ACTION_KEYS[e.code];
    if (action) actions.add(action);
  });

  window.addEventListener('keyup', (e) => heldKeys.delete(e.code));

  // Losing focus mid-keypress means the keyup never arrives, and the paddle
  // would drift away on its own forever.
  window.addEventListener('blur', () => {
    heldKeys.clear();
    pointerDown = false;
  });

  // --- pointer (mouse, touch, stylus — one unified API) ---------------------

  /**
   * Where the event happened, in CSS pixels relative to the drawing surface.
   *
   * This used to stretch the surface across a fixed 1600x900 grid, which was
   * wrong on every screen that wasn't 16:9 — the renderer letterboxed the
   * picture and this conversion didn't know, so taps landed offset by the size
   * of the bars. There is no conversion left to get wrong: layout.js positions
   * buttons in these same CSS pixels, and they are compared directly.
   */
  function toScreen(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  const isTouch = (e) => e.pointerType === 'touch';

  canvas.addEventListener('pointerdown', (e) => {
    noteInteraction();
    e.preventDefault();

    // Capture keeps a drag alive when the finger slides off the edge of the
    // element. It is also specified to THROW if the pointer is already gone by
    // the time we ask — a real race on a fast tap — and it runs before the drag
    // state is recorded below. Unguarded, that throw doesn't just skip the
    // capture, it skips the steering: the finger moves and the paddle doesn't.
    try {
      canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Losing capture costs us a drag that runs off the edge. Losing the rest
      // of this handler costs us the drag entirely.
    }

    pointerDown = true;
    const at = toScreen(e);

    if (isTouch(e)) {
      // A finger steers by how far it has MOVED, not by where it is. Absolute
      // pointing would be the obvious port of the mouse behaviour, and it puts
      // your thumb directly on top of the ball's shadow — which depthcues.js
      // exists to argue is the only reason depth is judgeable at all. Occluding
      // it isn't a comfort problem, it's a fairness one.
      //
      // So the paddle does not jump to the finger, and the thumb can live down
      // in the bottom band where there is nothing worth looking at.
      dragStart = at;
      dragNow = at;
      gesture++;
    } else {
      pointerPos = at;
    }
  });

  // Note this fires whether or not a button is held. On a mouse the paddle
  // should follow the cursor without asking you to hold anything down —
  // absolute pointing, exactly the argument the 2D game made for touch. On a
  // touchscreen there are no move events without contact anyway, so the two
  // devices share the plumbing and differ only in what they mean.
  canvas.addEventListener('pointermove', (e) => {
    if (isTouch(e)) {
      if (dragStart) dragNow = toScreen(e);
    } else {
      pointerPos = toScreen(e);
    }
  });

  const release = (e) => {
    pointerDown = false;

    // A press that never really moved was someone aiming at a button, so it
    // becomes a tap. A press that travelled was steering, and must NOT also
    // register as a tap — otherwise every drag that happens to finish over the
    // pause button pauses the game.
    const at = toScreen(e);
    const from = isTouch(e) ? dragStart : pointerPos;
    if (from && Math.hypot(at.x - from.x, at.y - from.y) <= TOUCH.tapSlop) {
      if (taps.length < 8) taps.push(at);
    }

    if (isTouch(e)) {
      // A lifted finger stops steering. A mouse that stopped being clicked is
      // still sitting there pointing at something, so it doesn't.
      dragStart = null;
      dragNow = null;
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (e) => {
    pointerDown = false;
    if (isTouch(e)) {
      dragStart = null;
      dragNow = null;
    }
  });
  canvas.addEventListener('pointerleave', () => {
    pointerPos = null;
  });

  return {
    /** -1 = left, +1 = right, 0 = not pressing anything. */
    axisX() {
      const left = heldKeys.has('KeyA') || heldKeys.has('ArrowLeft');
      const right = heldKeys.has('KeyD') || heldKeys.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },

    /** +1 = up, -1 = down. Positive is UP, to match world Y. */
    axisY() {
      const up = heldKeys.has('KeyW') || heldKeys.has('ArrowUp');
      const down = heldKeys.has('KeyS') || heldKeys.has('ArrowDown');
      return (up ? 1 : 0) - (down ? 1 : 0);
    },

    /**
     * Where the mouse is, in CSS pixels, or null.
     *
     * ABSOLUTE, not a direction: the paddle chases where you're pointing.
     * Direction-based mouse controls feel awful — you'd be pressing a virtual
     * button instead of just... pointing at where you want the paddle to be.
     */
    pointer() {
      return pointerPos;
    },

    /**
     * How far the current touch has travelled since it landed, in CSS pixels,
     * or null if no finger is down.
     *
     * `gesture` changes when a new finger lands, which is the caller's cue to
     * re-anchor to wherever the paddle currently is. Without that, lifting and
     * re-placing your thumb would snap the paddle back to where the last
     * gesture started.
     */
    drag() {
      if (!dragStart || !dragNow) return null;
      return { dx: dragNow.x - dragStart.x, dy: dragNow.y - dragStart.y, gesture };
    },

    isPointerDown() {
      return pointerDown;
    },

    /**
     * Was this action pressed since we last asked? Asking CONSUMES it, so a
     * single press can only ever trigger one thing. This is what stops a tap on
     * "Rematch" from also being read as a tap on whatever appears underneath.
     */
    consume(action) {
      if (!actions.has(action)) return false;
      actions.delete(action);
      return true;
    },

    /** All taps since we last asked, then forget them. */
    drainTaps() {
      return taps.splice(0, taps.length);
    },

    /** Drop any pending one-shots — used when changing screens. */
    clearPending() {
      actions.clear();
      taps.length = 0;
    },
  };
}
