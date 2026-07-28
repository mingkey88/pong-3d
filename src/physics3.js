/**
 * physics3.js — collision maths in three dimensions.
 *
 * Every function here is PURE: numbers in, numbers out. No canvas, no DOM, no
 * game state, no side effects. Call any of them a thousand times and nothing in
 * the world changes. That property is what makes this file trustworthy — when
 * the ball behaves strangely you can reason about these functions in isolation,
 * or test them in plain Node with no browser at all, because their answer
 * depends only on their arguments.
 *
 * If you've read the 2D game's physics.js, you already know most of this file.
 * The swept collision test is the SAME ALGORITHM with one more axis bolted on.
 * That's worth noticing: going from 2D to 3D did not require a cleverer idea,
 * just one more slab.
 */

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/**
 * Grow a paddle box outward by the ball's radius, on all three axes.
 *
 * Same Minkowski trick as the 2D game: instead of asking "does this SPHERE
 * overlap this box?" (fiddly), grow the box by the radius and ask "does the
 * ball's CENTRE POINT enter this bigger box?" (easy). A hard problem becomes
 * one you can do on paper.
 *
 * The paddle is centred on x and y, and centred on z through its thickness.
 */
export function paddleBox3(p, radius) {
  const halfW = p.w / 2;
  const halfH = p.h / 2;
  const halfT = p.thickness / 2;
  return {
    minX: p.x - halfW - radius,
    maxX: p.x + halfW + radius,
    minY: p.y - halfH - radius,
    maxY: p.y + halfH + radius,
    minZ: p.z - halfT - radius,
    maxZ: p.z + halfT + radius,
  };
}

/**
 * Swept collision: does a point travelling from (x0,y0,z0) along (dx,dy,dz)
 * pass through this box at any moment during the trip?
 *
 * WHY NOT JUST CHECK WHERE THE BALL ENDED UP?
 *
 * Tunnelling. A fast ball can be in front of the paddle at the start of a step
 * and behind it at the end, never once overlapping at a moment we happened to
 * sample. It sails straight through solid matter. This is the single most
 * common bug in beginner game physics — and in 3D it bites HARDER than in 2D,
 * because the ball's z velocity is the biggest number in the game. A serve
 * covers a meaningful chunk of the arena every single step.
 *
 * We test the whole PATH, not the destination.
 *
 * HOW IT WORKS (the "slab method"):
 *
 * A box is the overlap of three slabs — one between minX/maxX, one between
 * minY/maxY, one between minZ/maxZ. For each slab, work out the window of time
 * during which the moving point is inside it. If all three windows overlap,
 * then at some instant the point was inside all three slabs at once, which is
 * exactly what being inside the box means.
 *
 * `tEnter` tracks the LATEST time we entered any slab; `tExit` the EARLIEST
 * time we left one. If tEnter ever passes tExit, the windows don't overlap and
 * we missed.
 *
 * Times are fractions of this step: 0 = start, 1 = end.
 *
 * Returns { t, nx, ny, nz } or null. The normal says which face was struck:
 *   (-1,0,0) left   (1,0,0) right
 *   (0,-1,0) bottom (0,1,0) top
 *   (0,0,-1) near   (0,0,1) far
 */
export function sweptAABB3(x0, y0, z0, dx, dy, dz, box) {
  let tEnter = 0;
  let tExit = 1;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // One slab per axis. The loop body is the 2D version's logic verbatim; the
  // only change from two dimensions to three is that this list got longer.
  const axes = [
    [x0, dx, box.minX, box.maxX, 0],
    [y0, dy, box.minY, box.maxY, 1],
    [z0, dz, box.minZ, box.maxZ, 2],
  ];

  for (const [start, delta, lo, hi, axis] of axes) {
    if (delta === 0) {
      // Not moving on this axis: we're either permanently inside this slab or
      // permanently outside it. Outside means we can never be in the box.
      if (start < lo || start > hi) return null;
      continue;
    }

    let t1 = (lo - start) / delta;
    let t2 = (hi - start) / delta;
    let normal = -1; // moving positively ⇒ we enter through the LOW face
    if (t1 > t2) {
      [t1, t2] = [t2, t1]; // moving negatively ⇒ swap, enter through the HIGH face
      normal = 1;
    }

    if (t1 > tEnter) {
      tEnter = t1;
      // The last axis to be entered is the face we actually struck. Recording
      // it here means we overwrite any earlier guess, which is correct — an
      // earlier slab entry isn't the collision, it's just being alongside.
      nx = axis === 0 ? normal : 0;
      ny = axis === 1 ? normal : 0;
      nz = axis === 2 ? normal : 0;
    }
    if (t2 < tExit) tExit = t2;
  }

  if (tEnter > tExit) return null; // passed by, not through
  if (tEnter > 1 || tExit < 0) return null; // the hit is outside this step

  return { t: tEnter, nx, ny, nz };
}

/**
 * Reflect an unbounded coordinate back into [-half, +half].
 *
 * Imagine unrolling the ball's path into a straight line, ignoring the walls
 * entirely. The real position is that line folded back and forth like a
 * concertina. This turns "simulate every bounce one at a time" into a single
 * formula — which is how predictArrival below can see the whole future without
 * stepping through it.
 *
 * The path is a triangle wave: 2*half of travel to cross the arena, another
 * 2*half to come back, so the pattern repeats every 4*half.
 */
export function fold(u, half) {
  const span = 2 * half;
  let t = (((u + half) % (2 * span)) + 2 * span) % (2 * span); // 0..2span
  if (t > span) t = 2 * span - t; // the return leg of the triangle
  return t - half;
}

/**
 * Where will the ball be when it reaches the plane at targetZ?
 *
 * Used for TWO things, which is exactly why it lives here in the pure layer
 * rather than inside game.js: the AI uses it to decide where to move, and the
 * on-screen reticle uses it to show the player the same answer. Both consumers
 * get identical predictions, so the AI can never be secretly better informed
 * than the display claims it is.
 *
 * No stepping and no loop over bounces: work out the flight time, project the
 * unbounded travel, then fold it back inside the walls.
 *
 * Returns null when the ball will never get there (moving away, or stationary).
 */
export function predictArrival(ball, targetZ, arena) {
  if (ball.vel.z === 0) return null;
  const time = (targetZ - ball.pos.z) / ball.vel.z;
  if (time < 0) return null; // moving away from that plane

  return {
    x: fold(ball.pos.x + ball.vel.x * time, arena.width / 2),
    y: fold(ball.pos.y + ball.vel.y * time, arena.height / 2),
  };
}
