// Printed artwork for the translucent plastics on top of the slingshots and islands.
// Real tables carry their densest artwork there; without it they are plain coloured slabs.
// Painted in table millimetres (y up), clipped to the plastic's outline.

import { cssColor, rng } from '../playfieldArt.js';

const TAU = Math.PI * 2;

/** poly: outline in mm, kind: 'sling' | 'island' | 'strip'. Returns { canvas, box }. */
export function paintPlastic(theme, kind, poly, seed = 1) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  const w = box.x1 - box.x0, h = box.y1 - box.y0;
  const s = Math.min(8, 1400 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * s); canvas.height = Math.ceil(h * s);
  const c = canvas.getContext('2d');
  c.setTransform(s, 0, 0, -s, -box.x0 * s, box.y1 * s);
  const outline = () => { c.beginPath(); poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  let cx = 0, cy = 0;
  for (const [x, y] of poly) { cx += x / poly.length; cy += y / poly.length; }
  const g = { c, box, w, h, cx, cy, R: rng(seed), outline };
  c.save(); outline(); c.clip();
  (PAINT[theme] || PAINT.riff)[kind](g);
  c.restore();
  return { canvas, box };
}

function border(g, outer, inner) {
  const { c } = g;
  c.lineJoin = 'round';
  g.outline(); c.strokeStyle = outer; c.lineWidth = 5.2; c.stroke();
  g.outline(); c.strokeStyle = inner; c.lineWidth = 2.2; c.stroke();
}

function bolt(c, x, y, k, rot, fill, edge) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(k, k);
  c.beginPath();
  [[3, 14], [-7, -1], [-1, -1], [-4, -14], [7, 3], [1, 3]].forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
  c.closePath();
  c.lineJoin = 'round'; c.strokeStyle = edge; c.lineWidth = 3; c.stroke();
  c.fillStyle = fill; c.fill();
  c.restore();
}

function star(c, x, y, r, rot, fill) {
  c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, q = i % 2 ? r * 0.4 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  c.closePath(); c.fillStyle = fill; c.fill(); c.restore();
}

function halftone(g, color, fade) {
  const { c, box } = g;
  c.fillStyle = color;
  for (let y = box.y0, row = 0; y < box.y1; y += 3, row++) {
    for (let x = box.x0 + (row % 2) * 1.5; x < box.x1; x += 3) {
      const r = 1.25 * fade((x - box.x0) / g.w, (y - box.y0) / g.h);
      if (r > 0.12) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    }
  }
}

function rays(g, ox, oy, n, color) {
  const { c } = g;
  c.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 0.5) / n) * TAU;
    c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(a) * 600, oy + Math.sin(a) * 600); c.lineTo(ox + Math.cos(b) * 600, oy + Math.sin(b) * 600); c.closePath(); c.fill();
  }
}

/** Flame tongues rising from the lower edge of the plastic. */
function flames(g, layers) {
  const { c, box, R } = g;
  layers.forEach(([color, height, step]) => {
    c.fillStyle = color;
    c.beginPath(); c.moveTo(box.x0 - 5, box.y0 - 5);
    for (let x = box.x0 - 5; x < box.x1 + step; x += step) {
      const top = box.y0 + g.h * height * (0.55 + R() * 0.6);
      c.quadraticCurveTo(x + step * 0.05, box.y0 + g.h * height * 0.45, x + step * 0.45, top);
      c.quadraticCurveTo(x + step * 0.55, box.y0 + g.h * height * 0.4, x + step, box.y0 + g.h * height * 0.18);
    }
    c.lineTo(box.x1 + 5, box.y0 - 5); c.closePath(); c.fill();
  });
}

function fillV(g, stops) {
  const { c, box } = g;
  const gr = c.createLinearGradient(0, box.y0, 0, box.y1);
  stops.forEach(([p, col]) => gr.addColorStop(p, col));
  c.fillStyle = gr; c.fillRect(box.x0, box.y0, g.w, g.h);
}

