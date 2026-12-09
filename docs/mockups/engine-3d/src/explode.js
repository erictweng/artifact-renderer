// F11 Exploded view (3D) — three.js inside the same HTML + Playwright + ffmpeg path.
// Deterministic: window.setT(t) poses the scene and renders one frame. No requestAnimationFrame loop.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const W = 960, H = 640;
const clamp = (x) => Math.max(0, Math.min(1, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const ease = (p) => 1 - Math.pow(1 - p, 3);
const smooth = (p) => p * p * (3 - 2 * p);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(W, H);
renderer.setClearColor(0xf6f6f3);
renderer.shadowMap.enabled = true;
document.getElementById("gl").append(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 2000);
scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-80, 200, 120); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.ShadowMaterial({ opacity: 0.12 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -26; floor.receiveShadow = true; scene.add(floor);

const mat = (color, metal = 0.1, rough = 0.6) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
const box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = o.receiveShadow = true; return o; };

// Simplified board, roughly to scale in mm (85 × 56). Positions are illustrative, not a CAD model.
const pcb = box(85, 1.4, 56, mat(0x1f7a4a, 0.05, 0.7)); scene.add(pcb);
const parts = [];
const part = (label, obj, at, lift, spread = [0, 0], delay = 0, dy = 26) => {
  obj.position.set(...at); scene.add(obj);
  parts.push({ label, obj, home: new THREE.Vector3(...at), lift, spread, delay, dy });
};
const soc = box(15, 1.4, 15, mat(0xb9bcc2, 0.8, 0.35));
part("CPU (SoC)", soc, [-12, 1.4, 2], 24, [0, 0], 0.15);
part("RAM", box(11, 1.2, 14, mat(0x26282c, 0.2, 0.5)), [5, 1.3, 2], 32, [0, 0], 0.3);
const gpio = new THREE.Group();
gpio.add(box(51, 8.5, 5, mat(0x1b1c1f)));
for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) {
  const pin = box(0.64, 6, 0.64, mat(0xd9b45a, 0.9, 0.3)); pin.position.set(-24 + i * 2.54, 6.5, -1.27 + j * 2.54); gpio.add(pin);
}
part("40-pin GPIO", gpio, [-6, 5, -24], 40, [0, -10], 0);
const usb = new THREE.Group();
[-19, -4].forEach((z) => { const u = box(17, 15.5, 13, mat(0xc6c9ce, 0.85, 0.3)); u.position.set(0, 0, z); usb.add(u); });
part("USB ports", usb, [35, 8.5, 0], 30, [22, 0], 0.45);
part("Ethernet", box(21, 13.5, 16, mat(0xc6c9ce, 0.85, 0.3)), [33, 7.5, 16], 44, [22, 8], 0.6);
const io = new THREE.Group();
[-30, -15, -2].forEach((x, i) => { const p = box(i ? 7 : 9, 3.2, 7, mat(0xaeb1b6, 0.85, 0.3)); p.position.set(x, 0, 0); io.add(p); });
part("Power + HDMI", io, [0, 2.3, 25], 14, [0, 26], 0.75, 44);
part("microSD", box(15, 1.2, 11, mat(0x2a2c30, 0.2, 0.6)), [-39, -1.4, 0], -18, [-22, 0], 0.9, -40);

// labels: HTML overlay positioned from the 3D projection each frame
const svg = document.getElementById("lines");
const labels = parts.map((p) => {
  const el = document.createElement("div"); el.className = "lab"; el.textContent = p.label;
  document.getElementById("labs").append(el);
  const ln = document.createElementNS("http://www.w3.org/2000/svg", "line"); svg.append(ln);
  const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle"); dot.setAttribute("r", 3.5); svg.append(dot);
  return { el, ln, dot };
});
const toScreen = (v) => { const p = v.clone().project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };

window.T = 8; window.POSTER_T = 6.2;
window.setT = (t) => {
  const a = THREE.MathUtils.degToRad(28 + 34 * smooth(prog(t, 0, 8)));   // slow orbit
  const r = 250 - 30 * ease(prog(t, 0, 1.2));
  camera.position.set(Math.sin(a) * r, 150, Math.cos(a) * r);
  camera.lookAt(0, 12, 0);
  pcb.material.opacity = 1;
  parts.forEach((p, i) => {
    const e = ease(prog(t, 1.4 + p.delay, 2.6 + p.delay));               // lift, staggered
    p.obj.position.set(p.home.x + p.spread[0] * e, p.home.y + p.lift * e, p.home.z + p.spread[1] * e);
    const L = labels[i], show = ease(prog(t, 2.9 + i * 0.22, 3.3 + i * 0.22));
    const anchor = p.obj.position.clone(); anchor.y += p.lift < 0 ? -2 : 6;
    const [x, y] = toScreen(anchor);
    const side = x > W / 2 ? 1 : -1, lx = x + side * 70, ly = y - p.dy;
    L.el.style.opacity = show; L.ln.style.opacity = L.dot.style.opacity = show;
    L.el.style.left = (side > 0 ? lx + 6 : lx - 6) + "px"; L.el.style.top = ly + "px";
    L.el.style.transform = `translate(${side > 0 ? 0 : -100}%, -50%)`;
    L.ln.setAttribute("x1", x); L.ln.setAttribute("y1", y);
    L.ln.setAttribute("x2", x + (lx - x) * show); L.ln.setAttribute("y2", y + (ly - y) * show);
    L.dot.setAttribute("cx", x); L.dot.setAttribute("cy", y);
  });
  const h = ease(prog(t, 0, 0.6)); const hd = document.getElementById("head");
  hd.style.opacity = h; hd.style.transform = `translateY(${(1 - h) * 10}px)`;
  renderer.render(scene, camera);
};
window.setT(0);
document.documentElement.dataset.ready = "1";
