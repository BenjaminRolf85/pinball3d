// Pinball physics for all three tables (SI units: metres, seconds).
// Deterministic fixed-step simulation, independent of rendering, runs in Node for tests.
//
// The ball is a solid steel sphere, not a puck: besides its velocity it has a rolling spin (qx, qy: the
// speed it would have if it rolled without slipping) and a side spin (rz: surface speed at the equator).
// Friction with the playfield turns skidding into rolling, friction with walls and rubbers trades speed
// for spin. That is what makes rebounds die, balls follow through and shots bend a little.
// Rubber gives back less the harder it is hit. Flippers are bats with inertia, driven by a coil: the ball
// slows them down, a raised bat gives way, and a well timed flip catches the ball dead.
// tools/physics-test.mjs measures all of this.

const MM = 0.001;

export const PHYS = {
  h: 1 / 1200,
  gravity: 1.2, // pull down a playfield tilted by 7 degrees; a rolling ball gets 5/7 of it
  normal: 9.74, // pressure on the playfield (times mass)
  slide: 0.16, // steel skidding on the waxed playfield
  rollDrag: 0.045,
  maxSpeed: 5.2,
  restThreshold: 0.07,
  // surfaces: gain on the layout's restitution, loss of it per m/s of impact, grip
  mat: {
    steel: { gain: 1, fall: 0.1, mu: 0.1 },
    plastic: { gain: 1, fall: 0.12, mu: 0.25 },
    rubber: { gain: 1.15, fall: 0.24, mu: 0.5 },
  },
  flipper: {
    inertia: 0.5, // bat, shaft and linkage in units of ball mass times length squared
    accel: 4600, // rad/s2 of the free bat on the power winding
    omegaMax: 105, // where the coil runs out of push
    hold: 900, eos: 0.07, // weaker holding winding, takes over this many rad before the stop
    damp: 700, // a bat knocked down from the stop creeps back instead of throwing the ball
    release: 1500, omegaDown: 24, stopBounce: 0.06,
    settle: 0.018, // just after the stroke bat and rubber swallow an impact: the window for a live catch
    latch: 4, // times the inertia while the coil holds the bat at the stop
    e: 0.72, fall: 0.25, mu: 0.4, stick: 0.3, // below this speed (m/s) the rubber does not throw the ball off
  },
  bumperKick: 2.05,
  slingKick: 1.9,
  ramp: { gy: 0.98, gz: 5.2, drag: 0.55, minCruise: 0.75, max: 2.7, exitMax: 0.65 },
  plunger: { vMin: 1.5, vMax: 4.1 },
};

const MAT = { post: 'rubber', sling: 'rubber', slingBody: 'rubber', drop: 'plastic', standup: 'plastic', guide: 'plastic', island: 'plastic', skull: 'plastic', roxy: 'plastic', bash: 'plastic', tank: 'plastic' };
const matOf = (tag) => PHYS.mat[MAT[tag] || 'steel'];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Samples the ramp control points into an arc-length parametrised 3-D polyline (metres). */
export function sampleRampPath(ctrl, sub = 14) {
  const P = ctrl.map((p) => [p[0] * MM, p[1] * MM, p[2] * MM]);
  const pts = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      pts.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t), Math.max(0, catmull(p0[2], p1[2], p2[2], p3[2], t))]);
    }
  }
  pts.push(P[P.length - 1]);
  const S = [0];
  for (let i = 1; i < pts.length; i++) {
    S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  }
  return { pts, S, total: S[S.length - 1] };
}

export function rampPointAt(path, s, out = [0, 0, 0]) {
  const { pts, S } = path;
  if (s <= 0) { out[0] = pts[0][0]; out[1] = pts[0][1]; out[2] = pts[0][2]; return out; }
  if (s >= path.total) { const p = pts[pts.length - 1]; out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; return out; }
  let lo = 0, hi = S.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
  const f = (s - S[lo]) / (S[hi] - S[lo] || 1);
  for (let k = 0; k < 3; k++) out[k] = pts[lo][k] + (pts[hi][k] - pts[lo][k]) * f;
  out.i = lo;
  return out;
}

export class Physics {
  constructor(layout, rng = Math.random) {
    this.L = layout;
    this.rng = rng;
    this.R = layout.ballR * MM;
    this.events = [];
    this.time = 0;
    this.acc = 0;
    this.balls = [];
    this.nextBallId = 1;
    this.tilted = false;
    this.gravityK = 1; // share of normal gravity (the mothership turns it down)
    this.movers = []; // moving round bodies: invaders, robot feet, boats
    this._build();
  }

