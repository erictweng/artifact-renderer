// Breakdown: a simplified object from the library comes apart and every part is labelled.
// The object is data (objects/<id>.json, put into the page by the build): the storyboard only names it. Labels and
// details come from the library, and the object's own "simplified model" caption is always shown.
// Two levels: the object's systems, and (for a system that has parts of its own) that system opened up.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mount, getSlots, isLive, prog, easeOut, inOut, back as overshoot, tell } from "../../_lib/stage.js";

const LIVE = isLive();
// ?whole=1 (live pages only, opt-in): the object starts assembled, and while it is whole the pointer picks the whole
// object ("object") rather than one of its parts. Used by gesture control; a plain live page is unchanged.
const WHOLE = LIVE && (() => { try { return new URLSearchParams(location.search).get("whole") === "1"; } catch (e) { return false; } })();
// ?overlay=1 (live pages only, opt-in): see-through page for drawing the object over a camera feed. No backdrop, no
// floor, no title/caption/buttons; labels sit in dark pills and the object gets a soft shadow + light rim so it reads
// on any background. Used by gesture control's AR view.
const OVERLAY = LIVE && (() => { try { return new URLSearchParams(location.search).get("overlay") === "1"; } catch (e) { return false; } })();
if (OVERLAY) document.documentElement.classList.add("overlay");
const v = getSlots();
const W = 1440, H = 960;
const $ = (id) => document.getElementById(id);
const data = $("ar-object");
if (!data) throw new Error("breakdown: the page carries no object data");
const obj = JSON.parse(data.textContent);
// Stream mode (the studio): the page starts empty and the object arrives a system at a time while the model is still
// writing it (see "stream" at the end). Renders never use it.
const STREAM = obj.stream === true && LIVE;
if (STREAM) obj.parts = [];

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: OVERLAY });
// renders use the capture's pixel ratio untouched; a live page caps it so a 3x phone does not draw 4320 px wide
renderer.setPixelRatio(!LIVE ? window.devicePixelRatio : matchMedia("(pointer: coarse)").matches ? 1 : Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(W, H); renderer.setClearColor(0xf6f6f3, OVERLAY ? 0 : 1);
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
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
if (OVERLAY) floor.material.opacity = 0;   // kept (other code moves it), just never drawn
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 2000);

// ---- shapes: the whole vocabulary an object file can use ----
// a finish sets how the surface takes light; explicit metal/rough on the shape still win
const FINISH = {
  paint: { metalness: 0.25, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 },
  metal: { metalness: 0.85, roughness: 0.35 }, brushed: { metalness: 0.9, roughness: 0.5 }, chrome: { metalness: 1, roughness: 0.08 },
  glass: { metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.38 }, rubber: { metalness: 0, roughness: 0.95 },
  carbon: { metalness: 0.3, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.2 }, plastic: { metalness: 0, roughness: 0.6 },
};
const std = (s, color = s.color) => {
  const f = FINISH[s.finish] || {}, opacity = s.opacity ?? f.opacity ?? 1;
  return new THREE.MeshPhysicalMaterial({ color, metalness: s.metal ?? f.metalness ?? 0.1, roughness: s.rough ?? f.roughness ?? 0.6,
    clearcoat: f.clearcoat || 0, clearcoatRoughness: f.clearcoatRoughness || 0, transparent: opacity < 1, opacity,
    depthWrite: opacity >= 0.6, side: s.tube || s.wheel || s.lathe ? THREE.DoubleSide : THREE.FrontSide });
};
const ring = (outer, inner, length) => new THREE.LatheGeometry([[inner, -length / 2], [outer, -length / 2], [outer, length / 2], [inner, length / 2], [inner, -length / 2]]
  .map(([x, y]) => new THREE.Vector2(x, y)), 36);
