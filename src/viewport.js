/**
 * viewport.js — where the arena meets the screen.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY THIS FILE EXISTS
 *
 * It didn't, and that was a bug. The renderer letterboxed the picture into the
 * canvas using a scale and an offset. The input layer converted a touch back to
 * game coordinates by stretching the whole canvas across the picture, knowing
 * nothing about that letterbox. Two modules, two answers to the same question.
 *
 * On a 16:9 window the two answers happen to agree, so the game looked correct
 * for years. Everywhere else — every phone, every resized browser window —
 * every tap landed offset by the size of the letterbox bars. config.js promised
 * that sharing the button rectangles meant "a button can never be drawn
 * somewhere you can't actually tap". Sharing the rectangles was necessary and
 * not sufficient: the coordinate conversion has to agree too.
 *
 * So: one owner. Everyone else asks.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE OTHER JOB: DECIDING HOW BIG THE ARENA IS
 *
 * The old code fitted a fixed 1600x900 rectangle into the screen. That works
 * until the screen isn't 16:9. On a 390x844 phone it resolves to a scale of
 * 0.24 — the arena becomes a 390x219 band with 78% of the display left black.
 *
 * The fix is to stop fitting a rectangle and start fitting the *arena*. We
 * project its eight corners, take the bounding box, and scale that to the space
 * available. The box is measured rather than hardcoded, so it stays right if
 * anyone edits ARENA or CAMERA — which config.js openly invites you to do.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY THERE IS STILL A CEILING ON THE ZOOM
 *
 * Fitting alone would zoom the arena to fill a desktop monitor, which is a
 * change nobody asked for. `height / referenceHeight` caps it, and that cap
 * reproduces the old framing *exactly* on every 16:9-or-wider viewport. See
 * viewport.test.js, which pins that claim rather than trusting this comment.
 *
 * The cap is anchored to height alone, deliberately. Anchor it to width and
 * portrait breaks again immediately, because a tall phone cannot honour a
 * 1600-unit-wide reference no matter what else is true of it.
 *
 * Nothing here touches the browser: it takes numbers and returns numbers. That
 * is what lets the whole layout be tested at a dozen screen sizes in a Node
 * process with no display attached.
 */

import { VIEWPORT } from './config.js';

const clamp = (lo, value, hi) => Math.max(lo, Math.min(hi, value));

/**
 * The bounding box of a set of world points, once projected.
 *
 * Returned in CAMERA-RELATIVE units — that is, around the projection's optical
 * centre, not around any particular corner of any particular screen. Deciding
 * where that centre lands is this module's job, further down, and the camera is
 * deliberately not told the answer.
 */
function boundsOf(camera, points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let seen = 0;

  for (const point of points) {
    const p = camera.project(point);
    if (!p) continue; // culled by the near plane
    seen++;
    minX = Math.min(minX, p.sx);
    maxX = Math.max(maxX, p.sx);
    minY = Math.min(minY, p.sy);
    maxY = Math.max(maxY, p.sy);
  }

  // A camera configured so absurdly that the arena is entirely behind it. We
  // can't fit what we can't see, so hand back a unit box: the game will look
  // wrong, but it will run, and the wrongness will be visibly the camera's.
  if (seen < 2) return { minX: -1, maxX: 1, minY: -1, maxY: 1, width: 2, height: 2, centreX: 0, centreY: 0 };

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centreX: (minX + maxX) / 2,
    centreY: (minY + maxY) / 2,
  };
}

/** The eight corners of the arena box, projected and bounded. */
export function arenaBounds(camera, arena) {
  const points = [];
  for (const x of [-arena.width / 2, arena.width / 2]) {
    for (const y of [-arena.height / 2, arena.height / 2]) {
      for (const z of [0, arena.depth]) {
        points.push({ x, y, z });
      }
    }
  }
  return boundsOf(camera, points);
}

/**
 * The four corners of one z-plane, projected and bounded.
 *
 * Used for the player's own plane at z=0, which is what a mouse actually points
 * *at*. Mapping the cursor against this instead of against the whole window is
 * why absolute pointing now lands where you aimed rather than approximately
 * near it — see readIntent in main.js.
 */
export function planeBounds(camera, arena, z) {
  const points = [];
  for (const x of [-arena.width / 2, arena.width / 2]) {
    for (const y of [-arena.height / 2, arena.height / 2]) {
      points.push({ x, y, z });
    }
  }
  return boundsOf(camera, points);
}

/**
 * Decide the scale, and where the optical centre sits on screen.
 *
 * `width` and `height` are CSS pixels — the size the page thinks the drawing
 * surface is. Device pixel ratio is a separate concern handled once, at the
 * very edge, in render.js.
 */
export function fitViewport({ width, height, bounds }) {
  // Bands reserved at top and bottom: the score row, and — more importantly on
  // a phone — somewhere to rest a thumb that isn't on top of the arena. Clamped
  // rather than proportional so they don't eat a short landscape window alive.
  const uiTop = clamp(VIEWPORT.bandMin, height * VIEWPORT.topBand, VIEWPORT.bandMax);
  const uiBottom = clamp(VIEWPORT.bandMin, height * VIEWPORT.bottomBand, VIEWPORT.bandMax);
  const padX = clamp(VIEWPORT.padMin, width * VIEWPORT.padFraction, VIEWPORT.padMax);

  const usableW = Math.max(1, width - padX * 2);
  const usableH = Math.max(1, height - uiTop - uiBottom);

  // The floor matters more than it looks. A zero-height window — which happens
  // for real, between an orientation change and the browser reporting the new
  // size — otherwise yields a scale of exactly 0, and every subsequent
  // pixels-to-world division becomes an Infinity that propagates into the
  // paddle's position and stays there after the window comes back.
  const scale = Math.max(
    VIEWPORT.minScale,
    Math.min(
      usableW / bounds.width,
      usableH / bounds.height,
      height / VIEWPORT.referenceHeight // the ceiling — see the header
    )
  );

  // Centre the arena's bounding box inside the band between the two UI strips.
  //
  // Note this is NOT the same as putting the camera's aim point mid-screen,
  // which is what the old fixed frame did. The arena hangs below its own aim
  // point (you're looking slightly down into a box), so aim-centred left it
  // sitting low. Harmless on a desktop; on a phone it drops the near wall
  // straight into the thumb zone.
  return {
    scale,
    originX: width / 2 - bounds.centreX * scale,
    originY: uiTop + usableH / 2 - bounds.centreY * scale,
    uiTop,
    uiBottom,
    width,
    height,
  };
}
