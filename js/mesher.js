// Dual contouring: trasforma un SDF in triangoli conservando gli spigoli vivi.

const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const BLOCK = 6;

function gradient(f, x, y, z, e, out) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d;
  const l = Math.hypot(nx, ny, nz) || 1;
  out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
  return out;
}

// smooth: pezzi raccordati, normali mediate; altrimenti spigoli vivi e facce distinte.
export function mesh({ f, box, smooth }, h) {
  const nx = Math.ceil((box[3] - box[0]) / h) + 1;
  const ny = Math.ceil((box[4] - box[1]) / h) + 1;
  const nz = Math.ceil((box[5] - box[2]) / h) + 1;
  const [ox, oy, oz] = box;
  const field = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);

  // Campionamento a blocchi: quelli lontani dalla superficie prendono un solo valore.
  const reach = BLOCK * h * 0.87 * 1.6;
  for (let k0 = 0; k0 < nz; k0 += BLOCK) for (let j0 = 0; j0 < ny; j0 += BLOCK) for (let i0 = 0; i0 < nx; i0 += BLOCK) {
    const c = BLOCK / 2;
    const far = f(ox + (i0 + c) * h, oy + (j0 + c) * h, oz + (k0 + c) * h);
    const skip = Math.abs(far) > reach;
    for (let k = k0; k < Math.min(k0 + BLOCK, nz); k++) for (let j = j0; j < Math.min(j0 + BLOCK, ny); j++) for (let i = i0; i < Math.min(i0 + BLOCK, nx); i++)
      field[at(i, j, k)] = skip ? far : f(ox + i * h, oy + j * h, oz + k * h);
  }

  const cellOf = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nor = [], n = [0, 0, 0], planes = new Float64Array(72), e = h * 0.08;

  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    const base = at(i, j, k);
    for (let c = 0; c < 8; c++) if (field[base + CORNERS[c][0] + nx * (CORNERS[c][1] + ny * CORNERS[c][2])] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;

    let m = 0, px = 0, py = 0, pz = 0;
    for (const [a, b] of EDGES) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const A = CORNERS[a], B = CORNERS[b];
      const va = field[at(i + A[0], j + A[1], k + A[2])], vb = field[at(i + B[0], j + B[1], k + B[2])];
      const t = va / (va - vb);
      const x = ox + (i + A[0] + (B[0] - A[0]) * t) * h;
      const y = oy + (j + A[1] + (B[1] - A[1]) * t) * h;
      const z = oz + (k + A[2] + (B[2] - A[2]) * t) * h;
      gradient(f, x, y, z, e, n);
      planes.set([x, y, z, n[0], n[1], n[2]], m * 6);
      px += x; py += y; pz += z; m++;
    }
    px /= m; py /= m; pz /= m;
    // Minimizza la distanza dai piani tangenti: il vertice scivola sullo spigolo.
    for (let it = 0; it < 14; it++) {
      let dx = 0, dy = 0, dz = 0;
      for (let q = 0; q < m * 6; q += 6) {
        const s = (px - planes[q]) * planes[q + 3] + (py - planes[q + 1]) * planes[q + 4] + (pz - planes[q + 2]) * planes[q + 5];
        dx -= s * planes[q + 3]; dy -= s * planes[q + 4]; dz -= s * planes[q + 5];
      }
      px += (dx / m) * 1.3; py += (dy / m) * 1.3; pz += (dz / m) * 1.3;
    }
    const lo = (v, o, c) => Math.min(Math.max(v, o + c * h), o + (c + 1) * h);
    px = lo(px, ox, i); py = lo(py, oy, j); pz = lo(pz, oz, k);
    cellOf[base] = pos.length / 3;
    pos.push(px, py, pz);
    gradient(f, px, py, pz, smooth ? 0.014 : h * 0.25, n);
    nor.push(n[0], n[1], n[2]);
  }

  const index = [], wire = [], C = [0, 0, 0];
  const corner = (v, cx, cy, cz, fx, fy, fz) => {
    if (smooth || nor[v * 3] * fx + nor[v * 3 + 1] * fy + nor[v * 3 + 2] * fz > 0.94) return v;
    // Vicino a uno spigolo la normale si legge verso il centro della faccia.
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    gradient(f, x + (cx - x) * 0.45, y + (cy - y) * 0.45, z + (cz - z) * 0.45, e, C);
    if (C[0] * fx + C[1] * fy + C[2] * fz < 0.6) { C[0] = fx; C[1] = fy; C[2] = fz; }
    pos.push(x, y, z); nor.push(C[0], C[1], C[2]);
    return pos.length / 3 - 1;
  };
  const tri = (a, b, c) => {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const l = Math.hypot(fx, fy, fz);
    if (l < 1e-10) return;
    fx /= l; fy /= l; fz /= l;
    const cx = ax + (ux + vx) / 3, cy = ay + (uy + vy) / 3, cz = az + (uz + vz) / 3;
    index.push(corner(a, cx, cy, cz, fx, fy, fz), corner(b, cx, cy, cz, fx, fy, fz), corner(c, cx, cy, cz, fx, fy, fz));
  };
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    wire.push(a, b, a, d);
    if (flip) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); }
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = field[at(i, j, k)] < 0;
    if (s !== field[at(i + 1, j, k)] < 0) quad(cellOf[at(i, j - 1, k - 1)], cellOf[at(i, j, k - 1)], cellOf[at(i, j, k)], cellOf[at(i, j - 1, k)], !s);
    if (s !== field[at(i, j + 1, k)] < 0) quad(cellOf[at(i - 1, j, k - 1)], cellOf[at(i - 1, j, k)], cellOf[at(i, j, k)], cellOf[at(i, j, k - 1)], !s);
    if (s !== field[at(i, j, k + 1)] < 0) quad(cellOf[at(i - 1, j - 1, k)], cellOf[at(i, j - 1, k)], cellOf[at(i, j, k)], cellOf[at(i - 1, j, k)], !s);
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), index: new Uint32Array(index), wire: new Uint32Array(wire) };
}
