import { addStrings, t, getLang } from './i18n.js';

addStrings({
  zh: { v_nosup: '这个浏览器不支持语音。', v_listen: '没有麦克风权限，你以旁听身份加入了通话。', v_allow: '允许麦克风权限才能说话。', v_noptt: '这个浏览器不支持按住说话。', v_blocked: '麦克风被拦截了，去浏览器设置里允许才能说话。', v_hold: '说话时要一直按住 🎙️。', v_long: '这条语音太长了。', v_aria: '语音：按住说话，点一下进通话', v_title: '按住说话 · 点一下进通话', v_cancel: '✕ 松手取消', v_send: '松手发送', v_drag: '滑开取消', v_name: '语音', v_talking: '{who} 在说话。', v_help: '在游戏里任何地方按住 🎙️ 就能发语音，松手前滑开就取消。', v_leave: '退出通话', v_unmute: '开麦', v_muteme: '闭麦', v_join: '加入通话', v_incall: '通话中', v_muted: '已静音', v_mute: '静音', v_alone: '还没有其他人。', v_done: '好了' },
  en: { v_nosup: 'Voice is not supported in this browser.', v_listen: 'No microphone access, so you joined the call as a listener.', v_allow: 'Allow microphone access to talk.', v_noptt: 'Push-to-talk is not supported in this browser.', v_blocked: 'Microphone access was blocked. Allow it in your browser settings to talk.', v_hold: 'Hold the 🎙️ button while you talk.', v_long: 'That message was too long.', v_aria: 'Voice: hold to talk, tap for the live call', v_title: 'Hold to talk · tap for live call', v_cancel: '✕ Let go to cancel', v_send: 'let go to send', v_drag: 'drag away to cancel', v_name: 'Voice', v_talking: '{who} talking.', v_help: 'Hold the 🎙️ button anywhere in the game to send a voice message; drag away before letting go to cancel.', v_leave: 'Leave call', v_unmute: 'Unmute', v_muteme: 'Mute me', v_join: 'Join live call', v_incall: 'in call', v_muted: 'Muted', v_mute: 'Mute', v_alone: 'No one else is here yet.', v_done: 'Done' },
});

const RATE = 16000;
const FRAME = 1600;
const VAD = 0.012;
const HOLD = 4;
const CLIP_MAX_MS = 10000;
const MAX_LEAD = 0.6;

const noop = () => {};
let o = null;
let sendFn = null;
let ownCtx = null;
let inCall = false;
let selfMuted = false;
let stream = null;
let capNode = null;
let sink = null;
let src = null;
let acc = new Float32Array(0);
let hold = 0;
let seq = 0;
let hereTimer = null;
let rec = null;
let recStart = 0;
let recCap = null;
let recCancel = false;
let clipQueue = [];
let clipPlaying = false;
let voiceGain = null;
const peers = new Map();
const present = new Map();
const blocked = new Set();
const talking = new Map();
export const stats = { tx: 0, rx: 0, played: 0, clipsTx: 0, clipsRx: 0, listenOnly: false };
window.__ppVoice = stats;

export function initVoice(opts) {
  o = { toast: noop, onSpeaking: noop, onChange: noop, onClip: noop, duck: noop, hold: noop, sfx: {}, volume: () => 0.9, players: () => [], ...opts };
  mountUi();
}

export function bindVoice(fn) { sendFn = fn; refresh(); }
export function unbindVoice() {
  if (inCall) leaveCall(true);
  sendFn = null;
  present.clear();
  peers.clear();
  refresh();
}
export const voiceCtx = () => o;
export const voiceOn = () => !!(o && sendFn && o.enabled());
const send = (m) => { if (sendFn) sendFn(m); };
const me = () => o.me();
const sfx = (k) => { try { o.sfx[k]?.(); } catch { /* sound failed */ } };

function audioCtx() {
  if (o.audioCtx) return o.audioCtx();
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ownCtx) ownCtx = new AC();
  if (ownCtx.state === 'suspended') ownCtx.resume().catch(noop);
  return ownCtx;
}

