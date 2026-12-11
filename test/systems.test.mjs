// System library (systems/<id>.json), the shared layout and the flow format's slots. Run: node --test test/systems.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ROOT, loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { loadSystems, loadSystem, validateSystem, verifySources, forPage, MAX } from "../src/systems.mjs";
import { layout, graphOf, LIMITS } from "../formats/_lib/flowlayout.js";
import { compositionHtml } from "../src/build.mjs";

const codes = (s) => validateSystem(s).errors.map((e) => e.code);
const base = () => ({ id: "t", name: "T", caption: "Simplified test.", checked: "2026-12-10",
  steps: [{ id: "a", label: "A", detail: "first", sources: ["https://example.com/a"], to: ["b"] },
          { id: "b", label: "B", detail: "second", sources: ["https://example.com/b"] }] });
const chain = (n, extra = {}) => ({ ...base(), steps: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, label: `S${i}`, detail: "d",
  sources: ["https://example.com"], ...(i < n - 1 ? { to: [`s${i + 1}`] } : {}), ...(extra[i] || {}) })) });

test("every system in the library passes its check", () => {
  const lib = loadSystems();
  assert.ok(Object.keys(lib).length >= 2);
  for (const [id, s] of Object.entries(lib)) assert.deepEqual(validateSystem(s, id).errors, [], id);
});

test("a minimal system is valid; the page gets no sources or repo", () => {
  assert.deepEqual(codes(base()), []);
  const page = forPage({ ...base(), repo: { name: "x", path: "~/x", commit: "abcdef1" }, notes: "n" });
  assert.equal(JSON.stringify(page).includes("example.com"), false);
  assert.equal("repo" in page || "notes" in page, false);
});

test("caption, date, labels, lengths and sources are required", () => {
  assert.ok(codes({ ...base(), caption: "A map." }).includes("no_simplified_caption"));
  assert.ok(codes({ ...base(), checked: "today" }).includes("not_checked"));
  const s = base(); s.steps[0].label = "x".repeat(MAX.label + 1); assert.ok(codes(s).includes("too_long"));
  const s2 = base(); delete s2.steps[1].detail; assert.ok(codes(s2).includes("missing_detail"));
  const s3 = base(); s3.steps[0].sources = []; assert.ok(codes(s3).includes("no_source"));
  // a repo path is a source only when the system names its repo
  const s4 = base(); s4.steps[0].sources = ["zoro/ingest.py"]; assert.ok(codes(s4).includes("no_source"));
  const s5 = { ...base(), repo: { name: "zoro", path: "~/z", commit: "c4f0330" } }; s5.steps[0].sources = ["zoro/ingest.py#L10-L40"];
  assert.deepEqual(codes(s5), []);
  for (const bad of ["/etc/passwd", "../x.py", "a/../../b"]) { const s6 = structuredClone(s5); s6.steps[0].sources = [bad]; assert.ok(codes(s6).includes("no_source"), bad); }
});

test("arrows point at steps on the same level; no arrow to itself; labels are short", () => {
  const s = base(); s.steps[0].to = ["nope"]; assert.ok(codes(s).includes("unknown_step"));
  const s2 = base(); s2.steps[0].to = ["a"]; assert.ok(codes(s2).includes("bad_arrow"));
  const s3 = base(); s3.steps[0].to = [{ id: "b", label: "x".repeat(MAX.edge + 1) }]; assert.ok(codes(s3).includes("too_long"));
  const s4 = base(); s4.steps[1].to = [{ id: "a", label: "again" }]; assert.deepEqual(codes(s4), [], "a loop back is fine");
});

test("two levels only, and a step that opens has at least 2 steps", () => {
  const s = base(); s.steps[0].steps = base().steps; assert.deepEqual(codes(s), []);
  s.steps[0].steps[0].steps = base().steps; assert.ok(codes(s).includes("too_deep"));
  const s2 = base(); s2.steps[0].steps = [base().steps[1]]; assert.ok(codes(s2).includes("no_steps"));
});

test("layout: columns come from forward arrows; an arrow back is a loop", () => {
  const g = graphOf([{ id: "a", to: ["b", "c"] }, { id: "b", to: ["d"] }, { id: "c", to: ["d"] }, { id: "d", to: ["a"] }]);
  assert.deepEqual(g.rank, [0, 1, 1, 2]);
  assert.deepEqual(g.edges.map((e) => e.back), [false, false, false, false, true]);
});

