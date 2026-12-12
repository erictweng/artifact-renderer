// Live player, driven by a real browser with a real mouse and real touches. Builds the live test page from the
// examples first (about a minute), then checks each interaction the spec lists for M2.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { ROOT } from "../src/formats.mjs";
import { buildLive } from "../src/live.mjs";
import { serve } from "../src/serve.mjs";

const EX = join(ROOT, "examples");
const NAMES = ["opencli", "magnitude", "raspberry-pi", "tesla-roadster", "tesla-roadster-battery", "tesla-roadster-2026", "tesla-roadster-2026-thrust", "cold-gas-thrust", "zoro", "zoro-prepare", "artifact-skill", "nineteenth", "fitness-tracker", "nintendo-switch-oled", "nintendo-switch-oled-mainboard", "weather-notepad", "weather-whiteboard", "weather-chalkboard"];
let browser, site, base;
const problems = []; // page errors and requests that left the test server, across every page opened here

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "ar-live-"));
  assert.deepEqual(readdirSync(EX).filter((f) => f.endsWith(".storyboard.json")).length, NAMES.length);
  await buildLive(NAMES.map((n) => join(EX, `${n}.storyboard.json`)), dir);
  site = await serve(dir); base = site.url;
  browser = await chromium.launch();
}, { timeout: 900000 });   // builds every example first (about 3 to 6 minutes for 18, longer under load)
after(async () => { if (browser) await browser.close(); if (site) site.server.close(); });

async function open(opts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`pageerror: ${e}`));
  page.on("request", (r) => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith("data:") && !u.startsWith("blob:")) problems.push(`external: ${u}`); });
  if (init) await page.addInitScript(init);
  await page.goto(base + "/");
  return { ctx, page };
}
const state = (page, id) => page.evaluate((id) => { const a = document.getElementById(id);
  return { mode: a.mode, reason: a.fallbackReason, t: a.currentTime, playing: a.playing, part: a.hoverPart ?? null, detail: a.detailText,
    rotations: a.rotations, rotation: a.rotation, inputs: a.inputValues }; }, id);
async function show(page, id) {
  await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: "center" }), id);
  await page.waitForFunction((id) => document.getElementById(id).mode !== "poster", id, { timeout: 15000 });
}
const frameOf = (page, id) => page.frames().find((f) => f.url().includes(`/${id}/index.html`));
const stageBox = (page, id) => page.locator(`#${id} .stage`).boundingBox();
// keep nudging the mouse around a point until the artifact reports a hovered part (a part may not be drawn yet)
async function hoverUntil(page, id, x, y) {
  for (let i = 0; i < 80; i++) {
    await page.mouse.move(x + (i % 2 ? 2 : -2), y); await page.waitForTimeout(100);
    const s = await state(page, id); if (s.part) return s;
  }
  return state(page, id);
}
// a point on a part: a DOM/SVG part's centre, or for the 3D diagram the first spot down the middle that hits a tier
async function partPoint(page, id, selector) {
  if (selector) { const b = await frameOf(page, id).locator(selector).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }
  const b = await stageBox(page, id); return [b.x + b.width * 0.5, b.y + b.height * 0.62];
}

const CASES = [
  { id: "opencli", part: '[data-part="command"]', expect: /opencli hackernews/, title: /Command \(illustrative\)/ },
  { id: "magnitude", part: null, expect: /holds \d+ of 24 model layers/ },
  { id: "weather-chalkboard", part: '[data-part="box1"]', expect: /Measures the air/, title: /sensor/ },
];

