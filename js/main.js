import { startMeshing } from './source.js?v=ce1e3cb2';
import { OBJECTS } from './objects.js?v=ce1e3cb2';

const $ = (s) => document.querySelector(s);
const small = matchMedia('(max-width: 860px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pc = !small && matchMedia('(hover: hover) and (pointer: fine)').matches; // computer con mouse
const canvas = $('#scena'), grip = $('#presa'), cover = $('#afferra'), hint = $('#suggerimento'), root = document.documentElement;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

let source = null, broken = null;
try { source = startMeshing(small); } catch (e) { broken = e; }

const trio = $('.trio');
new IntersectionObserver(([e]) => trio.classList.toggle('live', e.isIntersecting)).observe(trio);

glide();
carousel();
requests();
bar();
// Col tocco il nome perde i puntini e la pagina resta dov'è; riporta in cima solo da tastiera o senza animazioni
$('.name').addEventListener('click', (e) => { e.preventDefault(); if (reduced || e.detail === 0) scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); });
if (!reduced) import('./name.js?v=ce1e3cb2').then((m) => m.livingName($('.name'))).catch(() => {});

start().catch((err) => {
  // Senza WebGL la pagina resta leggibile, con un'immagine al posto del modello.
  console.warn('Modello 3D non disponibile:', err);
  document.body.classList.add('no3d'); window.scritta.stop();
  root.classList.remove('opening', 'choosing', 'landing');
  $('#scelta').hidden = true; $('#cambia').hidden = true;
  $('#ispezione').hidden = true;
  hint.remove();
});

