// Calcolo delle mesh su tre thread, con una coda. Prima le bozze dei tre oggetti, che bastano per la scelta;
// quando un oggetto viene scelto, le sue mesh fini e il suo stampo passano davanti a tutto.
import { OBJECTS } from './objects.js?v=0020b370';

export function startMeshing(small) {
  const source = { queue: [], error: null, onmesh: null, onerror: null, request };
  const jobs = [], asked = new Set();
  const list = (id, kind, key) => Object.entries(OBJECTS[id].parts).map(([part, d]) => ({ id, part, kind, h: d[key] }));

  const ids = Object.keys(OBJECTS);
  for (const id of ids) jobs.push(...list(id, 'draft', 'draft'));
  for (const id of ids) jobs.push(...list(id, 'wire', 'wire'));

  function request(id) {
    if (asked.has(id)) return;
    asked.add(id);
    const mine = jobs.filter((j) => j.id === id), rest = jobs.filter((j) => j.id !== id);
    jobs.length = 0;
    jobs.push(...mine.filter((j) => j.kind === 'draft'), ...list(id, 'fine', 'fine').map((j) => ({ ...j, h: j.h * (small ? 1.12 : 1) })), ...mine.filter((j) => j.kind !== 'draft'),
      { id, part: 'mouldBack', kind: 'mould', h: 0.05 }, // bozza leggera, poi sostituita da quella fine
      { id, part: 'mouldFront', kind: 'mould', h: small ? 0.036 : 0.03 },
      { id, part: 'mouldBack', kind: 'mould', h: 0.02, final: true }, ...rest);
    pool.forEach(feed);
  }

  const feed = (slot) => {
    if (slot.busy || !jobs.length) return;
    slot.busy = true;
    slot.worker.postMessage(jobs.shift());
  };
  const pool = [0, 1, 2].map(() => {
    const slot = { busy: false, worker: new Worker(new URL('./worker.js?v=0020b370', import.meta.url), { type: 'module' }) };
    slot.worker.onerror = (e) => { source.error = e; source.onerror?.(e); };
    slot.worker.onmessage = ({ data }) => {
      slot.busy = false; feed(slot);
      if (source.onmesh) source.onmesh(data); else source.queue.push(data);
    };
    return slot;
  });
  pool.forEach(feed);
  return source;
}
