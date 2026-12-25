// ERDABWEHR rules. A defence game played with a pinball, in the spirit of the arcades:
//   - five waves march down the playfield: saucers, ground troops, the war robot, armoured saucers
//     and finally the mothership, which turns gravity down and has to be hit through its beam
//   - three energy barriers catch the ball instead of a ball saver; hits and invaders drain them,
//     the reactor cells on the right recharge them
//   - the tank takes the ball in and the player aims the gun; its shell goes through whole columns
// When the ship is down, the counterstrike multiball starts and the next invasion comes faster.

import { Game, RULES } from './game.js';

const MM = 0.001;
export const WAVES = [
  { id: 'saucers', rows: 2, cols: 5, kind: 0, hp: 1, speed: 66, award: 50000 },
  { id: 'troops', rows: 3, cols: 5, kind: 1, hp: 1, speed: 60, award: 75000 },
  { id: 'robot', boss: true, hp: 6, award: 125000 },
  { id: 'armada', rows: 2, cols: 5, kind: 2, hp: 2, speed: 64, award: 100000 },
  { id: 'ship', ship: true, award: 0 },
];
export const MAX_CHARGE = 3;
const SHIP_HP = 4;
const PITCH = 60, INVADER_R = 15;

export class GameAlien extends Game {
  _resetGame() {
    super._resetGame();
    this.lockLit = false;
    this.anims = [];
    this.level = 1;
    this.waveIdx = 0;
    this.wave = null;
    this.waveAt = 0;
    this.counter = false;
    this.shipHP = SHIP_HP;
    this.shipsDown = 0;
    this.kills = 0;
    this.tankReadyAt = 0;
    this.aim = null;
    this.robot = null;
    this.charge = { L: 2, C: 2, R: 2 };
    Object.assign(this.stats, { waves: 0, shipHits: 0, robots: 0, invaders: 0 });
    if (this.phys) { this.phys.movers.length = 0; this.phys.gravityK = 1; this.phys.setScoop('beam', false); }
  }

  _resetBall() {
    super._resetBall();
    this.cells = [false, false, false];
    this.chain = 0;
    this.aim = null;
    this.bonusX = Math.max(1, Math.min(5, 1 + this.waveIdx));
  }

  startGame() { super.startGame(); this.waveAt = this.time + 2.5; }

  _startBall() {
    super._startBall();
    this.ballSaveArmed = false; // the city's barriers do that job here
    // the city gets a little time to recharge between two balls
    for (const k of 'LCR') this.charge[k] = Math.max(this.charge[k], 2);
    this.phys.setScoop('tank', true);
    this._shields();
    // the march stops while the next ball is on its way
    if (this.wave && this.wave.inv.length) for (const v of this.wave.inv) v.m.y += 60 * MM;
    this._lamps();
  }

  /** Barriers stand while they have charge; a tilt switches them all off. */
  _shields() { for (const k of 'LCR') this.phys.setShield(k, this.charge[k] > 0 && !this.tilted); }

  nudge(dir) { super.nudge(dir); if (this.tilted) this._shields(); }

  _drainCharge(k) {
    this.charge[k] = Math.max(0, this.charge[k] - 1);
    this._shields();
    if (!this.charge[k]) { this.fx('shieldDown', { id: k }); this.msg('shieldDown', null, { dur: 1.4, pri: 3 }); }
    this._lamps();
  }

  // ------------------------------------------------------------------ the invasion
  _startWave() {
    const def = WAVES[this.waveIdx], P = this.phys;
    P.movers.length = 0;
    this.wave = { def, idx: this.waveIdx, inv: [], dir: 1, left: 0 };
    if (def.boss) {
      const A = this.L.alien.robot;
      this.robot = { x: 240, y: 830, hp: def.hp + this.level - 1, max: def.hp + this.level - 1, t: 0, step: 0 };
      this.robot.feet = [-A.legs, A.legs].map((dx, i) => P.addMover({ id: `foot${i}`, x: 240 + dx, y: 830, r: 10, e: 0.55, dx }));
    } else if (def.ship) {
      P.gravityK = 0.42;
      P.setScoop('beam', true);
      this.shipHP = SHIP_HP;
      this.fx('gravity', { low: true });
    } else {
      for (let r = 0; r < def.rows; r++) for (let c = 0; c < def.cols; c++) {
        const m = P.addMover({ id: `inv${r * def.cols + c}`, x: 120 + c * PITCH, y: 735 + r * PITCH * 0.92, r: INVADER_R, e: 0.5, soft: true });
        this.wave.inv.push({ m, hp: def.hp, max: def.hp, kind: def.kind, slot: r * def.cols + c, born: this.time + r * 0.25 + c * 0.05 });
      }
    }
    this.fx('waveStart', { idx: this.waveIdx, id: def.id });
    this.msg(`wave_${def.id}`, null, { dur: 2.6, pri: 5, anim: 'flash' });
    this._lamps();
  }

