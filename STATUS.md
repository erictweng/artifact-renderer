# Status

**2026-12-10 — M7 (more detail; 2026 Roadster thrusters) built on top of M6. M6 is PR #7, M7 is PR #8; both waiting on Eric.** M0–M5 merged (PRs #1–#6). See docs/M7.md.
Eric dropped the first portfolio page on 2026-12-10; the goal is now "name a thing or a system, get an artifact".

- Objects on demand: a file dropped into `objects/` can be rendered with no other edit.
- Two levels: up to 10 systems, each opening into up to 10 parts. Clips take a `focus` slot; live pages open a
  system on click (or a second tap) and have a back button.
- Shapes: box, rounded box, cylinder, sphere, wedge, tube, wheel, with rotate, repeat and opacity. The view scales
  itself to any object size and unit.
- Every detail line must list the sources it was checked against, and an object carries the date checked.
- `skills/artifact/SKILL.md`: pick the format (object → breakdown; system → drawing or terminal; 3D diagram only
  when asked), reuse the library first, otherwise look up, write, check, render, look, fix.
- Tesla Roadster (2008), made from the prompt: 8 systems, 4 of which open into 11 parts. Renders in 9 to 12 s.
- 94 tests pass (`npm test`, about 6 minutes).

Not done / not verified
- **No fresh agent has run the `artifact` skill from a prompt alone.** The Roadster was written by the agent that
  wrote the skill, following its steps.
- Look-up and writing time is not measured. Only the render is (under 30 s).
- The Roadster's inner part sizes and positions, and its wheel and tyre sizes, are not checked (listed in its `notes`).
- "Every single component" is not met: 19 labelled things, limited to parts with a sourced fact.
- The systems path (drawing, terminal from a prompt) is instructions in the skill only; nothing new was built or tried for it.
- Nothing has run on a real phone or in Safari (open since M2). No export has run inside a real Claude artifact (open since M3).

Known gaps
- Objects are plain shapes. The Roadster reads as "a car", not as a Roadster.
- A system's leader line points at the middle of its parts (the "Wheels" line points under the chassis).
- `drawing` is fixed at three boxes; a system with more steps needs several artifacts or a document.
- Text inside an artifact is about 7 px tall on a 390 px-wide phone.

Next: Eric tries a prompt of his own; then widen what systems can be drawn (more than three boxes) if that is where it falls short.
