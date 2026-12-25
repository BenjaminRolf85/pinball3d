// ROTORSTURM in the 3D scene: the flowing river with its boats, and everything that belongs to a
// flight: the helicopter under the player's control, rope and hook, landing zones with waiting
// soldiers and signal smoke, the fuel ring and the flak.

import * as THREE from 'three';
import { cssColor } from './playfieldArt.js';

const MM = 0.001, TAU = Math.PI * 2;
const tok = (n, f) => new THREE.Color(cssColor(n, f));

const arcMat = (col) => new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 }, uA: { value: 1 }, uCol: { value: col } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: 'uniform float uK,uA; uniform vec3 uCol; varying vec2 vP; void main(){ float a=fract(atan(vP.x,vP.y)/6.28318+1.0); gl_FragColor=vec4(uCol,uA*(a<uK?0.95:0.16)); }' });

export function installRotor(R, find) {
  const X = { k: 0, zones: [], flak: [], v: new THREE.Vector3(), up: new THREE.Vector3() }, f = R.L.flows[0], add = (o) => { R.scene.add(o); return o; };
  // ---- river surface: a ribbon along the course, water flows in the shader
  const curve = new THREE.CatmullRomCurve3(f.pts.map(([x, y]) => R.wmm(x, y, 1.1)));
  const N = 90, pos = [], uv = [], idx = [], P = curve.getSpacedPoints(N), len = curve.getLength();
  P.forEach((p, i) => {
    const q = P[Math.min(N, i + 1)], o = P[Math.max(0, i - 1)], dx = q.x - o.x, dz = q.z - o.z, l = Math.hypot(dx, dz), w = f.w * 0.5 * MM;
    for (const s of [-1, 1]) { pos.push(p.x - (dz / l) * w * s, 0.0011, p.z + (dx / l) * w * s); uv.push((s + 1) / 2, (i / N) * len); }
    if (i < N) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  X.water = { uT: { value: 0 }, uGi: { value: 1 }, uLen: { value: len }, uDeep: { value: tok('--river-deep', '#0f3a38') }, uLight: { value: tok('--river-light', '#5fb8a4') }, uFoam: { value: tok('--river-foam', '#dff2e6') } };
  const river = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: X.water, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uT,uGi,uLen; uniform vec3 uDeep,uLight,uFoam; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=vU.x*2.0-1.0, mid=1.0-x*x; vec2 p=vec2(vU.x*5.0,(vU.y*46.0)-uT*(1.4+1.1*mid));
        float a=n(p)*0.6+n(p*2.3+7.0)*0.4; float w=n(vec2(p.x*2.2,p.y*0.7)+a*1.5);
        vec3 c=mix(uDeep,uLight,smoothstep(0.35,0.85,w)*0.55);
        float rapids=smoothstep(0.72,1.0,vU.y/uLen); float foam=smoothstep(0.66-0.16*rapids,0.80,w)*(0.35+0.65*rapids)+smoothstep(0.80,0.97,abs(x)+0.22*(a-0.5))*0.5;
        c=mix(c,uFoam,min(0.8,foam*0.7)); float ends=smoothstep(0.0,0.03,vU.y)*smoothstep(uLen,uLen-0.03,vU.y);
        gl_FragColor=vec4(c*(0.35+0.65*uGi),0.9*ends*smoothstep(1.0,0.93,abs(x)+0.1*(a-0.5))); }` })));
  river.renderOrder = 1;
  X.river = river;
  // warm light in the tunnel, brighter while somebody is down there
  X.lamp = add(new THREE.PointLight(tok('--lantern', '#ffb45a'), 0.02, 0.2, 1.6)); const T = R.L.rotor.tunnel; R.wmm((T.x0 + T.x1) / 2, T.y0 + 78, -8, X.lamp.position);
  X.boats = [0, 1].map((i) => find(`boat_${i}`)); X.sink = [0, 0]; X.rock = [0, 0];
  // ---- flight gear
  const rope = new THREE.CylinderGeometry(0.0006, 0.0006, 1, 5); rope.translate(0, 0.5, 0);
  X.rope = add(new THREE.Mesh(rope, new THREE.MeshStandardMaterial({ color: 0x1c1a14, roughness: 0.9 }))); X.rope.visible = false;
  X.fuel = add(new THREE.Mesh(new THREE.RingGeometry(0.030, 0.0345, 48), arcMat(tok('--rotor-signal', '#f2c230')))); X.fuel.rotation.x = -Math.PI / 2; X.fuel.visible = false; X.fuel.renderOrder = 4;
  const body = new THREE.MeshStandardMaterial({ color: tok('--soldier', '#66743a'), roughness: 0.8 }), skin = new THREE.MeshStandardMaterial({ color: tok('--soldier-skin', '#c08e68'), roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const G = new THREE.Group(), man = new THREE.Group();
    const cap = (r, l, m, x, y, z, rz = 0) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 3, 8), m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = true; man.add(o); return o; };
    cap(0.0022, 0.007, body, -0.0026, 0.0055, 0); cap(0.0022, 0.007, body, 0.0026, 0.0055, 0); cap(0.0045, 0.008, body, 0, 0.0165, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 12, 10), skin); head.position.y = 0.0268; const hat = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 12, 6, 0, TAU, 0, Math.PI / 2), body); hat.position.y = 0.0272; man.add(head, hat);
    X[`arm${i}`] = [cap(0.0015, 0.0075, body, -0.0062, 0.0245, 0, 0.5), cap(0.0015, 0.0075, body, 0.0062, 0.0245, 0, -0.5)];
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.0385, 44), arcMat(tok('--zone', '#9cff7a'))); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.0026; ring.renderOrder = 4;
    G.add(man, ring); G.visible = false; add(G);
    X.zones.push({ G, man, ring, lift: 0 });
  }
  for (let i = 0; i < 4; i++) { const m = add(new THREE.Mesh(new THREE.RingGeometry(0.036, 0.041, 40), arcMat(tok('--lamp-red', '#ff3b2a')))); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4; X.flak.push(m); }
  X.smoke = tok('--zone', '#9cff7a');
  return X;
}

export function frameRotor(R, X, dt, game) {
  const t = R.time, H = R.parts.heli, f = game.flight, w = game.winch;
  X.water.uT.value = t; X.water.uGi.value = R.gi;
  (game.boats || []).forEach((b, i) => {
    const o = X.boats[i]; if (!o) return;
    X.sink[i] += ((b.out > 0 ? 1 : 0) - X.sink[i]) * Math.min(1, dt * 2.5); X.rock[i] = Math.max(0, X.rock[i] - dt * 1.6);
    R.lmm(b.m.x * 1000, b.m.y * 1000, 1 - 32 * X.sink[i], o.position); o.visible = X.sink[i] < 0.97;
    o.rotation.set(Math.sin(t * 2 + i) * 0.05 + Math.sin(t * 22) * 0.25 * X.rock[i], b.a + (b.dir < 0 ? Math.PI : 0), Math.sin(t * 1.6 + i * 2) * 0.04 + X.sink[i] * 0.6, 'YXZ');
  });
  const down = game.phys.balls.some((q) => q.level === 0);
  X.lampK = (X.lampK || 0) + ((down ? 1 : 0) - (X.lampK || 0)) * Math.min(1, dt * 3);
  X.lamp.intensity = (0.013 + 0.012 * X.lampK) * (1 + 0.06 * Math.sin(t * 11) + 0.05 * Math.sin(t * 7.3));
  R.glow('tunnel_lamp_glow', 0.8 + 0.7 * X.lampK + 0.1 * Math.sin(t * 11));
  // helicopter: flown, on the winch, or left to the renderer's idle animation
  const act = f || w;
  X.k += ((act ? 1 : 0) - X.k) * Math.min(1, dt * (act ? 6 : 2.2));
  if (H.o && X.k > 0.004) {
    if (f) { X.x = f.x; X.y = f.y; X.z = f.z; X.vx = f.vx; } else if (w && w.hx !== undefined) { X.x = w.hx; X.y = w.hy; X.z = 135; X.vx = (X.vx || 0) * 0.95; }
    if (X.x !== undefined) {
      R.lmm(X.x, X.y, X.z + 6 + Math.sin(t * 2.3) * 2, X.v);
      H.o.position.lerp(X.v, X.k);
      const hurt = f && f.hurt > 0 ? Math.sin(t * 38) * 0.22 * f.hurt : 0;
      H.o.rotation.z += (-(X.vx || 0) * 0.0016 + hurt - H.o.rotation.z) * X.k; H.o.rotation.x += (0.1 - H.o.rotation.x) * X.k * 0.6; H.o.rotation.y += (-(X.vx || 0) * 0.0012 - H.o.rotation.y) * X.k;
      if (act) H.boost = 0.6;
    }
  }
  const b = (f && f.ball) || (w && w.t > 0.5 && w.ball);
  X.rope.visible = !!b && !!H.o;
  if (X.rope.visible) { R.w(b.x, b.y, (b.z || 0) + 0.026, X.v); X.rope.position.copy(X.v); H.o.getWorldPosition(X.up).sub(X.v); const l = X.up.length(); X.rope.scale.set(1, l, 1); X.rope.quaternion.setFromUnitVectors(X.fwd || (X.fwd = new THREE.Vector3(0, 1, 0)), X.up.divideScalar(l || 1)); }
  X.fuel.visible = !!f && f.phase === 'fly';
  if (X.fuel.visible) { const k = f.fuel / f.max; R.wmm(f.x, f.y, 3, X.fuel.position); X.fuel.material.uniforms.uK.value = k; X.fuel.material.uniforms.uA.value = k < 0.3 ? 0.55 + 0.45 * Math.sin(t * 12) : 0.9; }
  X.zones.forEach((Z, i) => {
    const z = f && f.zones[i];
    if (z) { R.wmm(z.x, z.y, 0, Z.G.position); Z.now = z; }
    Z.lift += ((z && z.done ? 1 : 0) - Z.lift) * Math.min(1, dt * 3);
    Z.G.visible = !!z && Z.lift < 0.96;
    if (!Z.G.visible) { if (!z) Z.lift = 0; return; }
    Z.man.position.y = Z.lift * 0.1; Z.man.rotation.y = t * 0.3 + i;
    X[`arm${i}`].forEach((a, q) => { a.rotation.z = (q ? -1 : 1) * (0.5 + 0.45 * Math.sin(t * 9 + i)); });
    Z.ring.material.uniforms.uK.value = Math.max(0.001, z.k); Z.ring.material.uniforms.uA.value = (0.75 + 0.25 * Math.sin(t * 6 + i)) * (1 - Z.lift);
    if (!z.done && Math.random() < dt * 16) { X.up.set((Math.random() - 0.5) * 0.03, 0.13 + Math.random() * 0.08, -0.03); R.emit(3, X.v.copy(Z.G.position).add(X.o || (X.o = new THREE.Vector3(0.02, 0.004, -0.012))), X.up, 1.1, 0.022, X.smoke); }
  });
  X.flak.forEach((m, i) => {
    const k = f && f.flak[i]; m.visible = !!k;
    if (k) { R.wmm(k.x, k.y, 2.4, m.position); m.scale.setScalar(1 + k.t * 0.5); m.material.uniforms.uK.value = 1 - k.t / 1.15; }
  });
}

export function flakBurst(R, e) {
  const p = R.w(e.x, e.y, 0.132), v = new THREE.Vector3(), g = new THREE.Color(0.32, 0.3, 0.28);
  for (let i = 0; i < 9; i++) { v.set((Math.random() - 0.5) * 0.24, (Math.random() - 0.4) * 0.2, (Math.random() - 0.5) * 0.24); R.emit(3, p, v, 0.8 + Math.random() * 0.5, 0.035, g); }
  R.sparksW(p, 12, R.colors.orange, 0);
}
