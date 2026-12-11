---
name: artifact
description: Use when asked for an artifact of a thing or a system. Look up, build, render.
---

# artifact: prompt in, artifact out

Someone names a thing ("a model of the Tesla Roadster") or a system ("how my job-hunt pipeline works"). You return a
rendered artifact from `~/projects/artifact-renderer`: a clip, a poster, and on request a live page or a single HTML
file. You pick a format and fill data. You never write animation code, HTML, CSS or JavaScript.

## 1. Pick the format
| The prompt is about | Format | Notes |
|---|---|---|
| A physical object and what is inside it | `breakdown` | Needs an object in the library. Go to section 2. |
| How a real system or pipeline works (more than 3 steps, forks, loops) | `flow` | The default for systems. Needs a system in the library. Go to section 3. Skins: whiteboard, notepad, chalkboard, terminal. |
| One idea in three steps | `drawing` | Three boxes, one circled. Good for "how X works" in one breath. |
| A command, a tool, or "run X and get Y" | `terminal` | Use when there is a real command and a real result. |
| The user says "3D diagram" | `diagram3d` | Only when asked for. |

`node bin/ar.mjs formats --json` lists every format with its slots and limits, every object and every system. That list is all
there is. If nothing fits, say `NO FORMAT FITS: <what it would need>` and stop. Do not bend a format.

