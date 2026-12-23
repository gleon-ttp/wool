import { startMeshing } from './source.js';
import { OBJECTS } from './objects.js';

const $ = (s) => document.querySelector(s);
const small = matchMedia('(max-width: 860px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('#scena'), grip = $('#presa'), cover = $('#afferra'), hint = $('#suggerimento'), root = document.documentElement;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

let source = null, broken = null;
try { source = startMeshing(small); } catch (e) { broken = e; }

const trio = $('.trio');
new IntersectionObserver(([e]) => trio.classList.toggle('live', e.isIntersecting)).observe(trio);

carousel();

start().catch((err) => {
  // Senza WebGL la pagina resta leggibile, con un'immagine al posto del modello.
  console.warn('Modello 3D non disponibile:', err);
  document.body.classList.add('no3d');
  root.classList.remove('opening', 'choosing');
  $('#scelta').hidden = true; $('#cambia').hidden = true;
  $('#ispezione').hidden = true;
  hint.remove();
});

async function start() {
  if (broken) throw broken;
  const [{ Stage }, { Intro }] = await Promise.all([import('./stage.js'), import('./intro.js')]);
  const stage = new Stage(canvas, { small, reduced });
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
  // 'intro': la matita scrive il nome · 'choose': i tre oggetti · 'site': la pagina con l'oggetto scelto
  let mode = 'site', intro = null, anchors = [];
  const chooser = $('#scelta'), picks = [...chooser.querySelectorAll('[data-obj]')];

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
    mode = 'choose'; view.stage = 'choose';
    root.classList.remove('opening'); root.classList.add('choosing');
    chooser.hidden = false;
    scrollTo({ top: 0, behavior: 'instant' });
    if (focus) $('#t-scelta').focus({ preventScroll: true });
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
  for (const b of picks) {
    b.onclick = () => pick(b.dataset.obj);
    const on = (v) => () => { b.lit = v; };
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') b.lit = true; });
    b.addEventListener('pointerleave', on(false));
    b.addEventListener('focus', () => { b.lit = b.matches(':focus-visible'); }); b.addEventListener('blur', on(false));
  }
  $('#cambia').onclick = () => { if (root.classList.contains('full')) setFull(false); resetInspection(); choose(true); };
  // Dove stanno gli oggetti: sopra le rispettive voci
  function slots() {
    const c = canvas.getBoundingClientRect();
    view.slots = {};
    for (const b of picks) {
      const q = b.firstElementChild.getBoundingClientRect();
      view.slots[b.dataset.obj] = { x: q.left + q.width / 2 - c.left, y: q.top + q.height / 2 - c.top, size: Math.min(q.width, q.height), on: b.lit };
    }
  }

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
    view.fit = narrow ? (name === 'inspect' ? Math.min(0.98, (gap[1] - gap[0] - 12) / (innerWidth * 0.8)) : name === 'hero' ? Math.min(0.84, (0.56 * h - 94) / (innerWidth * 0.93)) : name === 'mould' ? Math.min(0.94, (0.56 * h - 75) / (innerWidth * 0.9)) : Math.min(0.9, (0.56 * h - 100) / (innerWidth * 0.89))) : name === 'hero' ? 0.86 : name === 'inspect' ? Math.min(0.8, 0.9 - bar) : 0.84;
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
    canvas.addEventListener('pointerdown', () => intro?.skip());
    if (reduced) choose(false);
    else { mode = 'intro'; view.stage = 'choose'; intro = new Intro(stage.renderer, stage.scene.environment); }
  } else {
    let id = null;
    try { id = sessionStorage.getItem('oggetto'); } catch { /* memoria non disponibile */ }
    if (!OBJECTS[id]) id = 'sportivo';
    dress(id); stage.select(id);
  }
  resize();

  let before = performance.now(), lastMark = '', changed = 0, warm = false;
  stage.renderer.setAnimationLoop((now) => {
    const ms = Math.max(now - before, 1), dt = Math.min(ms / 1000, 0.05), dragging = pointers.size > 0;
    before = now;
    if (mode === 'intro' || intro) {
      // I materiali degli oggetti si preparano mentre la matita scrive, così la scelta parte senza scatti
      if (!warm && Object.values(stage.models).every((o) => o.ready)) { warm = true; stage.renderer.compileAsync(stage.scene, stage.camera).catch(() => {}); }
      if (intro.leaving && mode === 'intro') choose(false);
    }
    if (mode === 'site') {
      if (!read()) return;
      const mark = `${scrollY} ${view.section} ${view.explode} ${view.zoom}`;
      if (mark !== lastMark) { lastMark = mark; changed = now; }
      stage.adapt(ms, dragging || now - changed < 500 || stage.goal || stage.spin.lengthSq() > 0.01);
      stage.frame(dt, dragging);
      overlay();
    } else if (mode === 'choose') {
      if (!intro) stage.adapt(ms, false);
      slots();
      stage.frame(dt, false);
    }
    if (intro) { // la scritta si disegna sopra agli oggetti che stanno comparendo
      stage.renderer.autoClear = mode === 'intro';
      if (mode !== 'intro') stage.renderer.clearDepth();
      intro.frame(Math.min(ms / 1000, 0.12)); // tempo reale anche sui telefoni lenti
      stage.renderer.autoClear = true;
      if (intro.done) { intro.dispose(); intro = null; }
    }
    if (!canvas.classList.contains('ready') && (mode !== 'site' || stage.model.ready)) { canvas.classList.add('ready'); document.body.classList.add('live'); }
  });
  await failed;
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
