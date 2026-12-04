// Cochlear Implant Studio: interactive 3D hero.
// Journey: holographic head -> coronal slice -> cochlea cut-away -> live electrode array (driven by the project's model math).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const M = window.CIM;
const $ = s => document.querySelector(s);
const CYAN = new THREE.Color('#35e0f0'), GREEN = new THREE.Color('#3ef08a'), RED = new THREE.Color('#ff4d6d'), GOLD = new THREE.Color('#ffcf5a');
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const state = { N: 12, lam: 0.75, L: 20, Smin: 1, Rmax: 1, stage: 0, listeners: [] };
export function setParams(p) { Object.assign(state, p); rebuildContacts(); updateField(); state.listeners.forEach(f => f(state)); }

/* ---------------- renderer ---------------- */
const wrap = $('#hero');
const canvas = $('#hero-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
let DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 4000);
camera.position.set(-260, 40, 520);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.add(new THREE.AmbientLight(0x8fdcff, 0.3));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(200, 300, 400); scene.add(key);
const rim = new THREE.DirectionalLight(0x35e0f0, 1.2); rim.position.set(-300, 100, -300); scene.add(rim);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
controls.rotateSpeed = 0.7; controls.zoomSpeed = 0.9;
controls.target.set(0, -10, 0);
controls.autoRotate = true; controls.autoRotateSpeed = 0.6;
canvas.style.touchAction = 'pan-y';           // vertical swipes still scroll the page; sideways = spin; pinch = zoom
const ctlConnect = controls.connect.bind(controls);
controls.connect = el => { ctlConnect(el); el.style.touchAction = freeLook ? 'none' : 'pan-y'; };
let freeLook = false;
export function setFreeLook(v) { freeLook = v; canvas.style.touchAction = v ? 'none' : 'pan-y'; }

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.35, 0.32);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h;
  camera.fov = w < h ? 44 : 32;                 // portrait phones get a wider lens
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap);

/* ---------------- shared hologram shader (supports clipping + glowing cut edge) ---------------- */
const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 140);   // keeps z <= constant
function holo(color, opacity, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uTime: { value: 0 }, uCut: { value: new THREE.Vector4(0, 0, -1, 140) }, uCutGlow: { value: 1 }, uScan: { value: extra.scan ?? 1 }, uShade: { value: extra.shade ?? 0 }, uBack: { value: extra.back ?? 1 }, uFade: { value: new THREE.Vector2(...(extra.fade ?? [0, 0])) } },
    vertexShader: `
      #include <common>
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vW; varying vec3 vV; varying float vLY;
      void main(){
        #include <begin_vertex>
        #include <project_vertex>
        #include <clipping_planes_vertex>
        vN = normalize(normalMatrix*normal); vW = (modelMatrix*vec4(position,1.)).xyz; vV = -mvPosition.xyz; vLY = position.y;
      }`,
    fragmentShader: `
      #include <common>
      #include <clipping_planes_pars_fragment>
      uniform vec3 uColor; uniform float uOpacity, uTime, uCutGlow, uScan, uShade, uBack; uniform vec4 uCut; uniform vec2 uFade;
      varying vec3 vN; varying vec3 vW; varying vec3 vV; varying float vLY;
      void main(){
        #include <clipping_planes_fragment>
        vec3 n=normalize(vN), v=normalize(vV);
        float fr=pow(1.0-abs(dot(n,v)),3.0);
        float scan=uScan*(0.5+0.5*sin(vW.y*1.1-uTime*4.0));
        float band=uScan*smoothstep(0.985,1.0,sin(vW.y*0.045-uTime*0.9));
        vec3 nn=dot(n,v)<0.0?-n:n; float lam=max(dot(nn,normalize(vec3(0.45,0.55,0.7))),0.0);
        float cut=uCutGlow*smoothstep(2.2,0.0,abs(dot(uCut.xyz,vW)+uCut.w));
        vec3 col=uColor*(0.05+0.9*fr+0.05*scan+0.45*band+uShade*0.55*pow(lam,1.6))+vec3(0.75,1.0,1.0)*cut*1.2;
        float a=uOpacity*(0.015+0.75*fr+0.03*scan+0.2*band+uShade*0.35*pow(lam,1.6))+cut*0.8*uOpacity;
        float bk=gl_FrontFacing?1.0:uBack;   // far side of a see-through shell reads dimmer
        if(uFade.x>uFade.y) bk*=smoothstep(uFade.y,uFade.x,vLY);   // bust: fade to black below the shoulders
        gl_FragColor=vec4(col*bk,clamp(a*bk,0.0,1.0));
      }`,
    transparent: true, depthWrite: false, depthTest: extra.depthTest ?? true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, clipping: true,
    clippingPlanes: extra.clip === false ? [] : [cutPlane],
    userData: { base: opacity },
  });
}
const holoMats = []; let headFade = 1;

