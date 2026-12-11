// Check first, then store. Nothing goes into the library (objects/) until its facts have been checked and scored.
//
// A new object lives in pending/<id>/ (not in git) while it waits:
//   draft.json    what the model wrote from memory (shown at once, marked unchecked; never stored in the library)
//   state.json    { state: queued | checking | held | in_library | rejected, score, problems, run, ... }
//   checked.json  written by the check worker: the object with every line fixed to what a source says
//   facts.json    written by the check worker: for every detail line, the source, the words copied from it, and how
//                 sure the worker is (0-1)
//   grade.json    written here: what this code found when it opened every source itself
//
// The score is not the worker's word for it. For every detail line this code opens the source, looks for the copied
// words on the page, and checks every number in the line is in those words:
//   line score = worker's confidence × (words found on the page ? 1 : 0.25) × (every number in them ? 1 : 0.5)
//   object score = the average line score; a line with no source scores 0.
// At 80% or more, with no line under 50%, it goes into the library by itself. Anything else is held for review and
// waits for a person to approve or reject it (`ar review`, or the studio's review page).
import { spawnSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir, homedir } from "node:os";
import { gunzipSync } from "node:zlib";
import { ROOT } from "./formats.mjs";
import { OBJECTS_DIR, validateObject, isDraft } from "./objects.mjs";

export const PENDING_DIR = join(ROOT, "pending");
export const PASS = 0.8, FLOOR = 0.5, MAX_CHECKS = 3, CHECK_TIMEOUT_MIN = 45;
const run = promisify(execFile);
const RUNS = join(homedir(), ".hermes", "hsub", "runs");

const dirs = (o = {}) => ({ pending: o.pending || PENDING_DIR, library: o.library || OBJECTS_DIR });
const readJson = (f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const writeJson = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + "\n");
const today = () => new Date().toLocaleDateString("en-CA");

export function getState(id, o) { return readJson(join(dirs(o).pending, id, "state.json")); }
export function setState(id, patch, o) {
  const f = join(dirs(o).pending, id, "state.json");
  const s = { ...(readJson(f) || { id }), ...patch, updatedAt: new Date().toISOString() };
  writeJson(f, s); return s;
}
export function pendingIds(o) {
  const d = dirs(o).pending;
  return existsSync(d) ? readdirSync(d).filter((x) => existsSync(join(d, x, "state.json"))).sort() : [];
}
export const listPending = (o) => pendingIds(o).map((id) => getState(id, o));

// A new object waiting (or held) is shown again instead of being drafted and checked a second time.
const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
const nameWords = (name) => [...words(String(name).replace(/\([^)]*\)/g, " ")), ...words((String(name).match(/\([^)]*\)/g) || []).join(" ")).filter((w) => /\d/.test(w))];
export function findPending(thing, id, o) {
  const want = new Set(words(thing));
  for (const s of listPending(o)) {
    if (!s || s.state === "rejected") continue;
    const d = readJson(join(dirs(o).pending, s.id, "draft.json"));
    if (d && (s.id === id || nameWords(d.name).every((w) => want.has(w)))) return { state: s, draft: d };
  }
  return null;
}

export function savePending(o, { thing }, opt) {
  const d = join(dirs(opt).pending, o.id);
  rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true });
  writeJson(join(d, "draft.json"), o);
  return setState(o.id, { id: o.id, name: o.name, thing, state: "drafted", createdAt: new Date().toISOString() }, opt);
}

// ---- the worker ----
export function checkPrompt(id) {
  const d = `pending/${id}`;
  return `${d}/draft.json in ${ROOT} is a DRAFT object: written from a model's memory, with no sources. Check it before it may go
into the library. Work only inside ${d}/. Do not touch objects/ and do not commit.

1. Copy ${d}/draft.json to ${d}/checked.json and work on that copy. For every system and every part, find a source
   that states its detail line: the maker's own pages and manuals first, then teardowns (iFixit), then Wikipedia.
   Rewrite the line to what the source says, or drop the part if nothing supports it (keep at least 2 systems, and
   the shapes, positions and explode directions as they are unless a part is dropped). Put the address in its "sources".
2. In checked.json: remove "status", set "checked" to "${today()}", change the caption so it no longer says
   "unchecked" (it must still say "Simplified"), and say in "notes" that sizes and positions are estimates.
3. Write ${d}/facts.json: a JSON array with one entry per detail line in checked.json (and one for the caption if it
   has a number in it):
   { "where": "<system id>" or "<system id>/<part id>" or "caption", "text": "<the detail line exactly as in checked.json>",
     "source": "<the address>", "quote": "<5 to 40 words copied exactly from that page that state the fact, including
     every number in the line>", "confidence": <0 to 1> }
   A line with two facts from two pages may have two entries. Confidence: 0.9 or more only when the page is the maker's
   or a teardown and the quote says the fact directly; 0.6-0.8 when it is a secondary page or you had to infer;
   under 0.5 when you are guessing. Be honest: anything under 80% overall waits for a person, which is fine.
4. Run: node bin/ar.mjs grade ${id} --dry
   It opens every source itself, looks for your quote on the page and the numbers in your quote, and prints the score.
   Fix what it reports (a quote not found on the page: copy it exactly, or use a page that can be opened; a number not
   in the quote: quote the sentence that has it, or change the line). Twice at most; do not raise a confidence to pass.
Finish with a short list: facts corrected, parts dropped, lines you could not source.`;
}

