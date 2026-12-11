# artifact-renderer

Tested animation **formats** that render to video and play live with interaction, and **documents** built from them.
Spec: [SPEC.md](SPEC.md). Status: [STATUS.md](STATUS.md).

```bash
npm install
node bin/ar.mjs formats                                      # list formats and their slots
node bin/ar.mjs validate examples/magnitude.storyboard.json  # check a storyboard
node bin/ar.mjs render examples/magnitude.storyboard.json    # -> out/magnitude.mp4 + .png + .json
node bin/ar.mjs live examples/*.storyboard.json --out out/live  # embeddable live versions + a test page
node bin/ar.mjs serve out/live                               # preview at http://127.0.0.1:4591
node bin/ar.mjs export examples/magnitude.storyboard.json    # one self-contained HTML file (offline, Claude artifacts)
node bin/ar.mjs doc examples/docs/pi-weather-station.doc.md  # a document: text + artifacts -> one page, checked in a browser
node bin/ar.mjs object tesla-roadster                        # check an object in the library (objects/<id>.json)
node bin/ar.mjs system zoro --verify                         # check a system map (systems/<id>.json) and its repo sources
npm test                                                     # 123 tests, ~6.5 min (renders, then drives a browser)
npm run test:fast                                            # validator + blank-ending only, < 1 s
```

Needs Node ≥ 22.19 and ffmpeg. The live tests need Playwright's Chromium (`npx playwright install chromium`). Rendering uses HyperFrames 0.10.25 (pinned) with telemetry and update checks off.