/* ---------------- head (marching-cubes mesh baked offline) ---------------- */
const world = new THREE.Group(); scene.add(world);
const headGroup = new THREE.Group(); world.add(headGroup);
async function loadHead() {
  // default: sculpted bust (Blender, fitted to the clay reference); ?head=old or ?head=blender for earlier meshes
  const hq = (location.search.match(/[?&]head=(\w+)/) || [])[1];
  const buf = await (await fetch(hq === 'blender' ? 'assets/head_blender.bin' : hq === 'old' ? 'assets/head.bin' : 'assets/head_bust.bin?v=5')).arrayBuffer();
  const dv = new DataView(buf); const nv = dv.getUint32(0, true), nf = dv.getUint32(4, true);
  const q = new Int16Array(buf, 8, nv * 3); const pos = new Float32Array(nv * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 20;
  const off = 8 + nv * 6; const idx = nv < 65536 ? new Uint16Array(buf, off, nf * 3) : new Uint32Array(buf, off, nf * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const bust = hq !== 'blender' && hq !== 'old';
  if (bust) smoothNormals(g, idx, 2);   // decimated triangles are uneven: soften normal noise so the rim glow reads clean
  const gf = g;
  if (!bust) {
    // depth pre-pass: only the nearest skin surface glows, so the face reads clearly
    const pre = new THREE.Mesh(gf, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide, clippingPlanes: [cutPlane], polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
    pre.renderOrder = -1; headGroup.add(pre);
  }
  // bust: see-through shell, the far side drawn at BACK strength so depth reads at a glance
  const fade = bust ? FADE : undefined;
  const skin = new THREE.Mesh(gf, holo('#35e0f0', 0.62, { shade: 1, back: bust ? BACK : 1, fade })); headGroup.add(skin); holoMats.push(skin.material);
  const skull = new THREE.Mesh(gf, holo('#9fe9ff', 0.16, { back: bust ? BACK : 1, fade })); skull.scale.setScalar(0.92); skull.position.set(0, 4, -4); headGroup.add(skull); holoMats.push(skull.material);
  if (bust) bustBackMats.push(skin.material, skull.material);
  // point dust on the skin. Bust: dots where the surface crosses a regular 3D grid (the same lattice
  // look as the marching-cubes head), with far-side dots dimmed; old meshes: one dot per vertex as before
  let pts;
  if (bust) {
    pts = new THREE.Points(latticeDots(pos, idx, 2.6), new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0x9ff6ff) }, uOpacity: { value: 0.3 }, uBack: { value: BACK }, uSize: { value: 0.9 }, uScale: { value: 400 }, uFade: { value: new THREE.Vector2(...FADE) } },
      vertexShader: `
        #include <common>
        #include <clipping_planes_pars_vertex>
        uniform float uSize, uScale; uniform vec2 uFade; varying float vFace, vFade;
        void main(){
          #include <begin_vertex>
          #include <project_vertex>
          #include <clipping_planes_vertex>
          vFace = dot(normalize(normalMatrix*normal), normalize(-mvPosition.xyz));
          vFade = smoothstep(uFade.y, uFade.x, position.y);
          gl_PointSize = uSize*(uScale/-mvPosition.z);
        }`,
      fragmentShader: `
        #include <common>
        #include <clipping_planes_pars_fragment>
        uniform vec3 uColor; uniform float uOpacity, uBack; varying float vFace, vFade;
        void main(){
          #include <clipping_planes_fragment>
          gl_FragColor = vec4(uColor, uOpacity*vFade*(vFace >= 0.0 ? 1.0 : uBack));
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, clipping: true, clippingPlanes: [cutPlane],
    }));
  } else {
    pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9ff6ff, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: [cutPlane] }));
  }
  headGroup.add(pts); headDots = pts;
  // the bust skull is shallower front-to-back than the old head: keep the brain inside it
  if (bust) { brainMesh.scale.setScalar(0.86); brainMesh.position.set(0, 34, -10); }
}
let headDots; const BACK = 0.3, bustBackMats = [];
const FADE = [-165, -250];   // bust model-space y (mm): fully visible above the first value, gone by the second
// dots where the surface crosses the lines of a regular grid (spacing h, mm), like marching-cubes vertices
function latticeDots(pos, idx, h) {
  const P = [], N = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    A.fromArray(pos, idx[t] * 3); B.fromArray(pos, idx[t + 1] * 3); C.fromArray(pos, idx[t + 2] * 3);
    n.crossVectors(e1.subVectors(B, A), e2.subVectors(C, A));
    const nl = n.length(); if (nl < 1e-9) continue;
    const a = [A.x, A.y, A.z], b = [B.x, B.y, B.z], c = [C.x, C.y, C.z];
    for (let k = 0; k < 3; k++) {                  // grid lines parallel to axis k
      const i = (k + 1) % 3, j = (k + 2) % 3;
      const d = (b[i] - a[i]) * (c[j] - a[j]) - (c[i] - a[i]) * (b[j] - a[j]);
      if (Math.abs(d) < 1e-9) continue;
      const i0 = Math.ceil(Math.min(a[i], b[i], c[i]) / h), i1 = Math.floor(Math.max(a[i], b[i], c[i]) / h);
      const j0 = Math.ceil(Math.min(a[j], b[j], c[j]) / h), j1 = Math.floor(Math.max(a[j], b[j], c[j]) / h);
      for (let gi = i0; gi <= i1; gi++) for (let gj = j0; gj <= j1; gj++) {
        const pi = gi * h, pj = gj * h;
        const u = ((pi - a[i]) * (c[j] - a[j]) - (c[i] - a[i]) * (pj - a[j])) / d;
        const v = ((b[i] - a[i]) * (pj - a[j]) - (pi - a[i]) * (b[j] - a[j])) / d;
        if (u < 0 || v < 0 || u + v >= 1) continue;   // half-open: a line through a shared edge counts once
        const p = [0, 0, 0]; p[i] = pi; p[j] = pj; p[k] = a[k] + u * (b[k] - a[k]) + v * (c[k] - a[k]);
        P.push(p[0], p[1], p[2]); N.push(n.x / nl, n.y / nl, n.z / nl);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}
// average each vertex normal with its triangle neighbours (iters passes)
function smoothNormals(g, idx, iters) {
  const n = g.attributes.normal.array, nv = n.length / 3;
  for (let it = 0; it < iters; it++) {
    const acc = new Float32Array(n.length);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      for (let k = 0; k < 3; k++) { const s = n[a + k] + n[b + k] + n[c + k]; acc[a + k] += s; acc[b + k] += s; acc[c + k] += s; }
    }
    for (let i = 0; i < nv; i++) {
      const x = acc[3 * i], y = acc[3 * i + 1], z = acc[3 * i + 2], l = Math.hypot(x, y, z) || 1;
      n[3 * i] = x / l; n[3 * i + 1] = y / l; n[3 * i + 2] = z / l;
    }
  }
  g.attributes.normal.needsUpdate = true;
}
/* brain: displaced ellipsoid with gyri, two hemispheres */
function brain() {
  const g = new THREE.SphereGeometry(1, 120, 80); const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const gy = 0.035 * Math.sin(v.x * 23 + Math.sin(v.y * 9) * 2) * Math.sin(v.y * 19 + v.z * 11) + 0.02 * Math.sin(v.z * 31 + v.x * 7);
    const fiss = v.y > -0.2 ? 0.16 * Math.exp(-Math.pow(v.x / 0.07, 2)) : 0;
    const k = 1 + gy - fiss;
    p.setXYZ(i, v.x * 62 * k, v.y * 56 * k + (v.y < 0 ? v.y * 6 : 0), v.z * 84 * k);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, holo('#b78cff', 0.32)); m.position.set(0, 34, -14); holoMats.push(m.material); return m;
}
const brainMesh = brain(); headGroup.add(brainMesh);

/* ---------------- inner ear + implant (true scale, mm) ---------------- */
const EAR = new THREE.Vector3(38, -16, -9);             // cochlea centre (right ear)
const ear = new THREE.Group(); world.add(ear);

// cochlea local frame: modiolus axis = local +y
const coch = new THREE.Group(); coch.position.copy(EAR); ear.add(coch);
coch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.55, -0.15, 0.82).normalize());   // apex points forward and out, base faces the brain
coch.rotateY(2.4);
coch.updateMatrixWorld(true);

const TURNS = 2.6, TH = TURNS * 2 * Math.PI, TH0 = -0.55;
const sp = th => { const u = Math.max(0, th) / TH; return { rho: 4.1 * Math.pow(1.0 / 4.1, u) + (th < 0 ? -th * 1.6 : 0), h: 5.6 * Math.pow(u, 0.9), a: 0.92 + (0.45 - 0.92) * u }; };
const centre = th => { const s = sp(th); return new THREE.Vector3(Math.cos(th) * s.rho, s.h, Math.sin(th) * s.rho); };
function frame(th) {
  const c = centre(th), T = centre(th + 0.002).sub(centre(th - 0.002)).normalize();
  const R = new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
  const N1 = R.sub(T.clone().multiplyScalar(R.dot(T))).normalize();
  const N2 = new THREE.Vector3().crossVectors(T, N1); if (N2.y < 0) N2.negate();
  return { c, T, N1, N2, a: sp(th).a };
}
function tube(path, th0, th1, segs, rad, radial = 20, colorFn) {
  const P = [], Nn = [], C = [], I = [];
  for (let i = 0; i <= segs; i++) {
    const th = th0 + (th1 - th0) * i / segs; const f = path(th); const r = rad(th, f);
    for (let j = 0; j <= radial; j++) {
      const ph = j / radial * Math.PI * 2; const n = f.N1.clone().multiplyScalar(Math.cos(ph)).addScaledVector(f.N2, Math.sin(ph));
      P.push(f.c.x + n.x * r, f.c.y + n.y * r, f.c.z + n.z * r); Nn.push(n.x, n.y, n.z);
      if (colorFn) { const col = colorFn(th); C.push(col.r, col.g, col.b); }
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
// cut-away plane through the modiolus (local), shared by bone + duct walls
const cochCut = new THREE.Plane();
function updCochCut() { const n = new THREE.Vector3(0.0, 0, 1).transformDirection(coch.matrixWorld); cochCut.setFromNormalAndCoplanarPoint(n, EAR); }
updCochCut();
const bone = new THREE.MeshStandardMaterial({ color: 0xcfc2ab, roughness: 0.6, metalness: 0, transparent: true, opacity: 0.3, side: THREE.DoubleSide, clippingPlanes: [cochCut], depthWrite: false });
const duct = new THREE.MeshStandardMaterial({ color: 0xe58a9c, roughness: 0.4, emissive: 0x5a0d22, transparent: true, opacity: 0.5, side: THREE.DoubleSide, clippingPlanes: [cochCut], depthWrite: false });
coch.add(new THREE.Mesh(tube(frame, TH0, TH, 360, (th, f) => f.a + 0.3, 28), bone));
coch.add(new THREE.Mesh(tube(frame, TH0, TH, 360, (th, f) => f.a, 24), duct));
const modiolus = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.5, 5.6, 32, 1, true), bone); modiolus.position.y = 2.7; coch.add(modiolus);
// basilar membrane ribbon, coloured live by S_N(x)
const RIB = 420;
const ribGeo = (() => {
  const P = [], C = [], I = [];
  for (let i = 0; i <= RIB; i++) { const th = TH0 + (TH - TH0) * i / RIB, f = frame(th);
    const a = f.c.clone().addScaledVector(f.N1, -f.a * 0.95), b = f.c.clone().addScaledVector(f.N1, f.a * 0.95);
    P.push(a.x, a.y, a.z, b.x, b.y, b.z); C.push(.3, .3, .3, .3, .3, .3); }
  for (let i = 0; i < RIB; i++) { const a = 2 * i; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
})();
const ribbon = new THREE.Mesh(ribGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }));
coch.add(ribbon);

// electrode array path: scala tympani (below the membrane), measured by arc length from the round window
const arrPath = th => { const f = frame(th); return { c: f.c.clone().addScaledVector(f.N2, -0.5 * f.a).addScaledVector(f.N1, 0.12 * f.a), T: f.T, N1: f.N1, N2: f.N2, a: f.a }; };
const ARC = (() => { const th = [], s = []; let acc = 0, prev = arrPath(TH0).c; for (let i = 0; i <= 3000; i++) { const t = TH0 + (TH - TH0) * i / 3000; const c = arrPath(t).c; acc += c.distanceTo(prev); prev = c; th.push(t); s.push(acc); } return { th, s }; })();
const TH_RW = -0.35, S0 = ARC.s[Math.round(3000 * (TH_RW - TH0) / (TH - TH0))];   // x = 0 at the round window
function thAt(s) { s += S0; const A = ARC.s; let lo = 0, hi = A.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A[m] < s) lo = m; else hi = m; } const t = (s - A[lo]) / Math.max(1e-9, A[hi] - A[lo]); return ARC.th[lo] + (ARC.th[hi] - ARC.th[lo]) * t; }
const xOfTh = th => { const A = ARC; let lo = 0, hi = A.th.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (A.th[m] < th) lo = m; else hi = m; } return A.s[lo] - S0; };
const silicone = new THREE.MeshPhysicalMaterial({ color: 0xd8e2ec, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2, transmission: 0, transparent: false });
const carrierR = (th, f) => 0.33 * f.a + 0.06;
const arrayMesh = new THREE.Mesh(tube(arrPath, thAt(-2.2), thAt(state.L + 0.3), 500, carrierR, 16), silicone);
coch.add(arrayMesh);
const ARR_SEG = 500;
const unroll = { u: 0, run: null, dir: new THREE.Vector3(1, 0, 0), mid: new THREE.Vector3() };
function buildStraight(camPos, camTgt) {   // straight copy of the array geometry, laid across the view it will be seen from
  const m = new THREE.Matrix4().lookAt(camPos, camTgt, camera.up);
  const right = new THREE.Vector3().setFromMatrixColumn(m, 0);
  const qi = coch.quaternion.clone().invert(); const dir = right.applyQuaternion(qi).normalize();
  const upL = new THREE.Vector3().setFromMatrixColumn(m, 1).applyQuaternion(qi).normalize();
  const N1 = new THREE.Vector3().crossVectors(dir, upL).normalize(), N2 = new THREE.Vector3().crossVectors(N1, dir).normalize();
  const mid = coch.worldToLocal(camTgt.clone());
  unroll.dir.copy(dir); unroll.mid.copy(mid); unroll.up = upL;
  const line = th => { const x = xOfTh(th); return { c: mid.clone().addScaledVector(dir, x - state.L / 2), T: dir, N1, N2, a: sp(th).a }; };
  const g = tube(line, thAt(-2.2), thAt(state.L + 0.3), 500, (th) => carrierR(th, frame(th)), 16);
  const geo = arrayMesh.geometry; geo.morphAttributes.position = [g.attributes.position]; geo.morphAttributes.normal = [g.attributes.normal];
  arrayMesh.updateMorphTargets(); arrayMesh.morphTargetInfluences[0] = 0;
}
function setUnroll(u) {
  unroll.u = u; if (arrayMesh.morphTargetInfluences) arrayMesh.morphTargetInfluences[0] = u;
  bone.visible = duct.visible = ribbon.visible = modiolus.visible = u < 0.98; stubMesh.visible = u < 0.15;
  bone.opacity = 0.3 * (1 - u); duct.opacity = 0.38 * (1 - u); ribbon.material.opacity = 0.72 * (1 - u);
  placeContacts();
}
export function resetHero() { unroll.run = null; unroll.pend = false; setUnroll(0); insAnim = null; setInsertion(state.L + 0.3); goStage(0); }
export const isUnrolled = () => unroll.u > 0.5;
function setInsertion(s) {                              // s: how far the tip has gone in (mm along the duct)
  const t0 = thAt(-2.2), t1 = thAt(state.L + 0.3); const thTip = thAt(Math.min(s, state.L + 0.3));
  const k = Math.max(0, Math.min(1, (thTip - t0) / (t1 - t0)));
  arrayMesh.geometry.setDrawRange(0, Math.round(ARR_SEG * k) * 16 * 6);
  insertion = s; placeContacts();
  ribbon.material.opacity = 0.18 + 0.54 * Math.min(1, s / state.L);
  window.dispatchEvent(new CustomEvent('cim:depth', { detail: Math.min(s, state.L) }));
}
let insertion = state.L + 0.3;

// contacts (platinum bands) + field halos
const plat = new THREE.MeshStandardMaterial({ color: 0xe9edf2, metalness: 1, roughness: 0.18, emissive: 0x000000 });
const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
let contacts = [];
function rebuildContacts() {
  contacts.forEach(c => { coch.remove(c.mesh); coch.remove(c.halo); c.mesh.geometry.dispose(); c.halo.material.dispose(); });
  contacts = [];
  const { N, L } = state;
  for (let i = 0; i < N; i++) {
    const x = i * L / (N - 1);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), plat.clone());
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: CYAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    coch.add(mesh); coch.add(halo); contacts.push({ x, mesh, halo, fire: 0, pop: 0 });
  }
  placeContacts();
}
const _q = new THREE.Quaternion();
function placeContacts() {
  const L = state.L; const up = new THREE.Vector3(0, 1, 0);
  for (const c of contacts) {
    const s = c.x - (L - Math.min(insertion, L));        // contacts ride with the array as it slides in
    const vis = s >= -2 && insertion > 0.5;
    c.mesh.visible = vis; c.halo.visible = vis;
    if (!vis) continue;
    const f = arrPath(thAt(s)); const r = 0.33 * f.a + 0.075;
    c.mesh.position.copy(f.c); c.mesh.quaternion.setFromUnitVectors(up, f.T); c.mesh.scale.set(r, 0.32, r);
    if (unroll.u > 0) { const lp = unroll.mid.clone().addScaledVector(unroll.dir, c.x - L / 2); c.mesh.position.lerp(lp, unroll.u); _q.setFromUnitVectors(up, unroll.dir); c.mesh.quaternion.slerp(_q, unroll.u); }
    c.halo.position.copy(c.mesh.position);
  }
}

// rest of the ear: canal, drum, ossicles, semicircular canals, nerve, implant lead + receiver
const tissue = new THREE.MeshStandardMaterial({ color: 0xff9db0, roughness: 0.5, emissive: 0x3a0712, transparent: true, opacity: 0.85 });
const gold = new THREE.MeshStandardMaterial({ color: 0xffd27a, metalness: 0.6, roughness: 0.35, emissive: 0x1a1000 });
const context = new THREE.Group(); ear.add(context);
const canalCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(82, -8, -8), new THREE.Vector3(70, -11, -7), new THREE.Vector3(60, -13, -9), new THREE.Vector3(52, -14, -9)]);
context.add(new THREE.Mesh(new THREE.TubeGeometry(canalCurve, 40, 3.6, 24, false), new THREE.MeshStandardMaterial({ color: 0xffb4c2, roughness: 0.6, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })));
const drum = new THREE.Mesh(new THREE.CircleGeometry(4.3, 40), new THREE.MeshStandardMaterial({ color: 0xffe0c8, roughness: 0.4, transparent: true, opacity: 0.8, side: THREE.DoubleSide, emissive: 0x3a1a00 }));
drum.position.set(51.5, -14, -9); drum.rotation.y = Math.PI / 2 - 0.25; context.add(drum);
[[49, -12.5, -9, 1.3], [47.5, -14, -8.5, 1.0], [46, -15.2, -9.5, 0.8]].forEach(([x, y, z, r]) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), gold); o.position.set(x, y, z); o.scale.set(1, 1.6, 1); context.add(o); });
[[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]].forEach(([rx, ry], i) => { const t = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.55, 12, 48), bone.clone()); t.material.clippingPlanes = []; t.material.opacity = 0.55; t.position.set(42 + i * 1.5, -9 + i * 1.2, -17 + i); t.rotation.set(rx, ry, 0); context.add(t); });
const nb = coch.localToWorld(new THREE.Vector3(0, -0.4, 0));
const nerveCurve = new THREE.CatmullRomCurve3([nb, nb.clone().add(new THREE.Vector3(-6, -1, -4)), new THREE.Vector3(18, -22, -16), new THREE.Vector3(4, -30, -20)]);
const context2 = new THREE.Group(); ear.add(context2);
context2.add(new THREE.Mesh(new THREE.TubeGeometry(nerveCurve, 40, 1.1, 14, false), new THREE.MeshStandardMaterial({ color: 0xffe68a, emissive: 0x2a2000, roughness: 0.5 })));
// receiver/stimulator under the skin behind the ear + lead into the round window
const rwWorld = coch.localToWorld(arrPath(thAt(-2.2)).c.clone());
const leadCurve = new THREE.CatmullRomCurve3([rwWorld, rwWorld.clone().add(new THREE.Vector3(4, 1, -3)), new THREE.Vector3(53, -10, -16), new THREE.Vector3(62, 4, -32), new THREE.Vector3(66, 18, -46)]);
context2.add(new THREE.Mesh(new THREE.TubeGeometry(leadCurve, 80, 0.75, 12, false), silicone));
const stub = new THREE.CatmullRomCurve3(leadCurve.getPoints(60).slice(0, 9)); const stubMesh = new THREE.Mesh(new THREE.TubeGeometry(stub, 24, 0.75, 12, false), silicone); ear.add(stubMesh);
const receiver = new THREE.Group(); receiver.position.set(67, 22, -50); receiver.lookAt(140, 30, -80); context2.add(receiver);
const coil = new THREE.Mesh(new THREE.TorusGeometry(13, 1.4, 16, 64), gold); receiver.add(coil);
const magnet = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 3, 40), new THREE.MeshStandardMaterial({ color: 0xcfd6de, metalness: 1, roughness: 0.25 })); magnet.rotation.x = Math.PI / 2; receiver.add(magnet);
const pod = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 4, 2, 2, 2), silicone); pod.position.set(-6, -16, 0); receiver.add(pod);

/* ---------------- S_N field on the membrane + contact status ---------------- */
let statusCache = null;
const deadMul = new Float32Array(RIB + 1);   // >0 where the membrane is in a dead zone (too few electrodes): these vertices pulse red
function pulseDeadZones(tSec) {
  if (!statusCache || statusCache.okS || state.stage < 2) return;
  const col = ribGeo.attributes.color, p = 0.5 + 0.5 * Math.sin(tSec * 6), g = 0.35 + 1.05 * p;   // saturated red flash (dark red -> bright red), like the contacts flash when R is too high
  for (let i = 0; i <= RIB; i++) { const m = deadMul[i]; if (!m) continue; const v = m * g, r = RED.r * v, gg = RED.g * v * 0.35, b = RED.b * v * 0.35; col.setXYZ(2 * i, r, gg, b); col.setXYZ(2 * i + 1, r, gg, b); }
  col.needsUpdate = true;
}
function updateField() {
  const { N, L, lam, Smin, Rmax } = state;
  const col = ribGeo.attributes.color; const c = new THREE.Color();
  const lowS = M.lowestS(N, L, lam), maxR = M.Rmax(N, L, lam), R = M.Rall(N, L, lam);
  deadMul.fill(0);
  for (let i = 0; i <= RIB; i++) {
    const th = TH0 + (TH - TH0) * i / RIB, x = xOfTh(th);
    if (x < -0.3 || x > L + 0.3) c.setRGB(0.16, 0.2, 0.26);
    else { const s = M.S(Math.min(L, Math.max(0, x)), N, L, lam); const k = Math.min(1, Math.max(0, (s - Smin * 0.7) / (Smin * 0.6)));
      if (s < Smin) { c.copy(RED).multiplyScalar(0.9 + 0.3 * (1 - k)); deadMul[i] = 0.9 + 0.3 * (1 - k); } else c.copy(GREEN).lerp(CYAN, Math.min(1, (s - Smin) / (Smin * 1.5))); }
    col.setXYZ(2 * i, c.r, c.g, c.b); col.setXYZ(2 * i + 1, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  contacts.forEach((ct, i) => { ct.over = R[i] > Rmax; ct.halo.material.color.copy(ct.over ? RED : CYAN); });
  statusCache = { lowS, maxR, okS: lowS >= Smin, okR: maxR <= Rmax };
}
export const status = () => statusCache;

/* ---------------- labels (crisp HTML, projected each frame) ---------------- */
const labelLayer = $('#hero-labels');
const LABELS = [];
function label(text, getPos, stages, cls = '', cond) { const el = document.createElement('div'); el.className = 'lbl ' + cls; el.innerHTML = '<i></i><span>' + text + '</span>'; labelLayer.appendChild(el); LABELS.push({ el, getPos, stages, cond }); }
const W = v => () => v;
label('Ear canal', W(new THREE.Vector3(80, -8, -8)), [1]);
label('Cochlea', W(EAR.clone()), [1], 'hot left low');
label('Implant receiver', W(new THREE.Vector3(67, 30, -50)), [1]);
label('Auditory nerve', W(new THREE.Vector3(6, -29, -20)), [1], 'low');
label('Brain', W(new THREE.Vector3(-30, 60, -10)), [1]);
const loc = (v) => () => coch.localToWorld(v.clone());
label('Round window', () => rwWorld, [2]);
label('Apex', loc(centre(TH).add(new THREE.Vector3(0, 1.2, 0))), [2]);
label('Membrane', loc(frame(9.5).c), [2], 'hot');
label('Electrode array', loc(arrPath(thAt(6)).c), [2, 3], '', () => insertion > 3);
label('x<sub>1</sub> = 0', () => contacts[0] ? coch.localToWorld(contacts[0].mesh.position.clone()) : new THREE.Vector3(), [3, 4]);
label('x<sub>N</sub> = L', () => contacts.length ? coch.localToWorld(contacts[contacts.length - 1].mesh.position.clone()) : new THREE.Vector3(), [3, 4]);
const _v = new THREE.Vector3();
function drawLabels() {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  for (const L of LABELS) {
    const on = L.stages.includes(state.stage) && !transitioning && (!L.cond || L.cond());
    if (!on) { L.el.classList.remove('on'); continue; }
    _v.copy(L.getPos()).project(camera);
    const vis = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05;
    L.el.classList.toggle('on', vis);
    if (vis) { const px = (_v.x * .5 + .5) * w; L.el.classList.toggle('flip', L.el.classList.contains('left') || px > w * 0.58); L.el.style.transform = `translate(${px}px,${(-_v.y * .5 + .5) * h}px)`; }
  }
}

/* ---------------- stages ---------------- */
const STAGES = [
  { name: 'Head', cap: 'Spin the head. The implant hides behind the right ear.', pos: [-280, 30, 560], tgt: [0, -8, 0], min: 260, max: 900, cut: 140, auto: true },
  { name: 'Ear', cap: '', pos: [60, 10, 430], tgt: [18, -6, -6], min: 90, max: 700, cut: -4, auto: false },
  { name: 'Cochlea', cap: 'Cut-away cochlea (≈2.6 turns). The array sits in the scala tympani.', pos: null, tgt: null, min: 9, max: 120, cut: -4, auto: false },
  { name: 'Array', cap: 'Contacts fire in turn. Green membrane = covered, red = dead zone.', pos: null, tgt: null, min: 4, max: 60, cut: -4, auto: false },
  { name: 'Unroll', cap: '', pos: null, tgt: null, min: 10, max: 160, cut: -4, auto: false },
];
function cochView(dist, side = 1) { // camera looking into the cut-away, from the apex side
  const ax = new THREE.Vector3(0, 1, 0).transformDirection(coch.matrixWorld);
  const n = cochCut.normal.clone();
  const dir = n.clone().multiplyScalar(-0.6 * side).addScaledVector(ax, -1).normalize();
  return EAR.clone().addScaledVector(dir, dist);
}
let transitioning = false, tw = null, cutNow = 140, cutTarget = 140;
export function goStage(i, instant = false) {
  i = Math.max(0, Math.min(STAGES.length - 1, i)); const S = STAGES[i]; state.stage = i;
  let pos, tgt;
  if (i <= 1) { pos = new THREE.Vector3(...S.pos); tgt = new THREE.Vector3(...S.tgt); }
  else if (i === 2) { tgt = EAR.clone().add(new THREE.Vector3(0, -2.6, 0)); pos = cochView(25).add(new THREE.Vector3(0, -2.6, 0)); }
  else { tgt = EAR.clone().add(new THREE.Vector3(0, -1.6, 0)); pos = cochView(19).add(new THREE.Vector3(0, -1.6, 0)); }
  if (i === 4) { buildStraight(pos, tgt); const D = camera.aspect < 1 ? 64 : 36; pos = tgt.clone().add(pos.clone().sub(tgt).normalize().multiplyScalar(D));
    const upv = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().lookAt(pos, tgt, camera.up), 1).multiplyScalar(-D * (camera.aspect < 1 ? 0.13 : 0.06)); pos.add(upv); tgt = tgt.clone().add(upv); }
  controls.autoRotate = S.auto; controls.minDistance = 0.01; controls.maxDistance = 1e5;
  cutTarget = S.cut;
  if (i !== 4 && (unroll.u > 0 || unroll.run || unroll.pend)) { unroll.run = null; unroll.pend = false; setUnroll(0); }
  if (i === 2) { insAnim = null; setInsertion(0); }
  if (i === 3 && insertion < state.L) runInsertion(true);
  if (i === 4) { insAnim = null; setInsertion(state.L + 0.3); if (unroll.u < 0.99) unroll.pend = true; }
  tw = { t: 0, dur: instant ? 0.001 : (i >= 2 && state.prev <= 1 ? 2.4 : 1.6), p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, S };
  transitioning = true; state.prev = i;
  camera.near = i <= 1 ? 1 : 0.05; camera.updateProjectionMatrix();
  state.listeners.forEach(f => f(state));
}
let insAnim = null;
export function runInsertion(fast) { insertion = 0; setInsertion(0); insAnim = { t: 0, speed: fast ? 16 : 7.5 }; }

/* ---------------- gyro tilt ---------------- */
const tilt = { on: false, x: 0, y: 0, tx: 0, ty: 0, base: null };
// Tilt: works from deviceorientation, or from gravity in devicemotion when orientation is unavailable.
// On iPhone both permissions must be requested inside the tap, before any await.
function screenAngle() { return (screen.orientation && screen.orientation.angle) || window.orientation || 0; }
function applyTilt(lr, fb) {              // lr, fb: degrees of left/right and front/back lean
  if (!tilt.on) return; tilt.seen = true;
  if (!tilt.base) tilt.base = { lr, fb };
  tilt.tx = THREE.MathUtils.clamp((lr - tilt.base.lr) * 2.3, -55, 55) * Math.PI / 180;
  tilt.ty = THREE.MathUtils.clamp((fb - tilt.base.fb) * 1.6, -35, 35) * Math.PI / 180;
}
function onOrient(e) { if (e.beta == null || e.gamma == null) return; tilt.gotOrient = true; const a = screenAngle(); let lr = e.gamma, fb = e.beta; if (a === 90) { lr = e.beta; fb = -e.gamma; } else if (a === -90 || a === 270) { lr = -e.beta; fb = e.gamma; } applyTilt(lr, fb); }
function onMotion(e) { if (tilt.gotOrient) return; const g = e.accelerationIncludingGravity; if (!g || g.x == null) return; const lr = Math.atan2(g.x, Math.hypot(g.y, g.z)) * 180 / Math.PI * -1, fb = Math.atan2(g.y, g.z) * 180 / Math.PI; applyTilt(lr, fb); }
function tryGenericSensor() {
  if (tilt.gs) return; const S = window.GravitySensor || window.Accelerometer; if (!S) return;
  try { const g = new S({ frequency: 30 }); g.addEventListener('reading', () => { if (tilt.gotOrient || g.x == null) return; tilt.gsReads = (tilt.gsReads || 0) + 1; const lr = -Math.atan2(g.x, Math.hypot(g.y, g.z)) * 180 / Math.PI, fb = Math.atan2(g.y, g.z) * 180 / Math.PI; applyTilt(lr, fb); });
    g.addEventListener('error', e => { tilt.sensorErr = (e.error && e.error.name) || 'error'; }); g.start(); tilt.gs = g; } catch (e) { tilt.sensorErr = e.name; }
}
export function enableTilt() {
  const asks = [];
  try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) asks.push(DeviceOrientationEvent.requestPermission()); } catch (e) {}
  try { if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) asks.push(DeviceMotionEvent.requestPermission()); } catch (e) {}
  // listen right away and judge by whether readings actually arrive (some browsers report 'denied' yet still send them)
  if (!tilt.listening) { window.addEventListener('deviceorientation', onOrient); window.addEventListener('deviceorientationabsolute', onOrient); window.addEventListener('devicemotion', onMotion); tilt.listening = true; }
  tryGenericSensor();
  tilt.on = true; tilt.base = null; tilt.seen = false;
  return Promise.allSettled(asks).then(rs => new Promise(res => setTimeout(() => {
    if (tilt.seen) return res('on');
    tilt.on = false; const denied = rs.length && !rs.some(r => r.status === 'fulfilled' && r.value === 'granted');
    res(denied || /NotAllowed|Security/.test(tilt.sensorErr || '') ? 'denied' : 'nosensor');
  }, 2000)));
}
export function disableTilt() { tilt.on = false; tilt.tx = tilt.ty = 0; }
export function recenterTilt() { tilt.base = null; }

/* ---------------- loop ---------------- */
const clock = new THREE.Clock(); let visible = true, fpsT = 0, fpsN = 0, tuned = false;
new IntersectionObserver(e => { visible = e[0].isIntersecting; }, { threshold: 0.02 }).observe(wrap);
let fireT = 0, fireIdx = 0;
const savedP = new THREE.Vector3(), savedQ = new THREE.Quaternion(), off = new THREE.Vector3(), qx = new THREE.Quaternion(), qy = new THREE.Quaternion();
function loop() {
  requestAnimationFrame(loop);
  const rawDt = Math.min(clock.getDelta(), 0.5), dt = Math.min(rawDt, 0.05);
  if (!visible || document.hidden) return;
  const t = clock.elapsedTime;
  headFade += ((state.stage >= 2 ? 0 : 1) - headFade) * Math.min(1, rawDt * 3);
  const deep = state.stage >= 2 ? 1 : 0; bloom.threshold += ((deep ? 0.86 : 0.32) - bloom.threshold) * Math.min(1, dt * 4); bloom.strength += ((deep ? 0.5 : 0.55) - bloom.strength) * Math.min(1, dt * 4);
  headGroup.visible = headFade > 0.01;
  holoMats.forEach(m => { m.uniforms.uTime.value = t; m.uniforms.uOpacity.value = m.userData.base * headFade; });
  // slice sweep
  cutNow += (cutTarget - cutNow) * Math.min(1, rawDt * 1.8);
  cutPlane.constant = cutNow; holoMats.forEach(m => m.uniforms.uCut.value.set(0, 0, -1, cutNow));
  if (headDots) {
    headDots.material.opacity = headFade * (0.08 + 0.22 * Math.min(1, Math.max(0, (cutNow - 20) / 100)));
    const u = headDots.material.uniforms;   // bust dot shader: same opacity, sized like PointsMaterial
    if (u) {
      u.uOpacity.value = headDots.material.opacity; u.uScale.value = renderer.domElement.height / 2;
      // far side dimmed only while the head is whole; fades out as the slice opens (stage 02 looks into the back half)
      const whole = Math.min(1, Math.max(0, (cutNow - 20) / 100)), back = 1 - (1 - BACK) * whole;
      u.uBack.value = back; bustBackMats.forEach(m => { m.uniforms.uBack.value = back; });
    }
  }
  ear.visible = cutNow < 60 || state.stage >= 1; context.visible = state.stage <= 1; context2.visible = state.stage <= 1;
  const k3 = Math.min(1, rawDt * 3); if (unroll.u === 0) bone.opacity += ((state.stage === 3 ? 0.07 : 0.3) - bone.opacity) * k3; if (unroll.u === 0) duct.opacity += ((state.stage === 3 ? 0.1 : 0.38) - duct.opacity) * k3;
  // camera tween
  if (tw) {
    tw.t += rawDt / tw.dur; const k = ease(Math.min(1, tw.t));
    camera.position.lerpVectors(tw.p0, tw.p1, k); controls.target.lerpVectors(tw.t0, tw.t1, k);
    if (tw.t >= 1) { const d = camera.position.distanceTo(controls.target); controls.minDistance = Math.min(tw.S.min, d * 0.4); controls.maxDistance = Math.max(tw.S.max, d * 1.5); tw = null; transitioning = false; }
  }
  // insertion animation (game-like: contacts click in one by one)
  if (insAnim) { insAnim.t += rawDt; const s = Math.min(state.L + 0.3, insAnim.t * insAnim.speed); setInsertion(s); contacts.forEach(c => { const sc = c.x - (state.L - Math.min(s, state.L)); if (sc >= 0 && !c.inP) { c.inP = 1; c.pop = 1; } }); if (s >= state.L + 0.3) { insAnim = null; contacts.forEach(c => c.inP = 0); window.dispatchEvent(new Event('cim:inserted')); } }
  if (unroll.pend && !tw) { unroll.pend = false; unroll.run = { t: 0 }; }
  if (unroll.run) { unroll.run.t += rawDt; const k = ease(Math.min(1, Math.max(0, (unroll.run.t - 0.15) / 1.6))); setUnroll(k); if (unroll.run.t > 2.4) unroll.run = null; }
  // firing sequence
  if (state.stage >= 2 && !insAnim) { fireT += dt; const per = state.stage === 3 ? 0.11 : 0.18; if (fireT > per) { fireT = 0; fireIdx = (fireIdx + 1) % Math.max(1, contacts.length); const c = contacts[fireIdx]; if (c) c.fire = 1; } }
  const hs = 2.4 / state.lam; // halo size follows the decay length 1/lambda
  for (const c of contacts) {
    c.fire = Math.max(0, c.fire - dt * 3.2); c.pop = Math.max(0, c.pop - dt * 2.5);
    const base = state.stage >= 2 ? 0.16 : 0;
    c.halo.material.opacity = Math.min(1, base + c.fire * 0.95 + c.pop);
    const s = hs * (0.55 + 0.45 * c.fire) * (1 + c.pop * 0.6); c.halo.scale.set(s, s, s);
    c.mesh.material.emissive.copy(c.over ? RED : CYAN).multiplyScalar(c.fire * 0.9 + c.pop);
  }
  pulseDeadZones(performance.now() / 1000);
  controls.update();
  tilt.x += (tilt.tx - tilt.x) * Math.min(1, dt * 6); tilt.y += (tilt.ty - tilt.y) * Math.min(1, dt * 6);
  // apply tilt as a temporary orbit offset (does not fight the touch controls)
  savedP.copy(camera.position); savedQ.copy(camera.quaternion);
  if (Math.abs(tilt.x) + Math.abs(tilt.y) > 1e-4) {
    off.subVectors(camera.position, controls.target);
    qx.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -tilt.x);
    const right = new THREE.Vector3().crossVectors(off, camera.up).normalize(); qy.setFromAxisAngle(right, tilt.y);
    off.applyQuaternion(qx).applyQuaternion(qy); camera.position.copy(controls.target).add(off); camera.lookAt(controls.target);
  }
  composer.render(dt);
  drawLabels();
  camera.position.copy(savedP); camera.quaternion.copy(savedQ);
  // auto-tune: drop resolution on slow phones
  if (!tuned) { fpsT += dt; fpsN++; if (fpsT > 2.5) { tuned = true; if (fpsN / fpsT < 40 && DPR > 1.25) { DPR = 1.25; renderer.setPixelRatio(DPR); composer.setPixelRatio(DPR); resize(); } } }
}

export async function start() {
  resize();
  rebuildContacts(); updateField();
  await loadHead();
  goStage(0, true);
  loop();
  window.__hero = { isUnrolled: () => unroll.u > 0.5, tiltState: () => ({ on: tilt.on, seen: !!tilt.seen, x: +tilt.x.toFixed(3), tx: +tilt.tx.toFixed(3) }), THREE, camera, controls, state, goStage, contacts: () => contacts, renderer, ear, coch, EAR, headGroup, tw: () => tw, setTw: v => { tw = v; } };
}
