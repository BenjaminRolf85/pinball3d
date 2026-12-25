// Living scenery per table: moving light pools on the playfield, the mirror ball and the crowd
// (Riffgewitter), camp fire and fireflies (Rotorsturm), the hologram of the Earth (Erdabwehr),
// and the printed acrylic plate of the upper playfield. Presentation only.

import * as THREE from 'three';
import { cssColor } from './playfieldArt.js';

const MM = 0.001;
const TAU = Math.PI * 2;
const token = (n, f) => new THREE.Color(cssColor(n, f));
export const SPOTS = 5;

export function lightUniforms() {
  return {
    uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 0.1, 0)) },
    uSpotC: { value: Array.from({ length: SPOTS }, () => new THREE.Color(0, 0, 0)) },
    uDisco: { value: new THREE.Vector4(0, 0, 0, 0) }, // x, z, angle, strength
    uDiscoA: { value: token('--room-a', '#ff5a1f') }, uDiscoB: { value: token('--room-b', '#3aa0ff') },
  };
}

// ------------------------------------------------------------------ the deck's acrylic plate
function deckArt(R, D, circle) {
  const s = 6, x0 = circle ? circle.x - circle.r : D.x0 - 6, x1 = circle ? circle.x + circle.r : D.x1 + 6;
  const y0 = circle ? circle.y - circle.r : D.y0 - 20, y1 = circle ? circle.y + circle.r : D.y1 + 6;
  const cv = document.createElement('canvas'); cv.width = (x1 - x0) * s; cv.height = (y1 - y0) * s;
  const c = cv.getContext('2d');
  c.setTransform(s, 0, 0, -s, -x0 * s, y1 * s);
  const a = cssColor('--deck-a', '#ffb347'), b = cssColor('--deck-b', '#7fd6ff');
  const cx = (D.x0 + D.x1) / 2, mid = (D.y0 + D.y1) / 2;
  if (circle) {
    // command deck: glyph rings and a grid of light
    for (const [r, w, al] of [[circle.r - 3, 2.4, 0.95], [circle.r - 12, 0.7, 0.7], [44, 0.8, 0.55], [26, 0.6, 0.5]]) { c.globalAlpha = al; c.strokeStyle = a; c.lineWidth = w; c.beginPath(); c.arc(circle.x, circle.y, r, 0, TAU); c.stroke(); }
    c.lineWidth = 3.2; c.strokeStyle = b;
    for (let i = 0; i < 24; i++) { if (i % 5 === 0) continue; const q = (i / 24) * TAU; c.globalAlpha = 0.75; c.beginPath(); c.arc(circle.x, circle.y, circle.r - 7.5, q, q + 0.16); c.stroke(); }
    c.globalAlpha = 0.35; c.lineWidth = 0.5; c.strokeStyle = a;
    for (let i = 0; i < 12; i++) { const q = (i / 12) * TAU; c.beginPath(); c.moveTo(circle.x + Math.cos(q) * 26, circle.y + Math.sin(q) * 26); c.lineTo(circle.x + Math.cos(q) * (circle.r - 12), circle.y + Math.sin(q) * (circle.r - 12)); c.stroke(); }
  } else {
    // rooftop stage: warm edge print, sun rays, a bolt in the middle
    c.beginPath(); D.outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.save(); c.clip();
    c.globalAlpha = 0.07; c.fillStyle = a;
    for (let i = 0; i < 22; i++) { const p = (i / 22) * TAU, q = p + TAU / 44; c.beginPath(); c.moveTo(cx, mid); c.lineTo(cx + Math.cos(p) * 200, mid + Math.sin(p) * 200); c.lineTo(cx + Math.cos(q) * 200, mid + Math.sin(q) * 200); c.closePath(); c.fill(); }
    c.restore();
    c.lineJoin = 'round';
    for (const [w, col, al] of [[6, a, 0.8], [1.8, b, 0.9]]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); D.outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.stroke(); }
    c.globalAlpha = 0.4; c.fillStyle = b; c.beginPath();
    [[5, 24], [-12, -2], [-2, -2], [-7, -24], [12, 5], [2, 5]].forEach(([x, y], i) => (i ? c.lineTo(cx + x, mid + y) : c.moveTo(cx + x, mid + y))); c.closePath(); c.fill();
  }
  c.globalAlpha = 1;
  return { cv, x0, x1, y0, y1 };
}

