# Making 3D Pong playable on a phone

## The problem

The game claims touch support and has none that works. Two defects, one cause.

**Taps land in the wrong place on any screen that isn't 16:9.** `render.js`
letterboxes the 1600x900 virtual picture into the canvas with a `scale` and an
`offsetX/offsetY`. `input.js` converts a touch back to virtual space by
stretching the *entire canvas rect* across 1600x900, knowing nothing about that
letterbox. On a 16:9 desktop window the two happen to agree, which is why this
survived. Everywhere else, taps are offset by the size of the letterbox bars.

`config.js` says of the shared hit-boxes: "so a button can never be drawn
somewhere you can't actually tap — a classic and maddening bug." Sharing the
rectangles was necessary but not sufficient; the coordinate conversion has to
agree too, and it doesn't.

**Portrait renders the game as a postage stamp.** `scale = min(w/1600, h/900)`
on a 390x844 phone is `min(0.244, 0.938) = 0.244`. The arena occupies a 390x219
band and 78% of the screen is black. The 60x60 HUD buttons become 15 CSS px,
roughly a third of the minimum comfortable touch target.

Both trace to the same root: **1600x900 is hardcoded into four modules that each
re-derive the screen mapping independently.** `camera.js` bakes it into the
optical centre, `render.js` into every text position, `config.js` into the
hit-boxes, `main.js` into pointer-to-world. Nothing can adapt because nothing
owns the decision.

Secondary, all straightforward: `100vh` includes the collapsing mobile address
bar so part of the canvas sits off-screen; backgrounding the browser costs you a
point; the hint text names keys that a phone doesn't have.

## Approach

Give the mapping a single owner and make the four consumers ask it. The virtual
frame becomes a function of the device instead of a constant.

Rejected: asking the player to rotate. It is the cheapest fix and it answers
"make it playable on mobile" with a nag screen.

Rejected: fixing only the tap mapping. Correct, but portrait stays a postage
stamp.

## 1. `viewport.js` (new, pure)

Decides `scale` and where the camera's optical centre sits, from the device size
and the arena's projected size:

```
scale = min( (w - 2*padX) / contentW,
             (h - uiTop - uiBottom) / contentH,
             h / REFERENCE_HEIGHT )
```

`contentW`/`contentH` come from projecting the arena's eight corners and taking
the bounding box — exact, and it stays correct if anyone edits `ARENA` or
`CAMERA`. `uiTop`/`uiBottom` are clamped device-pixel bands reserved for the
score row and for thumb space.

The third term is the load-bearing one. `h / 900` caps how far in we will ever
zoom, and it reproduces today's framing exactly on every 16:9-or-wider viewport:

| viewport  | scale today | scale after | arena           |
| --------- | ----------- | ----------- | --------------- |
| 1600x900  | 1.000       | 1.000       | unchanged       |
| 1920x1080 | 1.200       | 1.200       | unchanged       |
| 1280x720  | 0.800       | 0.800       | unchanged       |
| 390x844   | 0.244       | ~0.43       | 1.8x bigger     |
| 844x390   | 0.433       | ~0.43       | about the same  |

So this is additive for desktop: same picture, byte for byte. Only viewports
that today produce an unusable picture get a different one.

Note the ceiling is anchored to *height* alone. Anchoring it to width would
reintroduce the portrait failure, because a portrait phone cannot honour a
1600-unit-wide reference no matter what else is true.

The module is pure — it takes numbers and returns numbers, and never touches
`window`. That keeps it testable without a browser and puts it on the purity
list.

## 2. `camera.js` projects relative to its optical centre

It drops the `VIRTUAL_WIDTH`/`VIRTUAL_HEIGHT` import entirely and returns
`sx, sy` around `(0, 0)`. `render.js` translates to the optical centre once, in
`beginVirtual`.

This is what makes the frame adaptive at all — the camera currently cannot move
its centre because the centre is a module-level constant. It is also the more
honest boundary: a projection has an optical centre, it does not have an opinion
about where on a screen its picture is pasted.

The existing test "an elevated camera aims exactly at its lookAt point" gets
sharper, from "lands mid-frame" to "lands at the origin".

## 3. `layout.js` (new, pure)

Replaces the static `UI` object with `layout(vw, vh, scale)`, returning the same
shape of rectangles computed against the live frame. Button sizes carry a
minimum of 44 device pixels, which is why the function needs `scale`.

`config.js` keeps the tuning numbers (heights, gaps, minimum tap size).
`layout.js` does the arithmetic. `render.js` and `main.js` both read the result,
so the "drawn where you can tap it" guarantee holds by construction — this time
including the coordinate conversion.

## 4. `input.js`

- `toVirtual` uses the viewport's real inverse transform. This alone fixes
  tapping on every non-16:9 window, desktop included.
- Touch steers by **delta from touchdown**, applied to where the paddle was when
  the finger landed. Absolute pointing puts your thumb on top of the ball's
  shadow, and the shadow is the only reason depth is judgeable — `depthcues.js`
  is load-bearing, so occluding it is a gameplay bug, not a comfort one.
- Mouse keeps absolute pointing, unchanged. One `pointer*` code path still
  serves both; the branch is on `pointerType`.
- Taps fire on `pointerup` below a movement threshold, so a drag no longer also
  registers as a button press.

## 5. Plumbing

`100dvh`, `visualViewport` resize, `orientationchange`, safe-area insets,
`-webkit-tap-highlight-color: transparent`, hint text switched by
`@media (pointer: coarse)`, and auto-pause on `visibilitychange`.

`loop.js`, `state.js` and `audio.js` are not touched. `purity.test.js` requires
them byte-identical to the 2D game, so the visibility handling lives in
`main.js` — which is where the wiring belongs anyway.

## 6. Tests

- `viewport.test.js` — 16:9 sizes reproduce today's scale exactly (the
  no-regression claim above, asserted rather than argued); phone sizes in both
  orientations fit the arena within the frame.
- `layout.test.js` — at 390x844, 844x390 and 1600x900 every button is fully
  on-screen, non-overlapping, and at least 44 device px on its short edge.
- `camera.test.js` — updated for the origin change.
- `purity.test.js` — `viewport.js` and `layout.js` join the pure list.

## What this does not do

Desktop rendering is unchanged rather than improved. That is deliberate; the
request was mobile, not a redesign.

Portrait will be playable but tighter than landscape. The arena is a wide box
and no layout makes a wide box tall. Portrait gets the arena as large as its
width allows, with the freed vertical space going to the score row and a thumb
zone that deliberately contains nothing worth looking at.
