// Shared by every format's scene (bundled in by esbuild).
// A format gives mount() a draw(b) function of BUILD time b in [0, buildEnd]. mount() turns it into the loop every
// format must have: open on the finished frame, replay the build, end on the finished frame.
export const clamp = (x) => Math.max(0, Math.min(1, x));
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const easeOut = (p) => 1 - Math.pow(1 - p, 3);
export const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
export const back = (p) => 1 + 2.9 * Math.pow(p - 1, 3) + 1.9 * Math.pow(p - 1, 2); // small overshoot
export const fade = (el, p, dy = 12) => { el.style.opacity = p; el.style.transform = `translateY(${(1 - p) * dy}px)`; };
export const arrow = (s) => String(s).replace(/->/g, "→");

// Slot values: declared defaults, overridden by what HyperFrames was given at render time.
export function getSlots() {
  const defaults = {};
  try {
    JSON.parse(document.documentElement.getAttribute("data-composition-variables") || "[]")
      .forEach((v) => { defaults[v.id] = v.default; });
  } catch (e) { /* malformed declaration: fall through with no defaults */ }
  const hf = (window.__hyperframes && window.__hyperframes.getVariables && window.__hyperframes.getVariables()) || {};
  return Object.assign({}, defaults, hf);
}

export const HOLD = 0.7; // seconds the finished frame is shown before the build replays

// ---- live pages ----
// A page that embeds a format adds ?live=1; a single-file export sets window.AR_LIVE. Renders do neither, so
// nothing below can change a rendered frame.
export const isLive = () => { try { return window.AR_LIVE === true || new URLSearchParams(location.search).get("live") === "1"; } catch (e) { return false; } };
// who the player is: the embedding page, or this same window in a single-file export (where the format is not in
// an iframe, and window.parent would be whatever site is showing the file)
const peer = () => (window.AR_INLINE === true ? window : window.parent);
export const tell = (m) => { try { peer().postMessage(Object.assign({ source: "ar-format" }, m), "*"); } catch (e) { /* no player */ } };
if (isLive()) window.addEventListener("error", (ev) => tell({ type: "error", message: String(ev.message || ev.error || "script error") }));
// slots the storyboard marked illustrative (the live build writes the list onto <html>)
export const isIllustrative = (slot) => (document.documentElement.dataset.arIllustrative || "").split(",").includes(slot);
// the part under the pointer for DOM formats: the nearest [data-part] that is actually visible at this moment
export const domPick = (ev) => {
  const el = ev.target && ev.target.closest ? ev.target.closest("[data-part]") : null;
  return el && Number(getComputedStyle(el).opacity) > 0.5 ? el.dataset.part : null;
};

