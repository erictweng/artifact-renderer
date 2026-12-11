// Object library. An object is data only: up to 10 systems, each of which may open into up to 10 parts.
// Every system and part has shapes (or child parts), where it sits, which way it moves when things come apart,
// the label and detail a viewer reads, and the sources that detail was checked against.
// The folder is the library: drop `objects/<id>.json` in and it can be rendered. It is also the memory: an object
// that is here and valid has already been looked up, so it is reused instead of researched again.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./formats.mjs";

export const OBJECTS_DIR = join(ROOT, "objects");
export const MAX_PARTS = 10, MAX_LABEL = 22, MAX_DETAIL = 90;
// shape kind -> how many numbers it takes ("profile" kinds take points instead, see below)
export const SHAPES = { box: 3, cylinder: 2, sphere: 1, wedge: 3, tube: 3, wheel: 2, extrude: "profile", lathe: "profile" };
// surface looks; each sets colour response (metalness, roughness, clear coat, see-through)
export const FINISHES = ["paint", "metal", "brushed", "chrome", "glass", "rubber", "carbon", "plastic"];
const MAX_POINTS = 64;
const points = (p) => Array.isArray(p) && p.length >= 3 && p.length <= MAX_POINTS && p.every((q) => nums(q, 2));
const HEX = /^#[0-9a-f]{6}$/i, ID = /^[a-z0-9][a-z0-9-]*$/, URL_OK = /^https?:\/\/\S+$/;
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((x) => typeof x === "number" && Number.isFinite(x));
const len = (s) => [...s].length;

// An object that is not in the library (a draft, or one waiting for review) can be drawn without being put there:
// it is staged in memory for the length of one build. The library folder only ever holds checked objects.
const staged = new Map();
export function stageObject(o) { staged.set(o.id, structuredClone(o)); return () => staged.delete(o.id); }

export function objectIds(dir = OBJECTS_DIR) {
  const ids = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
  if (dir === OBJECTS_DIR) for (const id of staged.keys()) if (!ids.includes(id)) ids.push(id);
  return ids.sort();
}
export function loadObject(id, dir = OBJECTS_DIR) {
  if (dir === OBJECTS_DIR && staged.has(id)) return structuredClone(staged.get(id));
  const file = join(dir, `${id}.json`);
  return ID.test(String(id)) && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}
export function loadObjects(dir = OBJECTS_DIR) {
  return Object.fromEntries(objectIds(dir).map((id) => [id, loadObject(id, dir)]));
}
// what a page needs to draw the object: no sources or notes
export function forPage(o) {
  const part = (p) => ({ id: p.id, label: p.label, detail: p.detail, at: p.at, explode: p.explode,
    ...(p.shapes ? { shapes: p.shapes } : {}), ...(p.parts ? { parts: p.parts.map(part) } : {}) });
  return { id: o.id, name: o.name, caption: o.caption, parts: o.parts.map(part) };
}

// A draft (`"status": "draft"`) is written in one model call from what the model already knows, so it can be on
// screen in seconds. It may have no sources and no `checked` date, but its caption must say the facts are unchecked,
// and a background check later sources every line and removes the status (see src/draft.mjs).
export const isDraft = (o) => !!o && o.status === "draft";

