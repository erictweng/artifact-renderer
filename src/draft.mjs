// Draft mode: an object on screen in seconds, checked afterwards.
//
//   ar draft "<thing>"            reuse it if the library has it; otherwise one model call writes objects/<id>.json
//                                 from what the model already knows ("status": "draft", caption says "unchecked"),
//                                 the validator and the page's own part_hidden check run, one repair call if needed,
//                                 and a live page (no video) is built at out/live/draft/<id>/.
//   ar draft "<thing>" --check    also starts a background worker that sources every line (skills/artifact/SKILL.md),
//                                 fixes or drops what it cannot source, removes the draft status and adds the video.
//
// The speed comes from skipping research, the agent loop and the video render; nothing is skipped silently: an
// unchecked object says so on screen until the check has run.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { ROOT, loadFormats } from "./formats.mjs";
import { OBJECTS_DIR, MAX_PARTS, MAX_LABEL, MAX_DETAIL, SHAPES, FINISHES, objectIds, loadObject, validateObject, isDraft } from "./objects.mjs";
import { validate } from "./validate.mjs";
import { buildArtifact, writeIndex } from "./live.mjs";
import { selfCheck } from "./selfcheck.mjs";

export const DRAFT_DIR = join(ROOT, "out", "live", "draft");
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);

// The library is checked first: same id, or every word of an object's name appears in what was asked for.
export function findInLibrary(thing, dir = OBJECTS_DIR) {
  const want = new Set(words(thing)), id = slug(thing);
  for (const oid of objectIds(dir)) {
    const o = loadObject(oid, dir);
    if (oid === id || (o && words(o.name).every((w) => want.has(w)))) return o;
  }
  return null;
}

function example() {
  // a real library object with its sources removed: the shape of a draft
  const o = JSON.parse(readFileSync(join(OBJECTS_DIR, "raspberry-pi.json"), "utf8"));
  const strip = (p) => { delete p.sources; (p.parts || []).forEach(strip); return p; };
  o.parts.forEach(strip); delete o.checked; delete o.notes;
  // header first, parts last: the studio shows the name the moment it is written, then each system as it closes
  const { id, name, parts } = o;
  return JSON.stringify({ id, name, caption: "Simplified model · facts unchecked", status: "draft", parts });
}

export function systemPrompt() {
  return `You write one JSON object describing a physical thing as a simplified 3D exploded view. Output only the JSON,
no prose, no code fence. It is drawn by an engine from your numbers; nobody will edit it before it is shown.

Top level: id (lowercase-dashes), name, caption (max 80 chars, must contain "Simplified" and "unchecked"),
status: "draft", notes (what you are unsure of), parts.

Parts: 4 to ${MAX_PARTS} systems a viewer would name. Each: id, label (max ${MAX_LABEL} chars, aim for 16), detail (max ${MAX_DETAIL} chars, one
concrete fact you are confident of: a number, material or job; aim for 70 characters, the limit is hard), at [x,y,z], explode [x,y,z], and either shapes or
parts. Open 1 to 3 of the most interesting systems into 2 to ${MAX_PARTS} parts of their own (same fields, positions relative to
the system; no third level). Do not invent numbers you are unsure of; say less instead.

Shapes (pick sizes in one real unit, e.g. mm; the view scales itself): box [w,h,d] (+ round r), cylinder [r,h] (axis up),
sphere [r], wedge [w,h,d], tube [outer r, inner r, length], wheel [r, width] (axle along z),
extrude {points:[[x,y],...], depth, bevel?} (a side silhouette, depth along z: use it for bodies, casings, wings),
lathe [[radius,y],...] (half profile spun around y: nozzles, tanks, knobs).
Every shape: color "#rrggbb" required; optional at, rotate [deg x,y,z], repeat {count:[nx,ny,nz], step:[x,y,z]} (max 200
copies: fins, cells, keys, vents), finish (${FINISHES.join(", ")}), edges true, opacity.
Allowed shape kinds: ${Object.keys(SHAPES).join(", ")}.

Space: x is length, y is up, z is width (toward the viewer). explode is how far a part travels when things come apart:
give every part a different direction so no part ends up behind another when apart (spread along x and y; parts that
are inside the casing move up or out toward +z). The outer casing usually stays (explode [0,0,0]) or moves little.
Get the silhouette right with extrude/lathe, and add a few repeat pieces for detail.

Example of the exact format (a Raspberry Pi):
${example()}`;
}

