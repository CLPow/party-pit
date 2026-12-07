
let actx = null;
let muted = false;
try { muted = localStorage.getItem('tt-muted') === '1'; } catch { /* storage unavailable */ }

let sfxVol = 0.9;
try { const v = localStorage.getItem('tt-sfx'); if (v !== null) sfxVol = Math.max(0, Math.min(1, Number(v))); } catch { /* storage unavailable */ }
if (muted) sfxVol = 0;
let sfxGain = null;
let sfxHook = null;

export const isMuted = () => sfxVol === 0;
export function setMuted(m) { setSfxVolume(m ? 0 : 0.9); }
export const getSfxVolume = () => sfxVol;
export function setSfxVolume(v) {
  sfxVol = Math.max(0, Math.min(1, v));
  muted = sfxVol === 0;
  if (sfxGain) sfxGain.gain.setTargetAtTime(sfxVol, actx.currentTime, 0.03);
  try {
    localStorage.setItem('tt-sfx', String(sfxVol));
    localStorage.setItem('tt-muted', muted ? '1' : '0');
  } catch { /* storage unavailable */ }
}
export const onSfx = (fn) => { sfxHook = fn; };

function out(c) {
  if (!sfxGain) {
    sfxGain = c.createGain();
    sfxGain.gain.value = sfxVol;
    sfxGain.connect(c.destination);
  }
  return sfxGain;
}

function ctx() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = new C();
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
export const unlockAudio = () => ctx();
export const audioCtx = () => ctx();

function tone(f, d, { type = 'sine', vol = 0.12, at = 0, to = null, attack = 0.005 } = {}) {
  if (muted) return;
  const c = ctx();
  if (!c) return;
  if (sfxHook) sfxHook(vol);
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out(c));
  o.start(t);
  o.stop(t + d + 0.05);
}

let noiseBuf = null;
function noise(d, { vol = 0.1, at = 0, freq = 2000, q = 1, type = 'bandpass' } = {}) {
  if (muted) return;
  const c = ctx();
  if (!c) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(f).connect(g).connect(out(c));
  src.start(t, Math.random() * 0.5, d + 0.05);
}

