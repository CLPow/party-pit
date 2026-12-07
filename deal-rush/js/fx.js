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

export const sfx = {
  tap: () => ui('tap'),
  deal: () => ui('rustle'),
  place: () => ui('stamp'),
  coin: () => { ui('rustle'); coin(0.02); },
  rent: () => { ui('rustle'); [0, 0.09, 0.18].forEach((w) => coin(w)); },
  steal: () => { ui('peel'); tone(520, 0.22, { type: 'triangle', v: 0.05, slide: -300, when: 0.04 }); },
  veto: () => { ui('stamp'); tone(220, 0.16, { type: 'square', v: 0.035, when: 0.03 }); },
  turn: () => ui('success'),
  set: () => { ui('pop'); ui('reveal'); },
  win: () => { ui('reveal'); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.26, { type: 'triangle', v: 0.06, when: 0.25 + i * 0.11 })); },
  bad: () => ui('error'),
  sheet: () => ui('rustle'),
};

export function buzz(p) { try { navigator.vibrate?.(p); } catch { /* unsupported */ } }
