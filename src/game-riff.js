// RIFFGEWITTER rules: a concert, and the player is in the band. On top of the classic rock table
// (setlist of five songs from the backstage scoop, encore multiball, turntable, microphone):
//   - the guitar solo: while the ball waits backstage, notes run down the playfield to the two
//     flippers and have to be struck in time
//   - stage diving: a ball lost at the side lands on the crowd, which carries it back to the stage;
//     clapping along with the flippers keeps the fans going

import { Game } from './game.js';
import { rampPointAt, sampleRampPath } from './physics.js';

export const SONGS = [
  { id: 'donner', need: 10, time: 45, award: 60000 },
  { id: 'stahl', need: 2, time: 45, award: 75000 },
  { id: 'express', need: 3, time: 45, award: 75000 },
  { id: 'feuer', need: 4, time: 45, award: 75000 },
  { id: 'vinyl', need: 4, time: 45, award: 75000 },
];

const BEAT = 0.5; // 120 bpm: the solo and the clapping share this pulse
const LEAD = 1.7; // seconds a note is on its way
const WINDOW = 0.14, PERFECT = 0.06;
// four riffs, one bar of eighths per string: l, r, b = both, - = rest; they get denser
const RIFFS = [
  'l-r-l-r-l-l-r-b-', 'l-lr-r-lr-l-b-b-', 'lrl-rlr-lrl-b-b-', 'l-lrl-rlb-lrb-b-',
];

export class GameRiff extends Game {
  _resetGame() {
    super._resetGame();
    this.songsDone = [false, false, false, false, false];
    this.songIdx = 0;
    this.finale = false;
    this.backstages = 0;
    this.stats.songs = 0;
    this.solo = null; this.surf = null; this.solos = 0;
    this.stats.solos = 0; this.stats.surfs = 0;
  }

  _resetBall() {
    super._resetBall();
    this.song = null;
    this.songReady = true;
    this.micHits = 0;
    this.scratchUntil = 0;
    if (this.phys) this.phys.setDisc('vinyl', 7);
  }

  // ------------------------------------------------------------------ helpers
  _eject(ball, id) {
    if (!this.phys.balls.includes(ball)) return;
    const E = this.L.ejects[id];
    ball.show = false;
    this.phys.placeBall(ball, E.x, E.y, { vx: E.vx * (1 + (this.rng() - 0.5) * 0.25), vy: E.vy * (1 + (this.rng() - 0.5) * 0.1) });
    this.fx('scoopEject', { id, ball });
  }

  _songProgress(kind, n = 1) {
    const s = this.song;
    if (!s || s.def.id !== kind) return;
    s.count += n;
    this.fx('songProgress', { id: kind, count: s.count, need: s.def.need });
    if (s.count >= s.def.need) this._songEnd(true);
  }

  _finaleShot(ball) {
    if (!this.finale) return;
    const pts = this.add(50000, ball);
    this.jackpots++; this.stats.jackpots++;
    this.fx('jackpot', { points: pts, n: this.jackpots });
    this.msg('jackpot', { p: pts }, { dur: 1.4, pri: 4, anim: 'flash' });
  }

  _startSong() {
    if (this.songsDone.every(Boolean)) return this._startFinale();
    let idx = this.songIdx;
    while (this.songsDone[idx]) idx = (idx + 1) % SONGS.length;
    const def = SONGS[idx];
    this.song = { idx, def, count: 0, until: this.time + def.time };
    this.songReady = false;
    this.fx('songStart', { idx, id: def.id });
    this.msg(`song_${def.id}`, null, { dur: 2.6, pri: 5, anim: 'flash' });
    this._lamps();
  }

  _songEnd(ok) {
    const s = this.song;
    if (!s) return;
    this.song = null;
    if (ok) {
      this.songsDone[s.idx] = true;
      this.stats.songs++;
      const pts = this.add(s.def.award);
      this.fx('songDone', { idx: s.idx, points: pts });
      this.msg('songDone', { p: pts }, { dur: 2.4, pri: 5, anim: 'flash' });
    } else {
      this.fx('songFail', { idx: s.idx });
      this.msg('songFail', null, { dur: 1.8, pri: 3 });
    }
    this.songIdx = (s.idx + 1) % SONGS.length;
    this.after(1.5, () => { this.songReady = true; this._lamps(); });
    this._lamps();
  }

