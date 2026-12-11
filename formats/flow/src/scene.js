// System map: a system from the library draws itself box by box, arrow by arrow, laid out by flowlayout.js.
// Hand-drawn skins use rough.js with fixed seeds, so the wobble is identical on every render; the terminal skin
// draws clean lines. On a live page a step can be hovered for its detail, and a step that has steps of its own
// opens into them (click, or tap it a second time); the back button returns to the whole system.
import rough from "roughjs";
import { mount, getSlots, prog, arrow, isLive } from "../../_lib/stage.js";
import { layout } from "../../_lib/flowlayout.js";

const SKINS = {
  notepad:    { ink: "#2a3b8f", soft: "#4a5574", hl: "#c9432f", width: 3.2, roughness: 1.5, bowing: 1.3, pen: "#3d3d3d", font: "Caveat", k: 1.12, paper: "#fffdf4" },
  whiteboard: { ink: "#1d2733", soft: "#46515e", hl: "#c62f2f", width: 4.2, roughness: 0.9, bowing: 1.0, pen: "#1d2733", font: "Permanent Marker", k: 0.86, paper: "#fdfdfd" },
  chalkboard: { ink: "#f4f1e6", soft: "#d5d9cf", hl: "#ffd76a", width: 3.8, roughness: 2.4, bowing: 0.8, pen: "#f4f1e6", font: "Patrick Hand", k: 1.05, paper: "#30513f" },
  terminal:   { ink: "#e6edf3", soft: "#9da7b3", hl: "#3fb950", width: 2.6, roughness: 0, bowing: 0, pen: "#3fb950", font: null, k: 0.86, paper: "#0d1117" },
};
const v = getSlots();
const skinName = SKINS[v.skin] ? v.skin : "whiteboard";
const S = SKINS[skinName];
document.documentElement.classList.add(skinName); document.body.classList.add(skinName);
const SYS = JSON.parse((document.getElementById("ar-system") || {}).textContent || '{"steps":[],"caption":""}');
const LIVE = isLive();
const FLOOR = 25;   // smallest text on the stage, in px at 1440×960
const BUILD_END = 7;

const NS = "http://www.w3.org/2000/svg";
const svg = document.getElementById("ink"), $back = document.getElementById("back");
const rc = rough.svg(svg);
const ease = (p) => 1 - Math.pow(1 - p, 2.2);
let steps = [], hits = [], pen = null, probe = null, clipN = 0, view = null, shown = [];

const el = (name, attrs) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const stroke = (node, a, b) => {
  svg.append(node);
  const paths = [...node.querySelectorAll("path")].map((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.style.strokeLinecap = "round"; return [p, L]; });
  steps.push({ paths, a, b });
};
// text that writes itself on from left to right (a clip rectangle that grows)
const write = (s, x, y, size, a, color = S.ink, anchor = "start") => {
  if (!s) return null;
  const t = el("text", { x, y, "font-size": size, fill: color, "text-anchor": anchor }); t.textContent = arrow(s); svg.append(t);
  const box = t.getBBox(), clip = el("clipPath", { id: "w" + clipN++ });
  const r = el("rect", { x: box.x - 4, y: box.y - 6, height: box.height + 12, width: 0 });
  clip.append(r); svg.append(clip); t.setAttribute("clip-path", `url(#${clip.id})`);
  // long text writes faster, and everything is fully written before the build ends
  steps.push({ write: r, w: box.width + 8, a, b: Math.min(BUILD_END - 0.05, a + Math.min(0.9, Math.max(0.25, String(s).length * 0.03))) });
  return t;
};
const widthOf = (s, size) => { probe.setAttribute("font-size", size); probe.textContent = arrow(s); return probe.getBBox().width; };
// split into at most `lines` lines no wider than `w`; null when it does not fit at this size
const wrap = (s, size, w, lines) => {
  const words = String(s).split(/\s+/).filter(Boolean), out = [];
  for (const word of words) {
    const tryLine = out.length ? out[out.length - 1] + " " + word : null;
    if (tryLine !== null && widthOf(tryLine, size) <= w) out[out.length - 1] = tryLine;
    else { if (widthOf(word, size) > w) return null; out.push(word); }
  }
  return out.length <= lines ? out : null;
};
// the biggest sizes (label, then note) at which everything in a box fits its width and height; more lines are
// allowed before smaller text, down to the floor
const problems = [];
const fitBox = (step, w, h) => {
  const iw = w - 26;
  for (let ls = Math.round(32 * S.k); ls >= FLOOR; ls -= 1) {
    const ns = Math.max(FLOOR, Math.min(ls - 3, Math.round(27 * S.k))), ws = FLOOR;
    for (const [ll, nl] of [[2, 2], [2, 3], [3, 3]]) {
      const label = wrap(step.label, ls, iw, ll), note = step.note ? wrap(step.note, ns, iw, nl) : [];
      if (!label || !note) continue;
      const blockH = label.length * ls * 1.12 + (note.length ? 8 : 0) + note.length * ns * 1.18;
      if (blockH <= h - (step.who ? 26 : 14)) return { ls, ns, ws, label, note, blockH };
    }
  }
  // does not fit even at the floor: draw it anyway and report it, so the render stops with the reason
  problems.push({ code: "text_does_not_fit", message: `Step "${step.label}" does not fit its box at ${FLOOR} px. Shorten its label, note or who.` });
  const ls = FLOOR, ns = FLOOR, ws = FLOOR, label = [step.label], note = step.note ? [step.note] : [];
  return { ls, ns, ws, label, note, blockH: ls * 1.12 + ns * 1.18 + 8 };
};
const arrowHead = (pts, opts, a) => {
  const [x2, y2] = pts[pts.length - 1], [x1, y1] = pts[pts.length - 2], ang = Math.atan2(y2 - y1, x2 - x1), L = 16, sp = 0.5;
  stroke(rc.linearPath([[x2 - L * Math.cos(ang - sp), y2 - L * Math.sin(ang - sp)], [x2, y2], [x2 - L * Math.cos(ang + sp), y2 - L * Math.sin(ang + sp)]], opts), a, a + 0.1);
};

