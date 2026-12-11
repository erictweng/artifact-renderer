// Build step: bundle each format's scene and generate its composition from template.html + manifest.json.
import { build as esbuild } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, statSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { loadFormats, ROOT } from "./formats.mjs";
import { loadObject, forPage } from "./objects.mjs";
import { loadSystem, forPage as systemForPage } from "./systems.mjs";

const blankDefault = (s) => (s.type === "number" ? (s.min ?? 0) : s.type === "color" ? "#888888" : s.type === "enum" ? s.options[0] : "");

// HyperFrames reads slot declarations from data-composition-variables. Defaults are blank on purpose:
// a slot that was not filled must show nothing, never another card's data.
export function variablesFor(format, values = null) {
  return format.slots.map((s) => {
    const v = { id: s.id, type: ["object", "objectPart", "system", "systemOpen", "systemStep"].includes(s.type) ? "string" : s.type, role: s.type === "color" ? "style" : "content", label: s.label,
      default: values && values[s.id] !== undefined ? values[s.id] : blankDefault(s) };
    if (s.maxLength) v.maxLength = s.maxLength;
    if (s.options) v.options = s.options.map((o) => ({ value: o, label: o }));
    return v;
  });
}

// `illustrative`: slot ids the storyboard marked as made up; a live page shows that in the hover detail.
export function compositionHtml(format, values = null, { illustrative = [] } = {}) {
  let t = readFileSync(join(format.dir, "template.html"), "utf8");
  if (!t.includes("<html lang=")) throw new Error(`${format.id}: template.html must start its tag as <html lang=...> on one line`);
  if (illustrative.length) t = t.replace("<html ", () => `<html data-ar-illustrative="${illustrative.filter((id) => /^\w+$/.test(id)).join(",")}" `);
  // a format that shows a library object gets that object's data put in the page (data, not code)
  const objSlot = format.slots.find((s) => s.type === "object");
  const obj = objSlot && values && values[objSlot.id] ? loadObject(values[objSlot.id]) : null;
  if (obj) t = t.replace('<script src="assets/scene.js">', () =>
    `<script type="application/json" id="ar-object">${JSON.stringify(forPage(obj)).replace(/</g, "\\u003c")}</script>\n<script src="assets/scene.js">`);
  // the same for a format that shows a library system
  const sysSlot = format.slots.find((s) => s.type === "system");
  const sys = sysSlot && values && values[sysSlot.id] ? loadSystem(values[sysSlot.id]) : null;
  if (sys) t = t.replace('<script src="assets/scene.js">', () =>
    `<script type="application/json" id="ar-system">${JSON.stringify(systemForPage(sys)).replace(/</g, "\\u003c")}</script>\n<script src="assets/scene.js">`);
  // the attribute is single-quoted in the template, so escape & and ' inside the JSON
  const json = JSON.stringify(variablesFor(format, values)).replace(/&/g, "&amp;").replace(/'/g, "&#39;");
  return t.replace("__VARIABLES__", () => json).replaceAll("__DURATION__", String(format.duration));
}

export async function buildFormat(format) {
  const out = join(format.dir, "composition");
  mkdirSync(join(out, "assets"), { recursive: true });
  const bundle = join(out, "assets", "scene.js");
  // always rebundle (about 0.1 s): a change in formats/_lib must reach every format
  await esbuild({ entryPoints: [join(format.dir, "src", "scene.js")], bundle: true, format: "iife", minify: true,
    outfile: bundle, logLevel: "warning" });
  const stale = true;
  for (const f of format.assets || []) {   // vendored files (fonts) the composition loads from assets/
    const to = join(out, "assets", f.to); mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(ROOT, f.from), to);
  }
  writeFileSync(join(out, "index.html"), compositionHtml(format));
  return { id: format.id, bundle, rebuilt: stale };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of Object.values(loadFormats())) {
    const r = await buildFormat(f);
    console.log(`built ${r.id}: ${(statSync(r.bundle).size / 1024).toFixed(0)} KB`);
  }
}
