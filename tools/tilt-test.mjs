// A tilt must always end the ball, whatever is going on: normal play, multiball, or one of the special
// moments (solo, dive, flight, winch, tunnel, tank, mothership). usage: node tools/tilt-test.mjs
import { GameRiff } from '../src/game-riff.js';
import { GameRotor } from '../src/game-rotor.js';
import { GameAlien } from '../src/game-alien.js';
import { buildRiffLayout } from '../src/layout-riff.js';
import { buildRotorLayout } from '../src/layout-rotor.js';
import { buildAlienLayout } from '../src/layout-alien.js';
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const put = (g, x, y, o) => { const b = g.phys.balls[0]; g.phys.placeBall(b, x, y, o); b.inShooter = false; b.fresh = false; return b; };
const cases = {
  riff: [() => new GameRiff(buildRiffLayout(), rng(3)), {
    play: (g) => put(g, 240, 500), multiball: (g) => { put(g, 240, 500); g._startMultiball(); },
    solo: (g) => { const q = g.L.backstage; g._startSolo(put(g, q.x, q.y, { mode: 'held' }), 'backstage'); }, dive: (g) => g._dive(put(g, 19, 292), 'L') }],
  rotor: [() => new GameRotor(buildRotorLayout(), rng(4)), {
    play: (g) => put(g, 240, 500), multiball: (g) => { put(g, 240, 500); g._startMultiball(); }, flight: (g) => g._startFlight(put(g, 150, 872, { mode: 'held', z: 60 })),
    winch: (g) => g._dustoff(put(g, 19, 292), 'L'), tunnel: (g) => { put(g, 190, 388, { level: 0 }); g.tunnelUntil = g.time + 20; }, river: (g) => put(g, 236, 980) }],
  alien: [() => new GameAlien(buildAlienLayout(), rng(5)), {
    play: (g) => put(g, 240, 500), multiball: (g) => { put(g, 240, 500); g._startMultiball(); }, tank: (g) => put(g, 60, 546),
    robot: (g) => { put(g, 240, 500); g.waveIdx = 2; g.wave = null; g._startWave(); }, mothership: (g) => { put(g, 240, 690, { vy: 0.3 }); g.waveIdx = 4; g.wave = null; g._startWave(); } }],
};
let bad = 0;
for (const [table, [make, list]] of Object.entries(cases)) for (const [name, setup] of Object.entries(list)) {
  const g = make(); let ended = false; g.on((e) => { if (e.type === 'drain') ended = true; });
  g.startGame(); for (let i = 0; i < 30; i++) g.update(1 / 60);
  g.ballSaveArmed = false; g.ballSaveUntil = 0; setup(g); g.ballSaveUntil = 0;
  for (let i = 0; i < 60; i++) g.update(1 / 60);
  for (let k = 0; k < 9 && !g.tilted; k++) { g.nudge(0); g.update(1 / 60); }
  let t = 0; while (!ended && t < 90) { g.update(1 / 60); t += 1 / 60; }
  const ok = g.tilted !== undefined && ended; if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${table} ${name.padEnd(11)} ball over after ${t.toFixed(1)} s`);
}
process.exit(bad ? 1 : 0);
