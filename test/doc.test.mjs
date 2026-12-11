// Documents: the text format, the checks that run before anything renders, and one real build checked in a browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { ROOT } from "../src/formats.mjs";
import { parseDoc, checkDoc, inline, pageHtml, buildDoc } from "../src/doc.mjs";
import { checkPage } from "../src/doccheck.mjs";
import { serve } from "../src/serve.mjs";

const SAMPLE = join(ROOT, "examples", "docs", "pi-weather-station.doc.md");
const pi = '```artifact pi\n{ "format": "breakdown", "slots": { "object": { "value": "raspberry-pi" }, "title": { "value": "A Pi" } } }\n```';
const codes = (r) => r.errors.map((e) => [e.line, e.code]);

test("the text format: title, sections, paragraphs, lists, code and artifact blocks", () => {
  const d = parseDoc(`# Title\n\nFirst line\nsame paragraph.\n\n## Part one\n- a\n- b\n\n${pi}\n\n\`\`\`\nplain code\n\`\`\`\n`);
  assert.equal(d.title, "Title");
  assert.deepEqual(d.blocks.map((b) => b.type), ["p", "h2", "list", "artifact", "code"]);
  assert.equal(d.blocks[0].text, "First line same paragraph.");
  assert.deepEqual(d.blocks[2].items, ["a", "b"]);
  assert.deepEqual([d.blocks[3].id, d.blocks[3].line, d.blocks[3].storyboard.format], ["pi", 10, "breakdown"]);
  assert.deepEqual(d.errors, []);
});

test("prose is text, never HTML", () => {
  assert.equal(inline('<img src=x onerror="alert(1)"> & **bold** `a<b`'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; <strong>bold</strong> <code>a&lt;b</code>');
  assert.equal(inline("[site](https://example.com/a)"), '<a href="https://example.com/a" rel="noopener">site</a>');
  assert.equal(inline("[x](javascript:alert(1))"), "[x](javascript:alert(1))");
  const html = pageHtml(checkDoc(`# A <script>alert(1)</script> title\n\n<b>hi</b>\n\n${pi}\n`));
  assert.ok(!html.includes("<script>alert(1)</script>") && !html.includes("<b>hi</b>"));
  assert.equal((html.match(/<script/g) || []).length, 1, "the only script on the page is the player");
});

test("mistakes in the file are reported with their line", () => {
  assert.deepEqual(codes(parseDoc("no title here\n")), [[1, "no_title"]]);
  assert.deepEqual(codes(parseDoc("# T\n\n```artifact a\n{}\n")), [[3, "unclosed_block"]]);
  assert.deepEqual(codes(parseDoc('# T\n\n```artifact a\n{\n  "format": "terminal",\n  oops\n}\n```\n')), [[6, "bad_json"]]);
  assert.deepEqual(codes(parseDoc("# T\n\n```artifact\n{}\n```\n")), [[3, "bad_artifact_id"]]);
  assert.deepEqual(codes(parseDoc(`# T\n\n${pi}\n\n${pi}\n`)), [[7, "duplicate_artifact_id"]]);
  assert.deepEqual(codes(parseDoc("# T\n\n# Another\n\n### deep\n")), [[3, "second_title"], [5, "heading_too_deep"]]);
});

test("a block that names a format, slot or object that does not exist fails the check, and says which", () => {
  const bad = (sb) => checkDoc(`# T\n\n\`\`\`artifact x\n${JSON.stringify(sb)}\n\`\`\`\n`);
  let r = bad({ format: "hologram", slots: {} });
  assert.deepEqual(codes(r), [[3, "unknown_format"]]); assert.match(r.errors[0].message, /artifact "x".*hologram/);
  r = bad({ format: "breakdown", slots: { object: { value: "toaster" }, title: { value: "x" } } });
  assert.deepEqual(codes(r), [[3, "unknown_object"]]); assert.match(r.errors[0].message, /raspberry-pi/);
  r = bad({ format: "breakdown", slots: { object: { value: "raspberry-pi" }, title: { value: "x" }, sparkle: { value: "y" } } });
  assert.deepEqual(codes(r), [[3, "unknown_slot"]]);
  r = bad({ format: "terminal", slots: { name: { value: "n" }, tagline: { value: "t" }, command: { value: "ls", illustrative: true }, log1: { value: "l" }, result1: { value: "r" }, badge: { value: "b" } } });
  assert.deepEqual(codes(r), [[3, "no_illustrative_caption"]], "made-up values must carry a caption");
});

test("a document that fails the check renders nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ar-doc-bad-")), file = join(dir, "bad.doc.md"), out = join(dir, "out");
  writeFileSync(file, `# T\n\n${pi}\n\n\`\`\`artifact y\n{ "format": "hologram", "slots": {} }\n\`\`\`\n`);
  const r = await buildDoc(file, out);
  assert.deepEqual([r.ok, r.stage, r.errors[0].code], [false, "check", "unknown_format"]);
  assert.equal(existsSync(out), false);
});

