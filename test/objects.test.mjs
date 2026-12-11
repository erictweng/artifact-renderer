// The object library: every object in the folder is valid and usable with no other edit, the two levels and the
// shape vocabulary are checked, every detail names its sources, and the checker rejects each way an object can be wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadObjects, loadObject, objectIds, forPage, validateObject, MAX_PARTS, SHAPES } from "../src/objects.mjs";
import { loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { compositionHtml } from "../src/build.mjs";

const library = loadObjects();
const pi = () => structuredClone(library["raspberry-pi"]);
const car = () => structuredClone(library["tesla-roadster"]);
const codes = (o, id) => validateObject(o, id).errors.map((e) => e.code);
const change = (fn, from = pi) => { const o = from(); fn(o); return o; };
const sb = (slots) => ({ format: "breakdown", slots: Object.fromEntries(Object.entries(slots).map(([k, value]) => [k, { value }])) });

test("every object in the library is valid", () => {
  assert.ok(Object.keys(library).length >= 2);
  for (const [id, o] of Object.entries(library)) assert.deepEqual(validateObject(o, id).errors, [], id);
});

test("the library is the folder: a file dropped in is found, with nothing else to edit", () => {
  const dir = mkdtempSync(join(tmpdir(), "ar-objects-"));
  writeFileSync(join(dir, "toaster.json"), JSON.stringify({ ...pi(), id: "toaster" }));
  assert.deepEqual(objectIds(dir), ["toaster"]);
  assert.equal(loadObject("toaster", dir).id, "toaster");
  assert.equal(loadObject("../toaster", dir), null, "an id cannot walk out of the folder");
  const slot = loadFormats().breakdown.slots.find((s) => s.id === "object");
  assert.deepEqual([slot.type, slot.options], ["object", undefined], "the format keeps no list of objects that could fall out of step");
  for (const id of Object.keys(library)) assert.equal(validate(sb({ object: id, title: "x" }), loadFormats()).ok, true, id);
});

test("a storyboard that names an object not in the library is rejected, and the error lists what exists", () => {
  const r = validate(sb({ object: "arduino", title: "x" }), loadFormats());
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["unknown_object", "object"]]);
  assert.match(r.errors[0].message, /raspberry-pi.*tesla-roadster/);
});

test("the Raspberry Pi has every part labelled, with a detail line and a source, and says it is simplified", () => {
  const o = pi();
  assert.equal(o.parts.length, 8);
  for (const p of o.parts) assert.ok(p.label && p.detail && p.sources.length, p.id);
  assert.match(o.caption, /simplified/i);
});

test("two levels: the Roadster has systems, and some open into their own parts", () => {
  const o = car(), open = o.parts.filter((p) => p.parts);
  assert.ok(o.parts.length <= MAX_PARTS && open.length >= 3);
  for (const p of open) assert.ok(p.parts.length >= 2 && p.parts.length <= MAX_PARTS, p.id);
  // every line a viewer can read, at both levels, names where it was checked
  for (const p of [...o.parts, ...open.flatMap((s) => s.parts)]) assert.ok(p.sources.every((u) => /^https?:\/\//.test(u)) && p.sources.length, p.id);
  assert.match(o.checked, /^\d{4}-\d{2}-\d{2}$/);
});

test("`focus` opens one system; anything that is not a system that opens is rejected, and the error lists them", () => {
  const formats = loadFormats();
  assert.equal(validate(sb({ object: "tesla-roadster", focus: "battery", title: "x" }), formats).ok, true);
  for (const bad of ["gearbox", "sheets", "nope"]) {
    const r = validate(sb({ object: "tesla-roadster", focus: bad, title: "x" }), formats);
    assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["unknown_part", "focus"]], bad);
    assert.match(r.errors[0].message, /battery, pem, motor, wheels/);
  }
  assert.match(validate(sb({ object: "raspberry-pi", focus: "soc", title: "x" }), formats).errors[0].message, /has none/);
});

