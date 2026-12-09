# Status

**2026-12-09 — M1 built, PR waiting on Eric.** M0 merged (PR #1).

- Three formats: `terminal`, `diagram3d`, `drawing` (skins: notepad, whiteboard, chalkboard). Five example storyboards.
- Every example renders an 8 s loop that opens and ends on its finished frame, with 0 `check` errors and 0 warnings.
- 34 tests pass (`npm test`, about 2 minutes): 20 validator, 3 blank-ending, 11 end-to-end, including pixel-identical
  re-renders for one example per format and a failing clip that the check gate blocks.
- Text under 25 px and an empty first frame now fail the build.

Known gaps
- Terminal, title and chip text use the Mac's system sans-serif and monospace fonts; only the drawing fonts are vendored.
- The drawing layout is fixed: exactly three boxes in a row, one circled.
- Hover, rotate, scrub and inputs are not wired into the repo yet (the spike in `docs/mockups/` is the only live page). That is M2.
- Each clip dips to the background for about 0.4 s when the replay starts. Eric has not judged that yet.

Next: M2 (live player and interactions) after the M1 PR is merged.