// -> [[geometry, material], ...]; most shapes are one mesh, a wheel is a tyre and a rim
function meshesFor(s) {
  if (s.box) return [[s.round ? new RoundedBoxGeometry(s.box[0], s.box[1], s.box[2], 4, s.round) : new THREE.BoxGeometry(...s.box), std(s)]];
  if (s.cylinder) return [[new THREE.CylinderGeometry(s.cylinder[0], s.cylinder[0], s.cylinder[1], 36), std(s)]];
  if (s.sphere) return [[new THREE.SphereGeometry(s.sphere[0], 36, 24), std(s)]];
  if (s.tube) return [[ring(s.tube[0], s.tube[1], s.tube[2]), std(s)]];                       // hollow, axis up
  if (s.extrude) {                                                                            // side outline in x-y, depth along z
    const sh = new THREE.Shape(s.extrude.points.map(([x, y]) => new THREE.Vector2(x, y))), b = s.extrude.bevel || 0;
    const g = new THREE.ExtrudeGeometry(sh, { depth: s.extrude.depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 12 });
    g.translate(0, 0, -(s.extrude.depth - 2 * b) / 2); g.computeVertexNormals();
    return [[g, std(s)]];
  }
  if (s.lathe) return [[new THREE.LatheGeometry(s.lathe.map(([r, y]) => new THREE.Vector2(r, y)), 48), std(s)]];   // spun around y
  if (s.wedge) {                                                                              // full height at the -x end, down to nothing at +x
    const [w, h, d] = s.wedge, tri = new THREE.Shape();
    tri.moveTo(-w / 2, -h / 2); tri.lineTo(w / 2, -h / 2); tri.lineTo(-w / 2, h / 2); tri.closePath();
    const g = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    return [[g, std(s)]];
  }
  const [r, width] = s.wheel;                                                                 // stands upright, axle along z
  const tyre = ring(r, r * 0.64, width), rim = new THREE.CylinderGeometry(r * 0.64, r * 0.64, width * 0.86, 36);
  tyre.rotateX(Math.PI / 2); rim.rotateX(Math.PI / 2);
  return [[tyre, new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9, side: THREE.DoubleSide })], [rim, std({ ...s, metal: s.metal ?? 0.8, rough: s.rough ?? 0.35 })]];
}
const addShape = (group, s, item) => {
  const made = meshesFor(s);
  const [ox, oy, oz] = s.at || [0, 0, 0], [nx, ny, nz] = (s.repeat && s.repeat.count) || [1, 1, 1], [sx, sy, sz] = (s.repeat && s.repeat.step) || [0, 0, 0];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (const [geo, mat] of made) {
    const m = new THREE.Mesh(geo, mat); m.position.set(ox + i * sx, oy + j * sy, oz + k * sz);
    if (s.rotate) m.rotation.set(...s.rotate.map((d) => THREE.MathUtils.degToRad(d)));   // degrees about x, y, z
    m.castShadow = m.receiveShadow = !mat.transparent; m.userData.item = item; group.add(m);
    // panel lines: thin dark lines along the shape's sharp edges (a child, so they move with it; not pickable)
    if (s.edges) { const l = new THREE.LineSegments(edgesOf(geo), EDGE_MAT); l.raycast = () => {}; m.add(l); }
  }
};
const EDGE_MAT = new THREE.LineBasicMaterial({ color: 0x1a1b1e, transparent: true, opacity: 0.55 });
const edgeCache = new Map();
const edgesOf = (geo) => { if (!edgeCache.has(geo)) edgeCache.set(geo, new THREE.EdgesGeometry(geo, 28)); return edgeCache.get(geo); };

// ---- disintegrate: a part's surface burns away in noisy patches (shader), and its dust drifts off (points) ----
// Both are pure functions of the part's dissolve value d (0..1), so the effect scrubs back and forth with the zoom.
const DIS_GLSL = `uniform float uDis; varying vec3 vDisPos;
float disHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float disNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(disHash(i), disHash(i + vec3(1, 0, 0)), f.x), mix(disHash(i + vec3(0, 1, 0)), disHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(disHash(i + vec3(0, 0, 1)), disHash(i + vec3(1, 0, 1)), f.x), mix(disHash(i + vec3(0, 1, 1)), disHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
function patchDissolve(mat, u) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDis = u;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vDisPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDisPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + DIS_GLSL)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>
        if (uDis > 0.0) { float n = disNoise(vDisPos * 0.07) * 0.7 + disNoise(vDisPos * 0.35) * 0.3;
          if (n < uDis * 1.08) discard;
          if (n < uDis * 1.08 + 0.045) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.13, 0.11, 0.1), 0.9); }`);
  };
  mat.customProgramCacheKey = () => "dissolve";
}
const DUST_VS = `attribute float aAlpha; attribute float aSize; uniform float uPx; varying float vA;
void main() { vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx / -mv.z; gl_Position = projectionMatrix * mv; }`;
const DUST_FS = `varying float vA; uniform vec3 uColor;
void main() { vec2 c = gl_PointCoord - 0.5; if (vA <= 0.0 || dot(c, c) > 0.25) discard; gl_FragColor = vec4(uColor, vA); }`;
// sample points on the part's surface (area-weighted), in the part group's own coordinates
function makeDust(p) {
  p.group.updateMatrixWorld(true);
  const inv = p.group.matrixWorld.clone().invert(), tris = [];
  let total = 0;
  p.group.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry, at = g.attributes.position, idx = g.index, rel = inv.clone().multiply(m.matrixWorld), n = idx ? idx.count : at.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, idx ? idx.getX(i + k) : i + k).applyMatrix4(rel));
      const area = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).length() / 2;
      if (area > 0) { total += area; tris.push({ v, upTo: total }); }
    }
  });
  if (!tris.length) return null;
  const N = Math.min(1400, Math.max(260, Math.round(Math.sqrt(total) * 22)));
  const base = new Float32Array(N * 3), dir = new Float32Array(N * 3), th = new Float32Array(N), box = new THREE.Box3();
  for (let i = 0; i < N; i++) {
    const r = Math.random() * total; let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid].upTo < r) lo = mid + 1; else hi = mid; }
    let a = Math.random(), b = Math.random(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const [p0, p1, p2] = tris[lo].v, q = p0.clone().addScaledVector(p1.clone().sub(p0), a).addScaledVector(p2.clone().sub(p0), b);
    base.set([q.x, q.y, q.z], i * 3); box.expandByPoint(q);
    const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    dir.set([d.x, d.y, d.z], i * 3); th[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(N), 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(Float32Array.from({ length: N }, () => 0.6 + Math.random() * 0.9), 1));
  // uPx: ~1.8 scene units per grain × 1791 px per unit at distance 1 (960 px tall, 30° field of view)
  const mat = new THREE.ShaderMaterial({ vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false,
    uniforms: { uPx: { value: 3200 * renderer.getPixelRatio() * fit }, uColor: { value: new THREE.Color(0x3a332d) } } });
  const pts = new THREE.Points(geo, mat); pts.raycast = () => {}; pts.frustumCulled = false; p.group.add(pts);
  return { pts, base, dir, th, N, travel: Math.max(8, box.getSize(new THREE.Vector3()).length() * 1.1) };
}
const WIND = new THREE.Vector3(1, 0.45, -0.35).normalize();
function applyDissolve(p, d) {
  if (p.dis.value === d) return;
  p.dis.value = d;
  if (d > 0 && !p.dust) p.dust = makeDust(p);
  p.group.traverse((o) => { if (o.isMesh) o.castShadow = d < 0.5; if (o.isLineSegments) o.visible = d < 0.12; });
  const s = p.dust; if (!s) return;
  const pos = s.pts.geometry.attributes.position, al = s.pts.geometry.attributes.aAlpha;
  for (let i = 0; i < s.N; i++) {
    // a grain leaves when the surface around it has burnt away, then blows downwind and fades
    const q = Math.min(1, Math.max(0, (d * 1.3 - s.th[i] * 0.9) / 0.4));
    const go = q * s.travel, curl = Math.sin(q * 3 + s.th[i] * 9) * 0.15 * go;
    for (let k = 0; k < 3; k++) pos.array[i * 3 + k] = s.base[i * 3 + k] + (WIND.getComponent(k) + s.dir[i * 3 + k] * 0.55) * go + (k === 1 ? curl : 0);
    al.array[i] = q > 0 && q < 1 ? Math.min(1, q * 8) * (1 - q) : 0;
  }
  pos.needsUpdate = true; al.needsUpdate = true;
}

