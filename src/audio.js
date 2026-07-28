/**
 * audio.js — sound with zero audio files.
 *
 * Every sound here is generated from scratch by the Web Audio API: an
 * oscillator making a raw waveform, and a gain node shaping its volume over
 * time. No .wav files, no loading, no network, nothing to go missing.
 *
 * WHAT AN ENVELOPE IS
 * A raw oscillator is a continuous, lifeless drone. What makes a sound feel like
 * a *hit* is its volume envelope — the shape of loud-to-quiet over time. Snap to
 * full volume in 8ms, decay away over 90ms, and your ear hears a percussive
 * blip. Same waveform, different envelope, completely different sound. Most of
 * "sound design" is this shape.
 *
 * THE AUTOPLAY RULE (this trips up everyone once)
 * Browsers refuse to let a page make noise until the user has interacted with
 * it — otherwise the web would be a wall of unsolicited audio. So we cannot
 * create the AudioContext at startup. We create it on the first keypress or
 * touch, which input.js reports to us via `unlock()`.
 */

let ctx = null;
let master = null;
let muted = false;

/** Called on the user's first interaction. Safe to call repeatedly. */
export function unlock() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return; // ancient browser — game still plays, just silent
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  // Contexts can also be created in a suspended state; nudge it awake.
  if (ctx.state === 'suspended') ctx.resume();
}

/**
 * One note.
 * @param freq     starting pitch in Hz
 * @param duration seconds
 * @param type     'square' | 'sine' | 'triangle' | 'sawtooth'
 * @param volume   0..1
 * @param glideTo  optional pitch to slide toward (that "pew" effect)
 */
function tone({ freq, duration, type = 'square', volume = 0.25, glideTo = null, delay = 0 }) {
  if (!ctx || muted) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo !== null) {
    // Exponential ramps can't touch zero, hence the max().
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), start + duration);
  }

  // The envelope: fast attack, exponential decay. Exponential because that's how
  // loudness actually works in your ear — a linear fade sounds like it stops
  // abruptly partway through.
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const sfx = {
  /** Paddle hit. Pitch climbs with the rally, so tension is audible. */
  paddle(rally = 0) {
    tone({ freq: 320 + Math.min(rally, 18) * 22, duration: 0.09, type: 'square', volume: 0.3 });
  },

  wall() {
    tone({ freq: 180, duration: 0.07, type: 'square', volume: 0.2 });
  },

  /** A falling tone — universally reads as "you lost something". */
  score() {
    tone({ freq: 420, glideTo: 130, duration: 0.42, type: 'sawtooth', volume: 0.22 });
  },

  /** A little major arpeggio. Rising pitches read as triumph. */
  win() {
    [523, 659, 784, 1047].forEach((f, i) => {
      tone({ freq: f, duration: 0.24, type: 'triangle', volume: 0.28, delay: i * 0.11 });
    });
  },

  ui() {
    tone({ freq: 660, duration: 0.06, type: 'triangle', volume: 0.18 });
  },

  countdown(final = false) {
    tone({ freq: final ? 880 : 520, duration: 0.12, type: 'triangle', volume: 0.22 });
  },
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}