async function start() {
  if (broken) throw broken;
  const [{ Stage }, { Intro }] = await Promise.all([import('./stage.js?v=ce1e3cb2'), import('./intro.js?v=ce1e3cb2')]);
  const stage = new Stage(canvas, { small, reduced, pc });
  const view = stage.view;
  const sections = [...document.querySelectorAll('[data-stage]')];
  const phases = [...document.querySelectorAll('#fasi li')];
  const copies = [...document.querySelectorAll('.step .copy')];
  const onward = $('#avanti');
  // Toccando una fase la pagina scorre fino a lì
  phases.forEach((li, i) => { li.firstElementChild.onclick = () => {
    const r = $('[data-stage=scan]').getBoundingClientRect(), h = innerHeight;
    scrollTo({ top: scrollY + r.top - h * 0.55 + (r.height - h * 0.45) * [0.5, 0.735, 0.97][i], behavior: reduced ? 'auto' : 'smooth' });
  }; });
  const tools = $('.tools');
  const tags = $('#etichette');

  // --- apertura e scelta dell'oggetto
  // 'intro': la scritta in 3D · 'choose': i tre oggetti · 'site': la pagina con l'oggetto scelto
  let mode = 'site', intro = null, anchors = [];
  const chooser = $('#scelta'), swing = $('#giostra'), ids = Object.keys(OBJECTS);
  // rot e target in passi: 0, 1, 2… mettono davanti il primo, il secondo, il terzo oggetto
  const ring = view.ring = { rot: 0, target: 0, speed: 0, auto: !reduced, wait: 0, x: 0, y: 0, w: 1, h: 1 };
  const front = () => ids[((ring.target % 3) + 3) % 3];
  let shown = null;

  function dress(id) { // testi ed etichette dell'oggetto
    const o = OBJECTS[id];
    document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = o.text[el.dataset.text]; });
    canvas.setAttribute('aria-label', o.text.canvas);
    anchors = o.tags.map(([label, ...at]) => { const el = document.createElement('span'); el.textContent = label; return [el, at]; });
    tags.replaceChildren(...anchors.map(([el]) => el));
    try { sessionStorage.setItem('oggetto', id); } catch { /* memoria non disponibile */ }
    source.request(id);
  }
  function choose(focus) {
    window.scritta.stop();
    mode = 'choose'; view.stage = 'choose';
    root.classList.remove('opening'); root.classList.add('choosing');
    chooser.hidden = false;
    scrollTo({ top: 0, behavior: 'instant' });
    if (focus) { ring.target = Math.round(ring.target / 3) * 3 + ids.indexOf(stage.model.id); ring.rot = ring.target; ring.auto = false; $('#t-scelta').focus({ preventScroll: true }); }
  }
  function pick(id) {
    dress(id);
    stage.select(id);
    mode = 'site';
    root.classList.remove('choosing', 'opening');
    chooser.hidden = true;
    hint.classList.remove('off');
    resetInspection();
    stage.goal = null;
    scrollTo({ top: 0, behavior: 'instant' });
    measure();
    $('#t-hero').focus({ preventScroll: true });
  }
  // La giostra si ferma solo in tre punti: lasciandola a metà va all'oggetto più vicino
  const step = (n) => { ring.auto = false; ring.target = Math.round(ring.target) + n; };
  $('#gira-indietro').onclick = () => step(-1);
  $('#gira-avanti').onclick = () => step(1);
  $('#prendi').onclick = () => pick(front());
  chooser.addEventListener('keydown', (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (n) { step(n); e.preventDefault(); }
  });
  let swipe = null, wheel = 0, turned = 0;
  // Dove il dito (o, più piano, il mouse) preme sull'aria attorno agli oggetti
  const feel = (e, power, pull = 0) => { const c = canvas.getBoundingClientRect(); ring.touch = { x: e.clientX - c.left, y: e.clientY - c.top, power, pull }; };
  swing.addEventListener('pointerleave', () => { if (!swipe) ring.touch = null; });
  swing.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  swing.addEventListener('pointerdown', (e) => {
    if (e.button || swipe) return;
    ring.auto = false; ring.speed = 0; ring.target = Math.round(ring.rot);
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, t: e.timeStamp, start: e.timeStamp, from: ring.rot, way: null };
    swing.setPointerCapture(e.pointerId); swing.classList.add('drag');
    feel(e, 1);
  });
  swing.addEventListener('pointermove', (e) => {
    if (!swipe && e.pointerType === 'mouse') feel(e, 0.35);
    if (e.pointerId !== swipe?.id) return;
    feel(e, 1, swipe.way === 'x' ? 0 : e.clientY - swipe.y);
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, ms = Math.max(e.timeStamp - swipe.t, 1), width = Math.min(innerWidth * 0.72, 560);
    if (!swipe.way && Math.hypot(dx, dy) > 9) swipe.way = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (swipe.way === 'x') {
      ring.rot = swipe.from - dx / width; ring.target = Math.round(ring.rot);
      ring.speed += ((-(e.clientX - swipe.last) / width) * (1000 / ms) - ring.speed) * Math.min(1, ms / 40);
    }
    swipe.last = e.clientX; swipe.t = e.timeStamp;
  });
  const release = (e) => {
    if (e.pointerId !== swipe?.id) return;
    const { way, y, x, t, start, from } = swipe, r = swing.getBoundingClientRect();
    swipe = null; ring.touch = null; swing.classList.remove('drag');
    if (e.type !== 'pointerup') { ring.target = Math.round(ring.rot); return; }
    if (way === 'x') {
      if (e.timeStamp - t > 80) ring.speed = 0;
      const flick = e.timeStamp - start < 350 && Math.abs(e.clientX - x) > 24; // un colpetto passa sempre all'oggetto accanto
      ring.target = flick ? Math.round(from) - Math.sign(e.clientX - x) : clamp(Math.round(ring.rot + clamp(ring.speed * 0.25, -0.6, 0.6)), Math.round(from) - 1, Math.round(from) + 1);
    } else if (way === 'y') { if (y - e.clientY > 50) pick(front()); } // scorrendo in giù si prosegue con l'oggetto davanti
    else {
      const side = (x - r.left - r.width / 2) / r.width, size = Math.min(r.width * 0.8, r.height * 0.72) / 2 / r.width;
      if (Math.abs(side) < size && y > r.top + r.height * 0.22) pick(front()); else step(side < 0 ? -1 : 1);
    }
  };
  swing.addEventListener('pointerup', release); swing.addEventListener('pointercancel', release);
  chooser.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { if (Math.abs(e.deltaX) > 12 && e.timeStamp - turned > 550) { turned = e.timeStamp; step(Math.sign(e.deltaX)); } return; }
    wheel = Math.max(wheel + e.deltaY, 0);
    if (wheel <= 60) return;
    wheel = 0; pick(front());
    // L'inerzia della rotella non deve portare oltre la prima schermata
    root.classList.add('settling');
    setTimeout(() => root.classList.remove('settling'), notch(e) ? 250 : 700);
  }, { passive: false });

  function spinRing(dt) {
    const r = swing.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    Object.assign(ring, { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top, w: r.width, h: r.height });
    if (ring.auto) { // da sola: una sosta davanti a ogni oggetto, poi un giro lento
      ring.wait += dt;
      if (ring.wait > 4.2) { ring.wait = 0; ring.target++; }
    }
    if (swipe?.way !== 'x') {
      if (reduced) ring.rot = ring.target;
      else { // molla smorzata: parte piano e si posa senza rimbalzare
        const w = ring.auto ? 2.3 : 6, gap = ring.rot - ring.target, k = Math.exp(-w * dt), j = (ring.speed + w * gap) * dt;
        ring.speed = (ring.speed - w * j) * k; ring.rot = ring.target + (gap + j) * k;
      }
    }
    if (front() !== shown) {
      const o = OBJECTS[shown = front()];
      $('#nome-oggetto').textContent = o.label; $('#nota-oggetto').textContent = o.note;
    }
    // L'oggetto fermo davanti comincia a prepararsi alla massima definizione
    if (!swipe && !intro && Math.abs(ring.rot - ring.target) < 0.02 && Object.values(stage.models).every((o) => o.ready)) source.request(shown);
  }

  $('#cambia').onclick = () => { if (root.classList.contains('full')) setFull(false); resetInspection(); choose(true); };
  // --- trascinamento
  let press = null, lastTap = 0, lastMove = 0, bar = 0, gap = [0, 1];
  const pointers = new Map();
  let pinch = 0;
  for (const el of [canvas, cover, grip]) {
    // Sulle superfici del volante la pagina resta ferma, anche dove touch-action non basta
    if (el !== canvas) el.addEventListener('touchmove', (e) => { if (e.cancelable && getComputedStyle(el).touchAction === 'none') e.preventDefault(); }, { passive: false });
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', (e) => {
      if (e.button || mode !== 'site') return; // con il mouse si ruota solo tenendo premuto il tasto principale
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      el.setPointerCapture(e.pointerId);
      pinch = 0; lastMove = e.timeStamp;
      if (pointers.size === 1) { stage.grab(...at(e)); press = { t: e.timeStamp, x: e.clientX, y: e.clientY }; } else { stage.hold = null; press = null; }
      el.classList.add('drag');
    });
    el.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch && el === grip) zoom(d / pinch);
        pinch = d;
        return;
      }
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press = null;
      stage.drag(...at(e), e.timeStamp - lastMove);
      lastMove = e.timeStamp;
      hint.classList.add('off');
    });
    const end = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size) return;
      el.classList.remove('drag');
      stage.hold = null;
      if (e.timeStamp - lastMove > 80 || pinch) stage.spin.set(0, 0, 0);
      // Doppio tocco sul volante: torna dritto
      if (el !== canvas && press && e.type === 'pointerup' && e.timeStamp - press.t < 350) {
        if (e.timeStamp - lastTap < 450) { if (el === grip) straighten(); else stage.home(); lastTap = 0; } else lastTap = e.timeStamp;
      }
      press = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // Nell'ispezione la pagina non si ingrandisce: il doppio tocco e il pizzico agiscono solo sul volante.
  // Safari non sempre rispetta touch-action, quindi si bloccano anche i gesti.
  const inspect = $('#ispezione');
  let lastTouch = 0, lastSpot = [0, 0];
  for (const type of ['gesturestart', 'gesturechange', 'dblclick']) inspect.addEventListener(type, (e) => e.preventDefault());
  inspect.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  inspect.addEventListener('touchend', (e) => {
    const p = e.changedTouches[0], twice = e.timeStamp - lastTouch < 400 && Math.hypot(p.clientX - lastSpot[0], p.clientY - lastSpot[1]) < 40;
    lastTouch = e.timeStamp; lastSpot = [p.clientX, p.clientY];
    if (!twice || !e.cancelable || e.target.closest('input')) return;
    e.preventDefault();
    e.target.closest('button, label')?.click(); // il secondo tocco su un comando vale comunque
  }, { passive: false });

  // --- controlli dell'ispezione
  const zoom = (k) => { view.zoom = clamp(view.zoom * k, 0.6, 4); };
  const straighten = () => { stage.look('fronte'); view.zoom = 1; };
  $('#dritto').onclick = straighten;
  $('#piu').onclick = () => zoom(1.25);
  $('#meno').onclick = () => zoom(0.8);
  // La rotella scorre la pagina; fa zoom solo con Ctrl/pinch o a schermo intero.
  grip.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !root.classList.contains('full')) return;
    e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
  grip.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [0, -0.18, 0], ArrowRight: [0, 0.18, 0], ArrowUp: [-0.18, 0, 0], ArrowDown: [0.18, 0, 0] }[e.key];
    if (turn) { stage.goal = null; stage.spin.set(0, 0, 0); stage.touched = true; stage.rotate({ x: turn[0], y: turn[1], z: turn[2] }); }
    else if (e.key === '+' || e.key === '=') zoom(1.15);
    else if (e.key === '-') zoom(0.87);
    else if (e.key === '0') straighten();
    else return;
    e.preventDefault();
  });
  // Spazio libero per il volante: sopra la barra dei comandi e, su schermi stretti, sotto il titolo
  function measure() {
    bar = tools.offsetHeight / innerHeight;
    const legend = $('#legenda'), head = $('.head'), top = root.classList.contains('full') ? -canvas.offsetTop : 0;
    gap = [head.offsetTop + head.offsetHeight + top, (legend.hidden ? tools : legend).offsetTop + top];
  }
  const setMode = () => {
    view.mode = $('input[name=modo]:checked').value;
    $('#legenda').hidden = view.mode !== 'draft';
    measure();
  };
  document.querySelectorAll('input[name=modo]').forEach((i) => i.addEventListener('change', setMode));
  document.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => stage.look(b.dataset.look)));
  const sliders = () => { view.section = $('#sezione').value / 100; view.explode = $('#esploso').value / 100; };
  $('#sezione').oninput = $('#esploso').oninput = sliders;
  setMode(); sliders(); // il browser può aver conservato i valori

  // Risalendo la pagina l'ispezione torna com'era all'inizio
  function resetInspection() {
    $('input[name=modo][value=shaded]').checked = true;
    $('#sezione').value = $('#esploso').value = 0;
    setMode(); sliders();
    view.zoom = 1; stage.home();
  }

  const full = $('#schermo');
  const setFull = (on) => {
    const y = scrollY;
    root.classList.toggle('full', on);
    measure();
    full.setAttribute('aria-pressed', on); full.textContent = on ? 'Chiudi' : 'Schermo intero';
    if (!on) { view.zoom = 1; $('#ispezione').scrollIntoView({ behavior: 'instant' }); } else scrollTo({ top: y, behavior: 'instant' });
  };
  full.onclick = () => setFull(!root.classList.contains('full'));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('full')) setFull(false); });

  const scanFit = () => (innerWidth <= 860 ? Math.min(0.9, (0.56 * innerHeight - 100) / (innerWidth * 0.89)) : 0.84);
  // --- quale parte della storia è a schermo
  function read() {
    const h = innerHeight, narrow = innerWidth <= 860;
    let current = null;
    if (root.classList.contains('full')) current = sections.at(-1);
    else for (const s of sections) {
      const r = s.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= h) continue;
      if (!current || r.top < h * 0.55) current = s;
      if (s === current) view.t = clamp((h * 0.55 - r.top) / (r.height - h * 0.45), 0, 1);
    }
    if (!current) return false;
    const name = current.dataset.stage;
    if (view.stage === 'inspect' && name !== 'inspect') resetInspection();
    view.stage = name;
    view.shift = narrow ? [0, name === 'inspect' ? (gap[0] + gap[1]) / 2 / (h - 56) - 0.5 : name === 'hero' ? (0.28 * h + 3) / (h - 56) - 0.5 : -0.18]
      : name === 'inspect' ? [0.08, 0.01 - bar / 2] : name === 'mould' ? [0.18, 0] : [0.235, 0.015];
    view.fit = narrow ? (name === 'inspect' ? Math.min(0.98, (gap[1] - gap[0] - 12) / (innerWidth * 0.8)) : name === 'hero' ? Math.min(0.84, (0.56 * h - 94) / (innerWidth * 0.93)) : name === 'mould' ? Math.min(0.94, (0.56 * h - 75) / (innerWidth * 0.9)) : scanFit()) : name === 'hero' ? 0.86 : name === 'inspect' ? Math.min(0.8, 0.9 - bar) : 0.84;
    if (name !== 'inspect') view.zoom = 1;
    return true;
  }

  function overlay() {
    const { stage: name, t } = view;
    // Su schermi stretti il testo che esce verso l'alto svanisce prima di coprire il modello
    const narrow = innerWidth <= 860;
    for (const el of copies) el.style.opacity = narrow ? clamp((el.getBoundingClientRect().top / innerHeight - 0.42) / 0.12, 0, 1) : '';
    // Avanzamento delle fasi: 0–1 punti, 1–2 reticolo, 2–3 superfici
    const p = name !== 'scan' ? (scrollY > innerHeight ? 3 : 0) : t < 0.62 ? t / 0.62 : t < 0.85 ? 1 + (t - 0.62) / 0.23 : 2 + Math.min((t - 0.85) / 0.1, 1);
    const f = Math.min(Math.floor(p), 2);
    phases.forEach((li, i) => {
      li.style.setProperty('--p', clamp(p - i, 0, 1).toFixed(3));
      if (i === f) li.firstElementChild.setAttribute('aria-current', 'step'); else li.firstElementChild.removeAttribute('aria-current');
      li.classList.toggle('on', i === f); li.classList.toggle('done', i < f);
    });
    onward.classList.toggle('off', f === 2);
    const on = name === 'explode' && stage.now.explode > 0.6;
    tags.classList.toggle('on', on);
    if (on) anchors.forEach(([el, at]) => {
      const [x, y] = stage.project(...at);
      el.style.transform = `translate(${clamp(x, 8, innerWidth - 90)}px, ${y}px) translate(-50%, -50%)`;
    });
  }

  const resize = () => {
    stage.resize(canvas.clientWidth, canvas.clientHeight);
    intro?.resize(canvas.clientWidth, canvas.clientHeight);
    measure();
  };
  addEventListener('resize', resize);
  const failed = stage.listen(source);

  // Chi arriva con un collegamento a una sezione salta l'apertura
  if (root.classList.contains('opening')) {
    $('#salta').onclick = () => { if (intro) intro.skip(); else choose(true); };
    addEventListener('keydown', (e) => { if (intro && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); intro.skip(); } });
    canvas.addEventListener('pointerdown', () => { if (intro) intro.go = true; }); // il tocco fa partire la corsa, non la salta
    if (reduced) { choose(false); spinRing(0); }
    else {
      const word = new Intro(stage.renderer, stage.scene.environment);
      await Promise.all([stage.prepare(), stage.renderer.compileAsync(word.scene, word.camera)]); // intanto la scritta della pagina continua a muoversi
      mode = 'intro'; root.classList.add('landing'); view.stage = 'choose'; intro = word;
      // Dove si ricompone il nome: inizio, linea di base e corpo del testo vero
      const name = $('.name'), text = document.createRange();
      text.selectNodeContents(name);
      intro.place = () => {
        const q = text.getBoundingClientRect(), c = canvas.getBoundingClientRect(), size = parseFloat(getComputedStyle(name).fontSize);
        return { x: q.left - c.left, y: (q.top + q.bottom) / 2 + (0.878 - 0.544) * size - c.top, size, dot: stage.dotPixels(scanFit(), innerWidth <= 860 ? 0 : 0.235) };
      };
    }
  } else {
    let id = null;
    try { id = sessionStorage.getItem('oggetto'); } catch { /* memoria non disponibile */ }
    if (!OBJECTS[id]) id = 'sportivo';
    dress(id); stage.select(id);
  }
  resize();
  stage.prepare(true);
  if (intro && !pc) stage.renderer.setPixelRatio(stage.sharp); // la scritta si vede da vicino: subito alla massima definizione

  let before = performance.now(), lastMark = '', changed = 0, warm = -1, stride = 16, born = 0;
  stage.renderer.setAnimationLoop((now) => {
    const ms = Math.max(now - before, 1), dt = Math.min(ms / 1000, 0.05), dragging = pointers.size > 0;
    before = now;
    // Durante la corsa e l'esplosione non entra in scena niente di nuovo: ogni caricamento sarebbe uno scatto
    if (!intro || !intro.go || mode === 'site' || intro.open) stage.digest();
    if (intro && !intro.go) {
      born ||= now;
      // Mentre la scritta è sospesa si carica quello che è già pronto, una cosa per fotogramma.
      // La corsa parte comunque dopo un secondo: gli oggetti in ritardo entrano nella giostra appena arrivano.
      if (warm < 0) { intro.prime(); warm = 0; }
      else { const id = Object.keys(stage.models).find((k) => stage.models[k].ready && !stage.models[k].warm); if (id) stage.warm(id); }
      if (now - born > 900) intro.go = true;
    }
    if (intro?.leaving && mode === 'intro') { choose(false); if (!pc) stage.renderer.setPixelRatio(stage.ratio); }
    if (mode === 'site') {
      if (!read()) return;
      const mark = `${scrollY} ${view.section} ${view.explode} ${view.zoom}`;
      if (mark !== lastMark) { lastMark = mark; changed = now; }
      stage.adapt(ms, dragging || now - changed < (pc ? 160 : 500) || stage.goal || stage.spin.lengthSq() > 0.01);
      stage.frame(dt, dragging);
      overlay();
    } else if (mode === 'choose') {
      if (!intro || pc) stage.adapt(ms, !pc || !!intro || !!swipe || Math.abs(ring.rot - ring.target) > 0.01);
      spinRing(dt);
      stage.frame(dt, false);
    }
    if (intro) { // la scritta si disegna sopra agli oggetti che stanno comparendo
      stage.renderer.autoClear = mode === 'intro';
      if (mode !== 'intro') stage.renderer.clearDepth();
      stride += (clamp(ms, 4, 42) - stride) * 0.25; // passo regolare: un fotogramma in ritardo non fa saltare il movimento
      intro.frame(stride / 1000);
      stage.renderer.autoClear = true;
      if (intro.landed) root.classList.remove('landing');
      if (intro.done || (mode === 'site' && scrollY > 4)) {
        root.classList.remove('landing'); intro.dispose(); intro = null; }
    }
    if (!canvas.classList.contains('ready') && (mode !== 'site' || stage.model.ready)) {
      canvas.classList.add('ready'); document.body.classList.add('live');
      setTimeout(window.scritta.stop, 400); // il 3D ha preso il posto della scritta, nella stessa posa
    }
  });
  await failed;
}

