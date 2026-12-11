// Streaming: the studio. Type a thing, and its systems appear one at a time while the model is still writing.
//
//   ar studio [--port 4592]      serves out/studio/: a page with a box to type in, and /api/draft?thing=...
//
// The model's reply is read as it arrives. As soon as the header (name, caption) is complete it is shown; as soon
// as each system's closing brace arrives, that system is checked on its own (local fixes, no model call) and sent
// to the page, which pops it in and reframes. When the reply ends the whole object goes through the same draft
// pipeline as `ar draft` (validate, shorten, repair, save, build the draft page), and the page swaps in the result.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { ROOT, loadFormats } from "./formats.mjs";
import { buildFormat, compositionHtml } from "./build.mjs";
import { serve } from "./serve.mjs";
import { MAX_LABEL, validateObject } from "./objects.mjs";
import { draft, autofix, parseReply, findInLibrary, DRAFT_DIR } from "./draft.mjs";
import { getState, reviewItems, approve, reject, recheck, sweep, PASS } from "./factcheck.mjs";
import { REVIEW_HTML } from "./review-page.mjs";

export const STUDIO_DIR = join(ROOT, "out", "studio");

// Reads a JSON object as text arrives and calls onHeader(fields before "parts") and onPart(each element of the
// top-level "parts" array) the moment each is complete. Strings and escapes are respected; nothing is re-parsed.
export class PartScanner {
  constructor({ onHeader, onPart }) {
    Object.assign(this, { onHeader, onPart, text: "", i: 0, depth: 0, inStr: false, esc: false, strStart: -1,
      lastStr: null, lastStrAt: -1, objStart: -1, partsDepth: 0, partStart: -1, parts: 0 });
  }
  feed(chunk) {
    this.text += chunk;
    const t = this.text;
    for (; this.i < t.length; this.i++) {
      const c = t[this.i];
      if (this.inStr) {
        if (this.esc) this.esc = false;
        else if (c === "\\") this.esc = true;
        else if (c === '"') { this.inStr = false; if (this.depth === 1) { this.lastStr = t.slice(this.strStart + 1, this.i); this.lastStrAt = this.strStart; } }
        continue;
      }
      if (c === '"') { this.inStr = true; this.strStart = this.i; continue; }
      if (c === "{" || c === "[") {
        if (this.depth === 0 && c === "{") this.objStart = this.i;
        if (c === "[" && this.depth === 1 && this.lastStr === "parts" && /^\s*:\s*$/.test(t.slice(this.lastStrAt + 7, this.i))) {
          this.partsDepth = 2;
          const head = t.slice(this.objStart, this.lastStrAt).replace(/,\s*$/, "") + "}";
          const h = parseReply(head); if (h && this.onHeader) this.onHeader(h);
        }
        this.depth++;
        if (c === "{" && this.partsDepth && this.depth === this.partsDepth + 1) this.partStart = this.i;
      } else if (c === "}" || c === "]") {
        if (c === "}" && this.partsDepth && this.depth === this.partsDepth + 1 && this.partStart >= 0) {
          const p = parseReply(t.slice(this.partStart, this.i + 1));
          this.partStart = -1;
          if (p && this.onPart) { this.parts++; this.onPart(p); }
        }
        if (c === "]" && this.partsDepth && this.depth === this.partsDepth) this.partsDepth = 0;
        this.depth--;
      }
    }
  }
}

// One system on its own, ready to show: the same local fixes as a whole draft, then the validator; a system that
// still has a problem is held back (the whole object, repaired at the end, will carry it). Labels too long for the
// final object are cut for now (the end of the pipeline shortens them properly).
export function checkPart(part) {
  const pad = { id: "zz-pad", label: "pad", detail: "pad", at: [0, 0, 0], explode: [1, 0, 0], shapes: [{ box: [1, 1, 1], color: "#000000" }] };
  const o = autofix({ id: "x", name: "x", caption: "Simplified · unchecked", status: "draft", parts: [structuredClone(part), pad] });
  const errs = validateObject(o, "x").errors.filter((e) => !/zz-pad/.test(e.message) && e.code !== "too_long" && e.code !== "nothing_moves");
  if (errs.length) return null;
  const cut = (p) => { if (typeof p.label === "string" && [...p.label].length > MAX_LABEL) p.label = [...p.label].slice(0, MAX_LABEL - 1).join("") + "…"; (p.parts || []).forEach(cut); };
  cut(o.parts[0]);
  return o.parts[0];
}

