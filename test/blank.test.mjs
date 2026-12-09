// Blank-ending check, proven on synthetic clips: one with a picture to the end, one that ends on flat colour.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { blankEnding } from "../src/blank.mjs";

const dir = mkdtempSync(join(tmpdir(), "ar-blank-"));
const ff = (args) => { const r = spawnSync("ffmpeg", ["-loglevel", "error", "-y", ...args], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };

test("a clip with a picture to the last frame passes", () => {
  const f = join(dir, "full.mp4");
  ff(["-f", "lavfi", "-i", "testsrc=duration=2:size=480x320:rate=30", "-pix_fmt", "yuv420p", f]);
  const r = blankEnding(f);
  assert.equal(r.blank, false, JSON.stringify(r));
  assert.ok(r.frames >= 10);
});

test("a clip whose last second is flat background is caught", () => {
  const f = join(dir, "tail.mp4");
  ff(["-f", "lavfi", "-i", "testsrc=duration=2:size=480x320:rate=30", "-f", "lavfi", "-i", "color=c=0xf6f6f3:duration=1:size=480x320:rate=30",
    "-filter_complex", "[0][1]concat=n=2:v=1[v]", "-map", "[v]", "-pix_fmt", "yuv420p", f]);
  const r = blankEnding(f);
  assert.equal(r.blank, true, JSON.stringify(r));
});

test("a single blank frame at the very end is still caught", () => {
  const f = join(dir, "one.mp4");
  ff(["-f", "lavfi", "-i", "testsrc=duration=2:size=480x320:rate=30", "-f", "lavfi", "-i", "color=c=0xf6f6f3:duration=0.034:size=480x320:rate=30",
    "-filter_complex", "[0][1]concat=n=2:v=1[v]", "-map", "[v]", "-pix_fmt", "yuv420p", f]);
  assert.equal(blankEnding(f).blank, true);
});
