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

## M3 — single-file export (PR open)
- [x] agent: `ar export` → one HTML file, nothing fetched
- [x] agent: tests: offline from disk; sandboxed iframe under a strict CSP; reduced motion; no WebGL
- [ ] Eric: publish one export as a real Claude artifact and report what happens (start with `magnitude.html`: it is the WebGL one)
- [ ] Eric: merge the M3 PR

## M4 — object library + Breakdown (Raspberry Pi)
## M5 — documents, the `artifact-doc` skill, first portfolio page
- [ ] Eric: name the portfolio project for the first document