// ---- one view: the whole object (its systems), or one system opened into its parts ----
const NS = "http://www.w3.org/2000/svg";
const FIT_ACROSS = 182, FIT_UP = 152;   // the room between the label columns and between title and caption, in scene units
let settle = null;   // stream mode: a glide from one framing to the next
let view = null, root = null, items = [], meshes = [], fit = 1, floorFar = 0, floorNear = 0, near = 1, nearAt = new THREE.Vector3(0, 8, 0);
// root → spin → inner → the parts. `spin` turns the object about its own middle (brush to spin, Eric 2026-12-16):
// spin sits at the pivot and inner undoes that offset, so a turn of `spin` rotates every part around the pivot.
let spin = null, inner = null, pivotWhole = new THREE.Vector3(), pivotApart = new THREE.Vector3();
const objQ = new THREE.Quaternion();          // the object's own turn (identity = as built)
const toWorld = (local) => { inner.updateWorldMatrix(true, false); return inner.localToWorld(local.clone()); };

function build(viewId) {
  view = viewId || null;
  const system = view ? obj.parts.find((p) => p.id === view) : null;
  root = new THREE.Group(); scene.add(root);
  spin = new THREE.Group(); inner = new THREE.Group(); root.add(spin); spin.add(inner); spin.quaternion.copy(objQ);
  let moving = 0;
  const all = new THREE.Box3(), whole = new THREE.Box3();
  items = (system ? system.parts : obj.parts).map((def, index) => {
    const group = new THREE.Group(), item = { def, group, index };
    // a system is drawn from the parts inside it
    if (def.parts) def.parts.forEach((c) => { const g = new THREE.Group(); g.position.set(...c.at); c.shapes.forEach((s) => addShape(g, s, item)); group.add(g); });
    else def.shapes.forEach((s) => addShape(group, s, item));
    group.position.set(...def.at); inner.add(group);
    item.home = new THREE.Vector3(...def.at); item.explode = new THREE.Vector3(...def.explode);
    const box = new THREE.Box3().setFromObject(group);
    // where its leader line points: the middle of the part, or, when that is empty space (wheels, nozzles spread
    // around a car), the middle of the piece nearest to it
    const mid0 = box.getCenter(new THREE.Vector3());
    let aim = mid0, gap = Infinity;
    group.children.forEach((m) => { if (!m.isMesh) return; const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
      if (c.distanceTo(mid0) < gap) { gap = c.distanceTo(mid0); aim = c; } });
    if (box.containsPoint(aim) && gap > 0.25 * box.getSize(new THREE.Vector3()).length()) item.centre = aim.sub(item.home);
    else item.centre = mid0.sub(item.home);
    all.union(box).union(box.clone().translate(item.explode)); whole.union(box);
    item.order = item.explode.lengthSq() ? moving++ : -1;                                             // parts leave one after another
    item.mats = new Set(); group.traverse((m) => { if (m.isMesh) item.mats.add(m.material); });
    item.dis = { value: 0 }; item.dust = null; if (LIVE) item.mats.forEach((m) => patchDissolve(m, item.dis));
    item.lab = document.createElement("div"); item.lab.className = "lab"; item.lab.textContent = def.label; $("labs").append(item.lab);
    item.line = document.createElementNS(NS, "line"); item.dot = document.createElementNS(NS, "circle"); item.dot.setAttribute("r", 5);
    $("lines").append(item.line, item.dot);
    return item;
  });
  meshes = []; root.traverse((m) => { if (m.isMesh) meshes.push(m); });
  $("name").textContent = STREAM ? obj.name || "" : v.title || "";
  $("tag").textContent = system ? `${system.label} · inside the ${obj.name}` : v.tagline || "";
  $("cap").textContent = obj.caption || "";
  $("back").hidden = !(LIVE && view);
  $("whole").hidden = !(LIVE && items.length > 1);
  if (!items.length) return;   // a stream that has not sent its first system yet
  // Objects come in any size and unit. Scale and centre the view so that, fully apart, it fills the same room.
  const size = all.getSize(new THREE.Vector3()), mid = all.getCenter(new THREE.Vector3()), across = Math.hypot(size.x, size.z);
  fit = Math.min(FIT_ACROSS / across, FIT_UP / (0.85 * size.y + 0.53 * across));
  root.scale.setScalar(fit); root.position.set(-mid.x * fit, 12 - mid.y * fit, -mid.z * fit);
  pivotApart.copy(mid); pivotWhole.copy(whole.getCenter(new THREE.Vector3())); setPivot(pivotApart);
  // Before it comes apart the camera sits closer, so the whole object fills the frame (then pulls back as it opens).
  const wsize = whole.getSize(new THREE.Vector3()), wacross = Math.hypot(wsize.x, wsize.z);
  near = THREE.MathUtils.clamp(Math.max(wacross / across, (0.85 * wsize.y + 0.53 * wacross) / (0.85 * size.y + 0.53 * across)) * 1.15, 0.45, 1);
  nearAt = toWorld(whole.getCenter(new THREE.Vector3()));
  floorFar = 12 - (size.y / 2) * fit - 14; floorNear = toWorld(whole.min.clone()).y - 2; floor.position.y = floorFar;
}
// keep the pivot at the middle of what's on screen (the whole object, or the spread-out parts), without moving anything
function setPivot(p) {
  if (!spin) return;
  spin.position.copy(p); inner.position.copy(p).negate(); spin.quaternion.copy(objQ);
}
function dispose() {
  scene.remove(root);
  root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  edgeCache.clear();
  $("labs").replaceChildren(); $("lines").replaceChildren();
}
build(v.focus);

