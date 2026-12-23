// Portastampo costruito attorno alle due piastre con la cavità (calcolate in shapes.js).
// Lato fisso: piastra cavità, piastra di fissaggio, anello di centraggio.
// Lato mobile: piastra cavità, contropiastra, distanziali, tavolino di estrazione, piastra di fissaggio.
// Per la schiuma lo stampo è più semplice: guscio in alluminio con coperchio, sfiati e chiusure, senza estrattori.
import * as THREE from '../vendor/three/three.js?v=8864a64a';
import { occlude } from './shade.js?v=8864a64a';

// Acciaio rettificato fuori, cavità lucidata e più scura in profondità
function steel(w, h) {
  const m = new THREE.MeshStandardMaterial({ color: 0xc6c8ca, roughness: 0.38, metalness: 0.62, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCav;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCav = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCav;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float deep = step(max(abs(vCav.x) - ${(w - 0.18).toFixed(2)}, abs(vCav.y) - ${(h - 0.18).toFixed(2)}), 0.0) * smoothstep(0.01, 0.05, abs(vCav.z));
        roughnessFactor = mix(roughnessFactor, 0.24, deep);
        diffuseColor.rgb *= 1.0 - deep * (0.25 + 0.4 * smoothstep(0.05, 0.6, abs(vCav.z)));`);
  };
  return occlude(m, `steel${w}${h}`);
}

export function buildMould({ pins, foam, w = 2.3, h = 2.3, deep = 0.72 }) {
  const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mats = {
    steel: steel(w, h), plate: foam ? std(0xb9bcc0, 0.5, 0.45) : std(0xa9acb0, 0.46, 0.6), dark: std(0x3a3d42, 0.5, 0.7), shiny: std(0xd5d9de, 0.16, 1),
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
    rod(to, 0.13, 0.07, [0, h + 0.035, z], mats.dark, 'y');
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.042, 12, 32), mats.dark);
    ring.position.set(0, h + 0.25, z); to.add(ring);
  };
  const nipples = (to, z, ys) => { for (const y of ys) { // raccordi dell'acqua
    rod(to, 0.095, 0.09, [w + 0.045, y, z], mats.brass, 'x', 6);
    rod(to, 0.055, 0.2, [w + 0.17, y, z], mats.brass, 'x');
    rod(to, 0.07, 0.035, [w + 0.23, y, z], mats.brass, 'x');
  } };

  // Lato fisso
  slab(front, 2 * w + 0.7, 2 * h, deep, deep + 0.34, mats.plate);
  if (foam) {
    for (const [x, y] of [[0, 2.2], [-0.72, 1.4], [0.72, 1.4], [-0.75, 0.3], [0.75, 0.3], [-0.7, -1.6], [0.7, -1.6]]) { // sfiati
      rod(front, 0.1, 0.05, [x, y, deep + 0.355], mats.brass, 'z', 6);
      rod(front, 0.03, 0.012, [x, y, deep + 0.382], mats.hole);
    }
    for (const y of [-2, 0, 2]) { // chiusure rapide
      const box = (to, d, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...d), mat); m.position.set(w + 0.06, y, z); to.add(m); };
      box(front, [0.12, 0.34, 0.3], 0.3, mats.dark); box(back, [0.12, 0.34, 0.42], -0.35, mats.dark);
      rod(back, 0.035, 0.5, [w + 0.15, y, -0.1], mats.shiny);
    }
  } else {
  rod(front, 0.52, 0.1, [0, 0.05, 1.11], mats.shiny, 'z', 48);
  rod(front, 0.2, 0.012, [0, 0.05, 1.163], mats.dark, 'z', 32);
  rod(front, 0.06, 0.014, [0, 0.05, 1.166], mats.hole);
  }
  corners(w - 0.75, h - 0.55, (x, y) => screw(front, x, y, deep + 0.342, 1));
  corners(w - 0.3, h - 0.3, (x, y) => { rod(front, 0.2, 0.012, [x, y, -0.001], mats.shiny); rod(front, 0.133, 0.016, [x, y, -0.002], mats.hole); });
  nipples(front, deep - 0.16, [-1.5, 1.5]);
  eyebolt(front, 0.4);

  // Lato mobile
  if (foam) slab(back, 2 * w + 0.7, 2 * h, -1.28, -0.95, mats.plate);
  else {
    slab(back, 4.6, 4.6, -1.2, -0.95, mats.plate);
    slab(back, 0.8, 4.6, -2.05, -1.2, mats.plate, 1.9);
    slab(back, 0.8, 4.6, -2.05, -1.2, mats.plate, -1.9);
    slab(back, 5.3, 4.6, -2.36, -2.05, mats.plate);
    slab(ejector, 2.9, 4.2, -2.03, -1.85, mats.dark);
    slab(ejector, 2.9, 4.2, -1.84, -1.68, mats.plate);
    for (const [deg, r, tip] of pins) { // estrattori
      const a = (deg * Math.PI) / 180;
      rod(ejector, 0.045, tip + 1.7, [r * Math.cos(a), r * Math.sin(a), (tip - 1.7) / 2], mats.shiny, 'z', 16);
    }
  }
  corners(w - 0.3, h - 0.3, (x, y) => {
    rod(back, 0.19, 0.014, [x, y, 0], mats.shiny);
    rod(back, 0.125, 0.62, [x, y, 0.31], mats.shiny);
    rod(back, 0.125, 0.07, [x, y, 0.655], mats.shiny, 'z', 28, 0.085);
  });
  nipples(back, -0.78, [-1.5, -0.75, 0.75, 1.5]);
  eyebolt(back, -0.5);

  front.visible = back.visible = false;
  return { front, back, ejector, mats };
}