  _startFinale() {
    this.finale = true;
    this.songReady = false;
    this.fx('finaleStart');
    this.msg('finale', null, { dur: 3.2, pri: 7, anim: 'storm' });
    if (!this.multiball) this._startMultiball();
    this._lamps();
  }

  // ------------------------------------------------------------------ guitar solo
  /** The solo comes from the backstage door while a song runs, or from the skull when nothing is locked there. */
  _canSolo() { return this.state === 'playing' && !this.tilted && !this.multiball && !this.solo && !this.surf && this.phys.balls.length === 1 && this.time > (this.soloFrom || 0); }

  _startSolo(ball, from) {
    this.soloFrom = this.time + 45;
    const notes = [], t0 = this.time + 1.0 + LEAD;
    const riff = RIFFS[Math.min(this.solos, RIFFS.length - 1)] + RIFFS[Math.min(this.solos + 1, RIFFS.length - 1)];
    [...riff].forEach((c, i) => { if (c !== '-') for (const s of c === 'b' ? 'LR' : c.toUpperCase()) notes.push({ side: s, t: t0 + i * BEAT * 0.5, step: i }); });
    this.solo = { ball, from, notes, t0, end: t0 + riff.length * BEAT * 0.5 + 0.4, total: notes.length, hit: 0, streak: 0, best: 0, beat: -4 };
    this.solos++; this.stats.solos++;
    if (this.song) this.song.until += this.solo.end - this.time; // the clock waits for the guitarist
    this.fx('soloStart', { lead: LEAD });
    this.msg('solo', null, { dur: 1.8, pri: 6, anim: 'flash' });
    this._lamps();
  }

  _strum(side) {
    const s = this.solo;
    const n = s.notes.filter((q) => q.side === side && !q.res).sort((a, b) => a.t - b.t)[0];
    const d = n ? Math.abs(n.t - this.time) : 9;
    if (d > WINDOW) { s.streak = 0; this.fx('soloMiss', { side, early: true }); return; }
    n.res = d < PERFECT ? 'perfect' : 'good';
    s.hit++; s.streak++; s.best = Math.max(s.best, s.streak);
    const pts = this.add((d < PERFECT ? 3000 : 1500) * (1 + Math.min(7, Math.floor(s.streak / 4))));
    this.fx('soloHit', { side, perfect: d < PERFECT, streak: s.streak, step: n.step, points: pts });
  }

  _soloUpdate() {
    const s = this.solo;
    if (!s) return;
    if (!this.phys.balls.includes(s.ball)) { this.solo = null; return; }
    this.lastSwitchT = this.time;
    const beat = Math.floor((this.time - s.t0) / BEAT + 1e-6);
    if (beat > s.beat) { s.beat = beat; if (beat >= -4) this.fx('soloBeat', { n: beat }); }
    for (const n of s.notes) if (!n.res && this.time > n.t + WINDOW) { n.res = 'miss'; s.streak = 0; this.fx('soloMiss', { side: n.side }); }
    if (this.time < s.end) return;
    this.solo = null;
    const k = s.hit / s.total;
    const pts = this.add(k >= 0.9 ? 150000 : k >= 0.6 ? 60000 : 15000);
    this.fx('soloEnd', { k, points: pts });
    this.msg(k >= 0.9 ? 'soloPerfect' : 'soloEnd', { n: Math.round(k * 100), p: pts }, { dur: 2.4, pri: 6, anim: k >= 0.6 ? 'storm' : undefined });
    if (k >= 0.9 && this.song) this._songEnd(true); // brought the house down: song finished
    else if (k >= 0.6 && this.song) this.song.until += 12;
    this.after(0.9, () => { if (s.from !== 'skull') this._eject(s.ball, 'backstage'); else if (this.phys.balls.includes(s.ball)) this.phys.ejectSkull(s.ball); });
    this._lamps();
  }

