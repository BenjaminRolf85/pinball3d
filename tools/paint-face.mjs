// Paints the face of the singer (blender/textures/roxy_face.jpg) from vector shapes.
// The picture is projected onto the sculpted head from the front, see blender/assets_singer.py (FACE_BOX):
// 13 mm wide, 20 mm tall, 80 units per millimetre. usage: node tools/paint-face.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const SKIN = '#f7ceb8';
const eye = (s) => {
  const cx = 520 + s * 156, cy = 862, p = (x, y) => `${(cx + s * x).toFixed(1)} ${(cy + y).toFixed(1)}`;
  const up = `M ${p(-104, 16)} C ${p(-62, -40)} ${p(38, -66)} ${p(108, -16)}`;
  const almond = `${up} C ${p(66, 34)} ${p(-40, 44)} ${p(-104, 16)} Z`;
  const lash = [];
  for (let i = 0; i < 11; i++) {
    const t = 0.24 + i * 0.076, u = 1 - t;
    const bx = u * u * u * -104 + 3 * u * u * t * -62 + 3 * u * t * t * 38 + t * t * t * 108, by = u * u * u * 16 + 3 * u * u * t * -40 + 3 * u * t * t * -66 + t * t * t * -16;
    const ln = 20 + 26 * t, a = -1.9 + 1.35 * t;
    lash.push(`M ${p(bx, by - 4)} q ${(s * Math.cos(a) * ln * 0.3).toFixed(1)} ${(Math.sin(a) * ln * 0.75).toFixed(1)} ${(s * Math.cos(a) * ln).toFixed(1)} ${(Math.sin(a) * ln).toFixed(1)}`);
  }
  const id = s < 0 ? 'a' : 'b';
  return `
  <ellipse cx="${cx + s * 14}" cy="${cy - 52}" rx="150" ry="74" fill="url(#shadow)"/>
  <path d="M ${p(-92, -36)} C ${p(-40, -92)} ${p(52, -108)} ${p(118, -58)}" fill="none" stroke="#8d5247" stroke-width="7" stroke-linecap="round" opacity=".5" filter="url(#b3)"/>
  <clipPath id="c${id}"><path d="${almond}"/></clipPath>
  <path d="${almond}" fill="#fbf6f1"/>
  <g clip-path="url(#c${id})">
    <circle cx="${cx - 4}" cy="${cy - 10}" r="47" fill="url(#iris)"/>
    <circle cx="${cx - 4}" cy="${cy - 10}" r="46" fill="none" stroke="#1f3344" stroke-width="6" opacity=".85"/>
    <circle cx="${cx - 4}" cy="${cy - 10}" r="20" fill="#0c0a0c"/>
    <path d="${up}" fill="none" stroke="#2a1512" stroke-width="44" opacity=".34" filter="url(#b8)"/>
    <circle cx="${cx - 20}" cy="${cy - 26}" r="12" fill="#ffffff"/><circle cx="${cx + 14}" cy="${cy + 8}" r="6" fill="#ffffff" opacity=".7"/>
    <ellipse cx="${cx - s * 98}" cy="${cy + 14}" rx="16" ry="12" fill="#e59a8c"/>
  </g>
  <path d="${up} L ${p(150, -50)} C ${p(116, -44)} ${p(92, -44)} ${p(70, -48)} C ${p(22, -64)} ${p(-60, -30)} ${p(-104, 16)} Z" fill="#170d0c" stroke="#170d0c" stroke-width="7" stroke-linejoin="round"/>
  <path d="${lash.join(' ')}" fill="none" stroke="#170d0c" stroke-width="6" stroke-linecap="round"/>
  <path d="M ${p(108, -14)} C ${p(70, 32)} ${p(-30, 42)} ${p(-90, 20)}" fill="none" stroke="#5b2f28" stroke-width="5" opacity=".62"/>
  <path d="M ${p(-104, -128)} C ${p(-50, -178)} ${p(30, -204)} ${p(150, -138)} C ${p(60, -178)} ${p(-20, -158)} ${p(-98, -104)} Z" fill="#8a5a33" stroke="#8a5a33" stroke-width="5" stroke-linejoin="round" opacity=".92" filter="url(#b1)"/>
  <ellipse cx="${520 + s * 250}" cy="1058" rx="150" ry="104" fill="url(#blush)"/>`;
};
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 1600" width="1040" height="1600">
<defs>
  <radialGradient id="shadow"><stop offset="0" stop-color="#b06a5e" stop-opacity=".62"/><stop offset=".6" stop-color="#c98676" stop-opacity=".3"/><stop offset="1" stop-color="${SKIN}" stop-opacity="0"/></radialGradient>
  <radialGradient id="blush"><stop offset="0" stop-color="#ee7f76" stop-opacity=".58"/><stop offset=".55" stop-color="#f09a8b" stop-opacity=".3"/><stop offset="1" stop-color="${SKIN}" stop-opacity="0"/></radialGradient>
  <radialGradient id="iris"><stop offset="0" stop-color="#9ed0ea"/><stop offset=".55" stop-color="#4f93bb"/><stop offset="1" stop-color="#234a63"/></radialGradient>
  <linearGradient id="lip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a80a18"/><stop offset="1" stop-color="#d81f2c"/></linearGradient>
  <filter id="b1"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="b3"><feGaussianBlur stdDeviation="4"/></filter><filter id="b8"><feGaussianBlur stdDeviation="9"/></filter><filter id="b20" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="20"/></filter>