for (const c of CASES) {
  test(`${c.id}: plays by itself, hover pauses and shows the detail, leaving resumes, the bar scrubs`, { timeout: 60000 }, async () => {
    const { ctx, page } = await open();
    await show(page, c.id);
    assert.equal((await state(page, c.id)).mode, "live");
    const t0 = (await state(page, c.id)).t; await page.waitForTimeout(600); const t1 = (await state(page, c.id)).t;
    assert.ok(t1 > t0, `clock did not advance (${t0} -> ${t1})`);

    const [x, y] = await partPoint(page, c.id, c.part);
    const h = await hoverUntil(page, c.id, x, y);
    assert.ok(h.part, "no part reported under the mouse");
    assert.equal(h.playing, false, "hover did not pause");
    assert.match(h.detail, c.expect);
    if (c.title) assert.match(h.detail, c.title);
    const a = (await state(page, c.id)).t; await page.waitForTimeout(400);
    assert.equal((await state(page, c.id)).t, a, "clock moved while hovered");

    const sb = await stageBox(page, c.id);
    await page.mouse.move(sb.x + sb.width + 60, sb.y + 10, { steps: 4 }); await page.waitForTimeout(400);
    const l = await state(page, c.id);
    assert.deepEqual([l.part, l.playing, l.detail], [null, true, ""], "leaving did not resume");

    // scrub: a real click two thirds along the bar parks the clip there
    const r = await page.locator(`#${c.id} .bar input`).boundingBox();
    await page.mouse.click(r.x + r.width * 0.66, r.y + r.height / 2); await page.waitForTimeout(300);
    const s1 = await state(page, c.id); await page.waitForTimeout(300); const s2 = await state(page, c.id);
    assert.ok(Math.abs(s1.t - 8 * 0.66) < 0.6, `scrub landed at ${s1.t}`);
    assert.deepEqual([s1.playing, s2.t], [false, s1.t], "scrub did not hold its position");
    const inFrame = await frameOf(page, c.id).evaluate(() => window.T);   // the format itself is still alive
    assert.equal(inFrame, 8);
    await page.locator(`#${c.id} .bar button`).click(); await page.waitForTimeout(300);
    assert.ok((await state(page, c.id)).t > s2.t, "play after scrub did not continue");
    await ctx.close();
  });
}

test("raspberry-pi: every part is labelled and can be hovered, the simplified caption shows, and it rotates", { timeout: 240000 }, async () => {
  const { ctx, page } = await open();
  await show(page, "raspberry-pi");
  const lib = JSON.parse(readFileSync(join(ROOT, "objects", "raspberry-pi.json"), "utf8"));
  const frame = frameOf(page, "raspberry-pi");
  await page.locator("#raspberry-pi .bar button").click();                     // pause on the finished frame (t = 0)
  await page.evaluate(() => { const a = document.getElementById("raspberry-pi"); a._t = 0; a._send(); });
  await page.waitForTimeout(300);
  const shown = await frame.evaluate(() => ({ labels: [...document.querySelectorAll("#labs .lab")].filter((l) => Number(l.style.opacity) > 0.9).map((l) => l.textContent),
    caption: document.getElementById("cap").textContent, captionOpacity: Number(document.getElementById("cap").style.opacity) }));
  assert.deepEqual(shown.labels.sort(), lib.parts.map((p) => p.label).sort());
  assert.match(shown.caption, /Simplified model/); assert.ok(shown.captionOpacity > 0.9);

  // sweep the mouse over the stage and collect every part the artifact reports
  const b = await stageBox(page, "raspberry-pi"); const seen = new Map();
  for (let fy = 0.2; fy <= 0.85; fy += 0.025) for (let fx = 0.24; fx <= 0.8; fx += 0.02) {
    await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy);
    const s = await state(page, "raspberry-pi"); if (s.part && !seen.has(s.part)) seen.set(s.part, s.detail);
  }
  assert.deepEqual([...seen.keys()].sort(), lib.parts.map((p) => p.id).sort(), "some part could not be hovered");
  for (const p of lib.parts) assert.equal(seen.get(p.id), p.label + p.detail);

  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.55); await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.5 + 180, b.y + b.height * 0.55, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(200);
  const r = await state(page, "raspberry-pi");
  assert.ok(r.rotations > 0 && Math.abs(r.rotation) > 0.3, JSON.stringify(r));
  await ctx.close();
});

test("tesla-roadster: \"Put it together\" stops the clip and brings every piece home into one model, and back apart", { timeout: 120000 }, async () => {
  const id = "tesla-roadster";
  const { ctx, page } = await open();
  await show(page, id);
  const f = frameOf(page, id), btn = f.locator("#whole");
  const shown = () => f.evaluate(() => [...document.querySelectorAll("#labs .lab")].filter((l) => Number(l.style.opacity) > 0.5).length);
  // how far the pieces are from home (0 = one assembled model), as the page reports it
  const spread = () => f.evaluate(() => Number(document.documentElement.dataset.spread));
  await page.evaluate((id) => document.getElementById(id).seek(0), id); await page.waitForTimeout(300);
  assert.equal(await btn.textContent(), "Put it together");
  assert.equal(await shown(), 8);
  await page.evaluate((id) => document.getElementById(id).play(), id); await page.waitForTimeout(500);   // mid-clip
  await btn.click();
  await f.waitForFunction(() => document.documentElement.dataset.together === "1", null, { timeout: 5000 });
  const s = await state(page, id);
  assert.equal(s.playing, false, "the clip should stop so the pieces do not fly apart again");
  assert.equal(await btn.textContent(), "Take it apart");
  assert.equal(await shown(), 0);
  assert.equal(await spread(), 0);
  await btn.click();
  await f.waitForFunction(() => document.documentElement.dataset.together === "0", null, { timeout: 5000 });
  assert.equal(await shown(), 8); assert.equal(await btn.textContent(), "Put it together");
  assert.equal(await spread(), 1);
  await ctx.close();
});

