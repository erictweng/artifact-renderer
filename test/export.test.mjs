// Single-file export. Each file is opened two ways:
//   1. straight from disk with the network switched off (nothing may be requested), and
//   2. inside a sandboxed iframe under a strict Content-Security-Policy that allows only inline script, inline
//      style, and data: images and fonts. That is our stand-in for a locked-down viewer; it is NOT Claude's real
//      sandbox, which only a real artifact can confirm.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { ROOT } from "../src/formats.mjs";
import { exportHtml } from "../src/export.mjs";
import { serve } from "../src/serve.mjs";

const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:";
const CASES = [
  { id: "opencli", part: '[data-part="command"]', expect: /opencli hackernews/ },
  { id: "magnitude", part: null, expect: /holds \d+ of 24 model layers/ },
  { id: "weather-chalkboard", part: '[data-part="box1"]', expect: /Measures the air/ },
  { id: "raspberry-pi", part: null, at: [0.5, 0.55], expect: /Circuit board85 × 56 mm/ },
  { id: "tesla-roadster", part: null, at: [0.55, 0.61], expect: /Aluminium chassis|Wheels|Seats|Carbon-fibre body/ },
];
const dir = mkdtempSync(join(tmpdir(), "ar-export-test-"));
const sb = (id) => JSON.parse(readFileSync(join(ROOT, "examples", `${id}.storyboard.json`), "utf8"));
let browser, site;

before(async () => {
  for (const c of CASES) {
    const r = await exportHtml(sb(c.id), { name: c.id });
    assert.equal(r.ok, true, JSON.stringify(r).slice(0, 400));
    writeFileSync(join(dir, `${c.id}.html`), r.html); c.bytes = r.bytes;
    writeFileSync(join(dir, `host-${c.id}.html`), `<!doctype html><meta charset="utf-8"><body style="margin:0">
<iframe sandbox="allow-scripts" src="${c.id}.html" style="width:1000px;height:860px;border:0"></iframe>`);
  }
  site = await serve(dir, { headers: (p) => (p.startsWith("/host-") ? {} : { "content-security-policy": CSP }) });
  browser = await chromium.launch();
}, { timeout: 300000 });
after(async () => { if (browser) await browser.close(); if (site) site.server.close(); });

const state = (frame) => frame.evaluate(() => { const a = document.querySelector("ar-artifact");
  return { mode: a.mode, reason: a.fallbackReason, t: a.currentTime, playing: a.playing, part: a.hoverPart ?? null, detail: a.detailText,
    rotations: a.rotations, inputs: a.inputValues }; });
// the clock is running: it starts a moment after "live", once the page has measured that the artifact is in view
const advancing = async (frame) => { const t0 = (await state(frame)).t;
  await frame.waitForFunction((t0) => document.querySelector("ar-artifact").currentTime > t0 + 0.2, t0, { timeout: 8000 }); };
const live = (frame) => frame.waitForFunction(() => document.querySelector("ar-artifact").mode !== "poster", null, { timeout: 15000 });

