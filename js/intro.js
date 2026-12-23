// Apertura: una matita scrive WOOLTECH in 3D, la scritta esplode addosso a chi guarda
// e i frammenti si ricompongono nel nome in testata.
import * as THREE from '../vendor/three/three.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const GAP = 0.27, RADIUS = 0.08;
const WRITE = 2.05, HOLD = 0.3, BURST = 0.75, GATHER = 0.95, FADE = 0.25; // secondi
const BOOM = WRITE + HOLD, SHARDS = 900;

// Lettere a tratto unico: larghezza e tratti. Un tratto è una spezzata oppure un arco [cx, cy, rx, ry, da, a].
const LETTERS = {
  W: [1.2, [[[0, 1], [0.3, 0], [0.6, 0.85], [0.9, 0], [1.2, 1]]]],
  O: [0.96, [{ arc: [0.48, 0.5, 0.48, 0.5, 90, 450] }]],
  L: [0.58, [[[0, 1], [0, 0], [0.58, 0]]]],
  T: [0.8, [[[0, 1], [0.8, 1]], [[0.4, 1], [0.4, 0]]]],
  E: [0.62, [[[0.62, 1], [0, 1], [0, 0], [0.62, 0]], [[0, 0.52], [0.54, 0.52]]]],
  C: [0.86, [{ arc: [0.48, 0.5, 0.48, 0.5, 48, 312] }]],
  H: [0.74, [[[0, 1], [0, 0]], [[0, 0.52], [0.74, 0.52]], [[0.74, 1], [0.74, 0]]]],
};

class Arc extends THREE.Curve {
  constructor(a, x, y) { super(); Object.assign(this, { a, x, y }); }
  getPoint(t, out = V(0, 0)) {
    const [cx, cy, rx, ry, from, to] = this.a, g = ((from + (to - from) * t) * Math.PI) / 180;
    return out.set(this.x + cx + rx * Math.cos(g), this.y + cy + ry * Math.sin(g), 0);
  }
}

