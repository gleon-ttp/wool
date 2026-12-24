// Il nome in testata è fatto di puntini: toccandolo se ne staccano un po', cadono e tornano a richiudere le lettere.
// Le parti non toccate restano disegnate con i contorni veri; si toglie solo la casella di ogni puntino in volo.
import { GLYPHS, WORD, WIDTH, ASCENT } from './intro.js?v=5c8c4839';
import { SCAN } from './objects.js?v=5c8c4839';

const STEP = 1.1, SIDE = 60, ABOVE = 30, BELOW = 130; // pixel: lato di un puntino e spazio attorno al nome in cui può volare
const FLY = '#' + SCAN.toString(16).padStart(6, '0');

export function livingName(name) {
  const header = name.parentElement, canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  if (!g) return;
  canvas.className = 'dust'; canvas.setAttribute('aria-hidden', 'true'); header.append(canvas);
  let word = null, dots = [], key = '', w = 0, h = 0, ratio = 1, running = false, before = 0, last = null;

  // Contorni e puntini, ricalcolati solo se cambiano corpo o densità dello schermo
  function measure() {
    const range = document.createRange(); range.selectNodeContents(name);
    const r = range.getBoundingClientRect(), top = header.getBoundingClientRect(), size = parseFloat(getComputedStyle(name).fontSize);
    canvas.style.left = `${r.left - top.left - SIDE}px`; canvas.style.top = `${r.top - top.top - ABOVE}px`;
    ratio = Math.min(devicePixelRatio || 1, 3);
    if (key === `${size} ${ratio}`) return;
    key = `${size} ${ratio}`; 
    const base = ABOVE + r.height / 2 + (ASCENT - 0.544) * size, k = size / 1000;
    w = SIDE * 2 + WIDTH * size; h = ABOVE + r.height + BELOW;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
    word = new Path2D();
    for (const [c, x] of WORD) word.addPath(new Path2D(GLYPHS[c]), new DOMMatrix([k, 0, 0, -k, SIDE + x * size, base]));
    dots = []; g.setTransform(1, 0, 0, 1, 0, 0);
    const full = (x, y) => g.isPointInPath(word, x, y, 'evenodd');
    for (let y = base - size * 0.75; y < base + 2; y += STEP) for (let x = SIDE - 1; x < w - SIDE + 2; x += STEP) {
      const e = STEP / 2;
      if (full(x, y) || full(x - e, y - e) || full(x + e, y - e) || full(x - e, y + e) || full(x + e, y + e)) dots.push({ hx: x, hy: y, x, y, vx: 0, vy: 0, wait: 0, out: false });
    }
  }

  function touch(e, strong) {
    if (document.documentElement.classList.contains('landing')) return; // il nome si sta ancora formando
    if (!running) measure();
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, ms = last ? Math.max(e.timeStamp - last.t, 4) : 16;
    const mx = last ? ((x - last.x) / ms) * 1000 : 0, my = last ? ((y - last.y) / ms) * 1000 : 0, reach = strong ? 21 : 12;
    last = { x, y, t: e.timeStamp };
    for (const d of dots) {
      const dx = d.x - x, dy = d.y - y, far = Math.hypot(dx, dy) || 1;
      if (far > reach || (!strong && d.out) || Math.random() > (strong ? 1 : 0.32) * (1 - (far / reach) ** 2)) continue;
      const push = (30 + Math.random() * 90) * (strong ? 1 : 0.4);
      d.vx += (dx / far) * push + Math.max(Math.min(mx, 600), -600) * 0.12 * Math.random();
      d.vy += (dy / far) * push * 0.6 + Math.max(Math.min(my, 600), -600) * 0.12 * Math.random();
      d.wait = 0.3 + Math.random() * 0.75; d.out = true;
    }
    if (!running && dots.some((d) => d.out)) { running = true; before = performance.now(); requestAnimationFrame(frame); }
  }

  function frame(now) {
    const dt = Math.min((now - before) / 1000, 0.034); before = now;
    let flying = 0;
    // Sulla sezione scura il nome è chiaro, e i puntini in volo pure
    const ink = getComputedStyle(header).color, fly = header.dataset.tone === 'processes' ? '#8fe0b6' : FLY;
    for (const d of dots) {
      if (!d.out) continue;
      if (d.wait > 0) { // cade, come una goccia che rallenta
        d.wait -= dt; d.vy += 300 * dt;
        const drag = Math.exp(-2.4 * dt); d.vx *= drag; d.vy *= drag;
      } else { // risale verso il suo posto, con una molla morbida
        const s = Math.exp(-9 * dt);
        d.vx = (d.vx + (d.hx - d.x) * 70 * dt) * s; d.vy = (d.vy + (d.hy - d.y) * 70 * dt) * s;
        if (Math.hypot(d.hx - d.x, d.hy - d.y) < 0.5 && Math.hypot(d.vx, d.vy) < 14) { d.x = d.hx; d.y = d.hy; d.vx = d.vy = 0; d.out = false; continue; }
      }
      d.x += d.vx * dt; d.y += d.vy * dt; flying++;
    }
    g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
    if (!flying) { running = false; name.classList.remove('loose'); return; }
    name.classList.add('loose');
    g.fillStyle = ink; g.fill(word, 'evenodd');
    const e = STEP / 2;
    for (const d of dots) if (d.out) g.clearRect(d.hx - e, d.hy - e, STEP, STEP);
    for (const d of dots) if (d.out) { // blu in volo, del colore del nome quando è quasi arrivato
      g.fillStyle = d.wait > 0 || Math.hypot(d.hx - d.x, d.hy - d.y) > 5 ? fly : ink;
      g.fillRect(d.x - e, d.y - e, STEP, STEP);
    }
    requestAnimationFrame(frame);
  }

  name.addEventListener('pointerdown', (e) => { last = null; touch(e, true); });
  name.addEventListener('pointermove', (e) => touch(e, false));
  for (const type of ['pointerleave', 'pointerup', 'pointercancel']) name.addEventListener(type, () => { last = null; });
}