// `ready`: a promise for setup that must finish first (fonts). Frames are held until it resolves.
// `live`: { pick(ev) -> part id or null, detail(id) -> {title, text, color?}, highlight?(id or null),
//           rotate?(dx) -> value, inputs?() -> [{id,label,unit,min,max,step,value}], setInputs?(values),
//           setTogether?(bool), turn?(radians) -> value, spin?(rad/s), tilt?(yaw, pitch, roll), resetPose?(), zoom?(factor 1..3, anchor part id | "object" | null) -> factor used }
// Messages a page may send besides the clock: {type:"pick", x, y, req} -> {type:"picked", req, part, inside},
// {type:"highlight", part} (-> the usual "hover" reply), {type:"together", value},
// {type:"zoom", factor, anchor} (-> {type:"zoom", value}; factor 1 is back to normal),
// {type:"rotate", delta} (radians; -> {type:"rotate", value}), {type:"spin", speed} (rad/s, friction; -> {type:"spin",
// value}), {type:"tilt", yaw, pitch, roll} (radians, added; -> {type:"tilt", value}), {type:"resetPose"}.
export function mount({ el, duration, buildEnd, draw, hold = HOLD, ready = Promise.resolve(), live = null }) {
  // the veil dips the finished frame to the stage colour so the replay does not start with a hard cut
  const veil = document.createElement("div");
  veil.style.cssText = "position:absolute;inset:0;pointer-events:none;opacity:0;z-index:50;background:" +
    getComputedStyle(el).backgroundColor;
  el.append(veil);
  let last = 0, build = buildEnd;
  const setT = (clock) => {
    last = clock;
    const c = Math.max(0, Math.min(duration, clock));
    build = c < hold ? buildEnd : ((c - hold) / (duration - hold)) * buildEnd;
    draw(build);
    veil.style.opacity = 0.9 * (c < hold ? prog(c, hold - 0.2, hold) : 1 - prog(c, hold, hold + 0.25));
  };
  window.T = duration; window.POSTER_T = 0.3; window.setT = setT;
  const settled = ready.then(() => { setT(last); document.documentElement.dataset.ready = "1"; });
  // HyperFrames owns the clock and calls render(t) once per captured frame; it waits for `ready` before capturing.
  if (window.__hyperframes && window.__hyperframes.registerFrameSource) {
    window.__hyperframes.registerFrameSource({ element: el, ready: settled, render: (t) => settled.then(() => setT(t)) });
  }
  const api = { redraw: () => setT(last), get clock() { return last; }, get buildTime() { return build; } };
  if (live && isLive()) settled.then(() => goLive(el, api, setT, { duration, hold }, live));
  return api;
}

