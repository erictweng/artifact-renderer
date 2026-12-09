// End-to-end: one storyboard -> mp4 + poster, twice, and the two renders must be pixel-identical. Slow (~20 s).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ROOT } from "../src/formats.mjs";
import { render } from "../src/render.mjs";

const sb = () => JSON.parse(readFileSync(join(ROOT, "examples", "magnitude.storyboard.json"), "utf8"));
const frameHash = (mp4) => {
  const r = spawnSync("ffmpeg", ["-loglevel", "error", "-i", mp4, "-f", "md5", "-"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
};
const dir = mkdtempSync(join(tmpdir(), "ar-render-"));

test("the magnitude storyboard renders to mp4 + poster and passes every gate", { timeout: 180000 }, async () => {
  const a = await render(sb(), dir, { name: "a" });
  assert.equal(a.ok, true, JSON.stringify(a, null, 1));
  assert.ok(existsSync(a.mp4) && existsSync(a.poster));
  assert.equal(a.seconds, 8);
  assert.deepEqual([a.width, a.height, a.frames], [1440, 960, 240]);
  assert.equal(a.check.errors.length, 0);
  assert.equal(a.ending.blank, false);

  const b = await render(sb(), dir, { name: "b" });
  assert.equal(b.ok, true);
  assert.equal(frameHash(a.mp4), frameHash(b.mp4), "two renders of the same storyboard differ");
});

test("an invalid storyboard stops before anything is rendered", async () => {
  const bad = sb(); bad.slots.tier1_note.value = "GPU memory, the fastest and smallest tier";
  const r = await render(bad, dir, { name: "bad" });
  assert.equal(r.ok, false);
  assert.equal(r.stage, "validate");
  assert.equal(existsSync(join(dir, "bad.mp4")), false);
});

test("a different storyboard gives a different clip (slots really drive the picture)", { timeout: 120000 }, async () => {
  const other = sb(); other.slots.tier1_holds.value = 2; other.slots.tier2_holds.value = 6;
  const r = await render(other, dir, { name: "c" });
  assert.equal(r.ok, true, JSON.stringify(r, null, 1));
  assert.notEqual(frameHash(r.mp4), frameHash(join(dir, "a.mp4")));
});
