let actx = null;
let bus = null;
let vol = 0.7;
let lastUse = 0;
let narrateOn = true;
try {
  const v = localStorage.getItem('hft-sfx');
  if (v !== null) vol = Math.max(0, Math.min(1, Number(v)));
  narrateOn = localStorage.getItem('hft-narrate') !== '0';
} catch { /* storage unavailable */ }

export const getSfxVolume = () => vol;
export function setSfxVolume(v) {
  vol = Math.max(0, Math.min(1, v));
  try { localStorage.setItem('hft-sfx', String(vol)); } catch { /* storage unavailable */ }
  if (bus) bus.gain.value = vol;
}
export const getNarrate = () => narrateOn;
export function setNarrate(on) {
  narrateOn = !!on;
  try { localStorage.setItem('hft-narrate', on ? '1' : '0'); } catch { /* storage unavailable */ }
  if (!on) try { speechSynthesis.cancel(); } catch { /* unsupported */ }
}

function ctx() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = new C();
    bus = actx.createGain();
    bus.gain.value = vol;
    bus.connect(actx.destination);
  }
  lastUse = performance.now();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  watchIdle();
  return actx;
}
export const unlockAudio = () => ctx();
export const audioCtx = () => ctx();

let idleTimer = 0;
function watchIdle() {
  if (idleTimer) return;
  idleTimer = setInterval(() => {
    if (!actx || actx.state !== 'running') { clearInterval(idleTimer); idleTimer = 0; return; }
    if (document.hidden || performance.now() - lastUse > 8000) actx.suspend().catch(() => {});
  }, 4000);
}

function tone(f, dur, { type = 'sine', gain = 0.25, at = 0, slide = 0 } = {}) {
  const c = ctx();
  if (!c || !vol) return;
  const t0 = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(bus);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.4, at = 0, lp = 1200 } = {}) {
  const c = ctx();
  if (!c || !vol) return;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lp;
  const g = c.createGain();
  g.gain.value = gain;
  s.connect(f).connect(g).connect(bus);
  s.start(c.currentTime + at);
}

const SOUNDS = {
  tap: () => tone(660, 0.06, { type: 'triangle', gain: 0.12 }),
  turn: () => { tone(523, 0.12, { type: 'triangle' }); tone(784, 0.16, { type: 'triangle', at: 0.1 }); },
  tick: () => tone(1200, 0.04, { type: 'square', gain: 0.05 }),
  vote: () => tone(440, 0.08, { type: 'triangle', gain: 0.15 }),
  reveal: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', at: i * 0.08, gain: 0.18 })); },
  good: () => { tone(660, 0.12, { type: 'sine' }); tone(990, 0.2, { type: 'sine', at: 0.1 }); },
  bad: () => tone(220, 0.35, { type: 'sawtooth', gain: 0.12, slide: -80 }),
  boom: () => { noise(0.9, { gain: 0.8, lp: 900 }); tone(90, 0.6, { type: 'sine', gain: 0.5, slide: -50 }); },
  spin: () => { for (let i = 0; i < 16; i++) tone(900 - i * 20, 0.03, { type: 'square', gain: 0.04, at: i * (0.05 + i * 0.012) }); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'triangle', at: i * 0.12, gain: 0.2 })); },
  night: () => { tone(330, 0.8, { type: 'sine', gain: 0.12, slide: -120 }); },
  day: () => { tone(392, 0.3, { type: 'sine', gain: 0.15 }); tone(587, 0.5, { type: 'sine', gain: 0.15, at: 0.2 }); },
};

export function sfx(k) {
  try { SOUNDS[k]?.(); } catch { /* audio failed */ }
}

export function buzz(ms = 30) {
  try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(ms); } catch { /* unsupported */ }
}

let voices = null;
function pickVoice(lang) {
  try {
    voices = voices && voices.length ? voices : speechSynthesis.getVoices();
    const want = lang === 'en' ? /^en/i : /^zh|cmn/i;
    return voices.find((v) => want.test(v.lang) && /CN|Hans|Mandarin/i.test(v.lang + v.name)) || voices.find((v) => want.test(v.lang)) || null;
  } catch { return null; }
}

export function narrate(text, lang) {
  if (!narrateOn || !text || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'en' ? 'en-GB' : 'zh-CN';
    const v = pickVoice(lang);
    if (!v && speechSynthesis.getVoices().length) return;
    if (v) u.voice = v;
    u.rate = lang === 'en' ? 0.98 : 0.95;
    u.volume = 1;
    speechSynthesis.speak(u);
  } catch { /* unsupported */ }
}
