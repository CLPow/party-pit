import { ui, confetti, setUiVolume, uiVolume } from '../../shared/paper.js';

let ctx = null;
let muted = false;
try { muted = localStorage.getItem('mmcc-muted') === '1'; } catch { /* storage unavailable */ }

export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem('mmcc-muted', v ? '1' : '0'); } catch { /* storage unavailable */ }
  if (v) setUiVolume(0);
  else if (!uiVolume()) setUiVolume(0.7);
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur = 0.12, type = 'sine', vol = 0.12, when = 0, slide = 0) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const paper = (k) => { if (!muted) ui(k); };

export const sfx = {
  unlock: () => { if (!muted) ac(); },
  deal: () => paper('rustle'),
  flip: () => { paper('peel'); tone(520, 0.06, 'triangle', 0.04, 0.03); },
  select: () => paper('tap'),
  deselect: () => tone(380, 0.06, 'triangle', 0.05),
  play: () => { paper('rustle'); tone(300, 0.1, 'triangle', 0.05, 0.02, 300); },
  submitted: () => paper('tap'),
  pop: () => paper('pop'),
  tick: () => tone(1200, 0.03, 'square', 0.025),
  judge: () => { tone(392, 0.15, 'triangle', 0.07); tone(523, 0.2, 'triangle', 0.07, 0.12); },
  stamp: () => paper('stamp'),
  win: () => paper('reveal'),
  fanfare: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.06, i * 0.12)),
  chat: () => paper('pop'),
  title: () => paper('peel'),
};

export function buzz(ms = 15) {
  try { if (navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(ms); } catch { /* not supported */ }
}

export function burst(el, n = 40) {
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  confetti(r ? r.left + r.width / 2 : innerWidth / 2, r ? r.top + r.height / 3 : innerHeight / 3, n);
}

export function floatSticker(text, label, fromEl, cls = '') {
  const layer = document.getElementById('floaters');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'floater ' + cls;
  el.innerHTML = '<span class="fe"></span><span class="fl"></span>';
  el.querySelector('.fe').textContent = text;
  if (label) el.querySelector('.fl').textContent = label;
  else el.querySelector('.fl').remove();
  const r = fromEl && fromEl.offsetParent !== null ? fromEl.getBoundingClientRect() : null;
  el.style.left = (r ? r.left + r.width / 2 : innerWidth * (0.2 + Math.random() * 0.6)) + 'px';
  el.style.top = (r ? r.top : innerHeight - 120) + 'px';
  el.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 120)}px`);
  el.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 40)}deg`);
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1700);
}
