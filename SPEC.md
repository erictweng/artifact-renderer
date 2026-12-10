# Artifact Renderer — Spec (v1: the shared engine and documents)

Locked 2026-12-09 after 7 interview rounds (thread `1579987239046484049`). Marks: **Eric** = his answer,
**[agent]** = my call, he can override. The Tech Swipe part (director, 3-second test, R0–R5) is in
`docs/TECH-SWIPE.md` and runs as phase 2.

## Pitch & problem
In Eric's words, what we're building is:
1. "an engine/rendering system to build videos, motion, 2d and 3d models"
2. "an html documentation that looks nice for users to reference to learn better and understand with clarity"
3. "engaging where it grabs the users attention and entertaining where the user can play around with the
   documentation, for fun or for learning purposes"

So: a library of tested animation **formats** that render to video *and* play live with interaction, plus a way to
assemble them into **documents** (a page of short text with playable artifacts in it).

Why build it: existing explainer skills have the model write every page from scratch, and none ships reusable
formats that both render and play (`docs/research/PRIOR-ART.md`).

## Goals / Non-goals
Goals
1. One format file serves three uses: video (mp4 + poster), live in a web page, and a single self-contained HTML file.
2. Four interactions: scrub, hover or tap a part, drag to rotate 3D, change an input.
3. A document builds from a simple text file into one HTML page.
4. One finished document proves the whole chain.

Non-goals for v1
- No sound **[agent]**.
- No animation code written by a model at build time. Formats are written and tested once; models fill slots.
- No model calls when someone views a page.
- No detailed or CAD-accurate 3D models. Objects are simplified and labelled so.
- The Tech Swipe director, 3-second test and swipe learning (phase 2).
- No public repo yet.

## Users & permissions
- **Author:** Eric, with the agent. Writes storyboards and documents.
- **Viewer:** anyone who opens a document (portfolio visitors, Eric learning). Anonymous, no accounts, nothing stored.
- **Consumers of the repo:** the portfolio, Claude artifacts (via export), Tech Swipe (phase 2).

## Core flows
**A. Make one artifact**
1. Write `storyboard.json`: a format id and its slots.
2. `validate` checks it (see Edge cases).
3. `render` → mp4 + poster. `export` → one HTML file. Or embed it live with the player.

**B. Make a document**
1. The `artifact-doc` skill reads Eric's sources and drafts an outline: one line per section, with the point of
   the section and which format shows it. If no format fits a section, it says so and stops there.
2. Eric approves or edits the outline.
3. The skill writes the document file (text + artifact blocks, each block a storyboard).
4. `build` validates every block, then produces one scrolling HTML page, with a rendered video per artifact as fallback.
5. A headless browser checks each artifact on the page (script errors, overflow, interactions respond).

**C. View a document**
- Artifacts start when scrolled into view and pause when off screen; only one plays at a time **[agent]**.
- Each opens on its finished frame, then plays and loops.
- Hover or tap a part: it pauses and shows that part's detail. Leaving resumes.
- Reduced-motion setting, no WebGL, or a load failure: the finished frame is shown with a play button, backed by the video.

## Formats
A format is a HyperFrames composition we own: fixed timing, typed slots, drawn as a pure function of time.

Rules for every format
- Loop ≤ 8 s; opens on its finished frame for ~0.7 s and ends on it. The poster is that frame.
- Text ≥ 2.6% of canvas height: 25 px on the 1440×960 canvas. The build fails below it.
- Authored and rendered at 1440×960 (3:2), 30 fps **[agent]**. (Changed in M1 from "960×640 scaled 1.5×": the
  checker measures CSS sizes and ignored the scaling, so it could not enforce the floor.)
- Fonts are vendored with the format (open-licence), never system fonts, except the plain UI sans-serif.
- Third-party text is set as plain text, never as HTML.
- Interaction state is layered on top of the frame for time t and is off during renders, so a render never changes.

v1 formats
| Format | What it shows | Interactions |
|---|---|---|
| Terminal → Result (F2) | a command types, a log streams, the result appears | scrub, hover a line |
| 3D diagram from data (F13) | blocks and layers built from the slots | scrub, hover a part, rotate, inputs |
| Drawing (F12) | boxes, arrows, labels and highlights that draw themselves; skins: notepad, whiteboard, chalkboard | scrub, hover a part |
| Breakdown (F11) | a simplified object from the library comes apart, parts labelled | scrub, hover a part, rotate |

Interactions
- **Scrub and hover:** every format.
- **Rotate:** 3D formats only.
- **Inputs:** only where a format declares them (`id`, `min`, `max`, `step`, `default`). A change re-runs the
  format in place, without reloading it **[agent]** (the spike reloads; that is not good enough for v1).
- Touch: tap = hover, tap elsewhere = leave **[agent]**.