function build(focus) {
  view = focus || null;
  svg.replaceChildren(); steps = []; hits = []; clipN = 0;
  probe = el("text", { x: -999, y: -999 }); svg.append(probe);
  const opened = view ? SYS.steps.find((p) => p.id === view) : null;
  shown = opened ? opened.steps : SYS.steps;
  const L = layout(shown);
  const ink = { stroke: S.ink, strokeWidth: S.width, roughness: S.roughness, bowing: S.bowing };
  const soft = { ...ink, stroke: S.soft, strokeWidth: Math.max(2, S.width - 1) };

  // title, and under it: what is open (live) and why a step is circled
  const title = opened ? opened.label : v.title;
  write(title, 190, 150, Math.round(50 * S.k), 0.2);
  stroke(rc.line(186, 172, 186 + Math.min(1000, widthOf(title || "", Math.round(50 * S.k))), 176, { ...ink, seed: 2, strokeWidth: S.width - 0.6 }), 0.9, 1.2);
  write(opened ? `inside “${SYS.name}”` : "", 190, 218, 28, 1.0, S.soft);
  const circled = !view || view === v.focus ? v.highlight : "";
  if (circled && v.highlight_label) write(v.highlight_label, 1290, 218, 30, 5.8, S.hl, "end");

  // boxes in reading order: row, then column, then top to bottom
  const order = shown.map((_, i) => i).sort((i, j) => { const a = L.boxes[i], b = L.boxes[j]; return a.row - b.row || a.rank - b.rank || a.slot - b.slot; });
  const span = 4.0 / Math.max(1, shown.length), start = [];
  order.forEach((i, n) => {
    const s = shown[i], b = L.boxes[i], a = 1.25 + n * span; start[i] = a;
    const opens = !!(s.steps && s.steps.length);
    stroke(rc.rectangle(b.x, b.y, b.w, b.h, { ...ink, seed: 11 + i }), a, a + 0.35);
    // a step that opens gets a second, offset outline: a stack of cards
    if (opens) stroke(rc.linearPath([[b.x + 9, b.y + b.h + 8], [b.x + b.w + 8, b.y + b.h + 8], [b.x + b.w + 8, b.y + 9]], { ...soft, seed: 31 + i }), a + 0.3, a + 0.45);
    const f = fitBox(s, b.w, b.h), cx = b.x + b.w / 2;
    // who runs it sits on the top edge, like a tab, so the box keeps its room for the label and note
    if (s.who) {
      const ww = widthOf(s.who, FLOOR) + 18;
      if (ww > b.w - 12) problems.push({ code: "text_does_not_fit", message: `"${s.who}" (who runs "${s.label}") is wider than its box. Shorten it.` });
      svg.append(el("rect", { x: cx - ww / 2, y: b.y - 16, width: ww, height: 32, fill: S.paper }));
      write(s.who, cx, b.y + 9, FLOOR, a + 0.2, S.hl, "middle");
    }
    let y = b.y + (b.h - f.blockH) / 2 + (s.who ? 7 : 0);
    f.label.forEach((line, k) => { y += f.ls * (k ? 1.12 : 0.95); write(line, cx, y, f.ls, a + 0.25 + k * 0.12, S.ink, "middle"); });
    if (f.note.length) y += 8;
    f.note.forEach((line, k) => { y += f.ns * (k ? 1.18 : 1.1); write(line, cx, y, f.ns, a + 0.4 + k * 0.1, S.soft, "middle"); });
    const hit = el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 10, fill: S.hl, "fill-opacity": 0 });
    hit.dataset.part = s.id; hit.style.pointerEvents = "all";
    hits.push({ el: hit, from: a + 0.35, id: s.id });
  });
  // arrows, each drawn once both of its ends are on the page
  L.edges.forEach((e, k) => {
    const a = Math.max(start[e.from], start[e.to]) + 0.45, opts = { ...(e.back ? soft : ink), seed: 51 + k };
    stroke(rc.linearPath(e.points, opts), a, a + 0.3);
    arrowHead(e.points, opts, a + 0.3);
    if (e.label && e.onLine) {
      // a label on a lane sits on a patch of paper over its own line, so it reads as part of that arrow
      const lw = widthOf(e.label, FLOOR) + 16;
      svg.append(el("rect", { x: e.labelAt[0] - lw / 2, y: e.labelAt[1] - 17, width: lw, height: 32, fill: S.paper, rx: 6 }));
      write(e.label, e.labelAt[0], e.labelAt[1] + 8, FLOOR, a + 0.3, S.soft, "middle");
    } else if (e.label) write(e.label, e.labelAt[0], e.labelAt[1], FLOOR, a + 0.3, S.soft, "middle");
  });
  // circle the highlighted step
  const hi = circled ? shown.findIndex((p) => p.id === circled) : -1;
  // the circled step gets a second outline in the highlight colour, just outside its box (an ellipse would cover
  // the text of its neighbours in a stack); its top edge clears the who-runs-it tab
  if (hi >= 0) { const b = L.boxes[hi]; stroke(rc.rectangle(b.x - 11, b.y - 26, b.w + 22, b.h + 32, { stroke: S.hl, strokeWidth: S.width + 0.5, roughness: S.roughness + 0.3, bowing: S.bowing, seed: 3 }), 5.6, 6.1); }
  const cap = SYS.caption || "";
  let cs = 26; while (cs > FLOOR && widthOf(cap, cs) > 1100) cs -= 1;
  if (widthOf(cap, cs) > 1150) problems.push({ code: "text_does_not_fit", message: `The caption is too wide for the page at ${FLOOR} px. Shorten it.` });
  if (widthOf(title || "", Math.round(50 * S.k)) > 1100) problems.push({ code: "text_does_not_fit", message: "The title is too wide for the page. Shorten it." });
  write(cap, 190, L.captionY, cs, 6.1, S.soft);
  hits.forEach((h) => svg.append(h.el));   // on top of the ink, so the pointer finds them
  probe.remove();
  pen = el("circle", { r: 7, fill: S.pen }); pen.style.pointerEvents = "none"; svg.append(pen);
  $back.hidden = !(LIVE && view);
}