## 2. Objects: reuse first, then draft; checked and scored before anything is stored
The folder `objects/` is the library, and it only ever holds checked objects. `formats --json` shows each with its date.
- **It is there:** use it. Do not research it again.
- **It is not there (the default):** draft it and show it; the fact check is queued by itself:
  ```bash
  node bin/ar.mjs draft "<the thing>"      # ~20-45 s: one model call, on screen at out/live/draft/<id>/
  ```
  The draft is written from the model's memory, kept in `pending/<id>/` (never `objects/`), and its caption says the
  facts are unchecked. Say so when you show it. A worker then sources every line and writes, per line, the page and
  the words copied from it; `ar` opens every page itself and scores it. **80% or more with no line under 50%: it goes
  into the library. Anything else is held for a person** (`ar review`, or the studio's Review page). Never put a
  held object in the library yourself; tell Eric it is waiting and why (`ar review` prints the weak lines).
- **Someone wants to watch it being drawn:** send them the studio (Tailscale port 4593): the first system shows in
  ~5 s, and the page then shows the check's progress and result. Same rules as above.
- **You are building it fully by hand:** write `pending/<id>/checked.json` and `pending/<id>/facts.json` (the format
  is in `src/factcheck.mjs` `checkPrompt`), then `node bin/ar.mjs grade <id> --dry` to see the score and
  `node bin/ar.mjs grade <id>` to settle it. Do not write to `objects/` directly.

### Look up
1. Find the facts in sources you can open: the maker's manual or spec page first, then a detailed write-up, then an
   encyclopedia. Search snippets are not enough for a number; open the page.
2. Write down, per system: what it is, one fact worth reading, and the address it came from.
3. A claim with no source does not go in. Drop the claim, or drop the part. Never fill a gap from memory.

### Break it down (two levels)
- Up to **10 systems** at the top. A system may open into up to **10 parts** of its own. No third level.
- Pick systems a viewer would name. Open a system only when you have sourced facts about what is inside it.
- Every system and every part needs: `id`, `label` (22 characters), `detail` (90 characters, one sourced fact),
  `sources` (addresses), `at`, `explode`, and either `shapes` or `parts`.

### Write the object (into `pending/<id>/checked.json`; it reaches `objects/<id>.json` only through the grade)
Copy the shape of `objects/tesla-roadster.json`. Required at the top: `id` (same as the file name), `name`,
`caption` (80 characters, must contain "simplified"), `checked` (today, YYYY-MM-DD), `parts`. Put what you could
not check in `notes`; sizes and positions of inner parts are almost always in that list.

Shapes (sizes in any one real unit; the view scales itself):
- `box: [w, h, d]`, optional `round: r` · `cylinder: [r, h]` (axis up) · `sphere: [r]`
- `wedge: [w, h, d]` (full height at -x, nothing at +x) · `tube: [outer r, inner r, length]` (hollow, axis up)
- `wheel: [r, width]` (upright, axle along z, tyre and rim)
- `extrude: {points: [[x, y], ...], depth, bevel?}`: a side outline given depth along z. Use it for car bodies,
  seats, wings, doors: anything recognisable by its silhouette. Cut wheel arches into the lower edge.
- `lathe: [[radius, y], ...]`: a half cross-section spun around y. Use it for motor housings, nozzles,
  tanks, rims, bolts, anything round with a changing profile.
- on any shape: `color` (#rrggbb, required), `at`, `rotate` (degrees x, y, z), `repeat: {count, step}`,
  `opacity`, `metal`, `rough`, `finish` (paint, metal, brushed, chrome, glass, rubber, carbon, plastic),
  `edges: true` (dark panel lines along sharp edges)

Detail comes from two things: the right silhouette (extrude/lathe), and many small pieces made with `repeat`
(fins, cells, laminations, bolts). Keep it to what a viewer can see at 1440×960; a piece under ~1% of the
object's length disappears. If the outline is drawn by eye, say so in `notes`.

Space: x is the object's length, y is up, z is its width. A part's `at` is in the object; a part inside a system
is placed relative to that system. `explode` is how far it travels when things come apart.

### Check, render, look, fix
```bash
node bin/ar.mjs object <id>                      # every problem, by part
node bin/ar.mjs render <storyboard.json>         # about 10 s; writes out/<name>.mp4 and .png
```
Storyboard: `{"format":"breakdown","slots":{"object":{"value":"<id>"},"title":{"value":"..."}}}`. Add
`"focus":{"value":"<system id>"}` for a clip of one system opened up.

The render measures how much of each part shows when apart and prints `⚠ part_hidden: "<part>" is only N%
visible; "<other>" hides it`. Fix that first: change the `explode` of one of those two. Do not write your own
projection script; the warning already did it.

**Open the poster and look at it.** Fix what you see by changing `explode` and `at` only, at most two rounds:
- A part hidden behind another: on screen, +x goes right, +z comes toward the viewer and left, y goes up.
- Everything tiny: one part travels too far and the view shrank to fit it. Pull it in.
- A leader line crossing a part: move that part, not the label.

## 3. Systems: `flow` first (also drawing and terminal)
Facts come from what the user points at (a repo, a README, notes) or says in the prompt. Read it before writing.

### Reuse first
Reusing is the fast path (a cold run took about a minute): verify, render the existing storyboard, report.
`systems/<id>.json` is the library and the memory, like `objects/`. If the system is there, run
`node bin/ar.mjs system <id> --verify`: it says whether its repo has moved since it was read. Moved: re-read the
files it cites and update the steps that changed, then the commit and the date.

### Read the system
- For one of the user's repos: its README, the entry points, the scheduled jobs, the main modules' top comments.
  Write down per step: what happens, who or what runs it (Eric, cron, an LLM, code), and the files that show it.
- A step you cannot point at a file or a page for does not go in.

### Write `systems/<id>.json`
- `id`, `name`, `caption` (must say "simplified"; keep it under about 55 characters so it fits on one line),
  `checked` (date), `repo: {name, path, commit}` for a repo (the short sha you read), `notes` (what was left out).
- Up to **10 steps**. A step may open into up to **10 steps** of its own (`steps`). No third level.
- Each step: `id`, `label` (22), `note` (30, shown under the label), `who` (14, shown as a tab on the box),
  `detail` (110, hover), `sources` (paths inside the repo like `zoro/ingest.py` or `zoro/ingest.py#L10-L40`, or
  http(s) pages), `to` (the step ids it leads to; `{ "id", "label" }` for a word on the arrow, 12 characters).
- An arrow to an earlier step is a loop; it is drawn under the row. Arrows only join steps on the same level.
- Layout is automatic: 1-5 columns is one row, 6-10 wrap into two. A column holds 3 steps in one row, 2 in two.
  `ar system <id>` says when it does not fit; group steps, or move detail into a step that opens.
- Crowded levels have small boxes: keep notes to about 16 characters there, `who` to one or two words.

### Check, render, look, fix
```bash
node bin/ar.mjs system <id> --verify           # limits, sources, and every repo path exists at the commit
node bin/ar.mjs render examples/<name>.storyboard.json
```
A storyboard: `{"format":"flow","slots":{"system":{"value":"<id>"},"skin":{"value":"whiteboard"},"title":{"value":"..."},
"highlight":{"value":"<step id>"},"highlight_label":{"value":"why"}}}`. Add `"focus"` to show the inside of a step.
The render measures every box first and stops with `text_does_not_fit` naming the step: shorten that step's text.
`ar system <id>` also says when boxes would be too small to hold text. Words on arrows between neighbouring
columns widen every gap on that level; on a crowded level (5 columns, or a fork) leave fork arrows unlabelled and
let the step names say it.
Look at the poster: arrows that cross a box, a label far from its line. Two fix rounds at most.

### The smaller formats
- Give a slot `"source": "<file or address>"` when you can. Anything made up to show the idea carries
  `"illustrative": true`, and the caption slot must then say so.
- `drawing` is exactly three boxes in a row with one circled: one idea in one breath, not a whole system.
- Fill the `*_detail` slots with something the picture does not already say.

## 4. Deliver
- Always: the clip and the poster.
- A live page (hover, rotate, open a system): `node bin/ar.mjs live <storyboard...> --out <dir>`.
- One self-contained file: `node bin/ar.mjs export <storyboard>`.
- Report in plain words: what it shows, the sources, what was **not** checked, and how long the render took.
- A new object goes on a branch with a small PR. Run `node --test test/objects.test.mjs` first. Never merge it yourself.

## Never
- Never state a number, name or claim that is not in a source you opened.
- Never remove or reword the "simplified" caption to sound more certain.
- Never write code into an object, storyboard or document.
- Never keep going after two failed fix rounds. Send the best frame and say what is wrong with it.