export function startCheck(id, o) {
  const r = spawnSync("hsub", ["--backend", "claude", "--background", "--cwd", ROOT, "--timeout", String(CHECK_TIMEOUT_MIN * 60 - 300), "--auto-resume", "0",
    "--max-turns", "150", "--claude-permission-mode", "acceptEdits", "--allowed-tools", "Bash,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch",
    "--project-name", "Artifact Renderer", "--mini", `fact-check ${id}`, "--visibility", "low", "--risk", "low", checkPrompt(id)], { encoding: "utf8" });
  const m = /started (\S+)/.exec(r.stdout || "");
  if (!m) return setState(id, { state: "held", problems: [`the check could not start: ${(r.stderr || r.stdout || "hsub failed").slice(0, 200)}`] }, o);
  return setState(id, { state: "checking", run: m[1], checkStarted: new Date().toISOString() }, o);
}

// Queue a check; at most MAX_CHECKS run at once (each is a full agent: ~9 min, ~$3.50).
export function queueCheck(id, o, start = startCheck) {
  setState(id, { state: "queued" }, o);
  pump(o, start);
  return getState(id, o);
}
export function pump(o, start = startCheck) {
  const all = listPending(o);
  let running = all.filter((s) => s.state === "checking").length;
  for (const s of all.filter((x) => x.state === "queued")) if (running < MAX_CHECKS) { start(s.id, o); running++; }
}

function runEnded(run) {
  const m = readJson(join(RUNS, run, "meta.json"));
  return m && !["running", "starting", "queued", "pending", "launching"].includes(m.status) ? m : null;
}

// ---- opening the sources ----
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', deg: "°", times: "×", hellip: "..." };
export function htmlText(h) {
  return h.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? " ");
}
export function norm(s) {
  return String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/(\d)\.(\d)/g, "$1\u0000$2").replace(/[^a-z0-9\u0000]+/g, " ").replace(/\u0000/g, ".").trim();
}
const numbers = (s) => [...new Set(norm(s).match(/\d+(?:\.\d+)?/g) || [])];