// Uno scatto di rotella del mouse. I touchpad (e i mouse su Mac) mandano già tanti piccoli passi con la loro inerzia: lì fa tutto il sistema
let soft = -1e4;
function notch(e) {
  const step = !/Mac/.test(navigator.platform) && (e.deltaMode === 1 || (e.wheelDeltaY && e.wheelDeltaY % 120 === 0));
  if (!step) soft = e.timeStamp;
  return step && e.timeStamp - soft > 300;
}

// Con la rotella la pagina scivola: ogni scatto porta lontano, più scatti di fila accelerano, e si ferma dolcemente
function glide() {
  if (!pc || reduced) return;
  let to = null, at = 0, set = 0, before = 0, last = 0, rush = 1;
  const stop = () => { to = null; };
  const move = (now) => {
    if (to === null) return;
    if (Math.abs(scrollY - set) > 2) { to = null; return; } // qualcos'altro ha spostato la pagina
    const dt = Math.min((now - before) / 1000, 0.1); before = now;
    at += (to - at) * (1 - Math.exp(-7.5 * dt));
    if (Math.abs(to - at) < 0.5) at = to;
    scrollTo({ top: at, behavior: 'instant' }); set = scrollY;
    if (at === to) to = null; else requestAnimationFrame(move);
  };
  addEventListener('wheel', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !e.deltaY || document.querySelector('dialog[open]') || ['opening', 'choosing', 'settling', 'full'].some((c) => root.classList.contains(c))) return;
    if (!notch(e)) { stop(); return; }
    e.preventDefault();
    const n = e.wheelDeltaY ? -e.wheelDeltaY / 120 : e.deltaY / 3, end = root.scrollHeight - innerHeight;
    rush = e.timeStamp - last < 180 ? Math.min(rush + 0.12, 2) : 1; last = e.timeStamp;
    const idle = to === null;
    if (idle || Math.sign(to - at) !== Math.sign(n)) { to = scrollY; }
    if (idle) { at = set = scrollY; before = performance.now(); requestAnimationFrame(move); }
    to = clamp(to + n * innerHeight * 0.25 * rush, 0, end);
  }, { passive: false });
  addEventListener('keydown', stop); addEventListener('pointerdown', stop);
}

