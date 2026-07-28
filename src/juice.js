/**
 * juice.js — screen shake, particles, trails.
 *
 * Delete this file and the game still works perfectly, and feels dead. That was
 * true in the 2D game and it's still true here.
 *
 * Do NOT confuse this with depthcues.js. That one looks like decoration and
 * isn't — remove it and the game becomes unplayable. This one IS decoration,
 * and is no less worth having for it.
 *
 * The principle: every player action should produce more output than input. You
 * moved a paddle a few units; the game answers with a thump, a spray of
 * particles, and a kick of the camera.
 */

import { JUICE, COLORS } from './config.js';

export function createJuice() {
  return {
    shakeX: 0,
    shakeY: 0,
    shakeAmount: 0,
    trail: [],
    particles: [],

    shake(amount) {
      this.shakeAmount = Math.min(JUICE.shakeMax, this.shakeAmount + amount);
    },

    burst(pos, colour = COLORS.ballGlow) {
      for (let i = 0; i < JUICE.particleCount; i++) {
        // A random direction on a SPHERE, not a circle. In 2D a circle was
        // enough because there was only one plane to spray into; here the
        // camera can see depth, and a flat burst would read as a sticker pasted
        // onto the screen rather than something happening in the world.
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 2 - 1);
        const speed = JUICE.particleSpeed * (0.4 + Math.random() * 0.6);
        this.particles.push({
          pos: { ...pos },
          vel: {
            x: Math.sin(phi) * Math.cos(theta) * speed,
            y: Math.sin(phi) * Math.sin(theta) * speed,
            z: Math.cos(phi) * speed,
          },
          life: JUICE.particleLife,
          maxLife: JUICE.particleLife,
          colour,
        });
      }
    },

    update(dt, world) {
      // Shake decays exponentially — a sharp hit, then a quick settle. Linear
      // decay reads as mechanical; this reads as impact.
      this.shakeAmount = Math.max(0, this.shakeAmount - this.shakeAmount * JUICE.shakeDecay * dt);
      this.shakeX = (Math.random() * 2 - 1) * this.shakeAmount;
      this.shakeY = (Math.random() * 2 - 1) * this.shakeAmount;

      this.trail.push({ ...world.ball.pos });
      while (this.trail.length > JUICE.trailLength) this.trail.shift();

      for (const particle of this.particles) {
        particle.pos.x += particle.vel.x * dt;
        particle.pos.y += particle.vel.y * dt;
        particle.pos.z += particle.vel.z * dt;
        particle.life -= dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0);
    },

    clear() {
      this.trail.length = 0;
      this.particles.length = 0;
      this.shakeAmount = 0;
    },
  };
}
