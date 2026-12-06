import { getNarrate, narrate as ttsNarrate } from './fx.js';

const cache = new Map();
let queue = [];
let playing = null;
let gen = 0;
let subEl = null;
let subTimer = 0;

function clip(lang, key) {
  const k = `${lang}/${key}`;
  if (!cache.has(k)) {
    const a = new Audio(`audio/${lang}/${key}.mp3`);
    a.preload = 'auto';
    cache.set(k, a);
  }
  return cache.get(k);
}

export function preload(lang, keys) {
  for (const k of keys) clip(lang, k);
}

function showSub(text) {
  if (!subEl) {
    subEl = document.createElement('div');
    subEl.className = 'narr-sub';
    document.body.appendChild(subEl);
  }
  subEl.textContent = text;
  subEl.classList.add('on');
  clearTimeout(subTimer);
  subTimer = setTimeout(() => subEl.classList.remove('on'), Math.max(2600, text.length * 160));
}

function next(g) {
  if (g !== gen) return;
  const item = queue.shift();
  if (!item) { playing = null; return; }
  const a = item.audio;
  playing = a;
  a.currentTime = 0;
  a.onended = () => next(g);
  a.onerror = () => next(g);
  const p = a.play();
  if (p && p.catch) p.catch(() => next(g));
}

export function stop() {
  gen++;
  queue = [];
  if (playing) { try { playing.pause(); } catch { /* ignore */ } }
  playing = null;
  try { speechSynthesis.cancel(); } catch { /* unsupported */ }
}

export function say({ seq, text, sub }, lang, { voice = true } = {}) {
  if (sub || text) showSub(sub || text);
  if (!voice || !getNarrate()) return;
  stop();
  const g = gen;
  if (seq && seq.length) {
    queue = seq.map((k) => ({ audio: clip(lang, k) }));
    next(g);
  } else if (text) ttsNarrate(text, lang);
}

export const seat = (n) => `n${n}`;