  _waveClear(next = 3) {
    const w = this.wave;
    this.wave = null; this.robot = null;
    this.phys.movers.length = 0;
    this.stats.waves++;
    if (w.def.award) {
      const pts = this.add(w.def.award * this.level);
      this.fx('waveDone', { idx: w.idx, id: w.def.id, points: pts });
      this.msg('waveDone', { p: pts }, { dur: 2.2, pri: 5, anim: 'flash' });
    }
    this.waveIdx = (w.idx + 1) % WAVES.length;
    this.bonusX = Math.max(this.bonusX, Math.min(5, 1 + this.waveIdx));
    if (!this.multiball) this._recharge();
    this.waveAt = this.time + next;
    this._lamps();
  }

  /** One more charge for the weakest barrier. */
  _recharge() {
    const k = [...'CLR'].sort((a, b) => this.charge[a] - this.charge[b])[0];
    this.charge[k] = Math.min(MAX_CHARGE, this.charge[k] + 1);
    this._shields(); this.fx('recharge', { id: k });
  }

  _march(dt) {
    const w = this.wave, F = this.L.alien.field;
    if (!w || !w.inv.length) return;
    // fewer invaders march faster, as they always have
    const alive = w.inv.length, total = w.def.rows * w.def.cols;
    const busy = this.phys.balls.some((b) => b.mode === 'free' && !b.inShooter) || this.aim;
    const v = (w.def.speed + 60 * (1 - alive / total)) * (1 + 0.15 * (this.level - 1)) * (busy ? 1 : 0.25);
    let lo = 1e9, xl = 1e9, xr = -1e9;
    for (const i of w.inv) { const x = i.m.x / MM, y = i.m.y / MM; lo = Math.min(lo, y); xl = Math.min(xl, x); xr = Math.max(xr, x); }
    const x0 = (lo < 575 ? 108 : F.x0) + INVADER_R;
    if ((w.dir > 0 && xr > F.x1 - INVADER_R) || (w.dir < 0 && xl < x0)) { w.dir = -w.dir; w.drop = (w.drop || 0) + 36; this.fx('march', { n: alive }); }
    const dy = Math.min(w.drop || 0, 90 * dt); w.drop = (w.drop || 0) - dy;
    for (const i of w.inv) { i.m.vx = dy ? 0 : w.dir * v * MM; i.m.y -= dy * MM; }
    for (let k = w.inv.length - 1; k >= 0; k--) {
      const i = w.inv[k];
      if (i.m.y / MM > F.line) continue;
      // through the line: strikes the nearest barrier
      const x = i.m.x / MM, id = x < 160 ? 'L' : x > 320 ? 'R' : 'C';
      this._remove(i);
      this.fx('cityHit', { id, x: i.m.x, y: i.m.y });
      this.msg('cityHit', null, { dur: 1.2, pri: 3 });
      this._drainCharge(id);
    }
    if (!w.inv.length && this.wave === w) this._waveClear();
  }

  _remove(i) {
    i.m.on = false;
    this.wave.inv.splice(this.wave.inv.indexOf(i), 1);
    const q = this.phys.movers.indexOf(i.m); if (q >= 0) this.phys.movers.splice(q, 1);
  }

