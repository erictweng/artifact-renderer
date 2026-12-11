// Draft mode without the model: what makes a draft valid, the slips fixed without a model call, and library reuse.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../src/formats.mjs";
import { validateObject, isDraft } from "../src/objects.mjs";
import { autofix, parseReply, findInLibrary, systemPrompt } from "../src/draft.mjs";

const pi = () => JSON.parse(readFileSync(join(ROOT, "objects", "raspberry-pi.json"), "utf8"));
const asDraft = (o) => {
  const strip = (p) => { delete p.sources; (p.parts || []).forEach(strip); };
  o.parts.forEach(strip); delete o.checked;
  return { ...o, status: "draft", caption: "Simplified model · facts unchecked" };
};

test("a draft may have no sources and no checked date, but must say it is unchecked", () => {
  const d = asDraft(pi());
  assert.equal(isDraft(d), true);
  assert.deepEqual(validateObject(d, d.id).errors, []);
  assert.ok(validateObject({ ...d, caption: "Simplified model" }, d.id).errors.some((e) => e.code === "draft_not_marked"));
  // without the status the same object is held to the full rule: every line sourced, and a date
  const { status, ...plain } = d;
  const codes = validateObject(plain, d.id).errors.map((e) => e.code);
  assert.ok(codes.includes("no_source") && codes.includes("not_checked"));
  assert.ok(validateObject({ ...d, status: "done" }, d.id).errors.some((e) => e.code === "bad_status"));
});

test("a draft's sources, when present, must still be addresses", () => {
  const d = asDraft(pi()); d.parts[0].sources = ["from memory"];
  assert.ok(validateObject(d, d.id).errors.some((e) => e.code === "no_source"));
});

test("slips with one obvious fix are fixed without a model call", () => {
  const d = asDraft(pi());
  d.parts[0].shapes = [{ box: [85, 0, 56], color: "#1f7a4a" }, { box: [3, 4], color: "#1f7a4a" }, { box: { w: 1, h: 2, d: 3 }, color: "#1f7a4a" },
    { tube: [2, 3, 4], color: "#888888" }, { box: [2, 2, 2], round: 5, color: "#888888" }];
  d.parts[1].parts = [{ ...d.parts[2] }, { ...d.parts[3], id: "other" }];   // a system given both parts and shapes
  for (let i = 0; i < 4; i++) d.parts.push({ ...d.parts[2], id: `extra-${i}` });   // 12 systems
  assert.ok(validateObject(d, d.id).errors.length > 0);
  autofix(d);
  assert.deepEqual(validateObject(d, d.id).errors, []);
  assert.equal(d.parts.length, 10);
});

test("a reply with small JSON slips still parses; one that is not JSON does not", () => {
  assert.deepEqual(parseReply('```json\n{"a":[x,0,true],"s":[{sphere":[8]},{"k":1,}]}\n```'), { a: [0, 0, true], s: [{ sphere: [8] }, { k: 1 }] });
  assert.equal(parseReply("Sorry, I can't draw that."), null);
});

test("the library is checked first, by id or by every word of an object's name", () => {
  assert.equal(findInLibrary("raspberry-pi").id, "raspberry-pi");
  assert.equal(findInLibrary("show me a Raspberry Pi 4 Model B broken down").id, "raspberry-pi");
  assert.equal(findInLibrary("a Raspberry Pi 3"), null);   // a different model is not reused
  assert.equal(findInLibrary("a toaster"), null);
  assert.equal(findInLibrary("Tesla Roadster 2026").id, "tesla-roadster-2026");   // "(2026 reveal)": bracketed words need not be typed, except numbers
  assert.equal(findInLibrary("Tesla Roadster 2008").id, "tesla-roadster");
});

test("the prompts carry the limits and the rules the check must follow", () => {
  const s = systemPrompt();
  assert.match(s, /unchecked/); assert.match(s, /"status":"draft"/); assert.doesNotMatch(s, /"sources"/);
});
