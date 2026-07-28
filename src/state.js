/**
 * state.js — a finite state machine.
 *
 * A game is never just "playing". At any moment it is showing a menu, or
 * counting down to a serve, or paused, or declaring a winner. Each of these
 * reads input differently and draws something different.
 *
 * The tempting alternative is a pile of booleans — `isPaused`, `inMenu`,
 * `gameOver` — and it collapses almost immediately, because booleans permit
 * nonsense: paused AND in a menu AND game over, all at once. Every combination
 * is a state you didn't design and won't test.
 *
 * A state machine makes that impossible by construction. There is exactly one
 * `current`, so the illegal combinations cannot be represented.
 *
 * The `time` field (seconds spent in the current state, reset on every change)
 * is what makes timed states like the countdown trivial, and it's also handy for
 * animating transitions — see the menu fade-in in render.js.
 */

export const STATE = {
  MENU: 'MENU',
  COUNTDOWN: 'COUNTDOWN', // 3… 2… 1… paddles move, ball is frozen at centre
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAMEOVER: 'GAMEOVER',
};

export function createStateMachine(initial) {
  return {
    current: initial,
    time: 0,

    set(next) {
      if (this.current === next) return;
      this.current = next;
      this.time = 0;
    },

    tick(dt) {
      this.time += dt;
    },

    is(...names) {
      return names.includes(this.current);
    },
  };
}
