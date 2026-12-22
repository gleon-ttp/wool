import { PARTS } from './sdf.js';
import { mesh } from './mesher.js';

// Spigoli vivi dello stampo, senza i trattini residui della triangolazione
async function outline(m) {
  const { BufferGeometry, BufferAttribute, EdgesGeometry } = await import('../vendor/three/three.js');
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.position, 3));
  g.setIndex(new BufferAttribute(m.index, 1));
  const p = new EdgesGeometry(g, 42).getAttribute('position').array, keep = [];
  for (let i = 0; i < p.length; i += 6) if (Math.hypot(p[i] - p[i + 3], p[i + 1] - p[i + 4], p[i + 2] - p[i + 5]) > 0.022) keep.push(...p.subarray(i, i + 6));
  return new Float32Array(keep);
}

self.onmessage = async ({ data }) => {
  for (const { name, part, h, edges } of data) {
    const m = mesh(PARTS[part], h);
    if (edges) m.edges = await outline(m);
    self.postMessage({ name, ...m }, Object.values(m).map((a) => a.buffer));
  }
};