  _walk(dt) {
    // the robot strides down the table; stagger when hit
    const r = this.robot;
    if (!r) return;
    r.t += dt;
    r.stun = Math.max(0, (r.stun || 0) - dt);
    const go = r.stun > 0 ? 0 : 1;
    r.phase = (r.phase || 0) + dt * go;
    r.y -= 19 * dt * go * (1 + 0.15 * (this.level - 1));
    r.x = 240 + Math.sin(r.phase * 0.45) * 95;
    const st = Math.floor(r.phase * 1.4); if (st !== r.step) { r.step = st; this.fx('robotStep', { x: r.x * MM, y: r.y * MM }); }
    for (const f of r.feet) {
      const nx = (r.x + f.dx) * MM, ny = r.y * MM;
      f.vx = (nx - f.x) / Math.max(dt, 1e-3); f.vy = (ny - f.y) / Math.max(dt, 1e-3);
      const sp = Math.hypot(f.vx, f.vy); if (sp > 0.3) { f.vx *= 0.3 / sp; f.vy *= 0.3 / sp; }
    }
    // between the legs: a direct hit on the power core
    for (const b of this.phys.balls) {
      const side = b.y > r.y * MM;
      if (b.mode === 'free' && b.robotSide !== undefined && b.robotSide !== side && Math.abs(b.x / MM - r.x) < 17) {
        const pts = this.add(15000 * this.level, b);
        this.stats.tunnels++;
        this.fx('tunnel', { points: pts, big: false, x: b.x, y: b.y });
        this.msg('tunnel', { p: pts }, { dur: 1.3, pri: 3 });
        this._robotHit({ x: b.x, y: b.y }, 2);
        if (!this.robot) return;
      }
      b.robotSide = side;
    }
    if (r.y < this.L.alien.field.line + 20) {
      // it reaches the city, tears down one charge everywhere and stomps back to the start
      for (const k of 'LCR') this._drainCharge(k);
      this.fx('cityHit', { id: 'C', x: 0.24, y: 0.3 });
      r.y = 830; for (const f of r.feet) f.y = 0.83;
    }
  }

  _robotHit(e, n) {
    const r = this.robot;
    this._switchHit();
    r.hp -= n; r.stun = 0.8; r.y = Math.min(830, r.y + 10);
    this.add(4000, e);
    this.fx('robotBash', e);
    if (r.hp <= 0) {
      this.stats.robots++;
      if (this.extraBallsGiven < 3 && this.stats.robots % 2 === 0) { this.extraBalls++; this.extraBallsGiven++; this.fx('extraBall'); this.msg('extraBall', null, { dur: 2.2, pri: 4 }); }
      this.fx('robotDown', { n: this.stats.robots });
      this._waveClear(4);
    } else this.msg('robot', { n: r.max - r.hp, m: r.max }, { dur: 1, pri: 1 });
  }

  _hit(e) {
    const m = e.mover;
    if (this.state !== 'playing' || this.tilted) return;
    if (m.id.startsWith('foot')) { if (this.robot) this._robotHit(e, 1); return; }
    const i = this.wave && this.wave.inv.find((q) => q.m === m);
    if (!i) return;
    const skill = this.skillActive && this._launched;
    this._switchHit();
    i.hp -= e.pierce ? 2 : 1;
    if (i.hp > 0) { this.add(1000, e); this.fx('armorHit', { slot: i.slot, x: e.x, y: e.y }); return; }
    this._remove(i);
    this.kills++; this.stats.invaders++; this.b.bumpers += 2;
    // kills without a flipper touch in between are worth more and more
    this.chain++;
    const base = this.multiball ? 10000 : 2500;
    const pts = this.add(base * Math.min(8, this.chain) * this.level, { x: m.x, y: m.y });
    if (this.multiball) this.stats.jackpots++;
    this.fx('invaderDown', { slot: i.slot, kind: i.kind, chain: this.chain, points: pts, x: m.x, y: m.y, pierce: !!e.pierce });
    if (skill) { const p = this.add(RULES.skillShot * this.ball); this.fx('skillShot', { points: p }); this.msg('skill', { p }, { dur: 1.8, pri: 4, anim: 'flash' }); }
    else if (this.chain >= 3) this.msg('chain', { n: this.chain, p: pts }, { dur: 1, pri: 2 });
    if (!this.wave.inv.length) this._waveClear();
  }

  // ------------------------------------------------------------------ tank: load, aim, fire
  flipper(id, pressed) {
    if (this.aim && pressed) { this._fire(); return; }
    super.flipper(id, pressed);
  }

  _tankAngle() {
    const T = this.L.alien.tank, a = this.aim;
    const k = 0.5 - 0.5 * Math.cos((this.time - a.t0) * 1.9);
    return ((T.min + (T.max - T.min) * k) * Math.PI) / 180;
  }

  _fire() {
    const T = this.L.alien.tank, b = this.aim.ball, a = this._tankAngle();
    this.aim = null;
    if (!this.phys.balls.includes(b)) return;
    b.show = false;
    this.phys.placeBall(b, T.x + Math.cos(a) * T.muzzle + 14, T.y + Math.sin(a) * T.muzzle + 14, { vx: Math.cos(a) * 3.7, vy: Math.sin(a) * 3.7 });
    b.pierce = 0.7;
    this.chain = 0;
    this.phys.setScoop('tank', false);
    this.tankReadyAt = this.time + 9;
    this.fx('tankFire', { angle: a });
    this._lamps();
  }