function camo(g) {
  const { c, box, R } = g;
  const cols = ['--plastic-camo-a', '--plastic-camo-b', '--plastic-camo-c', '--plastic-camo-d'].map((n) => cssColor(n, '#4a5528'));
  c.fillStyle = cols[0]; c.fillRect(box.x0, box.y0, g.w, g.h);
  for (let i = 0; i < 46; i++) {
    const x = box.x0 + R() * g.w, y = box.y0 + R() * g.h, r = 5 + R() * 9;
    c.fillStyle = cols[1 + (i % 3)];
    c.beginPath();
    for (let k = 0; k <= 9; k++) { const a = (k / 9) * TAU, q = r * (0.55 + R() * 0.65); c.lineTo(x + Math.cos(a) * q * 1.35, y + Math.sin(a) * q); }
    c.closePath(); c.fill();
  }
}

function hexes(g, size, edge, fill) {
  const { c, box, R } = g;
  const dx = size * Math.sqrt(3), dy = size * 1.5;
  for (let y = box.y0 - size, row = 0; y < box.y1 + size; y += dy, row++) {
    for (let x = box.x0 - dx + (row % 2) * dx * 0.5; x < box.x1 + dx; x += dx) {
      c.beginPath();
      for (let k = 0; k < 6; k++) c.lineTo(x + Math.cos((k / 6) * TAU + Math.PI / 6) * size * 0.93, y + Math.sin((k / 6) * TAU + Math.PI / 6) * size * 0.93);
      c.closePath();
      c.globalAlpha = 0.25 + R() * 0.75; c.fillStyle = fill; c.fill();
      c.globalAlpha = 1; c.strokeStyle = edge; c.lineWidth = 0.5; c.stroke();
    }
  }
}

