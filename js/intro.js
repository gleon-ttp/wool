// Apertura: WOOLTECH in 3D, con lo stesso carattere del nome in testata. Ci si avvicina, la scritta si sbriciola
// in puntini addosso a chi guarda, compare la giostra e poi i puntini si ricompongono nel nome in alto.
import * as THREE from '../vendor/three/three.js?v=882b2683';

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
// Secondi: avvicinamento lento, rincorsa, attesa sulla giostra, ritorno dei puntini, passaggio al testo vero
const NEAR = 1.15, RUSH = 0.5, SHOW = 1.7, GATHER = 1.5, FADE = 0.3;
const BOOM = NEAR + RUSH, BACK = BOOM + SHOW;

// Contorni di Archivo (peso 700, larghezza 118%, millesimi di em) e posizione di ogni lettera, come nel CSS di .name
const GLYPHS = {
  W: 'M224 0 10 687H187L305 276Q309 264 314 245Q318 227 322 208Q326 189 329 175H335Q337 186 340 200Q343 214 346 229Q348 243 351 255Q354 268 356 276L467 687H681L793 276Q796 264 800 246Q804 228 808 209Q812 190 814 175H820Q823 186 826 199Q829 213 833 227Q836 241 839 253Q842 266 845 276L964 687H1124L910 0H713L592 432Q588 447 584 465Q579 483 576 501Q573 519 571 532H566Q564 517 559 499Q555 480 551 462Q547 445 544 432L425 0Z',
  O: 'M476 -12Q347 -12 253 29Q159 70 108 149Q57 229 57 343Q57 459 108 538Q159 617 253 658Q347 699 476 699Q607 699 701 658Q795 617 845 538Q896 459 896 343Q896 229 845 149Q795 70 701 29Q607 -12 476 -12ZM477 120Q533 120 578 134Q624 148 657 175Q690 201 708 241Q725 280 725 331V357Q725 408 708 447Q690 486 657 513Q624 539 578 553Q533 567 477 567Q421 567 375 553Q330 539 297 513Q264 486 246 447Q229 408 229 357V331Q229 280 246 241Q264 201 297 175Q330 148 375 134Q421 120 477 120Z',
  L: 'M87 0V687H254V141H666V0Z',
  T: 'M304 0V547H25V687H750V547H471V0Z',
  E: 'M88 0V687H748V554H254V415H690V284H254V133H755V0Z',
  C: 'M459 -12Q327 -12 237 28Q148 67 103 147Q57 226 57 344Q57 517 161 608Q264 699 458 699Q567 699 651 666Q734 633 782 571Q829 509 829 420H666Q666 467 639 500Q613 533 566 550Q519 567 456 567Q383 567 332 542Q281 517 255 470Q228 423 228 357V331Q228 265 255 218Q281 171 332 146Q383 120 456 120Q522 120 570 137Q618 153 644 186Q670 218 670 265H830Q830 178 783 116Q737 53 654 21Q570 -12 459 -12Z',
  H: 'M87 0V687H254V420H659V687H825V0H659V280H254V0Z',
};
const WORD = [['W', 0], ['O', 1.0807], ['O', 2.0137], ['L', 2.9467], ['T', 3.4761], ['E', 4.2321], ['C', 5.0261], ['H', 5.8911]];
const WIDTH = 6.764, CAP = 0.687, DEPTH = 0.2, ASCENT = 0.878;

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