const BUILD_END = 7, ANGLE0 = 24, SWING = 28;
let yaw = 0, hover = null, laidOutFor = null;
// pitch / roll (live pages, by message): the camera also tips up/down around the object and rolls about its view
// axis, so the object can be turned to any angle. yaw > 0 = the object turns clockwise seen from above (its front
// moves left); pitch > 0 = seen more from above (its front tips down); roll > 0 = it rolls clockwise on screen.
let pitch = 0, roll = 0;
const poseKey = () => `${yaw.toFixed(4)},${pitch.toFixed(4)},${roll.toFixed(4)},${objQ.x.toFixed(4)},${objQ.y.toFixed(4)},${objQ.z.toFixed(4)}`;
// together (0 apart .. 1 assembled, live pages only): the pieces go back home and the camera closes in on the whole
let together = 0, resetTogether = () => {};
// zoom (live pages only, by message): 1..3, the camera moves in toward an anchor (a part, or the whole object) and
// keeps its angle. `zoomNow` eases toward `zoomTo` so a stream of pinch values reads as one smooth move.
let zoomNow = 1, zoomTo = 1, zoomAt = null, resetZoom = () => {};
// Zooming into ONE part (anchor = a part id) disintegrates the others into drifting dust, tied to the zoom: they are
// fully gone by 1.5× and rebuild as you zoom back out (Eric, 2026-12-16: "like Avengers: Endgame"). `disNow` eases
// toward its target so a sudden change (a new anchor while zoomed) still crumbles instead of blinking.
let zoomPart = null, disNow = 0;
const DIS_FULL = 1.5;
const disTarget = () => (zoomPart && byId(zoomPart) ? Math.min(1, Math.max(0, (zoomNow - 1) / (DIS_FULL - 1))) : 0);
const zoomCam = (cam, at) => {
  if (zoomNow <= 1.0005 || !zoomAt) return;
  const aim = at.clone().lerp(zoomAt, 1 - 1 / zoomNow);
  cam.position.sub(at).multiplyScalar(1 / zoomNow).add(aim); cam.lookAt(aim); cam.updateMatrixWorld(); };
