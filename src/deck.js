// The upper playfield: a small acrylic deck above the main one (physics level 2) with its own mini
// flipper, three targets and an exit that drops the ball back down. Shared by the tables that have
// one; each table decides how the ball gets up there and what a cleared deck is worth.

const MM = 0.001;
const VISIT = 22; // seconds on the deck before the ball is taken down again
const rad = (d) => (d * Math.PI) / 180;
const r1 = (v) => +v.toFixed(1);

/**
 * Adds the deck to a layout. o: { x0, y0, w, h, z, cut, plate, drop: [x, y], letters }
 * Two mini flippers on the normal buttons, the outlet between them drops the ball back down.
 */
export function addDeck(L, o) {
  const { x0, y0, w, h, z, cut = 0 } = o;
  const P = (u, v) => [r1(x0 + u), r1(y0 + v)];
  const wall = (pts, extra = {}) => L.walls.push({ pts: pts.map(([u, v]) => P(u, v)), r: 2, e: 0.42, kind: 'deck', h: 16, level: 2, ...extra });
  const LEN = 37, m = w / 2, piv = m - 19.3 - LEN * Math.cos(rad(22)), fv = 24;
  const side = [[piv - 3, fv + 9], [0, fv + 24], [0, h - cut]], flip = (pts) => pts.map(([u, v]) => [w - u, v]).reverse();
  wall([...side, ...(cut ? [[cut, h]] : []), ...(cut ? [[w - cut, h]] : []), ...flip(side)]);
  wall([[m - 34, -2], [m, -14], [m + 34, -2]], { e: 0.1 });
  for (const [id, sx] of [['L', -1], ['R', 1]]) {
    const [x, y] = P(m + sx * (m - piv), fv);
    L.flippers.push({ id: id === 'L' ? 'D' : 'E', button: id, side: sx, level: 2, x, y, len: LEN, rBase: 7, rTip: 4.8, rest: rad(sx < 0 ? -22 : 202), up: rad(sx < 0 ? 28 : 152) });
  }
  [0.24, 0.5, 0.76].forEach((k, i) => { const [x, y] = P(k * w, h - 12); L.standups.push({ id: 20 + i, level: 2, x, y, ux: 1, uy: 0, nx: 0, ny: -1, w: 25, r: 3, angle: 0 }); });
  const [ex, ey] = P(m, 0);
  L.scoops.push({ id: 'deckExit', level: 2, x: ex, y: ey, r: 14 });
  const [ix, iy] = P(w * 0.3, h - 36);
  const outline = [[m, -18], [m - 38, -5], [piv - 7, fv - 8], [-4, fv + 22], [-4, h - cut + 2], ...(cut ? [[cut - 2, h + 4]] : [])];
  L.deck = {
    x0, y0, x1: x0 + w, y1: y0 + h, z, cut, plate: o.plate || null, letters: o.letters || '***',
    outline: [...outline, ...outline.slice(1).reverse().map(([u, v]) => [w - u, v])].map(([u, v]) => P(u, v)),
    exit: { x: ex, y: ey }, entry: { x: ix, y: iy, vx: 0.05 }, drop: { x: o.drop[0], y: o.drop[1] },
  };
  return L.deck;
}

/** Rules of the deck; the table's game owns one and forwards events, updates and lamps. */
export class DeckRules {
  constructor(game, onDone) { this.g = game; this.onDone = onDone; this.reset(); }

  reset() { this.hits = [false, false, false]; this.done = 0; this.visits = 0; this.anims = []; this.until = 0; }

  get ballsUp() { return this.g.phys.balls.filter((b) => b.level === 2).length; }

  /** Carries a ball from where it is held, in an arc, to a point (mm); z is above its resting height. */
  _carry(ball, to, dur, hop, done) {
    ball.mode = 'held'; ball.vx = 0; ball.vy = 0; ball.show = true;
    this.anims.push({ ball, from: [ball.x / MM, ball.y / MM, (ball.z || 0) / MM], to, t0: this.g.time, dur, hop, done });
  }

  lift(ball) {
    const D = this.g.L.deck, g = this.g;
    this.visits++;
    this.hits = [false, false, false];
    g.fx('deckLift', { ball });
    g.msg('deckLift', null, { dur: 2.2, pri: 4, anim: 'flash' });
    this._carry(ball, [D.entry.x, D.entry.y, D.z], 1.1, 34, () => {
      this.until = g.time + VISIT;
      g.phys.placeBall(ball, D.entry.x, D.entry.y, { level: 2, vx: D.entry.vx, vy: -0.15 });
      g.fx('deckEnter', { ball });
      g._lamps();
    });
  }

  _down(ball) {
    const D = this.g.L.deck, g = this.g;
    ball.z = D.z * MM;
    g.fx('deckExit', { ball });
    this._carry(ball, [D.drop.x, D.drop.y, 0], 0.55, 10, () => {
      ball.show = false;
      g.phys.placeBall(ball, D.drop.x, D.drop.y, { vx: 0, vy: -0.25 });
      g.fx('deckDrop', { x: D.drop.x * MM, y: D.drop.y * MM });
      g._lamps();
    });
  }

  /** Returns true when the event belonged to the deck. */
  handle(e) {
    const g = this.g, playing = g.state === 'playing';
    if (e.type === 'standup' && e.id >= 20 && e.id < 23) {
      if (!playing) return true;
      const i = e.id - 20;
      g._switchHit();
      if (this.hits[i]) { g.add(1500, e); g.fx('deckTarget', { i, x: e.x, y: e.y, again: true }); return true; }
      this.hits[i] = true;
      g.add(7500, e);
      g.fx('deckTarget', { i, x: e.x, y: e.y });
      if (this.hits.every(Boolean)) {
        this.done++;
        g.stats.decks = (g.stats.decks || 0) + 1;
        const pts = g.add(75000 * Math.min(3, this.done), e);
        g.fx('deckDone', { points: pts, n: this.done });
        g.msg('deckDone', { p: pts }, { dur: 2.6, pri: 5, anim: 'storm' });
        this.hits = [false, false, false];
        this.until = g.time + 0.9;
        if (this.onDone) this.onDone(e);
      }
      g._lamps();
      return true;
    }
    if (e.type === 'scoop' && e.id === 'deckExit') { this._down(e.ball); return true; }
    return false;
  }

  update() {
    const g = this.g;
    if (this.until && g.time > this.until) {
      this.until = 0;
      for (const b of g.phys.balls) if (b.level === 2 && b.mode === 'free') this._down(b);
    }
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      if (!g.phys.balls.includes(a.ball)) { this.anims.splice(i, 1); continue; }
      const k = Math.min(1, (g.time - a.t0) / a.dur), s = k * k * (3 - 2 * k), b = a.ball;
      b.mode = 'held';
      b.x = (a.from[0] + (a.to[0] - a.from[0]) * s) * MM;
      b.y = (a.from[1] + (a.to[1] - a.from[1]) * s) * MM;
      b.z = (a.from[2] + (a.to[2] - a.from[2]) * s + Math.sin(k * Math.PI) * a.hop) * MM;
      if (k >= 1) { this.anims.splice(i, 1); a.done(); }
    }
  }

  lamps(l) { for (let i = 0; i < 3; i++) l[`deck${i}`] = this.hits[i] ? 1 : this.ballsUp ? 2 : 3; }
}
