// System library. A system is data only: up to 10 steps joined by arrows, and each step may open into up to 10
// steps of its own (two levels, like objects). Every step carries the label and short note drawn in its box, the
// detail a viewer reads on hover, who or what runs it, and the sources the detail was checked against.
// For one of Eric's own systems the source is the code: a path inside `repo`, read at the commit in `repo.commit`.
// `ar system <id> --verify` checks every such path exists at that commit and says how far the repo has moved since.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { ROOT } from "./formats.mjs";
import { layout, LIMITS } from "../formats/_lib/flowlayout.js";

export const SYSTEMS_DIR = join(ROOT, "systems");
export const MAX = { label: 22, note: 30, who: 14, detail: 110, edge: 12 };
const ID = /^[a-z0-9][a-z0-9-]*$/, URL_OK = /^https?:\/\/\S+$/, SHA = /^[0-9a-f]{7,40}$/;
// a path inside the repo: plain relative segments, an optional #L12 or #L12-L40 line anchor
const PATH_OK = /^(?!\/)(?!.*(^|\/)\.\.(\/|$))[\w.@+-]+(\/[\w.@+-]+)*(#L\d+(-L\d+)?)?$/;
const len = (s) => [...s].length;

export function systemIds(dir = SYSTEMS_DIR) {
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")).sort() : [];
}
export function loadSystem(id, dir = SYSTEMS_DIR) {
  const file = join(dir, `${id}.json`);
  return ID.test(String(id)) && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}
export function loadSystems(dir = SYSTEMS_DIR) {
  return Object.fromEntries(systemIds(dir).map((id) => [id, loadSystem(id, dir)]));
}
// what a page needs to draw the system: no sources, repo or notes
export function forPage(s) {
  const step = (p) => ({ id: p.id, label: p.label, note: p.note || "", who: p.who || "", detail: p.detail, to: p.to || [],
    ...(p.steps ? { steps: p.steps.map(step) } : {}) });
  return { id: s.id, name: s.name, caption: s.caption, steps: s.steps.map(step) };
}
// the steps a view shows: the whole system, or the inside of one step
export function stepsOf(s, focus) {
  if (!focus) return s.steps;
  const f = s.steps.find((p) => p.id === focus);
  return f && f.steps ? f.steps : null;
}

export function validateSystem(s, fileId) {
  const errors = [];
  const err = (code, message) => errors.push({ code, message });
  if (!s || typeof s !== "object" || Array.isArray(s)) { err("bad_system", "A system is { id, name, caption, checked, steps }."); return { ok: false, errors }; }
  if (typeof s.id !== "string" || !ID.test(s.id)) err("bad_id", "`id` must be lowercase letters, digits and dashes.");
  if (fileId !== undefined && s.id !== fileId) err("bad_id", `id "${s.id}" does not match its file name "${fileId}".`);
  if (typeof s.name !== "string" || !s.name.trim()) err("missing_name", "`name` is required.");
  if (typeof s.caption !== "string" || !/simplified/i.test(s.caption)) err("no_simplified_caption", "`caption` must say the map is simplified.");
  else if (len(s.caption) > 80) err("too_long", `caption is ${len(s.caption)} characters; the limit is 80.`);
  if (typeof s.checked !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.checked)) err("not_checked", "`checked` must be the date (YYYY-MM-DD) the steps were checked against their sources.");
  const repo = s.repo;
  if (repo !== undefined && (!repo || typeof repo.name !== "string" || !ID.test(repo.name) || typeof repo.path !== "string" || !SHA.test(String(repo.commit)))) {
    err("bad_repo", "`repo` is { name, path (where it lives on this machine), commit (the sha the steps were read at) }.");
  }
  if (!Array.isArray(s.steps) || s.steps.length < 2) { err("no_steps", "A system needs at least 2 steps."); return { ok: false, errors }; }

  const level = (list, where, depth) => {
    const seen = new Set();
    list.forEach((p, i) => {
      const at = `${where}step ${i + 1}${p && p.id ? ` (${p.id})` : ""}`;
      if (!p || typeof p !== "object") return err("bad_step", `${at} is not an object.`);
      if (typeof p.id !== "string" || !ID.test(p.id)) err("bad_id", `${at}: \`id\` must be lowercase letters, digits and dashes.`);
      else if (seen.has(p.id)) err("duplicate_step", `${at}: the id is used twice.`);
      seen.add(p.id);
      for (const [k, max, need] of [["label", MAX.label, true], ["note", MAX.note, false], ["who", MAX.who, false], ["detail", MAX.detail, true]]) {
        if (p[k] === undefined && !need) continue;
        if (typeof p[k] !== "string" || !p[k].trim()) err(k === "detail" ? "missing_detail" : "missing_label", `${at}: \`${k}\` must be text${need ? " and is required" : ""}.`);
        else if (len(p[k]) > max) err("too_long", `${at}: ${k} is ${len(p[k])} characters; the limit is ${max}.`);
      }
      // what a viewer reads about a real system must point at where it was checked: a web page, or a file in `repo`
      const okSource = (u) => typeof u === "string" && (URL_OK.test(u) || (repo && PATH_OK.test(u)));
      if (!Array.isArray(p.sources) || !p.sources.length || !p.sources.every(okSource)) {
        err("no_source", `${at}: \`sources\` must list at least one http(s) address${repo ? " or a path inside the repo (zoro/ingest.py, or zoro/ingest.py#L10-L40)" : ""} its detail was checked against.`);
      }
      if (p.to !== undefined && (!Array.isArray(p.to) || !p.to.every((t) => typeof t === "string" || (t && typeof t.id === "string" && (t.label === undefined || typeof t.label === "string"))))) {
        err("bad_arrow", `${at}: \`to\` is a list of step ids, or { id, label } for an arrow with a word on it.`);
      }
      (Array.isArray(p.to) ? p.to : []).forEach((t) => { const lab = t && t.label; if (typeof lab === "string" && len(lab) > MAX.edge) err("too_long", `${at}: arrow label "${lab}" is ${len(lab)} characters; the limit is ${MAX.edge}.`); });
      if (p.steps !== undefined) {
        if (depth > 0) return err("too_deep", `${at}: a step inside a step cannot open again (two levels only).`);
        if (!Array.isArray(p.steps) || p.steps.length < 2) return err("no_steps", `${at}: a step that opens needs at least 2 steps inside.`);
        level(p.steps, `${p.id || at} > `, depth + 1);
      }
    });
    // arrows point at steps on the same level
    const ids = new Set(list.map((p) => p && p.id));
    list.forEach((p) => (Array.isArray(p && p.to) ? p.to : []).forEach((t) => {
      const id = typeof t === "string" ? t : t && t.id;
      if (!ids.has(id)) err("unknown_step", `${where}${p.id}: arrow to "${id}", which is not a step at this level.`);
      else if (id === p.id) err("bad_arrow", `${where}${p.id}: an arrow from a step to itself has nowhere to go; describe the repeat in its note.`);
    }));
    const L = layout(list.filter((p) => p && typeof p.id === "string"));
    if (!L.ok) err("does_not_fit", `${where || "top level"}: ${L.why}. Group steps, or move detail into a step that opens.`.replace(/^ > /, ""));
  };
  level(s.steps, "", 0);
  return { ok: errors.length === 0, errors };
}

