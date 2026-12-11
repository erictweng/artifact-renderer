// Check first, then store: the score is worked out by opening every source here (a local page in these tests),
// 80% or more with no weak line goes into the library, anything else waits for a person. No model, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ROOT } from "../src/formats.mjs";
import { OBJECTS_DIR, validateObject, isDraft, objectIds } from "../src/objects.mjs";
import { grade, settle, approve, reject, savePending, setState, getState, queueCheck, linesOf, norm, quoteOnPage, reviewItems, MAX_CHECKS, checkPrompt } from "../src/factcheck.mjs";
import { draft } from "../src/draft.mjs";

const pi = () => JSON.parse(readFileSync(join(ROOT, "objects", "raspberry-pi.json"), "utf8"));
let site, base;
const pages = {};
test.before(async () => {
  site = createServer((req, res) => {
    const p = pages[req.url];
    if (!p) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": "text/html" }); res.end(p);
  });
  await new Promise((ok) => site.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${site.address().port}`;
});
test.after(() => site.close());

// a temp pending + library, and a checked object whose every line is stated (in other markup) on one source page
function setup(name) {
  const root = mkdtempSync(join(tmpdir(), "ar-fc-")), o = { pending: join(root, "pending"), library: join(root, "objects"), build: false };
  mkdirSync(o.pending); mkdirSync(o.library);
  const c = { ...pi(), id: name, name: `Test ${name}` };
  savePending({ ...c, status: "draft", caption: "Simplified · facts unchecked" }, { thing: name }, o);
  writeFileSync(join(o.pending, name, "checked.json"), JSON.stringify(c));
  const lines = linesOf(c);
  pages[`/${name}`] = `<html><body><script>var x="not text"</script>${lines.map((l) => `<p>Spec &amp; facts: <b>${l.text.replace(/&/g, "&amp;")}</b></p>`).join("\n")}</body></html>`;
  const facts = lines.map((l) => ({ where: l.where, text: l.text, source: `${base}/${name}`, quote: l.text, confidence: 0.9 }));
  const save = (f) => writeFileSync(join(o.pending, name, "facts.json"), JSON.stringify(f));
  save(facts);
  return { o, c, lines, facts, save };
}

test("words are matched on the page as text: markup, entities, case, thousands commas and dashes do not matter", () => {
  const page = norm("<p>The battery is <b>4,310&nbsp;mAh</b> — Li‑ion</p>".replace(/<[^>]+>/g, " ").replace("&nbsp;", " "));
  assert.ok(quoteOnPage("the battery is 4310 mAh", page));
  assert.ok(!quoteOnPage("the battery is 4320 mAh", page));
  assert.ok(!quoteOnPage("battery", page));   // two words or fewer prove nothing
});

test("every line sourced and found on its page: it goes into the library by itself", async () => {
  const { o, lines } = setup("all-good");
  const g = await grade("all-good", o);
  assert.equal(g.lines.length, lines.length);
  assert.ok(g.lines.every((l) => l.score === 0.9), JSON.stringify(g.lines.filter((l) => l.score !== 0.9)).slice(0, 300));
  assert.equal(g.score, 0.9); assert.ok(g.pass);
  const s = await settle("all-good", o);
  assert.equal(s.state, "in_library");
  const stored = JSON.parse(readFileSync(join(o.library, "all-good.json"), "utf8"));
  assert.ok(validateObject(stored, "all-good").ok); assert.ok(!isDraft(stored));
  assert.deepEqual(stored.check, { score: 0.9, by: "check", date: stored.check.date });
  assert.equal(JSON.parse(readFileSync(join(o.library, "checks", "all-good.json"), "utf8")).lines.length, lines.length);   // the evidence is kept
});

test("words not on the page, a number not in the words, a line with no source: each lowers the score, and it is held", async () => {
  const { o, facts, save } = setup("some-bad");
  const noNum = facts.findIndex((f) => !/\d/.test(f.text));
  facts[noNum].quote = "words that are nowhere on that page at all";                    // not found: x0.25
  const withNum = facts.findIndex((f, i) => i !== noNum && i !== 2 && /\d/.test(f.text));
  facts[withNum].quote = facts[withNum].text.replace(/\d+/g, "").trim() || "no numbers here at all";   // found? numbers missing: x0.5
  pages["/some-bad"] += `<p>${facts[withNum].quote}</p>`;
  const gone = [0, 1, 2, 3].find((i) => i !== noNum && i !== withNum);
  save(facts.filter((_, i) => i !== gone));                                               // this line has no source: 0
  const g = await grade("some-bad", o), by = Object.fromEntries(g.lines.map((l) => [l.where, l]));
  assert.equal(by[facts[noNum].where].score, 0.23); assert.match(by[facts[noNum].where].why, /not on the page/);
  assert.equal(by[facts[withNum].where].score, 0.45); assert.match(by[facts[withNum].where].why, /not in the quoted words/);
  assert.equal(by[facts[gone].where].score, 0); assert.match(by[facts[gone].where].why, /no source/);
  assert.ok(!g.pass);
  const s = await settle("some-bad", o);
  assert.equal(s.state, "held"); assert.ok(!existsSync(join(o.library, "some-bad.json")));
  assert.ok(s.problems.some((p) => /under 50%/.test(p) || /under 80%/.test(p)));
  // a person decides: approve puts it in, marked as approved by a person
  const a = await approve("some-bad", o);
  assert.equal(a.state, "in_library");
  assert.equal(JSON.parse(readFileSync(join(o.library, "some-bad.json"), "utf8")).check.by, "person");
});

test("a high average does not hide one weak line; a checker that marks itself sure does not pass unfound words", async () => {
  const { o, facts, save } = setup("one-weak");
  facts.forEach((f) => { f.confidence = 1; }); facts[0].quote = "this sentence is not on the page anywhere";
  save(facts);
  const g = await grade("one-weak", o);
  assert.ok(g.score >= 0.8, `average ${g.score}`);
  assert.ok(!g.pass); assert.match(g.problems.join(" "), /under 50%/);
  const s = await settle("one-weak", o);
  assert.equal(s.state, "held");
  assert.equal(reject("one-weak", o).state, "rejected");
  assert.throws(() => reject("one-weak", o), /not waiting/);
  await assert.rejects(approve("one-weak", o), /not held/);
});

test("a check that left the object invalid, a draft, or with no facts list is held, whatever the lines say", async () => {
  const { o, c } = setup("broken");
  writeFileSync(join(o.pending, "broken", "checked.json"), JSON.stringify({ ...c, status: "draft", caption: "Simplified · unchecked" }));
  let g = await grade("broken", o);
  assert.ok(!g.pass); assert.match(g.problems.join(" "), /still marked as a draft/);
  writeFileSync(join(o.pending, "broken", "checked.json"), JSON.stringify(c));
  writeFileSync(join(o.pending, "broken", "facts.json"), "not json");
  g = await grade("broken", o);
  assert.equal(g.score, 0); assert.match(g.problems.join(" "), /no facts list/);
  const items = reviewItems(o);
  assert.equal(items[0].id, "broken"); assert.equal(items[0].canApprove, true);
});

test("at most a few checks run at once; the rest wait in the queue", () => {
  const root = mkdtempSync(join(tmpdir(), "ar-q-")), o = { pending: join(root, "pending") };
  mkdirSync(o.pending);
  const started = [], start = (id) => { started.push(id); setState(id, { state: "checking" }, o); };
  for (let i = 0; i < MAX_CHECKS + 2; i++) { savePending({ ...pi(), id: `q${i}`, status: "draft" }, { thing: `q${i}` }, o); queueCheck(`q${i}`, o, start); }
  assert.equal(started.length, MAX_CHECKS);
  assert.equal(getState(`q${MAX_CHECKS}`, o).state, "queued");
  setState("q0", { state: "held" }, o); queueCheck(`q${MAX_CHECKS}`, o, start);
  assert.equal(started.length, MAX_CHECKS + 1);
});

test("a draft is never written to the library; asking again shows the waiting draft instead of drafting twice", async () => {
  const root = mkdtempSync(join(tmpdir(), "ar-d-")), pending = join(root, "pending");
  mkdirSync(pending);
  const before = readdirSync(OBJECTS_DIR).sort();
  const o = { ...pi(), id: "test-gadget", name: "Test Gadget", caption: "Simplified model · facts unchecked", status: "draft" };
  let calls = 0;
  const firstCall = async () => { calls++; return { obj: structuredClone(o), text: "", usd: 0 }; };
  const r = await draft("a test gadget", { check: false, firstCall, pending });
  assert.equal(r.state, "drafted"); assert.equal(r.id, "test-gadget");
  assert.deepEqual(readdirSync(OBJECTS_DIR).sort(), before);
  assert.ok(!objectIds().includes("test-gadget"));
  assert.ok(existsSync(join(pending, "test-gadget", "draft.json")));
  assert.ok(existsSync(join(ROOT, "out", "live", "draft", "test-gadget", "index.html")));   // still drawn
  const again = await draft("Test Gadget", { check: false, firstCall, pending });
  assert.equal(calls, 1); assert.equal(again.reused, true); assert.equal(again.draft, true);
  rmSync(join(ROOT, "out", "live", "draft", "test-gadget"), { recursive: true, force: true });
});

test("the library holds only checked objects", () => {
  for (const id of objectIds()) {
    const o = JSON.parse(readFileSync(join(OBJECTS_DIR, `${id}.json`), "utf8"));
    assert.ok(!isDraft(o), `${id} is a draft`);
    assert.ok(validateObject(o, id).ok, id);
  }
});

test("the check prompt keeps the worker out of the library and asks for words copied from each page", () => {
  const p = checkPrompt("x");
  assert.match(p, /Do not touch objects\//); assert.match(p, /pending\/x\/facts\.json/); assert.match(p, /copied exactly/); assert.match(p, /ar\.mjs grade x --dry/);
});