  _scoop(e) {
    const ball = e.ball;
    if (e.id === 'tank') {
      ball.show = false;
      this.fx('scoopEnter', { id: 'tank', ball });
      if (this.state !== 'playing' || this.tilted || this.aim) { this.after(0.6, () => this._eject(ball, 'tank')); return; }
      this._switchHit();
      this.add(3000, ball);
      this.aim = { ball, t0: this.time + 0.35 };
      this.fx('tankLoad', { ball });
      this.msg('aim', null, { dur: 2.2, pri: 4 });
      return;
    }
    // the beam: the ball is carried up into the mothership and explodes in its reactor
    ball.show = true;
    this._switchHit();
    this.fx('tractor', { ball });
    const S = this.L.alien.ship;
    this._animate(ball, [S.x, S.y - 30, S.z - 24], 1.1, () => {
      ball.show = false;
      const down = this.state === 'playing' && this._shipHit(ball, 1);
      this.after(down ? 1.6 : 0.6, () => { if (this.phys.balls.includes(ball)) { ball.show = true; this._animate(ball, [240, 700, 0], 0.8, () => this._eject(ball, 'beam')); } });
    });
  }

  _shipHit(at, n) {
    if (!this.wave || !this.wave.def.ship) return false;
    this.shipHP -= n; this.stats.shipHits++;
    if (this.shipHP > 0) {
      const pts = this.add(40000 * this.level, at);
      this.fx('shipHit', { points: pts, hp: this.shipHP });
      this.msg('shipHit', { n: SHIP_HP - this.shipHP, m: SHIP_HP }, { dur: 1.8, pri: 4, anim: 'flash' });
      this._lamps();
      return false;
    }
    this.shipsDown++;
    const pts = this.add(400000 * this.level, at);
    this.phys.gravityK = 1; this.phys.setScoop('beam', false);
    this.fx('gravity', { low: false });
    this.fx('shipDown', { points: pts, n: this.shipsDown });
    this.msg('shipDown', { p: pts }, { dur: 3, pri: 6, anim: 'storm' });
    this._waveClear(6);
    this.level++;
    this.after(2.2, () => { if (this.state === 'playing') this._startMultiball(); });
    return true;
  }

  _startMultiball() {
    if (this.multiball) return;
    this.multiball = true; this.counter = true;
    this.stats.multiballs++;
    for (const k of 'LCR') this.charge[k] = Math.max(2, this.charge[k]);
    this._shields();
    this.fx('counterStart');
    this.fx('multiballStart', { kind: 'counter' });
    this.fx('music', { state: 'multiball' });
    this.msg('counter', null, { dur: 3, pri: 7, anim: 'storm' });
    this._pendingBalls = 2;
    for (let i = 0; i < 2; i++) this.after(0.8 + i * 1.2, () => {
      this._pendingBalls--;
      if (this.state !== 'playing') return;
      this.phys.spawnInShooter().auto = true;
    });
    this._lamps();
  }

  // ------------------------------------------------------------------ helpers
  _animate(ball, to, dur, done) {
    ball.mode = 'held'; ball.vx = ball.vy = 0;
    this.anims = this.anims.filter((a) => a.ball !== ball);
    this.anims.push({ ball, from: [ball.x / MM, ball.y / MM, (ball.z || 0) / MM], to, t0: this.time, dur, done });
  }

