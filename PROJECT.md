# Artifact Renderer

- **What:** a library of tested animation formats (video + live + single-file export) and documents built from them.
- **Spec:** `SPEC.md` (v1). Tech Swipe is a phase-2 consumer: `docs/TECH-SWIPE.md`.
- **Repo:** `erictweng/artifact-renderer` (private). Local: `/Users/aibert/projects/artifact-renderer`.
- **Thread:** Project — Artifact Renderer, Discord `1579987239046484049`.
- **Stack:** Node (ESM, no framework), HyperFrames 0.10.25 for render and `check`, three.js for 3D, esbuild, ffmpeg.
- **Layout:** `bin/ar.mjs` (command) · `src/` (validate, build, render, blank-ending check) · `formats/<id>/`
  (`manifest.json` = slots, `template.html`, `src/scene.js`) · `objects/` (the object library) · `player/` (live player) · `examples/` · `test/` · `docs/mockups/` (the
  interview's experiments, kept for reference).
- **Rules:** formats are written and tested once; models only fill slots. One PR per milestone, Eric merges.
  Commits use the repo-local noreply identity. Learn mode: off.

## Team
- Eric: owner, approves each milestone and each object/format look.
- Agent (this thread): builds milestones M0–M5.
