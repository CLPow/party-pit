import { addStrings, t } from './i18n.js';
import { voiceCtx } from './voice.js';

addStrings({
  zh: { ch_title: '聊天', ch_ph: '说点什么…', ch_send: '发送', ch_empty: '还没人说话，打个招呼吧 👋', ch_slow: '慢一点～', ch_open: '打开聊天', ch_close: '关闭', ch_you: '你' },
  en: { ch_title: 'Chat', ch_ph: 'Say something…', ch_send: 'Send', ch_empty: 'No messages yet. Say hi 👋', ch_slow: 'Slow down a little', ch_open: 'Open chat', ch_close: 'Close', ch_you: 'You' },
});

export const EMOJI = ['👋', '😂', '🔥', '👏', '😱', '😈', '❤️', '🎉'];
const MAX_LEN = 120;
const GAP_MS = 1200;
const KEEP = 80;
const BAD = [
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'asshole', 'bastard', 'motherfucker',
  '傻逼', '煞笔', '沙比', '傻b', 'sb', '操你', '草你', '肏', '他妈的', '你妈', '妈的', '贱人', '婊子', '去死', '滚蛋', '屌', '鸡巴', '王八蛋', '脑残', '尼玛', '卧槽', '蠢货', '白痴', '杂种', '狗日',
  'cibai', 'cb', 'knn', 'kanina', 'lanjiao', 'pukimak', 'babi',
];
const badRe = new RegExp(BAD.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).map((w) => (/^[a-z]+$/.test(w) ? `\\b${w}\\b` : w)).join('|'), 'gi');

export function maskText(s) {
  return s.replace(badRe, (m) => '✱'.repeat([...m].length));
}

export function validChat(m) {
  if (!m || m.t !== 'ch' || typeof m.from !== 'string' || m.from.length > 64) return false;
  if (typeof m.e === 'string') return EMOJI.includes(m.e);
  return typeof m.x === 'string' && m.x.trim().length > 0 && m.x.length <= MAX_LEN * 2;
}

export function cleanChat(m) {
  const out = { t: 'ch', from: m.from, at: Date.now() };
  if (typeof m.e === 'string') out.e = m.e;
  else out.x = maskText(m.x.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN));
  return out;
}