export const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
export const isInCall = () => inCall;
export const isSelfMuted = () => selfMuted;
export const isBlocked = (pid) => blocked.has(pid);
export const inCallSet = () => {
  const now = Date.now();
  const out = new Set();
  for (const [pid, at] of present) if (now - at < 25000) out.add(pid);
  if (inCall) out.add(me());
  return out;
};

export function toggleBlock(pid) {
  if (blocked.has(pid)) blocked.delete(pid);
  else blocked.add(pid);
  refresh();
  return blocked.has(pid);
}

function gainNode() {
  const ctx = audioCtx();
  if (!ctx) return null;
  if (!voiceGain || voiceGain.context !== ctx) {
    voiceGain = ctx.createGain();
    voiceGain.connect(ctx.destination);
  }
  voiceGain.gain.value = Math.max(0.6, o.volume() + 0.3);
  return voiceGain;
}

const BIAS = 0x84;
const CLIP = 32635;
function mulawEncode(sample) {
  let s = Math.max(-1, Math.min(1, sample)) * 32767;
  const sign = s < 0 ? 0x80 : 0;
  if (s < 0) s = -s;
  s = Math.min(CLIP, s) + BIAS;
  let exp = 7;
  for (let mask = 0x4000; (s & mask) === 0 && exp > 0; exp--, mask >>= 1);
  const man = (s >> (exp + 3)) & 0x0f;
  return ~(sign | (exp << 4) | man) & 0xff;
}
const DECODE = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const u = ~i & 0xff;
  const sign = u & 0x80;
  const exp = (u >> 4) & 0x07;
  const man = u & 0x0f;
  let s = ((man << 3) + BIAS) << exp;
  s -= BIAS;
  DECODE[i] = (sign ? -s : s) / 32768;
}

function toB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function fromB64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function resample(input, from) {
  if (from === RATE) return input;
  const ratio = from / RATE;
  const n = Math.floor(input.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

function onCapture(chunk, rate) {
  const r = resample(chunk, rate);
  const merged = new Float32Array(acc.length + r.length);
  merged.set(acc);
  merged.set(r, acc.length);
  acc = merged;
  while (acc.length >= FRAME) {
    const frame = acc.subarray(0, FRAME);
    acc = acc.slice(FRAME);
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    const rms = Math.sqrt(sum / frame.length);
    if (rms > VAD) hold = HOLD;
    if (hold <= 0 || selfMuted) continue;
    hold--;
    const bytes = new Uint8Array(frame.length);
    for (let i = 0; i < frame.length; i++) bytes[i] = mulawEncode(frame[i]);
    send({ t: 'vo', k: 'f', from: me(), s: seq++, d: toB64(bytes), lv: Math.min(1, rms * 8) });
    stats.tx++;
    speaking(me(), Math.min(1, rms * 8));
  }
}

const WORKLET = `class PpCap extends AudioWorkletProcessor { constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; } process(inputs) { const ch = inputs[0] && inputs[0][0]; if (!ch) return true; this.buf.set(ch, this.n); this.n += ch.length; if (this.n + 128 > this.buf.length) { const out = this.buf.slice(0, this.n); this.port.postMessage(out, [out.buffer]); this.n = 0; } return true; } } registerProcessor('pp-cap', PpCap);`;
const workletReady = new WeakMap();

async function micStream() {
  if (stream && stream.getAudioTracks().some((t) => t.readyState === 'live')) return stream;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  return stream;
}

export async function joinCall() {
  if (inCall) return true;
  if (!voiceOn()) return false;
  if (!supported()) { o.toast(t('v_nosup'), 'bad'); return false; }
  const ctx = audioCtx();
  if (!ctx) return false;
  let mic = true;
  try { await micStream(); } catch { mic = false; }
  stats.listenOnly = !mic;
  inCall = true;
  o.hold('voice', true);
  selfMuted = !mic;
  acc = new Float32Array(0);
  send({ t: 'vo', k: 'join', from: me() });
  hereTimer = setInterval(() => send({ t: 'vo', k: 'here', from: me() }), 10000);
  if (!mic) {
    o.toast(t('v_listen'), 'bad');
    refresh();
    return true;
  }
  src = ctx.createMediaStreamSource(stream);
  sink = ctx.createGain();
  sink.gain.value = 0;
  sink.connect(ctx.destination);
  try {
    if (!ctx.audioWorklet) throw new Error('no worklet');
    if (!workletReady.has(ctx)) workletReady.set(ctx, ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))));
    await workletReady.get(ctx);
    capNode = new AudioWorkletNode(ctx, 'pp-cap');
    capNode.port.onmessage = (e) => onCapture(e.data, ctx.sampleRate);
  } catch {
    capNode = ctx.createScriptProcessor(2048, 1, 1);
    capNode.onaudioprocess = (e) => onCapture(e.inputBuffer.getChannelData(0).slice(0), ctx.sampleRate);
  }
  src.connect(capNode);
  capNode.connect(sink);
  sfx('turn');
  refresh();
  return true;
}

