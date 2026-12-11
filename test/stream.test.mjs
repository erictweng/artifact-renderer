// Streaming without the model: the scanner finds each system the moment it closes, a broken system is held back,
// and the studio page draws systems posted to it one at a time (in a real browser).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { ROOT } from "../src/formats.mjs";
import { PartScanner, checkPart, buildStudio, STUDIO_DIR } from "../src/stream.mjs";
import { serve } from "../src/serve.mjs";

const pi = () => JSON.parse(readFileSync(join(ROOT, "objects", "raspberry-pi.json"), "utf8"));
const draftText = () => {
  const o = pi(); const { id, name, parts } = o;
  return "```json\n" + JSON.stringify({ id, name, caption: "Simplified \"Pi\" · {facts} unchecked", status: "draft", parts }) + "\n```";
};

test("the scanner reports the header, then each system the moment its closing brace arrives", () => {
  const text = draftText(), seen = [];
  const s = new PartScanner({ onHeader: (h) => seen.push(["header", h.name, h.caption]), onPart: (p) => seen.push(["part", p.id, s.i]) });
  for (const ch of text) s.feed(ch);   // one character at a time, as a stream might
  assert.deepEqual(seen[0], ["header", "Raspberry Pi 4 Model B", "Simplified \"Pi\" · {facts} unchecked"]);   // braces and quotes inside strings are text
  assert.deepEqual(seen.slice(1).map((x) => x[1]), pi().parts.map((p) => p.id));
  // each system was reported right at its closing brace, not at the end of the reply
  const firstEnd = text.indexOf("{", text.indexOf('"parts"')) + JSON.stringify(pi().parts[0]).length - 1;
  assert.equal(seen[1][2], firstEnd);
});

test("a system with a problem is held back; one with a label too long is cut for now", () => {
  const p = pi().parts[1];
  assert.equal(checkPart({ ...p, shapes: [{ box: [1, 2, 3] }] }), null);   // no colour: cannot be fixed locally
  assert.ok(checkPart({ ...p, shapes: [{ box: [1, 0, 3], color: "#112233" }] }));   // a zero size: fixed locally
  const long = checkPart({ ...p, label: "A label that is far too long to fit" });
  assert.equal([...long.label].length, 22); assert.match(long.label, /…$/);
});

test("the studio page draws systems as they are posted, pops each in, and swaps in the finished object", async () => {
  await buildStudio();
  const site = await serve(STUDIO_DIR), b = await chromium.launch();
  try {
    const page = await b.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`${site.url}/frame/index.html?live=1&stream=1`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === "1");
    const post = (m) => page.evaluate((m) => window.postMessage({ source: "ar-studio", ...m }, "*"), m);
    const labels = () => page.$$eval("#labs .lab", (l) => l.map((x) => x.textContent));
    assert.deepEqual(await labels(), []);
    const o = pi();
    await post({ type: "header", name: o.name, caption: "Simplified · unchecked" });
    await post({ type: "part", part: o.parts[0] });
    await page.waitForTimeout(150);
    assert.deepEqual(await labels(), [o.parts[0].label]);
    assert.equal(await page.textContent("#name"), o.name);
    await post({ type: "part", part: o.parts[1] }); await post({ type: "part", part: o.parts[1] });   // a repeat is ignored
    await post({ type: "part", part: o.parts[2] });
    await page.waitForTimeout(700);
    assert.equal((await labels()).length, 3);
    await post({ type: "done", object: { ...o, caption: "Simplified · unchecked" } });
    await page.waitForTimeout(700);
    assert.equal((await labels()).length, o.parts.length);
    // the canvas has the object on it (not blank)
    const ink = await page.evaluate(() => { const c = document.querySelector("#gl canvas"), x = document.createElement("canvas"); x.width = 144; x.height = 96;
      const g = x.getContext("2d"); g.drawImage(c, 0, 0, 144, 96); const d = g.getImageData(0, 0, 144, 96).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 246) + Math.abs(d[i + 1] - 246) + Math.abs(d[i + 2] - 243) > 40) n++; return n; });
    assert.ok(ink > 200, `only ${ink} drawn pixels`);
    await post({ type: "reset" }); await page.waitForTimeout(100);
    assert.deepEqual(await labels(), []);
    assert.deepEqual(errors, []);
  } finally { await b.close(); site.server.close(); }
});
