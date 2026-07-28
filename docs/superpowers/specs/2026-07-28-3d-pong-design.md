# 3D Pong — Design

**Date:** 2026-07-28
**Status:** Approved
**Sibling project:** [`pong-game`](https://github.com/mingkey88/pong-game) — the 2D Pong this is built against.

---

## 1. Purpose

A true 3D Pong: the ball travels down a long box, away from and toward the
player. This is a second lesson in web game development, and it is deliberately
a *sibling* to the 2D game rather than a rewrite of it. The value is in the
diff — what carried over untouched, what had to change, and why.

Same constraints as project 1, kept on purpose:

- No dependencies. No npm, no bundler, no framework.
- One `<canvas>`, plain ES modules, served statically.
- Source commented around concepts, not syntax.

## 2. The game

The player defends the near end of a rectangular arena; the AI defends the far
end. The ball flies down the depth (z) axis, bouncing off four walls — floor,
ceiling, left, right. A ball reaching the back wall behind a paddle scores a
point for the opponent. First to 7 wins.

Each paddle is a rectangle that moves in **two** axes within the plane at its
end of the arena. This is the core rule change from 2D, where a paddle slides
on a single axis.

The bounce rule that defines Pong is preserved and promoted: where the ball
strikes the paddle, measured as an offset from paddle centre, steers the
outgoing direction. In 2D that offset was one number steering one angle. Here
it is a 2D offset steering two angles at once.

**Modes:** single player versus AI only, with three difficulty presets. Local
two-player is explicitly out of scope: the camera sits behind one player's
paddle, so a second player would require split-screen — double the render cost
for half the screen each.

### Two coordinate spaces

Project 1's virtual-coordinate idea survives, and gains a second layer:

- **World space** — the arena, in world units, `1000` wide × `600` tall ×
  `2400` deep. The player's plane is `z = 0`, the AI's plane is `z = 2400`.
  Physics only ever speaks this language.
- **Virtual screen space** — still `1600 × 900`, exactly as in project 1. The
  camera projects world space into it, and the renderer scales it to the real
  canvas at the last moment.

So there are now two conversions, and neither leaks into the simulation:
physics never knows what a screen is, and the renderer never changes the world.

The deep-and-narrow proportions are deliberate, and the depth figure is set by
reaction time rather than by looks. In the 2D game the ball crosses a
1600-wide field at 720 u/s — roughly 2.2 seconds to read and respond. The 3D
player has a strictly harder job: judge depth *and* move on two axes. So the
arena is sized to give at least that much again, about 2.5 seconds at serve
speed. A shorter box would be twitchier, but twitchy combined with
hard-to-judge depth reads as unfair rather than exciting.

## 3. Camera

Behind the player's paddle and elevated roughly 15°, looking down +z.

The elevation is a playability requirement, not an aesthetic one. It is what
keeps the floor visible, and the floor is where the depth cues live (§6). A
strict at-paddle-height first-person camera renders the floor edge-on, which
destroys the shadow cue and makes distance judgement guesswork.

## 4. Architecture

The file layout mirrors project 1 so that comparing them is instructive.

```
index.html      one canvas element
style.css       centres and letterboxes the canvas
src/
  config.js     every tunable number: arena, camera, ball, paddle, AI, cues
  loop.js       fixed-timestep loop            — ported verbatim from 2D
  state.js      menu/countdown/playing/paused/gameover — ported verbatim
  audio.js      synthesized sound              — ported verbatim
  input.js      keyboard + pointer → shared vocabulary — ported, vocabulary changed
  vec3.js       NEW  minimal 3D vector helpers
  camera.js     NEW  view transform + perspective projection
  physics3.js   NEW  swept AABB collision in three axes
  game.js       the rules of 3D Pong. No canvas, no DOM, no sound.
  render.js     projects, depth-sorts, draws. Never mutates the world.
  depthcues.js  NEW  shadow, drop-line, floor grid, arrival reticle
  juice.js      screen shake, particles, trails — adapted to 3D
main.js         wires the modules together and owns the loop
```

Dependency arrows point one way, as before: `game.js` does not know `render.js`
exists, and the simulation runs correctly (invisibly) without a renderer.

### What ports over, verified

Three files move across with no changes, because none of them reference the
canvas, the DOM, or the virtual coordinate space:

- `loop.js` — the accumulator does not care how many dimensions it is stepping.
- `state.js` — a state machine is a state machine.
- `audio.js` — Web Audio only; already independent of the game's geometry.

`input.js` keeps its architecture — event handlers record, the loop reads — but
its **output vocabulary changes**. The 2D game exposes `axis(player)` returning
one axis for each of two players, and `pointerY(side)` splitting the screen in
half. The 3D game has one player who needs two axes, so it exposes `axisX()`,
`axisY()` and a single unified `pointer()` returning `{x, y}` or `null`. The
screen-halving logic is deleted along with two-player mode.

This is the honest result and it is worth recording: clean module boundaries
made three of eight modules free, and made the fourth a contained change rather
than a tangled one. They did not make everything free.

## 5. The two pieces of real math

### 5.1 Projection (`camera.js`)

The entire 3D effect, in roughly 40 lines:

1. Translate the world point relative to the camera position.
2. Rotate by the camera's pitch about the X axis.
3. Cull anything at or behind the near plane (`z <= near`), which prevents a
   divide-by-zero and the characteristic "geometry smeared across the screen"
   artefact.
4. Perspective divide, where `cx, cy` is the centre of virtual screen space
   (`800, 450`) and `focal` sets the field of view:
   ```
   sx = cx + (x * focal / z)
   sy = cy - (y * focal / z)
   ```
   `sy` subtracts because world Y points up and screen Y points down.

That division is the whole idea: things farther away move less and appear
smaller, because you divided by how far away they are.

`camera.js` also exposes a scale-for-depth helper so the renderer can size the
ball and the shadow correctly without repeating the maths.

### 5.2 Swept collision (`physics3.js`)

`sweptAABB3` is project 1's `sweptAABB` with a third slab added. The slab
method generalises directly: clip a time range `[tEnter, tExit]` against the x
slab, then y, then z. If the range survives, the path passed through the box.

Signature: `sweptAABB3(x0, y0, z0, dx, dy, dz, box) -> { t, nx, ny, nz } | null`

Tunnelling protection carries over unchanged, and matters more here because the
ball's z velocity is the largest component in the game — a fast serve can cross
the entire paddle plane inside one 1/120s step.

Both `physics3.js` and `game.js` stay pure and DOM-free, so both run under plain
Node with no browser.

## 6. Depth cues (`depthcues.js`)

A first-class module, not decoration. In 2D, `juice.js` is deletable and the
game still plays correctly. In 3D, this layer is **load-bearing for
playability**: without it the ball is a dot that slowly grows, and humans judge
that badly. The game would be technically correct and physically unfair.

Four cues, in descending order of importance:

1. **Ball shadow** on the floor. The strongest single cue. Its position gives
   the ball's x and z; its size gives the ball's height.
2. **Drop-line** joining ball to shadow, removing any remaining height
   ambiguity.
3. **Floor grid**, lines at fixed z intervals. Perspective compresses their
   spacing with distance, providing an absolute ruler rather than a relative
   one.
4. **Arrival reticle.** The ball's path is reflected forward off the four walls
   to the player's plane, and the predicted arrival point is marked, fading in
   as the ball approaches.

The reticle is the fairness valve and the most delicate number in the project:
too strong and the game plays itself, too weak and it is guesswork. Its fade-in
distance and opacity are `config.js` constants specifically so this can be
tuned by feel, which is the only way it can be tuned.

Decided behaviour:

- It appears only while the ball is travelling toward the player.
- It fades in across the final **40%** of the approach, so the early part of a
  rally is read unaided and the reticle only confirms that read late.
- It **re-predicts live**, updating as the ball bounces off walls. This is the
  point: it rewards tracking the ball rather than replacing the need to.
- Its opacity is scaled per difficulty (§7), from full help down to none.

Drawn as a thin ring, not a filled bullseye — enough to locate, not enough to
stare at instead of the ball.

## 7. AI

The AI predicts the ball's arrival point in its own plane using the same
forward-reflection routine that drives the reticle, then moves toward that
point in two axes.

It is deliberately imperfect, on the same reasoning as project 1: a perfect AI
never loses, which is not a game. Three presets vary reaction delay, aim error
and movement speed:

| Preset | Reaction | Error | Speed | Reticle |
| ------ | -------- | ----- | ----- | ------- |
| Easy   | slowest  | largest | slowest | full |
| Normal | moderate | moderate | slightly below player | half opacity |
| Hard   | fastest  | smallest | matches player | off |

Exact values are `config.js` constants, tuned during implementation.

Difficulty therefore changes **two** things: how good the opponent is, and how
much the game tells you. The second is the more interesting axis — Hard is not
merely a faster AI, it is the same arena with the training wheels removed, and
it asks you to have actually learned to read depth. This costs one extra
constant per preset.

## 8. Controls

| Device | Control |
| ------ | ------- |
| Mouse | paddle tracks the pointer position directly within its plane |
| Keyboard | `W`/`A`/`S`/`D` or arrow keys |
| Touch | drag anywhere on the canvas |

Pointer tracking is **absolute, not pointer-locked**. Locking the cursor is
disorienting for a casual browser game and traps the user's mouse. Absolute
tracking also matches the reasoning already documented in project 1's
`input.js`: the paddle should chase where you are pointing, rather than making
you press a virtual direction button.

`SPACE` select · `ESC` pause · `M` mute · `R` restart.

## 9. Testing

`physics3.js` and `game.js` never touch the DOM, so they are testable in plain
Node — the same payoff project 1 documents.

Priority cases:

- **Tunnelling:** a ball whose single step crosses the paddle plane entirely is
  still detected, with correct `t` and normal.
- **Slab rejection:** a path that passes beside the paddle returns `null`.
- **Wall reflection:** the four walls invert the correct velocity component and
  leave the others unchanged.
- **Bounce steering:** a strike offset from paddle centre produces an outgoing
  direction on the correct side in both axes, and never exceeds the configured
  maximum bounce angle.

## 10. Hosting

New repository `pong-3d`, public, pushed to GitHub and served from GitHub Pages
at the repo root — identical to `pong-game`. No build step, so Pages deploys on
push with no workflow file.

Kept as a separate repository rather than a folder inside `pong-game`, so each
project remains a self-contained thing you can read end to end.

## 11. Out of scope

Recorded so they do not creep in:

- Local or networked two-player.
- Textures, lighting models, or loaded 3D assets. The look is neon wireframe.
- Any dependency, build step, or bundler.
- Mobile-specific UI beyond the touch controls already described.
