// Avvia subito il calcolo delle mesh, mentre il resto della pagina si carica ancora.
// Tre thread in parallelo; i risultati pronti prima della scena restano in coda.
export function startMeshing(small) {
  const batches = [
    [{ name: 'rim', part: 'rim', h: small ? 0.034 : 0.026 }],
    [{ name: 'plate', part: 'plate', h: small ? 0.032 : 0.024 }, { name: 'pad', part: 'pad', h: small ? 0.024 : 0.018 }],
    [
      { name: 'rimWire', part: 'rim', h: 0.075 },
      { name: 'plateWire', part: 'plate', h: 0.07 },
      { name: 'padWire', part: 'pad', h: 0.08 },
      { name: 'mouldBack', part: 'mouldBack', h: small ? 0.046 : 0.04, edges: true },
      { name: 'mouldFront', part: 'mouldFront', h: small ? 0.046 : 0.04, edges: true },
    ],
  ];
  const source = { queue: [], error: null, onmesh: null, onerror: null };
  for (const batch of batches) {
    let left = batch.length;
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (e) => { source.error = e; source.onerror?.(e); };
    worker.onmessage = ({ data }) => {
      if (source.onmesh) source.onmesh(data); else source.queue.push(data);
      if (--left === 0) worker.terminate();
    };
    worker.postMessage(batch);
  }
  return source;
}
