import { particleScale } from './quality.js';

const coarse = matchMedia('(pointer: coarse)').matches;
let actx = null;
let sfxBus = null;
let noiseBuf = null;
let sfxVol = coarse ? 0.5 : 0.8;
let sfxHook = null;
try {
  const v = localStorage.getItem('mow-sfx');
  if (v !== null) sfxVol = Math.max(0, Math.min(1, Number(v)));
} catch { /* storage unavailable */ }

export const isMuted = () => sfxVol === 0;
export const getSfxVolume = () => sfxVol;
export function setSfxVolume(v) {
  sfxVol = Math.max(0, Math.min(1, v));
  try { localStorage.setItem('mow-sfx', String(sfxVol)); } catch { /* storage unavailable */ }
  if (sfxBus) sfxBus.gain.value = sfxVol;
}
export const onSfx = (fn) => { sfxHook = fn; };
export const calm = () => document.body.classList.contains('calm') || document.body.classList.contains('q-low') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function ctx() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = new C();
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    sfxBus = actx.createGain();
    sfxBus.gain.value = sfxVol;
    sfxBus.connect(comp).connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  lastUse = performance.now();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}

let lastUse = 0;
const holds = new Set();
export function holdAudio(key, on) {
  if (on) { holds.add(key); ctx(); } else holds.delete(key);
}
setInterval(() => {
  if (!actx || actx.state !== 'running' || holds.size) return;
  if (document.hidden || performance.now() - lastUse > 10000) actx.suspend().catch(() => {});
}, 3000);
document.addEventListener('pointerdown', () => { if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); }, { passive: true });
export const unlockAudio = () => ctx();
export const audioCtx = () => ctx();

const vary = (f) => f * (0.97 + Math.random() * 0.06);

function tone(freq, dur = 0.12, { type = 'sine', vol = 0.12, when = 0, slide = 0, attack = 0.006, cut = 0 } = {}) {
  if (!sfxVol) return;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n = o.connect(g);
  if (cut) {
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    n = n.connect(f);
  }
  n.connect(sfxBus);
  o.start(t);
  o.stop(t + dur + 0.05);
  if (sfxHook) sfxHook(vol);
}

function noise(dur = 0.1, { vol = 0.1, when = 0, type = 'highpass', f = 1800, f2 = 0, q = 0.8, attack = 0.004 } = {}) {
  if (!sfxVol) return;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + when;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const fl = a.createBiquadFilter();
  fl.type = type;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  fl.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl).connect(g).connect(sfxBus);
  src.start(t, Math.random() * 1.2, dur + 0.05);
  if (sfxHook) sfxHook(vol);
}

const pluck = (f, when = 0, vol = 0.07, dur = 0.18) => { tone(vary(f), dur, { type: 'triangle', vol, when, attack: 0.003 }); tone(vary(f * 2), dur * 0.5, { type: 'sine', vol: vol * 0.3, when, attack: 0.002 }); };
const flick = (when = 0, vol = 0.08) => noise(0.035, { vol, f: 4200 + Math.random() * 1500, type: 'bandpass', q: 1.4, when });
const crumple = (n, spread, vol) => { for (let i = 0; i < n; i++) noise(0.03 + Math.random() * 0.05, { vol: vol * (0.5 + Math.random() * 0.5), f: 900 + Math.random() * 3500, type: 'bandpass', q: 1.8, when: Math.random() * spread }); };

