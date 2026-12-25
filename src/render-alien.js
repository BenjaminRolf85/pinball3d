// ERDABWEHR toys in the 3D scene: the hovering mothership with its tractor beam, the war robot,
// the tank in its emplacement, the human laser cannons, the radar and the small attack saucers.
// Also the invasion itself: marching invaders, energy barriers, wall portals and the gun's line of fire.
// Installed by the renderer when the alien table's model is loaded; driven every frame.

import * as THREE from 'three';
import { cssColor } from './playfieldArt.js';

const MM = 0.001;
const tok = (n, f) => new THREE.Color(cssColor(n, f));
const VS = 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';

function buildBattle(R, find) {
  const B = { inv: [], tpl: [0, 1, 2].map((i) => find(`invader_${i}`)), shields: {}, portals: {}, v: new THREE.Vector3(), up: new THREE.Vector3() };
  for (const o of B.tpl) if (o) o.visible = false;
  // energy barriers: standing curtains of hexagons, as bright as they are charged
  for (const q of R.L.shields) {
    const y = q.id === 'C' ? 108 : (q.a[1] + q.b[1]) / 2, x0 = q.a[0], x1 = q.b[0];
    const u = { uT: { value: 0 }, uC: { value: 0 }, uHit: { value: 0 }, uW: { value: Math.abs(x1 - x0) }, uCol: { value: tok('--shield', '#38c8ff') }, uLow: { value: tok('--shield-low', '#ff4a5a') } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0) * MM, 0.044), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: VS,
      fragmentShader: `uniform float uT,uC,uHit,uW; uniform vec3 uCol,uLow; varying vec2 vU;
        float hx(vec2 p){ p=abs(p); return max(p.x*0.866+p.y*0.5,p.y); }
        void main(){ vec2 p=vec2(vU.x*uW/9.0,vU.y*44.0/9.0); vec2 s=vec2(1.1547,2.0); vec2 a=mod(p,s)-s*0.5, b=mod(p-s*0.5,s)-s*0.5; float d=min(hx(a),hx(b));
          float line=smoothstep(0.42,0.5,d); float fade=smoothstep(1.0,0.35,vU.y); float base=smoothstep(0.10,0.0,vU.y);
          float flick=0.85+0.15*sin(uT*7.0+vU.x*9.0); vec3 c=mix(uLow,uCol,smoothstep(0.33,0.67,uC)); float on=step(0.01,uC);
          gl_FragColor=vec4(c*(line*0.55+0.10+base*0.9)*fade*flick*(on*(0.35+0.5*uC)+uHit*1.3),1.0); }` }));
    m.position.copy(R.wmm((x0 + x1) / 2, y, 22)); m.rotation.x = -0.25; m.renderOrder = 4;
    R.scene.add(m); B.shields[q.id] = { u };
  }
  // portals: tilted rings on the side walls with a turning vortex
  for (const q of R.L.portals) {
    const col = q.id === 'A' || q.id === 'D' ? tok('--alien-acid', '#7dff3a') : tok('--alien-cyan', '#38e8ff'), G = new THREE.Group();
    const u = { uT: { value: 0 }, uHit: { value: 0 }, uCol: { value: col } };
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.0245, 40), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: VS, side: THREE.DoubleSide,
      fragmentShader: `uniform float uT,uHit; uniform vec3 uCol; varying vec2 vU; void main(){ vec2 p=vU*2.0-1.0; float r=length(p), a=atan(p.y,p.x);
        float sp=0.5+0.5*sin(a*3.0+log(r+0.05)*7.0+uT*4.0); float rim=smoothstep(0.55,1.0,r); vec3 c=uCol*(sp*0.55*r+rim*0.5+uHit*0.8)+vec3(0.004,0.002,0.012); gl_FragColor=vec4(c,0.94); }` }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0255, 0.0028, 10, 44), new THREE.MeshStandardMaterial({ color: 0x3a3f4c, metalness: 0.9, roughness: 0.3, emissive: col, emissiveIntensity: 0.35 }));
    G.add(disc, ring); G.position.copy(R.wmm(q.x + q.nx * 11, q.y, 25));
    G.lookAt(B.v.copy(G.position).add(B.up.set(q.nx * 0.72, 0.5, 0.5)));
    R.scene.add(G); B.portals[q.id] = { u };
  }
  // the gun's line of fire: a dashed, fading beam on the playfield
  B.aimU = { uT: { value: 0 }, uCol: { value: tok('--lamp-amber', '#ffd21a') } };
  const g = new THREE.PlaneGeometry(0.007, 0.56); g.translate(0, 0.28 + 0.07, 0); g.rotateX(-Math.PI / 2);
  B.aim = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: B.aimU, transparent: true, depthWrite: false, depthTest: false, vertexShader: VS, side: THREE.DoubleSide,
    fragmentShader: 'uniform float uT; uniform vec3 uCol; varying vec2 vU; void main(){ float d=step(0.42,fract(vU.y*17.0-uT*2.5)); gl_FragColor=vec4(uCol,d*(1.0-vU.y)*0.9*smoothstep(1.0,0.5,abs(vU.x-0.5)*2.0)); }' }));
  B.aim.visible = false; B.aim.renderOrder = 6; R.scene.add(B.aim);
  return B;
}

