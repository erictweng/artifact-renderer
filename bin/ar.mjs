#!/usr/bin/env node
// ar: the artifact-renderer command.
//   ar formats [--json]                 list formats and their slots (--json adds the object library)
//   ar validate <storyboard.json>       check a storyboard (exit 1 on errors)
//   ar render <storyboard.json> [--out dir] [--require-source] [--no-check]
//   ar live <storyboard.json...> [--out dir]   embeddable live versions + a test page
//   ar export <storyboard.json> [--out f]  one self-contained HTML file (offline, Claude artifacts)
//   ar doc <file.doc.md> [--out dir]       a document: prose + artifact blocks -> one scrolling page, then checked in a browser
//   ar object <id>                      check objects/<id>.json
//   ar studio [--port n]                type a thing, watch its systems appear while the model writes (streaming)
//   ar draft "<thing>" [--no-check] [--video] [--model m]   an object on screen in seconds; checked before it is stored
//   ar review                           what is waiting: being checked, held for a person (score, weak lines)
//   ar grade <id> [--dry]               open every source of a finished check and score it (--dry: print only)
//   ar approve <id> | ar reject <id> | ar recheck <id>   a person's decision on a held object
//   ar serve <dir> [--port n]            preview a live build
import { loadFormats } from "../src/formats.mjs";
import { validate } from "../src/validate.mjs";
import { render, nameFor, readStoryboard } from "../src/render.mjs";
import { buildLive } from "../src/live.mjs";
import { serve } from "../src/serve.mjs";
import { exportHtml } from "../src/export.mjs";
import { buildDoc, checkDoc } from "../src/doc.mjs";
import { loadObjects, loadObject, validateObject } from "../src/objects.mjs";
import { loadSystems, loadSystem, validateSystem, verifySources } from "../src/systems.mjs";
import { draft } from "../src/draft.mjs";
import { listPending, grade, settle, approve, reject, recheck, PASS } from "../src/factcheck.mjs";
import { studio } from "../src/stream.mjs";
import { readFileSync } from "node:fs";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const [cmd, ...rest] = process.argv.slice(2);
const flag = (f) => rest.includes(f);
const opt = (f, d) => (rest.includes(f) ? rest[rest.indexOf(f) + 1] : d);
const file = rest.find((a, i) => !a.startsWith("--") && !["--out", "--title", "--port", "--host", "--model"].includes(rest[i - 1]));

const printErrors = (errors) => errors.forEach((e) => console.error(`  ✗ ${e.code}${e.slot ? ` [${e.slot}]` : ""}: ${e.message}`));

