#!/usr/bin/env node
// ar: the artifact-renderer command.
//   ar formats                          list formats and their slots
//   ar validate <storyboard.json>       check a storyboard (exit 1 on errors)
//   ar render <storyboard.json> [--out dir] [--require-source] [--no-check]
//   ar live <storyboard.json...> [--out dir]   embeddable live versions + a test page
//   ar export <storyboard.json> [--out f]  one self-contained HTML file (offline, Claude artifacts)
//   ar serve <dir> [--port n]            preview a live build
import { loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { render, nameFor, readStoryboard } from "../src/render.mjs";
import { buildLive } from "../src/live.mjs";
import { serve } from "../src/serve.mjs";
import { exportHtml } from "../src/export.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const [cmd, ...rest] = process.argv.slice(2);
const flag = (f) => rest.includes(f);
const opt = (f, d) => (rest.includes(f) ? rest[rest.indexOf(f) + 1] : d);
const file = rest.find((a, i) => !a.startsWith("--") && !["--out", "--title", "--port", "--host"].includes(rest[i - 1]));

const printErrors = (errors) => errors.forEach((e) => console.error(`  ✗ ${e.code}${e.slot ? ` [${e.slot}]` : ""}: ${e.message}`));

if (cmd === "formats") {
  for (const f of Object.values(loadFormats())) {
    console.log(`${f.id}  (${f.name}, ${f.duration} s)  ${f.summary}`);
    for (const s of f.slots) console.log(`    ${s.required ? "*" : " "} ${s.id.padEnd(16)} ${s.type}${s.maxLength ? ` ≤${s.maxLength}` : ""}${s.min !== undefined ? ` ${s.min}–${s.max}` : ""}  ${s.label}`);
  }
} else if (cmd === "validate" && file) {
  const r = validate(readStoryboard(file), loadFormats(), { requireSource: flag("--require-source") });
  if (r.ok) console.log(`✓ ${file}: valid (${Object.keys(r.values).length} slots)`);
  else { console.error(`✗ ${file}: ${r.errors.length} problem(s)`); printErrors(r.errors); process.exit(1); }
} else if (cmd === "render" && file) {
  const r = await render(readStoryboard(file), opt("--out", "out"), { name: nameFor(file), requireSource: flag("--require-source"), check: !flag("--no-check") });
  if (r.ok) {
    console.log(`✓ ${r.mp4}\n  ${r.poster}\n  ${r.seconds} s · ${r.width}×${r.height} · ${r.frames} frames · ${(r.bytes / 1e6).toFixed(1)} MB · rendered in ${r.renderSeconds} s`);
    if (r.check) console.log(`  check: 0 errors, ${r.check.warnings.length} warning(s), ${r.check.allowed.length} allowlisted`);
    (r.check ? r.check.warnings : []).forEach((w) => console.log(`    ⚠ ${w.code}: ${w.message.slice(0, 140)}`));
  } else {
    console.error(`✗ failed at: ${r.stage}`);
    if (r.validation && r.validation.length) printErrors(r.validation);
    if (r.check && !r.check.ok) r.check.errors.forEach((e) => console.error(`  ✗ ${e.area}/${e.code}${e.text ? ` "${e.text}"` : ""}: ${e.message.slice(0, 200)}`));
    if (r.ending && r.ending.blank) console.error(`  ✗ blank ending: a tail frame is a flat colour (spread ${r.ending.minSpread})`);
    if (r.error) console.error("  " + r.error);
    process.exit(1);
  }
} else if (cmd === "live" && file) {
  const files = rest.filter((a, i) => !a.startsWith("--") && !["--out", "--title"].includes(rest[i - 1]));
  try {
    const r = await buildLive(files, opt("--out", "out/live"), { title: opt("--title", "Artifacts") });
    console.log(`✓ ${r.out}/index.html  (${r.items.join(", ")})\n  preview: ar serve ${opt("--out", "out/live")}`);
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
} else if (cmd === "export" && file) {
  const name = nameFor(file), out = resolve(opt("--out", `out/export/${name}.html`));
  const r = await exportHtml(readStoryboard(file), { name });
  if (!r.ok) {
    console.error(`✗ failed at: ${r.stage}`);
    if (r.errors) printErrors(r.errors);
    if (r.report && r.report.check) r.report.check.errors.forEach((e) => console.error(`  ✗ ${e.area}/${e.code}: ${e.message.slice(0, 200)}`));
    process.exit(1);
  }
  mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, r.html);
  console.log(`✓ ${out}\n  one file, ${(r.bytes / 1024).toFixed(0)} KB, nothing loaded from the network`);
} else if (cmd === "serve" && file) {
  const s = await serve(file, { port: Number(opt("--port", 4591)), host: opt("--host", "127.0.0.1") });
  console.log(`serving ${file} at ${s.url}`);
} else {
  console.log("usage: ar formats | ar validate <storyboard.json> [--require-source] | ar render <storyboard.json> [--out dir] [--require-source] [--no-check] | ar live <storyboard.json...> [--out dir] [--title t] | ar export <storyboard.json> [--out file.html] | ar serve <dir> [--port n]");
  process.exit(cmd ? 1 : 0);
}