test("the sample document is valid and uses three different formats", () => {
  const d = checkDoc(readFileSync(SAMPLE, "utf8"));
  assert.deepEqual(d.errors, []);
  assert.deepEqual(d.blocks.filter((b) => b.type === "artifact").map((b) => b.format.id), ["drawing", "breakdown", "terminal"]);
});

test("the sample document builds into one page and every artifact passes the browser check on desktop and phone", { timeout: 300000 }, async () => {
  const out = join(mkdtempSync(join(tmpdir(), "ar-doc-")), "page");
  const r = await buildDoc(SAMPLE, out);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(readdirSync(out).sort(), ["ar-artifact.js", "idea", "index.html", "pi", "reading"]);
  for (const id of ["idea", "pi", "reading"]) for (const f of ["index.html", "clip.mp4", "clip.png"]) assert.ok(existsSync(join(out, id, f)), `${id}/${f}`);

  const c = await checkPage(out);
  assert.equal(c.ok, true, JSON.stringify(c.results, null, 1));
  assert.deepEqual(c.results.map((x) => [x.size, x.artifacts.length, x.problems]), [["desktop", 3, []], ["phone", 3, []]]);

  // keyboard: tab to an artifact, space pauses it, space again plays
  const site = await serve(out), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } }); await page.goto(site.url);
    await page.waitForFunction(() => document.getElementById("idea").playing === true, null, { timeout: 15000 });
    await page.locator("#idea").focus(); await page.waitForTimeout(200);          // focusing may scroll it into view
    const y0 = await page.evaluate(() => window.scrollY);
    await page.keyboard.press(" "); await page.waitForTimeout(150);
    const t1 = await page.evaluate(() => document.getElementById("idea").currentTime); await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.getElementById("idea").currentTime), t1, "space did not pause");
    assert.equal(await page.evaluate(() => window.scrollY), y0, "space scrolled the page");
    await page.keyboard.press(" "); await page.waitForTimeout(400);
    assert.ok((await page.evaluate(() => document.getElementById("idea").currentTime)) > t1, "space did not resume");
  } finally { await browser.close(); site.server.close(); }
});

test("the page check fails a page with a broken artifact", { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "ar-doc-broken-"));
  writeFileSync(join(dir, "ar-artifact.js"), readFileSync(join(ROOT, "player", "ar-artifact.js")));
  writeFileSync(join(dir, "index.html"), `<!doctype html><meta charset="utf-8"><body><ar-artifact id="gone" src="gone/index.html?live=1" load-timeout="1000"></ar-artifact><script src="ar-artifact.js"></script>`);
  const c = await checkPage(dir);
  assert.equal(c.ok, false);
  assert.deepEqual(c.results[0].artifacts.map((a) => [a.id, a.live, a.reason]), [["gone", false, "load-failed"]]);
});
