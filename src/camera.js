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
 *     sx =  x * focal / z
 *     sy = -y * focal / z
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
 * WHY THE PITCH IS CALCULATED, NOT CONFIGURED
 *
 * The obvious design gives you two knobs — how high the camera sits, and how
 * far it tilts — and lets you set them independently. That's a trap: the two
 * can disagree. Raise the camera without tilting it further and the arena slides
 * off the bottom of the screen, which looks like a rendering bug and isn't one.
 *
 * So there is only one knob. You say how high the camera is and what it should
 * look at, and the tilt is derived from those. It is then impossible to
 * configure a camera that is elevated but pointed at nothing.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY THE OUTPUT IS CENTRED ON NOTHING
 *
 * project() returns coordinates around (0, 0) — its own optical centre — and
 * has no opinion about where on a screen that centre lands. viewport.js decides
 * that; render.js applies it once.
 *
 * This file used to add half of a hardcoded 1600x900 to every point, which
 * quietly made the camera the fourth module with a baked-in idea of screen
 * size, and made an adaptive frame impossible: you cannot move a centre that is
 * a module-level constant. Handing that decision away is also just the more
 * honest boundary. A projection has an optical centre. It does not have a view
 * about where you paste the picture.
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

import { CAMERA } from './config.js';

export function createCamera(overrides = {}) {
  const settings = { ...CAMERA, ...overrides };

  // The tilt needed to put `lookAtZ` in the middle of the frame: the camera is
  // `height` above the arena's centre line and (lookAtZ + back) away from its
  // aim point, so the angle is just the arctangent of those two.
  const pitch = Math.atan2(settings.height, settings.lookAtZ + settings.back);

  // Precomputed because project() runs for every vertex of every frame, and
  // Math.sin/Math.cos are not free.
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);

  return {
    settings,
    pitch,

    /**
     * World point → picture point. Returns null if it's too close to draw.
     *
     * sx, sy   where to draw it, relative to the optical centre
     * depth    how far away it is — used to sort far-to-near when drawing
     * scale    how much to shrink world-sized things at this depth
     */
    project(point) {
      // 1. Move into the camera's frame of reference.
      const x = point.x;
      const y = point.y - settings.height;
      const z = point.z + settings.back;

      // 2. Rotate by the camera's pitch, about the X axis — a downward tilt.
      //
      //    Get the sign of this wrong and everything still "works": you get a
      //    picture, it has perspective, nothing errors. It's just aimed at the
      //    ceiling. Sanity-check it by confirming the thing you aimed at ends
      //    up in the middle of the frame, which is what the camera tests do.
      const ry = y * cosPitch + z * sinPitch;
      const rz = -y * sinPitch + z * cosPitch;

      // 3. Anything at or inside the near plane cannot be drawn sensibly.
      if (rz <= settings.near) return null;

      // 4. The perspective divide — the whole trick, in two lines.
      const scale = settings.focal / rz;
      return {
        sx: x * scale,
        sy: -ry * scale,
        depth: rz,
        scale,
      };
    },
  };
}