const setup = async () => {
  // text is measured to lay out the boxes, so the skin's font must be loaded first (or given up on after 4 s)
  if (S.font) await Promise.race([document.fonts.load(`700 40px "${S.font}"`).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  build(v.focus || null);
  window.AR_PROBLEMS = problems.slice();   // read by the render's self-check before anything is rendered
};

let hover = null;
const draw = (t) => {
  if (!pen) return;
  for (const s of steps) {
    const p = ease(prog(t, s.a, s.b));
    if (s.write) { s.write.setAttribute("width", s.w * p); continue; }
    s.paths.forEach(([e, L]) => { e.style.strokeDashoffset = L * (1 - p); });
  }
  const now = steps.filter((s) => !s.write && t >= s.a && t <= s.b).pop();
  if (now && now.paths[0]) {
    const [e, L] = now.paths[0], pt = e.getPointAtLength(L * ease(prog(t, now.a, now.b)));
    pen.style.opacity = 1; pen.setAttribute("cx", pt.x); pen.setAttribute("cy", pt.y);
  } else pen.style.opacity = 0;
  hits.forEach((h) => h.el.setAttribute("fill-opacity", h.id === hover ? 0.13 : 0));
};
const byId = (id) => shown.find((p) => p.id === id);
const live = {
  pick: (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest("[data-ar-back]")) return null;
    const e = ev.target && ev.target.closest ? ev.target.closest("[data-part]") : null, h = e && hits.find((x) => x.el === e);
    return h && stage.buildTime >= h.from ? h.id : null; },
  detail: (id) => { const s = byId(id); if (!s) return { title: "", text: "" };
    const more = s.steps && s.steps.length ? ` Click it, or tap it again, to open its ${s.steps.length} steps.` : "";
    return { title: arrow(s.label), text: (s.who ? `${s.who}: ` : "") + arrow(s.detail) + more, color: S.hl }; },
  highlight: (id) => { hover = id; },
  open: (id) => {
    if (id == null ? !view : view || !byId(id) || !(byId(id).steps && byId(id).steps.length)) return false;
    hover = null; build(id); return true; },
};
const stage = mount({ el: document.getElementById("stage"), duration: 8, buildEnd: BUILD_END, draw, ready: setup(), live });