test("an export is one small UTF-8 file with no links out", () => {
  for (const c of CASES) {
    const html = readFileSync(join(dir, `${c.id}.html`), "utf8");
    assert.ok(c.bytes < 2 * 1024 * 1024, `${c.id} is ${c.bytes} bytes`);            // Claude's limit is 16 MiB
    assert.ok(!html.includes("\uFFFD"), "contains a replacement character");
    assert.equal((html.match(/<iframe/g) || []).length, 0, "an export must not need an iframe");
    const markup = html.replace(/<script>[\s\S]*?<\/script>/g, "");       // attributes in the markup, not text inside code
    const urls = [...markup.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:"));
    assert.deepEqual(urls, [], "points at something outside the file");
    assert.equal(/url\(\s*["']?(?!data:)[a-z]/i.test(/<style>[\s\S]*?<\/style>/.exec(html)[0]), false, "a stylesheet url() is not inlined");
  }
});

for (const c of CASES) {
  test(`${c.id}: opens from disk with the network off and makes no requests`, { timeout: 60000 }, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
    const page = await ctx.newPage(); const requests = [], errors = [];
    const file = pathToFileURL(join(dir, `${c.id}.html`)).href;
    page.on("request", (r) => { if (r.url() !== file && !r.url().startsWith("data:")) requests.push(r.url()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    await ctx.setOffline(true);
    await page.goto(file); await live(page.mainFrame());
    await advancing(page.mainFrame());
    assert.equal((await state(page.mainFrame())).mode, "live");
    assert.deepEqual([requests, errors], [[], []]);
    await ctx.close();
  });

  test(`${c.id}: runs inside a sandboxed iframe under a strict CSP, with hover, scrub${c.id === "magnitude" ? ", rotate and input" : ""}`, { timeout: 60000 }, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    const page = await ctx.newPage(); const blocked = [], errors = [];
    page.on("console", (m) => { if (m.type() === "error") blocked.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`${site.url}/host-${c.id}.html`);
    const frame = page.frames().find((f) => f.url().endsWith(`/${c.id}.html`));
    await live(frame);
    assert.equal(await frame.evaluate(() => window.parent !== window), true);
    await advancing(frame);

    // hover a part with the real mouse
    const stage = await frame.locator("ar-artifact .stage").boundingBox();
    const pb = c.part ? await frame.locator(c.part).boundingBox() : null;
    const [x, y] = pb ? [pb.x + pb.width / 2, pb.y + pb.height / 2] : [stage.x + stage.width * (c.at ? c.at[0] : 0.5), stage.y + stage.height * (c.at ? c.at[1] : 0.62)];
    let s;
    for (let i = 0; i < 80 && !(s && s.part); i++) { await page.mouse.move(x + (i % 2 ? 2 : -2), y); await page.waitForTimeout(100); s = await state(frame); }
    assert.ok(s.part, "no part under the mouse"); assert.equal(s.playing, false); assert.match(s.detail, c.expect);
    await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height + 200, { steps: 4 }); await page.waitForTimeout(400);
    assert.deepEqual([(await state(frame)).part, (await state(frame)).playing], [null, true]);

    if (c.id === "magnitude") {
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 160, y, { steps: 10 }); await page.mouse.up();
      assert.ok((await state(frame)).rotations > 0, "drag did not rotate");
      await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height + 200, { steps: 4 });
      await frame.locator("ar-artifact .inputs input").focus(); await page.keyboard.press("ArrowRight");
      await frame.waitForFunction(() => document.querySelector("ar-artifact").inputValues.tier1_holds === 5, null, { timeout: 5000 });
    }
    const bar = await frame.locator("ar-artifact .bar input").boundingBox();
    await page.mouse.click(bar.x + bar.width * 0.5, bar.y + bar.height / 2); await page.waitForTimeout(300);
    const p1 = await state(frame); await page.waitForTimeout(300);
    assert.ok(Math.abs(p1.t - 4) < 0.6 && (await state(frame)).t === p1.t, `scrub landed at ${p1.t}`);
    assert.deepEqual([blocked, errors], [[], []], "something was blocked by the policy or threw");
    await ctx.close();
  });
}

test("reduced motion: an export opens still, on the finished frame, and plays when asked", { timeout: 60000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(join(dir, "opencli.html")).href); await live(page.mainFrame());
  await page.waitForTimeout(500);
  const s = await state(page.mainFrame());
  assert.deepEqual([s.mode, s.playing, s.t], ["live", false, 0]);
  await page.locator("ar-artifact .bar button").click(); await page.waitForTimeout(400);
  assert.ok((await state(page.mainFrame())).t > 0);
  await ctx.close();
});

test("no WebGL: the 3D export shows its picture instead of a broken stage", { timeout: 60000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : real.call(this, kind, ...a); }; });
  await page.goto(pathToFileURL(join(dir, "magnitude.html")).href);
  await page.waitForFunction(() => document.querySelector("ar-artifact").mode === "fallback", null, { timeout: 15000 });
  const seen = await page.evaluate(() => { const r = document.querySelector("ar-artifact").shadowRoot;
    const img = r.querySelector("img"); return { reason: document.querySelector("ar-artifact").fallbackReason, picture: img.naturalWidth, stageHidden: r.querySelector(".fit").hidden, bar: r.querySelector(".bar").hidden }; });
  assert.deepEqual(seen, { reason: "no-webgl", picture: 1440, stageHidden: true, bar: true });
  await ctx.close();
});