export function leaveCall(silent = false) {
  if (!inCall) return;
  inCall = false;
  o.hold('voice', false);
  clearInterval(hereTimer);
  try { src && src.disconnect(); capNode && capNode.disconnect(); sink && sink.disconnect(); } catch { /* already disconnected */ }
  if (capNode && capNode.port) capNode.port.onmessage = null;
  capNode = null;
  src = null;
  if (!rec) releaseMic();
  if (!silent) send({ t: 'vo', k: 'leave', from: me() });
  for (const p of peers.values()) p.next = 0;
  refresh();
}

function releaseMic() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
}

export function toggleSelfMute() {
  if (stats.listenOnly) { o.toast(t('v_allow'), 'bad'); return true; }
  selfMuted = !selfMuted;
  refresh();
  return selfMuted;
}

export async function startPTT() {
  if (rec || !voiceOn()) return false;
  if (!supported() || !window.MediaRecorder) { o.toast(t('v_noptt'), 'bad'); return false; }
  let s;
  try { s = await micStream(); } catch { o.toast(t('v_blocked'), 'bad'); return false; }
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const r = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
  const chunks = [];
  rec = r;
  recCancel = false;
  recStart = Date.now();
  r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  r.onstop = () => {
    clearTimeout(recCap);
    const dur = Date.now() - recStart;
    rec = null;
    if (!inCall) releaseMic();
    refresh();
    if (recCancel) { recCancel = false; sfx('click'); return; }
    if (dur < 400) { o.toast(t('v_hold')); return; }
    const blob = new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' });
    const fr = new FileReader();
    fr.onload = () => {
      const d = String(fr.result);
      if (d.length > 215000) { o.toast(t('v_long'), 'bad'); return; }
      send({ t: 'vo', k: 'clip', from: me(), d, dur });
      stats.clipsTx++;
      sfx('pop');
    };
    fr.readAsDataURL(blob);
  };
  recCap = setTimeout(() => stopPTT(), CLIP_MAX_MS);
  r.start();
  sfx('click');
  refresh();
  return true;
}

export function stopPTT() {
  if (rec && rec.state === 'recording') rec.stop();
}
export function cancelPTT() {
  if (!rec) return;
  recCancel = true;
  stopPTT();
}
export const isRecording = () => !!rec;
export const recElapsed = () => (rec ? Date.now() - recStart : 0);

function playFrame(from, d, lv) {
  const ctx = audioCtx();
  const g = gainNode();
  if (!ctx || !g) return;
  const bytes = fromB64(d);
  const buf = ctx.createBuffer(1, bytes.length, RATE);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < bytes.length; i++) ch[i] = DECODE[bytes[i]];
  const p = peers.get(from) || { next: 0 };
  peers.set(from, p);
  const now = ctx.currentTime;
  if (p.next < now + 0.04 || p.next > now + MAX_LEAD) p.next = now + 0.12;
  const node = ctx.createBufferSource();
  node.buffer = buf;
  node.connect(g);
  node.start(p.next);
  stats.played++;
  const at = (p.next - now) * 1000;
  p.next += buf.duration;
  setTimeout(() => speaking(from, lv || 0.4), Math.max(0, at));
  o.duck(0.2);
}

