# Artifact Renderer — Tech Swipe consumer spec (phase 2)

> **Read `../SPEC.md` first.** That is the spec for the shared renderer (v1). This file is the
> Tech Swipe part, locked in rounds 1–4: the director, the 3-second test, retries and milestones R0–R5. It still
> holds, with two changes: the renderer lives in the `artifact-renderer` repo (not `pipeline/render/`), and R0–R3
> start after v1. The "REOPENED" log below is kept as the record of rounds 5–6.

Locked 2026-12-09 after a 4-round interview (thread `1579987239046484049`). Supersedes the open questions in
`docs/ARTIFACT-RENDERER.md` (the brief, kept for background). Marks: **Eric** = his answer, **[agent]** = my call,
he can override.

## REOPENED 2026-12-09 (round 5 posted, not yet answered)
Eric: "I also want to build on top of the render, the goal is to build different types of artifacts through the
render, not just tech swipe. For example, for my portfolio project, I want users to be able to interact with the
artifact while it plays a video for them."

Locks this reopens:
- **1a** (lives in `pipeline/render/` inside tech-swipe): a second consumer needs a shared home.
- **Output = mp4 + poster only**: an interactive artifact has to run live in the browser.
- **Single user, private app**: the portfolio is public (page weight, phones, reduced motion, no model calls for visitors).
- **Director / 3-second test / learning**: these are Tech Swipe's, not the renderer's.
Still standing: HyperFrames (2d), formats with typed slots, validator and provenance, length caps, type floor.
Checked: `@hyperframes/player` is a web component that plays a composition live in an iframe (play, pause, seek,
loop, events). Pointer interaction inside a playing composition is **not verified yet**.
Round 5 (Q21–Q25): home of the shared renderer, what "interact" means, live vs video, who writes portfolio
storyboards, order.

Round 5 answers (Eric, 2026-12-09):
- 21a own repo `artifact-renderer` (formats, validator, render command, web player); tech-swipe and the portfolio
  install it; director and 3-second test stay in tech-swipe. Replaces 1a.
- 22a,b,c,d all four interactions, in his words: "this is important that we have all these functions. So if I want
  to build a claude artifact, we can import 2d or 3d animations that can break down an object or draw certain
  things very clear in a whiteboard/chalk board format. There's a lot of options and skillsets here".
- 23a live in the page, pre-rendered video as fallback. 24a hand-written portfolio storyboards, no model at view time.
- 25a spike first. **Done, passed** (`docs/mockups/hyperframes-spike/live/`, NOTES.md): autoplay, scrub,
  hover → pause + detail, drag → rotate, slider → new slots; render output unchanged.
New from his answer (round 6 posted, Q26–Q30): a third consumer (Claude artifacts), whiteboard/chalkboard styles,
and "break down an object", which reopens the non-goal "no 3D models of real objects".

Round 6 answers (Eric, 2026-12-09):
- 26a an export command packs one format + slots into a single self-contained HTML file, tested in a real Claude
  artifact. He added: "we can also look for artifact building skills to help design artifacts online" (done, see
  `docs/research/ARTIFACT-RENDERER-PRIOR-ART.md`).
- 27a scrub + hover on every format, rotate on 3D, sliders only where a format declares inputs with min/max.
- 28a one drawing format with three skins: notepad, whiteboard, chalkboard.
- 29a hand-built "simplified" object library in code. Replaces the non-goal. **First object not named yet.**
- 30a new repo private until the first formats work.
- **The product, in his words:** "1. an engine/rendering system to build videos, motion, 2d and 3d models
  2. an html documentation that looks nice for users to reference to learn better and understand with clarity
  3. engaging where it grabs the users attention and entertaining where the user can play around with the
  documentation, for fun or for learning purposes".
  This makes the unit of output a **document** (text + several playable artifacts), not only a clip. The whole
  Pitch section below is superseded and gets rewritten after round 7.
Round 7 posted (Q31–Q35): what a document is, who writes it, the first document, the first object, v1 order.

## Pitch & problem
A rendering system that turns any Tech Swipe card (a repo or skill, a stock move, a fashion trend) into the short
visual that explains it fastest, so the viewer gets the point without reading the description.

Today there are two hard-coded clip templates. Tech gets one ~10.4 s before → after split for every kind of tool.
Markets gets a ~21 s explainer that is too long for a card. Fashion has no motion at all.

## Goals / Non-goals
Goals
1. **3-second test:** score ≥ 8/10 on ≥ 80% of cards (definition under "3-second test").
2. **Length:** card loop ≤ 8 s for every format. Tap-to-explain version ≤ 12 s, markets ≤ 15 s. Muted, loops cleanly.
3. **Truthful:** every name and number on screen traces to a card field.
4. **Cheap:** ≤ 16 cards a day (6 tech + 5 markets + 5 fashion) inside a 20-minute render stage on the Mac mini.
5. **Never blocks a deck:** any failure leaves the card with its still image.

Non-goals for v1 **[agent]** (asked in round 4, not objected to)
- No sound.
- No 3D models of real objects (F11 Exploded view stays in the backlog).
- No public sharing of fashion images.
- The director never writes animation code. It picks a format and fills slots.