const PAINT = {
  riff: {
    sling(g) {
      const ink = cssColor('--c-void'), hot = cssColor('--c-ember-hot'), red = cssColor('--c-blood'), bone = cssColor('--c-chrome');
      fillV(g, [[0, red], [0.55, cssColor('--c-coal')], [1, ink]]);
      rays(g, g.cx, g.box.y0 + g.h * 0.32, 26, cssColor('--plastic-ray'));
      flames(g, [[red, 0.95, 17], [cssColor('--lamp-orange'), 0.66, 14], [hot, 0.4, 11]]);
      halftone(g, cssColor('--plastic-dot-dark'), (x, y) => Math.max(0, y - 0.45) * 1.5);
      bolt(g.c, g.cx, g.box.y0 + g.h * 0.34, 1.35, -0.12, bone, ink);
      border(g, ink, hot);
    },
    island(g) {
      const ink = cssColor('--c-void'), hot = cssColor('--c-ember-hot'), red = cssColor('--c-blood');
      fillV(g, [[0, ink], [1, red]]);
      rays(g, g.cx, g.cy, 30, cssColor('--plastic-ray'));
      halftone(g, cssColor('--plastic-dot-warm'), (x, y) => 0.9 - Math.hypot(x - 0.5, y - 0.5) * 1.7);
      bolt(g.c, g.cx, g.cy, 1.5, -0.15, hot, ink);
      border(g, ink, cssColor('--lamp-orange'));
    },
    strip(g) {
      const { c, box } = g;
      const ink = cssColor('--c-void'), hot = cssColor('--c-ember-hot'), red = cssColor('--c-blood');
      fillV(g, [[0, red], [0.5, cssColor('--c-coal')], [1, red]]);
      // grille cloth like a guitar amp, with lightning bolts down the middle
      c.lineWidth = 0.6;
      for (let k = -g.w; k < g.h + g.w; k += 2.6) {
        c.strokeStyle = cssColor('--plastic-ray');
        c.beginPath(); c.moveTo(box.x0, box.y0 + k); c.lineTo(box.x1, box.y0 + k + g.w); c.stroke();
        c.beginPath(); c.moveTo(box.x1, box.y0 + k); c.lineTo(box.x0, box.y0 + k + g.w); c.stroke();
      }
      for (let y = box.y0 + 62; y < box.y1 - 40; y += 46) bolt(c, g.cx + (box.x0 + g.w / 2 - g.cx), y, 1.0, -0.1, hot, ink);
      border(g, ink, cssColor('--lamp-orange'));
    },
  },
  rotor: {
    sling(g) {
      const { c } = g;
      camo(g);
      const y = g.box.y0 + g.h * 0.36, ink = cssColor('--c-void'), white = cssColor('--c-chrome'), amber = cssColor('--rotor-signal', '#f2c230');
      // stencilled star in a broken ring
      c.strokeStyle = white; c.lineWidth = 1.8;
      for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(g.cx, y, 13.5, (k / 4) * TAU + 0.18, ((k + 1) / 4) * TAU - 0.18); c.stroke(); }
      star(c, g.cx, y, 10.5, 0, white);
      // signal stripes across the narrow end
      for (let k = 0; k < 5; k++) { c.fillStyle = k % 2 ? ink : amber; c.save(); c.translate(g.cx, g.box.y0 + g.h * 0.66 + k * 4.4); c.rotate(0.35); c.fillRect(-60, 0, 120, 4.4); c.restore(); }
      border(g, ink, cssColor('--rotor-khaki', '#c9b98a'));
    },
    island(g) { PAINT.rotor.sling(g); },
    strip(g) { camo(g); border(g, cssColor('--c-void'), cssColor('--rotor-khaki', '#c9b98a')); },
  },
  alien: {
    sling(g) {
      const { c } = g;
      const ink = cssColor('--c-void'), acid = cssColor('--alien-acid', '#7dff3a'), cyan = cssColor('--alien-cyan', '#38e8ff'), violet = cssColor('--alien-violet', '#a64dff');
      fillV(g, [[0, cssColor('--plastic-night-a')], [1, cssColor('--plastic-night-b')]]);
      hexes(g, 6.5, cssColor('--plastic-hex-line'), cssColor('--plastic-hex-fill'));
      // energy conduits running up from the lower corners
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const [dx, col] of [[-9, cyan], [9, cyan]]) {
        for (const [lw, a] of [[4, 0.25], [1.2, 1]]) {
          c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
          c.moveTo(g.cx + dx, g.box.y0 - 2); c.lineTo(g.cx + dx, g.box.y0 + g.h * 0.2); c.lineTo(g.cx + dx * 0.3, g.box.y0 + g.h * 0.52); c.lineTo(g.cx + dx * 0.3, g.box.y1); c.stroke();
        }
      }
      c.globalAlpha = 1;
      // alien head
      const y = g.box.y0 + g.h * 0.33;
      c.fillStyle = ink; c.beginPath(); c.ellipse(g.cx, y, 14.5, 17.5, 0, 0, TAU); c.fill();
      c.fillStyle = acid; c.beginPath(); c.moveTo(g.cx, y - 14.5); c.bezierCurveTo(g.cx + 9, y - 8, g.cx + 14, y + 5, g.cx + 8, y + 12); c.bezierCurveTo(g.cx + 4, y + 16, g.cx - 4, y + 16, g.cx - 8, y + 12); c.bezierCurveTo(g.cx - 14, y + 5, g.cx - 9, y - 8, g.cx, y - 14.5); c.fill();
      c.fillStyle = ink;
      for (const sx of [-1, 1]) { c.save(); c.translate(g.cx + sx * 5, y + 1); c.rotate(sx * 0.6); c.beginPath(); c.ellipse(0, 0, 2.7, 5.2, 0, 0, TAU); c.fill(); c.restore(); }
      border(g, ink, violet);
    },
    island(g) { PAINT.alien.sling(g); },
    strip(g) {
      const { c, box } = g;
      const ink = cssColor('--c-void'), cyan = cssColor('--alien-cyan', '#38e8ff'), violet = cssColor('--alien-violet', '#a64dff'), acid = cssColor('--alien-acid', '#7dff3a');
      fillV(g, [[0, cssColor('--plastic-night-b')], [0.5, cssColor('--plastic-night-a')], [1, cssColor('--plastic-night-b')]]);
      hexes(g, 5.5, cssColor('--plastic-hex-line'), cssColor('--plastic-hex-fill'));
      const mx = box.x0 + g.w / 2;
      c.fillStyle = ink; c.fillRect(mx - 5.5, box.y0, 11, g.h);
      for (let y = box.y0 + 16; y < box.y1 - 12; y += 11) {
        const k = (y - box.y0) / g.h;
        c.fillStyle = k > 0.66 ? acid : cyan; c.globalAlpha = 0.45 + 0.55 * k;
        c.beginPath(); c.moveTo(mx - 4, y); c.lineTo(mx, y + 4); c.lineTo(mx + 4, y); c.lineTo(mx + 4, y + 3.4); c.lineTo(mx, y + 7.4); c.lineTo(mx - 4, y + 3.4); c.closePath(); c.fill();
      }
      c.globalAlpha = 1;
      border(g, ink, violet);
    },
  },
};