function frameBattle(R, dt, game) {
  const B = R.parts.battle, t = R.time, w = game.wave, list = (w && w.inv) || [];
  for (const q of B.inv) q.used = false;
  for (const i of list) {
    const slot = i.slot + i.kind * 20;
    let q = B.inv.find((z) => z.slot === slot);
    if (!q) {
      const T = B.tpl[i.kind]; if (!T) continue;
      const o = T.clone(true), mats = [];
      o.traverse((c) => { if (!c.isMesh) return; c.castShadow = true; if (/_glow/.test(c.name) || (c.material.name || '').startsWith('glow')) { c.material = c.material.clone(); c.castShadow = false; mats.push([c.material, c.material.emissiveIntensity * 0.35]); } });
      R.scene.add(o); q = { slot, o, mats, hit: 0 }; B.inv.push(q);
    }
    q.used = true; q.hit = Math.max(0, q.hit - dt * 3);
    const age = Math.max(0, Math.min(1, (game.time - i.born) / 0.7)), fly = i.kind === 1 ? 0 : 9 + Math.sin(t * 3 + i.slot) * 2.5;
    R.wmm(i.m.x * 1000, i.m.y * 1000, fly + (1 - age) * 170, q.o.position);
    q.o.visible = age > 0; q.o.scale.setScalar(0.4 + 0.6 * age);
    if (i.kind === 1) { const st = Math.sin(t * 9 + i.slot * 1.7); q.o.rotation.set(0, st * 0.14, st * 0.08); q.o.position.y += Math.abs(st) * 0.002; } else q.o.rotation.set(Math.sin(t * 2 + i.slot) * 0.1, t * (i.kind ? 0.9 : 1.6) + i.slot, 0.08 * Math.sin(t * 1.7 + i.slot) + q.hit * Math.sin(t * 40) * 0.3);
    for (const [m, b] of q.mats) m.emissiveIntensity = b * (i.hp < i.max ? 0.5 + 0.5 * Math.sin(t * 16) : 1) * (1 + 1.2 * q.hit);
  }
  for (let k = B.inv.length - 1; k >= 0; k--) if (!B.inv[k].used) { R.scene.remove(B.inv[k].o); for (const [m] of B.inv[k].mats) m.dispose(); B.inv.splice(k, 1); }
  for (const k in B.shields) { const u = B.shields[k].u; u.uT.value = t; u.uC.value += (((game.charge ? game.charge[k] : 3) / 3) - u.uC.value) * Math.min(1, dt * 8); if (game.charge && !game.charge[k] && u.uC.value < 0.05) u.uC.value = 0; u.uHit.value = Math.max(0, u.uHit.value - dt * 2.5); }
  for (const k in B.portals) { const u = B.portals[k].u; u.uT.value = t; u.uHit.value = Math.max(0, u.uHit.value - dt * 2.5); }
  const a = game.aim; B.aim.visible = !!a && a.angle !== undefined; B.aimU.uT.value = t;
  if (B.aim.visible) { const T = R.L.alien.tank; R.wmm(T.x, T.y, 30, B.aim.position); B.aim.rotation.y = a.angle - Math.PI / 2; }
  // low gravity: dust and sparks drift upwards
  if (game.phys.gravityK < 1 && Math.random() < dt * 40) { B.up.set((Math.random() - 0.5) * 0.02, 0.05 + Math.random() * 0.07, (Math.random() - 0.5) * 0.02); R.emit(4, R.wmm(50 + Math.random() * 390, 220 + Math.random() * 700, 6, B.v), B.up, 1.6, 0.0045, R.colors.green); }
}

