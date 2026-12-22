// Avvia subito il calcolo delle mesh, mentre il resto della pagina si carica ancora.
// Tre thread in parallelo, poi uno per lo stampo; i risultati pronti prima della scena restano in coda.
export function startMeshing(small) {
  const batches = [
    [{ name: 'rim', part: 'rim', h: 0.02 }],
    [{ name: 'plate', part: 'plate', h: 0.0145 }],
    [
      { name: 'pad', part: 'pad', h: 0.012 },
      { name: 'rimWire', part: 'rim', h: 0.075 },
      { name: 'plateWire', part: 'plate', h: 0.07 },
      { name: 'padWire', part: 'pad', h: 0.08 },
      { name: 'mouldBack', part: 'mouldBack', h: 0.05, edges: true }, // bozza leggera, poi sostituita da quella fine
      { name: 'mouldFront', part: 'mouldFront', h: small ? 0.04 : 0.03, edges: true },
    ],
    [{ name: 'mouldBack', part: 'mouldBack', h: small ? 0.025 : 0.022, edges: true }], // il lato con la cavità in vista
  ];
  const source = { queue: [], error: null, onmesh: null, onerror: null };
  // La cavità dello stampo è la più pesante: parte quando il volante è pronto, per non rallentare l'apertura
  const later = batches.pop(), need = new Set(['rim', 'plate', 'pad']);
  const run = (batch) => {
    let left = batch.length;
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (e) => { source.error = e; source.onerror?.(e); };
    worker.onmessage = ({ data }) => {
      if (source.onmesh) source.onmesh(data); else source.queue.push(data);
      if (need.delete(data.name) && !need.size) run(later);
      if (--left === 0) worker.terminate();
    };
    worker.postMessage(batch);
  };
  batches.forEach(run);
  return source;
}