  // ------------------------------------------------------------------ build colliders
  _build() {
    const L = this.L;
    const segs = [];
    const addSeg = (a, b, o) => {
      const s = {
        ax: a[0] * MM, ay: a[1] * MM, bx: b[0] * MM, by: b[1] * MM,
        r: (o.r ?? 2) * MM, e: o.e ?? 0.42, tag: o.tag || 'wall', mat: matOf(o.tag), enabled: true, level: o.level ?? 1, ...o.extra,
      };
      const pad = s.r + this.R + 0.004;
      s.minx = Math.min(s.ax, s.bx) - pad; s.maxx = Math.max(s.ax, s.bx) + pad;
      s.miny = Math.min(s.ay, s.by) - pad; s.maxy = Math.max(s.ay, s.by) + pad;
      const dx = s.bx - s.ax, dy = s.by - s.ay;
      s.len2 = dx * dx + dy * dy;
      segs.push(s);
      return s;
    };
    for (const w of L.walls) {
      for (let i = 0; i < w.pts.length - 1; i++) addSeg(w.pts[i], w.pts[i + 1], { r: w.r, e: w.e, tag: w.kind, level: w.level });
    }
    // plunger rest (floor of the shooter lane)
    addSeg([L.shooter.x0, L.plunger.restY], [L.shooter.x1, L.plunger.restY], { r: 0, e: 0.15, tag: 'plunger' });
    // Roxy's boots
    if (L.roxy) for (const j of L.roxy.boots) addSeg(j.a, j.b, { r: j.r, e: 0.5, tag: 'roxy' });
    // stand-up targets
    for (const t of L.standups || []) {
      const hw = t.w / 2;
      addSeg([t.x - t.ux * hw, t.y - t.uy * hw], [t.x + t.ux * hw, t.y + t.uy * hw], { r: t.r, e: 0.55, tag: 'standup', level: t.level, extra: { standup: t.id } });
    }
    // skull jaw
    if (L.skull) for (const j of L.skull.jaw) addSeg(j.a, j.b, { r: j.r, e: 0.4, tag: 'skull' });
    // slings
    this.slings = L.slings.map((s) => {
      addSeg(s.A, s.B, { r: s.r, e: 0.55, tag: 'slingBody' });
      addSeg(s.B, s.C, { r: s.r, e: 0.55, tag: 'slingBody' });
      const face = addSeg(s.A, s.C, { r: s.r, e: 0.5, tag: 'sling', extra: { sling: s.id } });
      return { id: s.id, face, cool: 0 };
    });
    // drop targets
    this.targets = L.dropTargets.map((t) => {
      const hw = t.w / 2;
      const seg = addSeg([t.x - t.ux * hw, t.y - t.uy * hw], [t.x + t.ux * hw, t.y + t.uy * hw], { r: t.r, e: 0.35, tag: 'drop', extra: { target: t.id } });
      return { id: t.id, seg, up: true };
    });
    // gates
    this.gates = {};
    for (const g of L.gates) {
      const seg = addSeg(g.a, g.b, { r: 1.5, e: g.e, tag: 'gate', extra: { gate: g.id, oneWay: g.oneWay, nx: g.n[0], ny: g.n[1] } });
      seg.enabled = !g.switchable;
      this.gates[g.id] = seg;
    }
    this.segs = segs;

    this.circles = [];
    for (const p of L.posts) this.circles.push({ x: p.x * MM, y: p.y * MM, r: p.r * MM, e: p.e, tag: 'post', level: p.level ?? 1 });
    if (L.skull) this.circles.push({ x: L.skull.x * MM, y: L.skull.y * MM, r: L.skull.r * MM, e: 0.4, tag: 'skull', level: 1 });
    this.bumpers = L.bumpers.map((b) => {
      const c = { x: b.x * MM, y: b.y * MM, r: b.r * MM, e: 0.5, tag: 'bumper', bumper: b.id, cool: 0, level: 1 };
      this.circles.push(c);
      return c;
    });
    for (const c of this.circles) c.mat = matOf(c.tag);
    this.arcs = L.arcs.map((a) => ({ cx: a.cx * MM, cy: a.cy * MM, r: a.r * MM, e: a.e }));
    for (const bsh of L.bashes || []) this.circles.push({ x: bsh.x * MM, y: bsh.y * MM, r: bsh.r * MM, e: 0.55, tag: 'bash', mat: matOf('bash'), bash: bsh.id, level: bsh.level ?? 1, cool: 0 });
    // spinning discs (turntable): drag the ball along with the surface
    this.discs = (L.discs || []).map((d) => ({ id: d.id, x: d.x * MM, y: d.y * MM, r: d.r * MM, r2: (d.r * MM) ** 2, omega: d.omega, level: d.level ?? 1 }));

    this.flippers = L.flippers.map((f) => ({
      id: f.id, side: f.side, button: f.button || f.id, level: f.level ?? 1, x: f.x * MM, y: f.y * MM, len: f.len * MM, rB: f.rBase * MM, rT: f.rTip * MM,
      rest: f.rest, span: f.up - f.rest, sgn: Math.sign(f.up - f.rest), J: PHYS.flipper.inertia * (f.len * MM) ** 2,
      a: 0, w: 0, p: 0, settle: 0, pressed: false, angle: f.rest, omega: 0, dx: Math.cos(f.rest), dy: Math.sin(f.rest),
    }));

    // energy barriers: bounce until the rules switch them off
    this.shields = {};
    for (const w of L.shields || []) this.shields[w.id] = addSeg(w.a, w.b, { r: 3, e: 0.3, tag: 'shield', extra: { shield: w.id } });
    // rivers: bands in which the water drags the ball along
    this.flows = (L.flows || []).map((f) => ({ id: f.id, w2: (f.w * 0.5 * MM) ** 2, v: f.v, k: f.k, pts: f.pts.map((p) => [p[0] * MM, p[1] * MM]) }));
    // wall portals: what goes in at one end comes out of the other at the same speed
    this.portals = (L.portals || []).map((q) => ({ id: q.id, to: q.to, x: q.x * MM, y: q.y * MM, r: q.r * MM, nx: q.nx, ny: q.ny }));
    this.sensors = L.sensors.map((s, i) => ({ id: s.id, x: s.x * MM, y: s.y * MM, r2: (s.r * MM) ** 2, bit: 1 << i, level: s.level ?? 1 }));
    // scoops / saucers / holes: a ball inside the circle (and moving the right way) is held
    const scoops = (L.scoops || []).map((c) => ({ ...c }));
    if (L.skull) scoops.push({ id: 'skull', event: 'skull', x: L.skull.mouth.x, y: L.skull.mouth.y, r: L.skull.mouth.r, minVy: -0.2 });
    this.scoops = scoops.map((c) => ({
      id: c.id, event: c.event || 'scoop', x: c.x * MM, y: c.y * MM, r2: (c.r * MM) ** 2, level: c.level ?? 1,
      minVy: c.minVy ?? -99, maxVy: c.maxVy ?? 99, maxV2: (c.maxV ?? 99) ** 2, into: c.into || null, enabled: c.enabled !== false,
    }));
    // wire/plastic ramps as 1-D rails; the riff table's single ramp becomes rail 'ramp'
    const rails = (L.rails || []).map((r) => ({ ...r }));
    if (L.ramp) rails.unshift({ id: 'ramp', path: L.ramp.path, entry: { ...L.ramp.sensor, dir: L.ramp.dir }, exit: L.ramp.exit });
    this.rails = rails.map((r) => {
      const path = sampleRampPath(r.path);
      // commit point: first sample where the rail is at least 56 mm up
      const ci = path.pts.findIndex((p) => p[2] >= 0.056);
      return {
        id: r.id, path, commitS: path.S[ci < 0 ? 0 : ci],
        entry: r.entry ? { x: r.entry.x * MM, y: r.entry.y * MM, r2: (r.entry.r * MM) ** 2, dir: r.entry.dir, min: r.entry.min ?? 0.35 } : null,
        exit: r.exit ? { x: r.exit.x * MM, y: r.exit.y * MM, vx: r.exit.vx ?? 0, vy: r.exit.vy, level: r.exit.level ?? 1 } : null,
        hold: !!r.hold,
      };
    });
    this.railById = Object.fromEntries(this.rails.map((r, i) => [r.id, i]));
    this.drainY = L.drainY * MM;
    this.shooterX = L.shooter.x0 * MM;
    this._tmp = [0, 0, 0];
  }