test("tesla-roadster: a system that has parts opens into them (click, or tap twice), and the back button returns", { timeout: 120000 }, async () => {
  const id = "tesla-roadster";
  const view = (page) => page.evaluate((id) => document.getElementById(id).view ?? null, id);
  const labels = (page) => frameOf(page, id).evaluate(() => [...document.querySelectorAll("#labs .lab")].map((l) => l.textContent).sort());
  const park = async (page) => { await show(page, id); await page.evaluate((id) => document.getElementById(id).seek(0), id); await page.waitForTimeout(300); };
  const { ctx, page } = await open();
  await park(page);
  assert.equal((await labels(page)).length, 8);
  // find the battery pack on the finished frame
  const b = await stageBox(page, id); let at = null;
  find: for (let fy = 0.3; fy <= 0.7; fy += 0.02) for (let fx = 0.3; fx <= 0.7; fx += 0.02) {
    await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy);
    if ((await state(page, id)).part === "battery") { at = [fx, fy]; break find; }
  }
  assert.ok(at, "the battery pack could not be hovered");
  assert.match((await state(page, id)).detail, /6,831 lithium-ion cells.*open its 4 parts/);
  // clicking the system under the mouse opens it
  await page.mouse.down(); await page.mouse.up();
  await page.waitForFunction((id) => document.getElementById(id).view === "battery", id, { timeout: 5000 });
  assert.deepEqual(await labels(page), ["Cell sheets", "Circuit boards", "Coolant loop", "Enclosure"]);
  assert.match(await frameOf(page, id).evaluate(() => document.getElementById("tag").textContent), /Battery pack · inside the Tesla Roadster/);
  const s = await state(page, id);
  assert.deepEqual([s.part, s.detail, s.playing], [null, "", true], "the opened view should start playing with nothing hovered");
  await frameOf(page, id).locator("#back").click();
  await page.waitForFunction((id) => document.getElementById(id).view === null, id, { timeout: 5000 });
  assert.equal((await labels(page)).length, 8);
  assert.equal(await frameOf(page, id).locator("#back").isVisible(), false);
  await ctx.close();

  // touch: the first tap shows the detail, the second opens
  const t = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  await park(t.page);
  const tb = await stageBox(t.page, id), x = tb.x + tb.width * at[0], y = tb.y + tb.height * at[1];
  await t.page.touchscreen.tap(x, y); await t.page.waitForTimeout(300);
  assert.deepEqual([(await state(t.page, id)).part, await view(t.page)], ["battery", null], "one tap should only show the detail");
  await t.page.touchscreen.tap(x, y);
  await t.page.waitForFunction((id) => document.getElementById(id).view === "battery", id, { timeout: 5000 });
  await t.ctx.close();
});

