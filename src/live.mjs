// Live build: each storyboard becomes a folder a page can embed with <ar-artifact>:
//   <name>/index.html   the format with its slot values baked in (open with ?live=1)
//   <name>/clip.mp4     the same thing rendered, used when the live version cannot run
//   <name>/clip.png     the finished frame, shown before anything loads
// plus ar-artifact.js (the player) and an index.html that shows them all.
import { mkdirSync, writeFileSync, cpSync, copyFileSync, rmSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { ROOT, loadFormats } from "./formats.mjs";
import { validate } from "./validate.mjs";
import { buildFormat, compositionHtml } from "./build.mjs";
import { render, nameFor, readStoryboard } from "./render.mjs";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// One validated storyboard -> a folder with the live page, its assets, and the rendered fallback (clip.mp4, clip.png).
// video: false skips the rendered fallback (a draft goes on screen first; the video comes after its check).
export async function buildArtifact(sb, values, format, dir, label = "artifact", { video = true } = {}) {
  await buildFormat(format);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const r = video ? await render(sb, dir, { name: "clip" }) : { ok: true };   // the fallback video and poster, through every gate
  if (!r.ok) {
    const why = r.check && !r.check.ok ? r.check.errors.map((e) => `${e.code}${e.text ? ` "${e.text}"` : ""}`).join(", ") : r.error || "";
    throw new Error(`${label}: render failed at ${r.stage}${why ? ` (${why})` : ""}`);
  }
  cpSync(join(format.dir, "composition", "assets"), join(dir, "assets"), { recursive: true });
  const illustrative = Object.keys(sb.slots).filter((id) => sb.slots[id] && sb.slots[id].illustrative === true);
  writeFileSync(join(dir, "index.html"), compositionHtml(format, values, { illustrative }));
  return { name: basename(dir), format, video, heading: values.name || values.title || basename(dir) };
}

export async function buildLive(files, outDir, { title = "Artifacts" } = {}) {
  const out = resolve(outDir); mkdirSync(out, { recursive: true });
  const formats = loadFormats(), items = [];
  for (const file of files) {
    const sb = readStoryboard(file), name = nameFor(file);
    const v = validate(sb, formats);
    if (!v.ok) throw new Error(`${file}: ${v.errors.map((e) => `${e.code}${e.slot ? ` [${e.slot}]` : ""}`).join(", ")}`);
    items.push(await buildArtifact(sb, v.values, formats[sb.format], join(out, name), file));
  }
  writeIndex(out, items, title);
  return { out, items: items.map((i) => i.name) };
}

export function writeIndex(out, items, title, note = "Test page. Only the artifact most in view plays.") {
  copyFileSync(join(ROOT, "player", "ar-artifact.js"), join(out, "ar-artifact.js"));
  const hint = (f) => ["Drag the bar to scrub", "hover or tap a part to pause on it", f.interactions.includes("rotate") && "drag sideways to rotate",
    (f.inputs || []).length && "move the slider to change the input"].filter(Boolean).join(" · ");
  writeFileSync(join(out, "index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<style>
  body { margin: 0; padding: 24px 16px 40vh; background: #f1efe9; color: #22241f; font: 17px/1.5 -apple-system, "Helvetica Neue", Arial, sans-serif; }
  main { max-width: 960px; margin: 0 auto; }
  h1 { font-size: 26px; margin: 0 0 4px; } h2 { font-size: 20px; margin: 0 0 2px; }
  p { margin: 0 0 12px; color: #5b5e55; } section { margin-top: 56px; }
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<p>${esc(note)}</p>
${items.map((it) => `<section>
  <h2>${esc(it.heading)}</h2>
  <p>${esc(it.format.name)} · ${esc(hint(it.format))}</p>
  <ar-artifact id="${esc(it.name)}" src="${esc(it.name)}/index.html?live=1"${it.video === false ? "" : ` poster="${esc(it.name)}/clip.png" video="${esc(it.name)}/clip.mp4"`}${it.format.needsWebgl ? " needs-webgl" : ""}></ar-artifact>
</section>`).join("\n")}
</main>
<script src="ar-artifact.js"></script>
</body>
</html>
`);
}
