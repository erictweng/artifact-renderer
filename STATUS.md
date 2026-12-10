# Status

**2026-12-09 — M5 document system built, PR waiting on Eric. The first portfolio page is not started.**
M0–M4 merged (PRs #1–#5).

- Documents: a text file of prose and artifact blocks. `ar doc <file>` checks every block, renders each artifact,
  writes one scrolling page, then tries the page in a browser at desktop and phone width.
- `skills/artifact-doc/SKILL.md`: the skill that drafts an outline, waits for approval, then writes and builds a
  document from library formats only. It is in the repo; it is not installed into any agent yet.
- Sample document `examples/docs/pi-weather-station.doc.md` (drawing, Pi breakdown, terminal) builds and passes the
  page check.
- Keyboard: tab to an artifact, space plays or pauses it.
- 77 tests pass (`npm test`, about 3.5 minutes): 20 validator, 11 objects, 3 blank-ending, 12 render, 12 live,
  11 export, 8 documents.

Not done
- **The first document** (a portfolio project page with at least three artifacts). Blocked on Eric naming the
  project and its sources. M5's acceptance is not met until that page exists and Eric approves it.
- The `artifact-doc` skill has never been run end to end by an agent; the sample document was written by hand.

Not verified
- Nothing has run on a real phone or in Safari (open since M2). The page check uses Chromium's phone emulation.
- No export has been run inside a real Claude artifact (open since M3).

Known gaps
- Text inside an artifact is about 7 px tall on a 390 px-wide phone; the prose and hover details are normal size.
- A document is a page plus one folder per artifact, not a single file.
- Prose supports paragraphs, `##` headings, lists, bold, code and links. No images or tables.
- The Pi model is boxes only; after a big rotation a leader line can pass over another part.
- Adding an object means three edits (the JSON file, `objects/index.js`, the format's `object` options). A test fails if they disagree.

Next: Eric names the portfolio project → outline → first page.