Object library (`objects/<id>.json`): data only, built from simple shapes (box, rounded box, cylinder, sphere, wedge,
tube, wheel). **Two levels (Eric, 2026-12-10):** up to 10 systems, each of which may open into up to 10 parts. Every
system and part has a label, one detail line, and the **sources that line was checked against**; an object carries the
date it was checked. The folder is the library and the memory: a file dropped in is usable with no other edit, and an
object that is already there is reused, not researched again.
First object: **Raspberry Pi** (Eric, 34a). First object made from a prompt: **Tesla Roadster (2008)**. Every breakdown
shows a "simplified model" caption.

## Data model
```
storyboard.json   { "format", "slots": { "<id>": {"value", "source"?} | {"value", "illustrative": true} }, "inputs"?: {...} }   (a skin is an enum slot)
format manifest   { "id", "duration", "slots": [{id, type, maxLength?, required}], "inputs": [{id, min, max, step, default}], "interactions": [...] }
object            { "id", "name", "caption" (must say "simplified"), "checked": "YYYY-MM-DD", "notes"?, "parts": [part] }   (at most 10)
part              { id, label, detail, sources: [http(s)...], at, explode, shapes: [...] | parts: [part without parts] }   (at most 10 inside a system)
document          a text file (`*.doc.md`): `# Title`, `## sections`, paragraphs, lists, and fenced `artifact <id>` blocks,
                  each containing a storyboard. Prose is escaped text (bold, code and http(s) links only), never HTML.
