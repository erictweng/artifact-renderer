// The remote pointer and ?whole=1 (gesture control): a page outside the frame asks what is under a spot, sets the
// highlight itself and moves the object between whole and apart, all by message. Builds one breakdown (no video).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { ROOT, loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { buildArtifact } from "../src/live.mjs";
import { serve } from "../src/serve.mjs";

let browser, site;
const sb = { format: "breakdown", slots: { object: { value: "nintendo-game-boy" }, title: { value: "Inside a Game Boy" } } };

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "ar-remote-")), formats = loadFormats();
  const v = validate(sb, formats); assert.ok(v.ok, JSON.stringify(v.errors));
  await buildArtifact(sb, v.values, formats.breakdown, join(dir, "gb"), "gb", { video: false });
  // a host page: embeds the format and keeps every message it sends
  writeFileSync(join(dir, "host.html"), `<!doctype html><html><body style="margin:0">
<iframe id="f" style="width:1440px;height:960px;border:0"></iframe>
<script>
  window.got = []; addEventListener("message", (e) => { if (e.data && e.data.source === "ar-format") got.push(e.data); });
  window.send = (m) => document.getElementById("f").contentWindow.postMessage(Object.assign({ source: "ar-player" }, m), "*");
  document.getElementById("f").src = "gb/index.html?live=1" + location.search.replace("?", "&");
</script></body></html>`);
  site = await serve(dir);
  browser = await chromium.launch();
}, { timeout: 180000 });
after(async () => { if (browser) await browser.close(); if (site) site.server.close(); });

