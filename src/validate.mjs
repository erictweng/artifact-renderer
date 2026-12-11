// Storyboard validator. Returns { ok, errors: [{code, slot?, message}], values } and never throws on bad input.
// HyperFrames 0.10.25 does not enforce slot lengths or required slots, so this is the gate before any render.
import { MAX_LOOP_SECONDS } from "./formats.mjs";
import { objectIds, loadObject, validateObject } from "./objects.mjs";
import { systemIds, loadSystem, validateSystem, stepsOf } from "./systems.mjs";

const HEX = /^#[0-9a-f]{6}$/i;
const len = (s) => [...s].length; // count characters, not UTF-16 units

export function validate(storyboard, formats, opts = {}) {
  const errors = [];
  const err = (code, message, slot) => errors.push(slot ? { code, slot, message } : { code, message });
  const done = (values = {}) => ({ ok: errors.length === 0, errors, values });

  if (!storyboard || typeof storyboard !== "object" || Array.isArray(storyboard)) {
    err("bad_storyboard", "A storyboard is an object with `format` and `slots`."); return done();
  }
  const format = formats[storyboard.format];
  if (!format) {
    err("unknown_format", `No format "${storyboard.format}". Known: ${Object.keys(formats).join(", ") || "none"}.`); return done();
  }
  if (!(format.duration > 0) || format.duration > MAX_LOOP_SECONDS) {
    err("loop_too_long", `Format "${format.id}" runs ${format.duration} s; a loop is at most ${MAX_LOOP_SECONDS} s.`);
  }
  const slots = storyboard.slots;
  if (!slots || typeof slots !== "object" || Array.isArray(slots)) {
    err("bad_storyboard", "`slots` must be an object of { value, source? | illustrative? }."); return done();
  }
  const declared = new Map(format.slots.map((s) => [s.id, s]));
  for (const id of Object.keys(slots)) {
    if (!declared.has(id)) err("unknown_slot", `Format "${format.id}" has no slot "${id}".`, id);
  }

  const values = {};
  let anyIllustrative = false;
  for (const spec of format.slots) {
    const entry = slots[spec.id];
    const empty = entry === undefined || entry === null || entry.value === undefined || entry.value === null || entry.value === "";
    if (empty) {
      if (spec.required) err("missing_slot", `Slot "${spec.id}" (${spec.label}) is required.`, spec.id);
      continue;
    }
    if (typeof entry !== "object" || Array.isArray(entry)) {
      err("bad_slot", `Slot "${spec.id}" must be { value, ... }, not a bare value.`, spec.id); continue;
    }
    const v = entry.value;
    if (spec.type === "string") {
      if (typeof v !== "string") { err("wrong_type", `Slot "${spec.id}" must be text.`, spec.id); continue; }
      if (spec.maxLength && len(v) > spec.maxLength) {
        err("too_long", `Slot "${spec.id}" is ${len(v)} characters; the limit is ${spec.maxLength}.`, spec.id);
      }
    } else if (spec.type === "number") {
      if (typeof v !== "number" || !Number.isFinite(v)) { err("wrong_type", `Slot "${spec.id}" must be a number.`, spec.id); continue; }
      if (spec.integer && !Number.isInteger(v)) err("wrong_type", `Slot "${spec.id}" must be a whole number.`, spec.id);
      if ((spec.min !== undefined && v < spec.min) || (spec.max !== undefined && v > spec.max)) {
        err("out_of_range", `Slot "${spec.id}" is ${v}; allowed ${spec.min ?? "-∞"} to ${spec.max ?? "∞"}.`, spec.id);
      }
    } else if (spec.type === "color") {
      if (typeof v !== "string" || !HEX.test(v)) { err("wrong_type", `Slot "${spec.id}" must be a colour like #6f62f2.`, spec.id); continue; }
    } else if (spec.type === "object") {
      // an object from the library folder; a file dropped in there is usable with no other edit
      const ids = objectIds();
      if (typeof v !== "string" || !ids.includes(v)) {
        err("unknown_object", `Slot "${spec.id}": no object "${v}" in the library. It has: ${ids.join(", ") || "nothing"}.`, spec.id); continue;
      }
      const oc = validateObject(loadObject(v), v);
      if (!oc.ok) { err("bad_object", `Object "${v}" fails its check: ${oc.errors.slice(0, 3).map((e) => e.message).join(" ")}`, spec.id); continue; }
    } else if (spec.type === "objectPart") {
      // one system of that object, shown opened into its own parts
      const o = loadObject(slots[spec.of] && slots[spec.of].value);
      const opens = o && Array.isArray(o.parts) ? o.parts.filter((p) => p && Array.isArray(p.parts)).map((p) => p.id) : [];
      if (typeof v !== "string" || !opens.includes(v)) {
        err("unknown_part", `Slot "${spec.id}": "${v}" is not a system that opens. ${opens.length ? `Those are: ${opens.join(", ")}.` : "This object has none."}`, spec.id); continue;
      }
    } else if (spec.type === "system") {
      // a system from the library folder (systems/<id>.json), usable as soon as the file is there
      const ids = systemIds();
      if (typeof v !== "string" || !ids.includes(v)) {
        err("unknown_system", `Slot "${spec.id}": no system "${v}" in the library. It has: ${ids.join(", ") || "nothing"}.`, spec.id); continue;
      }
      const sc = validateSystem(loadSystem(v), v);
      if (!sc.ok) { err("bad_system", `System "${v}" fails its check: ${sc.errors.slice(0, 3).map((e) => e.message).join(" ")}`, spec.id); continue; }
    } else if (spec.type === "systemOpen") {
      // one step of that system, shown opened into its own steps
      const sys = loadSystem(slots[spec.of] && slots[spec.of].value);
      const opens = sys && Array.isArray(sys.steps) ? sys.steps.filter((p) => p && Array.isArray(p.steps)).map((p) => p.id) : [];
      if (typeof v !== "string" || !opens.includes(v)) {
        err("unknown_step", `Slot "${spec.id}": "${v}" is not a step that opens. ${opens.length ? `Those are: ${opens.join(", ")}.` : "This system has none."}`, spec.id); continue;
      }
    } else if (spec.type === "systemStep") {
      // a step on the level being shown (the whole system, or inside the opened step)
      const sys = loadSystem(slots[spec.of] && slots[spec.of].value);
      const shown = sys && Array.isArray(sys.steps) ? stepsOf(sys, spec.within && slots[spec.within] ? slots[spec.within].value : null) : null;
      const ids = shown ? shown.map((p) => p && p.id) : [];
      if (typeof v !== "string" || !ids.includes(v)) {
        err("unknown_step", `Slot "${spec.id}": "${v}" is not a step on this screen. ${ids.length ? `Those are: ${ids.join(", ")}.` : ""}`.trim(), spec.id); continue;
      }
    } else if (spec.type === "enum") {
      if (!(spec.options || []).includes(v)) err("wrong_type", `Slot "${spec.id}" must be one of: ${(spec.options || []).join(", ")}.`, spec.id);
    } else {
      err("bad_manifest", `Slot "${spec.id}" has unknown type "${spec.type}".`, spec.id); continue;
    }

    // provenance: a value either traces to a source or is marked illustrative, never both
    const hasSource = entry.source !== undefined;
    if (hasSource && (typeof entry.source !== "string" || !entry.source.trim())) {
      err("bad_source", `Slot "${spec.id}": \`source\` must name where the value came from.`, spec.id);
    }
    if (entry.illustrative !== undefined && entry.illustrative !== true) {
      err("bad_source", `Slot "${spec.id}": \`illustrative\` can only be true.`, spec.id);
    }
    if (hasSource && entry.illustrative === true) {
      err("bad_source", `Slot "${spec.id}" has both a source and illustrative; pick one.`, spec.id);
    }
    if (entry.illustrative === true) anyIllustrative = true;
    if (opts.requireSource && spec.type !== "color" && !hasSource && entry.illustrative !== true) {
      err("missing_source", `Slot "${spec.id}" needs a \`source\` (or \`illustrative: true\`).`, spec.id);
    }
    values[spec.id] = v;
  }

  // made-up values must be visibly captioned
  if (anyIllustrative) {
    const cap = format.illustrativeCaptionSlot;
    if (!cap || !declared.has(cap)) {
      err("no_illustrative_caption", `Format "${format.id}" cannot show illustrative values: it declares no caption slot.`);
    } else if (!values[cap]) {
      err("no_illustrative_caption", `Illustrative values need the "${cap}" slot filled, so the clip says so.`, cap);
    }
  }
  return done(values);
}
