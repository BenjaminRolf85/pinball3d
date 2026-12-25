// Can a player make every shot? Lets a ball roll down each inlane onto each flipper and tries every
// moment to flip (1 ms steps); lists how many milliseconds of timing lead to each feature.
// usage: TABLE=riff|rotor|alien node tools/shots.mjs
import { Physics, PHYS } from '../src/physics.js';
import { buildRiffLayout } from '../src/layout-riff.js';
import { buildRotorLayout } from '../src/layout-rotor.js';
import { buildAlienLayout } from '../src/layout-alien.js';
const T = process.env.TABLE || 'riff';
const L = { riff: buildRiffLayout, rotor: buildRotorLayout, alien: buildAlienLayout }[T]();
const STEP = +(process.argv[2] || 2) / 1000;
// where a controlled ball comes from, per flipper: position (mm) and speed
const feeds = {
  L: T === 'alien' ? [[112, 205, 0.3, -0.35], [150, 168, 0.12, -0.05]] : [[60, 250, 0, -0.35], [150, 168, 0.12, -0.05]],
  R: T === 'alien' ? [[368, 205, -0.3, -0.35], [330, 168, -0.12, -0.05]] : [[420, 250, 0, -0.35], [330, 168, -0.12, -0.05]],
  A: [[100, 336, 0.1, 0]], B: [[380, 336, -0.1, 0]],
  U: [[384, 775, 0, -0.4], [372, 740, 0.05, -0.2]],
};
const make = () => {
  const P = new Physics(L, () => 0.5);
  P.setGate('top', false);
  if (T === 'rotor') P.setScoop('cuchi', true);
  if (T === 'alien') for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) P.addMover({ id: `inv${r}${c}`, x: 120 + c * 60, y: 650 + r * 55, r: 15, soft: true });
  return P;
};
const name = (e) => {
  if (e.type === 'rampCommit') return `ramp ${e.id}`;
  if (e.type === 'rampFail') return `(too slow: ${e.id})`;
  if (e.type === 'sensor' && (e.id === 'orbL' || e.id === 'orbR') && e.vy > 0.7) return `orbit ${e.id.slice(3)}`;
  if (e.type === 'sensor' && e.id === 'tunnel' && e.vy > 0.45) return 'under the stage';
  if (e.type === 'scoop') return `scoop ${e.id}`;
  if (e.type === 'skull') return 'skull';
  if (e.type === 'disc') return 'turntable';
  if (e.type === 'bash') return 'microphone';
  if (e.type === 'dropTarget') return `target ${e.id}`;
  if (e.type === 'standup') return `standup ${e.id}`;
  if (e.type === 'mover') return `invader col ${e.id[4]}`;
  if (e.type === 'portal') return `portal ${e.from}`;
  if (e.type === 'splash') return 'river';
  return null;
};
const all = {};
for (const f0 of L.flippers) {
  if (f0.level === 0 || !feeds[f0.id]) continue;
  const res = {};
  for (const feed of feeds[f0.id]) for (let d = 0; d < 1.5; d += STEP) {
    const P = make(), f = P.flippers.find((q) => q.id === f0.id), b = P.addBall(feed[0], feed[1], feed[2], feed[3]);
    let on = false;
    for (let t = 0; t < d; t += PHYS.h) P._sub(PHYS.h);
    const rx = b.x - f.x, ry = b.y - f.y, k = (rx * f.dx + ry * f.dy) / f.len; on = k > 0.05 && k < 1.02 && Math.abs(-rx * f.dy + ry * f.dx) < 0.034;
    if (!on) continue; // the ball is not on the bat at this moment
    P.events.length = 0; P.setFlipper(f.button, true);
    const got = new Set();
    for (let t = 0; t < 1.6 && (b.mode === 'free' || (b.mode === 'ramp' && !b.committed)); t += PHYS.h) { P._sub(PHYS.h); if (t > 0.12) P.setFlipper(f.button, false); if (P.events.length) { for (const e of P.events) { const n = name(e); if (n) got.add(n); } P.events.length = 0; } if (!P.balls.length) break; if (b.vy < -0.2 && t > 0.3 && got.size) break; }
    for (const n of got) res[n] = (res[n] || 0) + STEP * 1000;
  }
  all[f0.id] = res;
}
const names = [...new Set(Object.values(all).flatMap((r) => Object.keys(r)))].sort();
console.log(`${T}: milliseconds of timing per shot`);
for (const n of names) console.log(`  ${n.padEnd(20)} ${Object.entries(all).map(([f, r]) => `${f}:${String(Math.round(r[n] || 0)).padStart(4)}`).join('  ')}`);
