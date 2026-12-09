// F12 Notepad sketch (2D) — rough.js hand-drawn strokes that draw themselves on, driven by setT(t).
import rough from "roughjs";

const clamp = (x) => Math.max(0, Math.min(1, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const ease = (p) => 1 - Math.pow(1 - p, 2.2);
const NS = "http://www.w3.org/2000/svg";
const svg = document.getElementById("ink");
const rc = rough.svg(svg);
const ink = { stroke: "#2a3b8f", strokeWidth: 2.4, roughness: 1.6, bowing: 1.4, seed: 7 };
const hl = { stroke: "#e0533d", strokeWidth: 3, roughness: 2, seed: 3 };

const steps = [];   // each: {g, paths, a, b}  — paths draw on between a and b seconds
const add = (node, a, b) => {
  svg.append(node);
  const paths = [...node.querySelectorAll("path")].map((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = L;
    p.style.strokeDashoffset = L; if (p.getAttribute("fill") && p.getAttribute("fill") !== "none") p.dataset.fill = 1; return [p, L]; });
  steps.push({ paths, a, b });
};
const text = (s, x, y, size, a, color = "#2a3b8f") => {
  const el = document.createElementNS(NS, "text"); el.setAttribute("x", x); el.setAttribute("y", y);
  el.setAttribute("font-size", size); el.setAttribute("fill", color); el.textContent = s; svg.append(el);
  const w = el.getBBox().width; const clip = document.createElementNS(NS, "clipPath"); const id = "c" + steps.length + "_" + x;
  clip.id = id; const r = document.createElementNS(NS, "rect"); r.setAttribute("x", x - 2); r.setAttribute("y", y - size);
  r.setAttribute("height", size * 1.5); r.setAttribute("width", 0); clip.append(r); svg.append(clip);
  el.setAttribute("clip-path", `url(#${id})`);
  steps.push({ write: r, w: w + 4, a, b: a + Math.max(0.35, s.length * 0.04) });
};

// the sketch: sensor -> Pi -> dashboard
text("How a Pi weather station works", 120, 118, 34, 0.2);
add(rc.line(118, 132, 560, 136, { ...ink, strokeWidth: 2 }), 1.2, 1.6);
const boxes = [[110, "sensor", "temp + humidity"], [380, "Raspberry Pi", "reads every 10 s"], [650, "dashboard", "chart on phone"]];
boxes.forEach(([x, title, sub], i) => {
  const a = 1.6 + i * 1.1;
  add(rc.rectangle(x, 230, 200, 120, ink), a, a + 0.5);
  text(title, x + 22, 282, 28, a + 0.45);
  text(sub, x + 22, 322, 21, a + 0.7, "#55607f");
  if (i < 2) add(rc.line(x + 208, 290, x + 262, 290, ink), a + 0.85, a + 1.0),
             add(rc.linearPath([[x + 248, 278], [x + 264, 290], [x + 248, 302]], ink), a + 0.95, a + 1.05);
});
add(rc.ellipse(480, 290, 250, 160, hl), 5.0, 5.6);
text("the brain", 420, 410, 28, 5.6, "#e0533d");
add(rc.line(480, 372, 476, 388, hl), 5.5, 5.65);

svg.append(document.getElementById("pen"));
window.T = 7.5; window.POSTER_T = 6.6;
window.setT = (t) => {
  for (const s of steps) {
    const p = ease(prog(t, s.a, s.b));
    if (s.write) { s.write.setAttribute("width", s.w * p); continue; }
    s.paths.forEach(([el, L]) => { el.style.strokeDashoffset = L * (1 - p); if (el.dataset.fill) el.style.fillOpacity = p; });
  }
  // the pen: sits at the tip of whatever is being drawn right now
  const live = steps.filter((s) => !s.write && t >= s.a && t <= s.b).pop();
  const pen = document.getElementById("pen");
  if (live && live.paths[0]) { const [el, L] = live.paths[0]; const pt = el.getPointAtLength(L * ease(prog(t, live.a, live.b)));
    pen.style.opacity = 1; pen.setAttribute("transform", `translate(${pt.x} ${pt.y})`); }
  else pen.style.opacity = 0;
};
window.setT(0);
document.documentElement.dataset.ready = "1";
