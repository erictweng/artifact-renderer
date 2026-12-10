// Object library checks. An object is data only: named parts made of boxes and cylinders, each with where it
// sits, which way it moves when the object comes apart, and the label and detail a viewer reads.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./formats.mjs";

export const OBJECTS_DIR = join(ROOT, "objects");
export const MAX_PARTS = 10, MAX_LABEL = 22, MAX_DETAIL = 90;
const HEX = /^#[0-9a-f]{6}$/i;
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((x) => typeof x === "number" && Number.isFinite(x));
const len = (s) => [...s].length;

export function loadObjects(dir = OBJECTS_DIR) {
  const out = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) out[f.replace(/\.json$/, "")] = JSON.parse(readFileSync(join(dir, f), "utf8"));
  return out;
}

export function validateObject(o, fileId) {
  const errors = [];
  const err = (code, message) => errors.push({ code, message });
  if (!o || typeof o !== "object" || Array.isArray(o)) { err("bad_object", "An object is { id, name, caption, parts }."); return { ok: false, errors }; }
  if (typeof o.id !== "string" || !/^[a-z0-9-]+$/.test(o.id)) err("bad_id", "`id` must be lowercase letters, digits and dashes.");
  if (fileId !== undefined && o.id !== fileId) err("bad_id", `id "${o.id}" does not match its file name "${fileId}".`);
  if (typeof o.name !== "string" || !o.name.trim()) err("missing_name", "`name` is required.");
  // a library object is never a faithful model, and every clip must say so
  if (typeof o.caption !== "string" || !/simplified/i.test(o.caption)) err("no_simplified_caption", "`caption` must say the model is simplified.");
  else if (len(o.caption) > 80) err("too_long", `caption is ${len(o.caption)} characters; the limit is 80.`);
  if (!Array.isArray(o.parts) || o.parts.length < 2) { err("no_parts", "An object needs at least 2 parts."); return { ok: false, errors }; }
  if (o.parts.length > MAX_PARTS) err("too_many_parts", `${o.parts.length} parts; the labels only fit ${MAX_PARTS}.`);
  const seen = new Set();
  let moves = 0;
  o.parts.forEach((p, i) => {
    const at = `part ${i + 1}${p && p.id ? ` (${p.id})` : ""}`;
    if (!p || typeof p !== "object") return err("bad_part", `${at} is not an object.`);
    if (typeof p.id !== "string" || !/^[a-z0-9-]+$/.test(p.id)) err("bad_id", `${at}: \`id\` must be lowercase letters, digits and dashes.`);
    else if (seen.has(p.id)) err("duplicate_part", `${at}: the id is used twice.`);
    seen.add(p.id);
    if (typeof p.label !== "string" || !p.label.trim()) err("missing_label", `${at}: every part needs a label.`);
    else if (len(p.label) > MAX_LABEL) err("too_long", `${at}: label is ${len(p.label)} characters; the limit is ${MAX_LABEL}.`);
    if (typeof p.detail !== "string" || !p.detail.trim()) err("missing_detail", `${at}: every part needs a detail line for hover.`);
    else if (len(p.detail) > MAX_DETAIL) err("too_long", `${at}: detail is ${len(p.detail)} characters; the limit is ${MAX_DETAIL}.`);
    if (!nums(p.at, 3)) err("bad_position", `${at}: \`at\` must be [x, y, z].`);
    if (!nums(p.explode, 3)) err("bad_explode", `${at}: \`explode\` must be [x, y, z].`);
    else if (p.explode.some((x) => x !== 0)) moves++;
    if (!Array.isArray(p.shapes) || !p.shapes.length) return err("no_shapes", `${at}: needs at least one shape.`);
    p.shapes.forEach((s, k) => {
      const sat = `${at}, shape ${k + 1}`;
      const kinds = ["box", "cylinder"].filter((key) => s && s[key] !== undefined);
      if (kinds.length !== 1) return err("bad_shape", `${sat}: needs exactly one of box [w, h, d] or cylinder [radius, height].`);
      const dims = kinds[0] === "box" ? nums(s.box, 3) && s.box : nums(s.cylinder, 2) && s.cylinder;
      if (!dims || dims.some((x) => x <= 0)) err("bad_shape", `${sat}: sizes must be positive numbers.`);
      if (typeof s.color !== "string" || !HEX.test(s.color)) err("bad_color", `${sat}: colour must look like #1f7a4a.`);
      if (s.at !== undefined && !nums(s.at, 3)) err("bad_position", `${sat}: \`at\` must be [x, y, z].`);
      if (s.rotate !== undefined && !nums(s.rotate, 3)) err("bad_rotation", `${sat}: \`rotate\` must be [x, y, z] in degrees.`);
      if (s.repeat !== undefined) {
        const c = s.repeat && s.repeat.count;
        if (!nums(c, 3) || !nums(s.repeat.step, 3) || c.some((n) => !Number.isInteger(n) || n < 1) || c[0] * c[1] * c[2] > 200) {
          err("bad_repeat", `${sat}: repeat needs count [nx, ny, nz] (whole numbers, at most 200 copies) and step [x, y, z].`);
        }
      }
    });
  });
  if (!moves) err("nothing_moves", "No part has an explode direction, so nothing would come apart.");
  return { ok: errors.length === 0, errors };
}