  // ------------------------------------------------------------------ stage diving
  _dive(ball, side) {
    this.kick[side] = false;
    this.surfPath = this.surfPath || { L: sampleRampPath(this.L.surf.L), R: sampleRampPath(this.L.surf.R) };
    ball.mode = 'held'; ball.show = true; ball.air = true; ball.vx = ball.vy = 0;
    this.surf = { ball, side, path: this.surfPath[side], s: 0, v: 0.13, claps: 0, t0: this.time, last: -1 };
    this.stats.surfs++;
    this.add(5000, ball);
    this.fx('surfStart', { side });
    this.msg('surf', null, { dur: 2.2, pri: 5, anim: 'flash' });
    this._lamps();
  }

  _clap() {
    const f = this.surf, ph = (this.time - f.t0) / BEAT, n = Math.round(ph);
    if (n === f.last) return;
    f.last = n;
    if (Math.abs(ph - n) * BEAT < 0.12) {
      f.claps++; f.v = Math.min(0.34, f.v + 0.05);
      this.fx('surfClap', { ok: true, n: f.claps, points: this.add(2500 * Math.min(6, f.claps), f.ball) });
    } else { f.v = Math.max(0.1, f.v - 0.05); this.fx('surfClap', { ok: false }); }
  }

  _surfUpdate(dt) {
    const f = this.surf;
    if (!f) return;
    const b = f.ball;
    if (!this.phys.balls.includes(b)) { this.surf = null; return; }
    this.lastSwitchT = this.time;
    f.v += (0.15 - f.v) * dt * 0.5;
    f.s += f.v * dt;
    const n = Math.floor((this.time - f.t0) / BEAT);
    if (n !== f.beat) { f.beat = n; this.fx('surfBeat', { n }); }
    const q = rampPointAt(f.path, Math.min(f.s, f.path.total));
    b.mode = 'held'; b.x = q[0]; b.y = q[1]; b.z = q[2] + Math.abs(Math.sin(f.s * 38)) * 0.006 * (f.s > 0.1 && f.s < f.path.total - 0.15 ? 1 : 0);
    if (f.s < f.path.total) return;
    this.surf = null; b.show = false; b.air = false; b.z = 0;
    const good = f.claps >= 5;
    if (good) this.kick[f.side] = true; // the fans would do it again
    const pts = this.add(10000 + 5000 * f.claps, b);
    this.fx('surfEnd', { points: pts, good });
    this.msg('surfEnd', { n: f.claps, p: pts }, { dur: 1.8, pri: 4 });
    this.phys.placeBall(b, q[0] * 1000, q[1] * 1000, { vx: 0, vy: -0.2 });
    this._lamps();
  }

  flipper(id, pressed) {
    if (this.solo) { if (pressed) this._strum(id); super.flipper(id, false); if (pressed) this.phys.setFlipper(id, true); else this.phys.setFlipper(id, false); return; }
    if (this.surf && pressed) this._clap();
    super.flipper(id, pressed);
  }

  // ------------------------------------------------------------------ update: song timer, scratch
  update(dt) {
    super.update(dt);
    if (this.state === 'playing') { this._soloUpdate(); this._surfUpdate(dt); }
    if (this.state !== 'playing') return;
    if (this.song && this.time > this.song.until) this._songEnd(false);
    if (this.scratchUntil && this.time > this.scratchUntil) {
      this.scratchUntil = 0;
      this.phys.setDisc('vinyl', 7);
      this.fx('scratchEnd');
      this._lamps();
    }
  }

  // ------------------------------------------------------------------ events
  _handle(e) {
    const playing = this.state === 'playing';
    switch (e.type) {
      case 'scoop': return this._scoop(e);
      case 'disc': return this._disc(e);
      case 'bash': return this._bash(e);
      case 'bumper': if (playing) this._songProgress('donner'); break;
      case 'dropTarget': if (playing) this._songProgress('feuer'); break;
      case 'rampDone': if (playing) { this._songProgress('stahl'); this._finaleShot(e.ball); } break;
      case 'skull':
        if (playing) this._finaleShot(e.ball);
        if (!this.lockLit && !this.extraBallLit && this._canSolo()) {
          this._switchHit(); this.b.skulls++; this.stats.skulls++; this.fx('skullEat', { ball: e.ball });
          this._startSolo(e.ball, 'skull');
          return undefined;
        }
        break;
      default: break;
    }
    return super._handle(e);
  }

