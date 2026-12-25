// RIFFGEWITTER in the 3D scene: the guitar solo (two strings on the playfield, notes running down to
// the flippers, strike rings that pulse with the beat) and Roxy, the singer on her little show stage.
// The crowd itself lives in render-extras.js.

import * as THREE from 'three';
import { cssColor } from './playfieldArt.js';

const MM = 0.001, LEAD = 1.7, POOL = 28;
const tok = (n, f) => new THREE.Color(cssColor(n, f));

export function installRiff(R) {
  const L = R.L.solo, G = new THREE.Group(), X = { on: 0, flash: { L: 0, R: 0 }, miss: { L: 0, R: 0 }, beat: 0, group: G, sides: {} };
  G.visible = false;
  for (const side of ['L', 'R']) {
    const [[x0, y0], [x1, y1]] = L[side], col = side === 'L' ? tok('--solo-l', '#ff5a2e') : tok('--solo-r', '#4aa8ff');
    const a = R.wmm(x0, y0, 0), b = R.wmm(x1, y1, 0), len = a.distanceTo(b), yaw = Math.atan2(b.x - a.x, b.z - a.z);
    // fretboard lane with frets and a string
    const u = { uT: { value: 0 }, uOn: { value: 0 }, uHit: { value: 0 }, uCol: { value: col } };
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(0.046, len + 0.02), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uT,uOn,uHit; uniform vec3 uCol; varying vec2 vU;
        void main(){ float x=abs(vU.x-0.5)*2.0; float edge=smoothstep(0.86,0.94,x)*smoothstep(1.0,0.96,x);
          float fret=smoothstep(0.47,0.5,abs(fract(vU.y*9.0+uT*1.06)-0.5)); float str=smoothstep(0.05+0.05*uHit,0.0,x);
          vec3 c=vec3(0.012,0.008,0.014)+uCol*(edge*0.9+fret*0.16+str*(0.35+uHit)); float a=uOn*(0.80+0.2*max(edge,str))*smoothstep(1.0,0.86,vU.y);
          gl_FragColor=vec4(c,a); }` }));
    lane.rotation.order = 'YXZ'; lane.rotation.set(-Math.PI / 2, yaw + Math.PI, 0); lane.position.lerpVectors(a, b, 0.5).setY(0.0024); lane.renderOrder = 2;
    const ringM = new THREE.MeshBasicMaterial({ color: col.clone(), transparent: true });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0018, 8, 32), ringM); ring.rotation.x = -Math.PI / 2; ring.position.copy(b).setY(0.005);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.017, 28), new THREE.MeshBasicMaterial({ color: col.clone(), transparent: true, opacity: 0.2, depthWrite: false })); pad.rotation.x = -Math.PI / 2; pad.position.copy(b).setY(0.0036);
    const notes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.0145, 0.007, 20), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.1 }), POOL);
    const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.0015, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), POOL);
    notes.frustumCulled = caps.frustumCulled = false; notes.castShadow = true;
    G.add(lane, ring, pad, notes, caps);
    X.sides[side] = { a, b, u, ring, pad, notes, caps, col };
  }
  R.scene.add(G);
  X.m = new THREE.Matrix4(); X.v = new THREE.Vector3(); X.q = new THREE.Quaternion(); X.s = new THREE.Vector3();
  return X;
}

export function frameRiff(R, X, dt, game) {
  const s = game.solo;
  X.on += ((s ? 1 : 0) - X.on) * Math.min(1, dt * 5);
  X.group.visible = X.on > 0.01;
  X.beat = Math.max(0, X.beat - dt * 4);
  if (!X.group.visible) return;
  for (const side of ['L', 'R']) {
    const S = X.sides[side];
    X.flash[side] = Math.max(0, X.flash[side] - dt * 4); X.miss[side] = Math.max(0, X.miss[side] - dt * 4);
    S.u.uOn.value = X.on; S.u.uT.value = R.time; S.u.uHit.value = X.flash[side];
    S.ring.scale.setScalar(1 + 0.16 * X.beat + 0.35 * X.flash[side]); S.ring.material.opacity = X.on;
    S.ring.material.color.copy(S.col).multiplyScalar(0.8 + 0.7 * X.flash[side] - 0.5 * X.miss[side]);
    S.pad.material.opacity = X.on * (0.12 + 0.5 * X.flash[side] + 0.1 * X.beat);
    let n = 0;
    if (s) for (const q of s.notes) {
      if (q.side !== side || q.res === 'good' || q.res === 'perfect' || n >= POOL) continue;
      const k = 1 - (q.t - game.time) / LEAD;
      if (k < 0 || k > 1.1) continue;
      X.v.lerpVectors(S.a, S.b, k); X.v.y = 0.0065 + 0.002 * X.beat;
      const z = Math.min(1, k * 6) * (k > 1 ? Math.max(0, 1 - (k - 1) * 10) : 1) * (q.res === 'miss' ? 0.6 : 1);
      X.m.compose(X.v, X.q, X.s.setScalar(Math.max(0.001, z))); S.notes.setMatrixAt(n, X.m);
      X.v.y += 0.0042 * z; X.m.compose(X.v, X.q, X.s); S.caps.setMatrixAt(n, X.m);
      n++;
    }
    S.notes.count = S.caps.count = n; S.notes.instanceMatrix.needsUpdate = S.caps.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Roxy: sways to the beat, follows the ball with her eyes, throws her head back when she laughs. When the
 * ball rushes through under the grate, the gust lifts her dress; it swings on a spring and settles again.
 * a = laughter 0..1, sh = the shaking that goes with it.
 */
export function frameRoxy(R, r, dt, a, sh, game) {
  const t = R.time, calm = R.reduced ? 0.4 : 1;
  const started = r.shriek > 0 && !r.gust;
  r.gust = r.shriek > 0;
  r.shriek = Math.max(0, r.shriek - dt);
  const p = r.shriek > 0 ? r.shriekLen - r.shriek : 99;
  const s = r.shriek > 0 ? Math.min(1, p * 9, r.shriek * 1.8) : 0; // the gust
  // skirt on a damped spring
  const want = s * (0.9 + 0.09 * Math.sin(t * 21) + 0.05 * Math.sin(t * 33)) + 0.05 + 0.035 * Math.sin(t * 1.4) + R.beatPulse * 0.05;
  r.sv = (r.sv || 0) + ((want - (r.sx || 0)) * 150 - (r.sv || 0) * 13) * Math.min(dt, 0.03);
  r.sx = (r.sx || 0) + r.sv * Math.min(dt, 0.03);
  for (const m of r.morphs) m.morphTargetInfluences[0] = Math.max(-0.04, Math.min(1.02, r.sx));
  if (r.skirt) { r.skirt.rotation.z = r.skirt0.z + Math.sin(t * 1.15) * 0.02 + Math.sin(t * 17) * 0.035 * s; r.skirt.rotation.x = r.skirt0.x + Math.sin(t * 13) * 0.03 * s; }
  // she keeps an eye on the ball
  let b = null;
  for (const q of game.phys.balls) if (q.mode === 'free' && !q.inShooter && (!b || q.y > b.y)) b = q;
  const X = R.L.roxy.x * MM, Y = R.L.roxy.y * MM;
  const look = b ? Math.max(-0.75, Math.min(0.75, Math.atan2(b.x - X, Math.max(0.05, Y - b.y + 0.12)))) : 0.3 * Math.sin(t * 0.45);
  r.look = (r.look || 0) + (look - (r.look || 0)) * Math.min(1, dt * 3);
  const beat = R.beatPulse, sway = Math.sin(t * 1.15);
  r.root.position.y = r.rootP.y + (p < 0.3 ? Math.sin((p / 0.3) * Math.PI) * 0.005 : 0) * calm;
  r.root.rotation.y = r.root0.y + 0.05 * sway + 0.10 * r.look + (p < 1.4 ? Math.sin(p * 7) * 0.13 * s * calm : 0);
  if (r.torso) {
    r.torso.rotation.z = r.torso0.z + 0.028 * sway + Math.sin(t * 2.3) * 0.008 + sh * 0.012;
    r.torso.rotation.x = r.torso0.x + 0.10 * s - 0.09 * a + sh * 0.018 + beat * 0.02;
    r.torso.rotation.y = r.torso0.y + 0.10 * r.look;
  }
  if (r.head) {
    r.head.rotation.y = r.head0.y + 0.55 * r.look;
    r.head.rotation.x = r.head0.x - 0.20 * a + 0.10 * s + beat * 0.05 + sh * 0.02;
    r.head.rotation.z = r.head0.z - 0.03 * sway + 0.06 * a;
  }
  if (r.arm) r.arm.rotation.z = r.arm0.z + Math.sin(t * 1.3) * 0.03 - 0.12 * a * Math.abs(Math.sin(t * 7)) - 0.10 * s;
  // the stage: warm grate, chase bulbs, sign, and glitter blown out of the grate
  R.glow('roxystage_grate_glow', 0.22 + 0.34 * s + 0.03 * Math.sin(t * 3)); R.glow('roxystage_bulbs_glow', 0.45 + 0.35 * beat + 0.35 * s * (Math.sin(t * 22) > 0 ? 1 : 0)); R.glow('roxystage_name_glow', 0.9 + 0.4 * beat + (Math.random() > 0.99 ? -0.5 : 0));
  if (started) r.puff = 0.55;
  if (r.puff > 0) {
    r.puff -= dt;
    const gold = r.gold || (r.gold = new THREE.Color(1.0, 0.78, 0.42)), v = r.pv || (r.pv = new THREE.Vector3()), u = r.pu || (r.pu = new THREE.Vector3());
    for (let k = 0; k < (R.quality === 'high' ? 3 : 1); k++) {
      R.w(X + (Math.random() - 0.5) * 0.04, Y + (Math.random() - 0.5) * 0.026, 0.040, v);
      u.set((v.x - (X - 0.26)) * 5 + (Math.random() - 0.5) * 0.1, 0.55 + Math.random() * 0.45, (Math.random() - 0.5) * 0.12);
      R.emit(2, v, u, 0.7 + Math.random() * 0.5, 0.003, gold);
    }
  }
}