test("layout: up to 5 columns is one row, 6 to 10 wrap into two, more does not fit", () => {
  assert.equal(layout(chain(5).steps).rows, 1);
  assert.equal(layout(chain(6).steps).rows, 2);
  assert.equal(layout(chain(10).steps).rows, 2);
  assert.equal(layout(chain(11).steps).ok, false);
  assert.ok(codes(chain(11)).includes("does_not_fit"));
});

test("layout: stacks of 3 fit one row, stacks of 3 in a two-row diagram do not", () => {
  const fan = (tail) => [{ id: "a", to: ["b", "c", "d"] }, { id: "b", to: ["e"] }, { id: "c", to: ["e"] }, { id: "d", to: ["e"] }, { id: "e", to: tail ? ["f"] : [] },
    ...(tail ? [{ id: "f", to: ["g"] }, { id: "g", to: ["h"] }, { id: "h" }] : [])];
  assert.equal(layout(fan(false)).ok, true);
  assert.equal(layout(fan(true)).ok, false);
});

test("layout: every box is on the paper and no two boxes overlap, for every library level", () => {
  const levels = Object.values(loadSystems()).flatMap((s) => [s.steps, ...s.steps.filter((p) => p.steps).map((p) => p.steps)]);
  for (const steps of levels.concat([chain(10).steps, chain(3).steps])) {
    const L = layout(steps);
    assert.ok(L.ok);
    L.boxes.forEach((b) => { assert.ok(b.x >= 100 && b.x + b.w <= 1340 && b.y >= 240 && b.y + b.h <= 840, JSON.stringify(b)); assert.ok(b.h >= 100 && b.w >= 180); });
    L.boxes.forEach((a, i) => L.boxes.forEach((b, j) => { if (i < j) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, "boxes overlap"); }));
    L.edges.forEach((e) => e.points.flat().forEach((v) => assert.ok(Number.isFinite(v))));
  }
});

test("repo sources: every path is checked at the commit; a missing file is named", () => {
  const head = execFileSync("git", ["-C", ROOT, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const s = { ...base(), repo: { name: "artifact-renderer", path: ROOT, commit: head } };
  s.steps[0].sources = ["src/render.mjs", "README.md#L1-L5"];
  assert.deepEqual(verifySources(s), { ok: true, problems: [], checkedFiles: 2, behind: 0 });
  s.steps[1].sources = ["no/such/file.js"];
  const v = verifySources(s);
  assert.equal(v.ok, false); assert.match(v.problems[0], /no\/such\/file\.js: not in artifact-renderer/);
  assert.equal(verifySources({ ...s, repo: { ...s.repo, commit: "0000000" } }).ok, false);
});

test("flow storyboards: system, open step and circled step are checked against the library", () => {
  const formats = loadFormats();
  const sb = (slots) => ({ format: "flow", slots: { system: { value: "zoro" }, skin: { value: "whiteboard" }, title: { value: "T" }, ...slots } });
  const errs = (slots) => validate(sb(slots), formats).errors.map((e) => e.code);
  assert.deepEqual(errs({}), []);
  assert.deepEqual(errs({ system: { value: "nope" } }), ["unknown_system"]);
  assert.deepEqual(errs({ focus: { value: "prepare" }, highlight: { value: "tailor" } }), []);
  assert.deepEqual(errs({ focus: { value: "screen" } }), ["unknown_step"], "screen does not open");
  assert.deepEqual(errs({ highlight: { value: "tailor" } }), ["unknown_step"], "tailor is not on the top level");
  const html = compositionHtml(formats.flow, { system: "zoro", skin: "terminal", title: "T" });
  assert.match(html, /<script type="application\/json" id="ar-system">/);
  assert.equal(html.includes("zoro/ingest.py"), false, "sources stay out of the page");
});

test("layout: boxes too small to hold text are a named error, with the cause when it is arrow words (found by cold run 2)", () => {
  // the shape of the fitness tracker's "log" level: a fork after step 3, a retry loop back
  const steps = [{ id: "pick", to: ["check"] }, { id: "check", to: ["online"] }, { id: "online", to: [{ id: "send", label: "online" }, { id: "queue", label: "offline" }] },
    { id: "send" }, { id: "queue", to: ["retry"] }, { id: "retry", to: [{ id: "send", label: "resend" }] }];
  assert.equal(layout(steps.map((s) => ({ ...s, to: (s.to || []).map((t) => (typeof t === "string" ? t : t.id)) }))).ok, true);
  const L = layout(steps);
  assert.equal(L.ok, false);
  assert.match(L.why, /smallest that holds text.*Words on arrows/);
});
