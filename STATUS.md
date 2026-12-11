# Status

**2026-12-10 — M8 (system maps) built; PR waiting on Eric.** M0–M7 merged (PRs #1–#8). See docs/M8.md.
Eric dropped the first portfolio page on 2026-12-10; the goal is now "name a thing or a system, get an artifact".

- Objects on demand (`objects/`, `breakdown` format): two levels, sourced facts, outlines and turned profiles,
  finishes. Library: Raspberry Pi, Tesla Roadster 2008, Tesla Roadster 2026.
- Systems on demand (`systems/`, `flow` format, M8): up to 10 steps with forks, loops and skips, laid out
  automatically in one or two rows; a step can open into 10 of its own. Sources can be files in a repo at a
  commit, and `ar system <id> --verify` checks they exist and whether the repo has moved since.
  Library: Zoro (Prepare opens into 10 steps), Nineteenth invite cascade, the artifact skill itself.
- Formats measuring their own text (`"selfCheck": true`) stop the render with `text_does_not_fit` before rendering.
- `skills/artifact/SKILL.md`: object → breakdown; system → flow (drawing for one three-step idea, terminal for a
  command); 3D diagram only when asked. Reuse the library first.
- Measured once: Nineteenth, opening the repo to a verified system file in 37 s, render 8.5-11.7 s.
- 110 tests pass (`npm test`, about 7.5 minutes).

Not done / not verified
- **No fresh agent has run the `artifact` skill from a prompt alone**, for an object or a system.
- The 37 s look-up was done by the agent that built the format; a fresh agent will be slower.
- A system whose code is not in git (for example `hsub`) cannot cite its files yet.
- The Roadsters' inner sizes and positions are guesses (listed in their `notes`).
- Nothing has run on a real phone or in Safari (open since M2). No export has run inside a real Claude artifact (open since M3).

Known gaps
- Text inside an artifact is about 7 px tall on a 390 px-wide phone.
- Crowded flow levels (stacks in two rows) have small boxes: notes must stay around 16 characters.
- Lane labels for several loops sit close together in the gap between rows.
