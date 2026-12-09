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

// `ready`: a promise for setup that must finish first (fonts). Frames are held until it resolves.
export function mount({ el, duration, buildEnd, draw, hold = HOLD, ready = Promise.resolve() }) {
  // the veil dips the finished frame to the stage colour so the replay does not start with a hard cut
  const veil = document.createElement("div");
  veil.style.cssText = "position:absolute;inset:0;pointer-events:none;opacity:0;z-index:50;background:" +
    getComputedStyle(el).backgroundColor;
  el.append(veil);
  let last = 0;
  const setT = (clock) => {
    last = clock;
    const c = Math.max(0, Math.min(duration, clock));
    draw(c < hold ? buildEnd : ((c - hold) / (duration - hold)) * buildEnd);
    veil.style.opacity = 0.9 * (c < hold ? prog(c, hold - 0.2, hold) : 1 - prog(c, hold, hold + 0.25));
  };
  window.T = duration; window.POSTER_T = 0.3; window.setT = setT;
  const settled = ready.then(() => { setT(last); document.documentElement.dataset.ready = "1"; });
  // HyperFrames owns the clock and calls render(t) once per captured frame; it waits for `ready` before capturing.
  if (window.__hyperframes && window.__hyperframes.registerFrameSource) {
    window.__hyperframes.registerFrameSource({ element: el, ready: settled, render: (t) => settled.then(() => setT(t)) });
  }
  return { redraw: () => setT(last), get clock() { return last; } };
}
