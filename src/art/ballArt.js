// Every table has its own ball: polished steel with a laser engraving. It makes the spin visible,
// at speed it blurs away (see mirrorBall in render-look.js). White is polished, dark is engraved.

const TAU = Math.PI * 2;

const EMBLEM = {
  riff(c, r) {
    // lightning bolt
    c.beginPath();
    [[0.16, -0.78], [-0.46, 0.1], [-0.06, 0.1], [-0.2, 0.78], [0.46, -0.16], [0.06, -0.16]].forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)));
    c.closePath(); c.fill();
  },
  rotor(c, r) {
    // star between two stripes
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = (i % 2 ? 0.28 : 0.7) * r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath(); c.fill();
    for (const s of [-1, 1]) for (const y of [-0.12, 0.12]) c.fillRect(s > 0 ? 0.98 * r : -1.9 * r, (y - 0.05) * r, 0.92 * r, 0.1 * r);
  },
  alien(c, r) {
    // alien face
    c.beginPath(); c.moveTo(0, 0.78 * r);
    c.bezierCurveTo(-0.3 * r, 0.66 * r, -0.66 * r, 0.1 * r, -0.62 * r, -0.3 * r); c.bezierCurveTo(-0.56 * r, -0.88 * r, 0.56 * r, -0.88 * r, 0.62 * r, -0.3 * r); c.bezierCurveTo(0.66 * r, 0.1 * r, 0.3 * r, 0.66 * r, 0, 0.78 * r);
    c.fill();
    c.fillStyle = '#fff';
    for (const s of [-1, 1]) { c.save(); c.translate(s * 0.27 * r, -0.12 * r); c.rotate(s * -0.55); c.beginPath(); c.ellipse(0, 0, 0.13 * r, 0.27 * r, 0, 0, TAU); c.fill(); c.restore(); }
  },
};

/** Equirectangular engraving, 1024 x 512. */
export function paintBall(theme) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 512);
  const ink = '#3a3a3e';
  for (const x of [256, 768]) {
    c.save(); c.translate(x, 256); c.fillStyle = ink; c.strokeStyle = ink;
    c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 112, 0, TAU); c.stroke();
    c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 126, 0, TAU); c.stroke();
    (EMBLEM[theme] || EMBLEM.riff)(c, 104);
    c.restore();
  }
  // small marks between the two emblems, so any axis of rotation can be seen
  c.fillStyle = ink;
  for (const x of [0, 512]) for (const y of [150, 256, 362]) { c.beginPath(); c.arc(x, y, y === 256 ? 20 : 11, 0, TAU); c.fill(); c.beginPath(); c.arc(x + 1024, y, y === 256 ? 20 : 11, 0, TAU); c.fill(); }
  return cv;
}