const CSS = `
.pp-chat { display: flex; flex-direction: column; min-height: 0; gap: 8px; }
.pp-chat-feed { flex: 1 1 auto; min-height: 60px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding: 2px 2px 4px; overscroll-behavior: contain; }
.pp-chat-empty { margin: auto; color: var(--ink-mute, #8d89ad); font-size: 13px; text-align: center; padding: 12px; }
.pp-chat-msg { display: flex; gap: 6px; align-items: baseline; font-size: 14px; line-height: 1.35; animation: ppChatIn .22s ease-out both; overflow-wrap: anywhere; }
.pp-chat-msg b { flex-shrink: 0; font: 800 13px var(--display, "Baloo 2", system-ui, sans-serif); color: var(--cc, var(--accent, #2e86de)); max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-chat-msg.me b { color: var(--ink-soft, #5e5b86); }
.pp-chat-msg.emo span { font-size: 22px; line-height: 1; }
.pp-chat-form { display: flex; gap: 6px; }
.pp-chat-form input { flex: 1; min-width: 0; height: 40px; border: 2px solid var(--ink, #2b2a4c); border-radius: 12px; padding: 0 12px; background: #fff; color: #2b2a4c; font: 600 15px var(--body, Nunito, system-ui, sans-serif); }
.pp-chat-form button { height: 40px; padding: 0 14px; border: 2px solid var(--ink, #2b2a4c); border-radius: 12px; background: var(--accent, #2e86de); color: var(--on-accent, #fff); font: 800 14px var(--display, "Baloo 2", system-ui, sans-serif); cursor: pointer; }
.pp-chat-emo { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; }
.pp-chat-emo button { width: auto; min-width: 0; height: 36px; border: 2px solid var(--ink, #2b2a4c); border-radius: 10px; background: var(--paper-2, #fffdf6); font-size: 18px; line-height: 1; padding: 0; cursor: pointer; transition: transform .12s; }
.pp-chat-emo button:active { transform: scale(.88); }
@keyframes ppChatIn { from { opacity: 0; transform: translateY(6px); } }
.pp-float-emo { position: fixed; z-index: 70; pointer-events: none; font-size: 34px; line-height: 1; animation: ppFloatEmo 1.9s cubic-bezier(.2,.7,.3,1) forwards; filter: drop-shadow(0 3px 2px rgba(0,0,0,.25)); }
@keyframes ppFloatEmo { 0% { transform: translate(-50%, 0) scale(.4); opacity: 0; } 15% { transform: translate(-50%, -18px) scale(1.15); opacity: 1; } 100% { transform: translate(-50%, -110px) scale(1); opacity: 0; } }
.pp-bubble { position: fixed; z-index: 70; pointer-events: none; max-width: 200px; padding: 5px 10px; border: 2px solid var(--ink, #2b2a4c); border-radius: 12px; background: #fff; color: #2b2a4c; font: 700 13px/1.3 var(--body, Nunito, system-ui, sans-serif); box-shadow: 2px 3px 0 rgba(43,42,76,.25); transform: translate(-50%, -100%); animation: ppBubble 3.4s ease forwards; overflow-wrap: anywhere; }
@keyframes ppBubble { 0% { opacity: 0; margin-top: 8px; } 8%, 85% { opacity: 1; margin-top: 0; } 100% { opacity: 0; } }
[data-ppchat] { position: relative; }
[data-ppchat] .pp-unread { position: absolute; top: -5px; right: -5px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; background: var(--red, #ef476f); color: #fff; font: 800 11px/18px var(--display, "Baloo 2", system-ui, sans-serif); text-align: center; border: 2px solid var(--paper, #f4ead8); }
.pp-chat-sheet-back { position: fixed; inset: 0; z-index: 85; background: rgba(43,42,76,.4); display: flex; align-items: flex-end; justify-content: center; animation: ppPeekFade .15s ease-out both; }
.pp-chat-sheet { width: min(520px, 100%); height: min(70vh, 560px); display: flex; flex-direction: column; gap: 8px; padding: 12px 14px calc(12px + env(safe-area-inset-bottom)); background: var(--paper-2, #fffdf6); color: var(--ink, #2b2a4c); border: 2px solid var(--ink, #2b2a4c); border-bottom: 0; border-radius: 20px 20px 0 0; box-shadow: 0 -6px 0 rgba(43,42,76,.15); animation: ppSheetUp .22s cubic-bezier(.2,.9,.3,1) both; }
.pp-chat-sheet header { display: flex; justify-content: space-between; align-items: center; font: 800 18px var(--display, "Baloo 2", system-ui, sans-serif); }
.pp-chat-sheet header button { width: 36px; height: 36px; border: 2px solid var(--ink, #2b2a4c); border-radius: 10px; background: var(--paper, #f4ead8); font-size: 16px; }
.pp-chat-sheet .pp-chat { flex: 1; }
@media (orientation: landscape) and (max-height: 540px) { .pp-chat-sheet-back { justify-content: flex-end; align-items: stretch; } .pp-chat-sheet { width: min(380px, 50vw); height: 100%; border-radius: 20px 0 0 20px; border: 2px solid var(--ink, #2b2a4c); border-right: 0; padding-right: max(14px, env(safe-area-inset-right)); } }
@keyframes ppSheetUp { from { transform: translateY(40%); opacity: 0; } }
@keyframes ppPeekFade { from { opacity: 0; } }
`;

let styled = false;
let sendFn = null;
let lastSent = 0;
const log = [];
const mounts = new Set();
let unread = 0;
let sheet = null;
let popsOn = true;
export function chatPops(on) { popsOn = !!on; }
const listeners = [];

function style() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
}

