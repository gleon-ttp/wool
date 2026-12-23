// Gli altri due oggetti (volante a razze doppie, schiumato del sedile), le piastre dello stampo e l'elenco dei pezzi.
import { clamp, step, smin, smax, halfPolygon, roundedSlab, rim, plate, pad, solid as sportSolid } from './sdf.js?v=a00fd152';
import { SEAT, FOAM_MOULD } from './objects.js?v=a00fd152';

const { abs, min, max, hypot, atan2, sin, cos, PI, exp } = Math;

// Contorno morbido: i punti diventano una curva, letta poi da una griglia (molto più veloce del calcolo diretto)
function softOutline(points) {
  const n = points.length, at = (i) => (i < 0 ? [-points[-i][0], points[-i][1]] : i >= n ? [-points[2 * n - 2 - i][0], points[2 * n - 2 - i][1]] : points[i]);
  const curve = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 14; k++) {
    const t = k / 14, p = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    curve.push([0, 1].map((c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t ** 3)));
  }
  curve.push(points[n - 1]);
  curve[0][0] = curve[curve.length - 1][0] = 0;
  const f = halfPolygon(curve), H = 0.026, M = 3, x1 = 1.75, y0 = min(...points.map((p) => p[1])) - 0.6, y1 = max(...points.map((p) => p[1])) + 0.6;
  const W = Math.ceil(x1 / H) + 2 * M, R = Math.ceil((y1 - y0) / H) + 2 * M;
  let grid = null;
  // Lettura con spline cubica: anche la curvatura è continua, quindi niente sfaccettature nei riflessi
  return (x, y) => {
    if (!grid) { grid = new Float32Array(W * R); for (let j = 0; j < R; j++) for (let i = 0; i < W; i++) grid[j * W + i] = f((i - M) * H, y0 + (j - M) * H); }
    const u = clamp(abs(x), 0, x1) / H + M, v = clamp(y - y0, 0, y1 - y0) / H + M, i = min(u | 0, W - 3), j = min(v | 0, R - 3), a = u - i, b = v - j;
    const a0 = (1 - a) ** 3 / 6, a3 = (a * a * a) / 6, a1 = (3 * a * a * a - 6 * a * a + 4) / 6, a2 = 1 - a0 - a1 - a3;
    const b0 = (1 - b) ** 3 / 6, b3 = (b * b * b) / 6, b1 = (3 * b * b * b - 6 * b * b + 4) / 6, b2 = 1 - b0 - b1 - b3;
    const row = (o) => grid[o - 1] * a0 + grid[o] * a1 + grid[o + 1] * a2 + grid[o + 2] * a3, o = j * W + i;
    return row(o - W) * b0 + row(o) * b1 + row(o + W) * b2 + row(o + 2 * W) * b3;
  };
}

// --- Volante a tre coppie di razze ---
const RIM = 1.72, THIRD = (2 * PI) / 3;
// Porta il punto nel settore di una coppia: r lungo la razza, s di lato (simmetrico)
function sector(x, y) {
  const a = atan2(y, x) + PI / 2, f = a - Math.round(a / THIRD) * THIRD, rho = hypot(x, y);
  return [rho * cos(f), abs(rho * sin(f)), rho, abs(f)];
}
const ARM = [[0.4, 0.115], [0.92, 0.13], [1.3, 0.37], [1.8, 0.425]];
function armLine(r, s) {
  let best = 1e9;
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = ARM[i], [bx, by] = ARM[i + 1], ex = bx - ax, ey = by - ay;
    const t = clamp(((r - ax) * ex + (s - ay) * ey) / (ex * ex + ey * ey), 0, 1);
    best = min(best, hypot(r - ax - ex * t, s - ay - ey * t));
  }
  return best;
}

export const ring = (x, y, z) => hypot(hypot(x, y) - RIM, z) - 0.185;

export function arms(x, y, z) {
  const [r, s, rho] = sector(x, y);
  const zc = 0.1 - 0.06 * step(0.9, 1.6, r); // la razza scende verso la corona
  const bar = max(roundedSlab(armLine(r, s) - 0.1, abs(z - zc) - 0.07, 0.022), rho - 1.76);
  const sleeve = max(hypot(rho - RIM, z) - 0.205, abs(s - 0.425) - 0.1, 1 - r); // fascia attorno alla corona
  const plateau = roundedSlab(rho - 0.58, abs(z - 0.1) - 0.05, 0.015);
  return min(bar, max(sleeve, 0.15 - hypot(rho - RIM, z)), plateau);
}

