// ROTORSTURM — rescue flights over the jungle (Vietnam 1968). Millimetres, origin bottom-left, +y up-table.
// A tactical table. What sets it apart from the other two:
//   - no slingshots, no pop bumpers, no top lanes: four flippers at the bottom (a second pair where
//     other tables kick the ball around), so shots are caught and aimed
//   - a river winds through the upper jungle and carries the ball along; two supply boats drift on it
//   - the helicopter on the pad is flown by the player: ball on the hook, soldiers to pick up
//   - helipad (level 2) upper left, supply ramp with the M16 diverter, Khe Sanh base, village,
//     sunken helmet, and the Cu Chi tunnel under glass (level 0) with its own pair of mini flippers

import { buildLayout } from './layout.js';

const rad = (d) => (d * Math.PI) / 180;
const r1 = (v) => +v.toFixed(1);

export const ROTOR = {
  padZ: 60,
  padPoly: [[50, 835], [195, 835], [195, 955], [150, 990], [85, 975], [50, 930]],
  lockSlots: [[150, 872], [125, 870], [100, 868]],
  heli: { x: 130, y: 918 },
  tunnel: { x0: 166, x1: 314, y0: 298, y1: 424, z: -36 },
  // landing zones: three of them call for help on every flight
  zones: [[118, 700], [316, 500], [300, 650], [300, 920], [120, 440], [196, 792]],
  flight: { x0: 60, x1: 420, y0: 440, y1: 930, z: 128 },
};

