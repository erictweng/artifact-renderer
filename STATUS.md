# Status

**2026-12-09 — M0 built, PR waiting on Eric.**

- `ar render examples/magnitude.storyboard.json` → 8 s clip (1440×960, 240 frames) + poster in ~13 s.
- 24 tests pass (`npm test`): 18 validator cases, 3 blank-ending cases, 3 end-to-end renders including a
  pixel-identical double render.
- HyperFrames `check` on the example: 0 errors, 5 warnings (text under the phone type floor, two lines on screen
  too briefly, two structural notes). Those are M1 work.

Not done / known gaps
- The check gate has no test with a failing clip (only the passing path is exercised end to end).
- `diagram3d` still builds from an empty stage; "opens on its finished frame" is M1.
- Fonts are the Mac's system fonts; a Linux render would look different.
- Live playback, export, objects and documents: M2–M5.

Next: M1 after the M0 PR is merged.
