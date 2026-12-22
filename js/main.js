import { startMeshing } from './source.js';

const $ = (s) => document.querySelector(s);
const small = matchMedia('(max-width: 860px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('#scena'), grip = $('#presa'), hint = $('#suggerimento'), root = document.documentElement;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

let source = null, broken = null;
try { source = startMeshing(small); } catch (e) { broken = e; }

const trio = $('.trio');
new IntersectionObserver(([e]) => trio.classList.toggle('live', e.isIntersecting)).observe(trio);

start().catch((err) => {
  // Senza WebGL la pagina resta leggibile, con un'immagine al posto del modello.
  console.warn('Modello 3D non disponibile:', err);
  document.body.classList.add('no3d');
  $('#ispezione').hidden = true;
  hint.remove();
});

async function start() {
  if (broken) throw broken;
  const { Stage } = await import('./stage.js');
  const stage = new Stage(canvas, { small, reduced });
  const view = stage.view;
  const sections = [...document.querySelectorAll('[data-stage]')];
  const phases = [...document.querySelectorAll('#fasi li')];
  const tools = $('.tools');
  const tags = $('#etichette'), tagList = [...tags.children];
  const anchors = [['pad', 0, -0.62, 0.05], ['rim', 0.15, 1.75, 0], ['plate', 0.35, -0.62, -0.1]];

  // --- trascinamento
  let last = null, lastMove = 0, bar = 0, gap = [0, 1];
  const pointers = new Map();
  let pinch = 0;
  for (const el of [canvas, grip]) {
    el.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      el.setPointerCapture(e.pointerId);
      last = [e.clientX, e.clientY]; lastMove = e.timeStamp; pinch = 0;
      stage.spin.set(0, 0); el.classList.add('drag');
    });
    el.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom(d / pinch);
        pinch = d; last = null;
        return;
      }
      if (last) stage.drag(e.clientX - last[0], e.clientY - last[1], e.timeStamp - lastMove);
      last = [e.clientX, e.clientY]; lastMove = e.timeStamp;
      hint.classList.add('off');
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (!pointers.size) el.classList.remove('drag');
      if (e.timeStamp - lastMove > 80 || pinch) stage.spin.set(0, 0);
      last = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // --- controlli dell'ispezione
  const zoom = (k) => { view.zoom = clamp(view.zoom * k, 0.6, 3.2); };
  $('#piu').onclick = () => zoom(1.25);
  $('#meno').onclick = () => zoom(0.8);
  // La rotella scorre la pagina; fa zoom solo con Ctrl/pinch o a schermo intero.
  grip.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !root.classList.contains('full')) return;
    e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });
  grip.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [-0.18, 0], ArrowRight: [0.18, 0], ArrowUp: [0, -0.18], ArrowDown: [0, 0.18] }[e.key];
    if (turn) { stage.goal = null; stage.spin.set(0, 0); stage.touched = true; stage.rotate(...turn); }
    else if (e.key === '+' || e.key === '=') zoom(1.15);
    else if (e.key === '-') zoom(0.87);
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
    const name = view.stage = current.dataset.stage;
    view.shift = narrow ? [0, name === 'inspect' ? (gap[0] + gap[1]) / 2 / (h - 56) - 0.5 : name === 'hero' ? (0.28 * h + 3) / (h - 56) - 0.5 : -0.18]
      : name === 'inspect' ? [0.08, 0.01 - bar / 2] : [0.235, 0.015];
    view.fit = narrow ? (name === 'inspect' ? Math.min(0.98, (gap[1] - gap[0] - 12) / (innerWidth * 0.8)) : name === 'hero' ? Math.min(0.84, (0.56 * h - 94) / (innerWidth * 0.93)) : 0.9) : name === 'hero' ? 0.86 : name === 'inspect' ? Math.min(0.8, 0.9 - bar) : 0.84;
    if (name !== 'inspect') view.zoom = 1;
    return true;
  }

  function overlay() {
    const { stage: name, t } = view;
    const f = t < 0.08 ? 0 : t < 0.64 ? 1 : t < 0.85 ? 2 : 3;
    phases.forEach((li, i) => li.classList.toggle('on', i === f));
    const on = name === 'explode' && stage.now.explode > 0.6;
    tags.classList.toggle('on', on);
    if (on) tagList.forEach((el, i) => {
      const [x, y] = stage.project(...anchors[i]);
      el.style.transform = `translate(${clamp(x, 8, innerWidth - 90)}px, ${y}px) translate(-50%, -50%)`;
    });
  }

  const resize = () => {
    stage.resize(canvas.clientWidth, canvas.clientHeight);
    measure();
  };
  addEventListener('resize', resize);
  resize();
  await stage.load(source);
  read();
  let before = performance.now();
  stage.renderer.setAnimationLoop((now) => {
    const ms = Math.max(now - before, 1), dt = Math.min(ms / 1000, 0.05), dragging = pointers.size > 0;
    before = now;
    if (!read()) return;
    stage.adapt(ms, dragging || view.stage !== 'inspect' || stage.goal || stage.spin.lengthSq() > 0.01);
    stage.frame(dt, dragging);
    if (!canvas.classList.contains('ready')) { canvas.classList.add('ready'); document.body.classList.add('live'); }
    overlay();
  });
}