export const sfx = {
  unlock: () => ctx(),
  click: () => noise(0.015, { vol: 0.16, f: 3600, type: 'bandpass', q: 3 }),
  select: () => { pluck(880, 0, 0.06, 0.1); flick(0, 0.05); },
  deselect: () => pluck(587, 0, 0.05, 0.1),
  card: () => noise(0.09, { vol: 0.1, f: 2400, f2: 900, type: 'bandpass', q: 1.1 }),
  flip: () => { noise(0.04, { vol: 0.1, f: 4800, type: 'highpass' }); pluck(700, 0.02, 0.03, 0.08); },
  deal: () => { for (let i = 0; i < 7; i++) flick(i * 0.05, 0.07); },
  draw: () => { noise(0.1, { vol: 0.09, f: 1300, f2: 3600, type: 'bandpass' }); pluck(587, 0.06, 0.05, 0.12); },
  safe: () => { pluck(880, 0, 0.06, 0.14); pluck(1175, 0.08, 0.05, 0.2); },
  pop: () => tone(vary(620), 0.08, { vol: 0.07, slide: 520 }),
  play: () => { noise(0.06, { vol: 0.2, f: 1800, type: 'lowpass' }); tone(170, 0.1, { vol: 0.16, slide: -80 }); },
  hiss: (depth = 1) => {
    const up = Math.min(3, depth) - 1;
    noise(0.42 + up * 0.08, { vol: 0.28 + up * 0.05, f: 3600 + up * 600, f2: 5600, type: 'bandpass', q: 1.4, attack: 0.025 });
    if (up >= 2) noise(0.5, { vol: 0.14, f: 2600, f2: 4200, type: 'bandpass', q: 0.9, when: 0.04 });
    noise(0.05, { vol: 0.22, f: 1600, type: 'lowpass', when: 0.02 });
  },
  stamp: () => { tone(120, 0.16, { vol: 0.3, slide: -60 }); noise(0.07, { vol: 0.22, f: 700, type: 'lowpass' }); },
  zap: () => {
    tone(1300, 0.16, { type: 'sawtooth', vol: 0.05, slide: -1000, cut: 3000 });
    for (let i = 0; i < 5; i++) noise(0.02, { vol: 0.08, f: 3000 + Math.random() * 3000, type: 'bandpass', q: 3, when: 0.04 + i * 0.035 });
    tone(90, 0.25, { vol: 0.18, slide: -40, when: 0.03 });
  },
  nap: () => { pluck(784, 0, 0.05, 0.3); pluck(659, 0.16, 0.05, 0.3); pluck(523, 0.32, 0.05, 0.45); },
  shuffle: () => { for (let i = 0; i < 14; i++) flick(i * 0.035, 0.06); },
  peek: () => { tone(1800, 0.14, { vol: 0.04 }); tone(2700, 0.2, { vol: 0.03, when: 0.05 }); noise(0.16, { vol: 0.03, f: 7000, type: 'highpass', when: 0.04 }); },
  steal: () => { noise(0.16, { vol: 0.1, f: 700, f2: 4200, type: 'bandpass', q: 1 }); pluck(1320, 0.12, 0.05, 0.2); pluck(1760, 0.18, 0.04, 0.2); },
  reverse: () => { tone(400, 0.22, { type: 'triangle', vol: 0.06, slide: 500 }); tone(900, 0.22, { type: 'triangle', vol: 0.05, slide: -500, when: 0.18 }); },
  geiger: (n = 1) => { for (let i = 0; i < n; i++) noise(0.006, { vol: 0.25, f: 3000 + Math.random() * 1500, type: 'bandpass', q: 3, when: Math.random() * 0.08 }); },
  alarm: () => { for (let i = 0; i < 2; i++) { tone(988, 0.14, { type: 'triangle', vol: 0.06, when: i * 0.3 }); tone(740, 0.14, { type: 'triangle', vol: 0.06, when: i * 0.3 + 0.15 }); } },
  klaxon: () => { for (let i = 0; i < 2; i++) tone(233, 0.3, { type: 'sawtooth', vol: 0.07, slide: 120, when: i * 0.36, cut: 1400 }); },
  riser: (dur = 0.6) => { noise(dur, { vol: 0.09, f: 400, f2: 5000, type: 'bandpass', q: 2, attack: dur * 0.85 }); },
  freeze: () => {
    noise(0.5, { vol: 0.16, f: 8000, f2: 3000, type: 'highpass', attack: 0.01 });
    [2093, 2637, 3136, 3951].forEach((f, i) => tone(f, 0.5, { vol: 0.03, when: 0.06 + i * 0.06 }));
  },
  shimmer: () => [1568, 2093, 2637].forEach((f, i) => tone(f, 0.3, { vol: 0.03, when: i * 0.05 })),
  boom: (big = false, loud = true) => {
    const k = big ? 1.3 : 1;
    crumple(loud ? 16 : 6, 0.35 * k, 0.16);
    if (loud) tone(95, 0.7 * k, { vol: 0.42, slide: -55, attack: 0.004 });
    noise(0.6 * k, { vol: loud ? 0.4 : 0.15, f: 1800, f2: 120, type: 'lowpass', q: 0.5, attack: 0.003 });
    for (let i = 0; i < 5; i++) tone(vary(2600 + i * 400), 0.12, { vol: 0.025, when: 0.25 + Math.random() * 0.4 });
  },
  implode: () => noise(0.7, { vol: 0.25, f: 200, f2: 4000, type: 'bandpass', q: 1.5, attack: 0.6 }),
  tick: () => { tone(1500, 0.03, { vol: 0.06 }); noise(0.01, { vol: 0.08, f: 3000, type: 'bandpass', q: 4 }); },
  turn: () => { pluck(587, 0, 0.07, 0.16); pluck(880, 0.09, 0.07, 0.24); tone(1760, 0.3, { vol: 0.025, when: 0.14 }); },
  chat: () => tone(vary(760), 0.05, { vol: 0.05 }),
  win: () => { [587, 698, 880, 1175, 880, 1175, 1397].forEach((f, i) => pluck(f, i * 0.1, 0.06, 0.25)); [2349, 2794].forEach((f, i) => tone(f, 0.5, { vol: 0.025, when: 0.7 + i * 0.1 })); },
  lose: () => { tone(330, 0.3, { type: 'sawtooth', vol: 0.05, slide: -40, cut: 900 }); tone(262, 0.5, { type: 'sawtooth', vol: 0.05, slide: -60, when: 0.28, cut: 800 }); },
};

