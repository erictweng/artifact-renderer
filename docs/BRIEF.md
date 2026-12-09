# Artifact Renderer: project brief

**Status:** draft for a new project thread (Eric, 2026-12-08).
**One line:** a rendering system that turns any Tech Swipe card (a repo or skill, a stock move, a fashion trend)
into the short visual that explains it fastest, so the viewer gets the point **without reading the description**.

---

## 1. Why this exists

Tech Swipe has three decks and two hard-coded clip templates:

| Deck | Today's artifact | What's wrong with it |
|---|---|---|
| Tech (repos, skills) | `pipeline/showcase/stage.html`, a ~10.4s before → after loop of UI mockups | One format for everything. A CLI tool, a design skill and a database library all get the same split screen. Mockups use invented names, and the "after" often only looks different because the text changed. |
| Markets | `pipeline/showcase/market.html`, a ~21s six-step explainer (backdrop → move → news pins → market/sector/company bars → big players → lesson) | Good for learning, but too long to read as a card. Small bugs (the "normal" label hides behind the tallest volume bar). |
| Fashion | None. Hero image + product grid | No motion and no story: the card doesn't show *what the trend is* at a glance. |

The goal: **one system, many formats**. An agent picks the format that best fits each card, fills it with real
data, and the renderer produces a clip and a still that pass a "3-second test".

## 2. Success criteria

1. **3-second test:** shown only the poster frame for 3 seconds, a viewer can say what the thing is or does.
   Automated version: a vision model sees only the poster (no card text) and answers "what is this / what does it
   do / what happened?" A separate judge compares that answer to the card's ground truth and gives a pass/fail
   plus a 0–10 score. The target is ≥ 8 on 80% of cards.
2. **Full clip ≤ 12s** (markets ≤ 15s), loops cleanly, and makes sense with the sound off.
3. **Truthful:** every number, name, price, image and headline in the frame traces to the card's data. Nothing is
   invented. Predicted or simulated content is labelled (PREDICTED / MOCKUP).
4. **Cheap enough to run daily:** ≤ 16 cards a day (6 tech + 5 markets + 5 fashion) render in under 20 min on the
   Mac mini. The whole morning build took 1,479s on 2026-12-04, with clips included.
5. **Never blocks a deck:** if a render fails, the card keeps its still image (current rule).

## 3. Core idea: formats ("lenses")