test("the page gets the object's drawing data and none of its sources or notes", () => {
  const page = forPage(car());
  assert.equal(JSON.stringify(page).includes("http"), false);
  assert.equal(page.parts.find((p) => p.id === "battery").parts.length, 4);
  const f = loadFormats().breakdown, html = compositionHtml(f, { object: "tesla-roadster", title: "x" });
  const m = /<script type="application\/json" id="ar-object">([\s\S]*?)<\/script>/.exec(html);
  assert.equal(JSON.parse(m[1]).id, "tesla-roadster");
  assert.equal(m[1].includes("<"), false, "nothing in the data can close the tag it sits in");
});

test("an object must say it is simplified, and carry the date its facts were checked", () => {
  assert.deepEqual(codes(change((o) => { o.caption = "Raspberry Pi 4"; })), ["no_simplified_caption"]);
  assert.deepEqual(codes(change((o) => { delete o.caption; })), ["no_simplified_caption"]);
  assert.deepEqual(codes(change((o) => { delete o.checked; })), ["not_checked"]);
  assert.deepEqual(codes(change((o) => { o.checked = "yesterday"; })), ["not_checked"]);
});

test("a detail with no source is rejected, at either level", () => {
  assert.deepEqual(codes(change((o) => { delete o.parts[2].sources; })), ["no_source"]);
  assert.deepEqual(codes(change((o) => { o.parts[2].sources = []; })), ["no_source"]);
  assert.deepEqual(codes(change((o) => { o.parts[2].sources = ["my memory"]; })), ["no_source"]);
  assert.deepEqual(codes(change((o) => { delete o.parts.find((p) => p.id === "motor").parts[1].sources; }, car)), ["no_source"]);
});

test("a part without a label or a detail line is rejected", () => {
  assert.deepEqual(codes(change((o) => { o.parts[2].label = ""; })), ["missing_label"]);
  assert.deepEqual(codes(change((o) => { delete o.parts[2].detail; })), ["missing_detail"]);
});

test("labels and details have length limits", () => {
  assert.deepEqual(codes(change((o) => { o.parts[1].label = "Broadcom BCM2711 processor"; })), ["too_long"]);
  assert.deepEqual(codes(change((o) => { o.parts[1].detail = "x".repeat(91); })), ["too_long"]);
});

test("duplicate part ids, a wrong file name and too many parts are rejected", () => {
  assert.deepEqual(codes(change((o) => { o.parts[3].id = o.parts[2].id; })), ["duplicate_part"]);
  assert.deepEqual(codes(pi(), "raspberry-pie"), ["bad_id"]);
  assert.deepEqual(codes(change((o) => { while (o.parts.length <= MAX_PARTS) o.parts.push({ ...o.parts[1], id: "extra" + o.parts.length }); })), ["too_many_parts"]);
});

test("the two-level rules: at most 10 parts inside a system, no third level, parts or shapes but not both", () => {
  const battery = (o) => o.parts.find((p) => p.id === "battery");
  assert.deepEqual(codes(change((o) => { const b = battery(o); while (b.parts.length <= MAX_PARTS) b.parts.push({ ...b.parts[1], id: "x" + b.parts.length }); }, car)), ["too_many_parts"]);
  assert.deepEqual(codes(change((o) => { const b = battery(o); b.parts[0].parts = structuredClone(b.parts.slice(1, 3)); delete b.parts[0].shapes; }, car)), ["too_deep"]);
  assert.deepEqual(codes(change((o) => { battery(o).shapes = [{ box: [1, 1, 1], color: "#000000" }]; }, car)), ["bad_part"]);
  assert.deepEqual(codes(change((o) => { battery(o).parts.length = 1; }, car)), ["no_parts"]);
  assert.deepEqual(codes(change((o) => { battery(o).parts.forEach((c) => { c.explode = [0, 0, 0]; }); }, car)), ["nothing_moves"]);
});

