// Export: one storyboard -> one HTML file with everything inside it (format, player, fonts, a fallback picture).
// Nothing is fetched when it opens, so it works offline and inside locked-down viewers such as Claude artifacts.
// The format is not put in an iframe here: there is only one per file, and nested frames are one more thing a
// sandbox might refuse.
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";
import { ROOT, loadFormats } from "./formats.mjs";
import { validate } from "./validate.mjs";
import { buildFormat, compositionHtml } from "./build.mjs";
import { render } from "./render.mjs";

const MIME = { ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dataUri = (file) => `data:${MIME[extname(file)] || "application/octet-stream"};base64,${readFileSync(file).toString("base64")}`;
// a script is pasted inside <script>…</script>, so nothing in it may look like the end of that tag or an HTML comment
const inlineJs = (js) => js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

export async function exportHtml(storyboard, { name = "artifact" } = {}) {
  const formats = loadFormats();
  const v = validate(storyboard, formats);
  if (!v.ok) return { ok: false, stage: "validate", errors: v.errors };
  const format = formats[storyboard.format];
  await buildFormat(format);

  // every export goes through the same gates as a video, and the render gives us the fallback picture
  const tmp = mkdtempSync(join(tmpdir(), "ar-export-"));
  try {
    const r = await render(storyboard, tmp, { name: "clip" });
    if (!r.ok) return { ok: false, stage: r.stage, report: r };
    const jpg = join(tmp, "poster.jpg");
    const f = spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-i", r.poster, "-q:v", "4", jpg], { encoding: "utf8" });
    if (f.status !== 0 || !existsSync(jpg)) return { ok: false, stage: "poster", error: f.stderr };

    const assets = join(format.dir, "composition", "assets");
    const illustrative = Object.keys(storyboard.slots).filter((id) => storyboard.slots[id] && storyboard.slots[id].illustrative === true);
    const page = compositionHtml(format, v.values, { illustrative });
    const htmlTag = /<html (?:[^>'"]|'[^']*'|"[^"]*")*>/.exec(page)[0];   // attribute values may contain ">"
    const css = /<style>([\s\S]*?)<\/style>/.exec(page)[1]
      .replace(/url\(\s*["']?assets\/([^"')]+)["']?\s*\)/g, (_, rel) => `url(${dataUri(join(assets, rel))})`);
    const body = /<body>([\s\S]*?)<script src="assets\/scene\.js"><\/script>/.exec(page)[1].trim();
    const title = v.values.name || v.values.title || name;
    const html = `<!doctype html>
${htmlTag}
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<style>${css}</style>
<style>
  /* the format's own page rules assume a fixed 1440×960 page; in an export it sits inside a normal page instead */
  html, body { width: auto !important; height: auto !important; overflow: visible !important; background: #f1efe9 !important; color: #22241f; }
  body { padding: 16px; }
  ar-artifact { margin: 0 auto; }
</style>
</head>
<body>
<ar-artifact inline poster="${dataUri(jpg)}"${format.needsWebgl ? " needs-webgl" : ""}>
${body}
</ar-artifact>
<script>window.AR_LIVE = true; window.AR_INLINE = true;</script>
<script>${inlineJs(readFileSync(join(ROOT, "player", "ar-artifact.js"), "utf8"))}</script>
<script>${inlineJs(readFileSync(join(assets, "scene.js"), "utf8"))}</script>
</body>
</html>
`;
    return { ok: true, html, bytes: Buffer.byteLength(html), format: format.id, check: r.check };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
