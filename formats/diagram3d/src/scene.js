// F13 3D diagram from data — every shape comes from storyboard slots (tiers, payload count); no model assets.
// Deterministic: window.setT(t) poses the scene and renders one frame.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const SB = window.SB;
const W = 960, H = 640;
const clamp = (x) => Math.max(0, Math.min(1, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const ease = (p) => 1 - Math.pow(1 - p, 3);
const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const $ = (id) => document.getElementById(id);
// A slot colour is used as-is for shapes. For text it is darkened until it reads on the cream stage (contrast >= 4.5).
const chan = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const lum = (r, g, b) => 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
const readable = (hex) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex)); if (!m) return "#2b2b2b";
  let [r, g, b2] = m.slice(1).map((h) => parseInt(h, 16) / 255); const bg = lum(246 / 255, 246 / 255, 243 / 255);
  for (let i = 0; i < 60 && (bg + 0.05) / (lum(r, g, b2) + 0.05) < 4.5; i++) { r *= 0.95; g *= 0.95; b2 *= 0.95; }
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b2 * 255)})`; };

// ---- scene ----
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio * (window.STAGE_ZOOM || 1)); renderer.setSize(W, H); renderer.setClearColor(0xf6f6f3);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$("gl").append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-60, 220, 90); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150 });
sun.shadow.radius = 6; scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ opacity: 0.1 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -4; floor.receiveShadow = true; scene.add(floor);
const VIEW = 165;
const camera = new THREE.OrthographicCamera(-VIEW * W / H / 2, VIEW * W / H / 2, VIEW / 2, -VIEW / 2, -1000, 1000);

// ---- layout from slots: tiers stack bottom-up, biggest at the bottom; slab size follows `holds` ----
const PW = 12, PD = 8, GAP = 3, PH = 1.6;
const tiers = [...SB.tiers].reverse();                     // storyboard lists top (GPU) first
let y = 0;
const T3 = tiers.map((tr) => {
  const cols = tr.holds <= 4 ? 2 : 4, rows = Math.ceil(tr.holds / cols);
  const w = cols * PW + (cols + 1) * GAP + 6, d = rows * PD + (rows + 1) * GAP + 6;
  const slab = new THREE.Mesh(new RoundedBoxGeometry(w, 6, d, 3, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }));
  slab.position.set(0, y + 3, 0); slab.castShadow = slab.receiveShadow = true; scene.add(slab);
  const edge = new THREE.Mesh(new RoundedBoxGeometry(w + 0.6, 1.4, d + 0.6, 3, 0.6),
    new THREE.MeshStandardMaterial({ color: tr.color, roughness: 0.4 }));
  edge.position.set(0, y + 0.7, 0); scene.add(edge);
  const slots = [];
  for (let i = 0; i < tr.holds; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    slots.push(new THREE.Vector3(-w / 2 + 3 + GAP + PW / 2 + c * (PW + GAP), y + 6 + PH / 2, -d / 2 + 3 + GAP + PD / 2 + r * (PD + GAP)));
  }
  const out = { tr, slab, edge, slots, w, d, top: y + 6 };
  y += 34;
  return out;
}).reverse();                                              // back to GPU-first order

// plates: the model, one per layer. Assigned to tiers in storyboard order (GPU first).
const dest = []; T3.forEach((t) => t.slots.forEach((s) => dest.push({ tier: t, pos: s })));
const N = Math.min(SB.payload.count, dest.length);
const gpu = T3[0];
const plateGeo = new RoundedBoxGeometry(PW, PH, PD, 2, 0.6);
const plates = [...Array(N)].map((_, i) => {
  const m = new THREE.MeshStandardMaterial({ color: 0xe9e9ef, roughness: 0.35, metalness: 0.05, emissive: 0x000000 });
  const p = new THREE.Mesh(plateGeo, m); p.castShadow = true; scene.add(p);
  // start: one tall column balanced on the GPU slab (doesn't fit)
  const start = new THREE.Vector3(0, gpu.top + PH / 2 + i * (PH + 0.15), 0);
  return { mesh: p, start, end: dest[i].pos, tier: dest[i].tier, col: new THREE.Color(dest[i].tier.tr.color) };
});
const glow = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
const halo = new THREE.Mesh(new THREE.SphereGeometry(6.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0x6f62f2, transparent: true, opacity: 0.45, depthWrite: false }));
scene.add(glow, halo);

// ---- HTML overlay: tier labels + problem chip, positioned by projecting 3D anchors ----
const toScreen = (v) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
const labs = T3.map((t) => { const el = document.createElement("div"); el.className = "tier";
  const b = document.createElement("b"); b.textContent = t.tr.name; b.style.color = readable(t.tr.color);
  const s = document.createElement("span"); s.textContent = t.tr.note; el.append(b, s); $("labs").append(el); return el; });
$("name").textContent = SB.card.name; $("tag").textContent = SB.card.tagline;
$("st").textContent = SB.card.stars; $("std").textContent = SB.card.stars_today;
$("problem").textContent = SB.problem; $("badge").textContent = SB.badge; $("cap").textContent = SB.caption;
$("count").textContent = `${N} ${SB.payload.label}`;

let lastT = 0, yaw = 0, hover = -1;
const DUR = 8, AUTHORED = 8.5;            // authored on an 8.5 s clock; the format's loop is capped at 8 s
window.T = DUR; window.POSTER_T = 7.2 * DUR / AUTHORED;
window.setT = (clock) => {
  const t = clock * AUTHORED / DUR;
  // camera: slow quarter-orbit, slight zoom-out
  lastT = clock;
  const a = THREE.MathUtils.degToRad(34 + 16 * inOut(prog(t, 0, 8.5))) + yaw;
  camera.position.set(Math.sin(a) * 300, 210, Math.cos(a) * 300);
  camera.zoom = 1.12 - 0.12 * ease(prog(t, 0, 2.5)); camera.updateProjectionMatrix();
  camera.lookAt(0, 62, 0);

  // phase 1 (0.4–1.6): the column drops onto the GPU, plate by plate from the bottom
  // phase 2 (2.6–4.6): plates fly to their tier, GPU first
  const wobble = Math.sin(t * 9) * 0.6 * prog(t, 1.4, 1.7) * (1 - prog(t, 2.4, 2.6));
  plates.forEach((p, i) => {
    const drop = ease(prog(t, 0.4 + i * 0.03, 0.9 + i * 0.03));
    const s = p.start.clone(); s.y += (1 - drop) * 120; s.x += wobble * (i / N) * 4;
    const k = inOut(prog(t, 2.6 + i * 0.06, 3.3 + i * 0.06));
    const pos = s.clone().lerp(p.end, k); pos.y += Math.sin(k * Math.PI) * 18;        // arc
    p.mesh.position.copy(pos);
    p.mesh.rotation.y = (1 - k) * 0 + Math.sin(k * Math.PI) * 0.6;
    p.mesh.visible = drop > 0.001;
    const over = i >= gpu.tr.holds ? prog(t, 1.6, 1.8) * (1 - k) : 0;             // the ones that don't fit go red
    p.mesh.material.color.set(0xe9e9ef).lerp(new THREE.Color(0xe0533d), over * 0.85).lerp(p.col, k * 0.55);
    p.mesh.material.emissive.set(0x000000);
  });

  // phase 3 (5.0–6.6): a token runs through every layer in order, GPU -> RAM -> SSD
  const run = prog(t, 5.0, 6.6), idx = run * (N - 1);
  const i0 = Math.floor(idx), i1 = Math.min(N - 1, i0 + 1), f = idx - i0;
  const tp = plates[i0].end.clone().lerp(plates[i1].end, inOut(f)); tp.y += 6;
  glow.position.copy(tp); halo.position.copy(tp);
  const on = run > 0 && run < 1 ? 1 : 0; glow.visible = halo.visible = !!on;
  halo.material.color.copy(plates[i0].col);
  plates.forEach((p, i) => { const d = Math.abs(i - idx); if (on && d < 1.5) { const g = 1 - d / 1.5; p.mesh.material.emissive.copy(p.col).multiplyScalar(0.9 * g); p.mesh.position.y += 2.5 * g; p.mesh.material.color.copy(p.col); } });

  // overlay
  T3.forEach((tr, i) => { const [x, yy] = toScreen(new THREE.Vector3(-tr.w / 2, tr.top - 3, tr.d / 2));
    const v = ease(prog(t, 2.6 + i * 0.25, 3.0 + i * 0.25));
    labs[i].style.left = x - 18 + "px"; labs[i].style.top = yy + "px"; labs[i].style.opacity = v;
    labs[i].style.transform = `translate(-100%, -50%) translateX(${(1 - v) * -10}px)`; });
  const [gx, gy] = toScreen(new THREE.Vector3(gpu.w / 2, gpu.top + 24, 0));
  const pr = prog(t, 1.6, 1.9) * (1 - prog(t, 2.6, 2.9));
  $("problem").style.left = gx + 24 + "px"; $("problem").style.top = gy + "px";
  $("problem").style.opacity = pr; $("problem").style.transform = `translateY(-50%) scale(${0.8 + 0.2 * ease(prog(t, 1.6, 1.9))})`;
  const [cx, cy] = toScreen(new THREE.Vector3(-8, gpu.top + 22, 0));
  $("count").style.left = cx + "px"; $("count").style.top = cy + "px";
  $("count").style.opacity = ease(prog(t, 0.9, 1.3)) * (1 - prog(t, 2.5, 2.8));
  const h = ease(prog(t, 0, 0.6)); $("head").style.opacity = h; $("head").style.transform = `translateY(${(1 - h) * 10}px)`;
  $("stars").style.opacity = ease(prog(t, 0.2, 0.7));
  const bp = prog(t, 6.6, 7.05), back = 1 + 2.9 * Math.pow(bp - 1, 3) + 1.9 * Math.pow(bp - 1, 2);
  $("badge").style.opacity = clamp(bp * 3); $("badge").style.transform = `scale(${0.5 + 0.5 * back})`;
  $("cap").style.opacity = ease(prog(t, 3.2, 3.6)) * 0.9;
  // interaction state is layered on top of the frame for time t (never changes what a render captures)
  T3.forEach((tr, i) => tr.edge.material.emissive.set(i === hover ? tr.tr.color : 0x000000));
  if (hover >= 0) plates.forEach((p) => { if (p.tier === T3[hover]) p.mesh.material.emissive.copy(p.col).multiplyScalar(0.5); });
  renderer.render(scene, camera);
};
// ---- live interaction (only when the page asks for it; renders never set this flag) ----
if (window.F13_INTERACTIVE) {
  const cv = renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const tell = (m) => { try { window.parent.postMessage(Object.assign({ source: "f13" }, m), "*"); } catch (e) {} };
  const host = document.getElementById("f13");   // overlays sit above the canvas, so listen on the stage
  const detail = document.createElement("div"); detail.id = "detail"; host.append(detail);
  const pick = (ev) => { const r = cv.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(T3.map((x) => x.slab).concat(plates.map((p) => p.mesh)))[0];
    if (!hit) return -1;
    const s = T3.findIndex((x) => x.slab === hit.object); if (s >= 0) return s;
    return T3.indexOf(plates.find((p) => p.mesh === hit.object).tier); };
  let drag = null;
  host.style.touchAction = "none";
  host.addEventListener("pointerdown", (ev) => { drag = { x: ev.clientX, yaw }; host.setPointerCapture(ev.pointerId); });
  host.addEventListener("pointerup", () => { drag = null; });
  host.addEventListener("pointermove", (ev) => {
    if (drag) { yaw = drag.yaw + (ev.clientX - drag.x) * 0.008; tell({ type: "rotate", yaw }); window.setT(lastT); return; }
    const h = pick(ev);
    if (h !== hover) { hover = h;
      if (h >= 0) { const tr = T3[h].tr; detail.textContent = `${tr.name}: holds ${tr.holds} of ${N} ${SB.payload.label} (${tr.note})`;
        detail.style.borderColor = tr.color; }
      detail.style.opacity = h >= 0 ? 1 : 0;
      tell({ type: "hover", tier: h, name: h >= 0 ? T3[h].tr.name : null }); window.setT(lastT); }
  });
  host.addEventListener("pointerleave", () => { if (hover !== -1) { hover = -1; detail.style.opacity = 0; tell({ type: "hover", tier: -1 }); window.setT(lastT); } });
}
window.setT(0);
// HyperFrames: the same draw(t) runs as a frame source; HF owns the clock and calls it per captured frame.
if (window.__hyperframes && window.__hyperframes.registerFrameSource) {
  window.__hyperframes.registerFrameSource({ element: document.getElementById("f13"), ready: Promise.resolve(),
    render: (t) => window.setT(t) });
}
document.documentElement.dataset.ready = "1";
