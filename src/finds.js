// Hidden discoveries: six per table, never explained up front, only hinted at. A tracker listens to
// the game's events and unlocks them once; what was found stays in the collection on this device.

const FIND_POINTS = 25000;

/** Each find gets the tracker (counters) and the event, and says whether it has just happened. */
const FINDS = {
  riff: [
    { id: 'roof', test: (c, e) => e.type === 'soloHit' && e.streak >= 12 },
    { id: 'hands', test: (c, e) => e.type === 'surfClap' && e.ok && e.n >= 8 },
    { id: 'scratch', test: (c, e) => e.type === 'scratch' && c.game.scratch >= 2 },
    { id: 'nosy', test: (c, e) => e.type === 'tunnel' && c.ball.tunnel >= 3 },
    { id: 'duet', test: (c, e) => e.type === 'bash' && c.since('tunnel') < 5 },
    { id: 'silence', test: (c, e) => e.type === 'nudge' && c.g.phys.ballsInShooter() > 0 && c.ball.nudge >= 2 },
  ],
  rotor: [
    { id: 'tunnel', test: (c, e) => e.type === 'tunnelDone' },
    { id: 'rain', test: (c, e) => e.type === 'flightDone' && !c.hurt },
    { id: 'taxi', test: (c, e) => e.type === 'archLift' && c.game.archLift >= 3 },
    { id: 'tour', test: (c, e) => e.type === 'scoopEnter' && ['helmet', 'kheSanh', 'village'].every((s) => c.scoops.has(s)) },
    { id: 'red', test: (c, e) => e.type === 'insaneStart' },
    { id: 'zigzag', test: (c, e) => e.type === 'orbit' && c.lastOrbit && c.lastOrbit !== e.side && c.since('orbitPrev') < 9 },
  ],
  alien: [
    { id: 'bridge', test: (c, e) => e.type === 'invaderDown' && e.pierce && c.shell >= 2 },
    { id: 'cross', test: (c, e) => e.type === 'portal' && c.doors.add(e.from).size >= 4 },
    { id: 'polite', test: (c, e) => e.type === 'tunnel' },
    { id: 'scrap', test: (c, e) => e.type === 'waveDone' && !c.dented },
    { id: 'hero', test: (c, e) => e.type === 'shipDown' },
    { id: 'zero', test: (c, e) => e.type === 'portal' && c.g.phys.gravityK < 1 },
  ],
};

export function findIds(table) { return (FINDS[table] || []).map((f) => f.id); }

export class FindTracker {
  /** found: array of ids already in the collection; onFind(id, count) is called for each new one. */
  constructor(table, game, found, onFind) {
    this.list = FINDS[table] || [];
    this.g = game; this.found = found; this.onFind = onFind;
    this.game = {}; this.ball = {}; this.at = {}; this.scoops = new Set(); this.doors = new Set(); this.shell = 0;
    game.on((e) => this._event(e));
  }

  since(type) { return this.g.time - (this.at[type] ?? -1e9); }

  _event(e) {
    if (e.type === 'gameStart') { this.game = {}; this.ball = {}; this.at = {}; this.scoops.clear(); this.lastOrbit = this.lastRamp = null; }
    if (e.type === 'ballStart') { this.ball = {}; this.scoops.clear(); }
    if (e.type === 'ballStart') this.doors.clear();
    if (e.type === 'flightStart') this.hurt = false;
    if (e.type === 'flak' && e.hit) this.hurt = true;
    if (e.type === 'waveStart') this.dented = false;
    if (e.type === 'shieldHit' || e.type === 'cityHit') this.dented = true;
    if (this.g.state !== 'playing' || this.g.tilted) return;
    this.game[e.type] = (this.game[e.type] || 0) + 1;
    this.ball[e.type] = (this.ball[e.type] || 0) + 1;
    if (e.type === 'scoopEnter') this.scoops.add(e.id);
    for (const f of this.list) {
      if (this.found.includes(f.id) || !f.test(this, e)) continue;
      this.found.push(f.id);
      this.g.add(FIND_POINTS);
      this.onFind(f.id, this.found.length);
    }
    if (e.type === 'orbit') { this.lastOrbit = e.side; this.at.orbitPrev = this.g.time; }
    if (e.type === 'rampCommit') { this.lastRamp = e.id; this.at.rampPrev = this.g.time; }
    // rows cleared by one tank shell
    if (e.type === 'tankFire') this.shell = 0;
    if (e.type === 'invaderDown' && e.pierce) this.shell++;
    this.at[e.type] = this.g.time;
  }
}
