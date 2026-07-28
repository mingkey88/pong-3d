/**
 * layout.js — where the buttons and the words go.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY THE UI IS MEASURED IN PIXELS AND THE ARENA ISN'T
 *
 * The arena scales with the screen: on a small display you see a smaller box,
 * which is fine, because it's a picture of a thing that's far away and the game
 * reads the same at any size.
 *
 * A button is not a picture of a thing. It is a target for a finger, and a
 * finger is the same size on a 27-inch monitor and a phone. Size it in game
 * units and it shrinks with the arena: the old 60-unit HUD buttons came out at
 * 15 CSS pixels on a 390-wide phone, about a third of what anyone can reliably
 * hit.
 *
 * So everything here is in CSS pixels, and `minTap` is a floor that no control
 * is allowed to fall below however cramped the screen gets.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY MENUS REFLOW
 *
 * Three 400px buttons in a row need about 1300px. A phone in portrait has 390.
 * Something has to give, and shrinking them until they fit is the wrong answer
 * twice over — unreadable *and* untappable. So the row becomes a column when
 * the row genuinely doesn't fit, which is measured here rather than guessed at
 * with a breakpoint. A breakpoint would need re-guessing the moment anyone
 * renames a button to something longer.
 *
 * Like viewport.js, this file takes numbers and returns numbers. No browser.
 */

import { UI, VIEWPORT } from './config.js';

const clamp = (lo, value, hi) => Math.max(lo, Math.min(hi, value));

/**
 * How much to shrink type and controls on this screen.
 *
 * Anchored to the 16:9 reference so that on a 16:9 window this comes out at
 * exactly the scale the old fixed frame used — 1.0 at 1600x900, 0.8 at
 * 1280x720, 1.2 at 1920x1080. The point is that fixing phones changes nothing
 * on the screens people already play on.
 */
export function typeScale(width, height) {
  const fitted =
    Math.min(width, height * (VIEWPORT.referenceWidth / VIEWPORT.referenceHeight)) /
    VIEWPORT.referenceWidth;
  return clamp(UI.minTypeScale, fitted, UI.maxTypeScale);
}

const centredColumn = (labels, cx, top, w, h, gap) =>
  Object.fromEntries(
    labels.map((label, i) => [label, { x: cx - w / 2, y: top + i * (h + gap), w, h }])
  );

const centredRow = (labels, cx, top, w, h, gap) => {
  const total = labels.length * w + (labels.length - 1) * gap;
  return Object.fromEntries(
    labels.map((label, i) => [label, { x: cx - total / 2 + i * (w + gap), y: top, w, h }])
  );
};

/**
 * Everything positional, for one screen size. Both render.js (which draws) and
 * main.js (which hit-tests) read this same object, in the same units, so a
 * button cannot be drawn anywhere you can't tap it.
 */
export function layout(width, height) {
  const t = typeScale(width, height);
  const cx = width / 2;
  const pad = clamp(VIEWPORT.padMin, width * VIEWPORT.padFraction, VIEWPORT.padMax);

  const buttonH = Math.max(UI.minTap, UI.buttonH * t);
  const gap = UI.gap * t;
  // Never wider than the screen allows, never so narrow the label crowds it.
  const buttonW = clamp(UI.minTap * 3, UI.buttonW * t, width - pad * 2);
  const hud = Math.max(UI.minTap, UI.hudButton * t);

  // Does a row of three fit? If not, stack. Measured, not guessed.
  const rowWidth = buttonW * 3 + gap * 2;
  const stacked = rowWidth > width - pad * 2;

  const font = (size) => size * t;

  // Menu, game-over and pause all centre their block of buttons vertically in
  // whatever room is left under their heading, so a short landscape window and
  // a tall portrait one both stay balanced instead of one of them overflowing.
  const menuButtons = stacked
    ? centredColumn(['easy', 'normal', 'hard'], cx, 0, buttonW, buttonH, gap)
    : centredRow(['easy', 'normal', 'hard'], cx, 0, buttonW, buttonH, gap);
  const menuBlockH = stacked ? buttonH * 3 + gap * 2 : buttonH;

  // Headings sit above the buttons; the whole assembly is centred as one unit.
  //
  // The blurb has to be budgeted by LINE COUNT, not by one line's height. It's
  // the sentence that tells a new player to watch the shadow, it is long, and
  // on a narrow screen it wraps — so a one-line budget parks the next heading
  // straight through the middle of it. `stacked` is already the answer to "is
  // this screen narrow", so reuse it rather than inventing a second threshold.
  const blurbLine = font(36);
  const blurbH = blurbLine * (stacked ? 2 : 1);
  const menuHeadings = font(110) + gap + blurbH + gap + font(26) + gap * 2;
  const menuTop = Math.max(pad, (height - (menuHeadings + menuBlockH)) / 2);

  const shift = (rects, dy) =>
    Object.fromEntries(Object.entries(rects).map(([k, r]) => [k, { ...r, y: r.y + dy }]));

  const menuButtonsY = menuTop + menuHeadings;

  const pausedBlockH = buttonH * 3 + gap * 2;
  const pausedTitleH = font(90);
  const pausedTop = Math.max(pad + pausedTitleH, (height - pausedBlockH) / 2 + pausedTitleH / 2);

  const overButtons = stacked
    ? centredColumn(['rematch', 'menu'], cx, 0, buttonW, buttonH, gap)
    : centredRow(['rematch', 'menu'], cx, 0, buttonW, buttonH, gap);
  const overBlockH = stacked ? buttonH * 2 + gap : buttonH;
  const overHeadings = font(100) + font(64) + gap * 2;
  const overTop = Math.max(pad, (height - (overHeadings + overBlockH)) / 2);

  return {
    width,
    height,
    typeScale: t,
    stacked,
    pad,
    font,

    hud: {
      // Right-aligned so they stay clear of the score, and inset by `pad` so a
      // rounded phone corner or a notch can't swallow them.
      pause: { x: width - pad - hud, y: pad, w: hud, h: hud },
      mute: { x: width - pad - hud * 2 - gap / 2, y: pad, w: hud, h: hud },
      scoreY: pad + hud / 2,
      playerX: pad,
      // Keep the score clear of the two HUD buttons.
      aiX: width - pad - hud * 2 - gap / 2 - gap,
      titleX: cx,
    },

    menu: {
      titleY: menuTop + font(110) / 2,
      blurbLine,
      // The blurb is drawn centred on its block, so anchor it at the middle.
      blurbY: menuTop + font(110) + gap + blurbH / 2,
      promptY: menuTop + font(110) + gap + blurbH + gap + font(26) / 2,
      buttons: shift(menuButtons, menuButtonsY),
      footerY: Math.min(height - pad, menuButtonsY + menuBlockH + gap * 2 + font(24)),
    },

    paused: {
      titleY: pausedTop - pausedTitleH / 2 - gap * 2,
      buttons: shift(
        centredColumn(['resume', 'restart', 'menu'], cx, 0, buttonW, buttonH, gap),
        pausedTop
      ),
    },

    gameover: {
      titleY: overTop + font(100) / 2,
      scoreY: overTop + font(100) + gap + font(64) / 2,
      buttons: shift(overButtons, overTop + overHeadings),
    },
  };
}