```
- Template defaults are blank; every required slot must be filled.
- `source` is required when a consumer demands provenance (Tech Swipe does). In hand-written documents the author
  is the source; made-up example values still carry `illustrative` and show a caption **[agent]**.
- Nothing is stored about viewers.

## Screens & states
- **Artifact:** loading (poster) → finished frame → playing → paused on hover (detail shown) → resumed. Error → poster + video.
- **Document page:** title, prose sections, artifacts in between. Works on a phone-width screen. Keyboard: space
  plays or pauses the focused artifact **[agent]**.
- **Export:** the same artifact in one HTML file, no network needed. It carries a picture of the finished frame instead of
  the video: with reduced motion it opens still and plays when asked; without WebGL a 3D export shows the picture **[agent]**.

## Edge cases & handling
| Case | Expected behaviour |
|---|---|
| Unknown format, unknown slot, missing required slot | `validate` fails with the slot named; nothing renders. |
| Slot over its max length | Rejected by our validator (HyperFrames 0.10.25 does not enforce it). |
| Loop over 8 s | Rejected. |
| Blank frames at the end of a clip | Our own check; fails the build. |
| HyperFrames `check` error (contrast, overflow) | Fails the build. Warnings are listed. |
| Lint errors from library internals (three.js) | Allowlisted per format. |
| Input outside min/max | Clamped. |
| Viewer drags or hovers during a render | Cannot happen: interaction is off unless the page turns it on. |
| No WebGL, reduced motion, script error | Poster + play button; plays the video. |
| Several artifacts on one page | Only the one in view plays; others hold their finished frame. |
| Document names a format or object that doesn't exist | Build fails and names it. The skill never improvises one. |
| Example value not from a source | Marked `illustrative`; an "illustrative" caption is shown. |
| Export opened with no network | Works; zero external requests. |
| Export too big or blocked inside a Claude artifact | Unknown until tested (M3). If blocked: report the limit, fall back to a lighter 2D-only export. |
| Player control bar covers the artifact's own caption | Formats keep a clear band at the bottom **[agent]**. |

## Integrations & limits
- **HyperFrames 0.10.25, pinned** (Apache-2.0): CLI for render and `check` only.
- **Live playback uses our own player**, `player/ar-artifact.js` (11 KB) **[agent]**. Changed in M2 from
  `@hyperframes/player`: that needed 1.1 MB per artifact (player 235 KB + runtime 849 KB) and an undocumented switch,
  only to run a clock our formats do not need. The page sends the time to the format; both paths call the same `setT(t)`.
- Run with telemetry, update checks and skill installs off. GSAP, three.js, rough.js and fonts are vendored.
- three.js adds about 550 KB (minified, measured on F13) to any page that uses a 3D format.
- Claude artifacts: Claude Code can publish an `.html` file from disk as an artifact (docs: code.claude.com/docs/en/artifacts,
  read 2026-12-09). Documented limits: 16 MiB, a strict CSP, inline script and style allowed, images and fonts as data
  URIs. The export uses only those, has no iframe and no video, and is 125-676 KB. Whether WebGL runs there is not
  documented and not verified until Eric publishes one.
- GSAP's licence restricts tools that compete with Webflow. Re-check before selling.

## Non-functional requirements
- Render: about 5 s per 8 s clip on the Mac mini (measured in the spike).
- A document page stays usable on a phone; artifacts load only when scrolled near **[agent]**.
- No analytics, no cookies, no network calls at view time.
- Repo `artifact-renderer`, private (Eric, 30a). Commits use Eric's noreply identity.

## MVP scope / v2 backlog
v1 = M0–M5 below. Phase 2 = Tech Swipe R0–R3 (its own spec). Backlog: more formats (pipeline, scoreboard,
then → now, lookbook, chart story), click-through document layout, a Claude skill for writing single artifacts,
more objects, detailed Blender models, sound, public repo.

## Milestones & acceptance criteria
One milestone at a time, each its own PR that Eric merges. No hard date.

| M | Deliverable | Done when |
|---|---|---|
| M0 | `artifact-renderer` repo: HyperFrames pinned and vendored, `validate`, `render`, blank-ending check; this thread's mockups and research moved in | One command turns the F13 storyboard into mp4 + poster. A test rejects each validator row in the edge-case table. Two renders are pixel-identical. |
| M1 | Formats: Terminal, 3D diagram, Drawing with 3 skins | Each renders ≤ 8 s, opens on its finished frame, passes `check` with no errors and meets the type floor. A sheet shows all five looks. |
| M2 | Live player and interactions | A mouse-driven browser test passes per format: scrub, hover → pause + detail, rotate (3D), input change in place (F13). Eric tries it on his phone over Tailscale. Reduced motion shows the fallback. |
| M3 | `export` to one HTML file | The file opens offline with zero network requests, and Eric confirms it runs inside a real Claude artifact (or we have the exact limit that blocks it). |
| M4 | Object library + Breakdown format, with the Raspberry Pi | The Pi comes apart with every part labelled, hover and rotate work, and the "simplified model" caption shows. |
| M5 | Documents: file format, `build`, the `artifact-doc` skill | Built (PR #6): a sample document with three artifacts builds into one page and passes the per-artifact browser check. **The first portfolio page was dropped by Eric on 2026-12-10** ("We don't have to work on portfolio page"). |
| M6 | Prompt → artifact: objects on demand, two levels, better shapes, sourced facts, the `artifact` skill | From the prompt "a model of the Tesla Roadster": an object file with every detail sourced passes the checker with no other file edited, renders in under 30 s, a system opens into its parts live (click, tap twice, back), and the skill says which format to use for objects and for systems. |

## Decisions log
- Engine: HyperFrames, our own formats on top — Eric (2d). Evidence in `docs/mockups/`.
- Own repo `artifact-renderer` — Eric (21a), replaces "inside tech-swipe" (1a). Private — Eric (30a).
- All four interactions — Eric (22a,b,c,d: "this is important that we have all these functions").
- Live in the page, video as fallback — Eric (23a).
- Portfolio storyboards hand-written, no model at view time — Eric (24a).
- Interaction spike first — Eric (25a). Passed 2026-12-09 (`docs/mockups/hyperframes-spike/live/`).
- Single-file export, tested in a real Claude artifact — Eric (26a).
- Which interactions per format — Eric (27a). Drawing format with three skins — Eric (28a).
- Simplified object library in code — Eric (29a), replaces the non-goal "no 3D models of real objects".
  First object Raspberry Pi — Eric (34a).
- Document = one scrolling page from a text file — Eric (31a). Written by a skill after outline approval, library
  formats only — Eric (32a).
- ~~First document is a portfolio project page — Eric (33a)~~ Dropped by Eric 2026-12-10: "the point is to be able to create
  any artifact on the whim when prompted". Target he gave: "a model of the tesla roadster … break down every single component
  within 30 seconds of rendering".
- Facts are looked up with sources each time and stored after verifying, for reuse — Eric (2026-12-10). Stored in `objects/`.
- Two levels, up to 10 systems each opening into up to 10 parts — Eric (2026-12-10).
- One prompt-to-artifact skill: objects → breakdown; systems → drawing or terminal first; 3D diagram only when asked — Eric (2026-12-10).
- Opening a system: click it, or tap it a second time; a back button returns **[agent]**.
- v1 = engine + one document; Tech Swipe second — Eric (35a).
- Length cap, finished-frame opening, type floor, plain-text rule: carried from rounds 2–4 — Eric (12a, 18a, 10a).
- Canvas size, in-place input re-run, one-at-a-time playback, touch mapping, clear bottom band — [agent].

## Open questions / parked
- How far "every single component" should go: two levels give at most 100 parts, and only parts with a sourced fact are added.
- What Claude's artifact sandbox allows (settled in M3).
- Whether text inside an artifact is big enough on a phone: 25 px on the canvas is about 7 px on a 390 px-wide
  phone (Eric judges this on his phone in M2). The hover detail is shown by the page at normal text size.
- Tech Swipe's Lookbook format and image rights (phase 2).

## Risks
1. **Scope.** v1 is now an engine, four formats, four interactions, an export, an object library and a document
   system. The milestones are ordered so each one ships something usable on its own.
2. **HyperFrames moves fast.** We depend on it for rendering and `check` only (pinned version); live pages do not load it.
3. **Claude artifact limits are unknown.** M3 may end with a lighter export than hoped.
4. **Simplified objects can look wrong.** Captioned as simplified; Eric approves each object.
5. **Documents built by a skill can drift from the sources.** Outline approval, and example values are labelled.