// The model's reply -> the object, or null. Models sometimes slip: a code fence, a trailing comma, a key missing its
// opening quote ({sphere": ...), a letter left in a number list ([x, 0, 0]). Anything worse goes back for repair.
export function parseReply(text) {
  const body = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try { return JSON.parse(body); } catch { /* try the mended text */ }
  const mended = body.replace(/,\s*([}\]])/g, "$1").replace(/([{,]\s*)([A-Za-z_][\w-]*)"\s*:/g, '$1"$2":')
    .replace(/([[,]\s*)[a-zA-Z_]\w*(?=\s*[,\]])/g, (m, pre) => (/true|false|null/.test(m) ? m : `${pre}0`));
  try { return JSON.parse(mended); } catch { return null; }
}

export function callModel(prompt, { model, system }) {
  const t0 = Date.now();
  const r = spawnSync("claude", ["--effort", "low", "-p", "--model", model, "--output-format", "json", "--max-turns", "1", "--no-session-persistence",
    "--system-prompt", system, "--disallowedTools", "Bash,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,Task"],
    // no extended thinking (MAX_THINKING_TOKENS=0 and low effort; either alone still let it think now and then):
    // with thinking the first character comes after 45-110 s, without it the whole object in 15-20 s
    { input: prompt, cwd: join(ROOT, ".."), env: { ...process.env, MAX_THINKING_TOKENS: "0" }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 240000 });
  if (r.status !== 0 && !r.stdout) throw new Error(`model call failed: ${(r.stderr || r.error || "").toString().slice(0, 300)}`);
  const out = JSON.parse(r.stdout);
  const text = String(out.result || "");
  const obj = parseReply(text);
  if (!obj) { mkdirSync(DRAFT_DIR, { recursive: true }); writeFileSync(join(DRAFT_DIR, "last-unparsed.txt"), text); }
  return { obj, text, ms: Date.now() - t0, usd: out.total_cost_usd || 0 };
}

// Slips a model makes that have one obvious fix are fixed here (no model call): non-positive sizes, a system given
// both parts and shapes, a tube's radii swapped, rounding or bevel larger than the shape allows, more than 10 parts.
export function autofix(o) {
  if (!o || !Array.isArray(o.parts)) return o;
  const pos = (a) => { const m = Math.max(...a.map((x) => Math.abs(x) || 0), 1); return a.map((x) => (typeof x === "number" && Number.isFinite(x) ? Math.abs(x) || m * 0.02 : m * 0.02)); };
  const fixShape = (sh) => {
    for (const k of ["box", "cylinder", "sphere", "wedge", "tube", "wheel"]) {
      if (sh[k] && typeof sh[k] === "object" && !Array.isArray(sh[k])) sh[k] = Object.values(sh[k]).filter((x) => typeof x === "number");
      if (typeof sh[k] === "number") sh[k] = [sh[k]];
      if (!Array.isArray(sh[k]) || !sh[k].length) continue;
      const n = SHAPES[k], a = pos(sh[k]).slice(0, n);
      while (a.length < n) a.push(Math.min(...a));   // a missing size: as thin as its thinnest side
      sh[k] = a;
    }
    if (Array.isArray(sh.tube) && sh.tube.length === 3 && sh.tube[1] >= sh.tube[0]) sh.tube = [Math.max(sh.tube[0], sh.tube[1]), Math.min(sh.tube[0], sh.tube[1]) * 0.9, sh.tube[2]];
    if (Array.isArray(sh.box) && typeof sh.round === "number" && sh.round > Math.min(...sh.box) / 2) sh.round = Math.min(...sh.box) / 2.2;
    if (sh.round !== undefined && !sh.box) delete sh.round;
    if (sh.extrude && typeof sh.extrude.bevel === "number" && sh.extrude.depth > 0 && sh.extrude.bevel >= sh.extrude.depth / 2) sh.extrude.bevel = sh.extrude.depth / 4;
    if (Array.isArray(sh.lathe)) sh.lathe = sh.lathe.map(([r, y]) => [Math.abs(r), y]);
  };
  const walk = (list) => { list.splice(MAX_PARTS); list.forEach((p) => {
    if (p.parts && p.shapes) delete p.shapes;
    (p.shapes || []).forEach(fixShape); if (p.parts) walk(p.parts);
  }); };
  walk(o.parts);
  return o;
}

function shorten(o, { model }) {
  const long = [], len = (x) => [...x].length;
  if (len(o.caption || "") > 80) long.push({ key: "caption", get: () => o.caption, set: (v) => { o.caption = v; }, max: 80 });
  const walk = (list, at) => list.forEach((p) => {
    if (len(p.label || "") > MAX_LABEL) long.push({ key: `${at}${p.id}.label`, get: () => p.label, set: (v) => { p.label = v; }, max: MAX_LABEL });
    if (len(p.detail || "") > MAX_DETAIL) long.push({ key: `${at}${p.id}.detail`, get: () => p.detail, set: (v) => { p.detail = v; }, max: MAX_DETAIL });
    if (p.parts) walk(p.parts, `${at}${p.id}/`);
  });
  walk(o.parts || [], "");
  const ask = Object.fromEntries(long.map((l) => [l.key, { text: l.get(), max: l.max - 6 }]));
  const r = callModel(`Shorten each text to at most "max" characters, keeping its meaning and its numbers. Return only a JSON object mapping each key to the new text.
${JSON.stringify(ask)}`,
    { model, system: "You shorten text. Output only JSON." });
  if (r.obj) long.forEach((l) => { if (typeof r.obj[l.key] === "string") l.set(r.obj[l.key]); });
  return r;
}

// Build the page for an object: the breakdown, live, with no video unless asked for.
async function page(o, { video = false } = {}) {
  const formats = loadFormats(), sb = { format: "breakdown", slots: { object: { value: o.id }, title: { value: o.name.slice(0, 40) } } };
  const v = validate(sb, formats);
  if (!v.ok) throw new Error(`storyboard: ${v.errors.map((e) => e.code).join(", ")}`);
  const out = join(DRAFT_DIR, o.id);
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "storyboard.json"), JSON.stringify(sb, null, 2) + "\n");
  const item = await buildArtifact(sb, v.values, formats.breakdown, join(out, "a"), o.id, { video });
  writeIndex(out, [item], o.name, isDraft(o) ? "Draft: drawn from the model's own knowledge in seconds. Facts are unchecked until the check has run." : `Checked ${o.checked}.`);
  listDrafts();
  return { dir: out, url: `draft/${o.id}/`, art: join(out, "a") };
}