export function buildDeck(R) {
  const D = R.L.deck;
  if (!D) return null;
  const circle = D.plate === 'disc' ? { x: (D.x0 + D.x1) / 2, y: (D.y0 + D.y1) / 2 - 6, r: 90 } : null;
  const poly = circle ? Array.from({ length: 48 }, (_, i) => [circle.x + Math.cos((i / 48) * TAU) * circle.r, circle.y + Math.sin((i / 48) * TAU) * circle.r]) : D.outline;
  const art = deckArt(R, D, circle);
  const tex = new THREE.CanvasTexture(art.cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []);
  const pos = [], uv = [], nor = [], v = new THREE.Vector3();
  for (const [x, y] of poly) { R.wmm(x, y, D.z - 0.4, v); pos.push(v.x, v.y, v.z); nor.push(0, 1, 0); uv.push((x - art.x0) / (art.x1 - art.x0), (y - art.y0) / (art.y1 - art.y0)); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(tris.flat());
  const print = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const glass = new THREE.MeshStandardMaterial({ color: token('--deck-a', '#ffb347').multiplyScalar(0.25), transparent: true, opacity: 0.16, roughness: 0.06, metalness: 0, envMapIntensity: 1.1, depthWrite: false, side: THREE.DoubleSide });
  const plate = new THREE.Mesh(geo, glass), ink = new THREE.Mesh(geo, print);
  plate.renderOrder = 2; ink.renderOrder = 3;
  R.scene.add(plate, ink);
  return { print, glow: 0 };
}

// ------------------------------------------------------------------ table scenery
function fanGeometry() {
  // one concert-goer with raised arms, ~34 mm tall (non-indexed, merged by hand)
  const parts = [];
  const put = (g, x, y, z, rz = 0) => { const q = g.toNonIndexed(); q.rotateZ(rz); q.translate(x, y, z); parts.push(q); };
  put(new THREE.CapsuleGeometry(5, 11, 3, 8), 0, 10.5, 0);
  put(new THREE.SphereGeometry(4.1, 10, 8), 0, 25, 0);
  put(new THREE.CapsuleGeometry(1.6, 12, 2, 6), -6.4, 24, 0, 0.32);
  put(new THREE.CapsuleGeometry(1.6, 12, 2, 6), 6.4, 24, 0, -0.32);
  const out = new THREE.BufferGeometry();
  for (const n of ['position', 'normal']) {
    const arr = new Float32Array(parts.reduce((s, p) => s + p.attributes[n].array.length, 0)); let o = 0;
    for (const p of parts) { arr.set(p.attributes[n].array, o); o += p.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, 3));
  }
  out.scale(MM, MM, MM);
  return out;
}