export function buildRotorLayout() {
  const L = buildLayout({ targets: 'EVAC', lanes: 'SOS' });
  L.id = 'rotor';
  L.rotor = ROTOR;

  // ------------------------------------------------------------ remove the first table's centre pieces
  L.skull = null;
  L.roxy = null;
  L.ramp = null;
  L.sensors = L.sensors.filter((s) => s.id !== 'tunnel');
  // the first table's feeder guide toward the pin-up would point into the new ramp mouth
  L.walls = L.walls.filter((w) => !(w.pts[0][0] === 82 && w.pts[0][1] === 675));

  // ------------------------------------------------------------ no pops, slings or lanes on this table
  L.bumpers = [];
  L.slings = [];
  L.walls = L.walls.filter((w) => w.kind !== 'guide');
  L.sensors = L.sensors.filter((q) => !q.id.startsWith('lane'));
  // second flipper pair above the first, sandbag posts behind their pivots
  for (const [id, x, side] of [['A', 86, -1], ['B', 394, 1]]) {
    L.flippers.push({ id, button: side < 0 ? 'L' : 'R', side, x, y: 312, len: 64, rBase: 10, rTip: 6.5, rest: side < 0 ? rad(-34) : rad(214), up: side < 0 ? rad(24) : rad(156) });
    L.posts.push({ x: x + side * -2, y: 336, r: 9, e: 0.45 });
  }
  // the river: springs below the arch, winds past the pad and leaves over the rapids right of the star bank
  L.flows = [{ id: 'river', w: 62, v: 0.5, k: 3.4, pts: [[250, 1012], [222, 958], [226, 900], [276, 856], [328, 820], [334, 772], [318, 716]] }];

  // ------------------------------------------------------------ helmet saucer + two radio standups
  const helmet = { x: 240, y: 612 };
  L.helmet = helmet;
  L.standups = [
    { x: 249, y: 562, a: -37 }, // one flush bank: no notch a ball could sit in
    { x: 269.6, y: 546.4, a: -37 },
  ].map((t, i) => {
    const u = [Math.cos(rad(t.a)), Math.sin(rad(t.a))];
    const n = [-u[1], u[0]];
    const nn = n[1] < 0 ? n : [-n[0], -n[1]]; // face down toward the flippers
    // model front (-Y) must face nn
    return { id: i, x: t.x, y: t.y, ux: u[0], uy: u[1], nx: nn[0], ny: nn[1], w: 24, r: 3, angle: Math.atan2(nn[0], -nn[1]) };
  });

  // ------------------------------------------------------------ Hueyeinsatz ramp entrance (left, aimed by the right flipper)
  const hDir = [-0.2588, 0.9659];
  const hMouth = [181.8, 653.6]; // 62 mm wide, see layout.js
  const hPerp = [hDir[1], -hDir[0]];
  const hL0 = [hMouth[0] - hPerp[0] * 31, hMouth[1] - hPerp[1] * 31];
  const hR0 = [hMouth[0] + hPerp[0] * 31, hMouth[1] + hPerp[1] * 31];
  const hL1 = [hL0[0] + hDir[0] * 62, hL0[1] + hDir[1] * 62];
  const hR1 = [hR0[0] + hDir[0] * 62, hR0[1] + hDir[1] * 62];
  L.walls.push({ pts: [hL0, hL1, hR1, hR0].map((p) => [r1(p[0]), r1(p[1])]), r: 2, e: 0.42, kind: 'wall', h: 22 });
  L.posts.push({ x: r1(hL0[0]), y: r1(hL0[1]), r: 4.5, e: 0.7 }, { x: r1(hR0[0]), y: r1(hR0[1]), r: 4.5, e: 0.7 });
  L.hueyMouth = { mouth: hMouth, dir: hDir, halfW: 31 };

  // ------------------------------------------------------------ village scoop pocket (upper right, between pops and orbit wall)
  L.walls.push({ pts: [[344, 860], [344, 975], [390, 962]], r: 2, e: 0.35, kind: 'wall', h: 24 });
  L.village = { x: 379, y: 896 };

  // ------------------------------------------------------------ scoops set into the island faces
  // left island: US base Khe Sanh (where the first table had its drop targets)
  // right island: Cu Chi tunnel entrance, opened by two orbits
  const faceScoop = (A0, A1, flip) => {
    const ux = A1[0] - A0[0], uy = A1[1] - A0[1];
    const len = Math.hypot(ux, uy);
    let n = [-uy / len, ux / len];
    if (flip) n = [-n[0], -n[1]];
    const mid = [(A0[0] + A1[0]) / 2, (A0[1] + A1[1]) / 2];
    return { x: r1(mid[0] + n[0] * 14), y: r1(mid[1] + n[1] * 14), fx: r1(mid[0]), fy: r1(mid[1]), nx: n[0], ny: n[1] };
  };
  L.kheSanh = faceScoop([86, 512], [142, 596], true);
  L.cuchi = faceScoop([396, 474], L.islands.find((i) => i.id === 'right').pts[1], false);

  // ------------------------------------------------------------ five star drop targets across the centre, the tunnel to the upper level behind them
  // the bank falls 8 degrees to the right, so a ball landing on top of it rolls off towards the rapids
  L.dropTargets = [0, 1, 2, 3, 4].map((i) => {
    const a = rad(-8), k = i - 2;
    return { id: i, letter: '*', x: r1(250 + k * 21.8), y: r1(712 - k * 3.06), ux: Math.cos(a), uy: Math.sin(a), nx: Math.sin(a), ny: -Math.cos(a), w: 20.5, r: 3, angle: a };
  });
  L.tunnelArch = { x: 250, y: 748 };

  // ------------------------------------------------------------ tunnel under glass (level 0)
  const T = ROTOR.tunnel;
  const lv0 = { r: 2, e: 0.4, kind: 'tunnel', h: 30, level: 0 };
  L.walls.push(
    { ...lv0, pts: [[T.x0 + 8, T.y0 + 38], [T.x0, T.y0 + 46], [T.x0, T.y1], [T.x1, T.y1], [T.x1, T.y0 + 46], [T.x1 - 8, T.y0 + 38]] },
    { ...lv0, pts: [[T.x0 + 34, T.y0], [T.x1 - 34, T.y0]] },
  );
  for (const [id, x, side] of [['T', T.x0 + 15, -1], ['V', T.x1 - 15, 1]]) {
    L.flippers.push({ id, button: side < 0 ? 'L' : 'R', side, level: 0, x, y: T.y0 + 33, len: 42, rBase: 7.5, rTip: 5, rest: side < 0 ? rad(-26) : rad(206), up: side < 0 ? rad(28) : rad(152) });
  }
  L.standups.push(
    ...[198, 240, 282].map((x, i) => ({ id: 10 + i, level: 0, x, y: T.y1 - 14, ux: 1, uy: 0, nx: 0, ny: -1, w: 26, r: 3, angle: 0 })),
  );
  L.tunnelEntry = { x: 190, y: 388 };

  // ------------------------------------------------------------ scoops (held → the rules decide what happens)
  L.scoops = [
    { id: 'helmet', x: helmet.x, y: helmet.y, r: 12, maxVy: 99, minVy: -1.25 },
    { id: 'kheSanh', x: L.kheSanh.x, y: L.kheSanh.y, r: 12 },
    { id: 'village', x: L.village.x, y: L.village.y, r: 13, minVy: -0.3 },
    { id: 'cuchi', x: L.cuchi.x, y: L.cuchi.y, r: 12, enabled: false },
    { id: 'arch', x: L.tunnelArch.x, y: L.tunnelArch.y, r: 16, minVy: 0.1 },
    // a ball that comes to rest on top of the bank, in the gap of a fallen star, is picked up by the winch
    ...[212, 231, 250, 269, 288].map((x) => ({ id: 'arch', x, y: 725, r: 13, maxV: 0.06 })),
    { id: 'tunnelExit', level: 0, x: 240, y: T.y0 + 14, r: 24 },
  ];
  L.ejects = {
    helmet: { x: 236, y: 596, vx: -0.25, vy: -1.05 },
    kheSanh: { x: r1(L.kheSanh.x + L.kheSanh.nx * 26), y: r1(L.kheSanh.y + L.kheSanh.ny * 26), vx: L.kheSanh.nx * 0.9, vy: L.kheSanh.ny * 0.9 - 0.25 },
    village: { x: 370, y: 872, vx: -0.35, vy: -1.0 },
  };

  // ------------------------------------------------------------ rails (x, y, z in mm; z = height of the ball above its resting height)
  const supplyMouth = [344.3, 556.9];
  const supplyDir = [0.309, 0.951];
  L.rails = [
    {
      id: 'supply', hold: true,
      entry: { x: r1(supplyMouth[0] + supplyDir[0] * 26), y: r1(supplyMouth[1] + supplyDir[1] * 26), r: 20, dir: supplyDir },
      path: [[344.3, 556.9, 0], [352.5, 582, 3], [369, 624, 20], [395, 700, 40], [422, 775, 55], [440, 850, 64], [442, 915, 70]],
    },
    {
      id: 'retR', exit: { x: 421, y: 366, vx: 0 },
      path: [[442, 915, 70], [462, 880, 70], [468, 790, 62], [466, 660, 48], [458, 530, 30], [442, 430, 14], [424, 372, 0]],
    },
    {
      id: 'retL', exit: { x: 60, y: 360, vx: 0 },
      path: [[442, 915, 70], [422, 985, 80], [330, 1040, 86], [230, 1042, 88], [140, 1008, 86], [72, 950, 80], [40, 860, 70], [30, 760, 58], [30, 640, 40], [40, 500, 22], [54, 420, 8], [60, 362, 0]],
    },
    {
      id: 'huey', hold: true,
      entry: { x: r1(hMouth[0] + hDir[0] * 24), y: r1(hMouth[1] + hDir[1] * 24), r: 20, dir: hDir },
      path: [[181.8, 653.6, 0], [172, 690, 6], [153, 740, 22], [130, 790, 38], [100, 832, 52], [78, 872, 60], [74, 915, 63], [96, 950, 64], [138, 962, 64], [172, 940, 63], [180, 905, 62], [166, 880, 61]],
    },
    {
      id: 'padReturn', exit: { x: 62, y: 360, vx: 0 },
      path: [[166, 880, 61], [120, 864, 60], [84, 846, 58], [62, 805, 52], [56, 740, 44], [56, 640, 32], [58, 520, 18], [60, 430, 6], [62, 362, 0]],
    },
  ];
  L.rampExits = { huey: [166, 880, 61], supply: [442, 915, 70] };

  // ------------------------------------------------------------ extra sensors
  L.sensors.push({ id: 'spinnerR', x: 429, y: 600, r: 14 });
  L.spinners = [L.spinner, { x: 429, y: 600, w: 34 }];

  // ------------------------------------------------------------ lamps: rebuild the insert set for this table
  const keep = new Set(['shootAgain', 'inL', 'inR', 'outL', 'outR', 'eleven0', 'eleven1']);
  const lights = L.lights.filter((l) => keep.has(l.id));
  const Lt = (id, x, y, o = {}) => lights.push({ id, x, y, r: 9, color: 'orange', shape: 'circle', ...o });
  for (const l of lights) if (l.id.startsWith('eleven')) { const t = L.standups[+l.id.slice(-1)]; l.x = t.x + t.nx * 17; l.y = t.y + t.ny * 17; l.color = 'blue'; }
  // M-I-S-S-I-O-N ladder down the centre plus five mission lamps
  'MISSION'.split('').forEach((c, i) => Lt(`ladder${i}`, 168, 570 - i * 20, { r: 8, color: 'amber', label: c, labelSide: 'in' }));
  ['m0', 'm1', 'm2', 'm3', 'm4'].forEach((id, i) => Lt(id, 194, 562 - i * 27, { r: 8, color: 'orange' }));
  // shot arrows
  Lt('hueyArrow', 194, 610, { r: 13, shape: 'arrow', color: 'green', rot: 15 });
  Lt('helmetArrow', 240, 566, { r: 12, shape: 'arrow', color: 'red', rot: 0 });
  Lt('supplyArrow', 329, 509, { r: 13, shape: 'arrow', color: 'orange', rot: -18 });
  Lt('kheSanhArrow', r1(L.kheSanh.x + L.kheSanh.nx * 40), r1(L.kheSanh.y + L.kheSanh.ny * 40), { r: 10, shape: 'arrow', color: 'red', rot: r1((Math.atan2(-L.kheSanh.nx, -L.kheSanh.ny) * 180) / Math.PI) });
  Lt('villageArrow', 380, 840, { r: 9, shape: 'arrow', color: 'amber', rot: 0 });
  // rescued on this flight, and the landing zones that call
  Lt('lock1', 190, 604, { r: 6, color: 'green' });
  Lt('lock2', 200, 592, { r: 6, color: 'green' });
  Lt('lock3', 210, 580, { r: 6, color: 'green' });
  // red alert: one lamp per task in an arc above the helmet (huey, supply, helmet, Khe Sanh, village, orbit)
  for (let i = 0; i < 6; i++) {
    const a = rad(28 + i * 24.8);
    Lt(`alarm${i}`, r1(helmet.x + Math.cos(a) * 38), r1(helmet.y + Math.sin(a) * 38), { r: 5, color: 'red' });
  }
  Lt('extraBall', 240, 538, { r: 8, color: 'white' });
  Lt('jackpot', 326, 482, { r: 8, color: 'white' });
  Lt('cuchiLit', r1(L.cuchi.x + L.cuchi.nx * 40), r1(L.cuchi.y + L.cuchi.ny * 40), { r: 10, color: 'amber', shape: 'arrow', rot: r1((Math.atan2(-L.cuchi.nx, -L.cuchi.ny) * 180) / Math.PI) });
  // star lamps under the bank, the arch arrow behind it
  L.dropTargets.forEach((t) => Lt(`star${t.id}`, t.x, 694, { r: 6, color: 'red' }));
  Lt('archArrow', 250, 676, { r: 9, shape: 'arrow', color: 'green', rot: 0 });
  // chase lights up both orbits (they run all the time, faster in multiball)
  for (let i = 0; i < 7; i++) {
    Lt(`chaseL${i}`, 51, 470 + i * 46, { r: 7, shape: 'arrow', color: 'amber', rot: 0 });
    Lt(`chaseR${i}`, 429, 470 + i * 42, { r: 7, shape: 'arrow', color: 'amber', rot: 0 });
  }
  // map of Indochina on the playfield (lon/lat -> mm), shared with the artwork
  L.map = { lon0: 102, lat0: 8.5, x0: 268, y0: 584, kx: 12.2, ky: 12.7, lon1: 110, lat1: 23.5 };
  const M = (lon, lat) => [r1(L.map.x0 + (lon - L.map.lon0) * L.map.kx), r1(L.map.y0 + (lat - L.map.lat0) * L.map.ky)];
  L.map.trail = [[105.6, 18.2], [106.4, 16.6], [106.9, 15.0], [107.0, 13.5], [106.7, 12.2]];
  // Ho Chi Minh trail: a chain of small lamps that fills with the orbit mission
  L.map.trail.forEach(([lo, la], i) => { const [x, y] = M(lo, la); Lt(`trail${i}`, x, y, { r: 4.5, color: 'red' }); });
  // bonus multipliers 2x 4x 6x 8x between the flippers
  [[186, 236], [222, 226], [258, 226], [294, 236]].forEach(([x, y], i) => Lt(`bonus${(i + 1) * 2}`, x, y, { r: 10, color: 'amber', label: `${(i + 1) * 2}X` }));
  // tunnel lamps (under glass)
  [198, 240, 282].forEach((x, i) => Lt(`tunnel${i}`, x, ROTOR.tunnel.y1 - 36, { r: 6, color: 'amber' }));
  L.lights = lights;

  // ------------------------------------------------------------ decoration anchors (renderer / Blender)
  L.decor = {
    ...L.decor,
    tesla: [{ x: 12, y: 990, z: 40 }, { x: 508, y: 990, z: 40 }],
    signs: [
      { id: 'huey', x: 40, y: 800, z: 0, rot: 18, w: 70 },
      { id: 'base', x: 438, y: 462, z: 24, rot: -24, w: 62 },
      { id: 'village', x: 372, y: 960, z: 0, rot: 0, w: 62 },
    ],
  };
  return L;
}

export default buildRotorLayout;