let geigerTimer = null;
let geigerRate = 0;
export function geiger(rate) {
  geigerRate = rate;
  if (rate <= 0) { clearTimeout(geigerTimer); geigerTimer = null; return; }
  if (geigerTimer) return;
  const step = () => {
    if (geigerRate <= 0) { geigerTimer = null; return; }
    sfx.geiger(1 + Math.floor(Math.random() * Math.min(3, geigerRate / 6)));
    geigerTimer = setTimeout(step, Math.max(40, (1000 / geigerRate) * (0.4 + Math.random() * 1.2)));
  };
  step();
}

export function buzz(ms = 15) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* not supported */ }
}

const layer = () => document.getElementById('fxLayer');
const BITS = ['50%', '2px', '50% 0 50% 0', '0 50% 0 50%'];

export function burst(x, y, { color = '#06d6a0', n = 12, ring = true, size = 120 } = {}) {
  const g = window.gsap;
  const box = layer();
  if (!g || !box || calm()) return;
  if (ring) {
    const r = document.createElement('div');
    r.className = 'fx-ring';
    r.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;--rc:${color}`;
    box.appendChild(r);
    g.fromTo(r, { scale: 0.2, opacity: 1 }, { scale: 1.5, opacity: 0, duration: 0.42, ease: 'power2.out', onComplete: () => r.remove() });
  }
  const count = Math.round(n * particleScale());
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.className = 'fx-bit';
    p.style.cssText = `left:${x}px;top:${y}px;background:${Array.isArray(color) ? color[i % color.length] : i % 3 ? color : '#fffdf6'};border-radius:${BITS[i % 4]}`;
    box.appendChild(p);
    const a = Math.random() * Math.PI * 2;
    const d = size * (0.5 + Math.random() * 0.8);
    g.fromTo(p, { x: 0, y: 0, rotation: 0, opacity: 1 }, { x: Math.cos(a) * d, y: Math.sin(a) * d + 30, rotation: (Math.random() - 0.5) * 500, opacity: 0, duration: 0.5 + Math.random() * 0.3, ease: 'power2.out', onComplete: () => p.remove() });
  }
}

export function flash(color = '#fffdf6', dur = 0.3, peak = 0.85) {
  const g = window.gsap;
  const el = document.getElementById('flash');
  if (!g || !el) return;
  el.style.background = color;
  g.killTweensOf(el);
  if (calm()) peak = Math.min(peak, 0.35);
  g.fromTo(el, { opacity: peak }, { opacity: 0, duration: dur, ease: 'power2.out' });
}

export function shake(el, power = 8, dur = 0.4) {
  const g = window.gsap;
  if (!g || !el || calm()) return;
  g.killTweensOf(el, 'x,y');
  const tl = g.timeline({ onComplete: () => g.set(el, { x: 0, y: 0 }) });
  const n = Math.max(3, Math.round(dur / 0.05));
  for (let i = 0; i < n; i++) {
    const k = power * (1 - i / n);
    tl.to(el, { x: (Math.random() - 0.5) * 2 * k, y: (Math.random() - 0.5) * 2 * k, duration: 0.05, ease: 'none' });
  }
}

export function center(el) {
  if (!el) return { x: innerWidth / 2, y: innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function floatEmoji(emoji, label, fromEl) {
  const box = document.getElementById('floaters');
  const g = window.gsap;
  if (!box || !g) return;
  const el = document.createElement('div');
  el.className = 'floater';
  el.innerHTML = '<span class="fe"></span><span class="fl"></span>';
  el.querySelector('.fe').textContent = emoji;
  el.querySelector('.fl').textContent = label || '';
  const c = center(fromEl);
  el.style.left = c.x + 'px';
  el.style.top = c.y + 'px';
  box.appendChild(el);
  g.fromTo(el, { scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'back.out(3)' });
  g.to(el, { y: -(110 + Math.random() * 60), x: (Math.random() - 0.5) * 80, rotation: (Math.random() - 0.5) * 30, duration: 1.6, ease: 'power1.out' });
  g.to(el, { opacity: 0, duration: 0.4, delay: 1.2, onComplete: () => el.remove() });
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