export function hub(x, y, z) {
  const rho = hypot(x, y);
  const cup = smax(smax(rho - 0.68 - 0.05 * z, z - 0.24, 0.12), -0.5 - z, 0.05);
  let d = max(cup, -max(rho - 0.47, 0.215 - z)); // coperchio appena incassato
  const [r, s] = sector(x, y);
  const rod = max(hypot(s - 0.17 - 0.12 * step(0.9, 1.3, r), z + 0.09) - 0.085, r - 1.34, 0.3 - r);
  return min(d, smax(rod, r - 1.32, 0.05));
}
const pairsSolid = (x, y, z) => min(ring(x, y, z), arms(x, y, z), hub(x, y, z)) - 0.012;

// --- Schiumato di un sedile da corsa: solo la schiuma, senza rivestimento ---
const backOutline = softOutline([
  [0, 1.72], [0.3, 1.71], [0.46, 1.55], [0.62, 1.16], [0.85, 0.8], [0.94, 0.54],
  [0.87, 0.2], [0.84, 0.0], [0.97, -0.34], [0.96, -0.74], [0.76, -1.1], [0.4, -1.16], [0, -1.16],
]);
const groove = (d, w) => exp(-(d * d) / (w * w));
const bump = (v, c, w) => exp(-(((v - c) / w) ** 2));
// Bordo del pannello centrale, a clessidra
const panelLine = (y) => 0.49 - 0.1 * bump(y, 0.0, 0.42) + 0.03 * step(-0.6, -1.1, y);

export function backrest(x, y, z) {
  const ax = abs(x), edge = panelLine(y), d2 = backOutline(x, y) - 0.13 + 0.1 * abs(z); // sformo dalla linea di divisione
  let front = 0.12 + 0.07 * bump(y, -0.6, 0.42); // appoggio lombare
  // Fianchetti: alti sulle costole, più bassi sulle spalle, quasi piatti all'altezza delle aperture
  const side = step(edge - 0.02, edge + 0.32, ax);
  front += side * (0.42 * bump(y, -0.52, 0.42) + 0.27 * bump(y, 0.56, 0.34) + 0.08);
  // Canali per i tondini a cui si aggancia la fodera
  const low = step(0.86, 0.8, y);
  front -= 0.1 * groove(ax - edge, 0.03) * low;
  front -= 0.075 * groove(ax - 0.15 - 0.05 * step(-0.5, -1.1, y), 0.026) * step(0.74, 0.7, y);
  front -= 0.08 * groove(y + 0.86 + 0.25 * ax, 0.028) * step(edge, edge + 0.06, ax);
  front -= 0.09 * step(0.98, 1.04, y) * step(0.45, 0.41, ax); // sede del poggiatesta
  const back = -0.24, mid = (front + back) / 2, half = (front - back) / 2;
  let d = roundedSlab(d2, abs(z - mid) - half, 0.12);
  // Passaggio sotto il poggiatesta e aperture laterali in vita
  const slot = hypot(max(ax - 0.24, 0), y - 0.92) - 0.062;
  const t = clamp((y + 0.2) / 0.42, 0, 1), vent = hypot(ax - 0.6 - 0.035 * sin(t * PI), y + 0.2 - 0.42 * t) - 0.055 - 0.04 * sin(t * PI);
  d = smax(d, -min(slot, vent), 0.07);
  return d * 0.86;
}

export function headrest(x, y, z) {
  const ax = abs(x), u = y - 1.36, w = 0.4 - 0.05 * u - 0.09 * step(-0.1, -0.36, u);
  const d2 = smax(ax - w, abs(u) - 0.33, 0.22);
  const front = 0.36 - 0.24 * ax * ax - 0.3 * u * u;
  const mid = (front + 0.07) / 2, half = (front - 0.07) / 2;
  return roundedSlab(d2, abs(z - mid) - half, 0.11) * 0.9;
}