if (cmd === "formats" && flag("--json")) {
  // everything a document author (or the artifact-doc skill) may use: formats with their slots, and library objects
  const objects = Object.values(loadObjects()).map((o) => ({ id: o.id, name: o.name, checked: o.checked,
    parts: o.parts.map((p) => (p.parts ? { id: p.id, label: p.label, opensInto: p.parts.map((c) => c.label) } : { id: p.id, label: p.label })) }));
  const systems = Object.values(loadSystems()).map((x) => ({ id: x.id, name: x.name, checked: x.checked,
    steps: x.steps.map((p) => (p.steps ? { id: p.id, label: p.label, opensInto: p.steps.map((c) => c.label) } : { id: p.id, label: p.label })) }));
  console.log(JSON.stringify({ formats: Object.values(loadFormats()).map(({ dir, lintAllow, lintAllowWhy, assets, ...f }) => f), objects, systems }, null, 2));
} else if (cmd === "formats") {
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
} else if (cmd === "doc" && file) {
  // ar doc <file.doc.md> [--out dir] [--check-only] [--no-page-check]
  const lineErrors = (errors) => errors.forEach((e) => console.error(`  ✗ line ${e.line}: ${e.code}: ${e.message}`));
  if (flag("--check-only")) {
    const d = checkDoc(readFileSync(file, "utf8"));
    if (d.ok) console.log(`✓ ${file}: "${d.title}", ${d.blocks.filter((b) => b.type === "artifact").length} artifact(s), all valid`);
    else { console.error(`✗ ${file}: ${d.errors.length} problem(s)`); lineErrors(d.errors); process.exit(1); }
  } else {
    const out = opt("--out", `out/docs/${nameFor(file).replace(/\.doc\.md$|\.md$/, "")}`);
    const r = await buildDoc(file, out, { log: (m) => console.log(`  ${m}`) });
    if (!r.ok) { console.error(`✗ ${file}: failed at ${r.stage}`); lineErrors(r.errors); process.exit(1); }
    console.log(`✓ ${r.out}/index.html  "${r.title}", ${r.artifacts.length} artifact(s)`);
    if (!flag("--no-page-check")) {
      const { checkPage } = await import("../src/doccheck.mjs");
      const c = await checkPage(r.out);
      for (const res of c.results) {
        for (const a of res.artifacts) {
          const bad = ["live", "plays", "scrubs", "hover"].filter((k) => !a[k]);
          console.log(`  ${bad.length ? "✗" : "✓"} ${res.size.padEnd(7)} ${a.id}${bad.length ? `: failed ${bad.join(", ")}${a.reason ? ` (${a.reason})` : ""}` : ""}`);
        }
        res.problems.forEach((p) => console.log(`  ✗ ${res.size.padEnd(7)} ${p}`));
      }
      if (!c.ok) { console.error("✗ page check failed"); process.exit(1); }
      console.log(`  page check passed · preview: ar serve ${out}`);
    }
  }
} else if (cmd === "object" && file) {
  // ar object <id>: check objects/<id>.json (shape, limits, labels, and that every detail names its sources)
  const o = loadObject(file);
  if (!o) { console.error(`✗ no objects/${file}.json. The library has: ${Object.keys(loadObjects()).join(", ")}`); process.exit(1); }
  const r = validateObject(o, file);
  if (!r.ok) { console.error(`✗ ${file}: ${r.errors.length} problem(s)`); r.errors.forEach((e) => console.error(`  ✗ ${e.code}: ${e.message}`)); process.exit(1); }
  const inner = o.parts.filter((p) => p.parts);
  console.log(`✓ ${file}: "${o.name}", ${o.parts.length} systems, ${inner.length} of them open into ${inner.reduce((n, p) => n + p.parts.length, 0)} parts, ${o.status === "draft" ? "DRAFT (facts unchecked)" : `checked ${o.checked}`}`);
  inner.forEach((p) => console.log(`    ${p.id}: ${p.parts.map((c) => c.label).join(", ")}`));
} else if (cmd === "system" && file) {
  // ar system <id> [--verify]: check systems/<id>.json; --verify also checks every repo path exists at the commit
  const sys = loadSystem(file);
  if (!sys) { console.error(`✗ no systems/${file}.json. The library has: ${Object.keys(loadSystems()).join(", ") || "nothing"}`); process.exit(1); }
  const r = validateSystem(sys, file);
  if (!r.ok) { console.error(`✗ ${file}: ${r.errors.length} problem(s)`); r.errors.forEach((e) => console.error(`  ✗ ${e.code}: ${e.message}`)); process.exit(1); }
  const inner = sys.steps.filter((p) => p.steps);
  console.log(`✓ ${file}: "${sys.name}", ${sys.steps.length} steps, ${inner.length} of them open into ${inner.reduce((n, p) => n + p.steps.length, 0)} steps, checked ${sys.checked}`);
  inner.forEach((p) => console.log(`    ${p.id}: ${p.steps.map((c) => c.label).join(", ")}`));
  if (flag("--verify")) {
    const v = verifySources(sys);
    if (!v.ok) { v.problems.forEach((p) => console.error(`  ✗ source: ${p}`)); process.exit(1); }
    console.log(`  sources: ${v.checkedFiles} repo file(s) exist at ${sys.repo ? sys.repo.commit : "-"}` + (v.behind ? `; the repo has moved ${v.behind} commit(s) since, so re-check before trusting it` : v.behind === 0 ? "; the repo has not moved since" : ""));
  }
} else if (cmd === "draft" && file) {
  try {
    const r = await draft(file, { model: opt("--model", "sonnet"), check: !flag("--no-check"), video: flag("--video") });
    const t = Object.entries(r.times).map(([k, v]) => `${k} ${v} s`).join(" · ");
    console.log(`✓ ${r.reused ? "reused" : "drafted"} ${r.id}${r.draft ? " (DRAFT: facts unchecked)" : ""} in ${r.total.toFixed(1)} s  [${t}]` +
      (r.usd ? `  $${r.usd.toFixed(3)}` : "") + (r.rounds ? `  ${r.rounds} repair round(s): ${[...new Set(r.fixed)].join(", ")}` : ""));
    console.log(`  page: ${r.dir}/index.html   (served at /${r.url} by: ar serve out/live)`);
    (r.warnings || []).forEach((w) => console.log(`    ⚠ ${w.code}: ${w.message}`));
    (r.errors || []).forEach((w) => console.log(`    ✗ ${w.code}: ${w.message}`));
    if (!r.reused && r.state !== "drafted") console.log(`  fact check ${r.state}: it goes into the library only at ${PASS * 100}% or more (ar review)`);
    else if (r.state && r.state !== "in_library") console.log(`  already waiting: ${r.state} (ar review)`);
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
} else if (cmd === "review") {
  const all = listPending().filter((s) => s.state !== "rejected");
  if (!all.length) console.log("nothing waiting");
  for (const s of all) {
    console.log(`${s.id.padEnd(32)} ${s.state.padEnd(10)} ${s.score != null ? `${Math.round(s.score * 100)}%` : ""}`);
    (s.problems || []).forEach((p) => console.log(`    ${p}`));
  }
} else if (cmd === "grade" && file) {
  const g = flag("--dry") ? await grade(file) : null;
  if (g) {
    for (const l of g.lines) console.log(`${String(Math.round(l.score * 100)).padStart(4)}%  ${l.where.padEnd(28)} ${l.why || "ok"}`);
    g.problems.forEach((p) => console.log(`  ✗ ${p}`));
    console.log(`score ${Math.round(g.score * 100)}%: ${g.pass ? "would go into the library" : `would be held for review (needs ${PASS * 100}%, no line under 50%)`}`);
  } else { const s = await settle(file); console.log(`${file}: ${s.state}${s.score != null ? ` (${Math.round(s.score * 100)}%)` : ""}`); }
} else if (["approve", "reject", "recheck"].includes(cmd) && file) {
  try { const s = await ({ approve, reject, recheck })[cmd](file); console.log(`${file}: ${s.state}${s.libraryId ? ` -> objects/${s.libraryId}.json` : ""}`); }
  catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
} else if (cmd === "studio") {
  // ar studio [--port n]: a page to type a thing into and watch it drawn while the model writes it
  const s = await studio({ port: Number(opt("--port", 4592)), host: opt("--host", "127.0.0.1") });
  console.log(`studio at ${s.url}`);
} else if (cmd === "serve" && file) {
  const s = await serve(file, { port: Number(opt("--port", 4591)), host: opt("--host", "127.0.0.1") });
  console.log(`serving ${file} at ${s.url}`);
} else {
  console.log("usage: ar formats | ar validate <storyboard.json> [--require-source] | ar render <storyboard.json> [--out dir] [--require-source] [--no-check] | ar live <storyboard.json...> [--out dir] [--title t] | ar export <storyboard.json> [--out file.html] | ar doc <file.doc.md> [--out dir] [--check-only] [--no-page-check] | ar object <id> | ar draft "<thing>" [--no-check] [--video] [--model m] | ar review | ar grade <id> [--dry] | ar approve|reject|recheck <id> | ar studio [--port n] | ar system <id> [--verify] | ar serve <dir> [--port n]");
  process.exit(cmd ? 1 : 0);
}
