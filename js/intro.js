// Apertura: WOOLTECH in 3D, con lo stesso carattere del nome in testata. Ci si avvicina, la scritta si sbriciola
// negli stessi puntini della scansione, compare la giostra e i puntini si ricompongono da soli nel nome in alto.
import * as THREE from '../vendor/three/three.js?v=4d6ffea8';
import { SCAN } from './objects.js?v=4d6ffea8';

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
// Secondi: corsa verso la scritta, attesa sulla giostra, ritorno dei puntini, passaggio al testo vero
const BOOM = 2.1, SHOW = 1.45, GATHER = 2.1, FADE = 0.3;
const MELT = 0.14, HOLD = 0.17, // il nome resta un attimo fatto di soli puntini
  BACK = BOOM + SHOW;

// Contorni di Archivo (peso 700, larghezza 118%, millesimi di em) e posizione di ogni lettera, come nel CSS di .name
export const GLYPHS = {
  W: 'M224 0 10 687H187L305 276Q309 264 314 245Q318 227 322 208Q326 189 329 175H335Q337 186 340 200Q343 214 346 229Q348 243 351 255Q354 268 356 276L467 687H681L793 276Q796 264 800 246Q804 228 808 209Q812 190 814 175H820Q823 186 826 199Q829 213 833 227Q836 241 839 253Q842 266 845 276L964 687H1124L910 0H713L592 432Q588 447 584 465Q579 483 576 501Q573 519 571 532H566Q564 517 559 499Q555 480 551 462Q547 445 544 432L425 0Z',
  O: 'M476 -12Q347 -12 253 29Q159 70 108 149Q57 229 57 343Q57 459 108 538Q159 617 253 658Q347 699 476 699Q607 699 701 658Q795 617 845 538Q896 459 896 343Q896 229 845 149Q795 70 701 29Q607 -12 476 -12ZM477 120Q533 120 578 134Q624 148 657 175Q690 201 708 241Q725 280 725 331V357Q725 408 708 447Q690 486 657 513Q624 539 578 553Q533 567 477 567Q421 567 375 553Q330 539 297 513Q264 486 246 447Q229 408 229 357V331Q229 280 246 241Q264 201 297 175Q330 148 375 134Q421 120 477 120Z',
  L: 'M87 0V687H254V141H666V0Z',
  T: 'M304 0V547H25V687H750V547H471V0Z',
  E: 'M88 0V687H748V554H254V415H690V284H254V133H755V0Z',
  C: 'M459 -12Q327 -12 237 28Q148 67 103 147Q57 226 57 344Q57 517 161 608Q264 699 458 699Q567 699 651 666Q734 633 782 571Q829 509 829 420H666Q666 467 639 500Q613 533 566 550Q519 567 456 567Q383 567 332 542Q281 517 255 470Q228 423 228 357V331Q228 265 255 218Q281 171 332 146Q383 120 456 120Q522 120 570 137Q618 153 644 186Q670 218 670 265H830Q830 178 783 116Q737 53 654 21Q570 -12 459 -12Z',
  H: 'M87 0V687H254V420H659V687H825V0H659V280H254V0Z',
};
export const WORD = [['W', 0], ['O', 1.0807], ['O', 2.0137], ['L', 2.9467], ['T', 3.4761], ['E', 4.2321], ['C', 5.0261], ['H', 5.8911]];
export const WIDTH = 6.764, CAP = 0.687, DEPTH = 0.2;
export const ASCENT = 0.878;
const AIM = 0.42; // punto della scritta in cui si entra: la T, con accanto la L
const BURST = 45000;
const ROWS = 7; // file di puntini che ricompongono il nome

// Da comandi SVG assoluti (M L H V Q Z) a tracciati
function contours(d) {
  const out = [];
  let path = null, x = 0, y = 0;
  for (const [, c, args] of d.matchAll(/([MLHVQZ])([^MLHVQZ]*)/g)) {
    const n = (args.match(/-?\d+/g) || []).map((v) => v / 1000);
    if (c === 'M') { out.push(path = new THREE.Shape()); [x, y] = n; path.moveTo(x, y); n.splice(0, 2); }
    if (c === 'Q') for (let i = 0; i < n.length; i += 4) { path.quadraticCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3]); x = n[i + 2]; y = n[i + 3]; }
    else if (c === 'H') { x = n[0]; path.lineTo(x, y); } else if (c === 'V') { y = n[0]; path.lineTo(x, y); }
    else for (let i = 0; i < n.length; i += 2) { x = n[i]; y = n[i + 1]; path.lineTo(x, y); }
  }
  return out;
}