  emit(type, data) {
    const e = data || {};
    e.type = type;
    e.t = this.time;
    this.events.push(e);
  }

  // ------------------------------------------------------------------ public controls
  addBall(xmm, ymm, vx = 0, vy = 0) {
    const b = {
      id: this.nextBallId++, x: xmm * MM, y: ymm * MM, vx, vy, mode: 'free', s: 0, sv: 0, z: 0, level: 1, rail: 0,
      sens: 0, still: 0, inShooter: false, age: 0,
      qx: vx, qy: vy, rz: 0, vz: 0,
    };
    this.balls.push(b);
    return b;
  }

  spawnInShooter() {
    const [x, y] = this.L.shooter.spawn;
    const b = this.addBall(x, y + 4 * this.balls.filter((o) => o.inShooter).length * 7, 0, 0);
    b.inShooter = true; // known before the first physics step, so an instant plunge works
    return b;
  }

  removeBall(ball) {
    const i = this.balls.indexOf(ball);
    if (i >= 0) this.balls.splice(i, 1);
  }

  setFlipper(id, pressed) {
    if (this.tilted) pressed = false;
    let changed = false;
    for (const f of this.flippers) {
      if (f.button === id && pressed !== f.pressed && !(pressed && f.dead)) { f.pressed = pressed; changed = true; }
    }
    if (changed) this.emit(pressed ? 'flipperUp' : 'flipperDown', { id });
  }

  /** Cuts the power of single flippers (tunnel after closing time). */
  setDead(ids, dead) { for (const f of this.flippers) if (ids.includes(f.id)) { f.dead = dead; if (dead) f.pressed = false; } }

  setDisc(id, omega) { for (const d of this.discs) if (d.id === id) d.omega = omega; }

  setScoop(id, enabled) { for (const c of this.scoops) if (c.id === id) c.enabled = enabled; }

  /** Put a ball somewhere (teleport), optionally on another playfield level. */
  placeBall(ball, xmm, ymm, o = {}) {
    ball.mode = o.mode || 'free';
    ball.x = xmm * MM; ball.y = ymm * MM; ball.z = (o.z ?? 0) * MM;
    ball.vx = o.vx ?? 0; ball.vy = o.vy ?? 0;
    ball.qx = ball.vx; ball.qy = ball.vy; ball.rz = 0; ball.vz = 0;
    ball.level = o.level ?? 1; ball.sens = 0; ball.still = 0;
    ball.show = o.show ?? ball.show;
  }

  /** Send a ball along a rail from its start (used for wire returns and lock releases). */
  sendToRail(ball, id, speed = 1, s = 0) {
    const ri = this.railById[id];
    if (ri === undefined) return false;
    ball.mode = 'ramp'; ball.rail = ri; ball.s = s; ball.sv = speed; ball.committed = true; ball.level = 1;
    return true;
  }

