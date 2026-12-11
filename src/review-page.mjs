// The review page: objects that are being checked, and the ones held for a person (under 80%, or a weak line).
// Every line shows its score, the source the check used, the words it copied and whether they were found on the page.
export const REVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Review: objects waiting for the library</title>
<style>
  body { margin: 0; background: #f1efe9; color: #22241f; font: 17px/1.5 -apple-system, "Helvetica Neue", Arial, sans-serif; }
  main { max-width: 1000px; margin: 0 auto; padding: 20px 16px 64px; }
  a { color: #22241f; }
  .item { background: #fff; border-radius: 12px; padding: 16px 18px; margin: 16px 0; box-shadow: 0 1px 0 #ddd8cc; }
  .head { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: baseline; }
  .head h2 { margin: 0; font-size: 21px; }
  .pill { font-size: 13px; padding: 2px 9px; border-radius: 99px; background: #e6e2d8; }
  .held { background: #f3d9a4; } .in_library { background: #cfe8cf; } .checking, .queued { background: #dfe6f3; } .rejected { background: #eee; color: #777; }
  .score { font: 600 20px/1 ui-monospace, Menlo, monospace; }
  ul.why { margin: 8px 0; padding-left: 20px; color: #8a4b00; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 15px; }
  td { border-top: 1px solid #eee9de; padding: 8px 6px; vertical-align: top; }
  td.n { font: 600 15px ui-monospace, Menlo, monospace; white-space: nowrap; }
  .low td.n { color: #b3261e; }
  .src { color: #5b5e55; font-size: 14px; margin-top: 4px; word-break: break-word; }
  .q { font-style: italic; }
  .buttons { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
  button { font: inherit; padding: 9px 16px; border-radius: 9px; border: 1px solid #22241f; background: #22241f; color: #fff; cursor: pointer; }
  button.no { background: #fff; color: #22241f; }
  button:disabled { opacity: .5; }
  .empty { color: #5b5e55; }
</style>
</head>
<body>
<main>
<p><a href="./">← studio</a></p>
<h1>Waiting for the library</h1>
<p class="empty">An object goes into the library by itself only when its fact check scores 80% or more with no line under 50%.
Everything else waits here for you. A line's score is the checker's confidence, cut to a quarter when its quoted words could
not be found on the source page, and halved when a number in the line is not in those words.</p>
<div id="list"></div>
</main>
<script>
const $ = (t, cls, text) => { const e = document.createElement(t); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pct = (x) => x == null ? "" : Math.round(x * 100) + "%";
async function load() {
  const items = await (await fetch("api/review")).json(), list = document.getElementById("list");
  list.textContent = "";
  if (!items.length) list.append($("p", "empty", "Nothing is waiting."));
  for (const it of items) {
    const box = $("div", "item"), head = $("div", "head");
    head.append($("h2", "", it.name || it.id), $("span", "pill " + it.state, it.state === "in_library" && it.by === "person" ? "approved by you" : it.state.replace("_", " ")), $("span", "score", pct(it.score)));
    if (it.page) { const a = $("a", "", "see the drawing"); a.href = it.page; a.target = "_blank"; head.append(a); }
    box.append(head);
    if (it.problems && it.problems.length) { const ul = $("ul", "why"); it.problems.forEach((p) => ul.append($("li", "", p))); box.append(ul); }
    if (it.lines && it.lines.length) {
      const t = $("table");
      for (const l of it.lines.slice().sort((a, b) => a.score - b.score)) {
        const tr = $("tr", l.score < 0.5 ? "low" : ""), td = $("td");
        td.append($("div", "", l.where + ": " + l.text));
        if (l.why) td.append($("div", "src", "⚠ " + l.why));
        for (const s of l.sources || []) {
          const d = $("div", "src"), a = $("a", "", s.url); a.href = s.url; a.target = "_blank"; a.rel = "noreferrer";
          d.append(a, document.createTextNode(" · sure " + pct(s.confidence) + " · " + (s.found ? "words found" : "words NOT found") + " · "), $("span", "q", "“" + (s.quote || "") + "”"));
          td.append(d);
        }
        tr.append($("td", "n", pct(l.score)), td); t.append(tr);
      }
      box.append(t);
    }
    const b = $("div", "buttons");
    const act = (label, what, cls) => { const x = $("button", cls || "", label); x.onclick = async () => {
      if (what === "reject" && !confirm("Reject " + (it.name || it.id) + "? It will not go into the library.")) return;
      x.disabled = true; const r = await fetch("api/decide?id=" + encodeURIComponent(it.id) + "&do=" + what, { method: "POST" });
      if (!r.ok) alert(await r.text()); load(); }; b.append(x); };
    if (it.state === "held" && it.canApprove) act("Approve: put it in the library", "approve");
    if (it.state === "held") { act("Check again", "recheck", "no"); act("Reject", "reject", "no"); }
    if (b.children.length) box.append(b);
    list.append(box);
  }
}
load(); setInterval(load, 15000);
</script>
</body>
</html>
`;