const pose = (cam, t, tg = 0) => { const a = THREE.MathUtils.degToRad(ANGLE0 + SWING * inOut(prog(t, 0, 5.6))) + yaw, back = inOut(prog(t, 0.9, 2.6)) * (1 - tg);
  const k = near + (1 - near) * back, r = (330 - 30 * easeOut(prog(t, 0, 1.2))) * k, at = nearAt.clone().lerp(new THREE.Vector3(0, 8, 0), back);
  cam.position.set(at.x + Math.sin(a) * r, at.y - 8 + 190 * k * (0.4 + 0.6 * back), at.z + Math.cos(a) * r);
  if (pitch) {   // tip: the same distance and heading, a different height angle (kept short of straight above/below)
    const off = cam.position.clone().sub(at), R = off.length(), e = Math.min(1.4, Math.max(-1.4, Math.atan2(off.y, Math.hypot(off.x, off.z)) + pitch));
    cam.position.set(at.x + Math.sin(a) * Math.cos(e) * R, at.y + Math.sin(e) * R, at.z + Math.cos(a) * Math.cos(e) * R);
  }
  cam.lookAt(at); cam.updateMatrixWorld(); if (cam === camera) zoomCam(cam, at);
  if (roll) { cam.rotateZ(roll); cam.updateMatrixWorld(); }   // (screen y points down, so this turns the picture clockwise)
  return back; };   // the camera also sits lower while the object is whole
const project = (cam, p3) => { const p = p3.clone().project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]; };
// Which column and row each label takes is decided once, from where the parts end up (and again if the viewer
// rotates), so labels do not swap places while the camera drifts.
const finalCam = camera.clone();
function layout() {
  pose(finalCam, BUILD_END);
  const at = items.map((p) => ({ p, xy: project(finalCam, toWorld(p.home.clone().add(p.explode).add(p.centre))) })).sort((a, b) => a.xy[0] - b.xy[0]);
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
  items.forEach((p) => { p.lab.style.top = p.y + "px"; p.lab.style.left = (p.side ? 1150 : 300) + "px";
    p.lab.style.transform = `translate(${p.side ? 0 : -100}%, -50%)`; });
  laidOutFor = poseKey();
}

const draw = (t) => {
  if (laidOutFor !== poseKey()) layout();
  const tg = inOut(together); let spread = 0;
  if (spin) { spin.quaternion.copy(objQ); setPivot(pivotWhole.clone().lerp(pivotApart, 1 - tg)); }
  const back = pose(camera, t, tg); floor.position.y = floorNear + (floorFar - floorNear) * back;   // the floor stays under the whole object
  items.forEach((p) => {
    const e = p.order < 0 ? 0 : easeOut(prog(t, 1.2 + p.order * 0.16, 2.3 + p.order * 0.16));
    p.group.position.copy(p.home).addScaledVector(p.explode, e * (1 - tg));
    spread = Math.max(spread, e * (1 - tg));
    if (p.born) p.group.scale.setScalar(Math.max(0.001, overshoot(prog(performance.now() - p.born, 0, 520))));   // a streamed system pops in
    // disintegrating: every part but the one zoomed into (and never while it is whole)
    const dis = zoomPart && p.def.id !== zoomPart ? disNow * (1 - tg) : 0;
    applyDissolve(p, dis);
    const show = easeOut(prog(t, 3.3 + p.index * 0.16, 3.7 + p.index * 0.16)) * (1 - tg) * (1 - dis);   // labels step aside when it is whole
    const [x, y] = project(camera, toWorld(p.group.position.clone().add(p.centre)));
    const lx = p.side ? 1138 : 312;
    p.lab.style.opacity = show; p.line.style.opacity = p.dot.style.opacity = show;
    p.dot.setAttribute("cx", x); p.dot.setAttribute("cy", y);
    p.line.setAttribute("x1", x); p.line.setAttribute("y1", y);
    p.line.setAttribute("x2", x + (lx - x) * show); p.line.setAttribute("y2", y + (p.y - y) * show);
    // interaction state is layered on top of the frame for time t (never set during a render)
    const on = hover === p || hover === "object";
    p.mats.forEach((m) => m.emissive.set(on ? 0x5b4ee0 : 0x000000).multiplyScalar(on ? 0.45 : 1));
    p.lab.classList.toggle("hl", on); p.line.classList.toggle("hl", on); p.dot.classList.toggle("hl", on);
  });
  if (LIVE) document.documentElement.dataset.spread = spread.toFixed(3).replace(/\.?0+$/, "") || "0";   // read by the tests
  if (LIVE) document.documentElement.dataset.dissolve = disNow.toFixed(2);
  const h = easeOut(prog(t, 0, 0.6)); $("head").style.opacity = h; $("head").style.transform = `translateY(${(1 - h) * 15}px)`;
  $("cap").style.opacity = easeOut(prog(t, 0.3, 0.9));
  renderer.render(scene, camera);
};