// Interaction is layered on top of the frame for time t: the page owns the clock and sends it; this side reports
// what the pointer is on. Everything crosses the frame boundary as messages, so it also works from another origin.
function goLive(el, api, setT, timing, live) {
  let hover = null, drag = null;
  const setHover = (id) => {
    if (id === hover) return;
    hover = id;
    if (live.highlight) live.highlight(id);
    api.redraw();
    tell({ type: "hover", part: id, detail: id == null ? null : live.detail(id) });
  };
  el.style.userSelect = el.style.webkitUserSelect = "none";
  // pan-y: a vertical swipe still scrolls the page; only a sideways drag rotates
  el.style.touchAction = live.rotate ? "pan-y" : "manipulation";
  let armed = null;   // a press on the part that is already highlighted: releasing without dragging opens it
  el.addEventListener("pointerdown", (ev) => {
    // a press on the back button is a plain click: no hover, no drag (capturing the pointer would swallow the click)
    // (a format's own buttons, data-ar-button, likewise)
    if (ev.target && ev.target.closest && ev.target.closest("[data-ar-back], [data-ar-button]")) return;
    const id = live.open ? live.pick(ev) : null;
    armed = id != null && id === hover ? { id, x: ev.clientX, y: ev.clientY } : null;
    if (ev.pointerType !== "mouse") setHover(live.pick(ev));      // touch: a tap is a hover, a tap on nothing leaves
    if (live.rotate) { drag = { x: ev.clientX, id: ev.pointerId }; try { el.setPointerCapture(ev.pointerId); } catch (e) { /* gone */ } }
  });
  // open(id) steps into a part that has parts of its own; open(null) steps back out
  const openView = (id) => {
    if (!live.open || !live.open(id)) return;
    hover = null; if (live.highlight) live.highlight(null);
    api.redraw();
    tell({ type: "hover", part: null, detail: null });
    tell({ type: "view", view: id });
    tell({ type: "inputs", inputs: live.inputs ? live.inputs() : [] });   // the player restarts the clip for the new view
  };
  el.addEventListener("click", (ev) => { if (ev.target && ev.target.closest && ev.target.closest("[data-ar-back]")) openView(null); });
  el.addEventListener("pointermove", (ev) => {
    if (drag && ev.pointerId === drag.id) {
      const dx = ev.clientX - drag.x; drag.x = ev.clientX;
      if (dx) { const value = live.rotate(dx); api.redraw(); tell({ type: "rotate", value }); }
      return;
    }
    if (ev.pointerType === "mouse") setHover(live.pick(ev));
  });
  const end = (ev) => {
    drag = null;
    if (armed && ev.type === "pointerup" && Math.hypot(ev.clientX - armed.x, ev.clientY - armed.y) < 6) openView(armed.id);
    armed = null;
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  el.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse" && !drag) setHover(null); });
  window.addEventListener("message", (ev) => {
    if (ev.source !== peer()) return;
    const m = ev.data; if (!m || m.source !== "ar-player") return;
    if (m.type === "t") setT(Number(m.t) || 0);
    else if (m.type === "leave") setHover(null);
    // A remote pointer (gesture control, tests): the page names a spot as fractions of the stage (0..1) and asks what
    // is there; it sets the highlight itself, so passing over a part highlights nothing until the page decides.
    else if (m.type === "pick") {
      const r = el.getBoundingClientRect(), x = Number(m.x), y = Number(m.y);
      const ok = m.x != null && isFinite(x) && isFinite(y), ev = { clientX: r.left + x * r.width, clientY: r.top + y * r.height, target: null };
      const part = ok ? live.pick(ev) : null;
      // inside: the spot is within the object's on-screen footprint (its bounding box as drawn now), gaps included
      tell({ type: "picked", req: m.req ?? null, part: part ?? null, inside: ok && live.within ? !!live.within(ev) : !!part });
    }
    else if (m.type === "highlight") setHover(m.part == null ? null : String(m.part));
    else if (m.type === "together" && live.setTogether) live.setTogether(!!m.value);
    // a remote turn (two-hand gesture): radians around the vertical, on top of drag-to-rotate; stops the clip first
    else if (m.type === "rotate" && live.turn) { tell({ type: "park" }); const value = live.turn(Number(m.delta) || 0); api.redraw(); tell({ type: "rotate", value }); }
    // a flicked wave: spin around the vertical at `speed` rad/s, slowing to a stop (positive = clockwise from above)
    else if (m.type === "spin" && live.spin) { tell({ type: "park" }); tell({ type: "spin", value: live.spin(Number(m.speed) || 0) }); }
    // a fine turn on any axis (radians, added): yaw, pitch (seen more from above), roll (clockwise on screen)
    else if (m.type === "tilt" && live.tilt) { tell({ type: "park" }); const value = live.tilt(Number(m.yaw) || 0, Number(m.pitch) || 0, Number(m.roll) || 0); api.redraw(); tell({ type: "tilt", value }); }
    // brush to spin: a direct turn while the hand sweeps across (radians), then a fling (rad/s) when it leaves.
    // yaw > 0 = the front moves right, pitch > 0 = it moves down
    else if (m.type === "brush" && live.brush) { tell({ type: "park" }); live.brush(Number(m.yaw) || 0, Number(m.pitch) || 0); }
    else if (m.type === "fling" && live.fling) { tell({ type: "park" }); tell({ type: "fling", value: live.fling(Number(m.yaw) || 0, Number(m.pitch) || 0) }); }
    else if (m.type === "stopSpin" && live.stopSpin) { live.stopSpin(); tell({ type: "stopSpin" }); }
    else if (m.type === "resetPose" && live.resetPose) { live.resetPose(); tell({ type: "resetPose" }); }
    else if (m.type === "zoom" && live.zoom) tell({ type: "zoom", value: live.zoom(Number(m.factor), m.anchor == null ? null : String(m.anchor)) });
    else if (m.type === "inputs" && live.setInputs) {
      hover = null; if (live.highlight) live.highlight(null);
      const inputs = live.setInputs(m.values || {}); api.redraw(); tell({ type: "inputs", inputs });
    }
  });
  tell({ type: "ready", duration: timing.duration, hold: timing.hold, rotate: !!live.rotate, inputs: live.inputs ? live.inputs() : [] });
}
