# HyperFrames spike (2026-12-08)

HyperFrames CLI 0.10.25, pinned. Telemetry, update checks and skill installs were off
(`HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_SKIP_SKILLS=1`).
`build.py` fills two catalog blocks from our existing storyboards and vendors every CDN dependency (GSAP, three
0.184, Inter). It ends by grepping the compositions for remote URLs: none are left. The render process was not
network-isolated.

| | Ours (2a mockup) | HyperFrames |
|---|---|---|
| magnitude | F13, 8.5 s, 40 s render | `exploded-stack`, 5 s, **4.8 s** warm (first run 35 s, setup) |
| OpenCLI | F2, 7 s, 39 s render | `code-terminal-run`, 7 s, **6.3 s** warm |

Ours: Playwright, one frame at a time, DPR 1.5. HyperFrames: GPU, screenshot capture (BeginFrame is Linux-only).

## What `check` caught
- `text_below_floor`: labels at 20 px, under its 28 px phone floor. This is a real 3-second-test risk.
- `contrast_aa_failure` 2.92:1 on the block's own "01" index numbers: its own catalog block fails its own check.
  It reports the selector, time and a suggested colour.
- `line_unread`: output lines on screen < 2 s.
- `first_frame_empty`: frame 0 is background only. This matters for our poster.

## What it missed
- **2 s blank tail**: the component's own `data-duration="5"` overrides the mount's 7 s, so frames 5–7 s were
  empty. `check` reported ok. Fixed in build.py.
- **maxLength not enforced**: a 41-char value in a `maxLength: 22` slot rendered with `--strict-variables`, no
  error. We still need our own validator.
- Overflow test was inconclusive: the terminal wrapped a 3-line output line cleanly, so there was nothing to catch.

## Friction
- Registry blocks load GSAP/three/fonts from jsDelivr; vendoring takes about 90 lines.
- The registry header comment before `<!doctype>` fails lint when a block is used as `index.html`.
- Re-running `add` without `--force` keeps edited files; build.py re-installs pristine copies.
- CLI output advertises the desktop app on every render.
- `exploded-stack` has exactly 4 layers and generic icons. It says "layers" but not "too big → spread out".

## Live + interactive test (2026-12-09)
`live/index.html` plays the F13 composition through `@hyperframes/player` 0.10.25; `live/test.cjs` drives a real
mouse in headless Chrome. All passed: autoplay, scrub (`seek`), hover a tier → pause + detail chip, drag → rotate,
leave → resume, slider → new slots (GPU 8 / RAM 6 / SSD 10), 0 page errors, 0 external requests.
The CLI render of the same file is still pixel-identical to the pre-interaction render (PSNR inf).

What it took (each cost a failed run):
- The player sets `pointer-events: none` on the composition. The opt-in is the `interactive` attribute (in the
  player's CSS, not in its README).
- A same-origin composition must bring the runtime itself (`hyperframe.runtime.iife.js`); the CLI injects it, the
  player does not. Without it the clock never advances.
- Overlay layers sit above the canvas, so pointer listeners go on the stage element, not the canvas.
- Interaction state (yaw, hover) is layered on top of frame(t) and is off unless the page passes `?live=1`.

Rough: the slider reloads the composition (no in-place rebuild); the player's control bar covers the caption and
badge; the detail chip overlaps the bottom tier; hover highlight is faint; not tested on a phone or inside a
Claude artifact.