  _eject(ball, id) {
    if (!this.phys.balls.includes(ball)) return;
    const E = this.L.ejects[id];
    ball.show = false; ball.z = 0;
    this.phys.placeBall(ball, E.x, E.y, { vx: E.vx * (this.rng() < 0.5 && id === 'beam' ? -1 : 1), vy: E.vy });
    if (id === 'beam') { this.phys.setScoop('beam', false); this.after(1.2, () => { if (this.wave && this.wave.def.ship) this.phys.setScoop('beam', true); }); }
    this.fx('scoopEject', { id, ball });
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    super.update(dt);
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i], b = a.ball;
      if (!this.phys.balls.includes(b)) { this.anims.splice(i, 1); continue; }
      const k = Math.min(1, (this.time - a.t0) / a.dur), s = k * k * (3 - 2 * k);
      b.mode = 'held';
      b.x = (a.from[0] + (a.to[0] - a.from[0]) * s) * MM; b.y = (a.from[1] + (a.to[1] - a.from[1]) * s) * MM; b.z = (a.from[2] + (a.to[2] - a.from[2]) * s) * MM;
      if (k >= 1) { this.anims.splice(i, 1); if (a.done) a.done(); }
    }
    // an invader at the edge must never squeeze the ball into the side wall
    for (const b of this.phys.balls) {
      if (b.mode !== 'free' || b.inShooter || b.y < 0.42 || b.y > 0.765) continue;
      if (b.x > 0.4345 && b.x < 0.48) { b.x = 0.4345; b.vx = Math.min(b.vx, -0.05); }
      if (b.x < 0.0435) { b.x = 0.0435; b.vx = Math.max(b.vx, 0.05); }
    }
    if (this.state !== 'playing') { for (const m of this.phys.movers) m.vx = m.vy = 0; return; }
    if (this.aim) {
      const a = this._tankAngle(), T = this.L.alien.tank;
      this.aim.angle = a;
      this.aim.ball.x = (T.x + Math.cos(a) * 30) * MM; this.aim.ball.y = (T.y + Math.sin(a) * 30) * MM;
      if (this.time - this.aim.t0 > 6) this._fire();
    }
    if (this.tankReadyAt && this.time > this.tankReadyAt) { this.tankReadyAt = 0; this.phys.setScoop('tank', true); this.fx('tankReady'); this._lamps(); }
    if (!this.wave && this.time > this.waveAt && !this.tilted) this._startWave();
    this._march(dt);
    this._walk(dt);
  }

  // ------------------------------------------------------------------ events
  _handle(e) {
    const playing = this.state === 'playing';
    switch (e.type) {
      case 'scoop': return this._scoop(e);
      case 'mover': return this._hit(e);
      case 'flipperHit': this.chain = 0; break;
      case 'portal':
        this.fx('portal', e);
        if (playing) { this._switchHit(); this.add(1500, { x: e.x, y: e.y }); this.b.orbits++; }
        return undefined;
      case 'shield': {
        // thrown back up, towards the middle of the field
        const b = e.ball;
        b.vy = 2.35 + this.rng() * 0.35;
        b.vx = e.id === 'C' ? (this.rng() - 0.5) * 0.1 : (e.id === 'L' ? 1 : -1) * (0.02 + this.rng() * 0.06);
        if (e.id === 'C') b.x = 0.24;
        this.fx('shieldHit', { id: e.id, x: b.x, y: b.y });
        if (playing && !this.tilted) { this.chain = 0; this._drainCharge(e.id); }
        return undefined;
      }
      case 'standup': return this._cell(e);
      case 'bumper':
        if (!playing) return undefined;
        this._switchHit(); this.stats.bumpers++; this.b.bumpers++;
        this.fx('bumper', { ...e, points: this.add(500, e) });
        return undefined;
      default: break;
    }
    return super._handle(e);
  }

  _cell(e) {
    if (this.state !== 'playing') return;
    this._switchHit();
    this.cells[e.id] = true;
    this.fx('standup', { ...e, points: this.add(3000, e) });
    if (this.cells.every(Boolean)) {
      this.cells = [false, false, false];
      if (!this.multiball) this._recharge();
      this.add(20000, e);
      this.fx('laserReady');
      this.msg('recharge', null, { dur: 2, pri: 4, anim: 'flash' });
      if (this.wave && this.wave.def.ship) { this.fx('laserFire', {}); this._shipHit(e, 1); }
    }
    this._lamps();
  }

  _drain(e) {
    if (this.state !== 'playing') return;
    super._drain(e);
    if (!this.multiball && this.counter) { this.counter = false; this.fx('counterEnd'); }
    this.aim = this.aim && this.phys.balls.includes(this.aim.ball) ? this.aim : null;
  }

  _lamps() {
    super._lamps();
    const l = this.lamps;
    for (const k of 'LCR') for (let i = 0; i < 3; i++) l[`charge${k}${i}`] = i < this.charge[k] ? (this.charge[k] === 1 ? 2 : 1) : 0;
    for (let i = 0; i < 5; i++) l[`w${i}`] = i < this.waveIdx ? 1 : i === this.waveIdx ? 2 : 0;
    for (let i = 0; i < 3; i++) l[`cell${i}`] = this.cells[i] ? 1 : 3;
    for (let i = 0; i < 5; i++) l[`hull${i}`] = this.wave && this.wave.def.ship ? (i < SHIP_HP - this.shipHP ? 1 : 3) : 0;
    for (let i = 2; i <= 5; i++) l[`bonus${i}`] = this.bonusX >= i ? 1 : 0;
    l.tankArrow = this.tankReadyAt ? 0 : 2;
    l.beamArrow = this.wave && this.wave.def.ship ? 2 : 0;
    for (const q of 'ABCD') l[`portal${q}`] = 3;
    l.extraBall = this.extraBalls > 0 ? 1 : 0;
    l.shootAgain = this.extraBalls > 0 ? 1 : 0;
  }
}
