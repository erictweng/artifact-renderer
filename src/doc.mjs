// Documents: a text file of short prose with artifact blocks in it -> one scrolling page.
//
//   # Title                      first line of the file
//   A paragraph.                 blank line between paragraphs; **bold**, `code`, [text](https://link)
//   ## Section heading
//   - a list item
//   ```artifact pi               an artifact: its id, then a storyboard (the same JSON `ar render` takes)
//   { "format": "breakdown", "slots": { ... } }
//   ```
//
// Prose is text, never HTML: anything that looks like a tag is shown as typed.
import { readFileSync, mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, loadFormats } from "./formats.mjs";
import { validate } from "./validate.mjs";
import { buildArtifact } from "./live.mjs";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// inline marks, applied to already-escaped text. A link is only made for http(s) addresses.
export const inline = (text) => esc(text)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener">$1</a>');

// -> { title, blocks: [{type: "p"|"h2"|"list"|"code"|"artifact", line, ...}], errors: [{line, code, message}] }
export function parseDoc(text) {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  const blocks = [], errors = [], ids = new Set();
  const err = (line, code, message) => errors.push({ line, code, message });
  let title = null, para = null, list = null;
  const flush = () => { if (para) blocks.push(para); if (list) blocks.push(list); para = list = null; };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], n = i + 1;
    const fence = /^```\s*(\S*)\s*(.*)$/.exec(raw);
    if (fence) {
      flush();
      let end = i + 1; while (end < lines.length && !/^```\s*$/.test(lines[end])) end++;
      if (end >= lines.length) { err(n, "unclosed_block", "This ``` block is never closed."); break; }
      const body = lines.slice(i + 1, end).join("\n");
      if (fence[1] === "artifact") {
        const id = fence[2].trim();
        if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) err(n, "bad_artifact_id", "An artifact block needs an id after the word artifact: lowercase letters, digits and dashes.");
        else if (ids.has(id)) err(n, "duplicate_artifact_id", `The id "${id}" is used twice.`);
        ids.add(id);
        let storyboard = null;
        try { storyboard = JSON.parse(body); }
        catch (e) {
          const pos = /position (\d+)/.exec(e.message);
          const at = pos ? n + body.slice(0, Number(pos[1])).split("\n").length : n;
          err(at, "bad_json", `The storyboard is not valid JSON: ${e.message}`);
        }
        blocks.push({ type: "artifact", line: n, id, storyboard });
      } else blocks.push({ type: "code", line: n, text: body });
      i = end; continue;
    }
    if (!raw.trim()) { flush(); continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(raw);
    if (h) {
      flush();
      if (h[1].length === 1) { if (title === null) title = h[2].trim(); else err(n, "second_title", "Only the first line may be a # title; use ## for sections."); }
      else if (h[1].length === 2) blocks.push({ type: "h2", line: n, text: h[2].trim() });
      else err(n, "heading_too_deep", "Use ## for sections; deeper headings are not supported.");
      continue;
    }
    const li = /^[-*]\s+(.*)$/.exec(raw);
    if (li) { if (para) flush(); (list = list || { type: "list", line: n, items: [] }).items.push(li[1]); continue; }
    if (list) flush();
    if (para) para.text += " " + raw.trim(); else para = { type: "p", line: n, text: raw.trim() };
  }
  flush();
  if (title === null) err(1, "no_title", "A document starts with a # Title line.");
  return { title, blocks, errors };
}

// Parse + validate every artifact block. Nothing is rendered here, so a bad document fails in milliseconds.
export function checkDoc(text, formats = loadFormats()) {
  const doc = parseDoc(text), errors = doc.errors.slice();
  for (const b of doc.blocks.filter((b) => b.type === "artifact" && b.storyboard)) {
    const v = validate(b.storyboard, formats);
    b.values = v.values; b.format = formats[b.storyboard.format];
    for (const e of v.errors) errors.push({ line: b.line, code: e.code, message: `artifact "${b.id}": ${e.message}` });
  }
  return { ...doc, errors, ok: errors.length === 0 };
}

