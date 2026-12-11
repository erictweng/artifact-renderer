# Tasks

## M0 — engine (merged, PR #1)
- [x] agent: repo, HyperFrames pinned, mockups and research moved in
- [x] agent: `ar validate`, `ar render`, blank-ending check
- [x] agent: first format `diagram3d` (from the F13 mockup), capped at 8 s
- [x] agent: tests for every validator row; two renders pixel-identical
- [x] Eric: merge the M0 PR

## M1 — formats (merged, PR #2)
- [x] agent: Terminal → Result; Drawing with three skins; finished-frame loop; type floor enforced
- [x] Eric: approve the looks, merge

## M2 — live player + interactions (merged, PR #3)
- [x] agent: `ar live`, `<ar-artifact>`, `ar serve`, four interactions, fallbacks, browser tests
- [ ] Eric: try it on your phone over Tailscale (text size inside the artifacts, rotate vs scroll, video fallback)

## M3 — single-file export (merged, PR #4)
- [x] agent: `ar export`, offline and strict-CSP tests
- [ ] Eric: publish one export as a real Claude artifact and report what happens (start with `magnitude.html`: it is the WebGL one)

## M4 — object library + Breakdown (merged, PR #5)
- [x] agent: object library (`objects/`), checker, Raspberry Pi 4 as the first object
- [x] agent: `breakdown` format: comes apart, 8 labelled parts, hover, rotate, "simplified model" caption
- [x] Eric: approve the look of the Pi, merge

## M5 — documents, the `artifact-doc` skill, first portfolio page
### System (merged, PR #6)
- [x] agent: document text format, `ar doc`, browser page check, keyboard play/pause, `artifact-doc` skill, sample document
- [x] Eric: dropped the first portfolio page (2026-12-10); the goal is prompt → artifact

## M6 — prompt → artifact (PR open)
- [x] agent: objects on demand (drop a file in `objects/`, nothing else to edit)
- [x] agent: two levels (10 systems × 10 parts), `focus` slot, open / back on live pages
- [x] agent: shapes: rounded box, sphere, wedge, tube, wheel, rotate, opacity; the view fits any size
- [x] agent: every detail line needs sources; objects carry the date checked
- [x] agent: `skills/artifact/SKILL.md`; Tesla Roadster (2008) made from the prompt
- [ ] Eric: judge the Roadster's look; merge the M6 PR
- [ ] Eric: try a prompt of your own (the skill has only been followed by the agent that wrote it)

## Still open from earlier
- [ ] Eric: phone check on a real phone (M2)
- [ ] Eric: publish one export as a real Claude artifact (M3)
