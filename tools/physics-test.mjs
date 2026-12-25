// Does the ball behave like 80 g of steel on a sloping, waxed playfield? Measures the ball model on
// the real layouts and fails when a property is off. usage: node tools/physics-test.mjs [--map]
import { Physics, PHYS } from '../src/physics.js';
import { buildRiffLayout } from '../src/layout-riff.js';
import { buildRotorLayout } from '../src/layout-rotor.js';
import { buildAlienLayout } from '../src/layout-alien.js';

let bad = 0;
const check = (name, ok, info) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(46)} ${info}`); if (!ok) bad++; };
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** An empty table with only what the test needs. */
const bench = (o = {}) => {
  const L = { ...buildRiffLayout(), walls: [], posts: [], bumpers: [], slings: [], dropTargets: [], standups: [], gates: [], arcs: [], sensors: [], scoops: [], rails: [], discs: [], bashes: [], ramp: null, skull: null, roxy: null, flippers: [], drainY: -5000, shooter: { x0: 9000, x1: 9040, spawn: [9020, 78] }, ...o };
  return new Physics(L, rng(5));
};
const run = (P, sec, each) => { for (let t = 0; t < sec; t += PHYS.h) { P._sub(PHYS.h); if (each && each(t) === false) return t; } return sec; };
const sp = (b) => Math.hypot(b.vx, b.vy);
const FL = (up) => buildRiffLayout().flippers.filter((f) => f.id === 'L').map((f) => ({ ...f, ...up }));

export { bench, run, sp, FL, check };

// ------------------------------------------------------------------ rolling
{
  const P = bench(), b = P.addBall(260, 900); run(P, 0.5);
  const a = -b.vy / 0.5;
  check('released ball accelerates (m/s2)', a > 0.75 && a < 0.95, a.toFixed(3));
}
{
  // a ball struck without spin skids first and settles into rolling at a good two thirds of its speed
  const P = bench(), g = PHYS.gravity; PHYS.gravity = 0;
  const b = P.addBall(260, 100, 0, 2); b.qx = b.qy = 0; run(P, 1.2);
  check('skid turns into roll (2 m/s becomes)', sp(b) > 1.25 && sp(b) < 1.45, sp(b).toFixed(2));
  PHYS.gravity = g;
}
// ------------------------------------------------------------------ rebounds
const wall = (kind, e, v) => {
  const P = bench({ walls: [{ pts: [[0, 600], [520, 600]], r: 2, e, kind, h: 20 }] }), g = PHYS.gravity; PHYS.gravity = 0;
  const b = P.addBall(260, 560, 0, v); let hit = 0; run(P, 0.9, () => { if (b.vy < 0 && !hit) hit = -b.vy; });
  PHYS.gravity = g; return [hit / v, sp(b) / v];
};
{
  const [h1, r1] = wall('rubber', 0.8, 0.5), [h3, r3] = wall('rubber', 0.8, 3), [s1] = wall('wall', 0.42, 1);
  check('rubber returns less at high speed', h1 - h3 > 0.1, `0.5 m/s ${h1.toFixed(2)}  3 m/s ${h3.toFixed(2)}`);
  check('rolling ball dies after the rebound', r1 < h1 * 0.75 && r3 < h3 * 0.8, `${h3.toFixed(2)} at contact, ${r3.toFixed(2)} after 0.9 s`);
  check('steel guide is deader than rubber', s1 < h1 - 0.15, `${s1.toFixed(2)} against ${h1.toFixed(2)}`);
}
{
  // passive objects must never add energy
  let worst = 0; const R = rng(9);
  for (let i = 0; i < 300; i++) {
    const P = bench({ posts: [{ x: 260, y: 600, r: 8, e: 0.8 }], walls: [{ pts: [[200, 640], [320, 640]], r: 2, e: 0.42, kind: 'wall' }] }), g = PHYS.gravity; PHYS.gravity = 0;
    const a = R() * 6.283, v = 0.4 + R() * 3.5, b = P.addBall(260 + Math.cos(a) * 90, 600 + Math.sin(a) * 90 * (Math.sin(a) > 0 ? 0.2 : 1), -Math.cos(a) * v + (R() - 0.5), -Math.sin(a) * v + (R() - 0.5));
    const e0 = sp(b); let m = e0; run(P, 0.3, () => { m = Math.max(m, sp(b)); }); worst = Math.max(worst, m / e0); PHYS.gravity = g;
  }
  check('nothing passive speeds the ball up', worst < 1.001, `max ${worst.toFixed(4)}x in 300 hits`);
}
// ------------------------------------------------------------------ flipper
const shot = (where, vRoll = 0) => {
  const P = bench({ flippers: FL() }), f = P.flippers[0];
  run(P, 0.01);
  const n = [-Math.sin(f.angle), Math.cos(f.angle)], r = where * f.len, d = f.rB + (f.rT - f.rB) * where + P.R + 0.0002;
  const b = P.addBall((f.x + Math.cos(f.angle) * r + n[0] * d) * 1000, (f.y + Math.sin(f.angle) * r + n[1] * d) * 1000, Math.cos(f.angle) * vRoll, Math.sin(f.angle) * vRoll);
  P.setFlipper('L', true); let tUp = 0; run(P, 0.12, (t) => { if (!tUp && f.p > 0.995) tUp = t; });
  return { v: sp(b), a: (Math.atan2(b.vx, b.vy) * 180) / Math.PI, tUp };
};
{
  // the player's view of it: the ball rolls down the bat, the later the flip, the nearer it is to the tip
  const map = []; for (let k = 0.22; k <= 0.95; k += 0.06) map.push([k, shot(k, 0.45), shot(k, 0)]);
  if (process.argv.includes('--map')) for (const [k, s, r] of map) console.log(`      ${(k * 100).toFixed(0)}% of the bat: rolling ${s.v.toFixed(2)} m/s at ${s.a.toFixed(0)} deg, resting ${r.v.toFixed(2)} m/s at ${r.a.toFixed(0)} deg, stroke ${(s.tUp * 1000).toFixed(0)} ms`);
  const v = map.map((q) => q[1].v), a = map.map((q) => q[1].a);
  check('strong shots reach (m/s)', Math.max(...v) > 3 && Math.max(...v) < 4.4, `${Math.min(...v).toFixed(2)} to ${Math.max(...v).toFixed(2)}`);
  const c = map.map((q) => q[2].a);
  check('aim covers both sides (deg)', Math.min(...a, ...c) < -5 && Math.max(...a) > 25, `held ball from ${Math.min(...c).toFixed(0)}, rolling ball up to ${Math.max(...a).toFixed(0)}`);
  check('later flip aims steadily further across', a.slice(1).every((x, i) => x >= a[i] - 2), a.map((x) => x.toFixed(0)).join(' '));
}
// ball falling on the middle of the left bat: how far (mm) does it jump off the rubber again?
const jump = (setup, speed = 1.6) => {
  const P = bench({ flippers: FL() }), b = P.addBall(190, 330, 0, -speed), f = P.flippers[0]; let hit = 0, far = 0;
  run(P, 0.6, (t) => {
    setup(P, b, t);
    if (!hit && P.events.some((e) => e.type === 'flipperHit')) hit = t;
    P.events.length = 0;
    if (!hit) return true;
    const rx = b.x - f.x, ry = b.y - f.y, k = Math.max(0, Math.min(1, (rx * f.dx + ry * f.dy) / f.len));
    if (k <= 0.02 || k >= 1) return false; // rolled off the bat
    far = Math.max(far, Math.hypot(rx - f.dx * f.len * k, ry - f.dy * f.len * k) - P.R - f.rB - (f.rT - f.rB) * k);
    return t < hit + 0.2;
  });
  return hit ? far * 1000 : NaN;
};
{
  const dead = jump(() => {}), held = jump((P) => P.setFlipper('L', true));
  const win = []; for (let d = 0.016; d < 0.08; d += 0.002) { const v = jump((P, b) => { if (b.y < 0.19 + 1.7 * d) P.setFlipper('L', true); }); if (v < 4) win.push(d * 1000); }
  if (process.argv.includes('--map')) { let l = ''; for (let d = 0.016; d < 0.08; d += 0.004) l += ` ${(d * 1000).toFixed(0)}:${jump((P, b) => { if (b.y < 0.19 + 1.7 * d) P.setFlipper('L', true); }).toFixed(1)}`; console.log('      flip ms ahead : jump mm', l); }
  check('resting bat bounces the ball on (mm)', dead > 35, dead.toFixed(0));
  check('raised bat softens it (mm)', held < dead * 0.6 && held > 6, held.toFixed(0));
  check('a timed flip catches the ball dead', win.length >= 4 && win.length <= 14, win.length ? `flip ${win[0].toFixed(0)} to ${win.at(-1).toFixed(0)} ms before contact` : 'never');
}
{
  const P = bench({ flippers: FL(), walls: [{ pts: [[38, 225], [130, 160]], r: 2, e: 0.42, kind: 'wall' }] });
  P.setFlipper('L', true); run(P, 0.2); const b = P.addBall(170, 200); run(P, 4);
  check('ball cradles on the raised flipper (m/s)', sp(b) < 0.02 && b.y > 0.14, sp(b).toFixed(4));
}
// ------------------------------------------------------------------ robustness on the real tables
for (const [name, make] of [['riff', buildRiffLayout], ['rotor', buildRotorLayout], ['alien', buildAlienLayout]]) {
  const R = rng(3), P = new Physics(make(), R); let lost = 0, n = 0, fast = 0;
  for (let i = 0; i < 220; i++) {
    const a = R() * 6.283, b = P.addBall(90 + R() * 300, 380 + R() * 450, Math.cos(a) * 4.5, Math.sin(a) * 4.5);
    for (let k = 0; k < 700; k++) { if (k % 90 === 0) P.setFlipper(R() < 0.5 ? 'L' : 'R', R() < 0.5); P._sub(PHYS.h); if (!Number.isFinite(b.x + b.vx)) { lost++; break; } fast = Math.max(fast, sp(b)); }
    lost += P.events.filter((e) => e.type === 'drain' && e.lost).length; P.events.length = 0; P.balls.length = 0; n++;
  }
  check(`${name}: ball never leaves the table`, lost === 0, `${n} hard shots, top speed ${fast.toFixed(1)} m/s`);
}
{
  const play = () => { const P = new Physics(buildRiffLayout(), rng(11)); P.addBall(200, 700, 1, 2); for (let i = 0; i < 6000; i++) { if (i % 300 === 0) P.setFlipper('L', i % 600 === 0); P._sub(PHYS.h); } return P.balls.map((b) => [b.x, b.y, b.vx]).flat().join(); };
  check('same input, same result', play() === play(), '');
}
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
