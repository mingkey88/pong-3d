/**
 * config.js — every tunable number in the game, in one place.
 *
 * Same reasoning as the 2D game: "feel" is found by changing numbers and
 * replaying, not designed on paper. If the numbers are scattered across ten
 * files, tuning is archaeology. Here, tuning is editing one file and hitting
 * refresh.
 *
 * What's new in 3D is that some of these numbers are not cosmetic — they decide
 * whether the game is FAIR. See CUES.
 */

// ---------------------------------------------------------------------------
// Two coordinate spaces
// ---------------------------------------------------------------------------
// WORLD space is where the game lives: a box, measured in world units.
// VIRTUAL SCREEN space is the flat 1600x900 picture we project the box onto.
// The renderer then scales that picture to whatever canvas the browser gave us.
//
// Two conversions, stacked — and neither leaks into the simulation. Physics
// never learns what a screen is.
export const VIRTUAL_WIDTH = 1600;
export const VIRTUAL_HEIGHT = 900;

// The arena. x and y are CENTRED (0 is the middle), z runs away from you.
//   x: -500 .. +500      y: -300 (floor) .. +300 (ceiling)      z: 0 .. 2400
// You defend z=0. The AI defends z=2400.
//
// Why 2400 deep: the ball crosses it in ~2.4s at serve speed. The 2D game gave
// you ~2.2s to react while moving on ONE axis. Here you must judge depth AND
// move on two, so you need at least as long. Shorter would be twitchier — but
// twitchy plus hard-to-judge depth reads as unfair, not exciting.
export const ARENA = {
  width: 1000,
  height: 600,
  depth: 2400,
};

export const FIXED_DT = 1 / 120;
export const MAX_FRAME_TIME = 0.25;

export const PADDLE = {
  w: 260, // world units, spans x
  h: 180, // world units, spans y
  thickness: 24, // along z — thin, but not zero: it's a real box to the physics
  speed: 1400, // world units per second
  spin: 0.18, // how much a moving paddle drags the ball ("english")
};

export const BALL = {
  radius: 18,
  startSpeed: 1000,
  speedUp: 1.04, // per paddle hit
  maxSpeed: 2600,
  // The steepest possible return, per axis. This constant IS Pong: set it to 0
  // and the paddle becomes a flat wall that can only send the ball straight
  // back. Play one round like that and you'll feel the game die.
  maxBounceAngle: Math.PI / 4,
};

// The camera sits behind your paddle and slightly above centre, looking down +z.
//
// The elevation is NOT decoration. It's what keeps the floor visible, and the
// floor is where the depth cues live. A camera at exactly paddle height renders
// the floor edge-on, the shadow becomes useless, and the game turns into
// guesswork.
// There is deliberately no `pitch` here. The tilt is derived from `height` and
// `lookAtZ` so the camera always aims where you told it to — see camera.js.
export const CAMERA = {
  back: 1200, // distance behind the player plane (camera sits at z = -1200)
  height: 420, // above the arena's centre line — this is the "elevated" part
  lookAtZ: ARENA.depth / 2, // aim at the middle of the box
  focal: 1000, // larger = narrower field of view
  near: 60, // anything closer than this is clipped away
};

// Deliberately imperfect opponents. A perfect AI never loses, which is not a
// game, it's a screensaver.
//
// `reticle` is the interesting one: difficulty changes not just how good the
// opponent is, but how much the game TELLS YOU. Hard is the same arena with the
// training wheels removed.
export const AI_PRESETS = {
  easy: { speed: 1000, reaction: 0.26, error: 190, reticle: 1.0 },
  normal: { speed: 1260, reaction: 0.15, error: 105, reticle: 0.5 },
  hard: { speed: 1400, reaction: 0.08, error: 45, reticle: 0.0 },
};

export const RULES = {
  winScore: 7,
  countdown: 2.4,
};

// The depth cues. In the 2D game, juice.js was deletable. This is not — without
// these the ball is a dot that slowly grows, and humans judge that badly.
export const CUES = {
  gridLines: 12, // floor grid lines along z
  shadowAlpha: 0.8, // the strongest cue — do not tune this down casually
  dropLineAlpha: 0.34,
  // The reticle fades in across the final fraction of the approach, so the
  // early rally is read unaided and the reticle only confirms that read late.
  reticleFadeFrom: 0.4,
  reticleRadius: 46,
};

export const JUICE = {
  trailLength: 18,
  shakeMax: 22,
  shakeDecay: 2.4,
  particleCount: 18,
  particleSpeed: 520,
  particleLife: 0.5,
};

export const COLORS = {
  bgTop: '#0a0f1f',
  bgBottom: '#03050b',
  wall: 'rgba(120, 190, 255, 0.20)',
  wallFar: 'rgba(120, 190, 255, 0.40)',
  grid: 'rgba(120, 190, 255, 0.13)',
  ball: '#ffffff',
  ballGlow: 'rgba(130, 220, 255, 0.55)',
  // NOT black. A literal dark shadow on a near-black floor is invisible, which
  // silently removes the single most important depth cue in the game — you get
  // a "working" shadow that draws nothing. On a dark arena the ground marker
  // has to be LIGHTER than what it sits on.
  shadow: 'rgba(150, 215, 255, 0.85)',
  player: '#4dd8ff',
  ai: '#ff5fa2',
  reticle: 'rgba(77, 216, 255, 0.85)',
  text: '#e8eefc',
  textDim: 'rgba(232,238,252,0.5)',
  overlay: 'rgba(3,5,11,0.80)',
  button: 'rgba(255,255,255,0.05)',
  buttonHot: 'rgba(77,216,255,0.16)',
  border: 'rgba(255,255,255,0.16)',
};

// ---------------------------------------------------------------------------
// UI hit-boxes
// ---------------------------------------------------------------------------
// In VIRTUAL SCREEN space. Shared by render.js (which draws them) and main.js
// (which tests taps against them), so a button can never be drawn somewhere you
// can't actually tap — a classic and maddening bug.
const cx = VIRTUAL_WIDTH / 2;

export const UI = {
  menu: {
    easy: { x: cx - 660, y: 560, w: 400, h: 110 },
    normal: { x: cx - 200, y: 560, w: 400, h: 110 },
    hard: { x: cx + 260, y: 560, w: 400, h: 110 },
  },
  paused: {
    resume: { x: cx - 210, y: 430, w: 420, h: 100 },
    restart: { x: cx - 210, y: 550, w: 420, h: 100 },
    menu: { x: cx - 210, y: 670, w: 420, h: 100 },
  },
  gameover: {
    rematch: { x: cx - 440, y: 600, w: 420, h: 110 },
    menu: { x: cx + 20, y: 600, w: 420, h: 110 },
  },
  hud: {
    pause: { x: VIRTUAL_WIDTH - 88, y: 28, w: 60, h: 60 },
    mute: { x: VIRTUAL_WIDTH - 164, y: 28, w: 60, h: 60 },
  },
};
