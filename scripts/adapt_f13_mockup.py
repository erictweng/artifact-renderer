#!/usr/bin/env python3
"""One-off: adapt the F13 mockup into the first real format (diagram3d). Kept for the record of what changed."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
F = ROOT / "formats/diagram3d"

# --- scene: cap the loop at 8 s, readable label colours ---
p = F / "src/scene.js"; s = p.read_text()
a = "window.T = 8.5; window.POSTER_T = 7.2;\nwindow.setT = (t) => {"
assert a in s
s = s.replace(a, "const DUR = 8, AUTHORED = 8.5;            // authored on an 8.5 s clock; the format's loop is capped at 8 s\n"
                 "window.T = DUR; window.POSTER_T = 7.2 * DUR / AUTHORED;\nwindow.setT = (clock) => {\n  const t = clock * AUTHORED / DUR;")
assert "lastT = t;" in s
s = s.replace("lastT = t;", "lastT = clock;")
b = "b.textContent = t.tr.name; b.style.color = t.tr.color;"
assert b in s
s = s.replace(b, "b.textContent = t.tr.name; b.style.color = readable(t.tr.color);")
c = "const $ = (id) => document.getElementById(id);"
assert c in s
s = s.replace(c, c + """
// A slot colour is used as-is for shapes. For text it is darkened until it reads on the cream stage (contrast >= 4.5).
const chan = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const lum = (r, g, b) => 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
const readable = (hex) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex)); if (!m) return "#2b2b2b";
  let [r, g, b2] = m.slice(1).map((h) => parseInt(h, 16) / 255); const bg = lum(246 / 255, 246 / 255, 243 / 255);
  for (let i = 0; i < 60 && (bg + 0.05) / (lum(r, g, b2) + 0.05) < 4.5; i++) { r *= 0.95; g *= 0.95; b2 *= 0.95; }
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b2 * 255)})`; };""")
p.write_text(s)

# --- composition -> template (variables and duration are injected from the manifest at build time) ---
src = F / "composition/index.html"; s = src.read_text()
s = re.sub(r"data-composition-variables='\[.*?\]'", "data-composition-variables='__VARIABLES__'", s, flags=re.S)
s = s.replace('data-duration="8.5"', 'data-duration="__DURATION__"')
s = re.sub(r"\n  #mock \{[^\n]*\}", "", s)
s = s.replace('    <div id="mock">MOCKUP · F13 · HF</div>\n', "")
s = s.replace("font-size: 12px; color: #77776f; }", "font-size: 12px; color: #63635c; }")
s = s.replace('<script src="assets/f13/diagram3d.js"></script>', '<script src="assets/scene.js"></script>')
assert "__VARIABLES__" in s and "__DURATION__" in s and "mock" not in s and "assets/scene.js" in s and "#63635c" in s
(F / "template.html").write_text(s)

# --- manifest: the single source of truth for slots ---
def slot(id, type, label, required=True, **k): return dict(id=id, type=type, label=label, required=required, **k)
tiers = sum([[slot(f"tier{i}_name", "string", f"Tier {i} name", maxLength=10),
              slot(f"tier{i}_note", "string", f"Tier {i} note", maxLength=22),
              slot(f"tier{i}_color", "color", f"Tier {i} colour"),
              slot(f"tier{i}_holds", "number", f"Tier {i} holds", min=1, max=12, integer=True)] for i in (1, 2, 3)], [])
manifest = {
    "id": "diagram3d", "name": "3D diagram from data", "duration": 8, "posterTime": 6.78,
    "canvas": {"width": 1440, "height": 960, "fps": 30},
    "summary": "A payload that does not fit the top tier spreads across three tiers, then runs through all of them.",
    "slots": [slot("name", "string", "Title", maxLength=40), slot("tagline", "string", "Tagline", maxLength=60),
              slot("stars", "string", "Stat chip", False, maxLength=8),
              slot("stars_today", "string", "Stat chip detail", False, maxLength=16),
              slot("payload_label", "string", "What the plates are", maxLength=20)] + tiers +
             [slot("problem", "string", "Problem chip", maxLength=28), slot("badge", "string", "Payoff badge", maxLength=34),
              slot("caption", "string", "Caption", False, maxLength=40)],
    "illustrativeCaptionSlot": "caption", "inputs": [], "interactions": ["scrub", "hover", "rotate"],
    "lintAllow": ["non_deterministic_code", "requestanimationframe_in_composition"],
    "lintAllowWhy": "three.js ships Math.random and requestAnimationFrame in code paths this format never calls; "
                    "every frame is drawn by setT(t).",
}
(F / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

# --- example storyboard from the mockup's values ---
v = json.loads((ROOT / "docs/mockups/hyperframes-spike/f13/vars.json").read_text())
sources = {"name": "card.name", "tagline": "card.blurb", "stars": "card.stats.stars", "stars_today": "card.stats.stars_today"}
sb = {"format": "diagram3d", "slots": {}}
for k, val in v.items():
    if k in sources: sb["slots"][k] = {"value": val, "source": sources[k]}
    elif k.endswith("_holds"): sb["slots"][k] = {"value": val, "illustrative": True}
    else: sb["slots"][k] = {"value": val}
(ROOT / "examples/magnitude.storyboard.json").write_text(json.dumps(sb, indent=2) + "\n")
print("ok:", len(manifest["slots"]), "slots;", "example slots:", len(sb["slots"]))