// Normali morbide lungo le curve, nette sugli spigoli: niente sfaccettature sulle lettere tonde
function crease(g, limit = 0.8) {
  const p = g.getAttribute('position').array, n = new Float32Array(p.length), faces = [], at = new Map();
  for (let i = 0; i < p.length; i += 9) {
    const u = [0, 1, 2].map((k) => p[i + 3 + k] - p[i + k]), v = [0, 1, 2].map((k) => p[i + 6 + k] - p[i + k]);
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c) || 1; // c è pesata sull'area
    const f = { c, d: c.map((q) => q / l) };
    faces.push(f);
    for (let j = 0; j < 9; j += 3) {
      const key = [0, 1, 2].map((k) => Math.round(p[i + j + k] * 1e4)).join();
      if (!at.has(key)) at.set(key, []);
      at.get(key).push(f);
    }
  }
  for (let i = 0; i < p.length; i += 3) {
    const f = faces[(i / 9) | 0], sum = [0, 0, 0];
    for (const o of at.get([0, 1, 2].map((k) => Math.round(p[i + k] * 1e4)).join())) if (o.d[0] * f.d[0] + o.d[1] * f.d[1] + o.d[2] * f.d[2] > limit) for (let k = 0; k < 3; k++) sum[k] += o.c[k];
    const l = Math.hypot(...sum) || 1;
    for (let k = 0; k < 3; k++) n[i + k] = sum[k] / l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}