export class Intro {
  constructor(renderer, environment) {
    this.renderer = renderer; this.time = 0;
    this.place = null; // funzione che restituisce { x, y, size }: inizio, linea di base e corpo del nome in testata, in pixel
    this.scene = new THREE.Scene(); this.scene.environment = environment;
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 5, 6); this.scene.add(key);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.02, 200);
    this.word = new THREE.Group(); this.scene.add(this.word);
    this.ink = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.34, metalness: 0.35 });
    this.build();
    renderer.compile(this.scene, this.camera);
  }

  get done() { return this.time >= BACK + GATHER + FADE; }
  get leaving() { return this.time > BOOM + 0.12; }
  get landed() { return this.time > BACK + GATHER; }
  skip() { this.time = Math.max(this.time, BOOM); }

  build() {
    const home = [], rand = [], R = Math.random, step = 0.0165;
    for (const [c, x] of WORD) {
      const [shape, ...holes] = contours(GLYPHS[c]);
      shape.holes = holes;
      const g = new THREE.ExtrudeGeometry(shape, { depth: DEPTH - 0.024, curveSegments: 14, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelOffset: -0.008, bevelSegments: 3 });
      const m = new THREE.Mesh(g, this.ink);
      m.position.set(x - WIDTH / 2, -CAP / 2, 0.012 - DEPTH / 2); this.word.add(m);
      // Puntini su una griglia fitta appena mossa: ricomposti danno lettere nette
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
        const qx = px + (R() - 0.5) * step * 0.5, qy = py + (R() - 0.5) * step * 0.5;
        if (inside(qx, qy)) { home.push(x + qx, qy, (R() - 0.5) * DEPTH); rand.push(R(), R(), R(), R()); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(home, 3));
    g.setAttribute('rand', new THREE.Float32BufferAttribute(rand, 4));
    this.dust = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      uniforms: { blow: { value: 0 }, back: { value: 0 }, clock: { value: 0 }, dist: { value: 1 }, span: { value: 1 }, px: { value: 1 }, dotSize: { value: 1 }, scale: { value: 1 }, logo: { value: new THREE.Vector3(0, 0, 1) }, fade: { value: 1 } },
      vertexShader: `
        attribute vec4 rand; varying float vGo; varying float vNear;
        uniform float blow; uniform float back, clock, dist, span, px, dotSize, scale; uniform vec3 logo;
        void main() {
          vec3 home = vec3(position.x - ${(WIDTH / 2).toFixed(4)}, position.y - ${(CAP / 2).toFixed(4)}, position.z);
          // Esplosione: verso chi guarda e verso i bordi, poi una deriva lenta
          float a = rand.x * 6.2832, r = 0.15 + rand.y;
          vec3 fly = vec3(home.x * (0.2 + 0.9 * rand.z) + cos(a) * r * span * 0.55, home.y * 1.5 + sin(a) * r * span * 0.75, dist * (0.12 + 1.15 * rand.w));
          vec3 p = home + fly * blow;
          p += blow * 0.035 * span * sin(clock * vec3(0.7, 0.9, 0.6) + rand.xyz * 12.0);
          // Ritorno: prima le lettere a sinistra, ogni puntino con il suo ritardo
          float g = clamp((back - position.x / ${WIDTH} * 0.28 - rand.y * 0.2) / 0.52, 0.0, 1.0);
          g = g * g * g * (g * (g * 6.0 - 15.0) + 10.0);
          vec3 to = vec3(logo.xy + position.xy * logo.z, 0.0);
          p.z = min(p.z, mix(1e3, dist * 0.93, step(0.0001, g)));
          p = mix(p, to, g);
          p.xy += sin(g * 3.1416) * span * 0.1 * vec2(cos(a), sin(a));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float flying = min(scale * 0.0195 * mix(1.0, 0.75, blow) / max(-mv.z, 0.01), 11.0 * px);
          float way = mix(max(flying, 2.6 * px), 2.6 * px, smoothstep(0.0, 0.5, g)); // al ritorno restano ben visibili, si stringono solo arrivando
          gl_PointSize = max(g > 0.0 ? mix(mix(flying, way, smoothstep(0.0, 0.15, g)), dotSize, smoothstep(0.8, 1.0, g)) : flying, 1.0);
          vGo = blow * (1.0 - smoothstep(0.75, 1.0, g)); vNear = smoothstep(0.02, 0.12, -mv.z / dist);
        }`,
      fragmentShader: `
        uniform float fade; varying float vGo; varying float vNear;
        void main() {
          float d = length(gl_PointCoord - 0.5), w = fwidth(d);
          // Neri come la scritta, blu dello scanner mentre volano
          vec3 c = mix(vec3(0.078, 0.082, 0.090), vec3(0.10, 0.16, 0.62), smoothstep(0.05, 0.7, vGo));
          gl_FragColor = vec4(c, (1.0 - smoothstep(0.5 - w, 0.5, d)) * fade * vNear);
        }`,
    });
    this.dots = new THREE.Points(g, this.dust); this.dots.frustumCulled = false;
    this.scene.add(this.dots);
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const fill = (part) => WIDTH / (part * 2 * this.tan * this.camera.aspect); // distanza a cui la scritta occupa quella parte di larghezza
    this.far = fill(0.5); this.mid = fill(0.86); this.close = fill(w < h ? 1.9 : 1.5);
  }

  frame(dt) {
    this.time += dt;
    const t = this.time, u = this.dust.uniforms, boom = t - BOOM;
    // Ci si avvicina piano, poi di colpo dentro la scritta
    const a = 1 - (1 - clamp01(t / NEAR)) ** 2.4, b = clamp01((t - NEAR) / RUSH), rush = b * b * b;
    const dist = 1 / ((1 / this.far) * (1 - a) + (1 / this.mid) * a + (1 / this.close - 1 / this.mid) * rush);
    this.word.rotation.set(-0.16 * (1 - a), -0.55 * (1 - a), 0);
    this.word.visible = boom < 0; this.dots.visible = boom >= 0;
    const kick = boom > 0 ? Math.max(1 - boom / 0.35, 0) * 0.006 * dist : 0;
    this.camera.position.set(Math.sin(t * 90) * kick, Math.cos(t * 75) * kick, dist);
    this.camera.updateMatrixWorld();
    if (boom >= 0) {
      const px = this.renderer.getPixelRatio(), unit = (2 * this.tan * dist) / this.h, back = clamp01((t - BACK) / GATHER);
      const l = this.place?.() || { x: 20, y: 40, size: 20 };
      u.blow.value = 1 - Math.exp((-3.6 * boom * boom) / (boom + 0.14)); u.back.value = back; u.clock.value = t; u.dist.value = dist;
      u.span.value = 2 * this.tan * dist * Math.max(this.camera.aspect, 1);
      u.scale.value = (this.h * px) / (2 * this.tan); u.px.value = px;
      u.logo.value.set((l.x - this.w / 2) * unit, (this.h / 2 - l.y) * unit, l.size * unit);
      u.dotSize.value = l.size * 0.03 * px;
      u.fade.value = 1 - clamp01((t - BACK - GATHER) / FADE);
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  }
}
