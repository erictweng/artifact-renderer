// <ar-artifact src="x/index.html?live=1" poster="x/clip.png" video="x/clip.mp4" [needs-webgl] [load-timeout="10000"]>
// <ar-artifact inline poster="data:..."> ...the format's own markup... </ar-artifact>   (single-file export: no iframe,
//   the format lives in this same document and is shown through a slot; one per page)
// Plays one format live inside a page: owns the clock, the scrub bar, the hover detail and any input sliders.
// The format runs in an iframe and is driven only by messages. If it cannot run (reduced motion, no WebGL, a load
// failure) the poster is shown with a play button that plays the rendered video instead.
(() => {
  if (customElements.get("ar-artifact")) return;
  const W = 1440, H = 960;
  const all = new Set();
  let active = null;
  // only one artifact plays: the one most in view (at least half visible). The others rest on their finished frame.
  const chooseActive = () => {
    let best = null;
    for (const a of all) if (a.mode === "live" && a._ratio >= 0.5 && (!best || a._ratio > best._ratio)) best = a;
    if (active && best && active.mode === "live" && active._ratio >= best._ratio) best = active;
    if (best !== active) { const old = active; active = best; if (old) old._rest(); }
  };
  const hasWebgl = () => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } };
  const CSS = `
    :host(:focus-visible) { outline: 3px solid #5b4ee0; outline-offset: 6px; border-radius: 14px; }
    :host { display: block; max-width: 960px; font: 16px/1.4 -apple-system, "Helvetica Neue", Arial, sans-serif; }
    .stage { position: relative; aspect-ratio: 3 / 2; overflow: hidden; border-radius: 12px; background: #f6f6f3; }
    .stage img, .stage video { position: absolute; inset: 0; width: 100%; height: 100%; display: block; object-fit: cover; }
    iframe, .fit { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; border: 0; transform-origin: 0 0; }
    iframe { visibility: hidden; } .live iframe { visibility: visible; } .live img { visibility: hidden; }
    .big { position: absolute; inset: 0; margin: auto; width: 76px; height: 76px; border-radius: 50%; border: 0; cursor: pointer;
      background: rgb(20 22 26 / .78); color: #fff; font-size: 28px; padding-left: 6px; }
    .bar { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
    button.pp { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid rgb(127 127 127 / .45); background: transparent;
      color: inherit; font-size: 15px; cursor: pointer; }
    input[type=range] { flex: 1; min-width: 0; height: 44px; margin: 0; accent-color: #5b4ee0; }
    .detail { min-height: 3em; margin-top: 2px; font-size: 16px; }
    .detail b { margin-right: 8px; }
    .inputs label { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; min-height: 44px; font-size: 16px; }
    .inputs input { flex: 1 1 180px; }
    [hidden] { display: none !important; }`;

  class ArArtifact extends HTMLElement {
    connectedCallback() {
      if (this._root) return;
      this.mode = "poster"; this._ratio = 0; this._t = 0; this._dur = 8; this._hold = 0.7;
      this._userPaused = false; this._hover = false; this.rotations = 0; this.rotation = 0;
      const root = this._root = this.attachShadow({ mode: "open" });
      const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
      this._img = el("img", { alt: "", src: this.getAttribute("poster") || "" });
      this._big = el("button", { className: "big", hidden: true, textContent: "▶" }); this._big.setAttribute("aria-label", "Play video");
      this._inline = this.hasAttribute("inline");
      this._fit = this._inline ? el("div", { className: "fit" }, [el("slot")]) : null;
      this._stage = el("div", { className: "stage" }, this._inline ? [this._img, this._fit, this._big] : [this._img, this._big]);
      this._pp = el("button", { className: "pp", textContent: "❚❚" }); this._pp.setAttribute("aria-label", "Pause");
      this._range = el("input", { type: "range", min: 0, max: 8, step: 0.01, value: 0 }); this._range.setAttribute("aria-label", "Scrub");
      this._bar = el("div", { className: "bar", hidden: true }, [this._pp, this._range]);
      this._detail = el("div", { className: "detail" }); this._detail.setAttribute("aria-live", "polite");
      this._inputs = el("div", { className: "inputs" });
      root.append(el("style", { textContent: CSS }), this._stage, this._bar, this._detail, this._inputs);

      this._pp.addEventListener("click", () => this.toggle());
      // keyboard: tab to the artifact, space plays or pauses it (the bar and sliders keep their own keys)
      if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
      this.addEventListener("keydown", (ev) => { if (ev.key === " " && ev.target === this && this.mode === "live") { ev.preventDefault(); this.toggle(); } });
      // scrubbing parks the clip where the viewer put it; play continues from there
      this._range.addEventListener("input", () => { this._userPaused = true; this._t = Number(this._range.value); this._send(); this._sync(); });
      this._big.addEventListener("click", () => this._playVideo());
      this._onMsg = (ev) => this._message(ev);
      this._onDown = (ev) => { if (this._hover && !ev.composedPath().includes(this)) this._post({ type: "leave" }); };
      window.addEventListener("message", this._onMsg);
      document.addEventListener("pointerdown", this._onDown);
      new ResizeObserver(() => this._scale()).observe(this._stage);
      // load a little before it scrolls in; play only while it is the one most in view
      this._near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { this._near.disconnect(); this._load(); } }, { rootMargin: "600px" });
      this._near.observe(this);
      this._seen = new IntersectionObserver((es) => { this._ratio = es[es.length - 1].intersectionRatio; chooseActive(); },
        { threshold: [0, 0.25, 0.5, 0.75, 1] });
      this._seen.observe(this._stage);
      all.add(this);
      // inline: the format is already in the page and will announce itself; there is nothing to load
      if (this._inline) {
        if (this.hasAttribute("needs-webgl") && !hasWebgl()) this._fallback("no-webgl");
        else this._timer = setTimeout(() => this._fallback("load-failed"), Number(this.getAttribute("load-timeout")) || 10000);
      }
    }
    disconnectedCallback() {
      all.delete(this); if (active === this) active = null;
      cancelAnimationFrame(this._raf); clearTimeout(this._timer);
      window.removeEventListener("message", this._onMsg); document.removeEventListener("pointerdown", this._onDown);
    }
    get currentTime() { return this._t; }
    get playing() { return this.mode === "live" && active === this && !this._userPaused && !this._hover && !document.hidden; }
    get paused() { return !this.playing; }
    get detailText() { return this._detail.textContent; }
    toggle() { this._userPaused = !this._userPaused; this._sync(); }
    play() { this._userPaused = false; this._sync(); }
    // park the clip at a time (0 is the finished frame)
    seek(t) { this._userPaused = true; this._t = Math.max(0, Math.min(this._dur, Number(t) || 0)); this._range.value = this._t; this._send(); this._sync(); }

    _load() {
      if (this.mode !== "poster" || this._frame || this._inline) return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return this._fallback("reduced-motion");
      if (this.hasAttribute("needs-webgl") && !hasWebgl()) return this._fallback("no-webgl");
      this._frame = Object.assign(document.createElement("iframe"), { title: "Animated diagram", src: this.getAttribute("src") });
      this._stage.insertBefore(this._frame, this._big); this._scale();
      this._timer = setTimeout(() => this._fallback("load-failed"), Number(this.getAttribute("load-timeout")) || 10000);
    }
    _fallback(reason) {
      if (this.mode === "fallback") return;
      clearTimeout(this._timer); cancelAnimationFrame(this._raf);
      if (this._frame) { this._frame.remove(); this._frame = null; }
      if (this._fit) this._fit.hidden = true;
      this.mode = "fallback"; this.fallbackReason = reason;
      this._stage.classList.remove("live"); this._bar.hidden = true; this._inputs.replaceChildren(); this._detail.textContent = "";
      this._big.hidden = !this.getAttribute("video");
      chooseActive();
    }
    _playVideo() {
      const v = this._video = Object.assign(document.createElement("video"), { src: this.getAttribute("video"), controls: true, loop: true, muted: true, playsInline: true });
      v.setAttribute("playsinline", ""); this._big.hidden = true; this._stage.append(v); v.play().catch(() => {});
    }
    _scale() { const box = this._frame || this._fit; if (box) box.style.transform = `scale(${this._stage.clientWidth / W})`; }
    _peer() { return this._inline ? window : this._frame && this._frame.contentWindow; }
    _post(m) { const w = this._peer(); if (w && this.mode !== "fallback") w.postMessage(Object.assign({ source: "ar-player" }, m), "*"); }
    _send() { this._post({ type: "t", t: this._t }); }
    _sync() { const p = this._userPaused; this._pp.textContent = p ? "▶" : "❚❚"; this._pp.setAttribute("aria-label", p ? "Play" : "Pause"); }
    _rest() { this._hover = false; this._userPaused = false; this._t = 0; this._range.value = 0; this._detail.textContent = ""; this._post({ type: "leave" }); this._send(); this._sync(); }
    _message(ev) {
      const from = this._peer(); if (!from || ev.source !== from) return;
      const m = ev.data; if (!m || m.source !== "ar-format") return;
      if (m.type === "ready" && this.mode === "poster") {
        clearTimeout(this._timer);
        this._dur = Number(m.duration) || 8; this._hold = Number(m.hold) || 0; this._range.max = this._dur;
        this.mode = "live"; this._stage.classList.add("live"); this._bar.hidden = false;
        // inline + reduced motion: the finished frame is already on screen, so just wait for the viewer to press play
        if (this._inline && matchMedia("(prefers-reduced-motion: reduce)").matches) { this._userPaused = true; this._sync(); }
        this._setInputs(m.inputs || []); this._send(); chooseActive();
        this._last = performance.now(); this._raf = requestAnimationFrame((n) => this._tick(n));
      } else if (m.type === "hover") {
        this._hover = m.part != null; this.hoverPart = m.part;
        const d = m.detail; this._detail.replaceChildren();
        if (d) { const b = document.createElement("b"); b.textContent = String(d.title || ""); this._detail.append(b, document.createTextNode(String(d.text || ""))); }
      } else if (m.type === "rotate") { this.rotations++; this.rotation = Number(m.value) || 0; }
      // the format took control (e.g. "Put it together"): stop the clip on its finished frame; play resumes it
      else if (m.type === "park") this.seek(0);
      else if (m.type === "view") { this.view = m.view == null ? null : String(m.view); }
      else if (m.type === "inputs") { this._setInputs(m.inputs || []); this._t = this._hold; this._userPaused = false; this._hover = false; this._detail.textContent = ""; this._send(); this._sync(); }
      else if (m.type === "error") this._fallback("script-error");
    }
    // sliders for the inputs a format declares; a change is sent to the running format, which rebuilds itself in place
    _setInputs(list) {
      this.inputValues = Object.fromEntries(list.map((i) => [i.id, i.value]));
      if (this._inputs.childElementCount === list.length && list.every((i, k) => this._inputs.children[k].dataset.id === i.id)) {
        list.forEach((i, k) => { const [r, o] = this._inputs.children[k]._parts; Object.assign(r, { min: i.min, max: i.max, step: i.step, value: i.value }); o.textContent = i.value; });
        return;
      }
      this._inputs.replaceChildren(...list.map((i) => {
        const r = Object.assign(document.createElement("input"), { type: "range", min: i.min, max: i.max, step: i.step || 1, value: i.value });
        const o = Object.assign(document.createElement("output"), { textContent: i.value });
        const lab = document.createElement("label"); lab.dataset.id = i.id; lab._parts = [r, o];
        const b = document.createElement("b"); b.append(o);
        lab.append(document.createTextNode(String(i.label || i.id)), b, document.createTextNode(String(i.unit || "")), r);
        r.addEventListener("input", () => { o.textContent = r.value; });
        r.addEventListener("change", () => this._post({ type: "inputs", values: { [i.id]: Number(r.value) } }));
        return lab;
      }));
    }
    _tick(now) {
      const dt = Math.min(0.1, (now - this._last) / 1000); this._last = now;
      if (this.playing) { this._t = (this._t + dt) % this._dur; this._range.value = this._t; this._send(); }
      this._raf = requestAnimationFrame((n) => this._tick(n));
    }
  }
  customElements.define("ar-artifact", ArArtifact);
})();