// ---- live interaction (mount() only wires this up on a live page) ----
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const byId = (id) => items.find((p) => p.def.id === id);
const live = {
  pick: (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest("[data-ar-back], [data-ar-button]")) return null;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes.filter((m) => !(m.userData.item.dis && m.userData.item.dis.value > 0.5)))[0];   // dust can't be touched
    if (hit && WHOLE && together >= 0.999) return "object";
    return hit ? hit.object.userData.item.def.id : null; },
  detail: (id) => { if (id === "object") return { title: obj.name || v.title || "", text: obj.caption || "" };
    const d = byId(id).def;
    return { title: d.label, text: d.detail + (d.parts ? ` Click it, or tap it again, to open its ${d.parts.length} parts.` : "") }; },
  highlight: (id) => { hover = id == null ? null : id === "object" ? "object" : byId(id) || null; },
  // is this spot inside the object's footprint on screen (the 2D box around every piece where it is drawn now)?
  within: (ev) => {
    const r = renderer.domElement.getBoundingClientRect(), b = new THREE.Box3().setFromObject(root);
    if (b.isEmpty()) return false;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const cx of [b.min.x, b.max.x]) for (const cy of [b.min.y, b.max.y]) for (const cz of [b.min.z, b.max.z]) {
      const p = new THREE.Vector3(cx, cy, cz).project(camera);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    const nx = ((ev.clientX - r.left) / r.width) * 2 - 1, ny = -(((ev.clientY - r.top) / r.height) * 2 - 1);
    return nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1; },
  rotate: (dx) => { yaw += dx * 0.006; return yaw; },
  turn: (rad) => { yaw += rad; document.documentElement.dataset.yaw = yaw.toFixed(3); return yaw; },
  // fine turn on any axis (radians, added): see pitch / roll above
  tilt: (dy, dp, dr) => {
    yaw += dy; pitch = Math.min(1.3, Math.max(-1.3, pitch + dp)); roll += dr;
    const d = document.documentElement.dataset; d.yaw = yaw.toFixed(3); d.pitch = pitch.toFixed(3); d.roll = roll.toFixed(3);
    return { yaw, pitch, roll }; },
  // step into a system that has parts of its own, or (null) back out to the whole object
  open: (id) => {
    if (id == null ? !view : view || !byId(id) || !byId(id).def.parts) return false;
    dispose(); build(id); hover = null; laidOutFor = null; resetZoom();
    return true; },
};
// Self-check (read by the render before anything is rendered): how much of each part can be seen in the finished
// frame. Each part is drawn in its own flat colour into a small offscreen image, once with everything and once on
// its own; seen = its pixels with everything / its pixels alone. A part mostly hidden cannot be read or hovered, so
// the render warns and names the part that hides it: the fix is "move one of these two", not a guess.
function screenReport() {
  const cam = camera.clone(); pose(cam, BUILD_END);
  const W2 = 360, H2 = 240, rt = new THREE.WebGLRenderTarget(W2, H2), px = new Uint8Array(W2 * H2 * 4);
  const flat = items.map((_, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color((k + 1) * 20 / 255, 0x40 / 255, 0x80 / 255) }));
  const saved = [];
  root.traverse((o) => { if (o.isMesh) { saved.push([o, o.material, o.visible]); o.material = flat[o.userData.item.index]; } if (o.isLineSegments) saved.push([o, o.material, o.visible]); });
  root.traverse((o) => { if (o.isLineSegments) o.visible = false; });
  const floorWas = floor.visible, bg = scene.background, env = scene.environment; floor.visible = false; scene.background = null;
  items.forEach((p) => p.group.position.copy(p.home).add(p.explode));
  const count = (show) => {
    items.forEach((p, k) => { p.group.visible = show(k); });
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, W2, H2, px); renderer.setRenderTarget(null);
    const n = items.map(() => 0);
    for (let q = 0; q < px.length; q += 4) if (px[q + 3] > 0) { const k = Math.round(px[q] / 20) - 1; if (k >= 0 && k < n.length && Math.abs(px[q + 1] - 0x40) < 3) n[k] += 1; }
    return n;
  };
  const together = count(() => true), out = [];
  items.forEach((p, k) => {
    const alone = count((m) => m === k)[k];
    if (alone < 4) return;   // too small to judge at this size
    const seen = together[k] / alone;
    if (seen < 0.35) {
      // who hides it: the part whose pixels sit where this part would be
      const mine = new Set(); count((m) => m === k); for (let q = 0; q < px.length; q += 4) if (px[q + 3] > 0) mine.add(q);
      count(() => true); const by = items.map(() => 0); mine.forEach((q) => { const c = Math.round(px[q] / 20) - 1; if (c >= 0 && c !== k && c < by.length) by[c] += 1; });
      const front = items[by.indexOf(Math.max(...by))];
      out.push({ severity: "warning", code: "part_hidden", message: `"${p.def.label}" is only ${Math.round(seen * 100)}% visible when apart; "${front ? front.def.label : "another part"}" hides it. Change one of their \`explode\` directions.` });
    }
  });
  items.forEach((p) => { p.group.visible = true; });
  saved.forEach(([o, m, vis]) => { o.material = m; o.visible = vis; });
  floor.visible = floorWas; scene.background = bg; scene.environment = env; rt.dispose(); flat.forEach((m) => m.dispose());
  return out;
}
const stage = mount({ el: $("stage"), duration: 8, buildEnd: BUILD_END, draw, live });