test("every shape kind is accepted, and each is checked", () => {
  const shape = (s) => codes(change((o) => { o.parts[1].shapes = [{ color: "#888888", ...s }]; }));
  assert.deepEqual(Object.keys(SHAPES), ["box", "cylinder", "sphere", "wedge", "tube", "wheel", "extrude", "lathe"]);
  for (const ok of [{ box: [4, 2, 3], round: 1 }, { cylinder: [2, 4] }, { sphere: [2] }, { wedge: [4, 2, 3] }, { tube: [3, 2, 5] }, { wheel: [30, 20] },
    { box: [4, 2, 3], opacity: 0.4, rotate: [0, 90, 0] }]) assert.deepEqual(shape(ok), [], JSON.stringify(ok));
  for (const bad of [{ box: [15, 0, 15] }, { box: [4, 2, 3], cylinder: [2, 4] }, { blob: [1] }, { sphere: [1, 2] }, { tube: [2, 3, 5] },
    { box: [4, 2, 3], round: 2 }, { cylinder: [2, 4], round: 1 }, { box: [4, 2, 3], opacity: 0 }]) assert.deepEqual(shape(bad), ["bad_shape"], JSON.stringify(bad));
  assert.deepEqual(shape({ box: [4, 2, 3], color: "silver" }), ["bad_color"]);
  assert.deepEqual(shape({ box: [4, 2, 3], rotate: [90] }), ["bad_rotation"]);
});

test("bad positions, explode directions and repeats are rejected", () => {
  assert.deepEqual(codes(change((o) => { o.parts[1].at = [0, 0]; })), ["bad_position"]);
  assert.deepEqual(codes(change((o) => { o.parts[1].explode = "up"; })), ["bad_explode"]);
  assert.deepEqual(codes(change((o) => { o.parts[1].shapes = []; })), ["no_shapes"]);
  assert.deepEqual(codes(change((o) => { o.parts[3].shapes[1].repeat.count = [100, 1, 100]; })), ["bad_repeat"]);
});

test("an object where nothing moves is rejected", () => {
  assert.deepEqual(codes(change((o) => { o.parts.forEach((p) => { p.explode = [0, 0, 0]; }); })), ["nothing_moves"]);
});

test("garbage returns errors instead of throwing", () => {
  for (const bad of [null, 3, [], {}, { id: "x", name: "x", caption: "simplified", parts: [] }]) assert.equal(validateObject(bad).ok, false);
});

// ---- M7: outlines, turned profiles, finishes, panel lines ----
const withShape = (shape) => change((o) => { o.parts[1].shapes = [{ color: "#888888", ...shape }]; });
test("outline (extrude), turned profile (lathe), finish and edges are accepted", () => {
  const tri = [[0, 0], [10, 0], [0, 10]];
  assert.deepEqual(codes(withShape({ extrude: { points: tri, depth: 4, bevel: 1 }, finish: "paint", edges: true })), []);
  assert.deepEqual(codes(withShape({ lathe: tri, finish: "chrome" })), []);
  assert.ok(SHAPES.extrude && SHAPES.lathe);
});
test("bad outlines, profiles and finishes are named errors", () => {
  assert.ok(codes(withShape({ extrude: { points: [[0, 0], [1, 1]], depth: 4 } })).includes("bad_shape"), "too few points");
  assert.ok(codes(withShape({ extrude: { points: [[0, 0], [1, 0], [0, 1]], depth: 4, bevel: 3 } })).includes("bad_shape"), "bevel too big");
  assert.ok(codes(withShape({ lathe: [[-1, 0], [1, 0], [1, 1]] })).includes("bad_shape"), "negative radius");
  assert.ok(codes(withShape({ box: [1, 1, 1], finish: "velvet" })).includes("bad_shape"), "unknown finish");
  assert.ok(codes(withShape({ box: [1, 1, 1], edges: "yes" })).includes("bad_shape"), "edges not boolean");
});
