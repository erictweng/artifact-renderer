# artifact-renderer

Tested animation **formats** that render to video and play live with interaction, and **documents** built from them.
Spec: [SPEC.md](SPEC.md). Status: [STATUS.md](STATUS.md).

```bash
npm install
node bin/ar.mjs formats                                      # list formats and their slots
node bin/ar.mjs validate examples/magnitude.storyboard.json  # check a storyboard
node bin/ar.mjs render examples/magnitude.storyboard.json    # -> out/magnitude.mp4 + .png + .json
npm test                                                     # 34 tests, ~2 min (renders every example)
npm run test:fast                                            # validator + blank-ending only, < 1 s
```

Needs Node ≥ 22.19 and ffmpeg. Rendering uses HyperFrames 0.10.25 (pinned) with telemetry and update checks off.