test("zoro: a step shows its detail on hover; a step with steps inside opens (click, or tap twice), and back returns", { timeout: 120000 }, async () => {
  const id = "zoro";
  const boxes = (page) => frameOf(page, id).evaluate(() => [...document.querySelectorAll("[data-part]")].map((e) => e.dataset.part));
  const park = async (page) => { await show(page, id); await page.evaluate((id) => document.getElementById(id).seek(0), id); await page.waitForTimeout(300); };
  const { ctx, page } = await open();
  await park(page);
  assert.equal((await boxes(page)).length, 10);
  // hover a step that does not open: its detail, with who runs it
  const [sx, sy] = await partPoint(page, id, '[data-part="screen"]');
  await hoverUntil(page, id, sx, sy);
  assert.equal((await state(page, id)).part, "screen");
  assert.match((await state(page, id)).detail, /code: Title, level and location rules/);
  await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(400);
  assert.equal(await page.evaluate((id) => document.getElementById(id).view ?? null, id), null, "a step with nothing inside must not open");
  // Prepare opens into its 10 steps
  const [px, py] = await partPoint(page, id, '[data-part="prepare"]');
  await hoverUntil(page, id, px, py);
  assert.match((await state(page, id)).detail, /open its 10 steps/);
  await page.mouse.down(); await page.mouse.up();
  await page.waitForFunction((id) => document.getElementById(id).view === "prepare", id, { timeout: 5000 });
  assert.deepEqual((await boxes(page)).sort(), ["company", "coverage", "critic", "drafts", "fit", "parent", "posting", "result", "role", "tailor"]);
  assert.equal(await frameOf(page, id).locator("#back").isVisible(), true);
  await frameOf(page, id).locator("#back").click();
  await page.waitForFunction((id) => document.getElementById(id).view === null, id, { timeout: 5000 });
  assert.equal((await boxes(page)).length, 10);
  assert.equal(await frameOf(page, id).locator("#back").isVisible(), false);
  await ctx.close();
  // touch: the first tap shows the detail, the second opens
  const t = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  await park(t.page);
  const [tx, ty] = await partPoint(t.page, id, '[data-part="prepare"]');
  await t.page.touchscreen.tap(tx, ty); await t.page.waitForTimeout(300);
  assert.equal((await state(t.page, id)).part, "prepare", "one tap should only show the detail");
  await t.page.touchscreen.tap(tx, ty);
  await t.page.waitForFunction((id) => document.getElementById(id).view === "prepare", id, { timeout: 5000 });
  await t.ctx.close();
});

test("raspberry-pi: a part with nothing inside does not open when clicked", { timeout: 60000 }, async () => {
  const { ctx, page } = await open();
  await show(page, "raspberry-pi"); await page.evaluate(() => document.getElementById("raspberry-pi").seek(0)); await page.waitForTimeout(300);
  const b = await stageBox(page, "raspberry-pi");
  const h = await hoverUntil(page, "raspberry-pi", b.x + b.width * 0.5, b.y + b.height * 0.55);
  assert.ok(h.part);
  await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.getElementById("raspberry-pi").view ?? null), null);
  assert.equal((await frameOf(page, "raspberry-pi").evaluate(() => document.querySelectorAll("#labs .lab").length)), 8);
  await ctx.close();
});

test("magnitude: dragging sideways rotates the 3D diagram", { timeout: 60000 }, async () => {
  const { ctx, page } = await open();
  await show(page, "magnitude");
  const [x, y] = await partPoint(page, "magnitude", null);
  const shot = async () => (await page.locator("#magnitude .stage").screenshot()).toString("base64");
  await page.locator("#magnitude .bar button").click();          // pause so the only change is the rotation
  await page.waitForTimeout(200); const beforeShot = await shot();
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 180, y, { steps: 12 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const s = await state(page, "magnitude");
  assert.ok(s.rotations > 0 && Math.abs(s.rotation) > 0.3, JSON.stringify(s));
  assert.notEqual(await shot(), beforeShot, "the picture did not change");
  await ctx.close();
});

test("magnitude: changing the input rebuilds it in place (no reload) and keeps the total", { timeout: 60000 }, async () => {
  const { ctx, page } = await open();
  await show(page, "magnitude");
  const frame = frameOf(page, "magnitude");
  await frame.evaluate(() => { window.__sameDocument = true; });
  assert.equal((await state(page, "magnitude")).inputs.tier1_holds, 4);
  const slider = page.locator("#magnitude .inputs input");
  await slider.focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.getElementById("magnitude").inputValues.tier1_holds === 6, null, { timeout: 5000 });
  const inside = await frame.evaluate(() => ({ same: window.__sameDocument === true, labels: document.querySelectorAll("#labs .tier").length,
    count: document.getElementById("count").textContent }));
  assert.deepEqual(inside, { same: true, labels: 3, count: "24 model layers" });
  const [x, y] = await partPoint(page, "magnitude", null);
  const holds = new Set();
  const b = await stageBox(page, "magnitude");
  for (let fy = 0.3; fy < 0.9; fy += 0.04) { await page.mouse.move(x, b.y + b.height * fy); await page.waitForTimeout(60);
    const m = /^(\S+)holds (\d+) of 24/.exec((await state(page, "magnitude")).detail); if (m) holds.add(`${m[1]}=${m[2]}`); }
  assert.ok(holds.has("GPU=6"), `tiers seen: ${[...holds]}`);
  const total = [...holds].reduce((n, h) => n + Number(h.split("=")[1]), 0);
  if (holds.size === 3) assert.equal(total, 24);
  await ctx.close();
});

