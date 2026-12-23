/* 00 prologue character: a rigged human (three.js example model "Michelle", Mixamo rig) rendered as
   a translucent, rim-lit body. Her skeleton is posed procedurally from the scene's progress (0..1): she lifts the
   glass, tilts it and drinks, and H2O molecules flow from the glass into the mouth, down the throat
   and into the body. waters-machine.js drives it through window.watersDrink3D.set(s). */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => x * x * (3 - 2 * x);

let renderer = null;
let scene = null;
let camera = null;
let host = null;
let ready = false;
let loading = false;
let S = 0;
let rig = null;
let glass = null;
let mols = null;
let coreLight = null;
let coreGlow = null;
let bodyMat = null;
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

function bodyMaterial() {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color("#132a63"),
    roughness: 0.38,
    metalness: 0.15,
    transparent: true,
    opacity: 0.82,
  });
  m.userData.head = new THREE.Matrix4();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = { value: 1 };
    sh.uniforms.uHead = { value: m.userData.head };
    m.userData.sh = sh;
    sh.vertexShader = sh.vertexShader
      .replace("void main() {", "varying vec3 vWPos;\nvoid main() {")
      .replace("#include <project_vertex>", "#include <project_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "void main() {",
        `uniform float uFade;
        uniform mat4 uHead;
        varying vec3 vWPos;
        void main() {
          vec3 hp = (uHead * vec4(vWPos, 1.0)).xyz;
          if (length(hp) > 1.0 && hp.y > -0.9) discard;`
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
        gl_FragColor.rgb += vec3(0.32, 0.78, 1.0) * fr * 1.05;
        gl_FragColor.a = clamp(max(gl_FragColor.a * 0.55, fr * 0.95), 0.0, 1.0) * uFade;`
      );
  };
  return m;
}

function buildGlass(H) {
  const r = H * 0.032;
  const h = H * 0.082;
  const prof = [
    [0, 0], [r * 0.82, 0], [r * 0.86, h * 0.04], [r, h], [r * 0.94, h], [r * 0.8, h * 0.07], [0, h * 0.07],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const shell = new THREE.Mesh(
    new THREE.LatheGeometry(prof, 48),
    new THREE.MeshPhysicalMaterial({
      color: "#dff4ff", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.26,
      side: THREE.DoubleSide, depthWrite: false, clearcoat: 1, specularIntensity: 1,
    })
  );
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.97, r * 0.025, 8, 48),
    new THREE.MeshBasicMaterial({ color: "#e8f7ff", transparent: true, opacity: 0.7 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = h;
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: "#3fb8ff", emissive: "#0b4f8a", emissiveIntensity: 0.6, roughness: 0.08, transparent: true, opacity: 0.62,
    clippingPlanes: [plane], side: THREE.DoubleSide, depthWrite: false,
  });
  const wprof = [[0, h * 0.075], [r * 0.79, h * 0.075], [r * 0.92, h * 0.97], [0, h * 0.97]].map(
    ([x, y]) => new THREE.Vector2(x, y)
  );
  const water = new THREE.Mesh(new THREE.LatheGeometry(wprof, 48), waterMat);
  const g = new THREE.Group();
  g.add(water, shell, rim);
  g.userData = { r, h, plane, water };
  return g;
}

function buildMolecules(H, n) {
  const oR = H * 0.0031;
  const o = new THREE.InstancedMesh(
    new THREE.SphereGeometry(oR, 14, 10),
    new THREE.MeshBasicMaterial({ color: "#3cc8ff", transparent: true, depthTest: false, toneMapped: false }),
    n
  );
  const hy = new THREE.InstancedMesh(
    new THREE.SphereGeometry(oR * 0.6, 10, 8),
    new THREE.MeshBasicMaterial({ color: "#e4f5ff", transparent: true, depthTest: false, toneMapped: false }),
    n * 2
  );
  const halo = new THREE.InstancedMesh(
    new THREE.SphereGeometry(oR * 2.6, 12, 8),
    new THREE.MeshBasicMaterial({ color: "#2f9bff", transparent: true, opacity: 0.14, toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }),
    n
  );
  [o, hy, halo].forEach((m) => {
    m.renderOrder = 10;
    m.frustumCulled = false;
  });
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const list = Array.from({ length: n }, () => ({
    u: rnd(), ph: rnd() * Math.PI * 2, spin: (rnd() - 0.5) * 2, ax: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
    gx: (rnd() - 0.5) * 1.4, gz: (rnd() - 0.5) * 1.4, gy: rnd(), cx: rnd() - 0.5, cy: rnd() - 0.5, cz: rnd() - 0.5,
  }));
  const drops = new THREE.InstancedMesh(
    new THREE.SphereGeometry(oR * 1.5, 16, 12),
    new THREE.MeshPhysicalMaterial({ color: "#bfe9ff", emissive: "#1d78c8", emissiveIntensity: 0.5, roughness: 0.02, transparent: true, opacity: 0.75, clearcoat: 1 }),
    12
  );
  drops.renderOrder = 8;
  drops.frustumCulled = false;
  return { o, hy, halo, list, oR, drops };
}

function aim(bone, childPos, target) {
  bone.updateWorldMatrix(true, false);
  const bp = bone.getWorldPosition(new THREE.Vector3());
  const cur = childPos.clone().sub(bp).normalize();
  const des = target.clone().sub(bp).normalize();
  const dq = new THREE.Quaternion().setFromUnitVectors(cur, des);
  const wq = bone.getWorldQuaternion(new THREE.Quaternion());
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(pq.invert().multiply(dq.multiply(wq)));
  bone.updateWorldMatrix(false, true);
}

function rotWorld(bone, axis, ang) {
  bone.updateWorldMatrix(true, false);
  const wq = bone.getWorldQuaternion(new THREE.Quaternion());
  const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const q = new THREE.Quaternion().setFromAxisAngle(axis, ang).multiply(wq);
  bone.quaternion.copy(pq.invert().multiply(q));
  bone.updateWorldMatrix(false, true);
}

const wp = (b) => b.getWorldPosition(new THREE.Vector3());

function twoBone(upper, lower, end, target, pole) {
  const a = wp(upper);
  const L1 = wp(lower).distanceTo(a);
  const L2 = wp(end).distanceTo(wp(lower));
  const d = Math.min(target.distanceTo(a), (L1 + L2) * 0.999);
  const dir = target.clone().sub(a).normalize();
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const side = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
  const elbow = a.clone().add(dir.clone().multiplyScalar(cosA * L1)).add(side.multiplyScalar(Math.sqrt(1 - cosA * cosA) * L1));
  aim(upper, wp(lower), elbow);
  aim(lower, wp(end), a.clone().add(dir.multiplyScalar(d)));
}

function pose(s) {
  const R = rig;
  R.bones.forEach((b, i) => b.quaternion.copy(R.rest[i]));
  R.root.updateMatrixWorld(true);
  const H = R.H;
  const raise = ease(clamp(s / 0.08, 0, 1));
  const drunk = ease(clamp((s - 0.06) / 0.28, 0, 1));
  const X = new THREE.Vector3(1, 0, 0);
  const tilt = lerp(0, 0.17, drunk);
  rotWorld(R.b.Spine2, X, -0.05 - tilt * 0.25);
  rotWorld(R.b.Neck, X, -tilt * 0.45);
  rotWorld(R.b.Head, X, -tilt * 0.55);
  // Relaxed left arm.
  const ls = wp(R.b.LeftArm);
  twoBone(R.b.LeftArm, R.b.LeftForeArm, R.b.LeftHand, ls.clone().add(new THREE.Vector3(0.05 * H, -0.3 * H, 0.06 * H)), new THREE.Vector3(0, 0, -1));
  // The glass leads: upright in front of the chest, then raised until its rim meets the lips and tipped.
  const head = wp(R.b.Head);
  const top = wp(R.b.HeadTop_End);
  const span = top.distanceTo(head);
  const up = top.clone().sub(head).normalize();
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(R.b.Head.getWorldQuaternion(new THREE.Quaternion()));
  fwd.y = 0;
  fwd.normalize();
  const mouth = head.clone().add(up.clone().multiplyScalar(span * 0.02)).add(fwd.clone().multiplyScalar(span * 0.44));
  R.mouth = mouth;
  const g = glass;
  const { r, h, plane } = g.userData;
  const ang = lerp(0, 1.15, drunk);
  const qG = new THREE.Quaternion().setFromAxisAngle(X, -ang);
  const contact = new THREE.Vector3(0, h, -r).applyQuaternion(qG);
  const restPos = wp(R.b.RightArm).add(new THREE.Vector3(0.035 * H, -0.2 * H, 0.2 * H));
  const drinkPos = mouth.clone().add(new THREE.Vector3(-0.004 * H, 0, 0.004 * H)).sub(contact);
  g.position.copy(restPos.lerp(drinkPos, raise));
  g.quaternion.copy(qG);
  g.updateMatrixWorld(true);
  const wrist = new THREE.Vector3(-r * 1.35, h * 0.32, r * 0.35).applyMatrix4(g.matrixWorld);
  twoBone(R.b.RightArm, R.b.RightForeArm, R.b.RightHand, wrist, new THREE.Vector3(-0.35, -1, -0.35));
  const grip = new THREE.Vector3(0, h * 0.4, 0).applyMatrix4(g.matrixWorld);
  const fingerTip = R.b.RightHandMiddle1 ? wp(R.b.RightHandMiddle1) : grip;
  aim(R.b.RightHand, fingerTip, grip.clone().add(new THREE.Vector3(0, 0, r)));
  R.fingers.forEach((f) => rotWorld(f, R.curlAxis, 0.95));
  R.root.updateMatrixWorld(true);
  const D = R.b.Head.matrixWorld.clone().multiply(R.headRest.clone().invert());
  bodyMat.userData.head.copy(R.ellipse).multiply(D.invert());
  const rimW = new THREE.Vector3(0, h, -r * 0.9).applyMatrix4(g.matrixWorld);
  const baseW = new THREE.Vector3(0, 0, 0).applyMatrix4(g.matrixWorld);
  const lowY = Math.min(baseW.y, rimW.y);
  const level = lerp(lowY + h * 0.88, lowY - h * 0.05, drunk);
  plane.constant = level;
  R.rim = rimW;
  return { drunk, raise };
}

function path() {
  const R = rig;
  const H = R.H;
  const f = (b, dz, dy = 0) => wp(b).add(new THREE.Vector3(0, dy * H, dz * H));
  return new THREE.CatmullRomCurve3([
    R.rim.clone(),
    R.mouth.clone().add(new THREE.Vector3(0, -0.01 * H, 0.012 * H)),
    f(R.b.Head, 0.02, -0.03),
    f(R.b.Neck, 0.012),
    f(R.b.Spine2, 0.008),
    f(R.b.Spine1, 0.012),
    f(R.b.Spine, 0.02, 0.012),
  ]);
}

function placeMolecules(s, t) {
  const { o, hy, halo, list, oR } = mols;
  const curve = path();
  const core = curve.getPoint(1);
  rig.core = core;
  const g = glass;
  const { r, h } = g.userData;
  const m = new THREE.Matrix4();
  const scl = new THREE.Vector3(1, 1, 1);
  list.forEach((q, i) => {
    const start = 0.07 + q.u * 0.28;
    const tr = clamp((s - start) / 0.1, 0, 1);
    let p;
    if (tr <= 0) {
      p = new THREE.Vector3(q.gx * r * 0.6, h * (0.15 + q.gy * 0.7), q.gz * r * 0.6).applyMatrix4(g.matrixWorld);
      if (p.y > g.userData.plane.constant) p = null;
    } else if (tr < 1) {
      p = curve.getPoint(tr);
      p.x += Math.sin(t * 3 + q.ph) * oR * 0.8;
    } else {
      p = core.clone().add(new THREE.Vector3(q.cx * 0.07 * rig.H, q.cy * 0.09 * rig.H + Math.sin(t + q.ph) * 0.004 * rig.H, q.cz * 0.05 * rig.H));
    }
    const vis = p ? 1 : 0;
    p = p || new THREE.Vector3(0, -999, 0);
    tmpQ.setFromAxisAngle(q.ax, q.ph + t * q.spin);
    scl.setScalar(vis);
    o.setMatrixAt(i, m.compose(p, tmpQ, scl));
    halo.setMatrixAt(i, m.compose(p, tmpQ, scl));
    for (let k = 0; k < 2; k += 1) {
      const a = (k ? 1 : -1) * 0.913;
      tmpV.set(Math.sin(a) * oR * 1.45, Math.cos(a) * oR * 1.45, 0).applyQuaternion(tmpQ).add(p);
      hy.setMatrixAt(i * 2 + k, m.compose(tmpV, tmpQ, scl));
    }
  });
  const pour = clamp((s - 0.07) / 0.03, 0, 1) * (1 - clamp((s - 0.34) / 0.04, 0, 1));
  const a0 = rig.rim;
  const a1 = rig.mouth;
  for (let i = 0; i < 12; i += 1) {
    const k = (t * 0.9 + i / 12) % 1;
    tmpV.copy(a0).lerp(a1, k);
    tmpV.y -= Math.sin(k * Math.PI) * oR * 2;
    tmpV.x += Math.sin(i * 2.3) * oR;
    const sc = pour * (0.5 + 0.5 * Math.sin(k * Math.PI)) * (reduce ? (i % 3 ? 0 : 1) : 1);
    scl.set(sc * 0.85, sc * 1.25, sc * 0.85);
    mols.drops.setMatrixAt(i, m.compose(tmpV, tmpQ.identity(), scl));
  }
  mols.drops.instanceMatrix.needsUpdate = true;
  o.instanceMatrix.needsUpdate = true;
  hy.instanceMatrix.needsUpdate = true;
  halo.instanceMatrix.needsUpdate = true;
}

async function load() {
  loading = true;
  const gltf = await new GLTFLoader().loadAsync("/static/models/michelle.glb");
  const root = gltf.scene;
  bodyMat = bodyMaterial();
  root.traverse((n) => {
    if (n.isSkinnedMesh || n.isMesh) {
      n.material = bodyMat;
      n.frustumCulled = false;
    }
  });
  scene.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const H = box.max.y - box.min.y;
  const bones = [];
  const b = {};
  root.traverse((n) => {
    if (n.isBone) {
      bones.push(n);
      b[n.name.replace("mixamorig", "").replace(":", "")] = n;
    }
  });
  const fingers = bones.filter((n) => /RightHand(Index|Middle|Ring|Pinky)[123]$/.test(n.name));
  rig = { root, bones, b, H, rest: bones.map((n) => n.quaternion.clone()), fingers, curlAxis: new THREE.Vector3(1, 0, 0) };
  glass = buildGlass(H);
  scene.add(glass);
  mols = buildMolecules(H, 46);
  scene.add(mols.halo, mols.o, mols.hy, mols.drops);
  coreLight = new THREE.PointLight("#5fd0ff", 0, H * 0.4, 2);
  scene.add(coreLight);
  coreGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex(), color: "#4cc4ff", transparent: true, opacity: 0, depthTest: false, blending: THREE.AdditiveBlending })
  );
  coreGlow.scale.setScalar(H * 0.3);
  coreGlow.renderOrder = 9;
  scene.add(coreGlow);
  rig.headY = wp(b.Head).y;
  {
    const hd = wp(b.Head);
    const top = wp(b.HeadTop_End);
    const span = top.distanceTo(hd);
    const c = hd.clone().lerp(top, 0.5).add(new THREE.Vector3(0, 0, span * 0.1));
    const ry = span * 0.66;
    rig.ellipse = new THREE.Matrix4().compose(c, new THREE.Quaternion(), new THREE.Vector3(ry * 0.78, ry, ry * 1.0)).invert();
    rig.headRest = b.Head.matrixWorld.clone();
  }
  ready = true;
  render(performance.now());
}

function glowTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function frame() {
  const w = host.clientWidth;
  const h = host.clientHeight;
  if (!w || !h) return false;
  const c = renderer.domElement;
  if (c.width !== Math.round(w * renderer.getPixelRatio()) || c.height !== Math.round(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false);
  }
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  return true;
}

function render(now) {
  if (!ready || !frame()) return;
  const s = S;
  const t = reduce ? 0 : now / 1000;
  pose(s);
  placeMolecules(s, t);
  const H = rig.H;
  const core = rig.core;
  const zoom = ease(clamp((s - 0.38) / 0.2, 0, 1));
  // Camera: three-quarter profile from her right, framing head to waist on the right of the screen.
  const look = new THREE.Vector3(0, rig.headY - 0.1 * H, 0.06 * H);
  const pos = look.clone().add(new THREE.Vector3(-1.0 * H, 0.05 * H, 0.62 * H));
  const zLook = core.clone();
  const zPos = core.clone().add(new THREE.Vector3(-0.42 * H, 0.02 * H, 0.2 * H));
  camera.position.copy(pos.lerp(zPos, zoom));
  const aim = look.lerp(zLook, zoom);
  camera.lookAt(aim);
  camera.updateMatrixWorld();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  camera.lookAt(aim.sub(right.multiplyScalar(0.12 * H * zoom)));
  const fade = 1 - clamp((s - 0.44) / 0.12, 0, 1);
  if (bodyMat.userData.sh) bodyMat.userData.sh.uniforms.uFade.value = fade;
  glass.visible = fade > 0.02;
  glass.children.forEach((c) => c.material && (c.material.opacity = c.material.userData.o0 ?? (c.material.userData.o0 = c.material.opacity)) && (c.material.opacity = c.material.userData.o0 * fade));
  const glowK = clamp((s - 0.14) / 0.24, 0, 1);
  coreLight.position.copy(core);
  coreLight.intensity = glowK * 2.5;
  coreGlow.position.copy(core);
  coreGlow.material.opacity = glowK * 0.55 * (0.6 + 0.4 * fade);
  const molFade = 1 - clamp((s - 0.46) / 0.06, 0, 1);
  mols.halo.material.opacity = 0.14 * (1 - clamp(zoom / 0.4, 0, 1));
  [mols.o, mols.hy, mols.halo, mols.drops].forEach((m) => (m.visible = molFade > 0.01));
  mols.o.material.opacity = molFade;
  mols.hy.material.opacity = molFade;
  renderer.domElement.style.opacity = String(clamp(1 - (s - 0.46) / 0.08, 0, 1));
  renderer.render(scene, camera);
}

function mount(el) {
  if (renderer) return;
  host = el;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    renderer = null;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.localClippingEnabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.className = "wm-dk-gl";
  el.append(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight("#9fc4ff", "#06102c", 0.9));
  const key = new THREE.DirectionalLight("#cfe6ff", 1.6);
  key.position.set(-3, 3, 2.5);
  const rimA = new THREE.DirectionalLight("#4fc8ff", 3.2);
  rimA.position.set(2, 1.5, -3);
  const rimB = new THREE.DirectionalLight("#7a7dff", 1.8);
  rimB.position.set(1, 2, 3);
  scene.add(key, rimA, rimB);
  fetchModel();
}

function fetchModel() {
  if (!ready && !loading) load().catch(() => (loading = false));
}

window.watersDrink3D = {
  mount,
  set(s, now) {
    S = s;
    if (!renderer) return;
    fetchModel();
    render(now ?? performance.now());
  },
  core() {
    if (!ready || !rig.core) return null;
    const p = rig.core.clone().project(camera);
    return [(p.x * 0.5 + 0.5) * host.clientWidth, (-p.y * 0.5 + 0.5) * host.clientHeight];
  },
  get loading() {
    return loading && !ready;
  },
};
