// Draft mode without the model: what makes a draft valid, the slips fixed without a model call, and library reuse.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../src/formats.mjs";
import { validateObject, isDraft } from "../src/objects.mjs";
import { autofix, parseReply, findInLibrary, systemPrompt } from "../src/draft.mjs";
import { asksFor } from "../src/names.mjs";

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

test("the library lookup forgives how people type names, without matching a different thing", () => {
  assert.equal(findInLibrary("Draw me a gameboy").id, "nintendo-game-boy");      // joined words, no brand, no model code
  assert.equal(findInLibrary("a Game Boy").id, "nintendo-game-boy");
  assert.equal(findInLibrary("ps5").id, "ps5");                                  // the id with its dashes left out
  assert.equal(findInLibrary("playstation 5").id, "ps5");                        // "(disc model)" need not be typed
  assert.equal(findInLibrary("2026 Tesla Roadster").id, "tesla-roadster-2026");  // a year may come first
  assert.equal(findInLibrary("Nintendo DS Lite").id, "nintendo-ds-lite");
  assert.equal(findInLibrary("Game Boy Color"), null);                           // a variant is a different thing
  assert.equal(findInLibrary("PS5 Digital"), null);
  assert.equal(findInLibrary("Raspberry Pi Zero"), null);
  assert.equal(findInLibrary("a Nintendo DS"), null);                            // "lite" is missing
  assert.equal(findInLibrary("show me a Tesla Roadster"), null);                 // which year is not said
  assert.equal(findInLibrary("a boy playing a game"), null);                     // name words must come in order
});

test("a draft already waiting for its check is found by the same rules", () => {
  assert.equal(asksFor("Draw me a gameboy", "Nintendo Game Boy (DMG-01)", "game-boy"), true);
  assert.equal(asksFor("gameboy advance", "Nintendo Game Boy (DMG-01)", "game-boy"), false);
  assert.equal(asksFor("a playstation5", "PlayStation 5 (disc model)", "ps5"), true);
});

test("the prompts carry the limits and the rules the check must follow", () => {
  const s = systemPrompt();
  assert.match(s, /unchecked/); assert.match(s, /"status":"draft"/); assert.doesNotMatch(s, /"sources"/);
});
