# 3D Pong

Pong played down the depth axis — the ball flies away from you and comes back
at you through a 2400-unit-deep box. Plain JavaScript, one `<canvas>`, and
perspective projection written by hand. No npm, no bundler, no framework, no
Three.js.

A sequel to [pong-game](https://github.com/mingkey88/pong-game), and best read
alongside it. The interesting part is the *diff*.

## Running it

```bash
cd ~/pong-3d
python3 -m http.server 8001
```

Then open <http://localhost:8001>. ES modules can't load over `file://`, so
double-clicking `index.html` will fail with a CORS error.

## Playing

You defend the near end. First to 7.

|              |                                          |
| ------------ | ---------------------------------------- |
| **Mouse**    | the paddle follows your cursor           |
| **Keyboard** | `W` `A` `S` `D`, or the arrow keys       |
| **Touch**    | drag anywhere                            |

`SPACE` select · `ESC` pause · `M` mute · `R` restart · `1`/`2`/`3` difficulty

**Watch the shadow, not the ball.** A ball coming straight at you is a dot that
slowly gets bigger, and you genuinely cannot judge that — it's a limit of human
vision, not a skill you can practise into. Its shadow on the floor tells you
where it actually is.

## Tests

```bash
npm test        # or just: node --test
```

Node's built-in test runner, so this stays dependency-free. The physics, the
camera and the game rules never touch the DOM, so they run with no browser at
all. One of the tests enforces exactly that, because it's a property that would
otherwise rot silently.

## What changed from 2D — the actual lesson

Three of the eight modules ported over **byte-identical**: `loop.js`,
`state.js`, `audio.js`. None of them reference the canvas or the coordinate
space, so none of them cared that the game gained an axis. A test asserts they
haven't drifted.

`input.js` did not port free. Its architecture survived intact — handlers
record, the loop reads — but its vocabulary changed: two players moving on one
axis each became one player moving on two. Clean boundaries didn't make that
change *free*; they made it *contained*. Nothing outside that file had to know.

That's the honest result, and it's more useful than the tidy version.

## The five ideas worth taking away

**1. Perspective is one division.** `camera.js` is the entire 3D effect and it
is about forty lines. `sx = x * focal / z`. Everything else in 3D graphics is
an elaboration on dividing by how far away something is.

**2. The slab method generalises for free.** The 2D game clipped a time range
against two slabs to find collisions. This one clips against three. Same
algorithm, one more axis — going 3D needed no cleverer idea, just a longer
list. See `sweptAABB3` in `physics3.js`.

**3. Prediction beats simulation.** To know where the ball will land, don't
step it forward bounce by bounce. Unroll its path into a straight line and fold
it back inside the walls (`fold` in `physics3.js`) — one formula, no loop. The
AI and the on-screen reticle both call it, which is deliberate: the opponent
can never be better informed than the display claims it is.

**4. Some "juice" is load-bearing.** In the 2D game, deleting `juice.js` left a
working game that felt dead. Delete `depthcues.js` here and the game becomes
genuinely *unfair* — the shadow and the floor grid are the only reason you can
judge distance at all. Know which of your effects are decoration and which are
the interface.

**5. Difficulty can be about information.** Easy and Hard differ in how good the
opponent is — and in how much the game *tells you*. On Hard the aiming reticle
is switched off entirely. Same arena, training wheels removed.

## Two bugs worth knowing about

Both were invisible to the unit tests and obvious within seconds of looking at
the screen. That asymmetry is the point.

**The camera pointed at the ceiling.** The pitch rotation had a flipped sign, so
raising the camera tilted it *up* and slid the arena off the bottom of the
frame. Everything still "worked" — there was a picture, it had perspective, it
just wasn't aimed anywhere. The test that was supposed to catch this asserted
only that the view *moved*, which is true of both signs. It now pins the exact
aim point. The fix also removed the `pitch` knob entirely: tilt is derived from
height and look-at target, so a camera that's elevated but unaimed can no longer
be configured.

**The shadow was black on a black floor.** The single most important depth cue
in the game was drawing an invisible ellipse. Nothing errored; the code ran
exactly as written. On a dark arena, a shadow has to be *lighter* than the thing
it sits on.

## Things to try

Open `config.js` and change one number at a time:

- `BALL.maxBounceAngle: 0` — the paddle becomes a flat wall that can only send
  the ball straight back. The game dies. That single constant is Pong, in three
  dimensions exactly as much as in two.
- `CAMERA.height: 0` — puts the camera level with the arena's centre line. The
  floor goes edge-on, the shadow stops helping, and you'll discover how much of
  your depth judgement was coming from it.
- `CUES.reticleFadeFrom: 1` — the reticle is on for the entire approach. Notice
  how quickly the game stops being interesting once it plays itself.
- `ARENA.depth: 1200` — half as deep, so half the reaction time.
- `CAMERA.focal: 500` — a wide-angle lens. Exaggerated depth, much harder to
  read.

Then try building something:

- **Interpolated rendering.** Physics runs at 120Hz; a 144Hz display shows a
  tiny judder. Pass the loop's leftover accumulator fraction to `render()` and
  draw the ball between its last two positions.
- **Spin.** Give the ball angular velocity that curves its path, and set it from
  paddle motion at the moment of contact.
- **A proper inverse projection**, so the mouse maps exactly onto the player's
  plane instead of approximately. `main.js` currently cheats, and explains why.
- **Power-ups** — a paddle-grow pill drifting mid-arena. The first feature that
  needs a new entity type, so it tests whether the structure holds.