test("touch: a tap on a part pauses and shows its detail; a tap elsewhere resumes", { timeout: 60000 }, async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  await show(page, "opencli");
  const [x, y] = await partPoint(page, "opencli", '[data-part="command"]');
  let s;
  for (let i = 0; i < 40 && !(s && s.part); i++) { await page.touchscreen.tap(x, y); await page.waitForTimeout(150); s = await state(page, "opencli"); }
  assert.deepEqual([s.part, s.playing], ["command", false]);
  assert.match(s.detail, /opencli hackernews/);
  const b = await stageBox(page, "opencli");
  await page.touchscreen.tap(b.x + b.width * 0.5, b.y + 6); await page.waitForTimeout(300);      // inside the artifact, on nothing
  assert.deepEqual([(await state(page, "opencli")).part, (await state(page, "opencli")).playing], [null, true]);
  for (let i = 0; i < 40 && !(s = await state(page, "opencli")).part; i++) { await page.touchscreen.tap(x, y); await page.waitForTimeout(150); }
  const h = await page.locator("h1").boundingBox();
  await page.touchscreen.tap(h.x + 20, h.y + 10); await page.waitForTimeout(300);                 // outside the artifact
  assert.deepEqual([(await state(page, "opencli")).part, (await state(page, "opencli")).playing], [null, true]);
  // the page still fits the phone: nothing sticks out sideways
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "page overflows sideways");
  await ctx.close();
});

test("only the artifact most in view plays; the others rest on their finished frame", { timeout: 90000 }, async () => {
  const { ctx, page } = await open();
  for (const id of NAMES) {
    await show(page, id); await page.waitForTimeout(700);
    const all = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await state(page, n)])));
    const playing = NAMES.filter((n) => all[n].playing);
    assert.deepEqual(playing, [id]);
    for (const n of NAMES) if (n !== id && all[n].mode === "live") assert.equal(all[n].t, 0, `${n} is not resting`);
  }
  await ctx.close();
});

test("reduced motion: nothing animates; the poster has a play button that plays the video", { timeout: 60000 }, async () => {
  const { ctx, page } = await open({ reducedMotion: "reduce" });
  await show(page, "opencli");
  const s = await state(page, "opencli");
  assert.deepEqual([s.mode, s.reason], ["fallback", "reduced-motion"]);
  assert.equal(page.frames().length, 1, "a format was loaded anyway");
  assert.equal(await page.locator("#opencli .bar").isVisible(), false);
  await page.locator("#opencli .big").click();
  await page.waitForFunction(() => { const v = document.getElementById("opencli").shadowRoot.querySelector("video"); return v && v.currentTime > 0.3; }, null, { timeout: 15000 });
  await ctx.close();
});

test("no WebGL: the 3D diagram falls back, the 2D formats still run live", { timeout: 60000 }, async () => {
  const { ctx, page } = await open({}, () => { const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : real.call(this, kind, ...a); }; });
  await show(page, "magnitude");
  const s = await state(page, "magnitude");
  assert.deepEqual([s.mode, s.reason], ["fallback", "no-webgl"]);
  await show(page, "opencli");
  assert.equal((await state(page, "opencli")).mode, "live");
  await ctx.close();
});

test("a format that fails to load falls back to the poster and video", { timeout: 60000 }, async () => {
  const { ctx, page } = await open();
  await page.evaluate(() => { const a = document.createElement("ar-artifact"); a.id = "broken";
    a.setAttribute("src", "nope/index.html?live=1"); a.setAttribute("poster", "opencli/clip.png"); a.setAttribute("video", "opencli/clip.mp4");
    a.setAttribute("load-timeout", "800"); document.querySelector("main").prepend(a); window.scrollTo(0, 0); });
  await page.waitForFunction(() => document.getElementById("broken").mode === "fallback", null, { timeout: 10000 });
  assert.equal((await state(page, "broken")).reason, "load-failed");
  assert.equal(await page.locator("#broken .big").isVisible(), true);
  await ctx.close();
});

test("no script errors and no request left the page's own server", () => {
  assert.deepEqual(problems, []);
});
