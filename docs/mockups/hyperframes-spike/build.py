#!/usr/bin/env python3
"""HyperFrames spike: fill two catalog blocks from Tech Swipe storyboards, vendor every remote dependency.

The storyboard is the only input. Text goes in through HyperFrames variables, or html-escaped into the one HTML
slot code-terminal-run has. Nothing is fetched at render time.
"""
import html, json, os, re, shutil, subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
NM = HERE / "node_modules"
VENDOR = {
    "gsap.min.js": NM / "gsap/dist/gsap.min.js",
    "three.module.js": NM / "three/build/three.module.js",
    "three.core.js": NM / "three/build/three.core.js",
    "RoundedBoxGeometry.js": NM / "three/examples/jsm/geometries/RoundedBoxGeometry.js",
    "inter-500.woff2": NM / "@fontsource/inter/files/inter-latin-500-normal.woff2",
    "inter-700.woff2": NM / "@fontsource/inter/files/inter-latin-700-normal.woff2",
}
REWRITES = [  # remote URL pattern -> path relative to the project root
    (r"https://cdn\.jsdelivr\.net/npm/gsap@[\d.]+/dist/gsap\.min\.js", "assets/vendor/gsap.min.js"),
    (r"https://cdn\.jsdelivr\.net/fontsource/fonts/inter@latest/latin-500-normal\.woff2", "assets/vendor/inter-500.woff2"),
    (r"https://cdn\.jsdelivr\.net/fontsource/fonts/inter@latest/latin-700-normal\.woff2", "assets/vendor/inter-700.woff2"),
    (r"https://cdn\.jsdelivr\.net/npm/three@[\d.]+/examples/jsm/geometries/RoundedBoxGeometry\.js/\+esm",
     "./assets/vendor/RoundedBoxGeometry.js"),
    (r"https://cdn\.jsdelivr\.net/npm/three@[\d.]+/\+esm", "three"),
]
IMPORTMAP = '<script type="importmap">{"imports":{"three":"./assets/vendor/three.module.js"}}</script>'


def vendor(project: Path, rel_prefix: str = ""):
    d = project / "assets/vendor"; d.mkdir(parents=True, exist_ok=True)
    for name, src in VENDOR.items():
        shutil.copy(src, d / name)
    for f in project.rglob("*.html"):
        t = f.read_text(); depth = len(f.relative_to(project).parts) - 1
        up = "../" * depth
        for pat, repl in REWRITES:
            t = re.sub(pat, repl if repl == "three" else (repl.replace("./", "./" + up) if repl.startswith("./") else up + repl), t)
        if "from \"three\"" in t and "importmap" not in t:
            t = t.replace("<head>", "<head>\n    " + IMPORTMAP.replace("./assets", "./" + up + "assets"), 1)
        f.write_text(t)
    left = [(f.name, m) for f in project.rglob("*.html") for m in re.findall(r"https?://[^\s\"')]+", f.read_text())
            if "w3.org" not in m]
    return left


def magnitude():
    p = HERE / "magnitude"; sb = json.loads((HERE / "../engine-3d/f13-storyboard.json").read_text())
    t = (p / "compositions/exploded-stack.html").read_text()
    (p / "index.html").write_text(re.sub(r"^<!-- hyperframes-registry-item:[^>]*-->\s*", "", t))  # lint rejects a comment before <!doctype>
    tiers = sb["tiers"]
    vars_ = {"title": "Where Magnitude puts a model",          # block caps it at 32 chars
             "layer_1": sb["payload"]["label"].capitalize(),
             "layer_2": f'{tiers[0]["name"]} · {tiers[0]["note"].split(",")[0]}',
             "layer_3": tiers[1]["name"],
             "layer_4": f'{tiers[2]["name"]} · {tiers[2]["note"].split(",")[1].strip()}',
             "accent": "#6f62f2", "background": "#f6f6f3"}
    (p / "vars.json").write_text(json.dumps(vars_, indent=2))
    return p, vendor(p)


def opencli():
    p = HERE / "opencli"; sb = json.loads((HERE / "../engine-compare/storyboard.json").read_text())
    comp = p / "compositions/components/code-terminal-run.html"; t = comp.read_text()
    cmd = html.escape(sb["command"])
    lines = [f'<span class="ct-muted">›</span> {html.escape(l)}' for l in sb["log"]]
    lines.append(f'<span class="ct-ok">✓</span> {sb["result"]["rows"]} rows → stdout')
    slot = (f'<div data-terminal="command">{cmd}</div>\n'
            + "\n".join(f'<div data-terminal="output">{l}</div>' for l in lines))
    # replace children of the slot: everything between the slot open tag and its matching close
    start = t.index('<div class="ctr-slot" data-slot="content">') + len('<div class="ctr-slot" data-slot="content">')
    depth, i = 1, start
    while depth:
        o, c = t.find("<div", i), t.find("</div>", i)
        if o != -1 and o < c: depth += 1; i = o + 4
        else: depth -= 1; i = c + 6
    t = t[:start] + "\n" + slot + "\n" + t[i - 6:]
    t = t.replace('data-duration="5"', 'data-duration="7"')  # block's own clock is 5 s; the mount's 7 s doesn't override it
    comp.write_text(t)
    idx = p / "index.html"; s = idx.read_text()
    s = re.sub(r'<h1 id="title".*?</h1>',
               '<div id="term" data-composition-id="code-terminal-run" data-composition-src="compositions/components/'
               'code-terminal-run.html" data-start="0" data-duration="7" data-track-index="0" '
               "data-variable-values='{\"accent\":\"violet\",\"cadence\":\"human\"}' "
               'style="position:absolute;left:240px;top:150px;width:1440px;height:780px"></div>', s, flags=re.S)
    s = s.replace('data-duration="10"', 'data-duration="7"').replace("--ground: #000;", "--ground: #f6f6f3;")
    idx.write_text(s)
    return p, vendor(p)


def fresh(project: str, item: str):
    """Re-install the pristine registry copy so re-running never stacks rewrites."""
    env = dict(os.environ, HYPERFRAMES_NO_TELEMETRY="1", HYPERFRAMES_NO_UPDATE_CHECK="1", HYPERFRAMES_SKIP_SKILLS="1")
    subprocess.run(["npx", "hyperframes", "add", item, "--force", "--no-clipboard", "--json"], cwd=HERE / project,
                   env=env, check=True, capture_output=True)


if __name__ == "__main__":
    fresh("magnitude", "exploded-stack"); fresh("opencli", "code-terminal-run")
    for fn in (magnitude, opencli):
        p, left = fn(); print(p.name, "remote URLs left:", left or "none")