function nextClip() {
  if (clipPlaying || !clipQueue.length) return;
  const { from, d, dur } = clipQueue.shift();
  clipPlaying = true;
  const a = new Audio(d);
  a.volume = Math.min(1, Math.max(0.6, o.volume() + 0.3));
  const pulse = setInterval(() => { speaking(from, 0.35 + Math.random() * 0.5); o.duck(0.2); }, 120);
  const done = () => { clearInterval(pulse); clipPlaying = false; speaking(from, 0); setTimeout(nextClip, 150); };
  a.onended = done;
  a.onerror = done;
  setTimeout(() => { if (clipPlaying && !a.ended) { a.pause(); done(); } }, (dur || CLIP_MAX_MS) + 2500);
  o.onClip(from);
  a.play().catch(done);
}

export function handle(m) {
  if (!o || !m || typeof m.from !== 'string' || m.from === me()) return;
  if (!o.enabled()) return;
  if (m.k === 'join' || m.k === 'here') { present.set(m.from, Date.now()); if (m.k === 'join') refresh(); return; }
  if (m.k === 'leave') { present.delete(m.from); peers.delete(m.from); refresh(); return; }
  if (blocked.has(m.from)) return;
  if (m.k === 'f' && typeof m.d === 'string' && m.d.length < 4000) {
    if (!present.has(m.from)) { present.set(m.from, Date.now()); refresh(); } else present.set(m.from, Date.now());
    stats.rx++;
    if (inCall) playFrame(m.from, m.d, m.lv);
    return;
  }
  if (m.k === 'clip' && typeof m.d === 'string' && /^data:audio\//.test(m.d)) {
    stats.clipsRx++;
    if (clipQueue.length > 8) clipQueue.shift();
    clipQueue.push({ from: m.from, d: m.d, dur: Math.min(CLIP_MAX_MS, Number(m.dur) || CLIP_MAX_MS) });
    nextClip();
  }
}

export function validVoice(m) {
  if (!m || m.t !== 'vo' || typeof m.k !== 'string' || typeof m.from !== 'string' || m.from.length > 64) return false;
  if (m.k === 'f') return typeof m.d === 'string' && m.d.length < 4000 && /^[A-Za-z0-9+/=]+$/.test(m.d);
  if (m.k === 'clip') return typeof m.d === 'string' && m.d.length < 220000 && /^data:audio\/[\w.+-]+(;[\w=.+-]+)*;base64,[A-Za-z0-9+/=]+$/.test(m.d);
  return ['join', 'here', 'leave'].includes(m.k);
}

export function cleanVoice(m) {
  return { t: 'vo', k: m.k, from: m.from, s: m.s, d: m.d, lv: m.lv, dur: m.dur };
}

function speaking(pid, lv) {
  o.onSpeaking(pid, lv);
  if (!ui) return;
  if (lv > 0.02) {
    if (!talking.has(pid)) { talking.set(pid, Date.now()); paintTalk(); }
    else talking.set(pid, Date.now());
  }
}

let ui = null;
let refreshQueued = false;
function refresh() {
  if (!o) return;
  o.onChange();
  if (!ui || refreshQueued) return;
  refreshQueued = true;
  requestAnimationFrame(() => { refreshQueued = false; renderButtons(); });
}

