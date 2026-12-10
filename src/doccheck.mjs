// The page check: open a built document in a real browser, at desktop and phone width, and try every artifact.
// Per artifact: it goes live, its clock runs, the bar scrubs, a part can be hovered (or tapped) and shows a detail.
// Per page: no script errors, nothing requested from another server, nothing sticking out sideways.
import { chromium } from "playwright";
import { serve } from "./serve.mjs";

const SIZES = [{ name: "desktop", viewport: { width: 1200, height: 900 } },
  { name: "phone", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }];

export async function checkPage(dir) {
  const site = await serve(dir), browser = await chromium.launch(), results = [];
  try {
    for (const size of SIZES) {
      const { name, ...opts } = size;
      const ctx = await browser.newContext(opts), page = await ctx.newPage(), problems = [];
      page.on("pageerror", (e) => problems.push(`script error: ${String(e).slice(0, 160)}`));
      page.on("request", (r) => { if (!r.url().startsWith(site.url) && !/^(data|blob):/.test(r.url())) problems.push(`external request: ${r.url()}`); });
      page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url().replace(site.url, "")}`); });
      await page.goto(site.url + "/");
      const ids = await page.evaluate(() => [...document.querySelectorAll("ar-artifact")].map((a) => a.id));
      const artifacts = [];
      for (const id of ids) {
        const a = { id, live: false, plays: false, scrubs: false, hover: false, detail: "" };
        const st = () => page.evaluate((id) => { const el = document.getElementById(id);
          return { mode: el.mode, reason: el.fallbackReason, t: el.currentTime, part: el.hoverPart ?? null, detail: el.detailText }; }, id);
        await page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: "center" }), id);
        try { await page.waitForFunction((id) => document.getElementById(id).mode !== "poster", id, { timeout: 15000 }); } catch { /* reported below */ }
        const s0 = await st(); a.live = s0.mode === "live"; if (!a.live) { a.reason = s0.reason || "did not start"; artifacts.push(a); continue; }
        try { await page.waitForFunction(([id, t]) => document.getElementById(id).currentTime > t + 0.2, [id, s0.t], { timeout: 6000 }); a.plays = true; } catch { /* stays false */ }
        await page.evaluate((id) => document.getElementById(id).seek(3), id); await page.waitForTimeout(150);
        a.scrubs = Math.abs((await st()).t - 3) < 0.01;
        // park on the finished frame, then sweep until some part answers
        await page.evaluate((id) => document.getElementById(id).seek(0), id); await page.waitForTimeout(200);
        const box = await page.locator(`#${id} .stage`).boundingBox();
        sweep: for (let fy = 0.3; fy <= 0.8; fy += 0.05) for (let fx = 0.2; fx <= 0.8; fx += 0.05) {
          const x = box.x + box.width * fx, y = box.y + box.height * fy;
          if (opts.hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.move(x, y);
          await page.waitForTimeout(40);
          const s = await st(); if (s.part) { a.hover = true; a.detail = s.detail; break sweep; }
        }
        if (opts.hasTouch) await page.touchscreen.tap(5, 5); else await page.mouse.move(2, 2);
        await page.evaluate((id) => document.getElementById(id).play(), id);
        artifacts.push(a);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (overflow) problems.push("the page is wider than the screen");
      results.push({ size: name, artifacts, problems: [...new Set(problems)] });
      await ctx.close();
    }
  } finally { await browser.close(); site.server.close(); }
  const ok = results.every((r) => !r.problems.length && r.artifacts.length && r.artifacts.every((a) => a.live && a.plays && a.scrubs && a.hover && a.detail));
  return { ok, results };
}
