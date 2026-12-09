// Build step: bundle each format's scene and generate its composition from template.html + manifest.json.
import { build as esbuild } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadFormats } from "./formats.mjs";

const blankDefault = (s) => (s.type === "number" ? (s.min ?? 0) : s.type === "color" ? "#888888" : s.type === "enum" ? s.options[0] : "");

// HyperFrames reads slot declarations from data-composition-variables. Defaults are blank on purpose:
// a slot that was not filled must show nothing, never another card's data.
export function variablesFor(format, values = null) {
  return format.slots.map((s) => {
    const v = { id: s.id, type: s.type, role: s.type === "color" ? "style" : "content", label: s.label,
      default: values && values[s.id] !== undefined ? values[s.id] : blankDefault(s) };
    if (s.maxLength) v.maxLength = s.maxLength;
    if (s.options) v.options = s.options.map((o) => ({ value: o, label: o }));
    return v;
  });
}

export function compositionHtml(format, values = null) {
  const t = readFileSync(join(format.dir, "template.html"), "utf8");
  // the attribute is single-quoted in the template, so escape & and ' inside the JSON
  const json = JSON.stringify(variablesFor(format, values)).replace(/&/g, "&amp;").replace(/'/g, "&#39;");
  return t.replace("__VARIABLES__", () => json).replaceAll("__DURATION__", String(format.duration));
}

const newest = (dir) => Math.max(...readdirSync(dir).map((f) => statSync(join(dir, f)).mtimeMs));

export async function buildFormat(format, { force = false } = {}) {
  const out = join(format.dir, "composition");
  mkdirSync(join(out, "assets"), { recursive: true });
  const bundle = join(out, "assets", "scene.js");
  const stale = force || !existsSync(bundle) || statSync(bundle).mtimeMs < newest(join(format.dir, "src"));
  if (stale) {
    await esbuild({ entryPoints: [join(format.dir, "src", "scene.js")], bundle: true, format: "iife", minify: true,
      outfile: bundle, logLevel: "warning" });
  }
  writeFileSync(join(out, "index.html"), compositionHtml(format));
  return { id: format.id, bundle, rebuilt: stale };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of Object.values(loadFormats())) {
    const r = await buildFormat(f, { force: true });
    console.log(`built ${r.id}: ${(statSync(r.bundle).size / 1024).toFixed(0)} KB`);
  }
}
