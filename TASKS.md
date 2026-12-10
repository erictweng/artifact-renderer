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
### System (PR open)
- [x] agent: document text format, `ar doc` (check → render → page), line-numbered errors
- [x] agent: browser page check at desktop and phone width; keyboard play/pause
- [x] agent: `skills/artifact-doc/SKILL.md`; sample document with three artifacts
- [ ] Eric: merge the M5 system PR

### First document (not started)
- [ ] Eric: name the portfolio project for the first document, and where its facts come from
- [ ] agent: outline from the sources, using the skill → Eric approves or edits
- [ ] agent: write and build the page (at least three artifacts)
- [ ] Eric: approve the page on desktop and phone
