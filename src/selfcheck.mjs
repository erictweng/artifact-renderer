// Self-check: some formats measure their own text in a browser (SVG text has no box the HyperFrames layout check
// can see). Such a format declares "selfCheck": true and sets window.AR_PROBLEMS = [{code, message}] once it is
// ready; this opens the composition, waits for it, and reads that list. Runs before anything is rendered.
import { chromium } from "playwright";
import { serve } from "./serve.mjs";

export async function selfCheck(workdir, { timeoutMs = 20000 } = {}) {
  const site = await serve(workdir), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push({ code: "script_error", message: String(e) }));
    await page.goto(`${site.url}/index.html`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === "1" && Array.isArray(window.AR_PROBLEMS), null, { timeout: timeoutMs });
    const problems = await page.evaluate(() => window.AR_PROBLEMS);
    // a problem is an error unless the format marks it a warning (shown, but the render goes on)
    const item = (p) => ({ code: String(p.code), message: String(p.message) });
    const all = errors.concat(problems.filter((p) => p.severity !== "warning").map(item));
    return { ok: all.length === 0, errors: all, warnings: problems.filter((p) => p.severity === "warning").map(item) };
  } catch (e) {
    return { ok: false, warnings: [], errors: [{ code: "self_check_failed", message: String(e.message || e).slice(0, 300) }] };
  } finally {
    await browser.close(); site.server.close();
  }
}
