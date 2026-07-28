/**
 * vec3.js — the smallest set of 3D vector helpers this game actually needs.
 *
 * Deliberately not a "vector library". Seven functions, no classes, no
 * operator-overloading cleverness, no in-place mutation variants. Every one
 * returns a fresh object, so you can never accidentally alias the ball's
 * velocity and change it from three places at once.
 *
 * When a later feature needs an eighth function, add it then. Not before.
 */

export function v3(x, y, z) {
  return { x, y, z };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function length(a) {
  return Math.hypot(a.x, a.y, a.z);
}

/**
 * A unit vector pointing the same way.
 *
 * The zero-length guard matters more than it looks. A stationary ball is a
 * perfectly ordinary state — it's frozen during every countdown — and dividing
 * by zero would fill it with NaN. NaN then spreads silently through every
 * number it touches for the rest of the game, and the symptom (a ball that has
 * vanished) shows up nowhere near the cause. Refuse to create one.
 */
export function normalize(a) {
  const len = length(a);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