const STYLE = `
[data-ppv] { position: relative; touch-action: none; -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
[data-ppv][hidden] { display: none !important; }
[data-ppv] .ppv-n { position: absolute; top: -5px; right: -5px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; border: 1.5px solid var(--ink, #2b2a4c); background: var(--yellow, #ffd166); color: var(--ink, #2b2a4c); font: 800 10px/13px var(--display, "Baloo 2", system-ui, sans-serif); text-align: center; pointer-events: none; }
[data-ppv].ppv-live .ppv-n { background: var(--green, #06d6a0); }
[data-ppv] .ppv-m { position: absolute; bottom: -4px; right: -4px; font-size: 10px; line-height: 1; pointer-events: none; }
[data-ppv].ppv-live { box-shadow: inset 0 0 0 3px var(--green, #06d6a0) !important; }
[data-ppv].ppv-speak { box-shadow: inset 0 0 0 3px var(--green, #06d6a0), 0 0 0 3px rgba(6,214,160,.35) !important; }
[data-ppv].ppv-rec { background: var(--red, #ef476f) !important; color: #fff !important; box-shadow: 0 0 0 4px rgba(239,71,111,.3) !important; }
[data-ppv].ppv-rec.ppv-cancel { background: var(--ink-mute, #8d89ad) !important; box-shadow: none !important; }
.ppv-talk { box-shadow: 0 0 0 3px var(--green, #06d6a0), 0 0 0 6px rgba(6,214,160,.3) !important; }
.ppv-pill { position: fixed; left: 50%; top: calc(env(safe-area-inset-top) + 62px); transform: translateX(-50%); z-index: 1200; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 7px 14px 9px; border-radius: 999px; background: var(--paper-2, #fffdf6); border: 2px solid var(--ink, #2b2a4c); color: var(--ink, #2b2a4c); font: 800 13px/1.2 var(--display, "Baloo 2", system-ui, sans-serif); white-space: nowrap; pointer-events: none; box-shadow: 3px 4px 0 rgba(43,42,76,.28); animation: ppvIn .15s ease-out; }
.ppv-pill.cancel { background: var(--paper-3, #efe2c8); }
.ppv-pill i { display: block; width: 100%; height: 3px; border-radius: 2px; background: var(--red, #ef476f); transform-origin: left; animation: ppvBar 10s linear forwards; }
.ppv-pill.cancel i { visibility: hidden; }
@keyframes ppvBar { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes ppvIn { from { opacity: 0; transform: translate(-50%, -6px); } }
.ppv-sheet { position: fixed; inset: 0; z-index: 1100; background: rgba(43,42,76,.45); display: grid; place-items: center; padding: 16px; animation: ppvFade .15s ease-out; }
@keyframes ppvFade { from { opacity: 0; } }
.ppv-card { width: min(380px, 100%); max-height: 80vh; overflow: auto; background: var(--paper-2, #fffdf6); color: var(--ink, #2b2a4c); border: 2px solid var(--ink, #2b2a4c); border-radius: 18px; padding: 16px; font: 14px/1.4 var(--body, Nunito, system-ui, sans-serif); box-shadow: 5px 7px 0 rgba(43,42,76,.28); }
.ppv-card h3 { margin: 0 0 4px; font: 800 1.2rem/1.2 var(--display, "Baloo 2", system-ui, sans-serif); }
.ppv-card p { margin: 0 0 12px; color: var(--ink-soft, #5e5b86); font-size: .85rem; }
.ppv-acts { display: flex; gap: 8px; margin-bottom: 12px; }
.ppv-acts button { flex: 1; min-height: 48px; border-radius: 14px; border: 2px solid var(--ink, #2b2a4c); background: var(--paper-2, #fffdf6); color: var(--ink, #2b2a4c); font: 800 14px var(--display, "Baloo 2", system-ui, sans-serif); cursor: pointer; box-shadow: 3px 4px 0 rgba(43,42,76,.28); }
.ppv-acts button:active, .ppv-close:active { transform: translate(2px, 3px); box-shadow: 1px 1px 0 rgba(43,42,76,.28); }
.ppv-acts .go { background: var(--green, #06d6a0); }
.ppv-acts .off { background: var(--red, #ef476f); color: #fff; }
.ppv-row { display: flex; align-items: center; gap: 8px; padding: 8px 4px; border-top: 2px dashed rgba(43,42,76,.18); }
.ppv-row b { flex: 1; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ppv-row i { font-style: normal; font-size: .75rem; font-weight: 700; color: #079b75; }
.ppv-row button, .ppv-close { border: 2px solid var(--ink, #2b2a4c); background: var(--paper-2, #fffdf6); color: var(--ink, #2b2a4c); border-radius: 12px; padding: 7px 12px; min-height: 44px; font: 800 13px var(--display, "Baloo 2", system-ui, sans-serif); cursor: pointer; }
.ppv-row button.x { background: var(--red, #ef476f); color: #fff; }
.ppv-close { position: sticky; bottom: 0; margin-top: 10px; width: 100%; padding: 10px; font-size: 15px; background: var(--yellow, #ffd166); box-shadow: 3px 4px 0 rgba(43,42,76,.28); }
@media (prefers-reduced-motion: reduce) { .ppv-pill, .ppv-sheet { animation: none; } .ppv-pill i { animation-duration: 0s; } }
`;

