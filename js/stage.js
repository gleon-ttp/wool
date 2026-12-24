import * as THREE from '../vendor/three/three.js?v=ce1e3cb2';
import { buildMould } from './mould.js?v=ce1e3cb2';
import { OBJECTS, SCAN, SCAN_SPAN } from './objects.js?v=ce1e3cb2';
import { occlude, apart } from './shade.js?v=ce1e3cb2';

const SEAMS = [54, 84, 96, 126, 207, 333].map((d) => (d * Math.PI) / 180);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (a, b, v) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

function studio(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x4d4f54);
  const light = (w, h, x, y, z, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  light(9, 3, 0, 8, 4, 20);
  light(2, 8, -9, 2, 4, 13);
  light(1.4, 7, 9, 1, 3, 9);
  light(7, 1.2, 0, 3, -9, 12);
  light(12, 12, 0, -9, 0, 0.12);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return tex;
}

function analysis(fragment) {
  return new THREE.ShaderMaterial({
    clipping: true,
    vertexShader: `
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vO; varying vec3 vP;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vO = normal; vP = mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `
      #include <clipping_planes_pars_fragment>
      varying vec3 vN; varying vec3 vO; varying vec3 vP;
      void main() {
        #include <clipping_planes_fragment>
        vec3 n = normalize(vN); vec3 v = normalize(-vP);
        float lit = 0.62 + 0.38 * max(dot(n, normalize(vec3(-0.3, 0.7, 0.65))), 0.0);
        ${fragment}
        #include <colorspace_fragment>
      }`,
  });
}

const zebra = () => analysis(`
  vec3 r = reflect(-v, n);
  float s = (atan(r.y, r.z + 1.6) + r.x * 0.12) * 6.0;
  float w = fwidth(s);
  float band = smoothstep(0.0, w * 1.5 + 0.001, abs(fract(s) - 0.5) * 2.0 - 0.5);
  gl_FragColor = vec4(mix(vec3(0.012), vec3(0.88), band), 1.0);`);

// Angolo di sformo rispetto alla direzione di apertura (asse Z del pezzo).
const draft = (axis) => analysis(`
  float deg = degrees(asin(clamp(abs(normalize(vO).${axis}), 0.0, 1.0)));
  vec3 c = deg < 1.0 ? vec3(0.78, 0.035, 0.05) : deg < 5.0 ? vec3(0.42, 0.42, 0.44) : (vO.${axis} > 0.0 ? vec3(0.93, 0.62, 0.12) : vec3(0.1, 0.27, 0.86));
  gl_FragColor = vec4(c * lit, 1.0);`);

function grain(material, scale, amount) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vObj; uniform mat3 normalMatrix;
      float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 p = vObj * ${scale.toFixed(1)}; float e = .35, c = n3(p);
        float fade = 1. - smoothstep(.25, .9, length(fwidth(p)));
        vec3 g = vec3(n3(p+vec3(e,0,0))-c, n3(p+vec3(0,e,0))-c, n3(p+vec3(0,0,e))-c);
        normal = normalize(normal - normalMatrix * g * ${amount.toFixed(2)} * fade); }`);
  };
  return material;
}

function geometry(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  if (m.shade) g.setAttribute('shade', new THREE.BufferAttribute(m.shade, 2));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere();
  return g;
}

// Nuvola di punti sparsa che si ricompone: join va da 0 (dispersa) a 1 (forma del volante).
function scatteredPoints(material, uniforms) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 fly; uniform float join; uniform float clock;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      float away = 1.0 - smoothstep(0.0, 1.0, clamp((join - fly.w * 0.25) / 0.75, 0.0, 1.0));
      float turnBy = away * -3.4;
      transformed += fly.xyz * away;
      transformed += away * 0.09 * sin(clock * vec3(0.9, 1.1, 0.8) + fly.wzy * 9.0);
      transformed.xy = mat2(cos(turnBy), sin(turnBy), -sin(turnBy), cos(turnBy)) * transformed.xy;`);
  };
  return material;
}

// Scritta con bordo netto a qualsiasi ingrandimento
function crispText(material) {
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      float ink = texture2D(map, vMapUv).a, soft = max(fwidth(ink) * 0.75, 0.004);
      diffuseColor.a *= smoothstep(0.5 - soft, 0.5 + soft, ink);`);
  };
  return material;
}

const QZ = (a) => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a);
const turnOf = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Punti distribuiti in modo uniforme sulla superficie, qualunque sia la finezza della mesh
function scatter({ position: p, index }, count) {
  const areas = new Float32Array(index.length / 3), out = new Float32Array(count * 3);
  let sum = 0;
  const at = (i, k) => p[index[i] * 3 + k];
  for (let i = 0; i < areas.length; i++) {
    const t = i * 3, u = [0, 1, 2].map((k) => at(t + 1, k) - at(t, k)), v = [0, 1, 2].map((k) => at(t + 2, k) - at(t, k));
    areas[i] = sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  }
  for (let n = 0, i = 0; n < count; n++) {
    const want = ((n + Math.random()) / count) * sum;
    while (i < areas.length - 1 && areas[i] < want) i++;
    let a = Math.random(), b = Math.random();
    if (a + b > 1) { a = 1 - a; b = 1 - b; }
    for (let k = 0; k < 3; k++) out[n * 3 + k] = at(i * 3, k) * (1 - a - b) + at(i * 3 + 1, k) * a + at(i * 3 + 2, k) * b + (Math.random() - 0.5) * 0.012;
  }
  return out;
}

// Un oggetto della scelta, con i suoi livelli
class Model {
  constructor(id) {
    this.id = id; this.def = OBJECTS[id];
    this.turn = new THREE.Group(); // rotazione complessiva
    this.body = new THREE.Group(); this.turn.add(this.body);
    this.groups = {}; // un gruppo per pezzo, così l'esploso muove tutti i livelli insieme
    for (const n in this.def.parts) { this.groups[n] = new THREE.Group(); this.body.add(this.groups[n]); }
    this.layers = { solid: [], caps: [], wire: [], wireCaps: [], points: [] };
    this.skin = {}; this.parts = {}; this.mould = null;
    this.ghost = new THREE.Group(); this.ghost.scale.z = -1; this.ghost.position.z = -4.0; this.ghost.visible = false;
    this.yaw = -0.5; this.size = 0; this.turn.scale.setScalar(0.0001);
  }
  get ready() { return Object.keys(this.skin).length === Object.keys(this.def.parts).length; }
}

