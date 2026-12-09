# Artifact Renderer: prior art (researched 2026-12-08)

Question: do 2D/3D "artifact builder" projects already exist, so we don't rebuild them?
Stars, licences and push dates come from the GitHub API on 2026-12-08. Everything else comes from each project's own README or docs.

## Headline
**HyperFrames** (heygen-com/hyperframes, 97.6k★, Apache-2.0, pushed today, CLI v0.10.25) is already our 2a engine,
productionised. It uses the same seek-per-frame contract as our `setT(t)`, typed slots, a layout checker and a
catalog of blocks that overlap our format list. Evaluate it before writing `pipeline/render/`.

Source: README, https://www.heygen.com/research/html-to-video, hyperframes.heygen.com docs (CLI, variables, determinism, catalog).

| Our plan | HyperFrames already has |
|---|---|
| `window.setT(t)`, Playwright steps frames | `window.__hf = {duration, seek(t)}`. The renderer never calls play(). Puppeteer + CDP, with BeginFrame capture on Linux |
| storyboard JSON with typed slots | `data-composition-variables` (typed, `maxLength`) + `render --variables-file` / `--batch` |
| QC: overlap / clipping checks | `hyperframes check`: lint + runtime, layout, motion, contrast, "craft" (dead or blank stretches) |
| R1 pixel-stable re-renders | Docker render pins Chrome, fonts and ffmpeg. Fully deterministic only on Linux; macOS falls back to screenshots (same as us today) |
| speed | `--workers 1–24` parallel Chrome |
| F2 Terminal → Result | catalog: Terminal Simulator, Code Snippet (typing), Code Diff |
| F5 Chart story | catalog: Chart Story (lands exact supplied values), Data Chart, Bar Chart Race |
| F12 Notepad sketch | catalog: Hand-Drawn Flowchart, Hand-Drawn Arrow, Marker Highlight, Annotate Cursor |
| F13 3D diagram from data | catalog: **Exploded Stack** ("isometric layer plates… built for architecture and system diagrams") |
| three.js | FrameAdapter (GSAP default; Lottie, WAAPI and three.js clocks fit) |

Caveats:
- Node ≥ 22.19 (we have 26.6).
- Telemetry is on by default; turn it off with `HYPERFRAMES_NO_TELEMETRY=1`.
- Catalog blocks load GSAP and fonts from a CDN. Our renders allow no network, so we'd vendor them (`HYPERFRAMES_GSAP_BASE_URL`).
- GSAP is free for commercial use under its "Standard No Charge" licence; its main restriction is on tools that compete with Webflow's visual builder. Check before selling.
- It's a large, fast-moving product with HeyGen upsell (Studio, cloud, credits). Pin the version.

## Other engines
- **Remotion** (78.5k★, own licence): free up to 3 people. In 5.0, "Automators" must turn on usage reporting. It ships Claude skills (remotion-dev/skills, 9k★). HeyGen says they moved off it because React boxed the agent in.
- **Motion Canvas** (20.8k★, MIT): core is dormant (no release since 3.17.2, Dec 2024). **Revideo** (4.3k★, MIT) is the fork that renders headless; last push 2026-07.
- **Manim** (43.7k★, MIT): Python, math-style. Agent pipelines built on it: TheoremExplainAgent (1.5k★, ACL'25), Code2Video (2.5k★, ICML'26), Chalkboard, paper2video. All of them have the LLM write animation code, which our brief rules out (we fill slots only).
- **Seek-and-capture tools:** timecut/timesnap (657★, 2023, virtual time for any page), WebVideoCreator (249★, 2024), webgl2video (8★). Superseded by HyperFrames.
- **JSON-template video APIs (paid, cloud):** Shotstack, Creatomate, json2video. Same slot idea, but the render happens off-machine.
- **editly** (5.7k★, MIT): ffmpeg clip/title editing. No diagrams.

## 2D / 3D pieces
- Hand-drawn style: rough.js (what F12 uses), excalidraw-animate, Excalimate.
- Animated charts: Vizzu (2.1k★, Apache-2.0).
- 3D timelines: Theatre.js (13.3k★, last push 2024-08).
- Exploded views: no maintained library. Options are blog recipes, a tiny MIT npm package, open-3d-skills `exploded-view` (an agent skill) and Diorama (3★). The model-asset gap stays ours either way.

## Same goal, different product
- repotovideo (60★), README2Video: repo → promo video with voiceover. Marketing tone and long; no 3-second-test idea.
- Napkin AI: text → diagram (has an API). Static and hosted.

## What nobody has (still ours)
1. A director that **picks the format per card** from card data, with rules, then the model, then learning from swipes.
2. A **3-second poster test** with a calibrated judge.
3. **Provenance**: every slot traces back to the card's data (no invented numbers).
4. Wiring it all into the Tech Swipe deck.

## Artifact-building and explainer skills (researched 2026-12-09)
Asked by Eric: are there skills that already help design interactive artifacts? Stars, licences and push dates are
from the GitHub API on 2026-12-09; descriptions are from each repo's README or SKILL.md.

- **anthropics/skills** (206k★): `web-artifacts-builder` (React + Tailwind + shadcn, bundled to one HTML file for
  claude.ai), plus `frontend-design`, `canvas-design`, `algorithmic-art`, `theme-factory`. Its bundling step is the
  same "one self-contained file" idea as our export.
- **openartifactsai/open-artifacts** (1.5k★, Apache-2.0, pushed today): local, agent-agnostic artifacts (slides,
  whiteboards, dashboards) saved as plain files. Not read in depth yet.
- **bentossell/visualise** (492★, no licence file): inline SVG diagrams, HTML widgets and charts in agent chats.
- **ds-vibe/html-explainer** (29★, MIT): a process skill for single-page interactive explainers: mental model first,
  "playable micro-demos" instead of paragraphs, a render-look-critique loop, source-grounded facts.
- **ndif-team/explainer** (0★, MIT): step-by-step pages, one idea per click, each with a diagram, table or
  animation; asks who the reader is, shows an outline for approval, checks every step in a headless browser.
- **analyticalmonk/explain-this** (24★, MIT), **brianharms/skill-explain**, **schmosbyy/claude-visual-explainer**:
  smaller skills of the same kind.
- **yulonghe97/draw-architecture** (149★, MIT): system architecture → explorable canvas diagram.
- **lazypay/archscribe** (396★, MIT): hand-drawn, dark-background animated architecture diagrams (Excalidraw + GIF).
- **liangdabiao/whiteboard-explainer** (119★), **adamholter/whiteboard-explainer-video-skill** (Remotion):
  whiteboard videos drawn stroke by stroke.
- **idyll-lang/idyll** (2k★, MIT, last push 2023-02): a markup language for explorable explanations. Dormant.

What they have in common: the model writes each page from scratch, guided by a process. None ships a library of
tested, reusable animation formats that render to video *and* play live with interaction. That part is ours.
Worth borrowing: the outline-approval step, one idea per step, the headless per-step check, and the
"example values are labelled as examples" rule (same as our `illustrative` flag).

Claude artifact sandbox: sources disagree. Some say scripts load only from cdnjs.cloudflare.com; a 2026 write-up
says the policy blocks every external request. Not verified against Anthropic's docs. The export therefore
inlines everything, and must be tested in a real artifact.
