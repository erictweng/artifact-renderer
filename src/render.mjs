// Render one storyboard to mp4 + poster. Order: validate -> build -> self-check (formats that measure their own text) -> HyperFrames check -> render -> poster -> blank-ending check.
// Any failure stops the pipeline and is reported; nothing half-made is left looking like a result.
import { selfCheck } from "./selfcheck.mjs";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, cpSync, rmSync, existsSync, statSync, readFileSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { ROOT, loadFormats } from "./formats.mjs";
import { validate } from "./validate.mjs";
import { buildFormat, compositionHtml } from "./build.mjs";
import { blankEnding } from "./blank.mjs";

const HF = join(ROOT, "node_modules", ".bin", "hyperframes");
// HyperFrames phones home and nags by default; every call runs with all of that off.
const HF_ENV = { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", DO_NOT_TRACK: "1", HYPERFRAMES_NO_UPDATE_CHECK: "1",
  HYPERFRAMES_SKIP_SKILLS: "1", HYPERFRAMES_NO_PREVIEW_DISCOVERY: "1" };

function hf(args, cwd) {
  return spawnSync(HF, args, { cwd, env: HF_ENV, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

// HyperFrames calls these warnings; the spec makes them rules, so they block.
const BLOCKING_WARNINGS = new Set(["text_below_floor", "first_frame_empty"]);

export function runCheck(workdir, format) {
  const r = hf(["check", "--json"], workdir);
  let data;
  try { data = JSON.parse(r.stdout); } catch { return { ok: false, errors: [{ code: "check_failed", message: (r.stderr || r.stdout).slice(-400) }], warnings: [], allowed: [] }; }
  const allow = new Set(format.lintAllow || []);
  const errors = [], warnings = [], allowed = [];
  for (const area of ["lint", "runtime", "layout", "motion", "contrast", "craft"]) {
    for (const f of (data[area] && data[area].findings) || []) {
      const item = { area, code: f.code, message: f.message, text: f.text, time: f.time };
      if (allow.has(f.code)) allowed.push(item);
      else if (f.severity === "error" || BLOCKING_WARNINGS.has(f.code)) errors.push(item);
      else if (f.severity === "warning") warnings.push(item);
    }
  }
  return { ok: errors.length === 0, errors, warnings, allowed };
}

export async function render(storyboard, outDir, { name = "artifact", requireSource = false, check = true, keepWork = false, formatsDir } = {}) {
  const t0 = Date.now();
  const formats = loadFormats(formatsDir);
  const report = { name, format: storyboard && storyboard.format, ok: false, stage: "validate" };
  const v = validate(storyboard, formats, { requireSource });
  report.validation = v.errors;
  if (!v.ok) return report;
  const format = formats[storyboard.format];

  report.stage = "build";
  await buildFormat(format);
  outDir = resolve(outDir); mkdirSync(outDir, { recursive: true });
  // A private copy of the composition with the slot values baked in as its defaults. `check` has no way to take
  // variables, so this is what lets it see the real text; it also keeps parallel renders out of each other's way.
  const work = join(outDir, `.work-${name}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  cpSync(join(format.dir, "composition", "assets"), join(work, "assets"), { recursive: true });
  writeFileSync(join(work, "index.html"), compositionHtml(format, v.values));
  writeFileSync(join(work, "package.json"), JSON.stringify({ name: `ar-${name}`, private: true }));

  let selfWarnings = [];
  try {
    if (check && format.selfCheck) {
      report.stage = "check";
      const sc = await selfCheck(work);
      if (!sc.ok) { report.check = { ok: false, errors: sc.errors.map((e) => ({ area: "self", ...e })), warnings: [], allowed: [] }; return report; }
      selfWarnings = sc.warnings.map((e) => ({ area: "self", ...e }));
    }
    if (check) {
      report.stage = "check";
      report.check = runCheck(work, format);
      report.check.warnings = selfWarnings.concat(report.check.warnings);
      if (!report.check.ok) return report;
    }
    report.stage = "render";
    const mp4 = join(outDir, `${name}.mp4`), poster = join(outDir, `${name}.png`);
    const r = hf(["render", "--output", mp4], work);
    if (r.status !== 0 || !existsSync(mp4)) { report.error = (r.stderr || r.stdout).slice(-600); return report; }

    report.stage = "poster";
    const p = spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", String(format.posterTime), "-i", mp4, "-frames:v", "1", poster], { encoding: "utf8" });
    if (p.status !== 0 || !existsSync(poster)) { report.error = p.stderr.slice(-300); return report; }

    report.stage = "blank-ending";
    report.ending = blankEnding(mp4);
    if (report.ending.blank) return report;

    const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_frames:format=duration", "-of", "json", mp4], { encoding: "utf8" });
    const info = JSON.parse(probe.stdout);
    Object.assign(report, { ok: true, stage: "done", mp4, poster, seconds: Number(info.format.duration),
      width: info.streams[0].width, height: info.streams[0].height, frames: Number(info.streams[0].nb_frames),
      bytes: statSync(mp4).size, renderSeconds: Number(((Date.now() - t0) / 1000).toFixed(1)) });
    writeFileSync(join(outDir, `${name}.json`), JSON.stringify({ storyboard, report }, null, 2));
    return report;
  } finally {
    if (!keepWork) rmSync(work, { recursive: true, force: true });
  }
}

export function nameFor(file) { return basename(file).replace(/\.storyboard\.json$|\.json$/, ""); }
export function readStoryboard(file) { return JSON.parse(readFileSync(file, "utf8")); }
