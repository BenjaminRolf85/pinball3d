// End-to-end smoke test in headless Chromium: real clicks, touch/keyboard input, and a bot that
// plays full games through every event path with audio unlocked. Fails on any console/page error.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = +(process.env.E2E_PORT || 8124);
const BUDGET = +(process.env.E2E_SECONDS || 200) * 1000; // wall clock for the bot
const srv = spawn('node', ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const TABLE = process.argv[2] || 'riff';
const page = await ctx.newPage();
await page.addInitScript((tb) => { window.name = `rgTable=${tb}`; }, TABLE);
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
await page.goto(`http://localhost:${port}/index.html`);
await page.waitForFunction(() => window.__rg, null, { timeout: 90000 });
const check = (name, ok, info = '') => { console.log(ok ? 'PASS' : 'FAIL', name, info); if (!ok) errors.push('check failed: ' + name); };

// language switch
await page.tap('#lang-de');
check('german ui', (await page.textContent('#btn-play')).trim() === 'Spiel starten');
check('table loaded: ' + TABLE, await page.evaluate((tb) => window.__rg.table === tb && document.documentElement.dataset.table === tb, TABLE));
await page.tap('#btn-help'); check('help opens', await page.isVisible('#screen-help'));
check('help has rules', (await page.locator('#help-rules li').count()) === ({ rotor: 9, alien: 8 }[TABLE] || 12));
await page.tap('#btn-help-back');
await page.tap('#btn-finds'); check('discoveries screen lists six', (await page.locator('#finds-list li').count()) === 6); await page.tap('#btn-finds-back');
// start menu at the sizes phones really leave between their browser bars: nothing cut off at the top,
// table picker, names and start button visible without scrolling
for (const [w, h] of [[390, 664], [375, 553], [360, 640], [844, 340]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
  const m = await page.evaluate(() => {
    const q = (s) => document.querySelector(s).getBoundingClientRect(), land = innerWidth > innerHeight, scr = document.getElementById('screen-start');
    return { top: scr.scrollTop === 0 && q('.eyebrow').top >= (land ? 0 : q('.dmd').bottom), cards: q('#table-riff').top >= (land ? 0 : q('.dmd').bottom) && q('#table-alien').bottom <= innerHeight, play: q('#btn-play').bottom <= innerHeight,
      names: [...document.querySelectorAll('.table-card__name')].every((e) => e.scrollWidth <= e.parentElement.clientWidth) };
  });
  check(`start menu fits ${w}x${h}`, m.top && m.cards && m.play && m.names, JSON.stringify(m));
}
// the three switches share one row, in the longer German wording too
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(150);
check('settings in one row', await page.evaluate(() => new Set([...document.querySelectorAll('#screen-start .setting')].map((e) => Math.round(e.getBoundingClientRect().top))).size === 1));
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(150);
await page.tap('#btn-play');
await page.waitForTimeout(600);
check('game started', await page.evaluate(() => window.__rg.game.state === 'playing'));
for (const w of [390, 360]) { // hints and nudge button side by side, nothing covers the lettering
  await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(150);
  const g = await page.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(); const l = q('#hint-l'), n = q('#btn-nudge'), r = q('#hint-r'); return n.width ? [n.left - l.right, r.left - n.right].map(Math.round) : [99, 99]; });
  check(`hints clear of the nudge button at ${w}`, Math.min(...g) >= 4, g.join(' / ') + ' px');
}
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(150);
check('audio running', await page.evaluate(() => window.__rg.audio.ctx && window.__rg.audio.ctx.state === 'running'));
// touch: left / right halves
const box = await page.locator('#stage').boundingBox();
const touch = async (x, type) => page.evaluate(([x, y, type]) => {
  const el = document.getElementById('stage');
  el.dispatchEvent(new PointerEvent(type, { pointerId: x < 200 ? 11 : 12, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
}, [x, box.y + box.height * 0.7, type]);
await touch(60, 'pointerdown'); await page.waitForTimeout(120);
check('left flipper by touch', await page.evaluate(() => window.__rg.game.phys.flippers[0].pressed && !window.__rg.game.phys.flippers[1].pressed));
await touch(60, 'pointerup'); await page.waitForTimeout(80);
check('left flipper released', await page.evaluate(() => !window.__rg.game.phys.flippers[0].pressed));
await touch(330, 'pointerdown');
check('plunger held by touch', await page.evaluate(() => window.__rg.game.plunger.held));
const charged = await page.waitForFunction(() => window.__rg.game.plunger.charge > 0.3, null, { timeout: 8000 }).then(() => true, () => false);
check('plunger charging by touch', charged);
await touch(330, 'pointerup'); await page.waitForTimeout(400);
check('ball launched', await page.evaluate(() => window.__rg.game.phys.balls.some((b) => b.vy > 0.5 || b.y > 0.2)));
// pause / resume
await page.tap('#btn-pause'); check('pause screen', await page.isVisible('#screen-pause'));
await page.tap('#btn-resume'); check('resumed', await page.isHidden('#screen-pause'));

// bot: play several accelerated games through the real director (audio + renderer hooks)
const res = await page.evaluate(async (BUDGET) => {
  const { game, renderer, startGame } = window.__rg;
  window.__rgFreeze = true;
  const seen = {};
  game.on((e) => { seen[e.type] = (seen[e.type] || 0) + 1; });
  const hold = { L: 0, R: 0 };
  let games = 0, frames = 0, forced = false;
  const dt = 1 / 120, table = window.__rg.table;
  const t0 = performance.now();
  // most frames only run the scene's logic, some are drawn
  const tick = () => { game.update(dt); if (++frames % 20 === 0) { renderer.noDraw = frames % 400 !== 0; renderer.frame(dt * 20, game); renderer.noDraw = false; } };
  const run = (sec, each) => { for (let t = 0; t < sec; t += dt) { if (each) each(t); tick(); } };
  const flip = (id, down) => game.flipper(id, down);
  // plays any table: flips whatever flipper a ball is about to touch, steers, aims, plays along
  const bot = () => {
    if (game.solo) { for (const n of game.solo.notes) if (!n.res && !n.tried && game.time >= n.t + (Math.random() - 0.5) * 0.1) { n.tried = true; flip(n.side, true); flip(n.side, false); } return; }
    if (game.flight) { const f = game.flight, z = f.course, d = z ? z.x - f.x - f.vx * 0.35 : 0; flip('L', d < -14); flip('R', d > 14); return; }
    if (game.aim && game.time - game.aim.t0 > 0.6 + Math.random()) { flip('L', true); return; }
    const want = {};
    for (const f of game.phys.flippers) for (const b of game.phys.balls) {
      if (b.mode !== 'free' || b.level !== f.level) continue;
      const s = Math.sign(f.span), nx = -Math.sin(f.rest) * s, ny = Math.cos(f.rest) * s, rx = b.x - f.x, ry = b.y - f.y;
      const t = (rx * Math.cos(f.rest) + ry * Math.sin(f.rest)) / f.len, gap = rx * nx + ry * ny - 0.024;
      if (t > 0.12 && t < 1 && gap > -0.02 && gap < Math.max(0, -(b.vx * nx + b.vy * ny)) * 0.018 + 0.004 + Math.random() * 0.006) want[f.button] = true;
    }
    for (const id of ['L', 'R']) {
      if (want[id] && hold[id] <= 0) hold[id] = 0.14 + Math.random() * 0.1;
      if (hold[id] > 0) hold[id] -= dt;
      const press = hold[id] > 0.02;
      if (press !== game.phys.flippers.find((f) => f.button === id).pressed) flip(id, press);
    }
    if (game.state === 'playing' && game.phys.ballsInShooter() > 0 && !game.phys.balls.some((b) => b.auto)) {
      if (!game.plunger.held) game.plungerDown(); else if (game.plunger.charge > 0.5 + Math.random() * 0.5) game.plungerUp();
    }
    if (Math.random() < 0.0004) game.nudge(0);
  };
  // first a guided tour through what is special about each table, on a single ball
  const one = () => { for (const b of [...game.phys.balls]) game.phys.removeBall(b); game.multiball = false; game._pendingBalls = 0; const b = game.phys.addBall(240, 500); return b; };
  game.ballSaveArmed = false; game.ballSaveUntil = 0;
  if (table === 'riff') {
    let b = one(); game.phys.placeBall(b, game.L.backstage.x, game.L.backstage.y, { mode: 'held' }); game._startSolo(b, 'backstage'); run(14, bot);
    b = one(); game.phys.placeBall(b, 19, 292); game._dive(b, 'L'); run(9, (t) => { if (Math.abs((t % 0.5) - 0.25) > 0.24) flip('L', true); else flip('L', false); });
    b = one(); game.phys.placeBall(b, 154, 600, { vy: 1.8 }); run(2, bot);
    b = one(); game.phys.sendToRail(b, 'ramp', 1.2); run(4, bot);
    game.locks = 2; game.lockLit = true; game.volume = 10; game.volumeProgress = 5; b = one(); game.phys.placeBall(b, 240, 560, { vy: 1.5 }); run(6, bot);
  } else if (table === 'rotor') {
    let b = one(); game.phys.placeBall(b, 150, 872, { mode: 'held', z: 60 }); game._startFlight(b); run(26, bot);
    b = one(); game.multiball = false; game.phys.placeBall(b, 150, 872, { mode: 'held', z: 60 }); game._startFlight(b); game.flight.fuel = 1.5; run(6);
    b = one(); game.kick.L = true; game.phys.placeBall(b, 19, 300, { vy: -0.3 }); run(5, bot);
    b = one(); game.phys.placeBall(b, game.L.cuchi.x, game.L.cuchi.y); game.phys.setScoop('cuchi', true); run(26, bot);
    b = one(); game.phys.placeBall(b, 236, 985); run(5, bot);
    b = one(); game.missionReady = true; game.mission = null; game.phys.placeBall(b, game.L.helmet.x, game.L.helmet.y); run(4, bot);
  } else {
    let b = one(); game.waveIdx = 0; game.wave = null; game._startWave(); game.phys.placeBall(b, 60, 548); game.phys.setScoop('tank', true); run(5, bot);
    b = one(); game.phys.placeBall(b, 60, 610, { vx: -1.5, vy: 0.2 }); run(2, bot);
    game.charge = { L: 1, C: 1, R: 1 }; game._shields(); b = one(); game.phys.placeBall(b, 240, 130, { vy: -0.5 }); run(2, bot);
    b = one(); game.waveIdx = 2; game.wave = null; game._startWave(); run(0.5); game.phys.placeBall(b, game.robot.x - 26, game.robot.y - 60, { vy: 1.6 }); run(4, bot);
    b = one(); game.waveIdx = 4; game.wave = null; game._startWave(); game.shipHP = 1; game.phys.placeBall(b, 240, 690, { vy: 0.4 }); run(14, bot);
    game.phys.gravityK = 1;
  }
  while (games < 2 && performance.now() - t0 < BUDGET) {
    for (let k = 0; k < 2400; k++) {
      if (game.state === 'gameover') { games++; startGame(); }
      // slow software rendering: make sure the end of a game is reached within the time budget
      if (!games && !forced && (frames >= 120 * 240 || performance.now() - t0 > BUDGET * 0.5) && game.state === 'playing') { forced = true; game.ball = 3; game.extraBalls = 0; game.extraBallLit = false; }
      bot(); tick();
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  return { games, simSeconds: Math.round(frames * dt), seen, score: game.score };
}, BUDGET);
console.log(`bot: ${res.games} games, ${res.simSeconds}s simulated`);
console.log(Object.entries(res.seen).filter(([k]) => !['score', 'lamps', 'wall', 'post', 'flipperUp', 'flipperDown', 'flipperHit', 'spinTick', 'msg'].includes(k)).map(([k, v]) => `${k}:${v}`).join(' '));
const must = {
  riff: ['bumper', 'sling', 'dropTarget', 'skullEat', 'multiballStart', 'rampDone', 'tunnel', 'standup', 'soloStart', 'soloHit', 'soloEnd', 'surfStart', 'surfClap', 'surfEnd'],
  rotor: ['dropTarget', 'scoopEnter', 'missionStart', 'splash', 'flightStart', 'rescue', 'flightDone', 'flightFail', 'dustoff', 'tunnelEnter', 'tunnelDrop', 'tunnelExit', 'multiballStart'],
  alien: ['bumper', 'waveStart', 'invaderDown', 'tankLoad', 'tankFire', 'portal', 'shieldHit', 'shieldDown', 'robotBash', 'tractor', 'shipDown', 'counterStart', 'standup'],
}[TABLE].concat('drain', 'bonus', 'gameOver');
for (const k of must) check('event ' + k, !!res.seen[k]);
await page.waitForTimeout(500);
await browser.close();
srv.kill();
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
process.exit(errors.length ? 1 : 0);