export function installAlien(R, find) {
  const P = R.parts;
  P.battle = buildBattle(R, find);
  const keep = (o) => { if (o) { o.rotation.reorder('YXZ'); o.userData.r0 = o.rotation.clone(); o.userData.p0 = o.position.clone(); } return o; };
  P.ship = { o: keep(find('mothership')), ring: keep(find('mothership_ring')), beam: find('mothership_beam'), glow: find('mothership_glow'), beamV: 0, hit: 0, spin: 0 };
  if (P.ship.beam) P.ship.beam.traverse((m) => {
    if (!m.isMesh) return;
    // additive, fading cone of light
    const col = m.material && m.material.emissive ? m.material.emissive.clone() : null;
    m.material = m.material.clone();
    m.material.transparent = true; m.material.depthWrite = false; m.material.opacity = 0;
    if (col) m.material.color = col;
    m.material.blending = 2; // THREE.AdditiveBlending
    m.renderOrder = 4; m.castShadow = false; m.receiveShadow = false;
    P.ship.beamMats = (P.ship.beamMats || []).concat(m.material);
  });
  P.robot = { root: keep(find('robot')), torso: keep(find('robot_torso')), head: keep(find('robot_head')), arm: keep(find('robot_arm_R')), hit: 0, down: 0, fire: 0 };
  P.tank = { turret: keep(find('tank_turret')), barrel: keep(find('tank_barrel')), aim: 0, recoil: 0, target: 0 };
  P.lasers = [0, 1].map((i) => ({ head: keep(find(`laser_${i}_head`)), fire: 0 }));
  P.radar = keep(find('radar_dish'));
  P.saucers = [0, 1].map((i) => keep(find(`saucer_${i}`))).filter(Boolean);
  P.alienFigs = [0, 1, 2].map((i) => keep(find(`alien_${i}`))).filter(Boolean);
}

/** world position of a few alien-table anchors (metres, renderer space) */
export function alienAnchor(R, name) {
  const A = R.L.alien;
  switch (name) {
    case 'ship': case 'skull': { const s = A.ship; return R.wmm(s.x + (Math.random() - 0.5) * 60, s.y - 20, s.z - 6); }
    case 'beam': return R.wmm(A.beamPad.x, A.beamPad.y, 4);
    case 'robotGun': { const r = R.parts.robot || {}; return R.wmm((r.x || 240) + 34, (r.y || 800) - 22, 120); }
    case 'roxy': case 'robot': { const r = R.parts.robot || {}; return R.wmm(r.x || 240, r.y || 800, 130); }
    case 'tank': { const t = A.tank, a = R.parts.tank ? R.parts.tank.aim + Math.PI / 2 : 1.2; return R.wmm(t.x + Math.cos(a) * 62, t.y + Math.sin(a) * 62, 36); }
    default: return null;
  }
}

