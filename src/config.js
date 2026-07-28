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
// SCREEN space is CSS pixels, whatever the browser happened to give us.
//
// Between them sits exactly one conversion, owned by viewport.js: a scale and
// an origin, recomputed whenever the window changes. Neither space leaks into
// the simulation — physics still never learns what a screen is.
//
// This used to be a fixed 1600x900 "virtual" picture that the renderer
// letterboxed. Two numbers, hardcoded into four modules, which is why the game
// could not adapt to a phone: nothing owned the decision, so everyone assumed
// it. The 900 survives below as a reference height and nothing more.
export const VIEWPORT = {
  // Ceiling on the zoom. Also the anchor for UI type sizes, so a 16:9 window
  // renders exactly as it did before this file learned about phones.
  referenceHeight: 900,
  referenceWidth: 1600,

  // Fractions of the screen reserved above and below the arena, clamped into a
  // sane pixel range. The bottom band is the one that matters on a touchscreen:
  // it is where a thumb can rest without covering the ball's shadow.
  topBand: 0.1,
  bottomBand: 0.12,
  bandMin: 56,
  bandMax: 130,

  padFraction: 0.03,
  padMin: 16,
  padMax: 48,

  // Never zero. A zero-sized window is a real transient state during an
  // orientation change, and a scale of 0 turns every later division into
  // Infinity — which then sticks around after the window comes back.
  minScale: 0.01,
};

// UI sizing, in CSS pixels at a 1600x900 reference, scaled per screen by
// layout.js. Buttons are laid out in real pixels rather than in game units
// because a control has to be big enough for a finger regardless of how far
// away the arena happens to be drawn.
export const UI = {
  // Apple and Google both land near 44px as the smallest comfortable target.
  // Below this, a button is decoration.
  minTap: 44,
  buttonW: 400,
  buttonH: 110,
  hudButton: 60,
  gap: 24,
  radius: 14,
  // Type never shrinks past half the reference size — past that a phone shows
  // an arena it can render but a menu it cannot read.
  minTypeScale: 0.5,
  maxTypeScale: 1.25,
};

export const TOUCH = {
  // How far the paddle travels per pixel of thumb travel, relative to moving
  // 1:1 with the arena as drawn. Above 1 because the arena on a phone is only
  // a few hundred pixels wide and a thumb arcs rather than slides — 1:1 there
  // means reaching a corner is a whole-hand movement.
  gain: 1.6,
  // A press that moves less than this is someone aiming at a button, not
  // steering. Bigger than a mouse would need, because a finger always rolls a
  // little on the way up.
  tapSlop: 12,
};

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

// The UI hit-boxes that used to live here have moved to layout.js, and become a
// function of the screen instead of a table of constants.
//
// The comment they carried was right about the goal and wrong about how to
// reach it: sharing one table between the code that draws a button and the code
// that hit-tests it is necessary, but it does not help if the two disagree
// about what a coordinate means. They did. See viewport.js.
