import { t } from '../../shared/i18n.js';

export const app = {
  me: null, role: null, code: null, display: false,
  pub: null, tbl: null, priv: {}, seq: -1, tseq: -1,
  host: null, client: null, welcomed: false, inGame: false,
  recvAt: 0, trecvAt: 0, precvAt: 0, privN: 0,
  modal: null, codeShown: true, lift: null, lastLn: -1, lastHand: '', winShown: '', resultsFor: 0,
  watch: 0, prefs: { win: false, pass: false, hint: true }, turnKey: '', rushKey: '', claimKey: '',
};

export const $ = (s) => document.querySelector(s);
export const $$ = (s) => [...document.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const lowFx = () => reduced || document.body.classList.contains('q-low');

export function setHtml(el, html) {
  if (!el || el._h === html) return false;
  el._h = html;
  el.innerHTML = html;
  return true;
}

export const P = (id) => app.pub?.players.find((p) => p.id === id);
export const isHost = () => app.role === 'host';
export function rawName(p) {
  if (!p) return '?';
  const m = p.bot && /^Bot (\d+)$/.exec(p.name || '');
  return m ? t('botName', { n: m[1] }) : p.name || '?';
}
export const nm = (id) => (id === app.me.key ? t('you') : rawName(P(id)));
export const av = (p, cls = '') => `<span class="pp-avatar ${cls}" style="--c:${esc(p?.color || '#2e86de')}">${esc(p?.emoji || '🙂')}</span>`;

export const hooks = { act: () => null, send: () => null, modal: () => null, closeModal: () => {}, toast: () => {}, modalTag: () => null };

export function mySeat() {
  const T = app.tbl;
  if (!T) return -1;
  return T.seats.indexOf(app.me.key);
}

export function physical() {
  const pub = app.pub;
  if (!pub || app.display) return false;
  const play = pub.settings.play;
  if (play === 'physical') return !isHost();
  if (play === 'hybrid') return P(app.me.key)?.where !== 'away' && !isHost();
  return false;
}

export function voiceAllowed() {
  const pub = app.pub;
  if (!pub || app.display || !(app.host || app.client)) return false;
  if (pub.settings.play === 'online') return true;
  if (pub.settings.play === 'hybrid') return P(app.me.key)?.where === 'away';
  return false;
}