  setTilted(v) {
    this.tilted = v;
    if (v) for (const f of this.flippers) f.pressed = false;
  }

  setGate(id, closed) { if (this.gates[id]) this.gates[id].enabled = closed; }

  resetTargets() { for (const t of this.targets) { t.up = true; t.seg.enabled = true; } }

  /** Moving body, millimetres and mm/s. */
  addMover(o) {
    const m = { vx: 0, vy: 0, e: 0.6, on: true, cool: 0, ...o, x: o.x * MM, y: o.y * MM, r: o.r * MM };
    this.movers.push(m);
    return m;
  }

  setShield(id, on) { if (this.shields[id]) this.shields[id].enabled = on; }

  /** Launch every ball that rests on the plunger. power 0..1. Returns number of balls launched. */
  launch(power) {
    let n = 0;
    const P = PHYS.plunger;
    for (const b of this.balls) {
      if (b.mode === 'free' && b.inShooter && b.y < 0.2 && Math.abs(b.vy) < 0.4) {
        b.vy = (P.vMin + (P.vMax - P.vMin) * Math.max(0, Math.min(1, power))) * (1 + (this.rng() - 0.5) * 0.02);
        b.vx = 0; b.qx = 0; b.qy = 0; b.rz = 0; // struck in the middle: it skids first
        n++;
      }
    }
    if (n) this.emit('launch', { power });
    return n;
  }

  ejectSkull(ball) {
    const E = this.L.skull.eject;
    ball.mode = 'free';
    ball.x = E.x * MM; ball.y = E.y * MM;
    ball.vx = E.vx * (1 + (this.rng() - 0.5) * 0.25);
    ball.vy = E.vy * (1 + (this.rng() - 0.5) * 0.08);
    ball.qx = ball.vx; ball.qy = ball.vy; ball.rz = 0; ball.vz = 0;
    ball.sens = 0; ball.still = 0;
    this.emit('skullEject', { ball });
  }

  nudge(dx, dy) {
    for (const b of this.balls) if (b.mode === 'free') { b.vx += dx; b.vy += dy; }
  }

  ballsInShooter() { return this.balls.filter((b) => b.mode === 'free' && b.inShooter && b.y < 0.2).length; }

  // ------------------------------------------------------------------ stepping
  step(dt) {
    this.acc += Math.min(dt, 0.05);
    const h = PHYS.h;
    let n = 0;
    while (this.acc >= h && n < 80) { this._sub(h); this.acc -= h; n++; }
    if (n === 80) this.acc = 0;
  }

  _sub(h) {
    // a moving bat covers several millimetres per step: calculate its strokes three times finer
    if (this.flippers.some((f) => f.w !== 0 || (f.pressed && f.p < 1))) for (let k = 0; k < 3; k++) this._tick(h / 3);
    else this._tick(h);
  }

  _swing(f, h) {
    const F = PHYS.flipper, A = Math.abs(f.span);
    if (f.settle > 0) f.settle -= h;
    if (f.pressed) f.w += (f.a > A - F.eos ? F.hold : F.accel * Math.max(0, 1 - f.w / F.omegaMax)) * h;
    else if (f.a > 0 || f.w > 0) f.w = Math.max(Math.min(f.w, -F.omegaDown), f.w - F.release * h);
    if (!f.pressed || f.a < A * 0.8) f.up = false;
    else if (f.up) f.w *= Math.max(0, 1 - F.damp * h);
    f.a += f.w * h;
    if (f.a >= A) {
      f.a = A; f.up = f.pressed;
      if (f.w > 3) f.settle = F.settle;
      if (f.w > 0) { f.w *= -F.stopBounce; if (f.w > -1.5) f.w = 0; }
    } else if (f.a <= 0) {
      f.a = 0;
      if (f.w < 0) { f.w *= -F.stopBounce; if (f.w < 1.5) f.w = 0; }
    }
    f.p = f.a / A;
    f.angle = f.rest + f.sgn * f.a;
    f.omega = f.sgn * f.w;
    f.dx = Math.cos(f.angle); f.dy = Math.sin(f.angle);
  }

