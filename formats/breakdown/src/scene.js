// Breakdown: a simplified object from the library comes apart and every part is labelled.
// The object is data (objects/<id>.json): the storyboard only names it. Labels and details come from the library,
// and the object's own "simplified model" caption is always shown.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mount, getSlots, isLive, prog, easeOut, inOut } from "../../_lib/stage.js";
import { OBJECTS } from "../../../objects/index.js";

const LIVE = isLive();
const v = getSlots();
const W = 1440, H = 960;
const $ = (id) => document.getElementById(id);
const obj = OBJECTS[v.object];
if (!obj) throw new Error(`breakdown: no object "${v.object}" in the library`);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
// renders use the capture's pixel ratio untouched; a live page caps it so a 3x phone does not draw 4320 px wide
renderer.setPixelRatio(!LIVE ? window.devicePixelRatio : matchMedia("(pointer: coarse)").matches ? 1 : Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(W, H); renderer.setClearColor(0xf6f6f3);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
$("gl").append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;
scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-80, 200, 120); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShadowMaterial({ opacity: 0.12 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -34; floor.receiveShadow = true; scene.add(floor);
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 2000);

// ---- the object, from library data ----
const addShape = (group, s, part) => {
  const geo = s.box ? new THREE.BoxGeometry(...s.box) : new THREE.CylinderGeometry(s.cylinder[0], s.cylinder[0], s.cylinder[1], 24);
  const mat = new THREE.MeshStandardMaterial({ color: s.color, metalness: s.metal ?? 0.1, roughness: s.rough ?? 0.6 });
  const [ox, oy, oz] = s.at || [0, 0, 0], [nx, ny, nz] = (s.repeat && s.repeat.count) || [1, 1, 1], [sx, sy, sz] = (s.repeat && s.repeat.step) || [0, 0, 0];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    const m = new THREE.Mesh(geo, mat); m.position.set(ox + i * sx, oy + j * sy, oz + k * sz);
    if (s.rotate) m.rotation.set(...s.rotate.map((d) => THREE.MathUtils.degToRad(d)));   // degrees about x, y, z
    m.castShadow = m.receiveShadow = true; m.userData.part = part; group.add(m);
  }
};
let moving = 0;
const parts = obj.parts.map((def, index) => {
  const group = new THREE.Group(), part = { def, group, index };
  def.shapes.forEach((s) => addShape(group, s, part));
  group.position.set(...def.at); scene.add(group);
  part.home = new THREE.Vector3(...def.at); part.explode = new THREE.Vector3(...def.explode);
  part.centre = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()).sub(part.home);   // where its leader line points
  part.order = part.explode.lengthSq() ? moving++ : -1;                                               // parts leave one after another
  part.mats = [...new Set(group.children.map((m) => m.material))];
  return part;
});
const meshes = parts.flatMap((p) => p.group.children);

// ---- labels: two fixed columns, joined to their parts by leader lines ----
const NS = "http://www.w3.org/2000/svg";
parts.forEach((p) => {
  p.lab = document.createElement("div"); p.lab.className = "lab"; p.lab.textContent = p.def.label; $("labs").append(p.lab);
  p.line = document.createElementNS(NS, "line"); p.dot = document.createElementNS(NS, "circle"); p.dot.setAttribute("r", 5);
  $("lines").append(p.line, p.dot);
});
$("name").textContent = v.title || ""; $("tag").textContent = v.tagline || ""; $("cap").textContent = obj.caption;

const BUILD_END = 7, ANGLE0 = 24, SWING = 28;
let yaw = 0, hover = null, laidOutFor = null;
const pose = (cam, t) => { const a = THREE.MathUtils.degToRad(ANGLE0 + SWING * inOut(prog(t, 0, 5.6))) + yaw, r = 330 - 30 * easeOut(prog(t, 0, 1.2));
  cam.position.set(Math.sin(a) * r, 190, Math.cos(a) * r); cam.lookAt(0, 8, 0); cam.updateMatrixWorld(); };