const seatOutline = softOutline([
  [0, 0], [0.62, 0], [0.8, 0.3], [0.98, 0.95], [1.03, 1.45], [0.92, 1.82], [0.7, 1.95], [0.52, 1.82], [0.43, 1.55], [0.2, 1.44], [0, 1.43],
]);
// Seduta nelle sue coordinate: y verso l'alto, z verso il bordo davanti
function seat(x, y, z) {
  const ax = abs(x), d2 = seatOutline(x, z) - 0.12 + 0.1 * abs(y + 0.2), edge = 0.4 + 0.12 * step(0.2, 1.6, z);
  let top = 0.02 - 0.06 * bump(z, 0.5, 0.42) - 0.2 * step(1.25, 2.1, z); // il bordo davanti scende sotto le cosce
  top += 0.34 * step(edge - 0.02, edge + 0.42, ax) * (0.35 + 0.65 * bump(z, 0.75, 0.62));
  top -= 0.1 * groove(ax - edge, 0.03) * step(1.62, 1.5, z);
  top -= 0.075 * groove(ax - 0.17 - 0.04 * step(1.2, 0.2, z), 0.026) * step(1.36, 1.3, z);
  const low = -0.42, mid = (top + low) / 2, half = (top - low) / 2;
  return roundedSlab(d2, abs(y - mid) - half, 0.12) * 0.86;
}
// Nell'insieme è leggermente inclinata rispetto allo schienale
export function cushion(x, y0, z0) {
  const c = Math.cos(SEAT.lean), s = Math.sin(SEAT.lean), y = y0 - SEAT.from[1], z = z0 - SEAT.from[2];
  return seat(x, y * c + z * s, z * c - y * s);
}
// Nello stampo i pezzi stanno in piedi, con il davanti in vista: schienale e poggiatesta sopra, seduta sotto
const foamSolid = (x, y, z) => min(y > SEAT.at[1] + 0.05 ? min(backrest(x, y - SEAT.up, z), headrest(x, y - SEAT.up, z)) : 9, y < SEAT.at[1] + 0.35 ? seat(x, z - SEAT.at[2], SEAT.at[1] - y) : 9) - 0.012;

// --- Piastre con la cavità; il resto del portastampo è in mould.js ---
const plates = (solid, { w = 2.3, h = 2.3, deep = 0.72, sprue = true } = {}) => {
  const block = (x, y) => max(abs(x) - w, abs(y) - h);
  const back = (x, y, z) => {
    let d = max(block(x, y), z, -0.95 - z);
    if (d < 0.3) {
      let s = solid(x, y, z);
      if (z > -0.12) s = min(s, solid(x, y, z - 0.06)); // sopra il pezzo non resta acciaio: il lato mobile è senza sottosquadri
      d = max(d, -s);
    }
    return d;
  };
  const front = (x, y, z) => {
    let d = max(block(x, y), -z, z - deep);
    if (d < 0.3) d = max(d, -solid(x, y, z), 0.15 - hypot(abs(x) - w + 0.3, abs(y) - h + 0.3), sprue ? -max(hypot(x, y - 0.05) - 0.06, 0.02 - z) : -9);
    return d;
  };
  return {
    mouldBack: { f: back, box: [-w - 0.1, -h - 0.1, -1.05, w + 0.1, h + 0.1, 0.1] },
    mouldFront: { f: front, box: [-w - 0.1, -h - 0.1, -0.1, w + 0.1, h + 0.1, deep + 0.1] },
  };
};

export const PARTS = {
  sportivo: {
    rim: { f: rim, smooth: true, box: [-2, -2, -0.32, 2, 2, 0.32] },
    plate: { f: plate, smooth: true, box: [-1.45, -1.45, -0.7, 1.45, 0.75, 0.1] },
    pad: { f: pad, smooth: true, box: [-0.75, -0.7, -0.12, 0.75, 0.6, 0.12] },
    ...plates(sportSolid),
  },
  razze: {
    ring: { f: ring, smooth: true, box: [-2, -2, -0.28, 2, 2, 0.28] },
    arms: { f: arms, smooth: true, box: [-2.05, -2.05, -0.28, 2.05, 2.05, 0.28] },
    hub: { f: hub, smooth: true, box: [-1.45, -1.45, -0.6, 1.45, 1.45, 0.32] },
    ...plates(pairsSolid),
  },
  sedile: {
    backrest: { f: backrest, smooth: true, box: [-1.4, -1.55, -0.4, 1.4, 2.1, 0.7] },
    headrest: { f: headrest, smooth: true, box: [-0.6, 0.85, -0.05, 0.6, 1.85, 0.5] },
    cushion: { f: cushion, smooth: true, box: [-1.3, -2.45, -0.25, 1.3, -0.8, 2.5] },
    ...plates(foamSolid, { ...FOAM_MOULD, sprue: false }),
  },
};