  _tick(h) {
    this.time += h;
    for (const f of this.flippers) this._swing(f, h);
    for (const s of this.slings) if (s.cool > 0) s.cool -= h;
    for (const b of this.bumpers) if (b.cool > 0) b.cool -= h;

    for (const m of this.movers) { m.x += m.vx * h; m.y += m.vy * h; if (m.cool > 0) m.cool -= h; }

    const balls = this.balls;
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      b.age += h;
      if (b.mode === 'free') this._free(b, h);
      else if (b.mode === 'ramp') this._ramp(b, h);
      else if (b.mode === 'held' && b.release) this._release(b);
    }
    // ball-ball
    const R = this.R;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.mode !== 'free') continue;
      for (let j = i + 1; j < balls.length; j++) {
        const c = balls[j];
        if (c.mode !== 'free' || c.level !== a.level) continue;
        const dx = c.x - a.x, dy = c.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 4 * R * R && d2 > 1e-12) {
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = 2 * R - d;
          a.x -= nx * pen * 0.5; a.y -= ny * pen * 0.5; c.x += nx * pen * 0.5; c.y += ny * pen * 0.5;
          const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
          if (rv < 0) {
            const j2 = -(1 + 0.92) * rv * 0.5;
            a.vx -= j2 * nx; a.vy -= j2 * ny; c.vx += j2 * nx; c.vy += j2 * ny;
            if (rv < -0.5) this.emit('ballHit', { speed: -rv, x: a.x + nx * R, y: a.y + ny * R });
          }
        }
      }
    }
  }

  /** Contact with something solid; returns the impact speed. (ux, uy) is the speed of the surface. */
  _collide(b, nx, ny, pen, e, mat, ux = 0, uy = 0) {
    b.x += nx * pen; b.y += ny * pen;
    const vn = (b.vx - ux) * nx + (b.vy - uy) * ny;
    if (vn >= 0) return 0;
    const ee = -vn > PHYS.restThreshold ? Math.min(0.92, e * mat.gain) / (1 - mat.fall * vn) : 0;
    const j = -(1 + ee) * vn;
    b.vx += j * nx; b.vy += j * ny;
    this._rub(b, nx, ny, j, mat.mu, ux * -ny + uy * nx);
    return -vn;
  }

  /** Friction at the ball's equator for a normal impulse j: along the surface it trades speed for side spin, vertically it brakes the roll. */
  _rub(b, nx, ny, j, mu, ut) {
    const st = b.vx * -ny + b.vy * nx - b.rz - ut; // sliding along the surface
    const sz = b.qx * nx + b.qy * ny; // the rolling ball's front moves down the wall
    const s = Math.sqrt(st * st + sz * sz);
    if (s < 1e-7) return;
    const k = Math.min(2 / 7, (mu * j) / s);
    b.vx += k * st * ny; b.vy -= k * st * nx; b.rz += 2.5 * k * st;
    b.qx -= 2.5 * k * sz * nx; b.qy -= 2.5 * k * sz * ny;
    if (j > 0.6) b.vz = Math.min(0.42, b.vz - 0.6 * k * sz); // hard hits make it hop
  }

  /** Playfield contact: skidding turns into rolling. (ux, uy) is the speed of the ground (turntable). */
  _ground(b, h, mu, ux, uy) {
    const sx = b.vx - b.qx - ux, sy = b.vy - b.qy - uy, s = Math.sqrt(sx * sx + sy * sy);
    if (s > 1e-9) {
      const f = Math.min(1, (3.5 * mu * PHYS.normal * this.gravityK * h) / s);
      b.vx -= (sx * f * 2) / 7; b.vy -= (sy * f * 2) / 7;
      b.qx += (sx * f * 5) / 7; b.qy += (sy * f * 5) / 7;
    }
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (v > 1e-6) { const k = Math.max(0, 1 - (PHYS.rollDrag * h) / v); b.vx *= k; b.vy *= k; b.qx *= k; b.qy *= k; }
    b.rz *= 1 - 1.2 * h;
  }

  _free(b, h) {
    const R = this.R;
    const lv = b.level;
    b.vy -= PHYS.gravity * this.gravityK * h;
    // height above the playfield: hops after hard hits, and falls from ramps and hooks
    if (b.z > 0 || b.vz > 0) {
      b.vz -= PHYS.normal * this.gravityK * h;
      b.z += b.vz * h;
      if (b.z <= 0) {
        b.z = 0;
        if (b.vz < -0.7) this.emit('land', { speed: -b.vz, x: b.x, y: b.y });
        b.vz = b.vz < -0.3 ? b.vz * -0.34 : 0;
      }
    }
    if (b.z < 0.0004) {
      let mu = b.wet ? 0.03 : PHYS.slide, ux = 0, uy = 0;
      for (const d of this.discs) {
        if (d.level !== lv) continue;
        const dx = b.x - d.x, dy = b.y - d.y;
        if (dx * dx + dy * dy < d.r2) { ux = -d.omega * dy; uy = d.omega * dx; mu = 0.55; }
      }
      this._ground(b, h, mu, ux, uy);
    }
    let sp2 = b.vx * b.vx + b.vy * b.vy;
    if (sp2 > PHYS.maxSpeed * PHYS.maxSpeed) {
      const k = PHYS.maxSpeed / Math.sqrt(sp2);
      b.vx *= k; b.vy *= k; sp2 = PHYS.maxSpeed * PHYS.maxSpeed;
    }
    b.x += b.vx * h; b.y += b.vy * h;
    const high = b.z > 0.026; // still in the air above the toys: only the cabinet can stop it
    // arch
    for (const a of this.arcs) {
      if (lv === 1 && b.y >= a.cy) {
        const dx = b.x - a.cx, dy = b.y - a.cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        const lim = a.r - R;
        if (d > lim) {
          const imp = this._collide(b, -dx / d, -dy / d, d - lim, a.e, PHYS.mat.steel);
          if (imp > 0.5) this.emit('wall', { speed: imp, x: b.x, y: b.y });
        }
      }
    }
    // segments
    const segs = this.segs;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (!s.enabled || s.level !== lv || (high && s.tag !== 'outer') || b.x < s.minx || b.x > s.maxx || b.y < s.miny || b.y > s.maxy) continue;
      const sx = s.bx - s.ax, sy = s.by - s.ay;
      let t = s.len2 > 0 ? ((b.x - s.ax) * sx + (b.y - s.ay) * sy) / s.len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = s.ax + sx * t, py = s.ay + sy * t;
      const dx = b.x - px, dy = b.y - py;
      const lim = R + s.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= lim * lim || d2 < 1e-14) continue;
      const d = Math.sqrt(d2);
      let nx = dx / d, ny = dy / d;
      if (s.tag === 'gate' && s.oneWay) {
        const side = (b.x - s.ax) * s.nx + (b.y - s.ay) * s.ny;
        if (side <= 0 || b.vx * s.nx + b.vy * s.ny >= 0) continue;
        nx = s.nx; ny = s.ny;
        const pen = lim - side;
        if (pen <= 0) continue;
        const imp = this._collide(b, nx, ny, Math.min(pen, lim - d + 0.0005), s.e, s.mat);
        if (imp > 0.4) this.emit('gate', { id: s.gate, speed: imp });
        continue;
      }
      const vnIn = -(b.vx * nx + b.vy * ny);
      if (s.tag === 'sling') {
        const sl = this.slings.find((q) => q.id === s.sling);
        if (vnIn > 0.3 && t > 0.14 && t < 0.86 && sl.cool <= 0 && !this.tilted) {
          b.x += nx * (lim - d); b.y += ny * (lim - d);
          const vn = b.vx * nx + b.vy * ny;
          const out = PHYS.slingKick * (0.75 + 0.25 * Math.sin(Math.PI * t)) + 0.2 * vnIn; // strongest in the middle of the band
          b.vx += (out - vn) * nx; b.vy += (out - vn) * ny;
          sl.cool = 0.09;
          this.emit('sling', { id: s.sling, speed: vnIn, x: px, y: py, nx, ny });
          continue;
        }
      }
      const imp = this._collide(b, nx, ny, lim - d, s.e, s.mat);
      if (s.tag === 'shield') { this.emit('shield', { id: s.shield, ball: b, speed: imp }); return; }
      if (s.tag === 'drop') {
        if (imp > 0.25) {
          const tg = this.targets[s.target];
          tg.up = false; s.enabled = false;
          this.emit('dropTarget', { id: s.target, speed: imp, x: px, y: py });
        }
      } else if (s.tag === 'standup') {
        if (imp > 0.25) this.emit('standup', { id: s.standup, speed: imp, x: px, y: py });
      } else if (imp > 0.45) {
        this.emit(s.tag === 'gate' ? 'gate' : 'wall', { speed: imp, x: px, y: py, id: s.gate, kind: s.tag });
      }
    }
    if (high) return;
    // circles
    const circles = this.circles;
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      if (c.level !== lv) continue;
      const dx = b.x - c.x, dy = b.y - c.y;
      const lim = R + c.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= lim * lim || d2 < 1e-14) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      if (c.tag === 'bumper') {
        const vnIn = -(b.vx * nx + b.vy * ny);
        // the skirt of a real pop bumper closes its switch at the slightest touch
        c.touch = (c.touch || 0) + h;
        if ((vnIn > 0.06 || c.touch > 0.12) && c.cool <= 0 && !this.tilted) {
          c.touch = 0;
          b.x += nx * (lim - d); b.y += ny * (lim - d);
          const vn = b.vx * nx + b.vy * ny;
          const out = PHYS.bumperKick + 0.3 * vnIn;
          b.vx += (out - vn) * nx; b.vy += (out - vn) * ny;
          // a touch of chaos so the ball does not ping-pong on one line
          const j = (this.rng() - 0.5) * 0.3;
          b.vx += -ny * j; b.vy += nx * j;
          c.cool = 0.07;
          this.emit('bumper', { id: c.bumper, speed: vnIn, x: c.x + nx * c.r, y: c.y + ny * c.r, nx, ny });
          continue;
        }
      }
      const imp = this._collide(b, nx, ny, lim - d, c.e, c.mat);
      if (c.tag === 'bash') { if (imp > 0.3) this.emit('bash', { id: c.bash, speed: imp, x: c.x + nx * c.r, y: c.y + ny * c.r, nx, ny }); continue; }
      if (imp > 0.45) this.emit(c.tag === 'post' ? 'post' : 'wall', { speed: imp, x: c.x + nx * c.r, y: c.y + ny * c.r, kind: c.tag });
    }
    // moving bodies
    if (b.pierce > 0) b.pierce -= h;
    for (const m of this.movers) {
      if (!m.on || lv !== 1) continue;
      const dx = b.x - m.x, dy = b.y - m.y, lim = R + m.r, d2 = dx * dx + dy * dy;
      if (d2 >= lim * lim || d2 < 1e-14) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const rel = -((b.vx - m.vx) * nx + (b.vy - m.vy) * ny);
      if (b.pierce > 0 && m.soft) { // a tank shell goes straight through
        if (m.cool <= 0) { m.cool = 0.12; this.emit('mover', { id: m.id, mover: m, ball: b, speed: 3, x: m.x, y: m.y, pierce: true }); }
        continue;
      }
      this._collide(b, nx, ny, lim - d, m.e, PHYS.mat.plastic, m.vx, m.vy);
      if (rel > 0.12 && m.cool <= 0) {
        if (m.kick) { b.vx += m.kick * nx; b.vy += m.kick * ny; }
        m.cool = 0.12;
        this.emit('mover', { id: m.id, mover: m, ball: b, speed: rel, x: m.x + nx * m.r, y: m.y + ny * m.r });
      }
    }
    // rivers
    if (lv === 1) for (const f of this.flows) {
      let best = f.w2, fx = 0, fy = 0;
      for (let i = 0; i < f.pts.length - 1; i++) {
        const a = f.pts[i], c = f.pts[i + 1];
        const sx = c[0] - a[0], sy = c[1] - a[1], l2 = sx * sx + sy * sy;
        const t = Math.max(0, Math.min(1, ((b.x - a[0]) * sx + (b.y - a[1]) * sy) / l2));
        const dx = b.x - a[0] - sx * t, dy = b.y - a[1] - sy * t, q = dx * dx + dy * dy;
        if (q < best) { best = q; const l = Math.sqrt(l2); fx = sx / l; fy = sy / l; }
      }
      const wet = best < f.w2;
      if (wet) {
        const k = Math.min(1, f.k * h);
        b.vx += (fx * f.v - b.vx) * k; b.vy += (fy * f.v - b.vy) * k + PHYS.gravity * 0.6 * h; // the water carries part of the weight
        b.qx += (b.vx - b.qx) * k; b.qy += (b.vy - b.qy) * k;
        if (!b.wet) this.emit('splash', { id: f.id, ball: b, x: b.x, y: b.y, speed: Math.sqrt(sp2) });
      }
      b.wet = wet;
    }
    // portals
    if (b.warp > 0) b.warp -= h;
    else if (lv === 1) for (const q of this.portals) {
      const dx = b.x - q.x, dy = b.y - q.y;
      if (dx * dx + dy * dy > q.r * q.r || b.vx * q.nx + b.vy * q.ny > -0.12) continue;
      const o = this.portals.find((z) => z.id === q.to);
      const c = -(q.nx * o.nx + q.ny * o.ny), s2 = -(q.nx * o.ny - q.ny * o.nx);
      let vx = b.vx * c - b.vy * s2, vy = b.vx * s2 + b.vy * c;
      const sp = Math.hypot(vx, vy), k = Math.max(sp, 0.9) / (sp || 1);
      vx *= k; vy *= k;
      this.emit('portal', { from: q.id, to: o.id, ball: b, speed: sp, x: o.x, y: o.y });
      b.x = o.x + o.nx * R * 0.6; b.y = o.y + (b.y - q.y) * 0.5; b.vx = vx; b.vy = vy; b.warp = 0.25;
      const qx = b.qx * c - b.qy * s2; b.qy = b.qx * s2 + b.qy * c; b.qx = qx; b.sens = 0;
      break;
    }
    // flippers
    const FP = PHYS.flipper;
    for (const f of this.flippers) {
      if (f.level !== lv) continue;
      const rx = b.x - f.x, ry = b.y - f.y;
      let t = (rx * f.dx + ry * f.dy) / f.len;
      if (t < -0.4 || t > 1.4) continue;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = f.x + f.dx * f.len * t, py = f.y + f.dy * f.len * t;
      const dx = b.x - px, dy = b.y - py;
      const fr = f.rB + (f.rT - f.rB) * t;
      const lim = R + fr;
      const d2 = dx * dx + dy * dy;
      if (d2 >= lim * lim || d2 < 1e-14) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x += nx * (lim - d); b.y += ny * (lim - d);
      const cx = px + nx * fr - f.x, cy = py + ny * fr - f.y;
      const fvx = -f.omega * cy, fvy = f.omega * cx;
      const vn = (b.vx - fvx) * nx + (b.vy - fvy) * ny;
      if (vn < 0) {
        // ball and bat share the impulse by their inertia; a bat lying on its stop does not give way
        const lever = cx * ny - cy * nx, push = -lever * f.sgn;
        const rigid = (f.a <= 0 && push < 0) || (f.p >= 1 && push > 0);
        const J = f.J * (f.p > 0.93 && f.pressed ? FP.latch : 1);
        const give = rigid ? 0 : (lever * lever) / J;
        const ee = -vn > FP.stick && f.settle <= 0 ? FP.e / (1 - FP.fall * vn) : 0;
        const j = (-(1 + ee) * vn) / (1 + give);
        b.vx += j * nx; b.vy += j * ny;
        if (!rigid) f.w += (push * j) / J, f.omega = f.sgn * f.w;
        this._rub(b, nx, ny, j, FP.mu, fvx * -ny + fvy * nx);
        if (-vn > 0.8) this.emit('flipperHit', { id: f.id, speed: -vn, x: b.x, y: b.y });
      }
    }

    // turntables
    for (const d of this.discs) {
      if (d.level !== lv) continue;
      const dx = b.x - d.x, dy = b.y - d.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < d.r2) {
        if (!b.onDisc) { b.onDisc = d.id; this.emit('disc', { id: d.id, ball: b }); }
      } else if (b.onDisc === d.id) b.onDisc = null;
    }
    // sensors
    let mask = 0;
    for (const s of this.sensors) {
      if (s.level !== lv) continue;
      const dx = b.x - s.x, dy = b.y - s.y;
      if (dx * dx + dy * dy < s.r2) {
        mask |= s.bit;
        if (!(b.sens & s.bit)) this.emit('sensor', { id: s.id, ball: b, vx: b.vx, vy: b.vy });
      }
    }
    b.sens = mask;
    b.inShooter = lv === 1 && b.x > this.shooterX && b.y < 0.83;

    // scoops, saucers, holes
    for (const c of this.scoops) {
      if (!c.enabled || c.level !== lv) continue;
      const dx = b.x - c.x, dy = b.y - c.y;
      if (dx * dx + dy * dy < c.r2 && b.vy > c.minVy && b.vy < c.maxVy && sp2 < c.maxV2) {
        b.mode = 'held'; b.vx = 0; b.vy = 0;
        b.x = c.x; b.y = c.y;
        this.emit(c.event, { ball: b, id: c.id });
        return;
      }
    }
    // ramp entrances
    if (lv === 1) for (let ri = 0; ri < this.rails.length; ri++) {
      const rail = this.rails[ri], en = rail.entry;
      if (!en) continue;
      const dx = b.x - en.x, dy = b.y - en.y;
      if (dx * dx + dy * dy < en.r2) {
        const d = en.dir;
        const along = b.vx * d[0] + b.vy * d[1];
        if (along > en.min) {
          const p0 = rail.path.pts[0];
          b.mode = 'ramp'; b.rail = ri;
          b.sv = Math.min(along, PHYS.ramp.max);
          // nearest arc length to the current position
          b.s = Math.max(0.004, (b.x - p0[0]) * d[0] + (b.y - p0[1]) * d[1]);
          b.committed = false;
          this.emit('rampEnter', { ball: b, speed: along, id: rail.id });
          return;
        }
      }
    }
    // drain / lost (the tunnel level has no drain)
    if (lv === 1 && ((b.y < this.drainY && b.x < this.shooterX) || b.x < -0.03 || b.x > 0.55 || b.y > 1.1 || b.y < -0.03)) {
      this.emit('drain', { ball: b, lost: !(b.y < this.drainY) });
      this.removeBall(b);
      return;
    }
    // stillness tracking for ball search
    if (sp2 < 0.0016) b.still += h; else b.still = 0;
  }

  _release(b) {
    const r = b.release;
    b.release = null;
    this.placeBall(b, r.x, r.y, { vx: r.vx, vy: r.vy, level: r.level ?? 1 });
  }

  _ramp(b, h) {
    const rail = this.rails[b.rail || 0];
    const path = rail.path;
    const RP = PHYS.ramp;
    const p = rampPointAt(path, b.s, this._tmp);
    const i = Math.min(p.i ?? 0, path.pts.length - 2);
    const a = path.pts[i], c = path.pts[i + 1];
    const ds = path.S[i + 1] - path.S[i] || 1e-6;
    const dyds = (c[1] - a[1]) / ds, dzds = (c[2] - a[2]) / ds;
    b.sv += (-RP.gy * dyds - RP.gz * dzds - RP.drag * b.sv) * h;
    if (!b.committed && b.s >= rail.commitS) { b.committed = true; this.emit('rampCommit', { ball: b, id: rail.id }); }
    if (b.committed && b.sv < RP.minCruise) b.sv = RP.minCruise;
    if (b.sv > RP.max) b.sv = RP.max;
    b.s += b.sv * h;
    if (b.s <= 0) {
      const d = rail.entry ? rail.entry.dir : [0, 1];
      b.mode = 'free';
      b.x = path.pts[0][0]; b.y = path.pts[0][1]; b.z = 0;
      const v = Math.max(0.2, -b.sv);
      b.vx = -d[0] * v; b.vy = -d[1] * v; b.sens = 0;
      b.qx = b.vx * 1.4; b.qy = b.vy * 1.4; b.rz = 0; b.vz = 0;
      this.emit('rampFail', { ball: b, id: rail.id });
      return;
    }
    if (b.s >= path.total) {
      const E = rail.exit;
      if (!E || rail.hold) {
        // the rail ends at a junction (lock, diverter): the rules decide where the ball goes next
        const q = path.pts[path.pts.length - 1];
        b.mode = 'held'; b.x = q[0]; b.y = q[1]; b.z = q[2]; b.vx = 0; b.vy = 0;
        this.emit('rampDone', { ball: b, id: rail.id, held: true, speed: b.sv });
        return;
      }
      b.mode = 'free'; b.x = E.x; b.y = E.y; b.z = 0; b.level = E.level;
      b.vx = E.vx; b.vy = E.vy === undefined ? -Math.min(b.sv, RP.exitMax) : E.vy; b.sens = 0;
      // on two wires the ball turns faster than it travels: it speeds up when it touches down
      b.qx = b.vx * 1.5; b.qy = b.vy * 1.5; b.rz = 0; b.vz = 0;
      this.emit('rampDone', { ball: b, id: rail.id });
      return;
    }
    const q = rampPointAt(path, b.s, this._tmp);
    b.qx = ((q[0] - b.x) / h) * 1.9; b.qy = ((q[1] - b.y) / h) * 1.9; b.rz = 0; b.vz = 0;
    b.x = q[0]; b.y = q[1]; b.z = q[2];
  }
}