export function frameAlien(R, dt, game) {
  const P = R.parts, t = R.time;
  const S = P.ship;
  // mothership: slow hover, the light ring turns (fast in multiball), shudders when hit
  if (S.o) {
    S.hit = Math.max(0, S.hit - dt * 1.6);
    const p0 = S.o.userData.p0, r0 = S.o.userData.r0;
    const sh = S.hit * S.hit;
    S.o.position.y = p0.y + Math.sin(t * 0.8) * 0.006 + Math.sin(t * 47) * 0.004 * sh;
    S.o.position.x = p0.x + Math.sin(t * 0.33) * 0.008 + Math.sin(t * 53) * 0.005 * sh;
    S.o.rotation.z = r0.z + Math.sin(t * 0.5) * 0.025 + Math.sin(t * 31) * 0.05 * sh;
    S.o.rotation.x = r0.x + Math.sin(t * 0.41) * 0.02;
  }
  S.spin += dt * (game.multiball ? 3.2 : 0.7);
  if (S.ring) S.ring.rotation.y = S.ring.userData.r0.y + S.spin;
  // tractor beam: on while a ball is abducted / dropped, breathing while the lock is lit
  frameBattle(R, dt, game);
  const want = R.alienBeam > 0 ? 1 : game.wave && game.wave.def.ship ? 0.36 + 0.12 * Math.sin(t * 4) : 0;
  R.alienBeam = Math.max(0, (R.alienBeam || 0) - dt);
  S.beamV += (want - S.beamV) * Math.min(1, dt * 5);
  if (S.beamMats) for (const m of S.beamMats) { m.opacity = S.beamV * (0.55 + 0.15 * Math.sin(t * 23)); m.visible = m.opacity > 0.01; }
  // robot: idles, scans with its head, staggers when its feet are hit, slumps when knocked out
  const Rb = P.robot;
  Rb.hit = Math.max(0, Rb.hit - dt * 2.4);
  Rb.fire = Math.max(0, Rb.fire - dt);
  Rb.down += ((game.robot && game.robot.stun > 0 ? 0.5 : 0) - Rb.down) * Math.min(1, dt * 3);
  if (Rb.root) {
    // beamed in for its wave, walks with a heavy sway; on the title screen it guards the back
    const r = game.robot, idle = game.state === 'attract' || game.state === 'gameover';
    Rb.in = (Rb.in || 0) + (((r || idle) ? 1 : 0) - (Rb.in || 0)) * Math.min(1, dt * 4);
    Rb.root.visible = Rb.in > 0.03; Rb.root.scale.setScalar(Math.max(0.01, Rb.in));
    if (r) { Rb.x = r.x; Rb.y = r.y; } else if (idle) { Rb.x = 240; Rb.y = 800; }
    const ph = r ? (r.phase || 0) * 1.4 * Math.PI : 0;
    R.lmm(Rb.x || 240, Rb.y || 800, r ? Math.abs(Math.sin(ph)) * 3 : 0, Rb.root.position); Rb.root.rotation.z = r ? Math.sin(ph) * 0.05 : 0;
  }
  if (Rb.torso) {
    const r0 = Rb.torso.userData.r0;
    Rb.torso.rotation.y = r0.y + Math.sin(t * 0.6) * 0.18 * (1 - Rb.down) + Math.sin(t * 40) * 0.06 * Rb.hit;
    Rb.torso.rotation.x = r0.x + 0.5 * Rb.down + Math.sin(t * 33) * 0.05 * Rb.hit + R.beatPulse * 0.02;
    Rb.torso.rotation.z = r0.z + Math.sin(t * 27) * 0.05 * Rb.hit;
  }
  if (Rb.head) Rb.head.rotation.y = Rb.head.userData.r0.y + (Rb.fire > 0 ? 0 : Math.sin(t * 1.3) * 0.6) * (1 - Rb.down);
  if (Rb.arm) Rb.arm.rotation.x = Rb.arm.userData.r0.x - (Rb.fire > 0 ? 0.9 : 0.15 + 0.1 * Math.sin(t * 0.9)) * (1 - Rb.down);
  // tank: turret sweeps; on fire it aims, the barrel recoils
  const T = P.tank;
  T.recoil = Math.max(0, T.recoil - dt * 3);
  if (T.turret) {
    const idle = Math.sin(t * 0.35) * 0.5;
    const goal = game.aim && game.aim.angle !== undefined ? game.aim.angle - Math.PI / 2 : T.lock > 0 ? T.target : idle;
    T.aim += (goal - T.aim) * Math.min(1, dt * (game.aim ? 25 : 4));
    T.lock = Math.max(0, (T.lock || 0) - dt);
    T.turret.rotation.y = T.turret.userData.r0.y + T.aim;
  }
  if (T.barrel) {
    const b0 = T.barrel.userData.p0;
    T.barrel.position.copy(b0);
    T.barrel.translateZ(-T.recoil * T.recoil * 0.012);
    T.barrel.rotation.x = T.barrel.userData.r0.x - 0.15 - 0.1 * T.recoil;
  }
  // laser cannons track the mothership
  for (const L of P.lasers) {
    if (!L.head) continue;
    L.fire = Math.max(0, L.fire - dt);
    L.head.rotation.y = L.head.userData.r0.y + Math.sin(t * 0.7 + (L === P.lasers[0] ? 0 : 2)) * 0.35 * (L.fire > 0 ? 0.2 : 1);
  }
  if (P.radar) P.radar.rotation.y = P.radar.userData.r0.y + t * 1.6;
  P.saucers.forEach((o, i) => {
    const p0 = o.userData.p0;
    o.position.y = p0.y + Math.sin(t * 1.1 + i * 2) * 0.008;
    o.position.x = p0.x + Math.sin(t * 0.5 + i) * 0.012;
    o.rotation.y = o.userData.r0.y + t * (1.5 + i * 0.4);
  });
  P.alienFigs.forEach((o, i) => { o.rotation.y = o.userData.r0.y + Math.sin(t * 0.8 + i * 1.7) * 0.25; });
  // glows
  const set = (n, v) => R.glow(n, v);
  set('mothership_glow', 0.6 + S.beamV * 2.4 + Math.sin(t * 6) * 0.15);
  set('robot_eye_glow', Rb.down > 0.5 ? 0.15 + (Math.random() > 0.9 ? 0.8 : 0) : 1.2 + Math.sin(t * 3) * 0.3 + Rb.fire * 3);
  set('robot_gun_glow', 0.3 + Rb.fire * 6);
  set('tank_muzzle_glow', T.recoil * 8);
  set('tankpit_glow', 0.7 + 0.5 * (Math.sin(t * 5) > 0 ? 1 : 0) * (game.lamps && game.lamps.tankArrow === 2 ? 1.6 : 0.2));
  for (let i = 0; i < 3; i++) set(`standup_${i}_glow`, game.cells && game.cells[i] ? 2.4 : 0.7 + 0.3 * Math.sin(t * 4 + i));
  set('raillamps_glow', 0.8);
  set('beampad_glow', 0.6 + S.beamV * 2 + 0.3 * Math.sin(t * 4));
  set('skyline_glow', 0.85 + 0.1 * Math.sin(t * 1.3) + (Math.random() > 0.98 ? -0.3 : 0));
  set('skyline_fire_glow', 0.9 + 0.4 * Math.sin(t * 9) * Math.sin(t * 5.3));
  for (let i = 0; i < 2; i++) set(`laser_${i}_glow`, 0.6 + P.lasers[i].fire * 5);
  for (let i = 0; i < 2; i++) set(`saucer_${i}_glow`, 0.8 + 0.5 * Math.sin(t * 7 + i * 3));
  for (let i = 0; i < 3; i++) set(`shield_${i}_glow`, game.charge ? 1 + 0.4 * Math.sin(t * 5 + i) : 0.2);
}

