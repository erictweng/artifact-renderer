# Status

**2026-12-09 — M2 built, PR waiting on Eric.** M0 and M1 merged (PRs #1, #2).

- `ar live <storyboards> --out dir` builds an embeddable live version of each storyboard (plus its video and poster)
  and a test page. `<ar-artifact>` (`player/ar-artifact.js`, 11 KB, no dependencies) plays them.
- Works in the browser tests: plays by itself, scrub bar, hover or tap a part → pause + detail, drag to rotate (3D),
  input slider rebuilds in place (3D), only the artifact most in view plays, and three fallbacks to poster + video
  (reduced motion, no WebGL, load failure).
- 45 tests pass (`npm test`, about 100 s): 20 validator, 3 blank-ending, 11 render, 11 live.

Known gaps
- Not tried on a real phone yet. The touch tests run in desktop Chromium pretending to be a phone; Safari on iOS is untested.
- Text inside an artifact is about 7 px tall on a 390 px-wide phone. The hover detail is page text, so that part is readable.
- The OpenCLI example has no hover details of its own, so hovering a line repeats the line.
- Rotation has no reset button.
- Title, chip and terminal text still use the Mac's system fonts.

Next: M3 (single-file export, tested in a real Claude artifact) after the M2 PR is merged.