export class Intro {
  constructor(renderer, environment) {
    this.renderer = renderer; this.time = 0;
    this.scene = new THREE.Scene(); this.scene.environment = environment;
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-3, 5, 6); this.scene.add(key);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    this.board = new THREE.Group(); this.scene.add(this.board);
    this.ink = new THREE.MeshStandardMaterial({ color: 0x17427a, roughness: 0.28, metalness: 0.15, transparent: true });
    this.guide = new THREE.LineBasicMaterial({ color: 0x5d6168, transparent: true, opacity: 0 });
    this.pencil = this.makePencil(); this.board.add(this.pencil);
    this.letters = new THREE.Group(); this.board.add(this.letters);
    this.chips = new THREE.MeshStandardMaterial({ color: 0x17427a, roughness: 0.3, metalness: 0.15, flatShading: true, transparent: true });
    this.logo = null; // rettangolo del nome in testata, in pixel del canvas
  }

  get done() { return this.time >= BOOM + BURST + GATHER + FADE; }
  get leaving() { return this.time > BOOM + 0.3; }
  get landed() { return this.time > BOOM + BURST + GATHER - 0.1; }
  skip() { this.time = Math.max(this.time, BOOM); }

  makePencil() {
    const g = new THREE.Group(), std = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });
    const part = (r0, r1, h, y, mat, sides = 6) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, sides), mat); m.position.y = y + h / 2; g.add(m); };
    part(0.004, 0.045, 0.13, 0, std(0x1b1d20, 0.5), 16);
    part(0.045, 0.15, 0.32, 0.13, std(0xdcb27a, 0.8), 6);
    part(0.15, 0.15, 2.5, 0.45, std(0xf0f1f3, 0.35), 6);
    part(0.155, 0.155, 0.26, 2.95, std(0xb9bec5, 0.25, 0.9), 24);
    part(0.15, 0.15, 0.3, 3.21, std(0x14365f, 0.6), 24);
    g.rotation.set(0.62, 0, -0.55, 'ZXY');
    return g;
  }

  // Una riga su schermi larghi, due (WOOL / TECH) su quelli stretti
  resize(w, h) {
    this.screen = [w, h];
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const stacked = w / h < 0.95;
    if (stacked !== this.stacked) { this.stacked = stacked; this.compose(stacked ? ['WOOL', 'TECH'] : ['WOOLTECH']); }
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    this.dist = Math.max(this.width / (0.8 * 2 * tan * this.camera.aspect), (this.height * 2.1) / (2 * tan));
  }

  compose(rows) {
    this.letters.traverse((o) => o.geometry?.dispose()); this.letters.clear();
    const widths = rows.map((r) => [...r].reduce((s, c) => s + LETTERS[c][0] + GAP, -GAP)), step = 1.5;
    this.width = Math.max(...widths); this.height = 1 + step * (rows.length - 1);
    this.pieces = [];
    const dot = new THREE.SphereGeometry(RADIUS, 16, 12), lines = [];
    let clock = 0, along = 0; // along: posizione nella parola scritta su una riga sola
    const whole = rows.reduce((s, r) => s + [...r].reduce((t, c) => t + LETTERS[c][0] + GAP, 0), -GAP);
    let x0 = 0, y0 = 0;
    const add = (curve, length, first) => {
      const segs = Math.max(8, Math.round(length * 26));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, RADIUS, 14), this.ink), cap = new THREE.Mesh(dot, this.ink);
      cap.position.copy(curve.getPoint(0)); this.letters.add(mesh, cap);
      if (first && this.pieces.length) clock += 0.55; // la matita si alza e si sposta
      this.pieces.push({ curve, segs, mesh, cap, from: clock, to: (clock += length), logo: [(along - x0) / whole, -y0, whole] });
    };
    rows.forEach((row, n) => {
      let x = -widths[n] / 2;
      const y = this.height / 2 - 1 - n * step;
      for (const e of [0, 1]) lines.push(-this.width / 2 - 0.6, y + e, 0, this.width / 2 + 0.6, y + e, 0);
      for (const c of row) {
        const [w, strokes] = LETTERS[c];
        x0 = x; y0 = y;
        for (const s of strokes) {
          if (s.arc) add(new Arc(s.arc, x, y), ((s.arc[5] - s.arc[4]) / 360) * 3.08, true);
          else for (let i = 1; i < s.length; i++) {
            const a = V(x + s[i - 1][0], y + s[i - 1][1]), b = V(x + s[i][0], y + s[i][1]);
            add(new THREE.LineCurve3(a, b), a.distanceTo(b), i === 1);
          }
        }
        x += w + GAP; along += w + GAP;
      }
    });
    this.total = clock;
    this.shatter();
    this.tip = new THREE.Mesh(dot, this.ink); this.letters.add(this.tip);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.letters.add(new THREE.LineSegments(g, this.guide));
  }

  // Frammenti sparsi dentro i tratti: ognuno sa da dove parte, dove schizza e dove deve arrivare
  shatter() {
    this.cloud?.removeFromParent(); this.cloud?.dispose();
    const cloud = this.cloud = new THREE.InstancedMesh(this.chip ??= new THREE.IcosahedronGeometry(RADIUS, 0), this.chips, SHARDS);
    cloud.frustumCulled = false; cloud.visible = false; this.board.add(cloud);
    const R = Math.random, length = this.pieces.reduce((s, p) => s + p.to - p.from, 0);
    this.shards = [];
    let n = 0, sum = 0;
    for (const p of this.pieces) {
      sum += p.to - p.from;
      for (; n < Math.round((sum / length) * SHARDS); n++) {
        const home = p.curve.getPoint(R()), g = R() * Math.PI * 2, r = Math.sqrt(R()) * RADIUS * 0.7, [u, v, whole] = p.logo;
        const logo = [u + home.x / whole, home.y + v]; // 0–1 lungo il nome, 0–1 in altezza
        home.x += Math.cos(g) * r; home.y += Math.sin(g) * r;
        const wide = 0.15 + 0.75 * R();
        this.shards.push({
          home, logo,
          fly: V(home.x * wide + (R() - 0.5) * 1.7, home.y * wide + (R() - 0.5) * 2.4, 0.5 + 0.62 * R()), // z in frazioni della distanza
          axis: V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), turn: 4 + 9 * R(), late: 0.3 * u + 0.12 * R(),
          size: V(0.7 + 0.9 * R(), 0.6 + 0.7 * R(), 0.6 + 0.7 * R()),
        });
      }
    }
  }

  // Esplosione verso chi guarda, poi ritorno sul nome in testata
  burst(t) {
    const [w, h] = this.screen, unit = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.dist) / h;
    const l = this.logo || { x: w / 2, y: 40, w: 130, h: 16 }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(0, 0), size = V(0, 0);
    const out = 1 - (1 - clamp01(t / BURST)) ** 2.2, back = Math.max(t - BURST * 0.86, 0);
    this.shards.forEach((s, i) => {
      const g = smooth((back / GATHER - s.late) / 0.56), away = 1 - g;
      p.set(s.home.x + s.fly.x * out, s.home.y + s.fly.y * out, s.home.z + s.fly.z * this.dist * out);
      p.lerp(V((l.x + s.logo[0] * l.w - w / 2) * unit, (h / 2 - l.y - (1 - s.logo[1]) * l.h) * unit, 0), g);
      p.x += Math.sin(g * Math.PI) * 0.5 * (s.fly.y > 0 ? 1 : -1);
      q.setFromAxisAngle(s.axis, s.turn * out * away);
      size.copy(s.size).multiplyScalar(away + g * ((l.h * unit * 0.13) / RADIUS));
      this.cloud.setMatrixAt(i, m.compose(p, q, size));
    });
    this.cloud.instanceMatrix.needsUpdate = true;
    this.chips.opacity = 1 - clamp01((t - BURST - GATHER) / FADE);
  }

  frame(dt) {
    this.time += dt;
    const u = clamp01(this.time / WRITE), at = (u * 0.85 + smooth(u) * 0.15) * this.total;
    let point = null, lift = 0;
    for (const [i, p] of this.pieces.entries()) {
      const t = clamp01((at - p.from) / (p.to - p.from)), n = Math.round(t * p.segs);
      p.mesh.visible = n > 0; p.cap.visible = at >= p.from;
      p.mesh.geometry.setDrawRange(0, n * 14 * 6);
      if (at >= p.from) point = p.curve.getPoint(n / p.segs);
      else if (i && at >= this.pieces[i - 1].to) { // in volo verso il tratto successivo
        const q = this.pieces[i - 1], k = (at - q.to) / (p.from - q.to);
        if (k > 0) { point = q.curve.getPoint(1).lerp(p.curve.getPoint(0), smooth(k)); lift = Math.sin(k * Math.PI) * 0.35; }
      }
    }
    this.tip.position.copy(point); this.tip.visible = !lift;
    const out = clamp01((this.time - WRITE) / 0.6), boom = this.time - BOOM;
    this.pencil.position.copy(point).add(V(out * out * 5, out * out * 4, RADIUS + lift + out * 2.5));
    this.pencil.visible = out < 1;
    this.guide.opacity = 0.5 * smooth(this.time / 0.3) * (1 - smooth((this.time - WRITE) / 0.4));
    const turn = 1 - smooth(this.time / (WRITE + HOLD));
    this.board.rotation.set(-0.22 * turn, -0.42 * turn, 0);
    // Un attimo prima di esplodere la scritta si gonfia
    this.letters.visible = boom < 0; this.cloud.visible = boom >= 0;
    this.board.position.z = boom < 0 ? this.dist * 0.05 * clamp01(1 + boom / 0.16) : 0;
    if (boom >= 0) this.burst(boom);
    this.camera.position.set(0, 0, this.dist);
    this.camera.lookAt(0, 0, 0);
    if (boom > 0 && boom < 0.4) { const k = 0.05 * (1 - boom / 0.4); this.camera.position.x += Math.sin(boom * 90) * k; this.camera.position.y += Math.cos(boom * 75) * k; } // contraccolpo
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  }
}
