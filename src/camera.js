/**
 * camera.js — turning a 3D point into a 2D one.
 *
 * This file is the entire 3D effect, and it is about forty lines. There is no
 * WebGL here, no matrix library, no shaders — just arithmetic you could do on
 * paper.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE ONE IDEA: DIVIDE BY DEPTH
 *
 *     sx = centreX + x * focal / z
 *     sy = centreY - y * focal / z
 *
 * That's it. That's perspective. Things far away are divided by a bigger
 * number, so they move less across the screen and appear smaller. Every 3D
 * engine ever written is an elaboration on this one division.
 *
 * The minus sign on sy is not a typo. In the world, Y points up. On a canvas, Y
 * grows downward. Somebody has to flip it, and doing it here — once, at the
 * boundary — means the entire rest of the game gets to think in ordinary
 * "up is up" terms.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY CULL THE NEAR PLANE
 *
 * As z approaches zero, focal/z approaches infinity. At exactly zero you divide
 * by zero; just behind it z goes NEGATIVE, which projects the point to a
 * mirrored position on the far side of the screen. That's the cause of the
 * classic "geometry smears across the whole display" glitch you've probably
 * seen in broken 3D. Refusing to project anything nearer than `near` costs one
 * comparison and removes the entire class of bug.
 */

import { CAMERA, VIRTUAL_WIDTH, VIRTUAL_HEIGHT } from './config.js';

export function createCamera(overrides = {}) {
  const settings = { ...CAMERA, ...overrides };
  const centreX = VIRTUAL_WIDTH / 2;
  const centreY = VIRTUAL_HEIGHT / 2;

  // Precomputed because project() runs for every vertex of every frame, and
  // Math.sin/Math.cos are not free.
  const cosPitch = Math.cos(settings.pitch);
  const sinPitch = Math.sin(settings.pitch);

  return {
    settings,

    /**
     * World point → screen point. Returns null if it's too close to draw.
     *
     * sx, sy   where to draw it, in virtual screen space
     * depth    how far away it is — used to sort far-to-near when drawing
     * scale    how much to shrink world-sized things at this depth
     */
    project(point) {
      // 1. Move into the camera's frame of reference.
      const x = point.x;
      const y = point.y - settings.height;
      const z = point.z + settings.back;

      // 2. Rotate by the camera's pitch, about the X axis. Tilting the camera
      //    DOWN by an angle is the same as rotating the world UP by it.
      const ry = y * cosPitch - z * sinPitch;
      const rz = y * sinPitch + z * cosPitch;

      // 3. Anything at or inside the near plane cannot be drawn sensibly.
      if (rz <= settings.near) return null;

      // 4. The perspective divide — the whole trick, in two lines.
      const scale = settings.focal / rz;
      return {
        sx: centreX + x * scale,
        sy: centreY - ry * scale,
        depth: rz,
        scale,
      };
    },
  };
}
