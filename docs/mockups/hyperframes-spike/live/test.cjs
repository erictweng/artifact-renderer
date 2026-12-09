// Interaction test for the live F13 page. Run: NODE_PATH=../../../web/node_modules node live/test.cjs
// Serves the spike folder over http (the player needs same-origin http, not file://), then drives a real mouse.
const { chromium } = require("@playwright/test");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
});
(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [], external = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => { if (!r.url().startsWith(base) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) external.push(r.url()); });
  await page.goto(base + "/live/index.html");
  await page.waitForFunction(() => window.STATE && window.STATE.ready, null, { timeout: 30000 });
  const out = {};
  const st = () => page.evaluate(() => ({ ...window.STATE, paused: document.getElementById("p").paused, t: document.getElementById("p").currentTime }));
  const box = await page.locator("#p").boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];

  // autoplay: time advances by itself
  const t0 = (await st()).t; await page.waitForTimeout(700); const t1 = (await st()).t;
  out.autoplay = { t0, t1, pass: t1 > t0 };

  // (a) scrub: seek to the finished state and keep it there
  await page.evaluate(() => document.getElementById("p").seek(7.2)); await page.waitForTimeout(300);
  out.scrub = { t: (await st()).t, pass: Math.abs((await st()).t - 7.2) < 0.1 };
  await page.evaluate(() => document.getElementById("p").play()); await page.waitForTimeout(200);
  await page.evaluate(() => document.getElementById("p").seek(4.8, { keepPlaying: true }));

  // (b) hover a tier: sweep down the middle of the stack until the composition reports a hit
  let hit = null;
  for (let fy = 0.25; fy < 0.9 && !hit; fy += 0.03) { await page.mouse.move(...at(0.5, fy), { steps: 3 }); await page.waitForTimeout(80);
    const s = await st(); if (s.lastHover) hit = { fy, name: s.lastHover, paused: s.paused }; }
  out.hover = { ...hit, pass: !!hit && hit.paused === true };
  await page.waitForTimeout(250); await page.screenshot({ path: path.join(ROOT, "out/live-hover.png") });
  const tA = (await st()).t; await page.waitForTimeout(500); const tB = (await st()).t;
  out.hover.staysPaused = Math.abs(tB - tA) < 0.02;

  // (c) drag to rotate while paused
  const [hx, hy] = at(0.5, hit ? hit.fy : 0.6);
  await page.mouse.down(); await page.mouse.move(hx + 160, hy, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(200);
  const sr = await st(); out.rotate = { events: sr.rotates, yaw: sr.yaw, pass: sr.rotates > 0 && Math.abs(sr.yaw) > 0.5 };
  await page.screenshot({ path: path.join(ROOT, "out/live-rotate.png") });

  // leave: playback resumes
  await page.mouse.move(box.x + box.width + 40, box.y + 20, { steps: 4 }); await page.waitForTimeout(600);
  const sl = await st(); out.leave = { paused: sl.paused, pass: sl.paused === false };

  // (d) change the input: GPU 4 -> 8, composition reloads with new slots
  await page.evaluate(() => { const g = document.getElementById("gpu"); g.value = "8"; g.dispatchEvent(new Event("change")); });
  await page.waitForFunction(() => window.STATE.ready, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById("p").seek(7.2)); await page.waitForTimeout(400);
  const frame = page.frames().find((f) => f.url().includes("tier1_holds=8"));
  const sb = frame ? await frame.evaluate(() => window.SB.tiers.map((t) => t.holds)) : null;
  out.input = { holds: sb, pass: !!sb && sb[0] === 8 && sb.reduce((a, b) => a + b, 0) === 24 };
  await page.screenshot({ path: path.join(ROOT, "out/live-input.png") });

  out.pageErrors = errors; out.externalRequests = [...new Set(external)];
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); server.close();
})();
