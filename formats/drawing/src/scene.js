// Drawing: three boxes joined by arrows draw themselves stroke by stroke, then one is circled and labelled.
// rough.js is given a fixed seed, so the wobble is the same on every render.
// One layout, three skins (notepad, whiteboard, chalkboard). The skin only changes paper, ink and stroke feel.
import rough from "roughjs";
import { mount, getSlots, prog, arrow } from "../../_lib/stage.js";

const SKINS = {
  notepad:    { ink: "#2a3b8f", soft: "#4a5574", hl: "#c9432f", width: 3.4, roughness: 1.6, bowing: 1.4, pen: "#3d3d3d", font: "Caveat" },
  whiteboard: { ink: "#1d2733", soft: "#46515e", hl: "#c62f2f", width: 5.0, roughness: 0.9, bowing: 1.0, pen: "#1d2733", font: "Permanent Marker" },
  chalkboard: { ink: "#f4f1e6", soft: "#d5d9cf", hl: "#ffd76a", width: 4.4, roughness: 2.6, bowing: 0.8, pen: "#f4f1e6", font: "Patrick Hand" },
};
const v = getSlots();
const skinName = SKINS[v.skin] ? v.skin : "notepad";
const S = SKINS[skinName];
document.documentElement.classList.add(skinName); document.body.classList.add(skinName);

