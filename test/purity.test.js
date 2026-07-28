import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The claim this project makes is that the simulation doesn't know the browser
// exists — that's what lets physics3.js and game.js be tested with no browser
// at all. It's an easy thing to say in a README and an easy thing to break by
// accident six months later, so assert it instead of asserting it in prose.
// viewport.js and layout.js are on this list deliberately. They exist to answer
// "how does this game meet this screen?", which sounds like the most
// browser-bound question in the codebase — and is exactly why they take plain
// numbers instead of reading the window. It's what lets the layout be checked
// at a dozen screen sizes in a Node process with no display attached.
const PURE_FILES = ['vec3.js', 'physics3.js', 'camera.js', 'game.js', 'viewport.js', 'layout.js'];
const BROWSER_ONLY = [
  'document',
  'window',
  'canvas',
  'requestAnimationFrame',
  'localStorage',
  'navigator',
];

for (const file of PURE_FILES) {
  test(`${file} contains no browser API references`, () => {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    // Strip comments first: the prose is allowed to talk about the browser and
    // the canvas, the code is not.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const api of BROWSER_ONLY) {
      assert.ok(
        !new RegExp(`\\b${api}\\b`).test(code),
        `${file} references ${api} — the simulation must not know the browser exists`
      );
    }
  });
}

test('package.json declares no dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined, 'this project must stay dependency-free');
  assert.equal(pkg.devDependencies, undefined, 'this project must stay dependency-free');
});

// The three ported modules are the project's central claim about what clean
// boundaries buy you. If someone edits one of them here, that claim quietly
// stops being true — so compare them against the originals.
test('loop.js, state.js and audio.js are still byte-identical to the 2D game', () => {
  for (const file of ['loop.js', 'state.js', 'audio.js']) {
    const ours = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    let theirs;
    try {
      theirs = readFileSync(`${process.env.HOME}/pong/src/${file}`, 'utf8');
    } catch {
      return; // the 2D project isn't checked out here; nothing to compare against
    }
    assert.equal(ours, theirs, `${file} has drifted from the 2D original`);
  }
});