// ---- "Put it together": every piece glides home into one model; pressed again, it comes apart ----
if (LIVE) {
  let to = 0, from = 0, t0 = 0, moving = false;
  const MS = 900, btn = $("whole");
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / MS);
    together = from + (to - from) * k; stage.redraw();
    if (k < 1) requestAnimationFrame(step);
    else { moving = false; document.documentElement.dataset.together = String(to); tell({ type: "together", value: to }); }
  };
  const set = (v) => {
    to = v ? 1 : 0; from = together; t0 = performance.now();
    btn.textContent = v ? "Take it apart" : "Put it together";
    document.documentElement.dataset.together = "moving";
    if (!moving) { moving = true; requestAnimationFrame(step); }
  };
  // the clip stops on its finished frame first, so what moves is the button's doing, not the clip restarting
  btn.addEventListener("click", () => { if (!STREAM) tell({ type: "park" }); set(to === 0); });
  // a new view (a system opened, or back out) starts apart again
  const reset = () => { to = from = together = 0; btn.textContent = "Put it together"; document.documentElement.dataset.together = "0"; };
  resetTogether = reset;
  const open0 = live.open; live.open = (id) => { const ok = open0(id); if (ok) reset(); return ok; };
  live.setTogether = (v) => { if ((v ? 1 : 0) !== to || moving) set(v); };
  // zoom: the anchor is fixed when a zoom starts (from 1x), so the camera does not wander while the pieces move
  // eased over a fixed time (not per frame), so it lands on time even when frames are slow
  const ZMS = 220; let zooming = false, zFrom = 1, zT0 = 0, zLast = 0, atFrom = null, atTo = null;
  const zstep = () => {
    const now = performance.now(), k = Math.min(1, (now - zT0) / ZMS), dt = Math.min(100, now - (zLast || now)); zLast = now;
    zoomNow = k >= 1 ? zoomTo : zFrom + (zoomTo - zFrom) * easeOut(k);
    if (atTo) { zoomAt = atFrom.clone().lerp(atTo, easeOut(k)); if (k >= 1) atTo = null; }   // a new anchor while zoomed: glide
    const want = disTarget(); disNow += (want - disNow) * (1 - Math.exp(-dt / 140)); if (Math.abs(want - disNow) < 0.002) disNow = want;
    stage.redraw(); document.documentElement.dataset.zoom = zoomNow.toFixed(2);
    if (k < 1 || disNow !== disTarget()) requestAnimationFrame(zstep);
    else { zooming = false; zLast = 0; if (zoomNow === 1) { zoomAt = null; zoomPart = null; } }
  };
  live.zoom = (factor, anchor) => {
    const z = Math.min(3, Math.max(1, Number(factor) || 1));
    const it = anchor && anchor !== "object" ? byId(anchor) : null, part = it ? it.def.id : null;
    const target = () => (it ? toWorld(it.group.position.clone().add(it.centre)) : new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3()));
    if (z > 1 && (zoomNow <= 1.0005 || !zoomAt)) { zoomAt = target(); zoomPart = part; }
    else if (z > 1 && part !== zoomPart) { atFrom = zoomAt.clone(); atTo = target(); zoomPart = part; }
    zFrom = zoomNow; zT0 = performance.now(); zoomTo = z; if (!STREAM) tell({ type: "park" });
    if (!zooming) { zooming = true; requestAnimationFrame(zstep); }
    return z; };
  // turning the object itself, about its middle, around the SCREEN's axes: yaw > 0 = its front moves right, pitch > 0
  // = its front moves down (the surface follows the hand). Brush = a direct turn; fling = keep turning at a speed
  // (rad/s), slowed by friction. Nothing is clamped: you can turn it to see every side, top and bottom included.
  const SPIN_TAU = 900, SPIN_MAX = 12, wv = { yaw: 0, pitch: 0 }; let spinLast = 0, spinning = false, spun = 0;
  const axes = () => { const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion), right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); return { up, right }; };
  const turnObj = (dy, dp) => {
    const { up, right } = axes();
    objQ.premultiply(new THREE.Quaternion().setFromAxisAngle(up, dy)).premultiply(new THREE.Quaternion().setFromAxisAngle(right, dp)).normalize();
    spun += -dy; const d = document.documentElement.dataset; d.spun = spun.toFixed(3); d.turn = (2 * Math.acos(Math.min(1, Math.abs(objQ.w)))).toFixed(3);
  };
  const showSpin = () => { document.documentElement.dataset.spin = (Math.abs(wv.yaw) >= Math.abs(wv.pitch) ? -wv.yaw : wv.pitch).toFixed(2); };
  const spinStep = () => {
    const now = performance.now(), dt = Math.min(50, now - spinLast); spinLast = now;
    turnObj(wv.yaw * dt / 1000, wv.pitch * dt / 1000);
    const f = Math.exp(-dt / SPIN_TAU); wv.yaw *= f; wv.pitch *= f; showSpin();
    stage.redraw();
    if (Math.hypot(wv.yaw, wv.pitch) > 0.05) requestAnimationFrame(spinStep);
    else { wv.yaw = wv.pitch = 0; spinning = false; document.documentElement.dataset.spin = "0.00"; tell({ type: "rotate", value: yaw }); }
  };
  const clampV = (v) => Math.min(SPIN_MAX, Math.max(-SPIN_MAX, v));
  live.fling = (vy, vp) => {
    wv.yaw = clampV(wv.yaw + (Number(vy) || 0)); wv.pitch = clampV(wv.pitch + (Number(vp) || 0)); showSpin();
    if (!spinning) { spinning = true; spinLast = performance.now(); requestAnimationFrame(spinStep); }
    return { ...wv }; };
  // the old wave message: speed > 0 = clockwise seen from above (the front moves LEFT)
  live.spin = (speed) => live.fling(-(Number(speed) || 0), 0).yaw * -1;
  live.brush = (dy, dp) => { wv.yaw = wv.pitch = 0; turnObj(Number(dy) || 0, Number(dp) || 0); stage.redraw(); return objQ.toArray(); };
  // a palm held up while it spins: brake to a stop over ~0.25 s (keeps the angle it reached)
  live.stopSpin = () => { if (!spinning) return 0; const v0 = { ...wv }, t0 = performance.now();
    const brake = () => { if (!spinning) return; const k = Math.min(1, (performance.now() - t0) / 250), f = (1 - k) * (1 - k);
      wv.yaw = v0.yaw * f; wv.pitch = v0.pitch * f; if (k < 1) requestAnimationFrame(brake); else wv.yaw = wv.pitch = 0; };
    requestAnimationFrame(brake); return 0; };
  // back to the starting angle (the shortest way round), and any spin stops
  live.resetPose = () => {
    wv.yaw = wv.pitch = 0; const from = { y: Math.atan2(Math.sin(yaw), Math.cos(yaw)), p: pitch, r: Math.atan2(Math.sin(roll), Math.cos(roll)), q: objQ.clone() }, t0 = performance.now();
    const step = () => { const k = easeOut(Math.min(1, (performance.now() - t0) / 450));
      yaw = from.y * (1 - k); pitch = from.p * (1 - k); roll = from.r * (1 - k); objQ.slerpQuaternions(from.q, new THREE.Quaternion(), k);
      if (k >= 1) { spun = 0; document.documentElement.dataset.spun = "0.000"; document.documentElement.dataset.turn = "0.000"; }
      const d = document.documentElement.dataset; d.yaw = yaw.toFixed(3); d.pitch = pitch.toFixed(3); d.roll = roll.toFixed(3);
      stage.redraw(); if (k < 1) requestAnimationFrame(step); else tell({ type: "rotate", value: yaw }); };
    requestAnimationFrame(step); return 0; };
  // test hook: where a part's centre is drawn now (stage px), to check which way a turn goes
  window.__arPivot = () => { spin.updateWorldMatrix(true, false); const p = spin.getWorldPosition(new THREE.Vector3());
    return { p: p.toArray(), r: items.map((it) => toWorld(it.group.position.clone().add(it.centre)).distanceTo(p)) }; };
  window.__arWhere = () => items.map((it) => { const w = toWorld(it.group.position.clone().add(it.centre));
    return { id: it.def.id, xy: project(camera, w), depth: w.distanceTo(camera.position) }; });
  resetZoom = () => { zoomNow = zoomTo = 1; zoomAt = null; zoomPart = null; disNow = 0; atTo = null; document.documentElement.dataset.zoom = "1.00"; };
  document.documentElement.dataset.zoom = "1.00";
  if (WHOLE) { to = from = together = 1; btn.textContent = "Take it apart"; }
  document.documentElement.dataset.together = String(to);
}
window.AR_PROBLEMS = screenReport();