const HOLD_MS = 220;
const MOVE_PX = 14;
const CANCEL_PX = 70;
let gesture = null;
let pill = null;
let recTick = null;
let sheet = null;

const buttons = () => document.querySelectorAll('[data-ppv]');

function mountUi() {
  if (ui) return;
  const style = document.createElement('style');
  style.textContent = STYLE + (o.css || '');
  document.head.appendChild(style);
  ui = true;
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointermove', onMove, true);
  document.addEventListener('pointerup', onUp(true), true);
  document.addEventListener('pointercancel', onUp(false), true);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-ppv]')) e.preventDefault(); }, true);
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-ppv]')) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('keyup', onKeyUp, true);
  setInterval(() => { renderButtons(); paintTalk(); }, 1000);
  renderButtons();
}

function beginPtt(g) {
  if (g.mode !== 'pending') return;
  g.mode = 'ptt';
  try { navigator.vibrate?.(12); } catch { /* no haptics */ }
  startPTT().then((ok) => {
    if (!ok) { g.mode = 'dead'; return; }
    if (g.released) { if (g.cancel) cancelPTT(); else stopPTT(); }
  });
}

function onDown(e) {
  const b = e.target.closest?.('[data-ppv]');
  if (!b || gesture || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault();
  e.stopPropagation();
  audioCtx();
  try { b.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  const g = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: 'pending', cancel: false, released: false, el: b };
  gesture = g;
  g.timer = setTimeout(() => beginPtt(g), HOLD_MS);
}

function onMove(e) {
  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  const d = Math.hypot(e.clientX - g.x, e.clientY - g.y);
  if (g.mode === 'pending' && d > MOVE_PX) { clearTimeout(g.timer); g.mode = 'moved'; }
  if (g.mode === 'ptt') {
    const c = d > CANCEL_PX;
    if (c !== g.cancel) { g.cancel = c; renderPill(); renderButtons(); }
  }
}

const onUp = (tap) => (e) => {
  const g = gesture;
  if (!g || e.pointerId !== g.id) return;
  gesture = null;
  clearTimeout(g.timer);
  e.stopPropagation();
  if (g.mode === 'pending' && tap) openSheet();
  if (g.mode === 'ptt') { g.released = true; if (rec) { if (g.cancel) cancelPTT(); else stopPTT(); } }
};

let keyG = null;
function onKey(e) {
  const b = e.target.closest?.('[data-ppv]');
  if (!b) return;
  if (e.key === 'Enter') { e.preventDefault(); openSheet(); return; }
  if (e.key !== ' ') return;
  e.preventDefault();
  if (e.repeat || keyG) return;
  keyG = { mode: 'pending', cancel: false, released: false };
  beginPtt(keyG);
}
function onKeyUp(e) {
  if (e.key !== ' ' || !keyG) return;
  e.preventDefault();
  keyG.released = true;
  if (rec) stopPTT();
  keyG = null;
}

function renderButtons() {
  if (!ui) return;
  const on = voiceOn() && supported();
  if (!on) { if (inCall) leaveCall(true); if (sheet) sheet.remove(); sheet = null; }
  const n = on ? inCallSet().size : 0;
  const speak = [...talking.keys()].some((pid) => pid !== me());
  const cancel = !!(gesture && gesture.cancel);
  const inner = (n && (!inCall || n > 1) ? `<span class="ppv-n">${n}</span>` : '') + (inCall && selfMuted ? '<span class="ppv-m">🔇</span>' : '');
  for (const b of buttons()) {
    if (b.hidden === on) b.hidden = !on;
    if (!on) continue;
    if (!b._icon) b._icon = b.innerHTML;
    if (b._lang !== getLang()) { b._lang = getLang(); b.setAttribute('aria-label', t('v_aria')); b.title = t('v_title'); }
    const h = b._icon + inner;
    if (b._h !== h) { b.innerHTML = h; b._h = h; }
    b.classList.toggle('ppv-live', inCall);
    b.classList.toggle('ppv-speak', speak && !rec);
    b.classList.toggle('ppv-rec', !!rec);
    b.classList.toggle('ppv-cancel', !!rec && cancel);
  }
  renderPill();
  if (sheet) sheet._draw();
}

function renderPill() {
  clearTimeout(recTick);
  if (!rec) { if (pill) { pill.remove(); pill = null; } return; }
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'ppv-pill';
    pill.innerHTML = '<span></span><i></i>';
    document.body.appendChild(pill);
  }
  const c = !!(gesture && gesture.cancel);
  pill.classList.toggle('cancel', c);
  const s = Math.floor(recElapsed() / 1000);
  pill.firstChild.textContent = c ? t('v_cancel') : `🔴 0:${String(s).padStart(2, '0')} · ${t('v_send')}${gesture ? ' · ' + t('v_drag') : ''}`;
  recTick = setTimeout(renderPill, 1020 - (recElapsed() % 1000));
}

