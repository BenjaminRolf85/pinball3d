// ERDABWEHR — aliens attack Earth. Millimetres, origin bottom-left, +y up-table.
// This table is an open battlefield, not a classic layout. There are no slingshots, lanes, orbits,
// ramps, drop targets or outlanes. Instead:
//   - an invasion force marches down the playfield towards the city (moving bodies, see game-alien.js)
//   - the city is guarded by three energy barriers: a ball that falls on a charged barrier is thrown
//     back up, and every invader that gets through costs charge. Without charge the ball is lost
//   - two force-field domes where other tables have slingshots
//   - four portals in the side walls: into one, out of the opposite one at the same speed
//   - a tank on the left wall: it loads the ball and the player aims and fires it
//   - the mothership over the back, with its beam pad in the upper field

import { buildLayout } from './layout.js';

const rad = (d) => (d * Math.PI) / 180;

export const ALIEN = {
  ship: { x: 240, y: 1002, z: 190, r: 105 },
  beamPad: { x: 240, y: 700 },
  robot: { x: 240, y: 800, legs: 26 },
  tank: { x: 62, y: 482, muzzle: 66, min: 24, max: 104 },
  field: { x0: 34, x1: 446, line: 318 }, // invaders that reach `line` strike the city
};

function standup(id, x, y, faceDeg, w = 26) {
  const n = [Math.cos(rad(faceDeg)), Math.sin(rad(faceDeg))];
  const u = [-n[1], n[0]];
  return { id, x, y, ux: u[0], uy: u[1], nx: n[0], ny: n[1], w, r: 3, angle: Math.atan2(n[0], -n[1]) };
}

export function buildAlienLayout() {
  const L = buildLayout();
  L.id = 'alien';
  L.alien = ALIEN;
  L.skull = L.roxy = L.ramp = null;
  L.rails = [];
  L.slings = [];
  L.dropTargets = [];
  L.spinner = null; L.spinners = [];
  L.sensors = L.sensors.filter((s) => s.id === 'launched');

  // ------------------------------------------------------------ walls: cabinet, shooter lane, tank revetment, flipper aprons
  const strip = L.walls.find((w) => w.kind === 'island' && w.pts[0][0] === 480);
  L.walls = L.walls.filter((w) => w.kind === 'outer' || (w.pts[0][0] === 480 && w.pts[1][0] === 480));
  L.walls.push(strip);
  L.islands = L.islands.filter((i) => i.id === 'strip');
  L.walls.push(
    { pts: [[88, 214], [130, 160]], r: 3, e: 0.35, kind: 'wall', h: 18 },
    { pts: [[392, 214], [350, 160]], r: 3, e: 0.35, kind: 'wall', h: 18 },
    // tank: solid block, its sloping deck rolls the ball off to the right unless the hatch is open
    { pts: [[30, 540], [96, 516], [101, 508], [101, 454], [92, 446], [30, 446]], r: 2, e: 0.4, kind: 'tank', h: 24 },
  );
  L.posts = [];

  // ------------------------------------------------------------ force-field domes (pop bumpers) and the city's barriers
  L.bumpers = [
    { id: 0, x: 80, y: 262, r: 27 },
    { id: 1, x: 400, y: 262, r: 27 },
  ];
  L.shields = [
    { id: 'L', a: [2, 206], b: [84, 196] },
    { id: 'C', a: [192, 88], b: [288, 88] },
    { id: 'R', a: [478, 206], b: [396, 196] },
  ];

  // ------------------------------------------------------------ portals in the side walls (left low <-> right high and vice versa)
  L.portals = [
    { id: 'A', to: 'D', x: 38, y: 610, r: 25, nx: 1, ny: 0 },
    { id: 'B', to: 'C', x: 38, y: 765, r: 25, nx: 1, ny: 0 },
    { id: 'C', to: 'B', x: 442, y: 610, r: 25, nx: -1, ny: 0 },
    { id: 'D', to: 'A', x: 442, y: 725, r: 25, nx: -1, ny: 0 },
  ];

  // ------------------------------------------------------------ reactor cells: three targets on the right recharge the barriers
  L.standups = [standup(0, 444, 452, 180), standup(1, 444, 488, 180), standup(2, 444, 524, 180)];

  const T = ALIEN.tank, P = ALIEN.beamPad;
  L.scoops = [
    { id: 'tank', x: 60, y: 545, r: 19, maxVy: 0.9 },
    { id: 'beam', x: P.x, y: P.y, r: 17, enabled: false },
  ];
  L.ejects = { beam: { x: 240, y: 672, vx: 0.35, vy: -0.7 }, tank: { x: 124, y: 524, vx: 0.4, vy: 0.3 } };

  // ------------------------------------------------------------ lamps
  const lights = L.lights.filter((l) => l.id === 'shootAgain');
  const Lt = (id, x, y, o = {}) => lights.push({ id, x, y, r: 9, color: 'green', shape: 'circle', ...o });
  // barrier charge: three cells each
  for (let i = 0; i < 3; i++) {
    Lt(`chargeL${i}`, 20, 240 + i * 17, { r: 6, color: 'blue' });
    Lt(`chargeR${i}`, 460, 240 + i * 17, { r: 6, color: 'blue' });
    Lt(`chargeC${i}`, 220 + i * 20, 206, { r: 6, color: 'blue' });
    Lt(`cell${i}`, 424, 452 + i * 36, { r: 6, color: 'blue' });
  }
  // the five waves on the way to the mothership
  for (let i = 0; i < 5; i++) Lt(`w${i}`, 172 + i * 34, 372, { r: 9, color: i === 2 ? 'red' : i === 4 ? 'white' : 'amber' });
  Lt('tankArrow', 122, 548, { r: 10, shape: 'arrow', color: 'amber', rot: 90 });
  Lt('beamArrow', 240, 652, { r: 11, shape: 'arrow', color: 'green', rot: 0 });
  Lt('extraBall', 150, 440, { r: 8, color: 'white' });
  for (let i = 0; i < 5; i++) { const a = rad(25 + i * 32.5); Lt(`hull${i}`, +(P.x + Math.cos(a) * 34).toFixed(1), +(P.y + Math.sin(a) * 34).toFixed(1), { r: 5, color: 'red' }); }
  [[186, 262], [222, 252], [258, 252], [294, 262]].forEach(([x, y], i) => Lt(`bonus${i + 2}`, x, y, { r: 9, color: 'amber', label: `${i + 2}X` }));
  L.portals.forEach((q) => Lt(`portal${q.id}`, q.x + q.nx * 36, q.y, { r: 7, color: q.id === 'A' || q.id === 'D' ? 'green' : 'blue' }));
  L.lights = lights;
  void T;

  L.decor = {
    ...L.decor,
    tesla: [{ x: 12, y: 990, z: 40 }, { x: 508, y: 990, z: 40 }],
    saucers: [{ x: -14, y: 860, z: 120, r: 30 }, { x: 534, y: 880, z: 135, r: 30 }],
  };
  return L;
}

export default buildAlienLayout;