async function open(query = "") {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${site.url}/host.html${query}`);
  await page.waitForFunction(() => got.some((m) => m.type === "ready"), null, { timeout: 60000 });
  const frame = page.frames().find((f) => f.url().includes("/gb/index.html"));
  const ask = async (x, y, req) => { await page.evaluate(([x, y, req]) => send({ type: "pick", x, y, req }), [x, y, req]);
    await page.waitForFunction((req) => got.some((m) => m.type === "picked" && m.req === req), req);
    return page.evaluate((req) => got.find((m) => m.type === "picked" && m.req === req).part, req); };
  // the first point down the middle that hits something
  const firstHit = async (tag) => { for (let k = 0; k < 12; k++) { const p = await ask(0.5, 0.35 + k * 0.04, `${tag}${k}`); if (p) return p; } return null; };
  return { page, frame, ask, firstHit, errors };
}

test("plain live page is unchanged: starts apart, pick names a part, empty space picks nothing", { timeout: 60000 }, async () => {
  const { page, frame, ask, firstHit, errors } = await open();
  assert.equal(await frame.evaluate(() => document.documentElement.dataset.together), "0");
  const part = await firstHit("a");
  assert.ok(part && part !== "object", `expected a part id, got ${part}`);
  assert.equal(await ask(0.02, 0.02, "corner"), null);
  assert.deepEqual(errors, []); await page.close();
});

test("?whole=1 starts whole and picks the whole object; highlight replies with its name; together=0 takes it apart", { timeout: 60000 }, async () => {
  const { page, frame, ask, firstHit, errors } = await open("?whole=1");
  assert.equal(await frame.evaluate(() => document.documentElement.dataset.together), "1");
  assert.equal(await frame.evaluate(() => document.getElementById("whole").textContent), "Take it apart");
  assert.equal(await firstHit("w"), "object");
  assert.equal(await ask(0.02, 0.02, "wc"), null);

  // picking highlights nothing by itself
  assert.equal(await page.evaluate(() => got.filter((m) => m.type === "hover").length), 0);
  await page.evaluate(() => send({ type: "highlight", part: "object" }));
  await page.waitForFunction(() => got.some((m) => m.type === "hover" && m.part === "object"));
  const d = await page.evaluate(() => got.find((m) => m.type === "hover" && m.part === "object").detail);
  const lib = JSON.parse(readFileSync(join(ROOT, "objects", "nintendo-game-boy.json"), "utf8"));
  assert.equal(d.title, lib.name);   // the library's own name, not a part's
  assert.equal(d.text, lib.caption || "");
  await page.evaluate(() => send({ type: "highlight", part: null }));
  await page.waitForFunction(() => got.some((m) => m.type === "hover" && m.part === null));

  await page.evaluate(() => send({ type: "together", value: 0 }));
  await page.waitForFunction(() => got.some((m) => m.type === "together" && m.value === 0), null, { timeout: 5000 });
  assert.equal(await frame.evaluate(() => document.documentElement.dataset.together), "0");
  const part = await firstHit("p");
  assert.ok(part && part !== "object", `apart: expected a part id, got ${part}`);
  await page.evaluate(() => send({ type: "together", value: 1 }));
  await page.waitForFunction(() => got.some((m) => m.type === "together" && m.value === 1), null, { timeout: 5000 });
  assert.equal(await firstHit("q"), "object");
  assert.deepEqual(errors, []); await page.close();
});

test("zoom: eases to the factor (clamped 1..3) toward the anchor, keeps it across apart/whole, and 1 goes back", { timeout: 60000 }, async () => {
  const { page, frame, firstHit, errors } = await open("?whole=1");
  const zoomed = () => frame.evaluate(() => document.documentElement.dataset.zoom);
  const zoom = async (factor, anchor, want) => {
    await page.evaluate(([factor, anchor]) => send({ type: "zoom", factor, anchor }), [factor, anchor]);
    await frame.waitForFunction((w) => document.documentElement.dataset.zoom === w, want, { timeout: 5000 });
  };
  assert.equal(await zoomed(), "1.00");
  const before = await page.screenshot();
  await zoom(2, "object", "2.00");
  assert.equal(await page.evaluate(() => got.filter((m) => m.type === "zoom").pop().value), 2);
  assert.notDeepEqual(await page.screenshot(), before, "the view should change when zoomed");
  assert.equal(await firstHit("z"), "object");                 // picking still works through the zoomed camera
  await zoom(9, "object", "3.00");                              // clamped
  await page.evaluate(() => send({ type: "together", value: 0 }));
  await page.waitForFunction(() => got.some((m) => m.type === "together" && m.value === 0), null, { timeout: 5000 });
  assert.equal(await zoomed(), "3.00");                         // taking it apart keeps the zoom
  const part = await firstHit("zp");
  assert.ok(part && part !== "object", `apart and zoomed: expected a part id, got ${part}`);
  await zoom(1, null, "1.00");
  await zoom(1.5, part, "1.50");                                // a fresh zoom anchors on a part
  await zoom(0.2, null, "1.00");                                // below 1 is 1
  assert.deepEqual(errors, []); await page.close();
});

test("a plain live page stays at 1x until asked to zoom", { timeout: 60000 }, async () => {
  const { page, frame, errors } = await open();
  await page.waitForTimeout(300);
  assert.equal(await frame.evaluate(() => document.documentElement.dataset.zoom), "1.00");
  assert.equal(await page.evaluate(() => got.filter((m) => m.type === "zoom").length), 0);
  assert.deepEqual(errors, []); await page.close();
});

test("picked says whether the spot is inside the object's footprint: gaps between apart pieces count, far corners don't", { timeout: 60000 }, async () => {
  const { page, errors } = await open();   // starts apart
  const ask = async (x, y, req) => { await page.evaluate(([x, y, req]) => send({ type: "pick", x, y, req }), [x, y, req]);
    await page.waitForFunction((req) => got.some((m) => m.type === "picked" && m.req === req), req);
    return page.evaluate((req) => got.find((m) => m.type === "picked" && m.req === req), req); };
  assert.equal((await ask(0.01, 0.99, "c")).inside, false);
  // sweep a row through the middle: some spots miss every piece but are still inside the footprint
  const row = []; for (let k = 0; k <= 40; k++) row.push(await ask(0.2 + k * 0.015, 0.5, `r${k}`));
  assert.ok(row.every((m) => !m.part || m.inside), "every spot on a piece is inside");
  assert.ok(row.some((m) => !m.part && m.inside), "a gap between pieces is still inside the footprint");
  assert.deepEqual(errors, []); await page.close();
});

test("rotate turns the view by radians and replies with the angle; a pick still finds the object afterwards", { timeout: 60000 }, async () => {
  const { page, frame, firstHit, errors } = await open("?whole=1");
  const before = await page.screenshot();
  await page.evaluate(() => send({ type: "rotate", delta: 0.5 }));
  await page.waitForFunction(() => got.some((m) => m.type === "rotate"));
  await page.evaluate(() => send({ type: "rotate", delta: 0.25 }));
  await page.waitForFunction(() => got.filter((m) => m.type === "rotate").length === 2);
  assert.equal(await page.evaluate(() => got.filter((m) => m.type === "rotate").pop().value.toFixed(2)), "0.75");
  assert.equal(await frame.evaluate(() => document.documentElement.dataset.yaw), "0.750");
  assert.notDeepEqual(await page.screenshot(), before, "the view should turn");
  assert.equal(await firstHit("t"), "object");
  assert.deepEqual(errors, []); await page.close();
});

test("?overlay=1: see-through page (no backdrop, floor, title or buttons) that still picks, zooms and comes apart", { timeout: 60000 }, async () => {
  const { page, frame, firstHit, errors } = await open("?whole=1&overlay=1");
  const look = await frame.evaluate(() => ({
    overlay: document.documentElement.classList.contains("overlay"),
    bg: [document.documentElement, document.body, document.getElementById("stage")].map((e) => getComputedStyle(e).backgroundColor),
    hidden: ["head", "cap", "btns"].map((id) => getComputedStyle(document.getElementById(id)).display),
  }));
  assert.equal(look.overlay, true);
  assert.deepEqual(look.bg, ["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)"]);
  assert.deepEqual(look.hidden, ["none", "none", "none"]);
  // the 3D canvas is see-through where the object isn't: alpha 0 in a corner, opaque somewhere down the middle
  await page.waitForTimeout(300);
  const alpha = await frame.evaluate(() => {
    const gl = document.querySelector("#gl canvas"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
    const x = c.getContext("2d"); x.drawImage(gl, 0, 0);
    const at = (fx, fy) => x.getImageData(Math.floor(fx * c.width), Math.floor(fy * c.height), 1, 1).data[3];
    let mid = 0; for (let k = 0; k < 20; k++) mid = Math.max(mid, at(0.5, 0.3 + k * 0.02));
    return { corner: at(0.01, 0.99), mid };
  });
  assert.equal(alpha.corner, 0, "corner should be see-through");
  assert.equal(alpha.mid, 255, "the object should be opaque");
  assert.equal(await firstHit("o"), "object");
  await page.evaluate(() => send({ type: "together", value: 0 }));
  await page.waitForFunction(() => got.some((m) => m.type === "together" && m.value === 0), null, { timeout: 5000 });
  assert.deepEqual(errors, []); await page.close();
});

test("a plain live page has no overlay class and keeps its backdrop", { timeout: 60000 }, async () => {
  const { page, frame, errors } = await open();
  assert.equal(await frame.evaluate(() => document.documentElement.classList.contains("overlay")), false);
  assert.notEqual(await frame.evaluate(() => getComputedStyle(document.getElementById("stage")).backgroundColor), "rgba(0, 0, 0, 0)");
  assert.deepEqual(errors, []); await page.close();
});

test("zooming into one part disintegrates the others, tied to the zoom (gone by 1.5×), and they rebuild on the way out", { timeout: 90000 }, async () => {
  const { page, frame, ask, firstHit, errors } = await open("?overlay=1");   // starts apart
  const dis = () => frame.evaluate(() => document.documentElement.dataset.dissolve);
  const zoomTo = async (factor, anchor, want) => {
    await page.evaluate(([factor, anchor]) => send({ type: "zoom", factor, anchor }), [factor, anchor]);
    await frame.waitForFunction((w) => document.documentElement.dataset.dissolve === w, want, { timeout: 8000 });
  };
  const part = await firstHit("d");
  assert.ok(part && part !== "object");
  assert.equal(await dis(), "0.00");
  await zoomTo(1.25, part, "0.50");                                    // halfway to 1.5×: half gone
  await zoomTo(2, part, "1.00");                                       // past 1.5×: gone
  // the dust can't be touched: every hit on a sweep is the kept part (or nothing)
  const hits = new Set(); for (let k = 0; k < 30; k++) hits.add(await ask(0.2 + k * 0.02, 0.5, `s${k}`));
  hits.delete(null); assert.deepEqual([...hits].filter((h) => h !== part), []);
  await zoomTo(1, null, "0.00");                                       // back out: rebuilt
  const back = new Set(); for (let k = 0; k < 30; k++) back.add(await ask(0.2 + k * 0.02, 0.5, `b${k}`));
  back.delete(null); assert.ok(back.size > 1, "other parts can be picked again");
  await zoomTo(2, "object", "0.00");                                   // the whole object: nothing disintegrates
  assert.deepEqual(errors, []); await page.close();
});


test("tilt turns on any axis (yaw: front moves left; pitch: front tips down; roll: clockwise on screen), spin slows to a stop, resetPose undoes both", { timeout: 90000 }, async () => {
  const { page, frame, firstHit, errors } = await open("?overlay=1");   // starts apart
  await page.waitForTimeout(400);
  const where = () => frame.evaluate(() => window.__arWhere());
  const ds = () => frame.evaluate(() => ({ ...document.documentElement.dataset }));
  const tilt = async (yaw, pitch, roll) => { const n = await page.evaluate(() => got.filter((m) => m.type === "tilt").length);
    await page.evaluate(([yaw, pitch, roll]) => send({ type: "tilt", yaw, pitch, roll }), [yaw, pitch, roll]);
    await page.waitForFunction((n) => got.filter((m) => m.type === "tilt").length > n, n); await page.waitForTimeout(100); };
  const near = (ps) => ps.reduce((a, b) => (b.depth < a.depth ? b : a));
  let w0 = await where(); const front = near(w0).id, at = (ps, id) => ps.find((p) => p.id === id).xy;
  await tilt(0.2, 0, 0); let w1 = await where();
  assert.ok(at(w1, front)[0] < at(w0, front)[0] - 5, "yaw > 0: the front part moves left");
  w0 = w1; await tilt(0, 0.2, 0); w1 = await where();
  assert.ok(at(w1, front)[1] > at(w0, front)[1] + 5, "pitch > 0: the front part moves down");
  w0 = w1; await tilt(0, 0, 0.2); w1 = await where();
  const ang = (xy) => Math.atan2(xy[1] - 480, xy[0] - 720);
  const turned = w0.map((p, i) => { let d = ang(w1[i].xy) - ang(p.xy); return Math.atan2(Math.sin(d), Math.cos(d)); });
  assert.ok(turned.every((d) => Math.abs(d - 0.2) < 0.03), `roll 0.2: every part turns 0.2 rad clockwise about the middle (${turned.map((d) => d.toFixed(3))})`);
  let d = await ds(); assert.deepEqual([d.yaw, d.pitch, d.roll], ["0.200", "0.200", "0.200"]);
  await page.evaluate(() => send({ type: "resetPose" }));
  await frame.waitForFunction(() => { const d = document.documentElement.dataset; return d.yaw === "0.000" && d.pitch === "0.000" && d.roll === "0.000"; }, null, { timeout: 3000 });
  // spin: a 4 rad/s flick turns it clockwise and friction brings it to rest after about 4 × 0.9 = 3.6 rad
  await page.evaluate(() => send({ type: "spin", speed: 4 }));
  await frame.waitForFunction(() => Number(document.documentElement.dataset.spin) > 1, null, { timeout: 2000 });
  await frame.waitForFunction(() => document.documentElement.dataset.spin === "0.00", null, { timeout: 12000 });
  d = await ds(); assert.ok(Number(d.spun) > 3 && Number(d.spun) < 4, `spun to ${d.spun}`);
  // stopSpin brakes a spin within ~0.25 s and keeps the angle reached
  await page.evaluate(() => send({ type: "spin", speed: 6 }));
  await frame.waitForFunction(() => Number(document.documentElement.dataset.spin) > 3, null, { timeout: 2000 });
  const t0 = Date.now(); await page.evaluate(() => send({ type: "stopSpin" }));
  await frame.waitForFunction(() => document.documentElement.dataset.spin === "0.00", null, { timeout: 2000 });
  assert.ok(Date.now() - t0 < 900, "stopped quickly");
  const held = (await ds()).spun; await page.waitForTimeout(300); assert.equal((await ds()).spun, held, "stays where it stopped");
  // a second flick the other way adds: it ends up back near the start
  await page.evaluate(() => send({ type: "spin", speed: -4 }));
  await frame.waitForFunction(() => Number(document.documentElement.dataset.spin) < -1, null, { timeout: 2000 });
  await page.evaluate(() => send({ type: "resetPose" }));   // reset also stops a spin
  await frame.waitForFunction(() => document.documentElement.dataset.turn === "0.000", null, { timeout: 3000 });
  await page.waitForTimeout(300); assert.equal((await ds()).yaw, "0.000"); assert.equal((await ds()).turn, "0.000");
  assert.ok(await firstHit("p"), "still picks");
  assert.deepEqual(errors, []); await page.close();
});


test("brush turns the object itself about its middle: yaw = front moves right, pitch = front moves down, all the way round (no clamp)", { timeout: 90000 }, async () => {
  const { page, frame, firstHit, errors } = await open("?overlay=1");
  await page.waitForTimeout(400);
  const where = () => frame.evaluate(() => window.__arWhere());
  const brush = async (yaw, pitch) => { await page.evaluate(([yaw, pitch]) => send({ type: "brush", yaw, pitch }), [yaw, pitch]); await page.waitForTimeout(150); };
  const near = (ps) => ps.reduce((a, b) => (b.depth < a.depth ? b : a));
  const pivotAndRadii = () => frame.evaluate(() => window.__arPivot());
  const r0 = await pivotAndRadii();
  let w0 = await where(); const front = near(w0).id, at = (ps, id) => ps.find((p) => p.id === id).xy;
  await brush(0.25, 0); let w1 = await where();
  assert.ok(at(w1, front)[0] > at(w0, front)[0] + 5, "yaw > 0: the front part moves right");
  w0 = w1; await brush(0, 0.25); w1 = await where();
  assert.ok(at(w1, front)[1] > at(w0, front)[1] + 5, "pitch > 0: the front part moves down");
  // over the top: a half turn down is allowed (it was clamped short of straight down before)
  for (let k = 0; k < 6; k++) await brush(0, 0.5);
  assert.ok(Number(await frame.evaluate(() => document.documentElement.dataset.turn)) > 2.5, "turned past upside down");
  // about its middle: the pivot stayed put and every part kept its distance from it
  const r1 = await pivotAndRadii();
  assert.ok(Math.hypot(r1.p[0] - r0.p[0], r1.p[1] - r0.p[1], r1.p[2] - r0.p[2]) < 1e-6, "pivot fixed");
  r0.r.forEach((d, i) => assert.ok(Math.abs(d - r1.r[i]) < 1e-3, "distance to the middle kept"));
  // fling keeps it turning on both axes, then friction stops it
  await page.evaluate(() => send({ type: "fling", yaw: 0, pitch: 3 }));
  await frame.waitForFunction(() => Math.abs(Number(document.documentElement.dataset.spin)) > 1, null, { timeout: 2000 });
  await frame.waitForFunction(() => document.documentElement.dataset.spin === "0.00", null, { timeout: 12000 });
  await page.evaluate(() => send({ type: "resetPose" }));
  await frame.waitForFunction(() => document.documentElement.dataset.turn === "0.000", null, { timeout: 3000 });
  assert.ok(await firstHit("b"), "still picks");
  assert.deepEqual(errors, []); await page.close();
});
