// Volante e stampo descritti come campi di distanza (SDF).
// Unità arbitrarie: raggio della corona circa 1.72. Asse Z verso chi guida.

const { abs, min, max, hypot, atan2, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const DEG = PI / 180;

// Poligono simmetrico rispetto a X=0, dato come semiprofilo aperto (dall'asse all'asse).
function halfPolygon(points) {
  const n = points.length;
  return (x, y) => {
    x = abs(x);
    let best = 1e9, inside = false;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = points[i], [bx, by] = points[(i + 1) % n];
      if (i < n - 1) {
        const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
        const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
        const dx = wx - ex * t, dy = wy - ey * t;
        best = min(best, dx * dx + dy * dy);
      }
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    // Sull'asse il lancio del raggio parte da x=0: il semiprofilo resta comunque chiuso.
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  };
}

function roundedSlab(d2, dz, r) {
  const a = d2 + r, b = dz + r;
  return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r;
}

const plateOutline = halfPolygon([
  [0, 0.62], [0.52, 0.62], [1.27, 0.34], [1.345, 0.05], [1.27, -0.24],
  [0.76, -0.17], [0.31, -0.92], [0.27, -1.34], [0, -1.34],
]);
const padOutline = halfPolygon([[0, 0.47], [0.48, 0.47], [0.62, 0.2], [0.14, -0.56], [0, -0.56]]);

const plateZ = (x, y) => -0.13 + 0.1 * step(0.55, 1.3, hypot(x, y));

export function rim(x, y, z) {
  const ax = abs(x), rho = hypot(x, y), a = atan2(y, ax) / DEG;
  const top = (a - 90) / 27;
  const path = 1.72 - 0.055 * Math.exp(-top * top);
  const grip = (1 - step(44, 51, a)) * step(6, 38, a); // appoggio pollici: gradino in alto, sfuma in basso
  const A = 0.19 + 0.055 * grip, B = 0.2 + 0.012 * grip;
  const q = (rho - path + 0.06 * grip) / A, w = z / B;
  const k = hypot(q, w), g = hypot(q / A, w / B);
  let d = g > 1e-6 ? (k * (k - 1)) / g : -A;

  // Raccordi verso le razze
  const side = roundedSlab(max(abs(ax - 1.42) - 0.2, abs(y - 0.05) - 0.275), abs(z + 0.03) - 0.1, 0.05);
  const low = roundedSlab(max(ax - 0.255, abs(y + 1.42) - 0.2), abs(z + 0.03) - 0.1, 0.05);
  d = smin(d, min(side, low), 0.2);
  if (abs(y - 0.05) < 0.6) d = max(d, 1.276 + 0.075 * (1 - min(abs(y - 0.05) / 0.29, 1)) - ax);
  if (ax < 0.6 && y < 0) d = max(d, y + 1.345);
  return d;
}

export function plate(x, y, z, drilled = true) {
  const zc = plateZ(x, y);
  let d = roundedSlab(plateOutline(x, y), abs(z - zc) - 0.085, 0.045);
  const r = hypot(x, y - 0.05);
  const boss = roundedSlab(r - 0.4, abs(z + 0.4) - 0.22, 0.02);
  d = smin(d, boss, 0.12);
  if (drilled && z < -0.2) {
    d = max(d, -max(r - 0.17, z + 0.3)); // sede del piantone
    const t = Math.round(atan2(y - 0.05, x) / (PI / 3)) * (PI / 3);
    d = max(d, -max(hypot(x - 0.285 * Math.cos(t), y - 0.05 - 0.285 * Math.sin(t)) - 0.038, z + 0.45));
  }
  return d;
}

export function pad(x, y, z) {
  const d2 = padOutline(x, y), top = z - 0.05;
  return max(smax(smax(d2, top, 0.03), (d2 + top) * Math.SQRT1_2 + 0.055, 0.03), -0.07 - z);
}

// Per la cavità il pezzo è pieno: fughe chiuse e niente fori, che si lavorano dopo.
const solid = (x, y, z) => min(smin(rim(x, y, z), plate(x, y, z, false), 0.1), pad(x, y, z)) - 0.012;

function block(x, y) {
  const ax = abs(x) - 2.3, ay = abs(y) - 2.3;
  return max(ax, ay, (ax + ay) * Math.SQRT1_2 + 0.12);
}
const pillar = (x, y, r) => hypot(abs(x) - 2.0, abs(y) - 2.0) - r;

export function mouldBack(x, y, z) {
  let d = max(block(x, y), z, -0.95 - z);
  if (d < 0.3) {
    d = max(d, -solid(x, y, z));
    for (const c of [-1.5, -0.75, 0.75, 1.5]) d = max(d, 0.055 - hypot(y - c, z + 0.78)); // raffreddamento
  }
  return min(d, max(pillar(x, y, 0.1), z - 0.42, -0.2 - z)); // colonne di guida
}

export function mouldFront(x, y, z) {
  let d = max(block(x, y), -z, z - 0.55);
  if (d < 0.3) d = max(d, -solid(x, y, z), 0.115 - hypot(abs(x) - 2.0, abs(y) - 2.0), -max(hypot(x, y - 0.05) - 0.07, 0.02 - z));
  return d;
}

export const PARTS = {
  rim: { f: rim, smooth: true, box: [-2, -2, -0.32, 2, 2, 0.32] },
  plate: { f: plate, smooth: true, box: [-1.45, -1.45, -0.7, 1.45, 0.75, 0.1] },
  pad: { f: pad, smooth: true, box: [-0.75, -0.7, -0.12, 0.75, 0.6, 0.12] },
  mouldBack: { f: mouldBack, box: [-2.4, -2.4, -1.05, 2.4, 2.4, 0.5] },
  mouldFront: { f: mouldFront, box: [-2.4, -2.4, -0.1, 2.4, 2.4, 0.65] },
};
