// One test per validator row in SPEC.md "Edge cases & handling". Run: npm run test:fast
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { variablesFor } from "../src/build.mjs";

const formats = loadFormats();
const example = () => JSON.parse(readFileSync(join(ROOT, "examples", "magnitude.storyboard.json"), "utf8"));
const codes = (r) => r.errors.map((e) => e.code);
const change = (fn) => { const sb = example(); fn(sb); return sb; };

test("the example storyboard is valid", () => {
  const r = validate(example(), formats);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.values.tier1_holds, 4);
});

test("unknown format is rejected", () => {
  const r = validate(change((s) => { s.format = "nope"; }), formats);
  assert.deepEqual(codes(r), ["unknown_format"]);
});

test("unknown slot is rejected and named", () => {
  const r = validate(change((s) => { s.slots.bogus = { value: "x" }; }), formats);
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["unknown_slot", "bogus"]]);
});

test("missing required slot is rejected and named", () => {
  const r = validate(change((s) => { delete s.slots.badge; }), formats);
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["missing_slot", "badge"]]);
});

test("an empty string does not satisfy a required slot", () => {
  const r = validate(change((s) => { s.slots.name.value = ""; }), formats);
  assert.deepEqual(codes(r), ["missing_slot"]);
});

test("an optional slot may be left out", () => {
  const r = validate(change((s) => { delete s.slots.stars; delete s.slots.stars_today; }), formats);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test("slot over its max length is rejected (the 41-character value HyperFrames let through)", () => {
  const r = validate(change((s) => { s.slots.tier1_note.value = "GPU memory, the fastest and smallest tier"; }), formats);
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["too_long", "tier1_note"]]);
});

test("length counts characters, so an emoji is one", () => {
  const r = validate(change((s) => { s.slots.tier1_name.value = "🚀".repeat(10); }), formats);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test("wrong types are rejected", () => {
  assert.deepEqual(codes(validate(change((s) => { s.slots.tier1_holds.value = "4"; }), formats)), ["wrong_type"]);
  assert.deepEqual(codes(validate(change((s) => { s.slots.tier1_holds.value = 2.5; }), formats)), ["wrong_type"]);
  assert.deepEqual(codes(validate(change((s) => { s.slots.tier1_color.value = "purple"; }), formats)), ["wrong_type"]);
  assert.deepEqual(codes(validate(change((s) => { s.slots.name.value = 7; }), formats)), ["wrong_type"]);
});

test("a number outside its range is rejected", () => {
  const r = validate(change((s) => { s.slots.tier3_holds.value = 13; }), formats);
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["out_of_range", "tier3_holds"]]);
});

test("a bare value instead of { value } is rejected", () => {
  const r = validate(change((s) => { s.slots.badge = "spread out"; }), formats);
  assert.deepEqual(codes(r), ["missing_slot"]); // a string has no .value, so the slot counts as unfilled
});

test("a slot cannot be both sourced and illustrative", () => {
  const r = validate(change((s) => { s.slots.tier1_holds.source = "card.stats"; }), formats);
  assert.deepEqual(codes(r), ["bad_source"]);
});

test("illustrative values need the caption slot filled", () => {
  const r = validate(change((s) => { delete s.slots.caption; }), formats);
  assert.deepEqual(r.errors.map((e) => [e.code, e.slot]), [["no_illustrative_caption", "caption"]]);
});

test("--require-source: a text or number slot with no source and no illustrative flag is rejected", () => {
  const r = validate(example(), formats, { requireSource: true });
  assert.equal(r.ok, false);
  assert.ok(r.errors.every((e) => e.code === "missing_source"));
  assert.ok(r.errors.some((e) => e.slot === "badge"));
  assert.ok(!r.errors.some((e) => e.slot === "name"), "sourced slot passes");
  assert.ok(!r.errors.some((e) => e.slot === "tier1_holds"), "illustrative slot passes");
  assert.ok(!r.errors.some((e) => e.slot === "tier1_color"), "colours are style, not claims");
});

test("a format longer than 8 s is rejected", () => {
  const long = { ...formats, diagram3d: { ...formats.diagram3d, duration: 8.5 } };
  assert.deepEqual(codes(validate(example(), long)), ["loop_too_long"]);
});

test("garbage input returns errors instead of throwing", () => {
  for (const bad of [null, 3, "x", [], { format: "diagram3d" }, { format: "diagram3d", slots: [] }]) {
    assert.equal(validate(bad, formats).ok, false);
  }
});

test("template defaults are blank, so an unfilled slot can never show another card's data", () => {
  for (const f of Object.values(formats)) {
    for (const v of variablesFor(f)) {
      if (v.type === "string") assert.equal(v.default, "", `${f.id}.${v.id}`);
    }
  }
});

test("every shipped format obeys the 8 s cap and declares its interactions", () => {
  for (const f of Object.values(formats)) {
    assert.ok(f.duration <= 8, f.id);
    assert.ok(f.posterTime < f.duration, f.id);
    assert.ok(Array.isArray(f.interactions) && f.interactions.includes("scrub"), f.id);
  }
});

test("every example storyboard is valid", () => {
  const dir = join(ROOT, "examples");
  const files = readdirSync(dir).filter((f) => f.endsWith(".storyboard.json"));
  assert.ok(files.length >= 5);
  for (const f of files) {
    const r = validate(JSON.parse(readFileSync(join(dir, f), "utf8")), formats);
    assert.equal(r.ok, true, `${f}: ${JSON.stringify(r.errors)}`);
  }
});

test("an enum slot only takes its listed options (the drawing skin)", () => {
  const sb = JSON.parse(readFileSync(join(ROOT, "examples", "weather-notepad.storyboard.json"), "utf8"));
  sb.slots.skin.value = "crayon";
  assert.deepEqual(validate(sb, formats).errors.map((e) => [e.code, e.slot]), [["wrong_type", "skin"]]);
});