export const sfx = {
  click() { tone(720, 0.05, { type: 'triangle', vol: 0.06 }); },
  pop() { tone(380, 0.1, { vol: 0.09, to: 980 }); },
  select() { tone(660, 0.06, { type: 'triangle', vol: 0.07 }); },
  rotate() { noise(0.08, { vol: 0.08, freq: 2400, q: 3 }); tone(520, 0.05, { type: 'triangle', vol: 0.04, at: 0.03 }); },
  deal() { for (let i = 0; i < 5; i++) noise(0.05, { at: i * 0.06, vol: 0.06, freq: 3200, type: 'highpass' }); },
  dig() {
    noise(0.16, { vol: 0.32, freq: 320, type: 'lowpass' });
    tone(150, 0.14, { type: 'triangle', vol: 0.14, to: 90 });
    noise(0.1, { vol: 0.08, freq: 2600, q: 2, at: 0.05 });
  },
  clank() { tone(1250, 0.22, { type: 'square', vol: 0.04, to: 900 }); tone(1870, 0.25, { type: 'square', vol: 0.025, at: 0.02 }); noise(0.1, { vol: 0.15, freq: 4200, q: 6 }); },
  fix() { [660, 880, 1320].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.07, at: i * 0.07 })); },
  rumble() {
    noise(0.9, { vol: 0.45, freq: 140, type: 'lowpass' });
    tone(70, 0.8, { type: 'sawtooth', vol: 0.12, to: 40 });
    for (let i = 0; i < 6; i++) noise(0.06, { at: 0.15 + i * 0.09 + Math.random() * 0.05, vol: 0.12, freq: 900 + Math.random() * 1500, q: 3 });
  },
  boom() { noise(1.2, { vol: 0.7, freq: 110, type: 'lowpass' }); tone(55, 1, { type: 'sawtooth', vol: 0.18, to: 30 }); noise(0.4, { vol: 0.2, freq: 2400, at: 0.05 }); },
  splash() { noise(0.6, { vol: 0.22, freq: 900, q: 0.6 }); tone(300, 0.3, { vol: 0.05, to: 120, at: 0.1 }); },
  bats() { for (let i = 0; i < 10; i++) tone(2800 + Math.random() * 1600, 0.04, { type: 'square', vol: 0.02, at: i * 0.05 }); },
  peek() { tone(520, 0.2, { vol: 0.07, to: 780 }); tone(1040, 0.3, { vol: 0.04, at: 0.15 }); },
  flip() { noise(0.12, { vol: 0.1, freq: 3000, type: 'highpass' }); tone(440, 0.1, { type: 'triangle', vol: 0.06, at: 0.06, to: 660 }); },
  rock() { tone(196, 0.3, { type: 'triangle', vol: 0.1, to: 140 }); noise(0.25, { vol: 0.15, freq: 400, type: 'lowpass' }); },
  gold() {
    [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.08, at: i * 0.08 }));
    for (let i = 0; i < 12; i++) tone(2400 + Math.random() * 1800, 0.08, { type: 'sine', vol: 0.03, at: 0.3 + i * 0.05 });
  },
  coin() { tone(1320, 0.06, { type: 'square', vol: 0.03 }); tone(1980, 0.16, { type: 'square', vol: 0.03, at: 0.05 }); },
  turn() { tone(660, 0.16, { vol: 0.1 }); tone(990, 0.3, { vol: 0.1, at: 0.12 }); },
  tick() { tone(1800, 0.03, { type: 'square', vol: 0.025 }); },
  reveal() { tone(110, 0.9, { type: 'sawtooth', vol: 0.06, to: 220 }); [330, 415, 494].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.06, at: 0.5 + i * 0.12 })); },
  sting() { [392, 370, 311, 233].forEach((f, i) => tone(f, 0.28, { type: 'sawtooth', vol: 0.05, at: i * 0.16, to: f * 0.9 })); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.6 : 0.16, { type: 'sawtooth', vol: 0.045, at: i * 0.11 })); },
  fail() { [392, 311, 233].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', vol: 0.06, at: i * 0.2, to: f * 0.85 })); },
  whoosh() { noise(0.35, { vol: 0.12, freq: 900, q: 0.7 }); },
  chat() { tone(1500, 0.06, { vol: 0.04 }); tone(2000, 0.06, { vol: 0.03, at: 0.05 }); },
};

const calm = () => document.body.classList.contains('q-low') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function layer() {
  let l = document.getElementById('fxLayer');
  if (!l) { l = document.createElement('div'); l.id = 'fxLayer'; l.className = 'fx-layer'; document.body.append(l); }
  return l;
}

export function burst(x, y, { colors = ['#d9b98a', '#8c6a48', '#f4ead8'], n = 12, spread = 70 } = {}) {
  if (calm()) return;
  const box = document.createElement('div');
  box.className = 'bits';
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const a = Math.random() * Math.PI * 2;
    const d = spread * (0.4 + Math.random() * 0.8);
    p.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d * 0.6 + 40).toFixed(0)}px;--r:${((Math.random() - 0.5) * 540).toFixed(0)}deg`;
    box.append(p);
  }
  layer().append(box);
  setTimeout(() => box.remove(), 800);
}

export const center = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

export function floatText(x, y, text, { size = 24 } = {}) {
  const d = document.createElement('div');
  d.className = 'float-text';
  d.textContent = text;
  d.style.cssText = `left:${x}px;top:${y}px;font-size:${size}px`;
  layer().append(d);
  setTimeout(() => d.remove(), 1400);
}

export function shake(el) {
  if (!el || calm()) return;
  el.classList.remove('tt-shake');
  void el.offsetWidth;
  el.classList.add('tt-shake');
  setTimeout(() => el.classList.remove('tt-shake'), 420);
}
