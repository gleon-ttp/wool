// Portastampo costruito attorno alle due piastre con la cavità (calcolate in sdf.js).
// Lato fisso: piastra cavità, piastra di fissaggio, anello di centraggio.
// Lato mobile: piastra cavità, contropiastra, distanziali, tavolino di estrazione, piastra di fissaggio.
import * as THREE from '../vendor/three/three.js';

const PINS = [22, 62, 118, 158, 202, 246, 294, 338].map((a) => [1.7 * Math.cos(a * Math.PI / 180), 1.7 * Math.sin(a * Math.PI / 180), -0.2])
  .concat([[-0.85, 0.1, -0.16], [0.85, 0.1, -0.16], [0, -1.05, -0.2]]);

// Acciaio rettificato fuori, cavità lucidata e più scura in profondità
function steel() {
  const m = new THREE.MeshStandardMaterial({ color: 0xc6c8ca, roughness: 0.38, metalness: 0.62, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCav;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCav = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCav;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float deep = step(max(abs(vCav.x), abs(vCav.y)), 2.12) * smoothstep(0.01, 0.05, abs(vCav.z));
        roughnessFactor = mix(roughnessFactor, 0.24, deep);
        diffuseColor.rgb *= 1.0 - deep * (0.25 + 0.4 * smoothstep(0.05, 0.6, abs(vCav.z)));`);
  };
  return m;
}

export function buildMould() {
  const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mats = {
    steel: steel(), plate: std(0xa9acb0, 0.46, 0.6), dark: std(0x3a3d42, 0.5, 0.7), shiny: std(0xd5d9de, 0.16, 1),
    brass: std(0xc09a4e, 0.32, 0.9), hole: std(0x15171a, 0.9, 0), edge: new THREE.LineBasicMaterial({ color: 0x1c2024, transparent: true, opacity: 0.4 }),
  };
  const front = new THREE.Group(), back = new THREE.Group(), ejector = new THREE.Group();
  back.add(ejector);

  // Piastra con spigoli smussati, da z0 a z1
  const slab = (to, w, h, z0, z1, mat, x = 0) => {
    const b = 0.022, s = new THREE.Shape(), a = w / 2 - b, c = h / 2 - b;
    s.moveTo(-a, -c); s.lineTo(a, -c); s.lineTo(a, c); s.lineTo(-a, c); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1 });
    const m = new THREE.Mesh(g, mat); m.position.set(x, 0, z0 + b); to.add(m);
  };
  // Cilindro lungo un asse
  const rod = (to, r, len, p, mat, axis = 'z', sides = 28, r2 = r) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, sides), mat);
    if (axis === 'z') m.rotation.x = Math.PI / 2; else if (axis === 'x') m.rotation.z = -Math.PI / 2;
    m.position.set(...p); to.add(m); return m;
  };
  const corners = (x, y, f) => { for (const i of [-1, 1]) for (const j of [-1, 1]) f(i * x, j * y); };
  const screw = (to, x, y, z, dir) => { // vite a brugola incassata
    rod(to, 0.15, 0.012, [x, y, z], mats.hole);
    rod(to, 0.115, 0.022, [x, y, z + dir * 0.002], mats.dark);
    rod(to, 0.055, 0.03, [x, y, z + dir * 0.002], mats.hole, 'z', 6);
  };
  const eyebolt = (to, z) => {
    rod(to, 0.13, 0.07, [0, 2.335, z], mats.dark, 'y');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.042, 12, 32), mats.dark);
    ring.position.set(0, 2.55, z); to.add(ring);
  };
  const nipples = (to, z, ys) => { for (const y of ys) { // raccordi dell'acqua
    rod(to, 0.095, 0.09, [2.345, y, z], mats.brass, 'x', 6);
    rod(to, 0.055, 0.2, [2.47, y, z], mats.brass, 'x');
    rod(to, 0.07, 0.035, [2.53, y, z], mats.brass, 'x');
  } };

  // Lato fisso
  slab(front, 5.3, 4.6, 0.72, 1.06, mats.plate);
  rod(front, 0.52, 0.1, [0, 0.05, 1.11], mats.shiny, 'z', 48);
  rod(front, 0.2, 0.012, [0, 0.05, 1.163], mats.dark, 'z', 32);
  rod(front, 0.06, 0.014, [0, 0.05, 1.166], mats.hole);
  corners(1.55, 1.75, (x, y) => screw(front, x, y, 1.062, 1));
  corners(2, 2, (x, y) => { rod(front, 0.2, 0.012, [x, y, -0.001], mats.shiny); rod(front, 0.133, 0.016, [x, y, -0.002], mats.hole); });
  nipples(front, 0.56, [-1.5, 1.5]);
  eyebolt(front, 0.4);

  // Lato mobile
  slab(back, 4.6, 4.6, -1.2, -0.95, mats.plate);
  slab(back, 0.8, 4.6, -2.05, -1.2, mats.plate, 1.9);
  slab(back, 0.8, 4.6, -2.05, -1.2, mats.plate, -1.9);
  slab(back, 5.3, 4.6, -2.36, -2.05, mats.plate);
  corners(2, 2, (x, y) => {
    rod(back, 0.19, 0.014, [x, y, 0], mats.shiny);
    rod(back, 0.125, 0.62, [x, y, 0.31], mats.shiny);
    rod(back, 0.125, 0.07, [x, y, 0.655], mats.shiny, 'z', 28, 0.085);
  });
  nipples(back, -0.78, [-1.5, -0.75, 0.75, 1.5]);
  eyebolt(back, -0.5);
  slab(ejector, 2.9, 4.2, -2.03, -1.85, mats.dark);
  slab(ejector, 2.9, 4.2, -1.84, -1.68, mats.plate);
  for (const [x, y, tip] of PINS) rod(ejector, 0.045, tip + 1.7, [x, y, (tip - 1.7) / 2], mats.shiny, 'z', 16);

  front.visible = back.visible = false;
  return { front, back, ejector, mats };
}