// The first model call, streamed. onText gets each piece of the reply as it arrives.
export function streamModel(prompt, { model, system, onText, onEvent = null }) {
  return new Promise((resolve, reject) => {
    const c = spawn("claude", ["--effort", "low", "-p", "--model", model, "--output-format", "stream-json", "--verbose", "--include-partial-messages",
      "--max-turns", "1", "--no-session-persistence", "--system-prompt", system, "--disallowedTools", "Bash,Read,Write,Edit,Glob,Grep,WebSearch,WebFetch,Task"],
      { cwd: join(ROOT, ".."), env: { ...process.env, MAX_THINKING_TOKENS: "0" } });
    c.stdin.end(prompt);
    let buf = "", text = "", usd = 0, err = "";
    c.stderr.on("data", (d) => { err += d; });
    c.stdout.on("data", (d) => {
      buf += d; let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (onEvent && (e.type === "system" || (e.type === "stream_event" && e.event.type === "message_start"))) onEvent(e.type === "system" ? e.subtype || "system" : "model-started", e.type === "system" && e.subtype !== "init" ? JSON.stringify(e).slice(0, 300) : "");
        if (e.type === "stream_event" && e.event.type === "content_block_delta" && e.event.delta.type === "text_delta") { text += e.event.delta.text; onText(e.event.delta.text); }
        if (e.type === "result") usd = e.total_cost_usd || 0;
      }
    });
    c.on("error", reject);
    c.on("close", (code) => (text ? resolve({ obj: parseReply(text), text, usd }) : reject(new Error(`model call failed (${code}): ${err.slice(0, 300)}`))));
  });
}

// One request, start to finish, reported through send(event, data).
export async function streamDraft(thing, { model = "sonnet", send }) {
  const t0 = Date.now(), at = () => Math.round((Date.now() - t0) / 100) / 10;
  const have = findInLibrary(thing);
  let shown = 0, first = null;
  const scanner = new PartScanner({
    onHeader: (h) => send("header", { at: at(), name: h.name, caption: h.caption }),
    onPart: (p) => { const ok = checkPart(p); if (ok) { shown++; if (first == null) first = at(); send("part", { at: at(), part: ok }); } else send("held", { at: at(), id: p.id }); },
  });
  send("start", { at: 0, thing, model, reuse: !!have });
  const r = await draft(thing, {
    model,
    firstCall: (prompt, opts) => streamModel(prompt, { ...opts, onEvent: (k, info) => send("trace", { at: at(), what: k, info }), onText: (d) => { if (scanner.text === "") send("writing", { at: at() }); scanner.feed(d); } }),
    onValid: (o, info) => send("done", { at: at(), object: o, reused: !!info.reused, state: info.state || (o.status === "draft" ? "drafted" : "in_library") }),
  });
  send("finished", { at: at(), firstPart: first, shown, id: r.id, reused: r.reused, state: r.state, rounds: r.rounds || 0, fixed: r.fixed || [], usd: r.usd || 0,
    page: r.url, warnings: (r.warnings || []).map((w) => w.message) });
}