export function buildExtras(R) {
  const X = { t: 0, party: 0 }, L = R.L, id = R.theme.id, group = new THREE.Group();
  R.scene.add(group);
  if (id === 'riff') {
    // mirror ball on an arm in front of the light truss
    const p = R.wmm(258, 940, 158);
    X.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.018, 4), new THREE.MeshStandardMaterial({ color: 0xe8ecf4, metalness: 1, roughness: 0.14, envMapIntensity: 1.5, flatShading: true }));
    X.ball.position.copy(p); X.ball.castShadow = true;
    const steel = new THREE.MeshStandardMaterial({ color: 0x9a9aa2, metalness: 1, roughness: 0.35 });
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.07, 6), steel); arm.rotation.x = Math.PI / 2; arm.position.set(p.x, p.y + 0.026, p.z - 0.035);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.01, 5), steel); rod.position.set(p.x, p.y + 0.022, p.z);
    group.add(X.ball, arm, rod);
    // the crowd along both side rails
    const spots = [];
    for (const side of [-1, 1]) for (let k = 0; k < 27; k++) { const y = 90 + k * 40; if ([640, 880].some((q) => Math.abs(y - q) < 26) || y > 1010) continue; spots.push([side < 0 ? -13 : L.table.W + 13, y, side]); }
    X.crowd = new THREE.InstancedMesh(fanGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, envMapIntensity: 0.5 }), spots.length);
    X.crowd.frustumCulled = false;
    const cols = ['--crowd-a', '--crowd-b', '--crowd-c', '--crowd-d'].map((n) => token(n, '#33232b'));
    X.fans = spots.map(([x, y, side], i) => { X.crowd.setColorAt(i, cols[(i * 7) % 4]); return { p: R.wmm(x, y, 41), side, ph: (i * 2.399) % TAU, s: 0.86 + ((i * 37) % 10) / 36 }; });
    group.add(X.crowd);
  }
  if (id === 'rotor') {
    X.fire = R.wmm(-12, 250, 42);
    const log = new THREE.MeshStandardMaterial({ color: 0x3a2413, roughness: 0.95 });
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.002, 0.018, 6), log); m.position.copy(X.fire); m.position.y += 0.004; m.rotation.set(0.9, (i / 5) * TAU, 0, 'YXZ'); group.add(m); }
    const N = 34; X.fly = { N, base: [], geo: new THREE.BufferGeometry() };
    X.fly.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    X.fly.geo.setAttribute('aPh', new THREE.BufferAttribute(new Float32Array(N), 1));
    for (let i = 0; i < N; i++) { const r = (k) => { const q = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return q - Math.floor(q); }; X.fly.base.push([(r(1) - 0.5) * 0.6, 0.05 + r(2) * 0.16, (r(3) - 0.62) * 1.0, r(4) * TAU]); X.fly.geo.attributes.aPh.array[i] = r(5) * TAU; }
    X.fly.u = { uScale: R.pMat.uniforms.uScale, uTime: { value: 0 }, uCol: { value: token('--firefly', '#d8ff7a') } };
    const pts = new THREE.Points(X.fly.geo, new THREE.ShaderMaterial({ uniforms: X.fly.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float aPh; uniform float uScale,uTime; varying float vA; void main(){ vA=pow(max(0.0,sin(uTime*0.9+aPh*3.0)),3.0); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(26.0,0.012*uScale/max(0.05,-mv.z)); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; gl_FragColor=vec4(uCol*vA*(0.55*pow(max(0.0,1.0-d),2.0)+0.8*smoothstep(0.3,0.1,d)),1.0); }' }));
    pts.frustumCulled = false; group.add(pts);
  }
  if (id === 'alien') {
    // hologram of the Earth above a projector on the right side rail
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.007, 20), new THREE.MeshStandardMaterial({ color: 0x30363f, metalness: 0.8, roughness: 0.35 }));
    R.wmm(534, 382, 44, base.position); group.add(base);
    X.holoU = { uTime: { value: 0 }, uCol: { value: token('--alien-cyan', '#38e8ff') }, uWarn: { value: token('--c-blood', '#ff2d55') }, uAlert: { value: 0 } };
    const holo = (geo, frag) => new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: X.holoU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vP,vN,vV; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }', fragmentShader: frag }));
    X.globe = holo(new THREE.SphereGeometry(0.03, 40, 28), `varying vec3 vP,vN,vV; uniform float uTime,uAlert; uniform vec3 uCol,uWarn;
      float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ vec3 p=normalize(vP); float land=smoothstep(0.50,0.56,0.6*n3(p*2.3+4.0)+0.4*n3(p*5.5+1.0));
      float lat=abs(fract(asin(p.y)*3.82)-0.5), lon=abs(fract(atan(p.x,p.z)*1.91)-0.5); float grid=max(smoothstep(0.46,0.5,lat),smoothstep(0.46,0.5,lon));
      float fr=pow(1.0-abs(dot(vN,vV)),2.0); float scan=0.75+0.25*sin(vP.y*2600.0-uTime*9.0);
      vec3 c=mix(uCol,uWarn,uAlert*(0.6+0.4*sin(uTime*8.0))); gl_FragColor=vec4(c*(land*0.42+grid*0.20+fr*0.5)*scan*(gl_FrontFacing?1.0:0.35),1.0); }`);
    R.wmm(534, 382, 92, X.globe.position);
    X.ray = holo(new THREE.CylinderGeometry(0.026, 0.006, 0.036, 24, 1, true), 'varying vec3 vP; uniform vec3 uCol; void main(){ gl_FragColor=vec4(uCol*0.13*(0.5-vP.y/0.036),1.0); }');
    R.wmm(534, 382, 66, X.ray.position);
    group.add(X.globe, X.ray);
  }
  X.m = new THREE.Matrix4(); X.q = new THREE.Quaternion(); X.e = new THREE.Euler(); X.s = new THREE.Vector3(); X.v = new THREE.Vector3(); X.up = new THREE.Vector3(); X.hot = new THREE.Color(1, 0.55, 0.12);
  return X;
}

