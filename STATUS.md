# Status

**2026-12-09 — M3 built, PR waiting on Eric.** M0–M2 merged (PRs #1–#3).

- `ar export <storyboard>` writes one HTML file: the format, the player, fonts and a fallback picture, all inline.
  Sizes: terminal 125 KB, drawing 312–347 KB, 3D diagram 676 KB.
- Each export opens from disk with the network off and makes no requests, and runs with hover, scrub, rotate and the
  input slider inside a sandboxed iframe under a strict Content-Security-Policy.
- 54 tests pass (`npm test`, about 100 s): 20 validator, 3 blank-ending, 11 render, 11 live, 9 export.

Not verified
- **Inside a real Claude artifact.** The strict-CSP test is our stand-in, not Claude's sandbox. Eric has to publish one.
  WebGL there is the open question; if it is blocked the 3D export shows its picture.
- M2's phone check is still open (nothing has run on a real phone or in Safari).

Known gaps
- An export has no video fallback (it would add 0.3–2 MB); it carries a picture of the finished frame instead.
- One artifact per exported file.
- Title, chip and terminal text still use the viewer's system fonts.

Next: M4 (object library + Breakdown format, Raspberry Pi) after the M3 PR is merged.
