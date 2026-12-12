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

## M6 — prompt → artifact (merged, PR #7)
- [x] agent: objects on demand (drop a file in `objects/`, nothing else to edit)
- [x] agent: two levels (10 systems × 10 parts), `focus` slot, open / back on live pages
- [x] agent: shapes: rounded box, sphere, wedge, tube, wheel, rotate, opacity; the view fits any size
- [x] agent: every detail line needs sources; objects carry the date checked
- [x] agent: `skills/artifact/SKILL.md`; Tesla Roadster (2008) made from the prompt
- [x] Eric: judged the Roadster's look; merged #7
- [ ] Eric: try a prompt of your own (the skill has only been followed by the agent that wrote it)

## M7 — more detail (merged, PR #8)
- [x] agent: outline and turned-profile shapes, finishes, panel lines; detailed 2008 Roadster; 2026 Roadster from Eric's reference photo

## M8 — system maps (merged, PR #9)
- [x] agent: `systems/` library (two levels, repo sources at a commit, `ar system <id> --verify`)
- [x] agent: `flow` format: automatic layout (one or two rows, forks, loops, skips), 4 skins, open / back live
- [x] agent: render self-check (`text_does_not_fit`) for formats that measure their own text
- [x] agent: Zoro, Nineteenth and the artifact skill mapped from their code; skill section 3 rewritten
- [x] Eric: judged the look; merged #9
- [ ] Eric: name a system or an object for a cold run of the skill

## M14 — library lookup forgives typing (PR open)
- [x] agent: one name matcher (src/names.mjs) for the library and the check queue: joined words, brand optional,
      bracket model codes optional, variant words (Color, Pocket, Digital, Lite…) mean a different thing
- [x] agent: set aside the duplicate Game Boy drawn from "Draw me a gameboy" (.scratch/set-aside/game-boy-duplicate)
- [ ] Eric: merge the M14 PR

## M13 — "Put it together" (merged, PR #14)
- [x] agent: button on every live breakdown: pieces glide home into one model and back apart; clip parks first
- [x] Eric: merged #14

## M12 — check first, then store; studio service (merged, PR #13)
- [x] agent: drafts never written to objects/; pending/<id>/ queue, at most 3 checks at once
- [x] agent: worker hands over page + copied words per line; ar opens every page and scores (80%, no line < 50%)
- [x] agent: held objects: ar review/approve/reject/recheck and the studio Review page
- [x] agent: launchd plist for the studio (ops/studio-service.sh)
- [ ] Eric: load the studio service in a Terminal (Hermes may not run launchctl bootstrap)
- [x] Eric: merged #13

## M11 — streaming studio (merged, PR #12)
- [x] agent: `ar studio`: streamed draft call, systems shown as they close, framing glides, final swap
- [x] agent: timed 10 things; thinking kept off (MAX_THINKING_TOKENS=0 + --effort low)
- [x] Eric: merged #12
- [x] keep the studio running after a reboot; start the check from the studio (M12)

## M10 — draft mode (merged, PR #11)
- [x] agent: `ar draft` (library first, one model call, local fixes, page without video), `--check` worker
- [x] agent: timed 10 new objects (Sonnet) + 3 (Haiku); one draft checked end to end (Game Boy)
- [x] Eric: merged #11
- [ ] Eric: try `ar draft` on a thing of your choice
- [x] stream systems onto the page as they arrive (M11)

## M9 — cold runs (merged, PR #10)
- [x] agent: 3 fresh workers from a prompt alone (new object, new system, reuse); timed and checked
- [x] agent: fixes for what they hit (part_hidden warning, too-small boxes are an error, skill notes)
- [x] Eric: merged #10
- [ ] Eric: give one prompt of your own

## Still open from earlier
- [ ] Eric: phone check on a real phone (M2)
- [ ] Eric: publish one export as a real Claude artifact (M3)
