// Terminal → Result: a command types out, a short log streams, result rows land, the payoff badge pops.
// Every slot is written with textContent (slot text is data, never markup).
import { mount, getSlots, prog, clamp, easeOut, back, fade, arrow } from "../../_lib/stage.js";

const v = getSlots();
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

$("name").textContent = v.name || ""; $("tag").textContent = arrow(v.tagline || "");
$("st").textContent = v.stat || ""; $("std").textContent = v.stat_detail || "";
if (!v.stat) $("stat").style.display = "none";
$("badge").textContent = arrow(v.badge || ""); $("cap").textContent = v.caption || "";
const command = String(v.command || "");
const logs = [v.log1, v.log2].filter(Boolean).map((t) => { const d = el("div", "log"); d.append(el("i", "", "›"), document.createTextNode(arrow(t))); $("logs").append(d); return d; });
const rows = [v.result1, v.result2, v.result3].filter(Boolean).map((t) => { const r = el("div", "row"); r.append(el("span", "ok", "✓"), el("span", "", arrow(t))); $("results").append(r); return r; });

const BUILD_END = 7;
const draw = (t) => {
  fade($("head"), easeOut(prog(t, 0.0, 0.5)));
  $("stat").style.opacity = easeOut(prog(t, 0.15, 0.6));
  const pin = easeOut(prog(t, 0.2, 0.7));
  $("term").style.opacity = pin; $("term").style.transform = `scale(${0.95 + 0.05 * pin})`;
  $("cmd").textContent = command.slice(0, Math.floor(prog(t, 0.8, 2.2) * command.length));        // typing
  $("cur").style.opacity = (t > 0.8 && t < 2.3) || t > 5.4 ? 1 : (Math.floor(t * 2) % 2 ? 0.15 : 1); // solid while typing and at rest, so the loop closes on the same frame
  logs.forEach((d, i) => fade(d, easeOut(prog(t, 2.5 + i * 0.4, 2.8 + i * 0.4)), 10));
  const tp = easeOut(prog(t, 3.3, 3.6));
  $("results").style.opacity = tp;
  rows.forEach((r, i) => { const p = prog(t, 3.5 + i * 0.3, 3.9 + i * 0.3); r.style.opacity = clamp(p * 2); r.style.transform = `scale(${0.9 + 0.1 * back(p)})`; });
  const bp = prog(t, 4.6, 5.05);
  $("badge").style.opacity = clamp(bp * 3); $("badge").style.transform = `scale(${0.5 + 0.5 * back(bp)})`;
  $("cap").style.opacity = easeOut(prog(t, 3.6, 4.0));
};
mount({ el: $("stage"), duration: 8, buildEnd: BUILD_END, draw });