export function validateObject(o, fileId) {
  const errors = [];
  const err = (code, message) => errors.push({ code, message });
  if (!o || typeof o !== "object" || Array.isArray(o)) { err("bad_object", "An object is { id, name, caption, checked, parts }."); return { ok: false, errors }; }
  if (typeof o.id !== "string" || !ID.test(o.id)) err("bad_id", "`id` must be lowercase letters, digits and dashes.");
  if (fileId !== undefined && o.id !== fileId) err("bad_id", `id "${o.id}" does not match its file name "${fileId}".`);
  if (typeof o.name !== "string" || !o.name.trim()) err("missing_name", "`name` is required.");
  // a library object is never a faithful model, and every clip must say so
  if (typeof o.caption !== "string" || !/simplified/i.test(o.caption)) err("no_simplified_caption", "`caption` must say the model is simplified.");
  else if (len(o.caption) > 80) err("too_long", `caption is ${len(o.caption)} characters; the limit is 80.`);
  const draft = isDraft(o);
  if (o.status !== undefined && !draft) err("bad_status", "`status` is \"draft\" or absent (absent means every line was checked).");
  if (draft && typeof o.caption === "string" && !/unchecked/i.test(o.caption)) err("draft_not_marked", "A draft's caption must say its facts are unchecked.");
  if (!draft && (typeof o.checked !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(o.checked))) err("not_checked", "`checked` must be the date (YYYY-MM-DD) the facts were checked against their sources.");
  const draftSources = (p) => p.sources === undefined || (Array.isArray(p.sources) && p.sources.every((u) => typeof u === "string" && URL_OK.test(u)));
  if (!Array.isArray(o.parts) || o.parts.length < 2) { err("no_parts", "An object needs at least 2 parts."); return { ok: false, errors }; }

  const shapes = (list, at) => list.forEach((s, k) => {
    const sat = `${at}, shape ${k + 1}`;
    const kinds = Object.keys(SHAPES).filter((key) => s && s[key] !== undefined);
    if (kinds.length !== 1) return err("bad_shape", `${sat}: needs exactly one of ${Object.keys(SHAPES).join(", ")}.`);
    let dims = null;
    if (kinds[0] === "extrude") {
      // a side outline [[x, y], ...] given depth along z
      const e = s.extrude;
      if (!e || !points(e.points) || !(typeof e.depth === "number" && e.depth > 0) || (e.bevel !== undefined && !(typeof e.bevel === "number" && e.bevel >= 0 && e.bevel < e.depth / 2))) {
        err("bad_shape", `${sat}: extrude is { points: [[x, y], ...] (3 to ${MAX_POINTS}), depth > 0, bevel? (under half the depth) }.`);
      }
    } else if (kinds[0] === "lathe") {
      // a half cross-section [[radius, y], ...] spun around the y axis
      if (!points(s.lathe) || s.lathe.some(([r]) => r < 0)) err("bad_shape", `${sat}: lathe is [[radius, y], ...] (3 to ${MAX_POINTS} points, radius >= 0).`);
    } else {
      dims = nums(s[kinds[0]], SHAPES[kinds[0]]) && s[kinds[0]];
      if (!dims || dims.some((x) => x <= 0)) err("bad_shape", `${sat}: ${kinds[0]} takes ${SHAPES[kinds[0]]} positive number(s).`);
      else if (kinds[0] === "tube" && dims[1] >= dims[0]) err("bad_shape", `${sat}: a tube is [outer radius, inner radius, length]; the inner must be smaller.`);
    }
    if (s.finish !== undefined && !FINISHES.includes(s.finish)) err("bad_shape", `${sat}: finish is one of ${FINISHES.join(", ")}.`);
    if (s.edges !== undefined && typeof s.edges !== "boolean") err("bad_shape", `${sat}: edges is true or false (draws panel lines along sharp edges).`);
    if (s.round !== undefined && (kinds[0] !== "box" || typeof s.round !== "number" || s.round <= 0 || (dims && s.round > Math.min(...dims) / 2))) {
      err("bad_shape", `${sat}: \`round\` is for boxes, and at most half the shortest side.`);
    }
    if (typeof s.color !== "string" || !HEX.test(s.color)) err("bad_color", `${sat}: colour must look like #1f7a4a.`);
    if (s.opacity !== undefined && !(typeof s.opacity === "number" && s.opacity > 0 && s.opacity <= 1)) err("bad_shape", `${sat}: \`opacity\` is a number above 0 and up to 1.`);
    if (s.at !== undefined && !nums(s.at, 3)) err("bad_position", `${sat}: \`at\` must be [x, y, z].`);
    if (s.rotate !== undefined && !nums(s.rotate, 3)) err("bad_rotation", `${sat}: \`rotate\` must be [x, y, z] in degrees.`);
    if (s.repeat !== undefined) {
      const c = s.repeat && s.repeat.count;
      if (!nums(c, 3) || !nums(s.repeat.step, 3) || c.some((n) => !Number.isInteger(n) || n < 1) || c[0] * c[1] * c[2] > 200) {
        err("bad_repeat", `${sat}: repeat needs count [nx, ny, nz] (whole numbers, at most 200 copies) and step [x, y, z].`);
      }
    }
  });

  // one level of parts: the object's systems, or the parts inside one system
  const level = (list, where, depth) => {
    if (list.length > MAX_PARTS) err("too_many_parts", `${where}: ${list.length} parts; one screen fits ${MAX_PARTS}.`);
    const seen = new Set();
    let moves = 0;
    list.forEach((p, i) => {
      const at = `${where} part ${i + 1}${p && p.id ? ` (${p.id})` : ""}`.trim();
      if (!p || typeof p !== "object") return err("bad_part", `${at} is not an object.`);
      if (typeof p.id !== "string" || !ID.test(p.id)) err("bad_id", `${at}: \`id\` must be lowercase letters, digits and dashes.`);
      else if (seen.has(p.id)) err("duplicate_part", `${at}: the id is used twice.`);
      seen.add(p.id);
      if (typeof p.label !== "string" || !p.label.trim()) err("missing_label", `${at}: every part needs a label.`);
      else if (len(p.label) > MAX_LABEL) err("too_long", `${at}: label is ${len(p.label)} characters; the limit is ${MAX_LABEL}.`);
      if (typeof p.detail !== "string" || !p.detail.trim()) err("missing_detail", `${at}: every part needs a detail line for hover.`);
      else if (len(p.detail) > MAX_DETAIL) err("too_long", `${at}: detail is ${len(p.detail)} characters; the limit is ${MAX_DETAIL}.`);
      // what a viewer reads about a real thing must point at where it was checked
      if (draft ? !draftSources(p) : !Array.isArray(p.sources) || !p.sources.length || !p.sources.every((u) => typeof u === "string" && URL_OK.test(u))) {
        err("no_source", `${at}: \`sources\` must list at least one http(s) address its detail was checked against.`);
      }
      if (!nums(p.at, 3)) err("bad_position", `${at}: \`at\` must be [x, y, z].`);
      if (!nums(p.explode, 3)) err("bad_explode", `${at}: \`explode\` must be [x, y, z].`);
      else if (p.explode.some((x) => x !== 0)) moves++;
      if (p.parts !== undefined) {
        if (depth > 0) return err("too_deep", `${at}: a part inside a system cannot have parts of its own (two levels only).`);
        if (p.shapes !== undefined) err("bad_part", `${at}: give a system either \`parts\` or \`shapes\`, not both (it is drawn from its parts).`);
        if (!Array.isArray(p.parts) || p.parts.length < 2) return err("no_parts", `${at}: a system that opens needs at least 2 parts.`);
        level(p.parts, `${p.id || at} >`, depth + 1);
      } else if (!Array.isArray(p.shapes) || !p.shapes.length) err("no_shapes", `${at}: needs at least one shape.`);
      else shapes(p.shapes, at);
    });
    if (!moves) err("nothing_moves", `${where || "top level"}: no part has an explode direction, so nothing would come apart.`.trim());
  };
  level(o.parts, "", 0);
  return { ok: errors.length === 0, errors };
}
