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
 */

import { VIRTUAL_WIDTH, VIRTUAL_HEIGHT } from './config.js';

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
  let pointerPos = null; // {x, y} in virtual screen space, or null
  let pointerDown = false;
  let interacted = false;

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
  function toVirtual(e) {
    // The canvas element's size on screen changes with the window; the virtual
    // coordinate space never does. This converts one to the other.
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIRTUAL_WIDTH,
      y: ((e.clientY - r.top) / r.height) * VIRTUAL_HEIGHT,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    noteInteraction();
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    pointerDown = true;
    pointerPos = toVirtual(e);
    if (taps.length < 8) taps.push(pointerPos); // also counts as a tap, for buttons
  });

  // Note this fires whether or not a button is held. On a mouse the paddle
  // should follow the cursor without asking you to hold anything down —
  // absolute pointing, exactly the argument the 2D game made for touch. On a
  // touchscreen there are no move events without contact anyway, so one code
  // path serves both devices.
  canvas.addEventListener('pointermove', (e) => {
    pointerPos = toVirtual(e);
  });

  const release = (e) => {
    pointerDown = false;
    // A lifted finger should stop steering. A mouse that stopped being clicked
    // is still sitting there pointing at something, so it shouldn't.
    if (e.pointerType === 'touch') pointerPos = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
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
     * Where the pointer is, in virtual screen space, or null.
     *
     * ABSOLUTE, not a direction: the paddle chases where you're pointing.
     * Direction-based pointer controls feel awful — you'd be pressing a virtual
     * button instead of just... pointing at where you want the paddle to be.
     */
    pointer() {
      return pointerPos;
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