const interactions = (f) => ["Drag the bar to scrub", "hover or tap a part to pause on it", f.interactions.includes("rotate") && "drag sideways to rotate",
  (f.inputs || []).length && "move the slider to change the input"].filter(Boolean).join(" · ");

export function pageHtml(doc) {
  const body = doc.blocks.map((b) => {
    if (b.type === "h2") return `<h2>${inline(b.text)}</h2>`;
    if (b.type === "p") return `<p>${inline(b.text)}</p>`;
    if (b.type === "list") return `<ul>${b.items.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`;
    if (b.type === "code") return `<pre><code>${esc(b.text)}</code></pre>`;
    return `<figure>
  <ar-artifact id="${esc(b.id)}" src="${esc(b.id)}/index.html?live=1" poster="${esc(b.id)}/clip.png" video="${esc(b.id)}/clip.mp4"${b.format.needsWebgl ? " needs-webgl" : ""}></ar-artifact>
  <figcaption>${esc(interactions(b.format))}</figcaption>
</figure>`;
  }).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(doc.title)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 20px 30vh; background: #f1efe9; color: #22241f; font: 19px/1.6 Charter, "Iowan Old Style", Georgia, serif; }
  main { max-width: 960px; margin: 0 auto; }
  main > h1, main > h2, main > p, main > ul, main > pre { max-width: 680px; margin-left: auto; margin-right: auto; }
  h1, h2, figcaption { font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; }
  h1 { font-size: clamp(30px, 6vw, 44px); line-height: 1.15; margin-top: 0; margin-bottom: 18px; letter-spacing: -0.01em; }
  h2 { font-size: 24px; line-height: 1.25; margin-top: 56px; margin-bottom: 8px; }
  p, ul { margin-top: 0; margin-bottom: 18px; } ul { padding-left: 22px; }
  a { color: #4a3ecb; }
  code { font: 0.86em ui-monospace, "SF Mono", Menlo, monospace; background: #e6e3da; padding: 2px 5px; border-radius: 4px; }
  pre { overflow-x: auto; background: #e6e3da; padding: 14px 16px; border-radius: 8px; } pre code { background: none; padding: 0; }
  figure { margin: 30px 0 34px; }
  figcaption { max-width: 960px; margin: 2px auto 0; font-size: 14px; color: #6a6d63; }
  ar-artifact { margin: 0 auto; }
</style>
</head>
<body>
<main>
<h1>${inline(doc.title)}</h1>
${body}
</main>
<script src="ar-artifact.js"></script>
</body>
</html>
`;
}

// Build: check everything first, then render each artifact and write the page.
export async function buildDoc(file, outDir, { log = () => {} } = {}) {
  const doc = checkDoc(readFileSync(file, "utf8"));
  if (!doc.ok) return { ok: false, stage: "check", errors: doc.errors };
  const out = resolve(outDir); mkdirSync(out, { recursive: true });
  const artifacts = doc.blocks.filter((b) => b.type === "artifact");
  for (const b of artifacts) {
    log(`rendering ${b.id} (${b.format.id})`);
    try { await buildArtifact(b.storyboard, b.values, b.format, join(out, b.id), `artifact "${b.id}"`); }
    catch (e) {
      // leave no half-built page behind that could be mistaken for a finished one
      if (existsSync(join(out, "index.html"))) rmSync(join(out, "index.html"));
      return { ok: false, stage: "render", errors: [{ line: b.line, code: "render_failed", message: e.message }] };
    }
  }
  copyFileSync(join(ROOT, "player", "ar-artifact.js"), join(out, "ar-artifact.js"));
  writeFileSync(join(out, "index.html"), pageHtml(doc));
  return { ok: true, out, title: doc.title, artifacts: artifacts.map((b) => ({ id: b.id, format: b.format.id })) };
}