// out/live/draft/index.html: every page made here, newest first, marked draft or checked
export function listDrafts() {
  const rows = readdirSync(DRAFT_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(DRAFT_DIR, d.name, "index.html")))
    .map((d) => ({ id: d.name, t: statSync(join(DRAFT_DIR, d.name, "index.html")).mtimeMs, checked: existsSync(join(DRAFT_DIR, d.name, "a", "clip.mp4")) }))
    .sort((a, b) => b.t - a.t);
  writeFileSync(join(DRAFT_DIR, "index.html"), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Drafts</title>
<style>body{font:17px/1.6 -apple-system,Helvetica,Arial,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;background:#f1efe9;color:#22241f}a{color:#22241f}span{color:#7a7d72;font-size:14px}</style>
<h1>Objects made on request</h1><p><span>Draft: drawn from the model's own knowledge, facts unchecked. Checked: every line sourced, with a video.</span></p>
<ul>${rows.map((r) => `<li><a href="${r.id}/">${r.id}</a> <span>${r.checked ? "checked" : "draft"}</span></li>`).join("")}</ul>\n`);
}

// firstCall: the first model call made some other way (the studio streams it); onValid(o): called with the valid
// object as soon as it is written, before its page is built
export async function draft(thing, { model = "sonnet", check = false, video = false, firstCall = null, onValid = null } = {}) {
  const t0 = Date.now(), times = {};
  const lap = (k, s) => { times[k] = Math.round((Date.now() - s) / 100) / 10; };

  const have = findInLibrary(thing);
  if (have) {
    if (onValid) onValid(have, { times: {}, total: (Date.now() - t0) / 1000, reused: true });
    const s = Date.now(); const p = await page(have, { video }); lap("page", s);
    const out = { reused: true, id: have.id, draft: isDraft(have), ...p, times, total: (Date.now() - t0) / 1000 };
    if (check && isDraft(have)) out.checker = startCheck(have.id);   // a draft already shown can be checked later
    return out;
  }

  const system = systemPrompt();
  let s = Date.now();
  let m = firstCall ? await firstCall(`Thing: ${thing}`, { model, system }) : callModel(`Thing: ${thing}`, { model, system }); lap("model", s);
  let o = m.obj, usd = m.usd, rounds = 0;
  const problems = () => {
    if (!o) return [{ code: "not_json", message: "The reply was not one JSON object." }];
    if (o.id !== slug(o.id || "")) o.id = slug(o.name || thing);
    autofix(o);
    return validateObject(o, o.id).errors;
  };
  let errs = problems();
  const fixed = [];
  // text that is only too long is shortened in a small call (a few seconds) instead of rewriting the whole object
  if (errs.length && errs.every((e) => e.code === "too_long")) {
    s = Date.now(); const r = shorten(o, { model }); lap("shorten", s); usd += r.usd; fixed.push("too_long"); errs = problems();
  }
  while (errs.length && rounds < 2) {
    rounds++; s = Date.now(); fixed.push(...errs.map((e) => e.code));
    mkdirSync(DRAFT_DIR, { recursive: true }); writeFileSync(join(DRAFT_DIR, "repairs.log"), `${thing}: ${errs.map((e) => e.message).join(" | ")}\n`, { flag: "a" });
    m = callModel(`Thing: ${thing}\n\nYour previous JSON:\n${o ? JSON.stringify(o) : m.text.slice(0, 20000)}\n\nIt has these problems; return the whole corrected JSON:\n${errs.map((e) => `- ${e.message}`).join("\n")}`, { model, system });
    lap(`repair${rounds}`, s); usd += m.usd; o = m.obj; errs = problems();
  }
  if (errs.length) writeFileSync(join(DRAFT_DIR, "last-invalid.json"), JSON.stringify(o, null, 1));
  if (errs.length) throw new Error(`draft is still invalid after ${rounds} repair(s): ${errs.slice(0, 5).map((e) => e.message).join(" | ")}`);
  if (existsSync(join(OBJECTS_DIR, `${o.id}.json`))) o.id = `${o.id}-draft`;
  writeFileSync(join(OBJECTS_DIR, `${o.id}.json`), JSON.stringify(o, null, 2) + "\n");
  if (onValid) onValid(o, { times: { ...times }, total: (Date.now() - t0) / 1000 });

  s = Date.now(); const p = await page(o); lap("page", s);
  // the page measures how much of each part shows when apart; report what it found (the check fixes it later)
  s = Date.now(); const sc = await selfCheck(p.art); lap("selfcheck", s);
  const out = { reused: false, id: o.id, draft: true, model, rounds, fixed, usd, ...p, warnings: sc.warnings || [], errors: sc.errors || [], times, total: (Date.now() - t0) / 1000 };
  if (check) out.checker = startCheck(o.id);
  return out;
}

// The background check: a worker with the full skill sources every line, then rebuilds the page with its video.
export function checkPrompt(id) {
  return `objects/${id}.json in ${ROOT} is a DRAFT: written from a model's memory with no sources ("status": "draft").
Make it a checked library object, following ${join(ROOT, "skills/artifact/SKILL.md")} section 2 ("Look up" and "Write"):
1. For every system and part, open a source that supports its detail line. Fix the line to what the source says,
   or drop the part if nothing supports it. Add the addresses to its "sources".
2. Remove "status", set "checked" to today's date, change the caption so it no longer says "unchecked", and list what
   you could not check (sizes, positions) in "notes".
3. Run: node bin/ar.mjs object ${id}   until it reports no problems.
4. Run: node bin/ar.mjs draft ${id} --video   (rebuilds out/live/draft/${id}/ with the checked object and its video).
   If it prints a part_hidden warning, change the explode of one of the two parts it names and run it again (twice at most).
Do not commit. Finish with a short list of what changed from the draft (facts corrected, parts dropped).`;
}

export function startCheck(id) {
  const r = spawnSync("hsub", ["--backend", "claude", "--background", "--cwd", ROOT, "--timeout", "1800", "--auto-resume", "0",
    "--max-turns", "120", "--claude-permission-mode", "acceptEdits", "--allowed-tools", "Bash,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch",
    "--project-name", "Artifact Renderer", "--mini", `check draft ${id}`, "--visibility", "low", "--risk", "low", checkPrompt(id)], { encoding: "utf8" });
  const m = /started (\S+)/.exec(r.stdout || "");
  return m ? { run: m[1] } : { error: (r.stderr || r.stdout || "hsub failed").slice(0, 300) };
}