const ease = (p) => 1 - Math.pow(1 - p, 2.2);
const steps = []; // each step draws on between a and b seconds of build time
const hits = [];  // hover areas, one per box, usable once the box has been drawn
let pen = null;
// Text is measured to build its write-on reveal, so the skin's font has to be loaded before anything is laid out.
const setup = async () => {
  // if the font cannot load (a locked-down viewer), carry on with the fallback font rather than never drawing
  await Promise.race([document.fonts.load(`700 40px "${S.font}"`).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.getElementById("ink");
  const rc = rough.svg(svg);
  const ink = { stroke: S.ink, strokeWidth: S.width, roughness: S.roughness, bowing: S.bowing, seed: 7 };
  const hl = { stroke: S.hl, strokeWidth: S.width + 1, roughness: S.roughness + 0.4, seed: 3 };

  const stroke = (node, a, b) => {
    svg.append(node);
    const paths = [...node.querySelectorAll("path")].map((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L; p.style.strokeLinecap = "round"; return [p, L]; });
    steps.push({ paths, a, b });
  };
  let clipN = 0;
  const write = (s, x, y, size, a, color = S.ink, anchor = "start") => {
    if (!s) return;
    const el = document.createElementNS(NS, "text");
    el.setAttribute("x", x); el.setAttribute("y", y); el.setAttribute("font-size", size); el.setAttribute("fill", color);
    el.setAttribute("text-anchor", anchor); el.textContent = arrow(s); svg.append(el);
    const box = el.getBBox();
    const clip = document.createElementNS(NS, "clipPath"); clip.id = "w" + clipN++;
    const r = document.createElementNS(NS, "rect"); r.setAttribute("x", box.x - 4); r.setAttribute("y", box.y - 6); r.setAttribute("height", box.height + 12); r.setAttribute("width", 0);
    clip.append(r); svg.append(clip); el.setAttribute("clip-path", `url(#${clip.id})`);
    steps.push({ write: r, w: box.width + 8, a, b: a + Math.max(0.3, String(s).length * 0.035) });
  };

  // shrink a line that is too wide for its box, but never below `min` (the type floor is 25 px)
  const probe = document.createElementNS(NS, "text"); svg.append(probe);
  const fit = (str, size, min = 30) => { if (!str) return size; probe.textContent = arrow(str); let z = size;
    for (; z > min; z -= 2) { probe.setAttribute("font-size", z); if (probe.getBBox().width <= BW - 36) break; } return z; };
  // layout (1440×960): title, then three boxes in a row
  const BX = [165, 565, 965], BY = 380, BW = 330, BH = 240;
  write(v.title, 190, 222, 68, 0.2);
  stroke(rc.line(186, 252, 186 + Math.min(1060, String(v.title || "").length * 33), 258, { ...ink, strokeWidth: S.width - 0.8 }), 1.0, 1.35);
  [1, 2, 3].forEach((n, i) => {
    const x = BX[i], a = 1.4 + i * 1.0;
    stroke(rc.rectangle(x, BY, BW, BH, ink), a, a + 0.45);
    write(v[`box${n}_title`], x + BW / 2, BY + 106, fit(v[`box${n}_title`], 48), a + 0.4, S.ink, "middle");
    write(v[`box${n}_note`], x + BW / 2, BY + 172, fit(v[`box${n}_note`], 33, 26), a + 0.62, S.soft, "middle");
    if (i < 2) {
      stroke(rc.line(x + BW + 12, BY + BH / 2, x + BW + 58, BY + BH / 2, ink), a + 0.8, a + 0.92);
      stroke(rc.linearPath([[x + BW + 42, BY + BH / 2 - 16], [x + BW + 60, BY + BH / 2], [x + BW + 42, BY + BH / 2 + 16]], ink), a + 0.9, a + 1.0);
    }
  });
  const h = Math.max(0, Math.min(2, (parseInt(v.highlight, 10) || 2) - 1)), hx = BX[h] + BW / 2;
  // live pages: an invisible hit area over each box (drawn after the ink, so it is on top)
  [1, 2, 3].forEach((n, i) => { const r = document.createElementNS(NS, "rect");
    r.setAttribute("x", BX[i]); r.setAttribute("y", BY); r.setAttribute("width", BW); r.setAttribute("height", BH); r.setAttribute("rx", 10);
    r.setAttribute("fill", S.hl); r.setAttribute("fill-opacity", 0); r.dataset.part = "box" + n; r.style.pointerEvents = "all";
    svg.append(r); hits.push({ el: r, from: 1.4 + i * 1.0 + 0.45 }); });
  stroke(rc.ellipse(hx, BY + BH / 2, BW + 64, BH + 84, hl), 4.6, 5.15);
  stroke(rc.line(hx, BY + BH + 48, hx - 4, BY + BH + 78, hl), 5.1, 5.22);
  write(v.highlight_label, hx, BY + BH + 132, 46, 5.2, S.hl, "middle");
  write(v.caption, 190, 868, 27, 5.5, S.soft);

  probe.remove();
  pen = document.createElementNS(NS, "circle"); pen.setAttribute("r", 8); pen.setAttribute("fill", S.pen); pen.style.pointerEvents = "none"; svg.append(pen);
};

const BUILD_END = 7;
const draw = (t) => {
  if (!pen) return; // setup still loading the font
  for (const s of steps) {
    const p = ease(prog(t, s.a, s.b));
    if (s.write) { s.write.setAttribute("width", s.w * p); continue; }
    s.paths.forEach(([el, L]) => { el.style.strokeDashoffset = L * (1 - p); });
  }
  const live = steps.filter((s) => !s.write && t >= s.a && t <= s.b).pop();
  if (live && live.paths[0]) {
    const [el, L] = live.paths[0], pt = el.getPointAtLength(L * ease(prog(t, live.a, live.b)));
    pen.style.opacity = 1; pen.setAttribute("cx", pt.x); pen.setAttribute("cy", pt.y);
  } else pen.style.opacity = 0;
};
// live: hover a box to pause on it. A box cannot be hovered before it has been drawn.
const live = {
  pick: (ev) => { const el = ev.target && ev.target.closest ? ev.target.closest("[data-part]") : null;
    const hit = el && hits.find((x) => x.el === el);
    return hit && stage.buildTime >= hit.from ? el.dataset.part : null; },
  detail: (id) => ({ title: arrow(v[id + "_title"] || ""), text: arrow(v[id + "_detail"] || v[id + "_note"] || ""), color: S.hl }),
  highlight: (id) => hits.forEach((x) => x.el.setAttribute("fill-opacity", x.el.dataset.part === id ? 0.14 : 0)),
};
const stage = mount({ el: document.getElementById("stage"), duration: 8, buildEnd: BUILD_END, draw, ready: setup(), live });