export class Intro {
  constructor(renderer, environment) {
    this.renderer = renderer;
    this.air = 0; // da quanto la scritta è sospesa
    this.go = false; this.time = 0; // la corsa parte solo quando tutto il resto è caricato, così niente la interrompe
    this.place = null; // funzione che restituisce { x, y, size, dot }: inizio, linea di base e corpo del nome in testata, lato di un puntino della scansione, in pixel
    this.scene = new THREE.Scene(); this.scene.environment = environment;
    const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 5, 5); this.scene.add(key);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.02, 200);
    this.word = new THREE.Group(); this.scene.add(this.word);
    this.ink = new THREE.MeshStandardMaterial({ color: 0x17332c, roughness: 0.3, metalness: 0.5 });
    // La lettera si sgretola a granelli, della misura dei puntini che ne escono
    this.melt = { value: 0 };
    this.ink.onBeforeCompile = (s) => {
      s.uniforms.melt = this.melt;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain; uniform float melt;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (melt > 0.0 && fract(sin(dot(floor(vGrain * 480.0), vec3(12.99, 78.23, 37.72))) * 43758.5) < melt) discard;');
    };
    this.build();
    renderer.compile(this.scene, this.camera);
  }

  get done() { return this.time >= BACK + GATHER + FADE; }
  get leaving() { return this.time > BOOM + HOLD + 0.25; }
  get open() { return this.time > BOOM + 0.9; } // esplosione finita
  get landed() { return this.time > BACK + GATHER; }
  skip() { this.go = true; this.time = Math.max(this.time, BOOM + MELT); }

  build() {
    const home = [], seat = [], rand = [], near = [], R = Math.random, step = 0.0075;
    for (const [c, x] of WORD) {
      const [shape, ...holes] = contours(GLYPHS[c]);
      shape.holes = holes;
      const g = new THREE.ExtrudeGeometry(shape, { depth: DEPTH - 0.024, curveSegments: 28, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelOffset: -0.012, bevelSegments: 4 });
      const m = new THREE.Mesh(crease(g.index ? g.toNonIndexed() : g), this.ink);
      m.geometry.computeBoundingBox();
      const half = m.geometry.boundingBox.max.x / 2; // ogni lettera ondeggia attorno al proprio centro
      m.geometry.translate(-half, -CAP / 2, 0.012 - DEPTH / 2);
      m.userData.x = x - WIDTH / 2 + half; this.word.add(m);
      // Puntini sparsi in modo uniforme, come sulla nuvola del volante
      const rings = [shape, ...holes].map((s) => s.getPoints(14));
      const inside = (px, py) => {
        let odd = false;
        for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          const a = r[i], b = r[j];
          if ((a.y > py) !== (b.y > py) && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) odd = !odd;
        }
        return odd;
      };
      for (let py = -0.01; py < 0.71; py += step) for (let px = 0; px < 1.13; px += step) {
        const qx = px + (R() - 0.5) * step, qy = py + (R() - 0.5) * step;
        if (inside(qx, qy)) { home.push(x + qx, qy, (R() - 0.5) * DEPTH); rand.push(R(), R(), R(), R()); if ('LT'.includes(c)) near.push(home.length - 3); }
      }
    }
    // All'esplosione si vedono solo le lettere centrali: i puntini delle altre partono da lì, così la nuvola è fitta
    for (let i = 0; i < home.length; i += 3) {
      const far = home[i] < WORD[3][1] || home[i] > WORD[6][1], j = far ? near[(R() * near.length) | 0] : i;
      const s = far ? step : 0;
      seat.push(home[j] + (R() - 0.5) * s, home[j + 1] + (R() - 0.5) * s, far ? (R() - 0.5) * DEPTH : home[j + 2]);
    }
    // Una raffica in più solo per l'esplosione: riempie lo schermo per un attimo e svanisce (posizione a -9: non torna)
    const crowd = []; // le lettere che si vedono da vicino, con il tratto centrale più fitto
    for (let i = 0; i < home.length; i += 3) if (home[i] > WORD[3][1] && home[i] < WORD[5][1] + 0.3) crowd.push(i);
    for (let n = 0; n < BURST; n++) {
      const j = crowd[(R() * crowd.length) | 0];
      home.push(-9, 0, 0); rand.push(R(), R(), R(), R());
      seat.push(home[j] + (R() - 0.5) * step, home[j + 1] + (R() - 0.5) * step, (R() - 0.5) * DEPTH);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(home, 3));
    g.setAttribute('seat', new THREE.Float32BufferAttribute(seat, 3));
    g.setAttribute('rand', new THREE.Float32BufferAttribute(rand, 4));
    this.dust = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { blow: { value: 0 }, back: { value: 0 }, clock: { value: 0 }, dist: { value: 1 }, span: { value: 1 }, px: { value: 1 }, dotSize: { value: 1 }, scan: { value: new THREE.Color().setHex(SCAN, THREE.LinearSRGBColorSpace) }, logo: { value: new THREE.Vector3(0, 0, 1) }, aim: { value: 0 }, wide: { value: new THREE.Vector2(1, 1) }, fade: { value: 1 } },
      vertexShader: `
        attribute vec4 rand; attribute vec3 seat; varying float vInk; varying float vNear;
        uniform float blow, back, clock, dist, span, px, dotSize; uniform vec3 logo; uniform vec2 wide; uniform float aim;
        vec2 spin(vec2 v, float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)) * v; }
        void main() {
          vec3 home = vec3(seat.x - ${(WIDTH / 2).toFixed(4)} - aim, seat.y - ${(CAP / 2).toFixed(4)}, seat.z);
          // Si aprono girando e ondeggiando come quelli del volante; molti superano chi guarda
          float a = rand.x * 6.2832, r = 0.15 + rand.y;
          vec3 fly = vec3(-home.x * 0.8 * rand.z + cos(a) * r * wide.x * 0.62, sin(a) * r * wide.y * 0.62, dist * (-0.25 + 1.1 * rand.w * rand.w));
          vec3 p = home + fly * blow;
          p += blow * 0.018 * span * sin(clock * vec3(0.9, 1.1, 0.8) + rand.wzy * 9.0);
          p.xy = spin(p.xy, blow * -0.9);
          // Ritorno in file: ogni riga del nome ha la sua scia, che scende a ventaglio dal logo; dentro la scia uno dietro l'altro
          float row = min(floor(position.y / ${CAP} * ${ROWS}.0), ${ROWS}.0 - 1.0), line = (row + 0.5) / ${ROWS}.0;
          float g = clamp((back - position.x / ${WIDTH} * 0.24 - rand.y * 0.26) / 0.5, 0.0, 1.0);
          if (position.x < -5.0) g = 0.0;
          float join = smoothstep(0.0, 0.55, g), run = pow(1.0 - g, 2.2);
          vec3 to = vec3(logo.xy + position.xy * logo.z, 0.0);
          float s = run * length(wide) * 0.62, turn = mix(1.4, 0.05, line); // s: strada che manca al proprio posto
          float bend = s / (s + 0.045 * length(wide));
          vec3 track = to + vec3(s * cos(turn * bend), -s * sin(turn * bend), 0.0);
          track.y += (logo.y + line * ${CAP} * logo.z - to.y) * smoothstep(0.0, 0.06, run) * 0.8;
          track.xy += (rand.zw - 0.5) * 0.016 * wide.y * run; // un po' di disordine
          p = mix(p, track, join);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          // Stesso lato in pixel dei puntini della scansione, appena più grandi se passano vicino
          gl_PointSize = max(dotSize * px * clamp(dist / max(-mv.z, 0.01), 0.85, 2.0) * mix(2.2, 1.0, smoothstep(0.0, 0.7, blow)), 1.0);
          vInk = smoothstep(0.93, 1.0, g); vNear = smoothstep(0.02, 0.1, -mv.z / dist);
          if (position.x < -5.0) vNear *= 1.0 - smoothstep(0.45, 0.93, blow);
        }`,
      fragmentShader: `
        uniform float fade; uniform vec3 scan; varying float vInk; varying float vNear;
        void main() { gl_FragColor = vec4(mix(scan, vec3(0.024, 0.137, 0.114), vInk), fade * vNear); }`,
    });
    this.dots = new THREE.Points(g, this.dust); this.dots.frustumCulled = false;
    this.scene.add(this.dots);
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const fill = (part) => WIDTH / (part * 2 * this.tan * this.camera.aspect); // distanza a cui la scritta occupa quella parte di larghezza
    this.far = fill(w < h ? 0.66 : 0.54); this.close = fill(1) * (w < h ? 0.8 : 0.66 * w / h) / WIDTH; // una lettera riempie lo schermo
  }

  frame(dt) {
    this.air += dt;
    if (this.go) this.time += dt;
    const t = this.time, u = this.dust.uniforms, boom = t - BOOM;
    // Un solo movimento continuo: parte da ferma, accelera senza mai rallentare e oltre il contatto si continua a entrare
    const c = clamp01(t / BOOM), open = Math.max(boom - HOLD, 0), zoom = Math.log(this.far / this.close);
    const speed = (zoom * (0.12 * 1.5 + 0.88 * 3.6)) / BOOM, push = boom > 0 ? 0.42 * (1 - Math.exp((-boom * speed) / 0.42)) : 0;
    const dist = this.far * Math.exp(-zoom * (0.12 * c ** 1.5 + 0.88 * c ** 3.6) - push);
    const aim = AIM * smooth((c - 0.3) / 0.55);
    // Sospesa nel vuoto: la scritta e ogni lettera galleggiano, e si raddrizzano man mano che ci si arriva addosso
    const f = this.air, loose = 1 - smooth((c - 0.25) / 0.6);
    this.word.position.set(-aim, Math.sin(f * 0.8) * 0.07 * loose, 0);
    this.word.rotation.set((-0.1 + Math.sin(f * 0.62 + 1) * 0.07) * loose, (-0.34 + Math.sin(f * 0.47) * 0.16) * loose, Math.sin(f * 0.55 + 2) * 0.02 * loose);
    this.word.children.forEach((m, i) => {
      const p = i * 1.7;
      m.position.set(m.userData.x, Math.sin(f * 1.05 + p) * 0.032 * loose, Math.sin(f * 0.8 + p * 1.6) * 0.14 * loose);
      m.rotation.set(Math.sin(f * 0.9 + p * 1.3) * 0.09 * loose, Math.sin(f * 0.7 + p) * 0.13 * loose, Math.sin(f * 0.75 + p * 0.7) * 0.03 * loose);
    });
    // Il solido svanisce mentre al suo posto restano i puntini, poi la nuvola si apre
    this.word.visible = boom < MELT; this.dots.visible = boom >= 0;
    this.melt.value = clamp01(boom / MELT);
    this.camera.position.set(0, 0, dist);
    this.camera.updateMatrixWorld();
    if (boom >= 0) {
      const px = this.renderer.getPixelRatio(), unit = (2 * this.tan * dist) / this.h, back = clamp01((t - BACK) / GATHER);
      const l = this.place?.() || { x: 20, y: 40, size: 20, dot: 0.6 };
      u.blow.value = 1 - Math.exp((-3.4 * open * open) / (open + 0.25)); u.back.value = back; u.clock.value = t; u.dist.value = dist;
      u.span.value = 2 * this.tan * dist * Math.max(this.camera.aspect, 1);
      u.aim.value = aim;
      u.wide.value.set(2 * this.tan * dist * this.camera.aspect, 2 * this.tan * dist);
      u.px.value = px;
      u.logo.value.set((l.x - this.w / 2) * unit, (this.h / 2 - l.y) * unit, l.size * unit);
      u.dotSize.value = l.dot;
      u.fade.value = clamp01(boom / 0.08) * (1 - clamp01((t - BACK - GATHER) / FADE));
    }
    this.renderer.render(this.scene, this.camera);
  }

  // Carica i puntini sulla scheda grafica prima che servano
  prime() {
    this.dots.visible = true; this.dust.uniforms.fade.value = 0;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  }
}