// Many makers' sites put a bot wall in front of their pages (raspberrypi.com answers 403 to anything but a person's
// browser). Then the same page is read from the Internet Archive's copy, if it has one; otherwise the line cannot be
// confirmed and scores low, which sends it to a person.
export async function openSource(url, cache = new Map()) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    const direct = await fetchText(url);
    if (direct.ok || !/answered (401|403|429|503)|could not be opened/.test(direct.why)) return direct;
    // the newest copy and one from about a year before (a copy is sometimes an empty shell of scripts)
    const texts = [], year = new Date().getFullYear();
    for (const ts of ["", String(year - 1)]) {
      try {
        const av = await fetchText(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}${ts ? `&timestamp=${ts}` : ""}`, { browser: false, raw: true });
        const a = av.raw ? JSON.parse(av.raw) : null;
        const snap = a && a.archived_snapshots && a.archived_snapshots.closest;
        if (!snap || !snap.available) continue;
        const copy = await fetchText(snap.url.replace(/^http:/, "https:").replace(/\/web\/(\d+)\//, "/web/$1id_/"), { browser: false });
        if (copy.ok && copy.text) texts.push(copy.text);
      } catch { /* no copy */ }
    }
    return texts.length ? { ok: true, text: texts.join(" | "), via: "archive.org" } : direct;
  })();
  cache.set(url, p);
  return p;
}

// curl, not fetch: archive.org answers Node's own client with 429 but serves curl. A 429 (too many requests: several
// checks open the same sites) is tried again after a pause instead of counting against the line.
async function fetchText(url, opt = {}) {
  let r;
  for (let i = 0; i < 3; i++) {
    r = await fetchOnce(url, opt);
    if (r.ok || !/answered 429/.test(r.why || "")) return r;
    await new Promise((ok) => setTimeout(ok, (opt.pause ?? 5000) * (i + 1)));
  }
  return r;
}
async function fetchOnce(url, { browser = true, raw = false } = {}) {
  const f = join(tmpdir(), `ar-src-${process.pid}-${Math.random().toString(36).slice(2)}`);
  try {
    const args = ["-sL", "--compressed", "--max-time", "25", "-o", f, "-w", "%{http_code} %{content_type}", ...(browser ? ["-A", UA] : []), url];
    const { stdout } = await run("curl", args, { encoding: "utf8" }).catch((e) => ({ stdout: e.stdout || "000 " }));
    const [code, type = ""] = stdout.trim().split(" ");
    if (code === "000" || !existsSync(f)) return { ok: false, why: "the page could not be opened" };
    if (!/^2/.test(code)) return { ok: false, why: `the page answered ${code}` };
    let buf = readFileSync(f);
    if (raw) return { ok: true, raw: buf.toString("utf8") };
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = gunzipSync(buf);   // archive.org hands back the page as it was stored
    if (/pdf/i.test(type) || buf.subarray(0, 5).toString() === "%PDF-") {
      writeFileSync(f, buf);
      const t = spawnSync("pdftotext", ["-q", f, "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      return t.stdout ? { ok: true, text: norm(t.stdout) } : { ok: false, why: "the PDF has no text" };
    }
    return { ok: true, text: norm(htmlText(htmlText(buf.toString("utf8")))) };
  } finally { rmSync(f, { force: true }); }
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

// The quote is on the page: exactly, or (allowing for markup between words) 80% of its 5-word runs are.
export function quoteOnPage(quote, page) {
  const q = norm(quote);
  if (!q || q.split(" ").length < 3) return false;
  if (` ${page} `.includes(` ${q} `)) return true;
  const w = q.split(" ");
  if (w.length < 8) return false;
  const runs = []; for (let i = 0; i + 5 <= w.length; i++) runs.push(w.slice(i, i + 5).join(" "));
  return runs.filter((r) => page.includes(r)).length / runs.length >= 0.8;
}

// Every line a viewer reads: system and part details, and the caption when it carries a number.
export function linesOf(o) {
  const out = [];
  if (/\d/.test(o.caption || "")) out.push({ where: "caption", text: o.caption });
  for (const p of o.parts || []) {
    out.push({ where: p.id, text: p.detail });
    for (const q of p.parts || []) out.push({ where: `${p.id}/${q.id}`, text: q.detail });
  }
  return out;
}

export async function grade(id, o = {}) {
  const d = join(dirs(o).pending, id), problems = [];
  const checked = readJson(join(d, "checked.json")), facts = readJson(join(d, "facts.json"));
  if (!checked) return { score: 0, pass: false, lines: [], problems: ["the check wrote no checked object"] };
  const v = validateObject(checked, checked.id);
  if (!v.ok) problems.push(...v.errors.slice(0, 5).map((e) => `checked object: ${e.message}`));
  if (isDraft(checked)) problems.push("the checked object is still marked as a draft");
  if (checked.id !== id) problems.push(`the checked object's id is "${checked.id}", not "${id}"`);
  if (!Array.isArray(facts)) problems.push("the check wrote no facts list (facts.json)");
  const cache = new Map(), list = Array.isArray(facts) ? facts.filter((f) => f && typeof f === "object") : [];
  const lines = await Promise.all(linesOf(checked).map(async (l) => {
    const mine = list.filter((f) => f.where === l.where);
    if (!mine.length) return { ...l, score: 0, why: "no source given for this line" };
    if (!mine.some((f) => norm(f.text) === norm(l.text))) return { ...l, score: 0, why: "the facts list has a different line from the one shown" };
    const seen = await Promise.all(mine.map(async (f) => {
      const conf = Math.max(0, Math.min(1, Number(f.confidence) || 0));
      if (typeof f.source !== "string" || !/^https?:\/\//.test(f.source)) return { ...f, conf, found: false, why: "no address" };
      const page = await openSource(f.source, cache);
      if (!page.ok) return { ...f, conf, found: false, why: page.why };
      const found = quoteOnPage(f.quote || "", page.text);
      return { ...f, conf, found, why: found ? "" : "the quoted words are not on the page" };
    }));
    const found = seen.filter((f) => f.found);
    const inQuotes = new Set(found.flatMap((f) => numbers(f.quote)));
    const missing = numbers(l.text).filter((n) => !inQuotes.has(n));
    const conf = Math.max(...(found.length ? found : seen).map((f) => f.conf));
    const score = Math.round(conf * (found.length ? 1 : 0.25) * (missing.length ? 0.5 : 1) * 100) / 100;
    const why = [!found.length && seen.map((f) => f.why).filter(Boolean)[0], missing.length && `${missing.join(", ")} not in the quoted words`].filter(Boolean).join("; ");
    return { ...l, score, why, sources: seen.map((f) => ({ url: f.source, quote: f.quote, confidence: f.conf, found: f.found, why: f.why })) };
  }));
  const score = lines.length ? Math.round((lines.reduce((a, l) => a + l.score, 0) / lines.length) * 100) / 100 : 0;
  const weak = lines.filter((l) => l.score < FLOOR);
  if (weak.length) problems.push(`${weak.length} line(s) under ${FLOOR * 100}% (${weak.map((l) => l.where).join(", ")})`);
  return { score, pass: score >= PASS && !problems.length, lines, problems };
}

// Grade a finished check and act on it: into the library, or held for a person.
export async function settle(id, o = {}) {
  const g = await grade(id, o);
  writeJson(join(dirs(o).pending, id, "grade.json"), g);
  if (g.pass) return promote(id, { by: "check", score: g.score }, o);
  const reasons = [...g.problems]; if (g.score < PASS) reasons.unshift(`score ${Math.round(g.score * 100)}% is under ${PASS * 100}%`);
  return setState(id, { state: "held", score: g.score, problems: reasons }, o);
}

export async function promote(id, { by, score }, o = {}) {
  const { pending, library } = dirs(o);
  const c = readJson(join(pending, id, "checked.json"));
  if (!c || !validateObject(c, c.id).ok || isDraft(c)) throw new Error(`${id}: there is no valid checked object to store`);
  let to = c.id; for (let n = 2; existsSync(join(library, `${to}.json`)); n++) to = `${c.id}-${n}`;
  const out = { ...c, id: to, check: { score, by, date: today() } };
  writeJson(join(library, `${to}.json`), out);
  // keep the evidence with the library: every line's source, copied words and score (objects/checks/<id>.json)
  const g = readJson(join(pending, id, "grade.json"));
  if (g) { mkdirSync(join(library, "checks"), { recursive: true }); writeJson(join(library, "checks", `${to}.json`), { id: to, ...out.check, ...g }); }
  const s = setState(id, { state: "in_library", libraryId: to, score, by }, o);
  if (o.build !== false) { try { const { buildPage } = await import("./draft.mjs"); await buildPage(out, { video: true }); } catch (e) { setState(id, { pageError: String(e.message).slice(0, 200) }, o); } }
  return s;
}

export async function approve(id, o = {}) {
  const s = getState(id, o);
  if (!s || s.state !== "held") throw new Error(`${id} is not held for review (it is ${s ? s.state : "unknown"})`);
  const g = readJson(join(dirs(o).pending, id, "grade.json"));
  return promote(id, { by: "person", score: g ? g.score : null }, o);
}
export function reject(id, o = {}) {
  const s = getState(id, o);
  if (!s || !["held", "queued"].includes(s.state)) throw new Error(`${id} is not waiting for review (it is ${s ? s.state : "unknown"})`);
  return setState(id, { state: "rejected" }, o);
}
export function recheck(id, o = {}, start = startCheck) {
  const d = join(dirs(o).pending, id);
  for (const f of ["checked.json", "facts.json", "grade.json"]) rmSync(join(d, f), { force: true });
  setState(id, { score: null, problems: [], run: null }, o);
  return queueCheck(id, o, start);
}

// Called every few seconds by the studio: start queued checks, settle finished ones, give up on stuck ones.
let sweeping = false;
export async function sweep(o = {}) {
  if (sweeping) return; sweeping = true;
  try {
    for (const s of listPending(o)) {
      if (s.state !== "checking") continue;
      const ended = s.run && runEnded(s.run);
      const age = (Date.now() - Date.parse(s.checkStarted || s.updatedAt)) / 60000;
      if (ended || age > CHECK_TIMEOUT_MIN) {
        if (!ended) setState(s.id, { problems: [`the check ran over ${CHECK_TIMEOUT_MIN} min`] }, o);
        await settle(s.id, o);
      }
    }
    pump(o);
  } finally { sweeping = false; }
}

// What the review page shows: everything not rejected, newest first, with the graded lines.
export function reviewItems(o = {}) {
  return listPending(o).filter((s) => s && s.state !== "rejected")
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .map((s) => {
      const d = join(dirs(o).pending, s.id), g = readJson(join(d, "grade.json")), c = readJson(join(d, "checked.json"));
      return { id: s.id, name: s.name, state: s.state, score: s.score ?? null, problems: s.state === "in_library" && s.by === "check" ? [] : s.problems || [], libraryId: s.libraryId || null, by: s.by || null,
        lines: g ? g.lines : [], canApprove: !!c && validateObject(c, c.id).ok && !isDraft(c), page: `draft/${s.libraryId || s.id}/` };
    });
}
