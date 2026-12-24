import { PARTS } from './shapes.js?v=5c8c4839';
import { mesh } from './mesher.js?v=5c8c4839';

// Spigoli vivi dello stampo, senza i trattini residui della triangolazione
async function outline(m) {
  const { BufferGeometry, BufferAttribute, EdgesGeometry } = await import('../vendor/three/three.js?v=5c8c4839');
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setIndex(new BufferAttribute(m.index, 1));
  const p = new EdgesGeometry(g, 42).getAttribute('position').array, keep = [];
  for (let i = 0; i < p.length; i += 6) if (Math.hypot(p[i] - p[i + 3], p[i + 1] - p[i + 4], p[i + 2] - p[i + 5]) > 0.022) keep.push(...p.subarray(i, i + 6));
  return new Float32Array(keep);
}

// Ombre di contatto: quanto è chiuso lo spazio davanti a ogni vertice.
// Due valori: rispetto a tutto l'oggetto montato e rispetto al solo pezzo (per l'esploso).
const REACH = [0.035, 0.09, 0.2, 0.42], WEIGHT = [0.2, 0.26, 0.3, 0.24];
function shade({ position: p, normal: n }, f, others) {
  const out = new Float32Array((p.length / 3) * 2);
  for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
    let all = 0, own = 0;
    for (let k = 0; k < 4; k++) {
      const d = REACH[k], x = p[i] + n[i] * d, y = p[i + 1] + n[i + 1] * d, z = p[i + 2] + n[i + 2] * d;
      const a = f(x, y, z), near = others.reduce((m, g) => Math.min(m, g(x, y, z)), a), free = d * 0.82;
      own += WEIGHT[k] * Math.min(Math.max(1 - a / free, 0), 1); all += WEIGHT[k] * Math.min(Math.max(1 - near / free, 0), 1);
    }
    out[j] = 1 - all; out[j + 1] = 1 - own;
  }
  return out;
}

self.onmessage = async ({ data }) => {
  const m = mesh(PARTS[data.id][data.part], data.h);
  if (data.kind !== 'wire') delete m.wire;
  const { [data.part]: me, mouldBack, mouldFront, ...rest } = PARTS[data.id];
  if (data.kind !== 'wire') m.shade = shade(m, me.f, data.kind === 'mould' ? [] : Object.values(rest).map((o) => o.f));
  if (data.kind === 'mould') m.edges = await outline(m);
  self.postMessage({ ...data, ...m }, Object.values(m).map((a) => a.buffer));
};
