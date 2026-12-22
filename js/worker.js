import { PARTS } from './sdf.js';
import { mesh } from './mesher.js';

self.onmessage = ({ data }) => {
  for (const { name, part, h } of data) {
    const m = mesh(PARTS[part], h);
    self.postMessage({ name, ...m }, [m.position.buffer, m.normal.buffer, m.index.buffer, m.wire.buffer]);
  }
};
