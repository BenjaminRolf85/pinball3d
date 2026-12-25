// Contact sheet of every camera view of a table on phone (upright, landscape) and desktop.
// usage: node tools/views.mjs <table> <outDir>
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const table = process.argv[2] || 'riff', out = process.argv[3] || 'build/views';
fs.mkdirSync(out, { recursive: true });
const port = +(process.env.SHOT_PORT || 8160);
const srv = spawn('node', ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const only = (process.argv[4] || 'phone,land,desk').split(',');
const devs = { phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, land: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, desk: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } };
for (const d of only) {
  const page = await (await browser.newContext(devs[d])).newPage();
  await page.addInitScript((tb) => { window.name = `rgTable=${tb}`; }, table);
  page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.goto(`http://localhost:${port}/index.html`);
  await page.waitForFunction(() => window.__rg, null, { timeout: 60000 });
  await page.evaluate(() => {
    window.__rgFreeze = true;
    const { game, startGame, advance, renderer } = window.__rg;
    renderer.fixedScale = true; startGame(); renderer.camMix = 1;
    for (let i = 0; i < 60; i++) game.update(1 / 60);
    game.plungerDown(); for (let i = 0; i < 50; i++) game.update(1 / 60); game.plungerUp();
    advance(3.2);
  });
  for (const v of ['player', 'std', 'flat', 'close', 'top']) {
    await page.evaluate((v) => { const r = window.__rg; r.renderer.setView(v); r.renderer.camMix = 1; r.advance(0.05); }, v);
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${out}/${table}-${d}-${v}.png` });
  }
}
await browser.close(); srv.kill();