</defs>
<rect width="1040" height="1600" fill="${SKIN}"/>
<g filter="url(#b20)">
  <path d="M 90 980 C 150 1240 300 1420 520 1430 C 740 1420 890 1240 950 980 L 1040 1000 L 1040 1600 L 0 1600 L 0 1000 Z" fill="#c8836d" opacity=".34"/>
  <path d="M 0 0 H 1040 V 430 C 760 500 280 500 0 430 Z" fill="#c98a5e" opacity=".5"/>
  <path d="M 452 800 C 462 900 468 980 452 1040 C 436 1000 440 880 452 800 Z M 588 800 C 578 900 572 980 588 1040 C 604 1000 600 880 588 800 Z" fill="#c98a76" opacity=".32"/>
  <ellipse cx="520" cy="1090" rx="50" ry="12" fill="#c07a66" opacity=".45"/>
  <ellipse cx="520" cy="1332" rx="92" ry="24" fill="#b8705c" opacity=".55"/>
  <ellipse cx="520" cy="960" rx="16" ry="90" fill="#fff4e8" opacity=".55"/><ellipse cx="520" cy="1030" rx="22" ry="18" fill="#fff4e8" opacity=".6"/>
  <ellipse cx="520" cy="640" rx="190" ry="90" fill="#fff0e2" opacity=".34"/><ellipse cx="520" cy="1400" rx="70" ry="34" fill="#fff0e2" opacity=".4"/>
</g>
${eye(-1)}${eye(1)}
<g filter="url(#b1)"><ellipse cx="484" cy="1066" rx="16" ry="8" fill="#8c3f33" opacity=".85" transform="rotate(-16 484 1066)"/><ellipse cx="556" cy="1066" rx="16" ry="8" fill="#8c3f33" opacity=".85" transform="rotate(16 556 1066)"/></g>
<path d="M 424 1196 C 470 1206 570 1206 616 1196 C 590 1246 450 1246 424 1196 Z" fill="#4a0a10"/>
<path d="M 436 1197 C 480 1204 560 1204 604 1197 C 580 1228 460 1228 436 1197 Z" fill="#fffaf4"/>
<path d="M 392 1192 C 432 1172 468 1146 494 1144 C 508 1143 514 1152 520 1154 C 526 1152 532 1143 546 1144 C 572 1146 608 1172 648 1192 C 600 1192 566 1203 520 1203 C 474 1203 440 1192 392 1192 Z" fill="url(#lip)"/>
<path d="M 400 1195 C 446 1214 480 1232 520 1232 C 560 1232 594 1214 640 1195 C 612 1262 572 1292 520 1292 C 468 1292 428 1262 400 1195 Z" fill="url(#lip)"/>
<ellipse cx="512" cy="1262" rx="52" ry="10" fill="#fff" opacity=".5" filter="url(#b3)"/><path d="M 470 1160 q 18 -10 30 -6" stroke="#ff9a9a" stroke-width="6" fill="none" opacity=".55" filter="url(#b3)"/>
<path d="M 388 1186 q -14 4 -20 -8 M 652 1186 q 14 4 20 -8" stroke="#a85c4c" stroke-width="7" fill="none" stroke-linecap="round" opacity=".6" filter="url(#b1)"/>
</svg>`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1040, height: 1600 }, deviceScaleFactor: 0.5 });
await p.setContent(`<body style="margin:0">${svg}</body>`);
fs.mkdirSync('blender/textures', { recursive: true });
await p.screenshot({ path: 'blender/textures/roxy_face.jpg', type: 'jpeg', quality: 92 });
await b.close();
console.log('blender/textures/roxy_face.jpg', (fs.statSync('blender/textures/roxy_face.jpg').size / 1024).toFixed(0) + ' kB');