function paintTalk() {
  if (!ui) return;
  const now = Date.now();
  let changed = false;
  for (const [pid, at] of talking) if (now - at > 900) { talking.delete(pid); changed = true; }
  const sel = o.talkSelector;
  const want = new Set();
  if (sel) for (const pid of talking.keys()) document.querySelectorAll(`${sel}[data-pid="${CSS.escape(pid)}"]`).forEach((el) => want.add(el));
  document.querySelectorAll('.ppv-talk').forEach((el) => { if (!want.has(el)) el.classList.remove('ppv-talk'); });
  want.forEach((el) => el.classList.add('ppv-talk'));
  if (changed || want.size) renderButtons();
}

const nameOf = (pid) => (o.players().find((p) => p.id === pid)?.name) || 'Someone';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function openSheet() {
  if (sheet || !voiceOn()) return;
  const back = document.createElement('div');
  back.className = 'ppv-sheet';
  sheet = back;
  back._draw = () => {
    const calls = inCallSet();
    const ps = o.players().filter((p) => p.id !== me());
    const talkers = [...talking.keys()].filter((pid) => pid !== me()).map(nameOf);
    const h = `<div class="ppv-card" role="dialog" aria-modal="true" aria-label="${t('v_name')}"><h3>🎙️ ${t('v_name')}</h3><p>${talkers.length ? `🔊 ${t('v_talking', { who: esc(talkers.join(', ')) })} ` : ''}${t('v_help')}</p><div class="ppv-acts">${inCall ? `<button type="button" data-a="call" class="off">📵 ${t('v_leave')}</button><button type="button" data-a="mute" class="${selfMuted ? 'off' : ''}">${selfMuted ? '🔇 ' + t('v_unmute') : '🎤 ' + t('v_muteme')}</button>` : `<button type="button" data-a="call" class="go">📞 ${t('v_join')}${calls.size ? ` (${calls.size})` : ''}</button>`}</div>${ps.map((p) => `<div class="ppv-row"><b>${esc(p.name)}</b>${calls.has(p.id) ? `<i>● ${t('v_incall')}</i>` : ''}<button type="button" data-b="${esc(p.id)}" class="${blocked.has(p.id) ? 'x' : ''}">${blocked.has(p.id) ? '🔇 ' + t('v_muted') : '🔊 ' + t('v_mute')}</button></div>`).join('') || `<p>${t('v_alone')}</p>`}<button type="button" class="ppv-close">${t('v_done')}</button></div>`;
    if (back._h !== h) { back.innerHTML = h; back._h = h; }
  };
  back._draw();
  back._at = Date.now();
  const close = () => { back.remove(); sheet = null; document.removeEventListener('keydown', onEsc); };
  const onEsc = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onEsc);
  back.addEventListener('click', async (e) => {
    if (e.target === back && Date.now() - back._at < 450) return;
    if (e.target === back || e.target.closest('.ppv-close')) { close(); return; }
    const a = e.target.closest('[data-a]');
    if (a?.dataset.a === 'call') { if (inCall) leaveCall(); else await joinCall(); }
    if (a?.dataset.a === 'mute') toggleSelfMute();
    const b = e.target.closest('[data-b]');
    if (b) toggleBlock(b.dataset.b);
    back._draw();
  });
  document.body.appendChild(back);
}