// Carosello dei lavori: scorrimento nativo, con le foto laterali che ruotano e si allontanano
function carousel() {
  const track = $('#foto'), slides = [...track.children], count = $('#conta');
  const prev = $('#prima'), next = $('#dopo');
  let index = 0, queued = false;
  const middle = (li) => li.offsetLeft + li.offsetWidth / 2;
  const go = (i) => {
    const li = slides[clamp(i, 0, slides.length - 1)];
    track.scrollTo({ left: middle(li) - track.clientWidth / 2, behavior: reduced ? 'auto' : 'smooth' });
  };
  const update = () => {
    queued = false;
    const x = track.scrollLeft + track.clientWidth / 2;
    let best = Infinity;
    const offsets = slides.map((li) => (middle(li) - x) / li.offsetWidth);
    offsets.forEach((d, i) => { if (Math.abs(d) < best) { best = Math.abs(d); index = i; } });
    offsets.forEach((d, i) => {
      const near = clamp(d, -1, 1), away = Math.abs(near), style = slides[i].firstElementChild.style;
      if (!reduced) style.transform = `perspective(1100px) translateX(${near * -7}%) rotateY(${near * -32}deg) scale(${1 - away * 0.14})`;
      style.opacity = 1 - away * 0.5;
      slides[i].toggleAttribute('data-on', i === index);
    });
    count.textContent = `${index + 1} di ${slides.length}`;
    prev.disabled = index === 0; next.disabled = index === slides.length - 1;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  track.addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  prev.onclick = () => go(index - 1);
  next.onclick = () => go(index + 1);
  slides.forEach((li, i) => li.addEventListener('click', () => { if (i !== index) go(i); }));
  track.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); go(index + step); }
  });
  update();
}