// ---- sources that are files in a repo on this machine ----
const expand = (p) => (p.startsWith("~/") ? join(homedir(), p.slice(2)) : p);
const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
// -> { ok, problems[], checkedFiles, behind (commits on HEAD since repo.commit, or null) }
export function verifySources(s) {
  const problems = [], files = new Set();
  const walk = (list) => list.forEach((p) => { (p.sources || []).filter((u) => !URL_OK.test(u)).forEach((u) => files.add(u.split("#")[0])); if (p.steps) walk(p.steps); });
  walk(s.steps || []);
  if (!files.size) return { ok: true, problems, checkedFiles: 0, behind: null };
  if (!s.repo) return { ok: false, problems: ["paths are listed as sources but there is no `repo`"], checkedFiles: 0, behind: null };
  const dir = expand(s.repo.path);
  let behind = null;
  try { git(dir, "cat-file", "-e", `${s.repo.commit}^{commit}`); } catch { return { ok: false, problems: [`${s.repo.path}: commit ${s.repo.commit} not found (is the repo on this machine?)`], checkedFiles: 0, behind }; }
  for (const f of files) { try { git(dir, "cat-file", "-e", `${s.repo.commit}:${f}`); } catch { problems.push(`${f}: not in ${s.repo.name} at ${s.repo.commit}`); } }
  try { behind = Number(git(dir, "rev-list", "--count", `${s.repo.commit}..HEAD`)); } catch { /* detached or shallow */ }
  return { ok: problems.length === 0, problems, checkedFiles: files.size, behind };
}
export { LIMITS };
