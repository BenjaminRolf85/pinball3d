// Living scenery per table: moving light pools on the playfield, the mirror ball and the crowd
// (Riffgewitter), camp fire and fireflies (Rotorsturm) and the hologram of the Earth (Erdabwehr).
// Presentation only.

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

// ------------------------------------------------------------------ table scenery
/** One concert-goer, ~34 mm tall, as two shapes: clothes (hips to shoulders, sleeves) and skin with hair. */
function fanGeometry() {
  const merge = (list) => {
    const parts = list.map(([g, x, y, z, rz = 0, sx = 1, sz = 1]) => { const q = g.toNonIndexed(); q.scale(sx, 1, sz); q.rotateZ(rz); q.translate(x, y, z); return q; });
    const out = new THREE.BufferGeometry();
    for (const n of ['position', 'normal']) {
      const arr = new Float32Array(parts.reduce((s, p) => s + p.attributes[n].array.length, 0)); let o = 0;
      for (const p of parts) { arr.set(p.attributes[n].array, o); o += p.attributes[n].array.length; }
      out.setAttribute(n, new THREE.BufferAttribute(arr, 3));
    }
    out.scale(MM, MM, MM);
    return out;
  };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 2, 7), ball = (r) => new THREE.SphereGeometry(r, 9, 7);
  return {
    cloth: merge([[cap(4.6, 9), 0, 13, 0, 0, 1.12, 0.78], [cap(2.1, 7), -2.4, 4.5, 0], [cap(2.1, 7), 2.4, 4.5, 0], [cap(1.65, 4.4), -6.4, 20.4, 0, 0.62], [cap(1.65, 4.4), 6.4, 20.4, 0, -0.62]]),
    skin: merge([[ball(3.4), 0, 25.6, 0.3, 0, 0.92, 1], [cap(1.15, 5.6), -9.0, 26.2, 0, 0.24], [cap(1.15, 5.6), 9.0, 26.2, 0, -0.24], [ball(1.5), -9.9, 30.6, 0], [ball(1.5), 9.9, 30.6, 0]]),
    hair: merge([[ball(3.75), 0, 26.5, -0.7, 0, 0.98, 0.95]]),
  };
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
    const fan = fanGeometry(), cloth = () => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, envMapIntensity: 0.5 });
    X.crowd = new THREE.InstancedMesh(fan.cloth, cloth(), spots.length); X.faces = new THREE.InstancedMesh(fan.skin, cloth(), spots.length); X.hairs = new THREE.InstancedMesh(fan.hair, cloth(), spots.length);
    for (const m of [X.crowd, X.faces, X.hairs]) { m.frustumCulled = false; m.castShadow = m === X.crowd; }
    const skins = ['--fan-skin-a', '--fan-skin-b', '--fan-skin-c'].map((n) => token(n, '#c08e68')), hairs = ['--fan-hair-a', '--fan-hair-b', '--fan-hair-c', '--fan-hair-d'].map((n) => token(n, '#2a1a12'));
    const cols = ['--crowd-a', '--crowd-b', '--crowd-c', '--crowd-d'].map((n) => token(n, '#33232b'));
    X.fans = spots.map(([x, y, side], i) => { X.crowd.setColorAt(i, cols[(i * 7) % 4]); X.faces.setColorAt(i, skins[(i * 5) % 3]); X.hairs.setColorAt(i, hairs[(i * 3 + (i >> 2)) % 4]); return { p: R.wmm(x, y, 41), side, ph: (i * 2.399) % TAU, s: 0.86 + ((i * 37) % 10) / 36 }; });
    group.add(X.crowd, X.faces, X.hairs);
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
    const want = X.party > 0 ? 1 : game.solo ? 0.8 : 0.16;
    U.uDisco.value.set(X.v.x, X.v.z, X.ball.rotation.y, U.uDisco.value.w + (want - U.uDisco.value.w) * Math.min(1, dt * 2));
    const amp = (busy ? 1 : game.state === 'playing' ? 0.55 : 0.3) * (R.reduced ? 0.3 : 1);
    const dive = game.surf ? R.w(game.surf.ball.x, game.surf.ball.y, 0, X.dv || (X.dv = new THREE.Vector3())) : null;
    X.clap = Math.max(0, (X.clap || 0) - dt * 4);
    X.fans.forEach((f, i) => {
      const hop = Math.max(0, Math.sin(t * (busy ? 9.4 : 6.6) + f.ph * 0.35)) * 0.006 * amp + R.beatPulse * 0.004 * amp;
      X.e.set(0, f.side * -Math.PI / 2 + Math.sin(t * 1.3 + f.ph) * 0.25, Math.sin(t * 2.6 + f.ph) * 0.12 * amp);
      X.v.copy(f.p); X.v.y += hop + X.clap * 0.004;
      // the fans under a stage diver stretch up and carry the ball
      const near = dive ? Math.max(0, 1 - Math.hypot(f.p.x - dive.x, f.p.z - dive.z) / 0.075) : 0;
      X.v.y += near * 0.009;
      X.m.compose(X.v, X.q.setFromEuler(X.e), X.s.set(f.s, f.s * (1 + near * 0.22), f.s)); X.crowd.setMatrixAt(i, X.m); X.faces.setMatrixAt(i, X.m); X.hairs.setMatrixAt(i, X.m);
    });
    X.crowd.instanceMatrix.needsUpdate = X.faces.instanceMatrix.needsUpdate = X.hairs.instanceMatrix.needsUpdate = true;
  } else if (id === 'rotor') {
    const heli = P.heli && P.heli.lift ? P.heli.lift : 0, fl = game.flight;
    spot(0, 230 + Math.sin(t * 0.37) * 140, 590 + Math.sin(t * 0.61 + 1) * 210, 58, R.colors.white, 0.5); // watchtower searchlight
    if (fl) spot(1, fl.x, fl.y, 56, R.colors.white, 1.1); else spot(1, 130 + Math.sin(t * 0.8) * 60 * heli, 780 - 160 * heli, 48, R.colors.white, 0.15 + 0.6 * heli); // helicopter
    spot(2, 26, 250, 74, X.hot, 0.42 + 0.12 * Math.sin(t * 11) + 0.1 * Math.sin(t * 17.3)); // camp fire
    if (Math.random() < dt * 26) { X.up.set((Math.random() - 0.5) * 0.03, 0.09 + Math.random() * 0.07, (Math.random() - 0.5) * 0.03); R.emit(1, X.v.copy(X.fire).setY(X.fire.y + 0.006), X.up, 0.3 + Math.random() * 0.25, 0.013 + Math.random() * 0.008, X.hot); }
    const a = X.fly.geo.attributes.position; X.fly.base.forEach(([x, y, z, ph], i) => a.setXYZ(i, x + Math.sin(t * 0.31 + ph) * 0.05, y + Math.sin(t * 0.7 + ph * 2) * 0.02, z + Math.cos(t * 0.27 + ph) * 0.05)); a.needsUpdate = true;
    X.fly.u.uTime.value = t;
  } else if (id === 'alien') {
    const A = R.L.alien, beam = P.ship ? P.ship.beamV : 0;
    spot(0, A.beamPad.x, A.beamPad.y, 60, R.colors.green, 0.25 + beam * 0.8);
    for (let i = 0; i < 2; i++) spot(1 + i, (i ? 400 : 80) + Math.sin(t * 0.5 + i * 2) * 60, 600 + Math.sin(t * 0.33 + i * 3) * 260, 52, i ? R.colors.blue : R.colors.green, busy ? 0.8 : 0.35);
    X.globe.rotation.y = t * 0.35; X.globe.position.y = 0.092 + Math.sin(t * 1.1) * 0.002;
    X.holoU.uTime.value = t; X.holoU.uAlert.value += (((game.charge && Math.min(game.charge.L, game.charge.C, game.charge.R) === 0) ? 1 : 0) - X.holoU.uAlert.value) * Math.min(1, dt * 3);
  }
}