// ---- the studio page ----
export async function buildStudio() {
  const f = loadFormats().breakdown;
  await buildFormat(f);
  const frame = join(STUDIO_DIR, "frame");
  mkdirSync(frame, { recursive: true });
  cpSync(join(f.dir, "composition", "assets"), join(frame, "assets"), { recursive: true });
  const stub = { stream: true, id: "stream", name: "", caption: "", parts: [] };
  writeFileSync(join(frame, "index.html"), compositionHtml(f, { title: "" }).replace('<script src="assets/scene.js">', () =>
    `<script type="application/json" id="ar-object">${JSON.stringify(stub)}</script>\n<script src="assets/scene.js">`));
  writeFileSync(join(STUDIO_DIR, "index.html"), STUDIO_HTML);
  mkdirSync(join(STUDIO_DIR, "review"), { recursive: true });
  writeFileSync(join(STUDIO_DIR, "review", "index.html"), REVIEW_HTML.replace('href="./">', 'href="../">').replace(/fetch\("api\//g, 'fetch("../api/').replace('a.href = it.page', 'a.href = "../" + it.page'));
}

export async function studio({ port = 4592, host = "127.0.0.1", sweepEvery = 15000 } = {}) {
  await buildStudio();
  mkdirSync(DRAFT_DIR, { recursive: true });
  const files = await serve(STUDIO_DIR);   // static files on a private port; this server answers /api and passes the rest on
  const drafts = await serve(DRAFT_DIR);   // the drawings made here (draft and checked), at /draft/<id>/
  let busy = false;
  const json = (res, code, v) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-cache" }); res.end(JSON.stringify(v)); };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname === "/api/status") return json(res, 200, getState(url.searchParams.get("id") || "") || { state: "unknown" });
      if (url.pathname === "/api/review") return json(res, 200, reviewItems());
      if (url.pathname === "/api/decide") {
        if (req.method !== "POST") return json(res, 405, { error: "POST only" });
        const fn = { approve, reject, recheck }[url.searchParams.get("do")];
        if (!fn) return json(res, 400, { error: "do is approve, reject or recheck" });
        return json(res, 200, await fn(url.searchParams.get("id") || ""));
      }
    } catch (e) { res.writeHead(409, { "content-type": "text/plain" }); return res.end(String(e.message || e)); }
    if (url.pathname !== "/api/draft") {
      const draftPath = url.pathname.startsWith("/draft/");
      const up = await fetch(`${draftPath ? drafts.url : files.url}${draftPath ? url.pathname.slice(6) : url.pathname}${url.search}`, { headers: req.headers.range ? { range: req.headers.range } : {} });
      res.writeHead(up.status, Object.fromEntries(up.headers)); return res.end(Buffer.from(await up.arrayBuffer()));
    }
    const thing = (url.searchParams.get("thing") || "").trim().slice(0, 120), model = url.searchParams.get("model") === "haiku" ? "haiku" : "sonnet";
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" });
    const send = (ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
    if (!thing) { send("failed", { message: "Type a thing to draw." }); return res.end(); }
    if (busy) { send("failed", { message: "Busy drawing something else; try again in a moment." }); return res.end(); }
    busy = true;
    try { await streamDraft(thing, { model, send }); } catch (e) { send("failed", { message: String(e.message || e).slice(0, 400) }); }
    finally { busy = false; res.end(); }
  });
  await new Promise((ok) => server.listen(port, host, ok));
  // settle finished checks and start queued ones, even when nobody has the page open
  const timer = sweepEvery ? setInterval(() => sweep().catch((e) => console.error("sweep:", e.message)), sweepEvery) : null;
  if (timer) { sweep().catch(() => {}); server.on("close", () => clearInterval(timer)); }
  return { server, url: `http://${host}:${port}` };
}

const STUDIO_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Artifact studio</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; background: #f1efe9; color: #22241f; font: 17px/1.5 -apple-system, "Helvetica Neue", Arial, sans-serif; }
  main { max-width: 1200px; margin: 0 auto; padding: 20px 16px 48px; }
  form { display: flex; gap: 8px; flex-wrap: wrap; }
  input[type=text] { flex: 1 1 320px; font: inherit; font-size: 20px; padding: 12px 14px; border: 1px solid #c9c5bb; border-radius: 10px; background: #fff; }
  button, select { font: inherit; padding: 12px 18px; border-radius: 10px; border: 1px solid #22241f; background: #22241f; color: #fff; cursor: pointer; }
  select { background: #fff; color: #22241f; border-color: #c9c5bb; }
  button:disabled { opacity: .5; cursor: default; }
  #clock { font: 600 20px/1.2 ui-monospace, Menlo, monospace; margin: 14px 0 6px; min-height: 24px; }
  #check { font: 15px/1.5 -apple-system, Arial, sans-serif; margin: -4px 0 10px; min-height: 22px; }
  #rv { align-self: center; color: #22241f; margin-left: 6px; }
  #log { font: 14px/1.5 ui-monospace, Menlo, monospace; color: #5b5e55; min-height: 21px; margin: 0 0 10px; }
  .frame { position: relative; width: 100%; aspect-ratio: 3 / 2; background: #f6f6f3; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 0 #ddd8cc; }
  .frame iframe { position: absolute; left: 0; top: 0; width: 1440px; height: 960px; border: 0; transform-origin: 0 0; }
  #detail { margin-top: 12px; min-height: 54px; }
  #detail b { display: block; }
  .tag { display: inline-block; font-size: 13px; padding: 1px 8px; border-radius: 99px; background: #f3d9a4; margin-left: 6px; }
  .tag.ok { background: #cfe8cf; }
</style>
</head>
<body>
<main>
<form id="f"><input id="q" type="text" placeholder="Draw me… (e.g. a Game Boy, a Vespa, a Leica M6)" autocomplete="off" autofocus />
<select id="m"><option value="sonnet">Sonnet</option><option value="haiku">Haiku (faster, rougher)</option></select>
<button id="go">Draw</button> <a id="rv" href="review/">Review</a></form>
<div id="clock"></div><div id="log"></div><div id="check"></div>
<div class="frame" id="box"><iframe id="art" src="frame/index.html?live=1&stream=1" title="drawing"></iframe></div>
<div id="detail"></div>
</main>
<script>
const $ = (id) => document.getElementById(id), art = $("art");
const fit = () => { art.style.transform = "scale(" + $("box").clientWidth / 1440 + ")"; };
addEventListener("resize", fit); fit();
const post = (m) => art.contentWindow.postMessage(Object.assign({ source: "ar-studio" }, m), "*");
addEventListener("message", (ev) => {
  const m = ev.data; if (!m || m.source !== "ar-format" || ev.source !== art.contentWindow) return;
  if (m.type === "hover") $("detail").innerHTML = m.detail ? "<b></b><span></span>" : "";
  if (m.type === "hover" && m.detail) { $("detail").querySelector("b").textContent = m.detail.title; $("detail").querySelector("span").textContent = m.detail.text; }
});
let es = null, timer = null, t0 = 0, log = [], poll = null;
const WORDS = { drafted: "Not checked: it will not go into the library.", queued: "Waiting for a fact check. It goes into the library only if the check scores ${PASS * 100}% or more.",
  checking: "Checking every fact against a source (about 10 min). It goes into the library only at ${PASS * 100}% or more; otherwise it waits for review.",
  held: "Held for review", in_library: "✓ In the library", rejected: "Rejected: not in the library." };
function watch(id, state) {
  clearInterval(poll);
  const show = (s) => { const c = $("check"); c.textContent = (WORDS[s.state] || s.state) + (s.score != null ? " (" + Math.round(s.score * 100) + "%)" : "");
    if (s.state === "held") { const a = document.createElement("a"); a.href = "review/"; a.textContent = " → review it"; c.append(a); } };
  show({ state });
  if (["queued", "checking"].includes(state)) poll = setInterval(async () => { const s = await (await fetch("api/status?id=" + encodeURIComponent(id))).json(); show(s);
    if (!["queued", "checking"].includes(s.state)) clearInterval(poll); }, 10000);
}
(async () => { const n = (await (await fetch("api/review")).json()).filter((x) => x.state === "held").length; if (n) $("rv").textContent = "Review (" + n + " waiting)"; })();
const say = (s) => { log.push(s); $("log").textContent = log.join("  ·  "); };
const tick = (label) => { $("clock").textContent = ((performance.now() - t0) / 1000).toFixed(1) + " s  " + label; };
$("f").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const thing = $("q").value.trim(); if (!thing) return;
  if (es) es.close();
  post({ type: "reset" }); clearInterval(poll); $("check").textContent = ""; log = []; $("log").textContent = ""; $("detail").textContent = ""; $("go").disabled = true;
  t0 = performance.now(); let state = "asking";
  clearInterval(timer); timer = setInterval(() => tick(state), 100);
  es = new EventSource("api/draft?thing=" + encodeURIComponent(thing) + "&model=" + $("m").value);
  const on = (name, fn) => es.addEventListener(name, (e) => fn(JSON.parse(e.data)));
  on("start", (d) => { if (d.reuse) say("in the library"); });
  on("writing", (d) => { state = "writing"; say("first word " + d.at + " s"); });
  on("header", (d) => { post({ type: "header", name: d.name, caption: d.caption }); say(d.name + " " + d.at + " s"); });
  on("part", (d) => { post({ type: "part", part: d.part }); state = "drawing"; say(d.part.label + " " + d.at + " s"); });
  on("held", (d) => say(d.id + " held back"));
  on("done", (d) => { post({ type: "done", object: d.object }); state = d.state === "in_library" ? "from the library" : d.reused ? "shown again (facts unchecked)" : "done (facts unchecked)"; tick(state); clearInterval(timer); say((d.reused ? "shown " : "complete ") + d.at + " s"); });
  on("finished", (d) => { es.close(); $("go").disabled = false; watch(d.id, d.state); if (d.rounds) say(d.rounds + " repair call(s)");
    if (d.usd) say("$" + d.usd.toFixed(3)); (d.warnings || []).forEach((w) => say("⚠ " + w)); });
  on("failed", (d) => { es.close(); clearInterval(timer); $("go").disabled = false; $("clock").textContent = "✗ " + d.message; });
  es.onerror = () => { es.close(); clearInterval(timer); $("go").disabled = false; };   // never reconnect: that would draw it again
});
</script>
</body>
</html>
`;
