// The object library: every object is valid, is wired into the bundle and the breakdown format, and the checker
// rejects each way an object can be wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadObjects, validateObject, MAX_PARTS } from "../src/objects.mjs";
import { loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { OBJECTS } from "../objects/index.js";

const library = loadObjects();
const pi = () => structuredClone(library["raspberry-pi"]);
const codes = (o, id) => validateObject(o, id).errors.map((e) => e.code);
const change = (fn) => { const o = pi(); fn(o); return o; };

test("every object in the library is valid", () => {
  assert.ok(Object.keys(library).length >= 1);
  for (const [id, o] of Object.entries(library)) assert.deepEqual(validateObject(o, id).errors, [], id);
});

test("every object file is bundled and offered by the breakdown format", () => {
  const ids = Object.keys(library).sort();
  assert.deepEqual(Object.keys(OBJECTS).sort(), ids, "objects/index.js is out of step with the folder");
  const slot = loadFormats().breakdown.slots.find((s) => s.id === "object");
  assert.deepEqual([...slot.options].sort(), ids, "the breakdown manifest's object options are out of step with the folder");
});

test("the Raspberry Pi has every part labelled, with a detail line, and says it is simplified", () => {
  const o = pi();
  assert.equal(o.parts.length, 8);
  for (const p of o.parts) assert.ok(p.label && p.detail, p.id);
  assert.match(o.caption, /simplified/i);
});

test("a storyboard that names an object not in the library is rejected, and the error lists what exists", () => {
  const r = validate({ format: "breakdown", slots: { object: { value: "arduino" }, title: { value: "x" } } }, loadFormats());
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["wrong_type", "object"]]);
  assert.match(r.errors[0].message, /raspberry-pi/);
});

test("an object must say it is simplified", () => {
  assert.deepEqual(codes(change((o) => { o.caption = "Raspberry Pi 4"; })), ["no_simplified_caption"]);
  assert.deepEqual(codes(change((o) => { delete o.caption; })), ["no_simplified_caption"]);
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

test("bad shapes, colours, positions and repeats are rejected", () => {
  assert.deepEqual(codes(change((o) => { o.parts[1].shapes[0].box = [15, 0, 15]; })), ["bad_shape"]);
  assert.deepEqual(codes(change((o) => { o.parts[1].shapes[0].cylinder = [2, 4]; })), ["bad_shape"]);   // both box and cylinder
  assert.deepEqual(codes(change((o) => { o.parts[1].shapes[0].color = "silver"; })), ["bad_color"]);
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