/** Drives scenery and the light pools; U are the playfield's light uniforms. */
export function frameExtras(R, X, U, dt, game) {
  const t = R.time, id = R.theme.id, P = R.parts, S = U.uSpot.value, C = U.uSpotC.value;
  const busy = game.multiball || R.storm > 0;
  X.party = Math.max(0, X.party - dt);
  const spot = (i, x, y, r, col, k) => { R.wmm(x, y, 0, X.v); S[i].set(X.v.x, X.v.z, r * MM, 0); C[i].copy(col).multiplyScalar(k * (0.35 + 0.65 * R.gi)); };
  if (id === 'riff') {
    // four moving heads of the light truss
    const cols = [R.colors.red, R.colors.blue, R.colors.orange, R.colors.blue], sp = P.truss && P.truss.show > 0 || busy ? 1.7 : 0.45;
    for (let i = 0; i < 4; i++) spot(i, 100 + i * 105 + Math.sin(t * sp + i * 1.9) * 70, 560 + Math.cos(t * sp * 0.8 + i * 2.6) * 230, 62, cols[i], busy ? 0.85 : 0.45);
    X.ball.rotation.y += dt * (X.party > 0 ? 1.6 : 0.5);
    R.wmm(258, 780, 0, X.v);
    const want = X.party > 0 ? 1 : game.deck && game.deck.ballsUp ? 0.6 : 0.16;
    U.uDisco.value.set(X.v.x, X.v.z, X.ball.rotation.y, U.uDisco.value.w + (want - U.uDisco.value.w) * Math.min(1, dt * 2));
    const amp = (busy ? 1 : game.state === 'playing' ? 0.55 : 0.3) * (R.reduced ? 0.3 : 1);
    X.fans.forEach((f, i) => {
      const hop = Math.max(0, Math.sin(t * (busy ? 9.4 : 6.6) + f.ph * 0.35)) * 0.006 * amp + R.beatPulse * 0.004 * amp;
      X.e.set(0, f.side * -Math.PI / 2 + Math.sin(t * 1.3 + f.ph) * 0.25, Math.sin(t * 2.6 + f.ph) * 0.12 * amp);
      X.v.copy(f.p); X.v.y += hop;
      X.m.compose(X.v, X.q.setFromEuler(X.e), X.s.setScalar(f.s)); X.crowd.setMatrixAt(i, X.m);
    });
    X.crowd.instanceMatrix.needsUpdate = true;
  } else if (id === 'rotor') {
    const heli = P.heli && P.heli.lift ? P.heli.lift : 0;
    spot(0, 230 + Math.sin(t * 0.37) * 140, 590 + Math.sin(t * 0.61 + 1) * 210, 58, R.colors.white, 0.5); // watchtower searchlight
    spot(1, 130 + Math.sin(t * 0.8) * 60 * heli, 780 - 160 * heli, 48, R.colors.white, 0.15 + 0.6 * heli); // helicopter
    spot(2, 26, 250, 74, X.hot, 0.42 + 0.12 * Math.sin(t * 11) + 0.1 * Math.sin(t * 17.3)); // camp fire
    if (Math.random() < dt * 26) { X.up.set((Math.random() - 0.5) * 0.03, 0.09 + Math.random() * 0.07, (Math.random() - 0.5) * 0.03); R.emit(1, X.v.copy(X.fire).setY(X.fire.y + 0.006), X.up, 0.3 + Math.random() * 0.25, 0.013 + Math.random() * 0.008, X.hot); }
    const a = X.fly.geo.attributes.position; X.fly.base.forEach(([x, y, z, ph], i) => a.setXYZ(i, x + Math.sin(t * 0.31 + ph) * 0.05, y + Math.sin(t * 0.7 + ph * 2) * 0.02, z + Math.cos(t * 0.27 + ph) * 0.05)); a.needsUpdate = true;
    X.fly.u.uTime.value = t;
  } else if (id === 'alien') {
    const A = R.L.alien, beam = P.ship ? P.ship.beamV : 0;
    spot(0, A.beamPad.x, A.beamPad.y, 60, R.colors.green, 0.25 + beam * 0.8);
    for (let i = 0; i < 2; i++) spot(1 + i, (i ? 400 : 80) + Math.sin(t * 0.5 + i * 2) * 60, 600 + Math.sin(t * 0.33 + i * 3) * 260, 52, i ? R.colors.blue : R.colors.green, busy ? 0.8 : 0.35);
    X.globe.rotation.y = t * 0.35; X.globe.position.y = 0.092 + Math.sin(t * 1.1) * 0.002;
    X.holoU.uTime.value = t; X.holoU.uAlert.value += (((game.wave || game.counter || game.multiball) ? 1 : 0) - X.holoU.uAlert.value) * Math.min(1, dt * 3);
  }
}