const project = (cam, p3) => { const p = p3.clone().project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
// Which column and row each label takes is decided once, from where the parts end up (and again if the viewer
// rotates), so labels do not swap places while the camera drifts.
const finalCam = camera.clone();
function layout() {
  pose(finalCam, BUILD_END);
  const at = parts.map((p) => ({ p, xy: project(finalCam, p.home.clone().add(p.explode).add(p.centre)) })).sort((a, b) => a.xy[0] - b.xy[0]);
  const nLeft = Math.ceil(at.length / 2);
  [at.slice(0, nLeft), at.slice(nLeft)].forEach((col, side) => {
    const rows = col.map((_, k) => (col.length === 1 ? 500 : 270 + k * (520 / (col.length - 1)))), lx = side ? 1138 : 312;
    // try every order of the labels in this column (at most 5! = 120) and keep the one whose leader lines cross
    // least; among those, the one with the shortest lines
    const cross = (a, ay, b, by) => { const d = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      const A = [lx, ay], B = [lx, by]; return d(a, A, b) * d(a, A, B) < 0 && d(b, B, a) * d(b, B, A) < 0; };
    let best = null;
    const tryOrder = (order, left) => {
      if (!left.length) { let score = 0;
        order.forEach((i, r) => { score += Math.abs(col[i].xy[1] - rows[r]);
          order.forEach((j, q) => { if (q > r && cross(col[i].xy, rows[r], col[j].xy, rows[q])) score += 1e5; }); });
        if (!best || score < best.score) best = { score, order: order.slice() };
        return; }
      left.forEach((i, k) => tryOrder(order.concat(i), left.filter((_, m) => m !== k)));
    };
    tryOrder([], col.map((_, i) => i));
    best.order.forEach((i, r) => { col[i].p.side = side; col[i].p.y = rows[r]; });
  });
  parts.forEach((p) => { p.lab.style.top = p.y + "px"; p.lab.style.left = (p.side ? 1150 : 300) + "px";
    p.lab.style.transform = `translate(${p.side ? 0 : -100}%, -50%)`; });
  laidOutFor = yaw;
}

const draw = (t) => {
  if (laidOutFor !== yaw) layout();
  pose(camera, t);
  parts.forEach((p) => {
    const e = p.order < 0 ? 0 : easeOut(prog(t, 1.2 + p.order * 0.16, 2.3 + p.order * 0.16));
    p.group.position.copy(p.home).addScaledVector(p.explode, e);
    const show = easeOut(prog(t, 3.3 + p.index * 0.16, 3.7 + p.index * 0.16));
    const [x, y] = project(camera, p.group.position.clone().add(p.centre));
    const lx = p.side ? 1138 : 312;
    p.lab.style.opacity = show; p.line.style.opacity = p.dot.style.opacity = show;
    p.dot.setAttribute("cx", x); p.dot.setAttribute("cy", y);
    p.line.setAttribute("x1", x); p.line.setAttribute("y1", y);
    p.line.setAttribute("x2", x + (lx - x) * show); p.line.setAttribute("y2", y + (p.y - y) * show);
    // interaction state is layered on top of the frame for time t (never set during a render)
    const on = hover === p;
    p.mats.forEach((m) => m.emissive.set(on ? 0x5b4ee0 : 0x000000).multiplyScalar(on ? 0.45 : 1));
    p.lab.classList.toggle("hl", on); p.line.classList.toggle("hl", on); p.dot.classList.toggle("hl", on);
  });
  const h = easeOut(prog(t, 0, 0.6)); $("head").style.opacity = h; $("head").style.transform = `translateY(${(1 - h) * 15}px)`;
  $("cap").style.opacity = easeOut(prog(t, 0.3, 0.9));
  renderer.render(scene, camera);
};

// ---- live interaction (mount() only wires this up on a live page) ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const live = {
  pick: (ev) => { const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes)[0];
    return hit ? hit.object.userData.part.def.id : null; },
  detail: (id) => { const d = parts.find((p) => p.def.id === id).def; return { title: d.label, text: d.detail }; },
  highlight: (id) => { hover = id == null ? null : parts.find((p) => p.def.id === id); },
  rotate: (dx) => { yaw += dx * 0.006; return yaw; },
};
mount({ el: $("stage"), duration: 8, buildEnd: BUILD_END, draw, live });
