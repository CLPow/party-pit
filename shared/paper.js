import { particleScale } from './perf.js';

const COLORS = ['#ff5c8a', '#2e86de', '#ffd166', '#06d6a0', '#ff8c42', '#8e6cff'];
const SHAPES = ['50%', '2px', '50% 0 50% 0', '0 50% 0 50%'];

export function tilt(id, max = 1.6) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return (((h % 1000) + 1000) % 1000) / 1000 * max * 2 - max;
}

export function confetti(x = innerWidth / 2, y = innerHeight / 3, n = 36) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const count = Math.max(6, Math.round(n * (particleScale ? particleScale() : 1)));
  const box = document.createElement('div');
  box.className = 'pp-confetti';
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const a = Math.random() * Math.PI * 2;
    const d = 120 + Math.random() * 260;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = COLORS[i % COLORS.length];
    p.style.borderRadius = SHAPES[i % SHAPES.length];
    p.style.setProperty('--x', `${Math.cos(a) * d}px`);
    p.style.setProperty('--y', `${Math.sin(a) * d + 220}px`);
    p.style.setProperty('--r', `${(Math.random() - 0.5) * 900}deg`);
    p.style.setProperty('--d', `${1.1 + Math.random() * 0.7}s`);
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2000);
}

export function note(msg, ms = 2800) {
  let box = document.querySelector('.pp-toasts');
  if (!box) {
    box = document.createElement('div');
    box.className = 'pp-toasts';
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  const bar = [...document.querySelectorAll('.sh-top')].find((b) => b.offsetParent || getComputedStyle(b).position === 'fixed');
  const r = bar && bar.getBoundingClientRect();
  box.style.top = r && r.bottom > 0 ? `${Math.round(r.bottom + 8)}px` : '';
  const el = document.createElement('div');
  el.className = 'pp-note';
  el.textContent = msg;
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 300);
}

export function sheet(html, { onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'pp-sheet-back';
  back.innerHTML = `<div class="pp-sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  const opener = document.activeElement;
  let open = true;
  const onKey = (e) => {
    if (e.key === 'Escape' && back === [...document.querySelectorAll('.pp-sheet-back')].pop()) { e.preventDefault(); close(); }
  };
  const close = () => {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', onKey);
    back.remove();
    if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
    onClose && onClose();
  };
  const at = Date.now();
  back.addEventListener('click', (e) => { if (e.target === back && Date.now() - at > 400) close(); });
  back.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  const sh = back.firstElementChild;
  const h = sh.querySelector('h1, h2, h3');
  if (h) { h.id = h.id || `pp-sheet-h${at}`; sh.setAttribute('aria-labelledby', h.id); }
  sh.focus({ preventScroll: true });
  return { el: sh, close };
}

let actx = null;
function ctx() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = new C();
  }
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  clearTimeout(ctx.t);
  ctx.t = setTimeout(() => actx && actx.state === 'running' && actx.suspend().catch(() => {}), 6000);
  return actx;
}

function noise(c, dur, { lp = 3000, hp = 200, gain = 0.2, at = 0 } = {}) {
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.6);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f1 = c.createBiquadFilter();
  f1.type = 'lowpass';
  f1.frequency.value = lp;
  const f2 = c.createBiquadFilter();
  f2.type = 'highpass';
  f2.frequency.value = hp;
  const g = c.createGain();
  g.gain.value = gain * vol;
  s.connect(f1).connect(f2).connect(g).connect(c.destination);
  s.start(c.currentTime + at);
}

function tone(c, f, dur, { type = 'sine', gain = 0.15, at = 0, to = 0 } = {}) {
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f * (0.97 + Math.random() * 0.06), t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

let vol = (() => { try { const v = localStorage.getItem('pp-ui-sfx'); return v === null ? 0.7 : Number(v); } catch { return 0.7; } })();
export const uiVolume = () => vol;
export function setUiVolume(v) {
  vol = Math.max(0, Math.min(1, v));
  try { localStorage.setItem('pp-ui-sfx', String(vol)); } catch { /* storage unavailable */ }
}

const SOUNDS = {
  tap: (c) => noise(c, 0.05, { lp: 4500, hp: 1200, gain: 0.12 }),
  rustle: (c) => { noise(c, 0.18, { lp: 5000, hp: 900, gain: 0.14 }); noise(c, 0.12, { lp: 4000, hp: 1500, gain: 0.08, at: 0.08 }); },
  stamp: (c) => { tone(c, 120, 0.18, { gain: 0.25, to: 60 }); noise(c, 0.08, { lp: 900, hp: 80, gain: 0.25 }); },
  peel: (c) => noise(c, 0.22, { lp: 7000, hp: 2500, gain: 0.08 }),
  scribble: (c) => { for (let i = 0; i < 4; i++) noise(c, 0.05, { lp: 6000, hp: 2000, gain: 0.06, at: i * 0.06 }); },
  pop: (c) => tone(c, 520, 0.12, { type: 'triangle', gain: 0.14, to: 900 }),
  success: (c) => { tone(c, 660, 0.14, { type: 'triangle', gain: 0.13 }); tone(c, 990, 0.2, { type: 'triangle', gain: 0.12, at: 0.1 }); },
  error: (c) => tone(c, 240, 0.25, { type: 'square', gain: 0.06, to: 160 }),
  reveal: (c) => [523, 659, 784, 1047].forEach((f, i) => tone(c, f, 0.18, { type: 'triangle', gain: 0.11, at: i * 0.07 })),
};

export function ui(k) {
  if (!vol) return;
  const c = ctx();
  if (!c) return;
  try { SOUNDS[k]?.(c); } catch { /* audio failed */ }
}

function hScroller(el) {
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth <= el.clientWidth + 2) continue;
    const ox = getComputedStyle(el).overflowX;
    if ((ox === 'auto' || ox === 'scroll') && el.scrollHeight <= el.clientHeight + 2) return el;
  }
  return null;
}
addEventListener('wheel', (e) => {
  if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const el = hScroller(e.target);
  if (!el) return;
  const max = el.scrollWidth - el.clientWidth;
  if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
  e.preventDefault();
  el.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 32 : 1);
}, { passive: false });
