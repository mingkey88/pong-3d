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

|              |                                                      |
| ------------ | ---------------------------------------------------- |
| **Mouse**    | the paddle follows your cursor — absolute pointing   |
| **Keyboard** | `W` `A` `S` `D`, or the arrow keys                   |
| **Touch**    | drag anywhere — the paddle moves *by how far you go* |

`SPACE` select · `ESC` pause · `M` mute · `R` restart · `1`/`2`/`3` difficulty

On a phone, keep your thumb in the empty band below the arena. Touch steering is
deliberately **relative**, not absolute: the paddle doesn't jump to your finger,
it moves by however far your finger travels. That's not a preference — an
absolute finger sits on top of the ball's shadow, and the shadow is the only
thing making depth judgeable at all. Both orientations work; landscape gives you
a bigger arena, because the arena is a wide box and no layout makes a wide box
tall.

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

`viewport.js` and `layout.js` are on that same list, which is the least obvious
thing in the project. They exist to answer "how does this game meet this
screen?" — seemingly the most browser-bound question here — and that is exactly
why they take plain numbers instead of reading the window. It buys you the
ability to assert that a button clears 44 pixels on seven different screen
sizes, in a Node process, with no display attached.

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

It has since happened to `input.js` a second time, for the same reason. It
offered a single `pointer()` on the reasoning that a Pointer Event is a Pointer
Event, mouse or finger. That's correct about the plumbing and wrong about the
meaning: a cursor is a thing you look at, a finger is a thing that sits on the
screen and hides what's underneath — here, the ball's shadow. So there are two
verbs now, `pointer()` and `drag()`. Same events, same handlers, different
questions. Twice this file has been the one that had to change, and twice the
change stopped at its own edge.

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

## Three bugs worth knowing about

All three were invisible to the unit tests and obvious within seconds of looking
at the screen. That asymmetry is the point.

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

**Two modules answered the same question differently.** `render.js` letterboxed
the picture into the canvas with a scale and an offset. `input.js` converted a
tap back by stretching the whole canvas across the picture, knowing nothing
about that letterbox. On a 16:9 window the two answers agree exactly — so on the
only screen anyone tested, it worked. Everywhere else, every tap landed offset by
the size of the letterbox bars, and on a phone the game was simply unplayable.

The interesting part is that `config.js` had already identified this exact risk.
Its comment on the shared button rectangles read: *"so a button can never be
drawn somewhere you can't actually tap — a classic and maddening bug."* Sharing
the table was the right instinct and it was not enough, because two modules can
share a table of coordinates and still disagree about what a coordinate *means*.
The fix wasn't a better table, it was `viewport.js`: one owner of the mapping,
and everyone else asks. See also the bit in "the five ideas" about clean
boundaries containing changes rather than preventing them — this is the same
lesson, arriving from the opposite direction.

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
- **A proper inverse projection.** `main.js` used to map the cursor against the
  whole window and call itself "deliberately approximate". It now maps against
  the player's plane as actually drawn, measured by projecting that plane's
  corners — which is much closer, and still not an inverse: the plane projects to
  a trapezoid and we fit a rectangle to it, so the error grows toward the top and
  bottom edges. Doing it properly means un-projecting the cursor ray and
  intersecting it with z=0.
- **Power-ups** — a paddle-grow pill drifting mid-arena. The first feature that
  needs a new entity type, so it tests whether the structure holds.