export class Stage {
  constructor(canvas, { small, reduced, pc }) {
    this.canvas = canvas; this.small = small; this.reduced = reduced; this.pc = pc;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.localClippingEnabled = true;
    this.timer = pc ? r.getContext().getExtension('EXT_disjoint_timer_query_webgl2') : null; this.load = null;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    this.scene = new THREE.Scene();
    this.scene.environment = studio(r);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(-3, 5, 6); this.scene.add(key);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 80);

    // turn = user * base: user è la rotazione data dal dito, base la posa della sezione
    this.user = new THREE.Quaternion();
    this.pose = V(0, 0, 0);
    this.base = new THREE.Quaternion();
    this.spin = V(0, 0, 0); // inerzia, in radianti al secondo
    this.goal = null;       // orientamento da raggiungere, oppure 'home'
    this.ray = new THREE.Raycaster();
    this.view = { stage: 'hero', t: 0, mode: 'shaded', section: 0, explode: 0, zoom: 1, shift: [0, 0], fit: 1 };
    this.now = { dist: 14, ox: 0, oy: 0, explode: 0, mould: 0, front: 0, back: 0, part: 0, eject: 0, wall: 1, solid: 1 };
    this.planes = {}; // un piano di taglio per livello
    for (const n of ['solid', 'points', 'wire']) this.planes[n] = new THREE.Plane(V(0, 1, 0), 99);
    this.touched = false; this.time = 0; this.fresh = true;
    this.rest = 0; this.pace = 16; this.count = 0; this.quality = 1; this.idle = 16; this.slow = 0;
    this.fly = { join: { value: 1 }, clock: { value: 0 } };
    this.size = V(1, 1, 0);
    this.build();
  }

  build() {
    const a = [this.planes.solid], b = [this.planes.points], c = [this.planes.wire];
    const std = (o) => new THREE.MeshStandardMaterial({ clippingPlanes: a, alphaHash: true, ...o });
    this.mats = {
      rim: grain(std({ color: 0x2b2c30, roughness: 0.4 }), 150, 0.22),
      plate: std({ color: 0x3b3c40, roughness: 0.38, metalness: 0.45 }),
      pad: grain(std({ color: 0x17181a, roughness: 0.5 }), 170, 0.16),
      metal: std({ color: 0xc3c7cc, roughness: 0.24, metalness: 0.92 }),
      chrome: std({ color: 0xe6e9ec, roughness: 0.12, metalness: 1 }),
      foam: grain(std({ color: 0xd3c18f, roughness: 0.9, envMapIntensity: 0.62 }), 46, 0.3),
      foamDark: grain(std({ color: 0xc6b382, roughness: 0.9, envMapIntensity: 0.62 }), 46, 0.3),
      cap: new THREE.MeshBasicMaterial({ color: SCAN, side: THREE.BackSide, clippingPlanes: a, toneMapped: false }),
      zebra: zebra(), draft: draft('z'), draftY: draft('y'),
      wire: new THREE.LineBasicMaterial({ color: SCAN, transparent: true, opacity: 0.75, toneMapped: false }),
      hidden: new THREE.MeshBasicMaterial({ color: 0xb5e6cb, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2, toneMapped: false }),
      points: scatteredPoints(new THREE.PointsMaterial({ color: SCAN, size: this.small ? 0.024 : 0.018, transparent: true, clippingPlanes: b, toneMapped: false }), this.fly),
      wireCap: new THREE.MeshBasicMaterial({ color: 0x8f8bf5, side: THREE.BackSide, clippingPlanes: c, toneMapped: false }),
      ghost: new THREE.MeshStandardMaterial({ color: 0x86c9a6, roughness: 1, envMapIntensity: 0.5 }),
      thread: std({ color: 0xc4c7cd, roughness: 0.8 }),
      name: crispText(new THREE.MeshBasicMaterial({ color: 0xb4beff, transparent: true, clippingPlanes: a, toneMapped: false })),
    };
    for (const n of ['rim', 'plate', 'pad', 'metal', 'foam', 'foamDark']) occlude(this.mats[n], n);
    this.mats.zebra.clippingPlanes = this.mats.draft.clippingPlanes = this.mats.draftY.clippingPlanes = a;
    this.mats.wire.clippingPlanes = this.mats.hidden.clippingPlanes = c;

    this.models = {};
    this.wall();
    for (const id in OBJECTS) {
      const m = this.models[id] = new Model(id);
      this.scene.add(m.turn); this.wallGroup.add(m.ghost);
    }
    this.use(Object.keys(OBJECTS)[0]);
    this.wordmark();
  }

  // L'oggetto su cui agiscono rotazione, tagli e animazioni
  use(id) { this.model = this.models[id]; this.turn = this.model.turn; }

  select(id) {
    this.use(id);
    const m = this.model;
    this.pose.set(m.turn.rotation.x, m.turn.rotation.y, m.turn.rotation.z);
    this.user.identity(); this.spin.set(0, 0, 0); this.goal = null; this.touched = false;
    this.view.stage = 'hero';
    if (this.pc) return; // la definizione trovata durante la scelta resta quella giusta
    Object.assign(this, { quality: 1, pace: 16, idle: 16, count: 0, slow: 0, trial: null });
    this.sharp = Math.min(Math.max(devicePixelRatio, 2), 3);
  }

  // Cuciture lungo le giunzioni del rivestimento
  addStitches(g) {
    const ray = new THREE.Raycaster(), probe = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const spots = [], per = 30, all = g.index.array, p = g.getAttribute('position').array;
    for (const a of SEAMS) {
     // Si cercano solo i triangoli vicini alla giunzione: su tutta la corona il calcolo bloccherebbe l'animazione
     const c = Math.cos(a), s = Math.sin(a), near = [];
     for (let i = 0; i < all.length; i += 3) { const j = all[i] * 3; if (Math.abs(p[j + 1] * c - p[j] * s) < 0.12 && p[j] * c + p[j + 1] * s > 0) near.push(all[i], all[i + 1], all[i + 2]); }
     probe.geometry = new THREE.BufferGeometry().setAttribute('position', g.getAttribute('position')).setIndex(near);
     for (let i = 0; i < per; i++) {
      const f = (i / per) * Math.PI * 2, out = V(c, s, 0);
      const dir = out.clone().multiplyScalar(Math.cos(f)).add(V(0, 0, Math.sin(f)));
      ray.set(out.clone().multiplyScalar(1.69), dir); ray.far = 0.6;
      const hit = ray.intersectObject(probe)[0];
      if (hit) spots.push([hit.point, dir, V(-Math.sin(a), Math.cos(a), 0)]);
     }
    }
    const im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.006, 0.026, 3, 6), this.mats.thread, spots.length);
    const m = new THREE.Matrix4(), x = V();
    spots.forEach(([p, up, along], i) => {
      x.crossVectors(along, up);
      m.makeBasis(x.clone().multiplyScalar(-1), along, up).setPosition(p); // punti di traverso alla giunzione
      im.setMatrixAt(i, m);
    });
    const M = this.models.sportivo;
    M.groups.rim.add(im); M.layers.solid.push(im);
  }

  // Nome sulla cover, scritto con il carattere del sito.
  async wordmark() {
    await document.fonts.load('700 100px Archivo').catch(() => {});
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 320;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.font = '700 256px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('WOOLTECH', 1024, 168, 2000);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.mats.name.map = tex;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.122), this.mats.name);
    m.position.set(0, 0.17, 0.053);
    const M = this.models.sportivo;
    M.groups.pad.add(m); M.layers.solid.push(m);
  }

  wall() {
    const pts = [], z = -2.4, n = 9, s = 2.3;
    for (let i = -n; i <= n; i++) pts.push(i * s, -n * s, z, i * s, n * s, z, -n * s, i * s, z, n * s, i * s, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2f7d5c, transparent: true, opacity: 0.45 }));
    this.wallGroup = new THREE.Group();
    this.wallGroup.add(this.grid);
    this.scene.add(this.wallGroup);
  }

  listen(source) {
    return new Promise((_, reject) => {
      source.onerror = reject;
      this.inbox = source.queue.splice(0);
      source.onmesh = (m) => this.inbox.push(m);
      if (source.error) reject(source.error);
    });
  }

  // Le mesh pronte entrano in scena una per fotogramma, quando lo decide chi chiama: tutte insieme si vedrebbe uno scatto
  digest() { if (this.inbox?.length) this.receive(this.inbox.shift()); }

  // Prepara i materiali su un pezzo minuscolo, prima che si vedano: compilarli al volo farebbe uno scatto.
  // Il browser li compila in parallelo, senza bloccare la pagina. 'more': tutto quello che si incontra scorrendo.
  async prepare(more) {
    const g = geometry({ position: new Float32Array([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), shade: new Float32Array([1, 1, 1, 1, 1, 1]), index: new Uint32Array([0, 1, 2]) });
    g.setAttribute('fly', new THREE.BufferAttribute(new Float32Array(12), 4));
    const bare = g.clone().deleteAttribute('normal'); // linee e puntini non hanno normali: è un programma diverso
    const m = this.mats, mesh = (n) => new THREE.Mesh(g, m[n]), set = new THREE.Group();
    if (more) {
      set.add(mesh('ghost'));
      for (const id in this.models) {
        const M = this.models[id];
        if (!M.mould) { M.mould = buildMould(M.def.mould); M.mould.front.visible = M.mould.back.visible = false; M.turn.add(M.mould.front, M.mould.back); }
        for (const k in M.mould.mats) set.add(k === 'edge' ? new THREE.LineSegments(bare, M.mould.mats[k]) : new THREE.Mesh(g, M.mould.mats[k]));
      }
      set.add(new THREE.Points(bare, m.points), new THREE.LineSegments(bare, m.wire), ...['hidden', 'cap', 'wireCap', 'zebra', 'draft'].map(mesh));
    } else {
      set.add(new THREE.LineSegments(bare, this.grid.material));
      set.add(...[...new Set(Object.values(OBJECTS).flatMap((o) => Object.values(o.parts).map((d) => d.mat)))].map(mesh), mesh('chrome'), new THREE.InstancedMesh(g, m.thread, 1));
    }
    await Promise.race([this.renderer.compileAsync(set, this.camera, this.scene), new Promise((ok) => setTimeout(ok, 4000))]);
  }

  // Disegna un oggetto in un solo pixel, per averlo già sulla scheda grafica quando compare
  warm(id) {
    const r = this.renderer;
    this.models[id].warm = true;
    for (const k in this.models) {
      const m = this.models[k];
      m.turn.visible = k === id; m.turn.scale.setScalar(1); m.ghost.visible = false;
      for (const l in m.layers) for (const o of m.layers[l]) o.visible = l === 'solid';
      if (m.mould) m.mould.front.visible = m.mould.back.visible = false;
    }
    this.camera.position.set(0, 0, 15); this.camera.clearViewOffset();
    r.setScissorTest(true); r.setScissor(0, 0, 1, 1);
    r.render(this.scene, this.camera);
    r.setScissorTest(false);
  }

  receive(m) {
    const M = this.models[m.id], group = M.groups[m.part], def = M.def.parts[m.part];
    const add = (obj, layer) => { group.add(obj); M.layers[layer].push(obj); };
    if (m.kind === 'mould') {
      const old = M.parts[m.part];
      if (old?.userData.final) return;
      if (!M.mould) { M.mould = buildMould(M.def.mould); M.turn.add(M.mould.front, M.mould.back); }
      const mesh = new THREE.Mesh(geometry(m), M.mould.mats.steel);
      mesh.userData.final = m.final;
      mesh.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(m.edges, 3)), M.mould.mats.edge));
      if (old) { old.removeFromParent(); old.geometry.dispose(); old.children[0].geometry.dispose(); }
      M.parts[m.part] = mesh; M.mould[m.part === 'mouldBack' ? 'back' : 'front'].add(mesh);
    } else if (m.kind === 'wire') {
      const solid = geometry(m), lines = new THREE.BufferGeometry();
      lines.setAttribute('position', solid.getAttribute('position'));
      lines.setIndex(new THREE.BufferAttribute(m.wire, 1));
      add(new THREE.LineSegments(lines, this.mats.wire), 'wire');
      add(new THREE.Mesh(solid, this.mats.hidden), 'wire');
      add(new THREE.Mesh(solid, this.mats.wireCap), 'wireCaps');
    } else if (M.skin[m.part]) {
      // La mesh fine prende il posto della bozza
      if (m.kind !== 'fine') return;
      const g = geometry(m), old = M.skin[m.part][0].geometry;
      for (const o of M.skin[m.part]) o.geometry = g;
      old.dispose();
    } else {
      const g = geometry(m), mesh = new THREE.Mesh(g, this.mats[def.mat]), cap = new THREE.Mesh(g, this.mats.cap), ghost = new THREE.Mesh(g, this.mats.ghost);
      mesh.userData = { mat: def.mat, draft: def.axis === 'y' ? 'draftY' : 'draft' };
      add(mesh, 'solid'); add(cap, 'caps'); M.ghost.add(ghost);
      M.skin[m.part] = [mesh, cap, ghost];
      const cloud = new THREE.BufferGeometry(), keep = scatter(m, def.points);
      cloud.setAttribute('position', new THREE.BufferAttribute(keep, 3));
      const fly = new Float32Array((keep.length / 3) * 4);
      for (let i = 0, j = 0; i < keep.length; i += 3, j += 4) {
        // Verso l'esterno rispetto al centro, con una parte casuale su tutti gli assi
        const l = Math.hypot(keep[i], keep[i + 1]) || 1, far = 0.25 + 1.5 * Math.random() ** 2;
        const r = () => (Math.random() - 0.5) * 1.5;
        fly.set([(keep[i] / l) * far + r(), (keep[i + 1] / l) * far + r(), r() * 2.4, Math.random()], j);
      }
      cloud.setAttribute('fly', new THREE.BufferAttribute(fly, 4));
      const points = new THREE.Points(cloud, this.mats.points);
      points.frustumCulled = false;
      add(points, 'points');
      if (m.part === 'rim') this.addStitches(g);
      if (m.part === 'hub') { // anello cromato sul mozzo
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.478, 0.016, 12, 96), this.mats.chrome);
        band.position.z = 0.232; add(band, 'solid');
      }
    }
  }

  resize(w, h) {
    this.size.set(w, h, 0);
    this.ratio = Math.min(Math.max(devicePixelRatio, 1.5), 2.5); // in movimento
    this.sharp = Math.min(Math.max(devicePixelRatio, 2), 3); // a scena ferma, anche oltre i pixel dello schermo
    if (this.pc) {
      const cap = (mpx) => Math.sqrt((mpx * 1e6) / Math.max(w * h, 1)), own = Math.min(devicePixelRatio, 2);
      this.sharp = Math.max(own, Math.min(Math.max(devicePixelRatio, 2), cap(9))); // da fermo
      this.least = Math.min(Math.max(own, 1.5), this.sharp);
      this.ratio = Math.max(Math.min(Math.max(own, 1.5), cap(5)), 1); // in movimento
      this.floor = Math.min(Math.max(Math.min(own, cap(4)), 1) / this.ratio, 1);
      this.quality = Math.max(this.quality, this.floor);
    }
    this.renderer.setPixelRatio(this.ratio * (this.pc ? this.quality : 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Raggio su cui si misurano i gesti: a schermo è lo stesso per tutti gli oggetti, così girano allo stesso modo
  reach() { return 1.72 / (this.view.stage === 'mould' ? this.model.def.mould.span ? 9.8 / this.model.def.mould.span : 1 : this.model.def.fit); }

  // Lato in pixel CSS di un puntino della scansione (come lo calcola PointsMaterial), per usare gli stessi nell'apertura
  dotPixels(fit, shift) {
    const [w, h] = [this.size.x, this.size.y], room = Math.min(1, (w / h) * (1 - Math.abs(shift) * 1.1));
    const dist = SCAN_SPAN / fit / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * room);
    return (this.mats.points.size * h * 0.5) / dist;
  }

  // Punto toccato, letto sul piano del volante com'era all'inizio del gesto:
  // distanza dal centro (1 = corona) e angolo. Se è quasi di taglio si usa il cerchio visto sullo schermo.
  polar(x, y, frame) {
    const axis = V(0, 0, 1).applyQuaternion(frame), side = Math.sign(axis.z) || 1;
    this.ray.setFromCamera({ x: (x / this.size.x) * 2 - 1, y: 1 - (y / this.size.y) * 2 }, this.camera);
    const { origin: o, direction: d } = this.ray.ray, slope = d.dot(axis), flat = Math.abs(slope) > 0.35;
    const p = d.clone().multiplyScalar(flat ? -o.dot(axis) / slope : -o.z / d.z).add(o);
    if (flat) p.applyQuaternion(frame.clone().invert());
    return { rho: Math.hypot(p.x, p.y) / this.reach(), angle: Math.atan2(p.y, p.x) * (flat ? 1 : side) };
  }

  grab(x, y) {
    this.spin.set(0, 0, 0); this.goal = null;
    const frame = this.turn.quaternion.clone();
    this.hold = { x, y, frame, mark: [x, y], heading: null, bend: 0, swept: 0, path: 0, steer: false, off: null, last: this.polar(x, y, frame) };
  }

  // Strisciando il volante segue il dito in ogni direzione, senza limiti.
  // Solo se il dito disegna davvero un arco attorno al centro, il volante sterza.
  drag(x, y, ms) {
    const g = this.hold;
    if (!g) return;
    this.touched = true;
    const dx = x - g.x, dy = y - g.y, now = this.polar(x, y, g.frame);
    // Vicino al centro l'angolo salta: lì conta poco
    const turned = turnOf(now.angle - g.last.angle) * Math.min(Math.max((Math.min(now.rho, g.last.rho) - 0.1) / 0.25, 0), 1);
    g.x = x; g.y = y; g.last = now; g.path += Math.hypot(dx, dy); g.swept += turned;
    const radius = Math.max(60, (this.reach() * this.size.y) / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.now.dist));
    const mx = x - g.mark[0], my = y - g.mark[1];
    if (Math.hypot(mx, my) > 10) {
      const h = Math.atan2(-my, mx);
      if (g.heading !== null) g.bend += turnOf(h - g.heading);
      g.heading = h; g.mark = [x, y];
    }
    const side = V(0, 0, 1).applyQuaternion(g.frame).z < 0 ? -1 : 1;
    const match = (g.bend * side) / (g.swept || 1); // in un cerchio attorno al centro il dito curva quanto l'angolo percorso
    if (!g.steer && this.view.stage !== 'mould' && g.path < radius * 2 && Math.abs(g.bend) > 0.5 && Math.abs(g.swept) > 0.5 && match > 0.5 && match < 1.9) {
      g.steer = true;
      g.off = g.frame.clone().multiply(QZ(g.swept)).invert().multiply(this.turn.quaternion); // inclinazione presa nel frattempo, da riassorbire
      this.spin.set(0, 0, 0);
    }
    // Lo stampo è molto più grande del volante: gira poco, e solo di lato, così scorrendo resta fermo
    const mould = this.view.stage === 'mould';
    const k = (mould ? 0.4 : 1.3) / radius;
    const move = g.steer ? V(0, 0, turned) : V(mould ? 0 : dy * k, dx * k, 0);
    if (!g.steer) this.rotate(move);
    this.spin.lerp(move.multiplyScalar(1000 / Math.max(ms, 8)).clampLength(0, 4.5), Math.min(1, ms / 50));
  }

  // x e y ruotano rispetto allo schermo, z attorno all'asse del volante
  rotate(d) {
    const a = Math.hypot(d.x, d.y);
    if (a) this.user.premultiply(new THREE.Quaternion().setFromAxisAngle(V(d.x / a, d.y / a, 0), a));
    if (d.z) this.user.multiply(this.base).multiply(QZ(d.z)).multiply(this.base.clone().invert());
    this.user.normalize();
  }

  // Durante il movimento, se il dispositivo fatica, cala la risoluzione; da fermo torna piena.
  adapt(ms, moving) {
    if (this.pc) return this.tune(ms, moving);
    this.rest = moving ? 0 : this.rest + ms;
    if (moving && ms < 200) {
      this.pace += (ms - this.pace) * 0.12;
      this.count++;
      if (this.trial && this.count > 24) {
        // Se abbassare la definizione non ha dato fluidità (per esempio a 30 fps in risparmio energetico), torna piena e resta così
        if (this.pace > this.trial * 0.9) { this.quality = 1; this.locked = true; }
        this.trial = null; this.count = 0;
      } else if (!this.trial && !this.locked && this.count > 20 && this.pace > 21 && this.quality > 0.8) { this.trial = this.pace; this.quality -= 0.125; this.count = 0; }
    }
    // Se anche a scena ferma i fotogrammi arrivano lenti, la definizione massima scende un poco
    if (!moving && this.rest > 400 && ms < 200) {
      this.idle += (ms - this.idle) * 0.1;
      if (++this.slow > 20 && this.idle > 26 && !this.locked && this.sharp > this.ratio) { this.sharp = Math.max(this.ratio, this.sharp - 0.5); this.slow = 0; this.idle = 16; }
    }
    const want = this.rest > 180 ? this.sharp : Math.max(this.ratio * this.quality, 1);
    if (Math.abs(want - this.renderer.getPixelRatio()) > 0.01) this.renderer.setPixelRatio(want);
  }

  // Computer: da fermo si vede sempre alla massima definizione; in movimento si alleggerisce solo se la scheda grafica
  // davvero non sta al passo, e mai sotto i pixel dello schermo. 'load' sono i millisecondi della scheda grafica, se il browser li dice.
  tune(ms, moving) {
    this.rest = moving ? 0 : this.rest + ms;
    const still = this.rest > 220, pixel = this.renderer.getPixelRatio();
    this.pace += (Math.min(ms, 250) - this.pace) * 0.12;
    this.count++;
    const busy = this.load === null || this.load > 9; // fotogrammi lenti con la scheda grafica scarica: la definizione non c'entra
    if (still) {
      // Scende poco, quanto basta per restare fluida: da fermi conta di più la nitidezza
      if (this.count > 30 && this.pace > 22 && busy && this.sharp > this.least) { this.sharp = Math.max(this.sharp * 0.87, this.least); this.count = 0; }
    } else if (this.count > 16 && !this.locked) {
      if (this.pace > 20 && busy && this.quality > this.floor) {
        this.trial ??= this.pace; this.fell = true;
        this.quality = Math.max(this.quality * 0.87, this.floor); this.count = 0;
      } else if (this.quality === this.floor && this.trial && this.count > 40 && this.load === null) {
        if (this.pace > this.trial * 0.88) { this.quality = 1; this.locked = true; } // non è servito a niente: meglio vederci bene
        this.trial = null;
      } else if (this.quality < 1 && this.count > 90 && this.pace < 17.5 && (this.load === null ? (this.tries = (this.tries || 0) + 1) < 4 : this.load < 6)) { this.quality = Math.min(this.quality / 0.87, 1); this.count = 0; }
    }
    const want = still ? this.sharp : Math.min(this.ratio * this.quality, this.sharp);
    if (Math.abs(want - pixel) > 0.01) { this.renderer.setPixelRatio(want); this.pace = 17; this.count = 0; this.load = this.load && (this.load * want * want) / (pixel * pixel); }
  }

  // Disegna, misurando ogni tanto quanto ci mette la scheda grafica
  draw() {
    const r = this.renderer, x = this.timer;
    if (!x) { r.render(this.scene, this.camera); return; }
    const gl = r.getContext();
    if (this.query && gl.getQueryParameter(this.query.q, gl.QUERY_RESULT_AVAILABLE)) {
      const t = gl.getQueryParameter(this.query.q, gl.QUERY_RESULT) / 1e6;
      if (!gl.getParameter(x.GPU_DISJOINT_EXT) && this.query.at === r.getPixelRatio() && t > 0) this.load = this.load === null ? t : this.load + (t - this.load) * 0.3;
      gl.deleteQuery(this.query.q); this.query = null;
    }
    const q = this.query ? null : gl.createQuery();
    if (q) gl.beginQuery(x.TIME_ELAPSED_EXT, q);
    r.render(this.scene, this.camera);
    if (q) { gl.endQuery(x.TIME_ELAPSED_EXT); this.query = { q, at: r.getPixelRatio() }; }
  }

  look(name) {
    const px = this.model.def.tilt[0], [x, y] = { fronte: [px * 0.3, 0], retro: [0, Math.PI], lato: [0, -Math.PI / 2], tre: [-0.3 + px * 1.4, -0.62] }[name];
    this.goal = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, 0));
    this.spin.set(0, 0, 0); this.touched = true;
  }

  home() { this.goal = 'home'; this.spin.set(0, 0, 0); }

  // Sposta il piano di taglio dalle coordinate del pezzo a quelle della scena.
  cut(plane, nx, ny, nz, c) { plane.normal.set(nx, ny, nz); plane.constant = c; plane.applyMatrix4(this.turn.matrixWorld); }

  frame(dt, dragging) {
    const v = this.view, n = this.now, still = this.reduced;
    this.time += dt;
    const k = still || this.fresh ? 1e4 : 5; // al primo fotogramma si parte già in posizione
    const { stage, t } = v, M = this.model, def = M.def, groups = M.groups;
    this.arrange(dt, k);
    if (stage === 'choose') return;

    const [px, py, pz] = def.tilt;
    const pose = {
      hero: [-0.16 + px, -0.5 + py, -0.05 + pz], scan: [-0.12 + px, 0.42 - t * 0.5, pz * 0.4], explode: [-0.28 + px, -0.75 - t * 0.35, 0],
      mould: [0.32, -0.98 + t * 0.04, 0], inspect: [-0.3 + px, -0.62, pz],
    }[stage];
    const own = def.pose?.[stage];
    if (own) pose.splice(0, 3, own[0], own[1] - t * (own[3] || 0), own[2]);
    const sway = still || this.touched ? 0 : Math.sin(this.time * 0.5) * 0.09;
    // Finché il volante intero sta svanendo o ricomparendo, posa e inquadratura restano quelle dell'apertura
    const leaving = stage === 'scan' && t < 0.54 && n.solid > 0.04 && !still;
    if (!leaving) this.pose.lerp(V(pose[0], pose[1] + sway, pose[2]), 1 - Math.exp(-(k > 5 ? k : 4) * dt));
    this.base.setFromEuler(new THREE.Euler(this.pose.x, this.pose.y, this.pose.z));

    const g = this.hold;
    if (g && g.steer) {
      g.off.slerp(new THREE.Quaternion(), 1 - Math.exp(-14 * dt));
      this.user.copy(g.frame).multiply(QZ(g.swept)).multiply(g.off).multiply(this.base.clone().invert()).normalize();
    } else if (this.goal) {
      const to = this.goal === 'home' ? new THREE.Quaternion() : this.goal.clone().multiply(this.base.clone().invert());
      this.user.slerp(to, 1 - Math.exp(-k * 1.6 * dt));
      if (this.user.angleTo(to) < 0.002) { this.user.copy(to); this.goal = null; }
    }
    if (!dragging) {
      if (this.spin.lengthSq() > 0.0004 && !still) {
        this.rotate(this.spin.clone().multiplyScalar(dt));
        this.spin.multiplyScalar(Math.exp(-5 * dt));
      }
      if (stage !== 'inspect' && stage !== 'hero') this.user.slerp(new THREE.Quaternion(), 1 - Math.exp(-2.5 * dt));
    }

    this.turn.quaternion.copy(this.user).multiply(this.base);
    this.turn.updateMatrixWorld(true);

    // Inquadratura
    const [w, h] = [this.size.x, this.size.y];
    const span = { hero: 4.15, scan: SCAN_SPAN, explode: 5, mould: def.mould.span || 9.8, inspect: 4.9 }[stage] / v.fit / (stage === 'mould' ? 1 : def.fit);
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const room = Math.min(1, (w / h) * (1 - Math.abs(v.shift[0]) * 1.1));
    const dist = (span / (2 * tan * room)) / v.zoom;
    if (!leaving) {
      n.dist = damp(n.dist, dist, k, dt);
      n.ox = damp(n.ox, v.shift[0] * w, k, dt); n.oy = damp(n.oy, v.shift[1] * h, k, dt);
    }
    this.camera.position.set(0, 0, n.dist);
    this.camera.setViewOffset(w, h, -n.ox, -n.oy, w, h);

    // Esploso
    const ex = stage === 'explode' ? ease(0.05, 0.45, t) : stage === 'inspect' ? v.explode : 0;
    n.explode = damp(n.explode, ex, k * 1.3, dt);
    // Stampo: si chiude sul pezzo, si riapre con il pezzo nel lato mobile, poi gli estrattori lo spingono fuori
    const mould = M.mould, whole = !!(M.parts.mouldBack && M.parts.mouldFront), on = stage === 'mould' && whole;
    const shut = 1 - ease(0, 0.3, t), open = ease(0.36, 0.64, t), push = ease(0.67, 0.79, t), out = ease(0.8, 0.93, t);
    const go = (name, to) => { n[name] = damp(n[name], to, k * 0.8, dt); };
    n.mould = damp(n.mould, on ? 1 : 0, k, dt);
    go('front', on ? 2.5 * shut + 2.95 * open : 3); go('back', on ? -1.5 * (shut + open) : -2);
    go('eject', on ? 0.42 * push * (1 - out) : 0);
    go('part', on ? -1.5 * open + 0.42 * push + 0.55 * out : 0);
    if (mould) {
      mould.front.visible = mould.back.visible = n.mould > 0.02 && whole;
      mould.front.position.z = n.front + (1 - n.mould) * 9; mould.back.position.z = n.back - (1 - n.mould) * 9;
      mould.ejector.position.z = n.eject;
    }
    apart.value = Math.min(n.explode * 2, 1);
    M.body.position.y = (def.rise || 0) * (1 - n.mould) + (def.mould.up || 0) * n.mould;
    M.body.position.z = def.lift * (1 - n.mould) + n.part;
    for (const p in groups) {
      groups[p].position.fromArray(def.parts[p].move).multiplyScalar(n.explode);
      const lay = def.parts[p].lay; // la seduta si corica per entrare nello stampo
      if (lay) {
        const a = (Math.PI / 2 - lay.lean) * n.mould, [, y, z] = lay.from, c = Math.cos(a), s = Math.sin(a);
        groups[p].rotation.x = a;
        groups[p].position.y += y + (lay.at[1] - def.mould.up - y) * n.mould - (y * c - z * s);
        groups[p].position.z += z + (lay.at[2] - z) * n.mould - (y * s + z * c);
      }
    }

    // Quanto si vede il volante intero nel passaggio con i puntini sparsi.
    // Nel resto della scansione è zero, così risalendo non ricompare mai.
    if (stage === 'hero') n.solid = damp(n.solid, n.solid > 0.3 || Math.abs(n.dist / dist - 1) < 0.02 ? 1 : 0, k * 1.2, dt);
    else if (stage === 'scan') n.solid = t < 0.5 ? damp(n.solid, 0, k * 1.6, dt) : 0;
    else n.solid = 1;
    this.paint(stage, t, v);

    // Parete con riflesso: presente all'apertura e nell'ispezione
    n.wall = damp(n.wall, stage === 'hero' || stage === 'inspect' ? 1 : 0, k, dt);
    this.grid.material.opacity = 0.18 + 0.3 * n.wall;
    this.wallGroup.quaternion.setFromEuler(new THREE.Euler(-0.1, -0.24, 0.05));
    const plain = !v.section && n.explode < 0.02;
    for (const id in this.models) this.models[id].ghost.visible = false;
    M.ghost.visible = def.ghost && !this.fell && n.wall > 0.5 && plain && !this.small && stage === 'hero';
    M.ghost.quaternion.copy(this.turn.quaternion);
    M.ghost.quaternion.x *= -1; M.ghost.quaternion.y *= -1;

    this.draw();
    this.fresh = false;
  }

  // Scelta iniziale: i tre oggetti stanno sospesi su un cerchio, quello scelto è davanti.
  // Dopo la scelta va al suo posto e gli altri rimpiccioliscono fino a sparire.
  arrange(dt, k) {
    const v = this.view, n = this.now, choosing = v.stage === 'choose';
    const tan = Math.tan((this.camera.fov * Math.PI) / 360), [w, h] = [this.size.x, this.size.y];
    if (choosing) {
      n.dist = damp(n.dist, 15, k, dt); n.ox = damp(n.ox, 0, k, dt); n.oy = damp(n.oy, 0, k, dt);
      Object.assign(n, { solid: 1, explode: 0, mould: 0, part: 0, eject: 0, front: 3, back: -2, wall: damp(n.wall, 0, k, dt) });
    }
    const unit = (2 * tan * 15) / h, ring = v.ring, ids = Object.keys(this.models);
    for (const [i, id] of ids.entries()) {
      const m = this.models[id], mine = m === this.model;
      let size = mine ? 1 : 0;
      if (choosing) {
        // Posto sul cerchio: near vale 1 davanti e 0 per i due posti dietro
        // Ogni oggetto insegue il cerchio per conto suo: quello davanti è pronto, gli altri restano un po' indietro
        const s = m.swim ??= { rot: ring.rot, at: V(), v: V(), turn: V(), w: V() };
        const ahead = Math.cos(((i - s.rot) * Math.PI * 2) / ids.length);
        s.rot = this.reduced ? ring.rot : damp(s.rot, ring.rot, 9 + 5 * ahead, dt);
        const g = ((i - s.rot) * Math.PI * 2) / ids.length, near = (Math.cos(g) + 0.5) / 1.5, W = ring.w * unit, H = ring.h * unit;
        const front = Math.min(W * 0.77, H * 0.72), behind = Math.min(front * 0.5, W * 0.4), wide = Math.min(W / 2 - behind / 2, front * 1.25);
        const low = -H / 2 + front / 2 + H * 0.02, high = Math.min(H / 2 - behind / 2, low + front * 0.75);
        const bob = this.reduced ? 0 : (Math.sin(this.time * 0.9 + i * 2.1) * 0.03 + Math.sin(this.time * 0.53 + i * 4) * 0.022) * front;
        const x = (ring.x - w / 2) * unit + (Math.sin(g) / 0.866) * wide, y = (h / 2 - ring.y) * unit + high + (low - high) * near + bob;
        // Chi arriva tardi compare uno alla volta, per non caricare tutto nello stesso fotogramma
        if (m.ready && !m.warm && this.time - (this.last || 0) > 0.15) { m.warm = true; this.last = this.time; }
        size = m.warm ? (Math.max(behind + (front - behind) * near, 0.2) / 4) * m.def.fit : 0.0001;
        m.turn.position.set(x, y, (near - 1) * 3);
        if (!this.reduced) { this.float(s, m.turn.position, (behind + (front - behind) * near) / 2, near, unit, dt); m.turn.position.add(s.at); }
        // Ogni oggetto mostra sempre il davanti, con una lenta oscillazione
        const lull = this.reduced ? -0.35 : -0.2 + Math.sin(this.time * 0.55 + i * 2.1) * 0.38;
        m.yaw = lull - Math.sin(g) * 0.12;
        const to = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12 + m.def.tilt[0] + s.turn.x + (this.reduced ? 0 : Math.sin(this.time * 0.7 + i * 3) * 0.05), m.yaw + s.turn.y, m.def.tilt[2] + s.turn.z));
        m.turn.quaternion.slerp(to, 1 - Math.exp(-Math.max(k, 8) * dt));
        m.body.position.y = m.def.rise || 0; m.body.position.z = m.def.lift;
        for (const p in m.groups) { m.groups[p].position.set(0, 0, 0); m.groups[p].rotation.x = 0; }
        if (m.mould) m.mould.front.visible = m.mould.back.visible = false;
      } else if (mine) m.turn.position.multiplyScalar(Math.exp(-k * dt));
      m.size = damp(m.size, size, k * (choosing ? 2 : size > m.size ? 1 : 1.6), dt);
      m.turn.scale.setScalar(Math.max(m.size, 0.0001));
      m.turn.visible = m.size > 0.015;
      if (choosing || !mine) for (const l in m.layers) for (const o of m.layers[l]) { o.visible = l === 'solid'; if (l === 'solid' && o.userData.mat) o.material = this.mats[o.userData.mat]; }
    }
    if (!choosing) return;
    for (const p in this.planes) this.planes[p].set(V(0, 1, 0), 99);
    apart.value = 0;
    for (const m of this.skins()) m.opacity = 1;
    for (const id in this.models) this.models[id].ghost.visible = false;
    this.grid.material.opacity = 0.18;
    this.wallGroup.quaternion.setFromEuler(new THREE.Euler(-0.1, -0.24, 0.05));
    this.camera.position.set(0, 0, n.dist);
    this.camera.setViewOffset(w, h, -n.ox, -n.oy, w, h);
    this.draw();
    this.fresh = false;
  }

  // Corpo sospeso: chi lo tocca lo spinge via e lo inclina, il giro se lo trascina dietro, poi torna al suo posto ondeggiando
  float(s, home, radius, near, unit, dt) {
    const { ring } = this.view, [w, h] = [this.size.x, this.size.y], t = ring.touch;
    const at = V(), turn = V(-Math.abs(ring.speed) * 0.05, ring.speed * 0.3, ring.speed * 0.13).clampLength(0, 0.55);
    if (t) {
      const dx = (t.x - w / 2) * unit - home.x, dy = (h / 2 - t.y) * unit - home.y, far = Math.hypot(dx, dy) / radius, power = t.power * Math.exp(-far * far * 0.45);
      const px = Math.min(Math.max(dx / radius, -1), 1), py = Math.min(Math.max(dy / radius, -1), 1);
      at.set(-px * 0.16, -py * 0.16, -0.5).multiplyScalar(radius * power);
      turn.x -= py * 0.42 * power; turn.y += px * 0.5 * power; turn.z -= px * py * 0.12 * power;
      at.y -= Math.tanh((t.pull * unit) / radius) * radius * 0.4 * near;
    }
    // Molla poco smorzata: circa due oscillazioni lente prima di fermarsi
    const steps = Math.ceil(dt / 0.017), d = dt / steps;
    for (let i = 0; i < steps; i++) {
      s.v.addScaledVector(at.clone().sub(s.at), 20 * d).multiplyScalar(Math.exp(-2 * d)); s.at.addScaledVector(s.v, d);
      s.w.addScaledVector(turn.clone().sub(s.turn), 17 * d).multiplyScalar(Math.exp(-1.7 * d)); s.turn.addScaledVector(s.w, d);
    }
  }

  // Materiali del pezzo finito, che possono svanire insieme
  skins() { return ['rim', 'plate', 'pad', 'metal', 'chrome', 'foam', 'foamDark', 'thread', 'name'].map((n) => this.mats[n]); }

  // Decide quali livelli si vedono e dove passa il taglio
  paint(stage, t, v) {
    const L = this.model.layers;
    const show = (l, on) => { for (const o of l) o.visible = on; };
    let A = 'solid', B = null, y = 0;
    const early = stage === 'scan' && t < 0.54;
    this.fly.join.value = this.reduced || (!early && stage !== 'hero') ? 1 : stage === 'hero' ? 0 : Math.min(Math.max((t - 0.1) / 0.38, 0), 1);
    this.fly.clock.value = this.time;
    if (stage === 'scan') {
      const steps = [[0.54, 0.69, 'points', 'wire'], [0.77, 0.93, 'wire', 'solid']];
      for (const [s, e, from, to] of steps) {
        if (t < s) { A = from; B = null; break; }
        if (t < e) { A = from; B = to; y = 2.05 - 4.1 * ((t - s) / (e - s)); break; }
        A = to; B = null;
      }
    } else if (stage === 'inspect' && v.mode === 'wire') A = 'wire';

    const active = new Set([A, B]);
    // Tra apertura e scansione il volante svanisce mentre compaiono i punti già sparsi
    const fade = early || stage === 'hero' ? this.now.solid : 1;
    if (early && fade > 0.01) active.add('solid');
    if (stage === 'hero' && fade < 0.99) active.add('points');
    for (const m of this.skins()) m.opacity = fade > 0.99 ? 1 : fade;
    this.mats.points.opacity = early || stage === 'hero' ? 1 - fade : 1;
    show(L.solid, active.has('solid')); show(L.points, active.has('points')); show(L.wire, active.has('wire'));
    for (const name in this.planes) {
      const plane = this.planes[name], side = name === A ? -1 : 1; // sotto il taglio il livello che esce, sopra quello che entra
      if (B && active.has(name)) this.cut(plane, 0, side, 0, -side * y);
      else plane.set(V(0, 1, 0), 99);
    }

    const cutting = stage === 'inspect' && v.section > 0;
    if (cutting) for (const n of ['solid', 'wire']) this.cut(this.planes[n], -1, 0, 0, (this.model.def.half || 2) * (1 - v.section));
    show(L.caps, active.has('solid') && (cutting || B !== null));
    show(L.wireCaps, cutting && active.has('wire'));

    const special = stage === 'inspect' && this.mats[v.mode];
    for (const o of L.solid) {
      if (o.userData.mat) o.material = special && v.mode !== 'wire' ? (v.mode === 'draft' ? this.mats[o.userData.draft] : special) : this.mats[o.userData.mat];
      else if (special && v.mode !== 'wire') o.visible = false;
    }
  }

  // Posizione a schermo di un punto del pezzo, per le etichette HTML
  project(part, x, y, z) {
    const p = V(x, y, z); this.model.groups[part].localToWorld(p); p.project(this.camera);
    return [((p.x + 1) / 2) * this.size.x, ((1 - p.y) / 2) * this.size.y];
  }
}
