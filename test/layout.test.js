import test from 'node:test';
import assert from 'node:assert/strict';
import { layout, typeScale } from '../src/layout.js';
import { UI } from '../src/config.js';

const SCREENS = [
  ['portrait phone', 390, 844],
  ['small portrait phone', 320, 568],
  ['landscape phone', 844, 390],
  ['tablet portrait', 768, 1024],
  ['laptop', 1440, 900],
  ['desktop', 1600, 900],
  ['big desktop', 2560, 1440],
];

/** Every button on every screen, flattened, with a name for the failure message. */
function* allButtons(ui) {
  for (const screen of ['menu', 'paused', 'gameover']) {
    for (const [name, rect] of Object.entries(ui[screen].buttons)) {
      yield [`${screen}.${name}`, rect];
    }
  }
  yield ['hud.pause', ui.hud.pause];
  yield ['hud.mute', ui.hud.mute];
}

const overlaps = (a, b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

for (const [name, width, height] of SCREENS) {
  const ui = layout(width, height);

  // The defect that started this: a 60-unit HUD button became 15 CSS pixels on
  // a phone. Anything under ~44px is a control you can see and cannot press.
  test(`${name} (${width}x${height}): every button clears the minimum tap size`, () => {
    for (const [label, rect] of allButtons(ui)) {
      assert.ok(
        Math.min(rect.w, rect.h) >= UI.minTap,
        `${label} is ${rect.w}x${rect.h}, under the ${UI.minTap}px minimum`
      );
    }
  });

  test(`${name} (${width}x${height}): every button is fully on screen`, () => {
    for (const [label, rect] of allButtons(ui)) {
      assert.ok(rect.x >= 0, `${label} starts off the left edge at ${rect.x}`);
      assert.ok(rect.y >= 0, `${label} starts off the top edge at ${rect.y}`);
      assert.ok(rect.x + rect.w <= width, `${label} runs ${rect.x + rect.w - width}px past the right`);
      assert.ok(
        rect.y + rect.h <= height,
        `${label} runs ${rect.y + rect.h - height}px past the bottom`
      );
    }
  });

  // Two buttons in the same place means one of them is unreachable — and it
  // will be the one drawn second, so it looks fine and simply doesn't work.
  test(`${name} (${width}x${height}): no two buttons on a screen overlap`, () => {
    for (const group of [ui.menu.buttons, ui.paused.buttons, ui.gameover.buttons]) {
      const rects = Object.entries(group);
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          assert.ok(
            !overlaps(rects[i][1], rects[j][1]),
            `${rects[i][0]} overlaps ${rects[j][0]} on ${name}`
          );
        }
      }
    }
    assert.ok(!overlaps(ui.hud.pause, ui.hud.mute), `HUD buttons overlap on ${name}`);
  });
}

// Headings are drawn centred on their anchor, so a heading whose anchor sits
// one line above a button overlaps it by half a line. Every screen is checked
// because each computes its own vertical rhythm, and they got it wrong
// independently — the menu blurb ran through "choose a difficulty", and the
// PAUSED title sat on top of RESUME.
for (const [name, width, height] of SCREENS) {
  test(`${name} (${width}x${height}): headings clear the buttons below them`, () => {
    const ui = layout(width, height);
    const halfLine = (size) => ui.font(size) / 2;

    const topOf = (buttons) => Math.min(...Object.values(buttons).map((r) => r.y));

    const checks = [
      ['menu blurb vs prompt', ui.menu.blurbY + ui.menu.blurbLine, ui.menu.promptY - halfLine(26)],
      ['menu prompt vs buttons', ui.menu.promptY + halfLine(26), topOf(ui.menu.buttons)],
      ['PAUSED vs buttons', ui.paused.titleY + halfLine(90), topOf(ui.paused.buttons)],
      ['result vs score', ui.gameover.titleY + halfLine(100), ui.gameover.scoreY - halfLine(64)],
      ['score vs buttons', ui.gameover.scoreY + halfLine(64), topOf(ui.gameover.buttons)],
    ];

    for (const [what, bottom, top] of checks) {
      assert.ok(bottom <= top, `${what} overlaps by ${(bottom - top).toFixed(1)}px on ${name}`);
    }
  });
}

test('menus stack on a narrow screen and sit in a row on a wide one', () => {
  assert.equal(layout(390, 844).stacked, true, 'a portrait phone must stack');
  assert.equal(layout(1600, 900).stacked, false, 'a desktop must not stack');
});

test('stacking is decided by measurement, not by a guessed breakpoint', () => {
  // Sweep the width and confirm there is exactly one transition, in the right
  // direction. A hardcoded breakpoint passes the two-point test above and then
  // rots the moment a button gets a longer label.
  let flips = 0;
  for (let w = 300; w < 1600; w += 10) {
    if (layout(w, 900).stacked !== layout(w + 10, 900).stacked) flips++;
  }
  assert.equal(flips, 1, `stacking flipped ${flips} times across the width range`);
});

test('type scale matches the old fixed frame exactly on 16:9 screens', () => {
  // Same no-regression promise as viewport.test.js, for the other half of the
  // rendering: on the screens people already play on, text is the size it was.
  for (const [w, h] of [[1600, 900], [1280, 720], [1920, 1080]]) {
    assert.ok(
      Math.abs(typeScale(w, h) - Math.min(w / 1600, h / 900)) < 1e-9,
      `type scale drifted at ${w}x${h}`
    );
  }
});

test('type never shrinks below the readable floor', () => {
  assert.ok(typeScale(320, 568) >= UI.minTypeScale);
  assert.ok(typeScale(200, 200) >= UI.minTypeScale);
});

test('the score never runs underneath the HUD buttons', () => {
  for (const [name, width, height] of SCREENS) {
    const ui = layout(width, height);
    assert.ok(
      ui.hud.aiX <= ui.hud.mute.x,
      `the AI score overruns the mute button on ${name}`
    );
  }
});
