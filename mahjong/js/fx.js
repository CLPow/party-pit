import { ui, uiVolume, setUiVolume } from '../../shared/paper.js';

let actx = null;
let bus = null;
let lastUse = 0;

export const getSfxVolume = () => uiVolume();
export function setSfxVolume(v) {
  setUiVolume(v);
  if (bus) bus.gain.value = uiVolume();
}

function ctx() {
  if (!actx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    actx = new C();
    bus = actx.createGain();
    bus.gain.value = uiVolume();
    bus.connect(actx.destination);
  }
  lastUse = performance.now();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
export const unlockAudio = () => ctx();

setInterval(() => {
  if (actx && actx.state === 'running' && (document.hidden || performance.now() - lastUse > 8000)) actx.suspend().catch(() => {});
}, 3000);

function tone(f, dur = 0.12, { type = 'sine', v = 0.1, when = 0, slide = 0 } = {}) {
  if (!uiVolume()) return;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const coin = (when = 0) => { tone(1568, 0.06, { type: 'triangle', v: 0.05, when }); tone(2093, 0.12, { type: 'triangle', v: 0.045, when: when + 0.05 }); };

function clack(when = 0, v = 0.09) {
  if (!uiVolume()) return;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + when;
  const n = Math.floor(a.sampleRate * 0.05);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5);
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 2400 + Math.random() * 500;
  f.Q.value = 2.5;
  const g = a.createGain();
  g.gain.value = v * 4;
  s.connect(f).connect(g).connect(bus);
  s.start(t);
  tone(1150 + Math.random() * 120, 0.05, { type: 'triangle', v: v * 0.5, when });
}

export const sfx = {
  tap: () => ui('tap'),
  lift: () => clack(0, 0.04),
  clack: () => clack(),
  draw: () => clack(0, 0.05),
  claim: () => { ui('stamp'); clack(0.05, 0.1); clack(0.11, 0.08); },
  kong: () => { ui('stamp'); [0, 0.06, 0.12, 0.18].forEach((w) => clack(w, 0.09)); },
  flower: () => { ui('pop'); },
  bite: () => { ui('peel'); coin(0.05); coin(0.15); },
  turn: () => ui('success'),
  stamp: () => ui('stamp'),
  coin: () => { ui('rustle'); coin(0.02); },
  win: () => { ui('reveal'); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.26, { type: 'triangle', v: 0.06, when: 0.25 + i * 0.11 })); },
  draw0: () => tone(330, 0.3, { type: 'triangle', v: 0.05, slide: -120 }),
  bad: () => ui('error'),
  tick: () => tone(1500, 0.03, { type: 'square', v: 0.02 }),
};

export function buzz(p) { try { navigator.vibrate?.(p); } catch { /* unsupported */ } }