const ctx = () => voiceCtx();
const meId = () => { try { return ctx()?.me?.() ?? null; } catch { return null; } };
const players = () => { try { return ctx()?.players?.() || []; } catch { return []; } };
const nameOf = (pid) => players().find((p) => p.id === pid || p.key === pid)?.name || '…';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 62% 40%)`; };

export function bindChat(fn) { sendFn = fn; }
export function unbindChat() { sendFn = null; }
export const onChat = (f) => listeners.push(f);

export function sendChat(text) {
  const me = meId();
  if (!sendFn || me == null) return false;
  const x = String(text || '').trim();
  if (!x) return false;
  if (Date.now() - lastSent < GAP_MS) { ctx()?.toast?.(t('ch_slow')); return false; }
  lastSent = Date.now();
  sendFn({ t: 'ch', from: String(me), x: x.slice(0, MAX_LEN) });
  return true;
}

export function sendEmoji(e) {
  const me = meId();
  if (!sendFn || me == null || !EMOJI.includes(e)) return false;
  if (Date.now() - lastSent < 500) return false;
  lastSent = Date.now();
  sendFn({ t: 'ch', from: String(me), e });
  return true;
}

export function handleChat(m) {
  if (!m || m.t !== 'ch' || typeof m.from !== 'string') return;
  log.push(m);
  if (log.length > KEEP) log.shift();
  const mine = m.from === String(meId());
  if (!mine && !isOpen()) { unread++; badge(); }
  mounts.forEach((f) => f.add(m));
  pop(m);
  listeners.forEach((f) => { try { f(m); } catch { /* listener failed */ } });
}

function anchorFor(pid) {
  const sel = `[data-pid="${window.CSS?.escape ? window.CSS.escape(pid) : pid}"]`;
  return [...document.querySelectorAll(sel)].find((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0);
}

function pop(m) {
  if (!popsOn) return;
  const el = anchorFor(m.from);
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  const d = document.createElement('div');
  if (m.e) {
    d.className = 'pp-float-emo';
    d.textContent = m.e;
    d.style.left = `${r.left + r.width / 2 + (Math.random() * 16 - 8)}px`;
    d.style.top = `${r.top + Math.min(r.height * 0.3, 20)}px`;
    setTimeout(() => d.remove(), 2000);
  } else {
    if (isOpen()) return;
    d.className = 'pp-bubble';
    d.textContent = m.x;
    d.style.left = `${Math.min(innerWidth - 104, Math.max(104, r.left + r.width / 2))}px`;
    d.style.top = `${Math.max(46, r.top - 4)}px`;
    setTimeout(() => d.remove(), 3500);
  }
  document.body.appendChild(d);
}

const isOpen = () => !!sheet || [...mounts].some((f) => f.visible());

function badge() {
  document.querySelectorAll('[data-ppchat]').forEach((b) => {
    let u = b.querySelector('.pp-unread');
    if (!unread) { u?.remove(); return; }
    if (!u) { u = document.createElement('span'); u.className = 'pp-unread'; b.appendChild(u); }
    u.textContent = unread > 9 ? '9+' : String(unread);
  });
}

export function clearUnread() { unread = 0; badge(); }

function line(m) {
  const mine = m.from === String(meId());
  const who = mine ? t('ch_you') : nameOf(m.from);
  return `<div class="pp-chat-msg ${mine ? 'me' : ''} ${m.e ? 'emo' : ''}" style="--cc:${hue(m.from)}"><b>${esc(who)}</b><span>${esc(m.e || m.x)}</span></div>`;
}

export function mountChat(el, { emoji = true } = {}) {
  style();
  el.classList.add('pp-chat');
  el.innerHTML = `<div class="pp-chat-feed" role="log" aria-live="polite"></div>
    ${emoji ? `<div class="pp-chat-emo">${EMOJI.map((e) => `<button type="button" data-emo="${e}" aria-label="${e}">${e}</button>`).join('')}</div>` : ''}
    <form class="pp-chat-form" autocomplete="off"><input maxlength="${MAX_LEN}" enterkeyhint="send" placeholder="${esc(t('ch_ph'))}" aria-label="${esc(t('ch_ph'))}"><button type="submit">${esc(t('ch_send'))}</button></form>`;
  const feed = el.querySelector('.pp-chat-feed');
  const input = el.querySelector('input');
  const render = () => {
    feed.innerHTML = log.length ? log.map(line).join('') : `<div class="pp-chat-empty">${esc(t('ch_empty'))}</div>`;
    feed.scrollTop = feed.scrollHeight;
  };
  const f = {
    add(m) {
      const near = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60;
      feed.querySelector('.pp-chat-empty')?.remove();
      feed.insertAdjacentHTML('beforeend', line(m));
      while (feed.children.length > KEEP) feed.firstChild.remove();
      if (near || m.from === String(meId())) feed.scrollTop = feed.scrollHeight;
    },
    visible: () => el.offsetParent !== null && el.getBoundingClientRect().height > 40,
    render,
    el,
  };
  el.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (sendChat(input.value)) input.value = '';
  });
  el.querySelectorAll('[data-emo]').forEach((b) => b.addEventListener('click', () => sendEmoji(b.dataset.emo)));
  el.addEventListener('pointerdown', () => { if (unread) clearUnread(); });
  mounts.add(f);
  render();
  return f;
}

export function openChatSheet() {
  style();
  if (sheet) return;
  const back = document.createElement('div');
  back.className = 'pp-chat-sheet-back';
  back.innerHTML = `<div class="pp-chat-sheet" role="dialog" aria-label="${esc(t('ch_title'))}"><header><span>💬 ${esc(t('ch_title'))}</span><button type="button" aria-label="${esc(t('ch_close'))}">✕</button></header><div class="sheet-chat"></div></div>`;
  document.body.appendChild(back);
  const f = mountChat(back.querySelector('.sheet-chat'));
  sheet = { back, f };
  clearUnread();
  const close = () => { mounts.delete(f); back.remove(); sheet = null; };
  back.querySelector('header button').addEventListener('click', close);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  if (!matchMedia('(pointer: coarse)').matches) back.querySelector('input')?.focus();
}

export function initChatButtons() {
  style();
  badge();
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-ppchat]');
    if (!b) return;
    e.preventDefault();
    openChatSheet();
  });
}