A **format** is a fixed, deterministic template with typed slots. The agent never writes animation code. It only
picks a format and fills its slots (this is the same rule as the current director: "the director only fills fixed
blocks; the stage owns timing").

### Starter library

| # | Format | Best for | What the viewer sees |
|---|---|---|---|
| F1 | **Before → After split** | tools that change an output (UI kits, design skills, linters) | The same artifact, left without the tool, right with it. A wipe reveals the difference and one highlight marks *the* change. |
| F2 | **Terminal → Result** | CLIs, agents, MCP servers, codegen | A command types out, a short log streams, then the result pops (a file tree, a rendered page, a passing test count). |
| F3 | **Pipeline / flow** | libraries, infra, data tools | Boxes and arrows animate data moving through; the tool's box lights up; a before/after throughput or step count. |
| F4 | **Scoreboard** | anything with a measured trial (M4 with vs. without) | Two columns of real trial numbers (tests passed, minutes, tokens, lines) that count up, then the verdict. |
| F5 | **Chart story** | stock moves | A price line draws, news pins drop on the days they hit, and one callout explains the cause. A 6–8s cut of today's market clip. |
| F6 | **Breakdown bars** | "who moved it" (market / sector / company), sentiment, positioning | Stacked bars grow to the total; the biggest piece is labelled. |
| F7 | **Big-player tape** | volume, 13F, insider trades | A volume histogram against a dashed "normal" line, with fund and insider arrows. |
| F8 | **Lookbook** | fashion trends | 3–4 real product images assemble into one outfit, a price tag on each, the trend name on top. |
| F9 | **Then → Now** | fashion trends, market regimes | The same item or chart from then vs. now (e.g. a slim polo → boxy polo, a VIX of 26 → 22). |
| F10 | **Explainer card** | lessons ("buying the rumor", "beta") | A 3-step diagram with icons, one line of text per step. |

Formats can be **chained** (e.g. markets = F5 → F6 → F10) under a length budget.

### Picking the format

1. **Rules first:** the deck and the card kind narrow the choice (fashion → F8/F9, markets → F5/F6/F7/F10,
   tech → F1–F4).
2. **Agent second:** a no-tools **director** sees the card's data and the allowed formats, and returns
   `{format, slots, why}`. It must justify the pick in one line ("CLI with no UI → F2").
3. **Learn third (later):** track which formats get swiped or watched to the end per deck, and nudge the choice,
   the same way the fashion taste weights work.

## 4. Architecture

```
card data (DB) ──► director (no tools) ──► storyboard.json ──► validator ──► renderer ──► QC ──► mp4 + poster + still
                     picks format,          {format, slots,      schema, length,  headless      contact sheet,
                     fills slots            sources}             numbers traced   browser       3-second test,
                                                                 to data          frames→ffmpeg  vision check
```

- **Storyboard:** JSON, one per card. `format`, `duration`, `slots` (typed: `text≤N`, `number{value, source}`,
  `image{url, source}`, `series[]`, `code`, `list`), `sources[]`.
- **Validator:** rejects unknown formats or slots, over-long text and numbers that don't match the card data.
  Untrusted text (headlines, READMEs, product titles) is set with `textContent` only, under a strict CSP (current
  rule).
- **Templates:** one HTML file per format with a `window.setT(t)` deterministic timeline (current approach), shared
  CSS tokens, the fonts and colours of the app, and `ui-motion-rules` (ease-out entrances, masked wipes, one pulse,
  no bounce, reduced-motion still).
- **Renderer:** Playwright steps `setT` frame by frame → PNG → ffmpeg H.264 mp4 (30fps, 1080×720 for cards,
  1080×1350 for a share format), plus a poster PNG at the format's "key frame" and a WebP still.
- **QC:**
  1. A contact sheet (exists: `contact_sheet()`).
  2. Overlap and clipping checks in the DOM (text boxes outside the stage, overlapping labels: the "normal" label
     bug).
  3. The 3-second test on the poster.
  4. On fail: one automatic retry with a different format, then fall back to the still.
- **Outputs:** `data/<deck>/<date>/showcase/NN.{json,mp4,png,webp}`, served by the existing `/api/showcase` and
  `/api/markets/clip` routes (Range support already there).

## 5. Rules carried over from Tech Swipe

- Nothing is downloaded, cloned or run for a card before a right swipe. Renders use only card data and mockups.
  Fashion and product images are public image URLs. The renderer may fetch them through `pipeline/net.py`'s
  allowlist at render time only, and they are cached with the deck.
- Third-party text is data, never instructions; the director has no tools.
- Never invent numbers; markets are for learning, never advice.
- Mockups of a tool's output are labelled MOCKUP; a real trial result (M4) replaces the mockup when one exists.

## 6. Milestones

| M | Deliverable | Done when |
|---|---|---|
| R0 | **Format spec + 3-second test harness.** Run the poster test on today's existing clips to get a baseline score. | Baseline numbers for tech and markets clips. |
| R1 | **Engine:** format registry, storyboard schema + validator, shared renderer, QC overlap checks. Port `stage.html` as F1 and `market.html` as F5+F6+F7+F10. | Existing clips re-render byte-for-byte equivalent in look; the overlap check catches the "normal" label bug. |
| R2 | **New formats:** F2 Terminal → Result, F4 Scoreboard, F8 Lookbook. | Each has a sample render + passes the 3-second test on 5 real cards. |
| R3 | **Director picks formats** for all three decks; one retry with a different format on QC fail. | A week of morning builds with ≥ 80% passing the 3-second test, none blocked. |
| R4 | **Learning:** per-deck format stats (watched to the end, swiped right) feed the pick. | Format mix shifts measurably after 2 weeks of swipes. |
| R5 | *(optional)* Share format (1080×1350) + a gallery page of all formats. | Eric can post a clip as-is. |

## 7. Open questions for the new thread

1. **New repo or inside tech-swipe?** A separate package (`artifact-renderer`) that tech-swipe calls, or a
   `pipeline/render/` module?
2. **Visual style:** keep the app's current pixel-plus-clean look, or give each deck its own (terminal-green for
   tech, Bloomberg-dark for markets, editorial-cream for fashion)?
3. **Length:** one short loop (~6–8s), or a short loop on the card plus a longer "explain" version on tap?
4. **Sound:** none (current), or optional soft UI sounds?
5. **Real vs. mock for tech:** for M4-trialled tools, use real screenshots from the trial sandbox output, or
   keep mockups only?
6. **Engine:** keep HTML + Playwright + ffmpeg (works today, deterministic), or move to Remotion or Motion Canvas?
   They're nicer to author but add a Node render dependency.

## 8. Where things live today (for the new thread)

- Tech clips: `pipeline/showcase/__init__.py` (BLOCKS: heading, text, skeleton, list, checklist, code, kv,
  diagram, chart, image, buttons, badge, spark; `render()`, `contact_sheet()`, `direct()`), `stage.html`.
- Director rules and choreography: `docs/SHOWCASE-PLAYBOOK.md`.
- Market clips: `pipeline/showcase/market.html`, `pipeline/markets.py` (`storyboard()`, `clips`),
  research data in `mkt_card.research` (`pipeline/marketdata.py`).
- Fashion data: `pipeline/fashion.py`, `fx_card` (title, why, wear, tags, image, products with real image URLs and
  prices); see `docs/FASHION.md`.
- Web: `web/src/components/DeckView.tsx` (`video.mock.showcase`, poster, 3/2 aspect), clip routes under
  `web/src/app/api/`.
- Samples: `artifacts/showcase/*.mp4`, `artifacts/markets-explainer-BE.mp4`, `data/markets/<date>/showcase/`.
- Repo: `erictweng/tech-swipe` (private), `main`.
