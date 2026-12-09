// End-to-end: every example storyboard -> mp4 + poster through every gate. Slow (about 2 minutes).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync, readdirSync, cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ROOT, FORMATS_DIR } from "../src/formats.mjs";
import { render } from "../src/render.mjs";

const EX = join(ROOT, "examples");
const sb = (name) => JSON.parse(readFileSync(join(EX, `${name}.storyboard.json`), "utf8"));
const examples = readdirSync(EX).filter((f) => f.endsWith(".storyboard.json")).map((f) => f.replace(".storyboard.json", ""));
const frameHash = (mp4) => {
  const r = spawnSync("ffmpeg", ["-loglevel", "error", "-i", mp4, "-f", "md5", "-"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
};
// how alike the first and last frames are (PSNR in dB; identical = Infinity, unrelated pictures are about 10-15)
const firstVsLast = (mp4, dir, name) => {
  const a = join(dir, `${name}-first.png`), b = join(dir, `${name}-last.png`);
  spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-i", mp4, "-frames:v", "1", a]);
  spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-sseof", "-0.04", "-i", mp4, "-frames:v", "1", "-update", "1", b]);
  const r = spawnSync("ffmpeg", ["-hide_banner", "-i", a, "-i", b, "-lavfi", "psnr", "-f", "null", "-"], { encoding: "utf8" });
  const m = /average:(inf|[\d.]+)/.exec(r.stderr); assert.ok(m, r.stderr.slice(-300));
  return m[1] === "inf" ? Infinity : Number(m[1]);
};
const dir = mkdtempSync(join(tmpdir(), "ar-render-"));
const done = {};

for (const name of examples) {
  test(`${name}: renders 8 s, passes every gate, opens and ends on the finished frame`, { timeout: 180000 }, async () => {
    const r = await render(sb(name), dir, { name });
    assert.equal(r.ok, true, JSON.stringify(r, null, 1));
    assert.ok(existsSync(r.mp4) && existsSync(r.poster));
    assert.equal(r.seconds, 8);
    assert.deepEqual([r.width, r.height, r.frames], [1440, 960, 240]);
    assert.equal(r.check.errors.length, 0);
    assert.equal(r.check.warnings.length, 0, JSON.stringify(r.check.warnings));
    assert.equal(r.ending.blank, false);
    const psnr = firstVsLast(r.mp4, dir, name);
    assert.ok(psnr > 38, `first and last frame differ too much (PSNR ${psnr} dB): the loop would jump`);
    done[name] = r.mp4;
  });
}

for (const name of ["magnitude", "opencli", "weather-chalkboard"]) {
  test(`${name}: a second render is pixel-identical`, { timeout: 180000 }, async () => {
    const r = await render(sb(name), dir, { name: `${name}-again` });
    assert.equal(r.ok, true);
    assert.equal(frameHash(r.mp4), frameHash(done[name]));
  });
}

test("an invalid storyboard stops before anything is rendered", async () => {
  const bad = sb("magnitude"); bad.slots.tier1_note.value = "GPU memory, the fastest and smallest tier";
  const r = await render(bad, dir, { name: "bad" });
  assert.deepEqual([r.ok, r.stage], [false, "validate"]);
  assert.equal(existsSync(join(dir, "bad.mp4")), false);
});

test("different slots give a different clip", { timeout: 120000 }, async () => {
  const other = sb("magnitude"); other.slots.tier1_holds.value = 2; other.slots.tier2_holds.value = 6;
  const r = await render(other, dir, { name: "other" });
  assert.equal(r.ok, true, JSON.stringify(r, null, 1));
  assert.notEqual(frameHash(r.mp4), frameHash(done.magnitude));
});

test("the check gate blocks a format whose text is under the type floor", { timeout: 120000 }, async () => {
  // a copy of the formats with the terminal's text shrunk to 14 px
  const fdir = join(dir, "formats-small"); cpSync(FORMATS_DIR, fdir, { recursive: true, filter: (p) => !p.includes("/composition") });
  const t = join(fdir, "terminal", "template.html");
  writeFileSync(t, readFileSync(t, "utf8").replace("font-size: 37px", "font-size: 14px").replace("font-size: 31px", "font-size: 14px"));
  const r = await render(sb("opencli"), dir, { name: "small", formatsDir: fdir });
  assert.deepEqual([r.ok, r.stage], [false, "check"]);
  assert.ok(r.check.errors.some((e) => e.code === "text_below_floor"), JSON.stringify(r.check.errors));
  assert.equal(existsSync(join(dir, "small.mp4")), false);
});
