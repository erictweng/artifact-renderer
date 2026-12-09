# Status

**2026-12-09 — M4 built, PR waiting on Eric.** M0–M3 merged (PRs #1–#4).

- Object library in `objects/`: an object is a JSON file of named parts made from boxes and cylinders. First object:
  Raspberry Pi 4 Model B, 8 parts.
- `breakdown` format: the object comes apart, each part gets a label and leader line, and the object's "simplified
  model" caption is always shown. Hover a part for its detail; drag to rotate. Works as video, live and export.
- 69 tests pass (`npm test`, about 3 minutes): 20 validator, 11 objects, 3 blank-ending, 12 render, 12 live, 11 export.

Not verified
- **Eric has not approved the Pi's look or the part details** (the spec makes that his call for every object).
- Part facts were checked against the official Pi 4 spec page; part sizes and positions were not (they are estimates).
- M3: no export has been run inside a real Claude artifact. M2: nothing has run on a real phone.

Known gaps
- The model is boxes only: no rounded ports, no silkscreen, no camera/display connectors, audio jack or Wi-Fi module.
- Label columns are fixed; after a big rotation a leader line can pass over another part.
- Adding an object means three edits (the JSON file, `objects/index.js`, the format's `object` options). A test fails if they disagree.

Next: M5 (documents, the `artifact-doc` skill, first portfolio page). Needs Eric to name the portfolio project.
