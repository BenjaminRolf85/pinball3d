// Is the upper deck fun to play? Drops a ball on it and flips with human-like timing;
// reports target hits per visit, cleared decks and time spent. usage: TABLE=riff node tools/deck-test.mjs
import { GameRiff } from '../src/game-riff.js';
import { buildRiffLayout } from '../src/layout-riff.js';
import { GameAlien } from '../src/game-alien.js';
import { buildAlienLayout } from '../src/layout-alien.js';
const T = process.env.TABLE || 'riff';
let seed = 7; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const N = 200; let hits = 0, done = 0, time = 0, max = 0, stuck = 0; const each = [0, 0, 0];
for (let n = 0; n < N; n++) {
  const g = T === 'alien' ? new GameAlien(buildAlienLayout(), rng) : new GameRiff(buildRiffLayout(), rng);
  g.startGame();
  for (const b of [...g.phys.balls]) g.phys.removeBall(b);
  const D = g.L.deck, ball = g.phys.addBall(D.entry.x, D.entry.y, D.entry.vx, -0.15); ball.level = 2;
  const F = g.phys.flippers.filter((x) => x.level === 2), hold = [0, 0];
  let exit = false; g.on((e) => { if (e.type === 'deckTarget') { hits++; each[e.i]++; } if (e.type === 'deckDone') done++; if (e.type === 'deckExit') exit = true; if (e.type === 'ballSearch') stuck++; });
  let t = 0;
  while (!exit && t < 60) {
F.forEach((f, i) => {
      const rx = (ball.x - f.x) * (f.side === -1 ? 1 : -1), gap = ball.y - f.y;
      if (hold[i] <= 0 && rx > 0.008 + rng() * 0.02 && rx < 0.04 && gap < 0.024 && ball.level === 2) hold[i] = 0.18;
      hold[i] -= 1 / 120; const p = hold[i] > 0; if (p !== f.pressed) g.flipper(f.button, p);
    });
    g.update(1 / 120); t += 1 / 120;
  }
  time += t; max = Math.max(max, t);
}
console.log(T, `hits/visit ${(hits / N).toFixed(2)} [${each}] cleared ${((100 * done) / N).toFixed(0)}% avg ${(time / N).toFixed(1)}s max ${max.toFixed(1)}s ballSearch ${stuck}`);