// ------------------------------------------------------------------ one-shot effects (called by the director)
export const alienFx = {
  robotBash(R) { R.parts.robot.hit = 1; R.shake(0.12); },
  robotFire(R, target) {
    R.parts.robot.fire = 0.8;
    const a = alienAnchor(R, 'robotGun'), b = target || R.anchor('table');
    R.lightning(a, b, { dur: 0.35, width: 0.008, amp: 0.02, color: 'red', flash: 4 });
  },
  portal(R, e) { for (const k of [e.from, e.to]) R.parts.battle.portals[k].u.uHit.value = 1; R.sparks(e.x, e.y, { count: 8, h: 0.02, color: R.colors.green }); },
  shield(R, id) { R.parts.battle.shields[id].u.uHit.value = 1; },
  armor(R, slot) { const q = R.parts.battle.inv.find((z) => z.slot % 20 === slot); if (q) q.hit = 1; },
  tankFire(R, angle) {
    const T = R.parts.tank;
    T.aim = angle - Math.PI / 2; T.recoil = 1; T.target = T.aim; T.lock = 1.2;
    const p = alienAnchor(R, 'tank');
    R.sparksW(p, 22, R.colors.orange, 0);
    R.shake(0.35);
  },
  laserFire(R) {
    R.parts.lasers.forEach((L) => { L.fire = 1; });
    for (const side of ['teslaL', 'teslaR']) R.lightning(R.anchor(side), alienAnchor(R, 'ship'), { dur: 0.5, width: 0.01, amp: 0.012, color: 'cyan', flash: 6 });
  },
  shipHit(R, big) {
    R.parts.ship.hit = big ? 1.6 : 1;
    const p = alienAnchor(R, 'ship');
    R.sparksW(p, big ? 60 : 26, R.colors.orange, 0);
    R.sparksW(p, big ? 40 : 14, R.colors.white, 2);
    R.shake(big ? 0.9 : 0.35);
  },
  beam(R, sec) { R.alienBeam = Math.max(R.alienBeam || 0, sec); },
  rayStrike(R, from = 'ship') {
    // a green alien ray from the ship down to a random spot on the playfield
    R.lightning(alienAnchor(R, from), R.anchor('table'), { dur: 0.22, width: 0.007, amp: 0.02, color: 'green', flash: 3 });
  },
};

export { MM };