// ---- stream mode: the studio page posts the object a piece at a time ----
//   {type: "header", name, caption}   {type: "part", part}   {type: "done", object}   {type: "reset"}
// The view holds the finished frame (apart, labelled); a new system pops in and the framing glides to fit it.
if (STREAM) {
  let animating = 0;
  const tick = () => {
    const now = performance.now();
    if (settle) {
      const k = easeOut(Math.min(1, (now - settle.t0) / 450));
      fit = settle.from.fit + (settle.to.fit - settle.from.fit) * k;
      root.scale.setScalar(fit); root.position.lerpVectors(settle.from.pos, settle.to.pos, k);
      laidOutFor = null;
      if (k >= 1) settle = null;
    }
    window.setT(8);
    if (now < animating || settle) requestAnimationFrame(tick); else running = false;
  };
  let running = false;
  const kick = (ms) => { animating = Math.max(animating, performance.now() + ms); if (!running) { running = true; requestAnimationFrame(tick); } };
  // each new system changes the size of the whole: glide from the framing on screen to the new one
  const rebuild = (born) => {
    const had = items.length ? { fit, pos: root.position.clone() } : null;
    dispose(); build(view); laidOutFor = null;
    if (had && items.length) {
      settle = { from: had, to: { fit, pos: root.position.clone() }, t0: performance.now() };
      fit = had.fit; root.scale.setScalar(fit); root.position.copy(had.pos);
    } else settle = null;
    if (born) { const it = items.find((p) => p.def.id === born); if (it) it.born = performance.now(); }
    kick(600);
  };
  window.addEventListener("message", (ev) => {
    const m = ev.data; if (!m || m.source !== "ar-studio") return;
    if (m.type === "reset") { obj.parts = []; obj.name = ""; obj.caption = ""; view = null; resetTogether(); rebuild(); }
    else if (m.type === "header") { obj.name = m.name || ""; obj.caption = m.caption || ""; rebuild(); }
    else if (m.type === "part" && m.part && !obj.parts.some((p) => p.id === m.part.id)) { obj.parts.push(m.part); rebuild(m.part.id); }
    else if (m.type === "done" && m.object) { Object.assign(obj, m.object); view = null; rebuild(); }
  });
  window.setT(8);
  parent.postMessage({ source: "ar-format", type: "stream-ready" }, "*");
}