// Nome e pulsante restano fissi in alto: seguono il colore della sezione che ci passa sotto
function bar() {
  const top = $('.top'), ask = $('#chiedi'), tones = ['processes', 'works', 'where'].map((k) => [k, $('.' + k)]);
  const tint = () => {
    const r = top.getBoundingClientRect(), y = r.top + r.height / 2;
    const tone = tones.find(([, s]) => { const b = s.getBoundingClientRect(); return b.top < y && b.bottom > y; })?.[0] ?? '';
    if (top.dataset.tone !== tone) top.dataset.tone = tone;
    top.classList.toggle('on', scrollY > 24);
    ask.classList.toggle('light', tone === 'processes');
  };
  addEventListener('scroll', tint, { passive: true }); addEventListener('resize', tint); tint();
}

// Pulsante di richiesta: cambia testo solo tra i tre blocchi della pagina (racconto, tecnica, lavori) e apre il form lì dove ci si trova
function requests() {
  const ask = $('#chiedi'), box = $('#modulo'), form = $('#richiesta'), sent = $('#esito');
  if (!box.showModal) { document.querySelectorAll('[data-form]').forEach((b) => b.remove()); return; }
  let topic = null;
  const seen = new IntersectionObserver((list) => {
    for (const { isIntersecting, target } of list) if (isIntersecting) { ask.textContent = target.dataset.ask; topic = target.dataset.topic; }
  }, { rootMargin: '-50% 0px -50% 0px' }); // conta la sezione a metà schermo
  document.querySelectorAll('[data-ask]').forEach((s) => seen.observe(s));
  ask.hidden = false;
  document.querySelectorAll('[data-form]').forEach((b) => b.addEventListener('click', () => {
    form.hidden = false; sent.hidden = true;
    $('#t-modulo').textContent = b.textContent === 'Compila il form' ? 'Richiedi un preventivo' : b.textContent;
    form.tema.value = topic ?? 'Un preventivo';
    box.showModal();
  }));
  // Anteprima: nessun invio e nessun salvataggio
  form.addEventListener('submit', (e) => { e.preventDefault(); form.reset(); form.hidden = true; sent.hidden = false; sent.focus(); });
  box.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => box.close()));
  box.addEventListener('click', (e) => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close(); } });
}