  _sensor(e) {
    if ((e.id === 'outL' || e.id === 'outR') && this.state === 'playing' && !this.tilted) {
      const side = e.id === 'outL' ? 'L' : 'R';
      if (this.kick[side] && !this.surf && e.vy < 0.5) { this._switchHit(); this._dive(e.ball, side); return undefined; }
    }
    if (e.id === 'spinnerR') return super._sensor({ ...e, id: 'spinner', which: 'R' });
    if (this.state === 'playing' && (e.id === 'orbL' || e.id === 'orbR') && e.vy >= 0.7) {
      this._songProgress('express');
      this._finaleShot(e.ball);
    }
    return super._sensor(e);
  }

  _scoop(e) {
    const ball = e.ball;
    ball.show = false; // the ball disappears into the tour bus
    this.fx('scoopEnter', { id: e.id, ball });
    if (this.state !== 'playing') { this.after(0.8, () => this._eject(ball, e.id)); return; }
    this._switchHit();
    let hold = 1.0;
    this.backstages++;
    if (this.finale) this._finaleShot(ball);
    else if (!this.song && this.songReady && !this.multiball) { this._startSong(); hold = 2.0; }
    else {
      const pts = this.add(15000, ball);
      this.fx('backstage', { points: pts });
      // the song is running and nobody else is on stage: time for the solo
      if (this.song && this._canSolo()) { this._startSolo(ball, 'backstage'); return; }
      this.msg('backstage', { p: pts }, { dur: 1.3, pri: 2 });
    }
    this.after(hold, () => this._eject(ball, e.id));
    this._lamps();
  }

  _disc(e) {
    if (this.state !== 'playing') return;
    this._switchHit();
    const pts = this.add(this.scratchUntil ? 7500 : 1500, e.ball);
    this.fx('disc', { points: pts, scratch: !!this.scratchUntil, ball: e.ball });
    this._songProgress('vinyl');
    if (this.finale) this._finaleShot(e.ball);
  }

  _bash(e) {
    if (this.state !== 'playing') { this.fx('bash', e); return; }
    this._switchHit();
    this.add(2500, e);
    this.fx('bash', e);
    if (this.scratchUntil) return;
    if (++this.micHits >= 3) {
      this.micHits = 0;
      this.scratchUntil = this.time + 15;
      this.phys.setDisc('vinyl', -17);
      this.fx('scratch');
      this.msg('scratch', null, { dur: 2, pri: 4, anim: 'flash' });
    } else this.msg('mic', { n: this.micHits }, { dur: 1, pri: 1 });
    this._lamps();
  }

  _drain(e) {
    super._drain(e);
    if (this.finale && !this.multiball) {
      this.finale = false;
      this.songsDone = [false, false, false, false, false];
      this.fx('finaleEnd');
      this._lamps();
    }
    if (this.state !== 'playing' && this.song) this.song = null;
  }

  // ------------------------------------------------------------------ lamps
  _lamps() {
    super._lamps();
    const l = this.lamps;
    for (let i = 0; i < 5; i++) {
      l[`song${i}`] = this.finale ? 2 : this.songsDone[i] ? 1 : this.song && this.song.idx === i ? 2 : !this.song && this.songReady && i === this.songIdx ? 3 : 0;
    }
    l.backstageArrow = this.finale || (!this.song && this.songReady && !this.multiball) ? 2 : 3;
    l.vinylArrow = this.scratchUntil ? 2 : (this.song && this.song.def.id === 'vinyl') ? 2 : 3;
    l.micLamp = this.scratchUntil ? 2 : this.micHits > 0 ? 1 : 3;
  }
}
