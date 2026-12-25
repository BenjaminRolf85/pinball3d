// RIFFGEWITTER in the 3D scene: the guitar solo (two strings on the playfield, notes running down to
// the flippers, strike rings that pulse with the beat). The crowd itself lives in render-extras.js.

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