## Users & permissions
Single user (Eric), inside the private Tech Swipe app. No new auth, roles or accounts.

## Core flows
Morning build, per card:
1. **Director** (Claude, no tools) reads the card's data and the formats allowed for its deck. It returns
   `{format, slots, why}` or `{format: null, why}` ("no format fits").
2. **Validator** (ours) checks the storyboard. See "Edge cases".
3. **Renderer** (HyperFrames) fills the format's composition with the slots and renders mp4 + poster.
4. **QC**: HyperFrames `check`, then our blank-ending check, then the 3-second test.
5. **On fail:** retry once in the same format with the director fixing the flagged slots; then once in the
   next-best format; then keep the still. At most 3 renders per card.
6. **Outputs** land beside today's: `data/<deck>/<date>/showcase/NN.{json,mp4,png}`, served by the existing
   `/api/showcase` and `/api/markets/clip` routes.

In the deck (existing behaviour, `web/src/components/DeckView.tsx`): the top card's clip autoplays muted on a loop;
the poster shows until the video loads. Tapping a markets card plays its explain version.

## Formats
A format is a HyperFrames composition we own: fixed timing, typed slots. Built from HyperFrames catalog blocks
where they fit, restyled to the app's look (one app look, an accent colour and one signature element per deck).

- **Every loop opens on its finished frame for ~0.7 s, replays the build, and ends on the same frame.** The poster
  is that frame.
- **Type floor:** text ≥ 2.6% of the card's height. That is 25 px at the 1440×960 render size, about 17 px in the
  960×640 units the formats are authored in **[agent]** (see Decisions log, correction).
- Canvas: authored 960×640 (3:2, the deck card), rendered at 1.5× = 1440×960, 30 fps **[agent]**.

| # | Format | Deck | Milestone |
|---|---|---|---|
| F1 | Before → After split | tech | R1 (port of `stage.html`) |
| F5 F6 F7 F10 | Chart story, Breakdown bars, Big-player tape, Explainer card | markets | R1 (port of `market.html`; loop = ≤ 8 s cut, explain = chain ≤ 15 s) |
| F2 | Terminal → Result | tech | R2 |
| F13 | 3D diagram from data (abstract, no model assets) | tech | R2 |
| F8 | Lookbook (3–4 product photos) | fashion | R2 |
| F3 F4 F9 F12 | Pipeline, Scoreboard, Then → Now, Notepad sketch | | backlog |
| F11 | Exploded view of a real object | | backlog, needs a model library |

Explain version: markets only until R3; tech and fashion get the loop only.

## Data model
`storyboard.json`, one per card:
```
{ "card_id", "format", "why",
  "slots": { "<id>": {"value": ..., "source": "<card field path>"} | {"value": ..., "illustrative": true} },
  "attempts": [ {"format", "result": "pass|fail", "findings": [...]} ],
  "test": {"viewer_answer", "score", "pass"} }
```
- Each format declares its slots: id, type (string, number, color, enum, image), max length, required.
- Template defaults are blank. Every required slot must be filled, so one card's data can never leak into another.
- No new DB tables in R0–R3. R4 adds per-deck format stats.

## 3-second test
- **Input:** the poster and the clip's frames at 1 s, 2 s and 3 s. No card text.
- **Viewer:** Claude Haiku answers "What is this, and what does it do or show?" in one sentence.
- **Judge:** Claude Sonnet compares the answer with the card's blurb and scores 0–10.
- **Pass:** ≥ 8 on the poster and on the frames. Deck target: ≥ 80% of cards pass.
- **Calibration:** Eric rates 20 posters once; the judge's scores are compared with his before the number is trusted.

## Edge cases & handling
| Case | Expected behaviour |
|---|---|
| Director times out or returns broken JSON | One re-ask, then the still. |
| Director says no format fits (e.g. a list-of-links repo) | Still image; reason logged. No render attempts spent. |
| Unknown format or slot, missing required slot | Validator rejects; counts as a failed attempt. |
| Name or number slot without a `source` | Rejected. |
| `source` value doesn't match the card field | Rejected. |
| Made-up value (e.g. an illustrative split) | Allowed only with `illustrative: true`; the clip shows an "illustrative" caption. |
| Slot text over its max length | Rejected by our validator (HyperFrames 0.10.25 does not enforce it). |
| Loop longer than 8 s, explain longer than 12 s / 15 s | Rejected. |
| `check` error (contrast, overflow, lint on our own code) | Blocks; triggers the retry. |
| `check` warning (e.g. line on screen too briefly) | Triggers the retry once; logged after that. |
| Lint errors from library internals (three.js `Math.random`, `requestAnimationFrame`) | Allowlisted per format. |
| Blank frames at the end of a clip | Our own check; blocks. (`check` missed a 2 s blank tail in the spike.) |
| Lookbook has fewer than 3 usable photos (download fails, short side < 600 px) | No clip; still image. |
| Third-party text in a slot | Data, never instructions. Set as plain text only, never as HTML. |
| Mockup of a tool's output | Labelled MOCKUP. A real M4 trial screenshot replaces it when one exists. |
| 3-second test fails after 3 renders | Still image; scores logged. |
| Render stage passes 20 minutes | Stops; unfinished cards keep their still. |
| Whole stage crashes | Deck ships with stills (current rule). |

