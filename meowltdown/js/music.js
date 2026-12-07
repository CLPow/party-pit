import { audioCtx, holdAudio } from './fx.js';

const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (n) => {
  const m = n.match(/^([A-G]#?)(\d)$/);
  return 440 * 2 ** ((NOTE[m[1]] + (Number(m[2]) + 1) * 12 - 69) / 12);
};
const semi = (f, s) => f * 2 ** (s / 12);

const MINOR = [['D3', 'F3', 'A3', 'C4'], ['G2', 'A#2', 'D3', 'F3'], ['A#2', 'D3', 'F3', 'A3'], ['A2', 'C#3', 'E3', 'G3']];
const MAJOR = [['F3', 'A3', 'C4', 'E4'], ['A#2', 'D3', 'F3', 'A3'], ['G2', 'A#2', 'D3', 'F3'], ['C3', 'E3', 'G3', 'A#3']];
const GLOCK = ['D5', 'F5', 'A5', 'C6', 'A5', 'G5', 'F5', 'E5'];
const LEAD = ['A4', 'C5', 'D5', 'F5', 'E5', 'D5', 'C#5', 'A4'];

const SONGS = {
  lobby: { bpm: 96, swing: 0.18, chords: MINOR },
  play: { bpm: 108, swing: 0.16, chords: MINOR },
  victory: { bpm: 116, swing: 0.12, chords: MAJOR, bars: 8, then: 'lobby' },
};
const TIER_BPM = [108, 108, 112, 120, 126];

const coarse = matchMedia('(pointer: coarse)').matches;
let volume = coarse ? 0 : 0.35;
try {
  const v = localStorage.getItem('mow-music');
  if (v !== null) volume = Math.max(0, Math.min(1, Number(v)));
} catch { /* storage unavailable */ }

let ctx = null;
let bus = null;
let timer = null;
let mood = 'lobby';
let wanted = 'lobby';
let tier = 0;
let wantTier = 0;
let step = 0;
let bar = 0;
let barsInMood = 0;
let nextTime = 0;
let noiseBuf = null;
let duckUntil = 0;
let duckLevel = 1;

function graph() {
  if (bus) return true;
  ctx = audioCtx();
  if (!ctx) return false;
  bus = ctx.createGain();
  bus.gain.value = 0;
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 6000;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  bus.connect(warm).connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

function osc(f, t, dur, { type = 'triangle', vol = 0.05, attack = 0.005, release = 0.12, cutoff = 0, glide = 0, vib = 0 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  if (glide) { o.frequency.setValueAtTime(glide, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); } else o.frequency.value = f;
  if (vib) {
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    l.frequency.value = 5.5;
    lg.gain.value = f * 0.012;
    l.connect(lg).connect(o.frequency);
    l.start(t);
    l.stop(t + dur + release * 2);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.setTargetAtTime(0.0001, t + Math.max(attack, dur - release), release / 3);
  let node = o.connect(g);
  if (cutoff) {
    const fl = ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = cutoff;
    node = node.connect(fl);
  }
  node.connect(bus);
  o.start(t);
  o.stop(t + dur + release * 2);
}

function hit(t, { vol = 0.1, dur = 0.05, type = 'highpass', f = 7000, q = 0.7 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter();
  fl.type = type;
  fl.frequency.value = f;
  fl.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl).connect(g).connect(bus);
  src.start(t, Math.random() * 0.8, dur + 0.02);
}

function kick(t, vol) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + 0.22);
}

function bpm() {
  return mood === 'play' ? TIER_BPM[tier] : SONGS[mood].bpm;
}

function schedule(t) {
  const song = SONGS[mood];
  const six = 60 / bpm() / 4;
  const chords = song.chords;
  const chord = chords[bar % chords.length];
  const next = chords[(bar + 1) % chords.length];
  const at = t + (step % 2 === 1 ? song.swing * six : 0);
  const T = mood === 'play' ? tier : mood === 'victory' ? 2 : 0;
  const doom = mood === 'play' && T === 4;
  const root = freq(chord[0]) / 2;
  if (step % 4 === 0) {
    const beat = step / 4;
    const walk = [root, semi(root, 7), semi(root, 12), semi(freq(next[0]) / 2, -1)][beat];
    if (!doom || beat % 2 === 0) osc(walk, at, six * 3.2, { type: 'triangle', vol: 0.12, attack: 0.008, release: 0.08, cutoff: 900 });
  }
  if (!doom && (step === 2 || step === 6 || step === 10 || step === 14)) {
    chord.slice(1).forEach((n, i) => osc(freq(n) * 2, at + i * 0.004, six * 0.9, { type: 'triangle', vol: 0.022, attack: 0.002, release: 0.06, cutoff: 2600 }));
  }
  if (T >= 1 && !doom && bar % 2 === 0 && (step === 0 || step === 6 || step === 12)) {
    const n = GLOCK[(bar * 3 + step / 6) % GLOCK.length];
    osc(freq(n) * 2, at, six * 3, { type: 'sine', vol: 0.03, attack: 0.002, release: 0.3 });
  }
  if (T >= 1 && mood === 'play' && (step === 5 || step === 13)) hit(at, { vol: 0.05, dur: 0.008, type: 'bandpass', f: 3200, q: 3 });
  if (T >= 2 && !doom && step % 8 === 0) {
    const n = LEAD[(bar * 2 + step / 8) % LEAD.length];
    osc(freq(n), at, six * 7, { type: 'sine', vol: 0.03, attack: 0.08, release: 0.25, glide: semi(freq(n), -2), vib: 1 });
  }
  if (T >= 3 && !doom && bar % 4 === 3 && (step === 0 || step === 3)) {
    chord.forEach((n) => osc(freq(n) * 2, at, six * 1.6, { type: 'sawtooth', vol: 0.018, attack: 0.01, release: 0.08, cutoff: 1500 }));
  }
  if (doom) {
    if (step === 0 || step === 3) kick(at, 0.32);
    if (step === 0) {
      osc(freq('D5'), at, six * 8, { type: 'sine', vol: 0.02, attack: 0.3, release: 0.3, glide: freq('A4') });
      osc(freq('A4'), at + six * 8, six * 8, { type: 'sine', vol: 0.02, attack: 0.3, release: 0.3, glide: freq('D5') });
    }
    if (step % 2 === 0) hit(at, { vol: 0.012 + step * 0.002, dur: 0.03 });
    return;
  }
  const brush = T >= 2 ? 0.05 : 0.035;
  if (step === 0 || step === 10) kick(at, 0.2 + T * 0.03);
  if (step === 4 || step === 12) hit(at, { vol: T >= 2 ? 0.07 : 0.045, dur: T >= 2 ? 0.09 : 0.16, type: 'bandpass', f: T >= 2 ? 2200 : 1500, q: 0.7 });
  if (step % (T >= 3 ? 1 : 2) === 0) hit(at, { vol: step % 4 === 2 ? brush : brush * 0.6, dur: T >= 3 ? 0.025 : 0.05, f: 7500 });
}

function loop() {
  if (!ctx) return;
  while (nextTime < ctx.currentTime + 0.15) {
    if (step === 0) {
      const song = SONGS[mood];
      barsInMood++;
      if (song.bars && barsInMood > song.bars) {
        mood = song.then;
        wanted = song.then;
        barsInMood = 1;
      } else if (wanted !== mood && (bar % 2 === 0 || wanted === 'victory')) {
        mood = wanted;
        bar = 0;
        barsInMood = 1;
      }
      if (tier !== wantTier) tier = wantTier > tier + 1 ? tier + 1 : wantTier;
    }
    schedule(nextTime);
    nextTime += 60 / bpm() / 4;
    step = (step + 1) % 16;
    if (step === 0) bar++;
  }
  const target = document.hidden ? 0 : volume * (performance.now() < duckUntil ? duckLevel : 1);
  bus.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
}

function start() {
  if (timer || volume <= 0 || !graph()) return;
  if (ctx.state === 'suspended') ctx.resume();
  nextTime = ctx.currentTime + 0.1;
  step = 0;
  bar = 0;
  barsInMood = 0;
  timer = setInterval(loop, 40);
  holdAudio('music', true);
}

function stop() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
  holdAudio('music', false);
  if (bus) bus.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
}

export function setMood(m) {
  if (!SONGS[m]) return;
  if (m === 'victory' && (wanted === 'victory' || mood === 'victory')) return;
  wanted = m;
  if (m === 'victory') barsInMood = 0;
}

export function setDanger(frac, cards = 99) {
  wantTier = cards <= 3 || frac > 0.6 ? 4 : frac > 0.35 ? 3 : frac > 0.2 ? 2 : frac > 0.1 ? 1 : 0;
}

export function kickMusic() {
  if (volume > 0) start();
}

export const getMusicVolume = () => volume;
export function setMusicVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  try { localStorage.setItem('mow-music', String(volume)); } catch { /* storage unavailable */ }
  if (volume > 0) start();
  else stop();
}

function duckFor(level, ms) {
  const now = performance.now();
  if (now < duckUntil && duckLevel <= level) { duckUntil = Math.max(duckUntil, now + ms); return; }
  duckLevel = level;
  duckUntil = now + ms;
}

export function duck(strength) {
  if (strength > 0.04) duckFor(0.4, 500);
}
export const duckHard = (ms = 1600) => duckFor(0.25, ms);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
  else if (volume > 0 && bus) start();
});

export const musicStatus = () => ({ running: !!timer, mood, wanted, tier, bar, gain: bus ? +bus.gain.value.toFixed(3) : 0, ctx: ctx ? ctx.state : 'none', volume });