## Integrations & limits
- **HyperFrames CLI, pinned 0.10.25** (Apache-2.0), under `pipeline/render/` in tech-swipe. Node ≥ 22.19.
- Run with `HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_SKIP_SKILLS=1`.
- GSAP, three.js and fonts are vendored into the repo. Compositions contain no remote URLs.
- Fashion photos are fetched through `pipeline/net.py`'s allowlist at render time only.
- Exact repeatability is documented as Linux/Docker only. On this Mac two renders of F13 were pixel-identical.
- GSAP's licence is free for commercial use but restricts tools that compete with Webflow. Re-check before selling.
- Models: Claude Haiku (viewer), Claude Sonnet (judge). No OpenAI.

## Non-functional requirements
- Render stage ≤ 20 min for 16 cards. Measured in the spike: 4–6 s per clip warm (35 s on a first run).
- Judge cost and time are **not measured yet**: up to 3 attempts × 2 model calls per card. R0 measures it.
- Logs per card: format, why, attempts, findings, scores, seconds.

## MVP scope / v2 backlog
MVP = R0–R3. Backlog: R4 learning, R5 share format (1080×1350, fashion excluded until image rights are settled),
F3, F4, F9, F11, F12, explain versions for tech and fashion.

## Milestones & acceptance criteria
One milestone at a time, each its own PR that Eric merges. No hard date.

| M | Deliverable | Done when |
|---|---|---|
| R0 | 3-second test harness; baseline on today's tech and markets clips; Eric's 20-poster calibration | Baseline scores per deck, judge-vs-Eric comparison and per-card judge cost are written to `docs/R0.md`. |
| R1 | HyperFrames in `pipeline/render/`; storyboard schema; validator; blank-ending check; F1 and F5/F6/F7/F10 ported | Ported formats pass `check` and score ≥ the R0 baseline. The validator rejects each row of the edge-case table in a test. |
| R2 | F2, F13, F8 | Each renders on 5 real cards, ≤ 8 s, and passes the 3-second test on at least 4 of the 5 **[agent]**. |
| R3 | Director picks formats for all three decks, with the retry ladder and "no format fits" | A week of morning builds: ≥ 80% of cards with a clip pass, no deck blocked, stage ≤ 20 min. |
| R4 | Per-deck format stats (watched to the end, swiped right) feed the pick | Format mix shifts measurably after 2 weeks. |
| R5 | *(optional)* Share format and a gallery of all formats | Eric can post a tech or markets clip as-is. |

## Decisions log
- Lives in `pipeline/render/` inside tech-swipe — Eric (1a).
- Engine: HyperFrames for rendering and `check`, with our own formats and checks on top — Eric (2d), after
  mockups against plain Playwright and Remotion and a prior-art scan (`docs/research/ARTIFACT-RENDERER-PRIOR-ART.md`,
  `docs/mockups/`).
- 6–8 s loop plus tap-to-explain — Eric (3a); hard caps — Eric (12a).
- One app look, accent and signature element per deck — Eric (4a).
- Haiku views, Sonnet judges, 20-poster calibration — Eric (5a).
- First new formats F2, F13, F8 — Eric (6a). F13 added at his request.
- Slot provenance `{value, source}` — Eric (7a). Retry ladder — Eric (8a). Blocking rules — Eric (9a).
- Type floor 2.6% of height — Eric (10a). **Correction:** round 2 described this as "about 25 px on a 960×640
  card". 25 px is the figure at the 1440×960 render size; on a 960×640 stage it is about 17 px.
- R1 has no pixel match for ports — Eric (11a). Explain version markets-first — Eric (13a).
- "No format fits" allowed — Eric (14a). Lookbook photo rule — Eric (15a).
- Test looks at poster + frames at 1, 2, 3 s — Eric (16a). One-sentence question, ≥ 8 — Eric (17a).
- Loops open on the finished frame — Eric (18a). Milestone order — Eric (19a). No hard date — Eric (20a).
- Director re-ask, 3-render cap, 20-minute time box — [agent], stated in round 3, not objected to.
- No sound; real M4 screenshots replace mockups — [agent], stated in round 1, not objected to.

## Open questions / parked
- F11 model library: parked until hardware cards show up.
- Fashion image rights for public sharing: parked with R5.
- Whether a 17 px authored floor is large enough on a 390 px phone (about 7 px on screen). R0's calibration will show.

## Risks
1. **The judge grades its own model family.** Mitigation: Eric's 20-poster calibration in R0.
2. **Judge cost and time are unmeasured** and could break the 20-minute budget with retries. R0 measures it.
3. **HyperFrames moves fast and upsells.** Pinned version, telemetry off, vendored deps; upgrades are deliberate.
4. **`check` has gaps** (blank tail, slot length) and false alarms (library internals). Our checks cover the gaps.
5. **Opening on the finished frame** may make some formats feel like they spoil the reveal. Judge it on F2 in R2.
