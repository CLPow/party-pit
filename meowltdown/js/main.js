import { initFeedback } from '../../shared/feedback.js';
import { initHurry } from '../../shared/hurry.js';
import { openPeek, bindPeek } from '../../shared/peek.js';
import { initHScroll } from '../../shared/hscroll.js';
import { initLobby } from '../../shared/lobby.js';
import { mountChat } from '../../shared/chat.js';
import { qrSvg } from '../../shared/qr.js';
import '../../shared/ff.js';
import { t, getLang, toggleLang, onLang, applyI18n } from '../../shared/i18n.js';
import { note, confetti, tilt, ui } from '../../shared/paper.js';
import { logo } from '../../shared/logos.js';
import './strings.js';
import { joinHost, randomCode, RELAY_URL } from './net.js';
import { startHost, savedHost, clearSavedHost } from './host.js';
import { CARDS, PACKS, HOUSE, PLAYABLE, TARGETED } from './packs.js';
import { catSvg, cardArt, FURS, ACCS } from './avatars.js';
import * as F from './fx.js';
import { setMood, setDanger, kickMusic, getMusicVolume, setMusicVolume, duck, duckHard } from './music.js';
import { initPwa, keepAwake } from './pwa.js';
import * as V from './voice.js';
import { initQuality, quality, qualityMode, setQualityMode } from './quality.js';

const { sfx } = F;
const COLORS = ['#ff5c8a', '#2e86de', '#ffd166', '#06d6a0', '#ff8c42', '#8e6cff', '#ef476f', '#2ec4b6', '#a0522d', '#5e5b86'];
const ORDER = ['coolant', 'hiss', 'nap', 'overload', 'target', 'peek', 'recal', 'scramble', 'bribe', 'reverse', 'bottom', 'contain', 'cat1', 'cat2', 'cat3', 'cat4', 'cat5', 'meltdown'];
const FN = { meltdown: 'boom', critical: 'crit', coolant: 'cool', hiss: 'hiss', overload: 'zap', target: 'zap', bribe: 'gold', peek: 'scan', recal: 'scan', scramble: 'mix', reverse: 'mix', nap: 'skip', bottom: 'skip', contain: 'skip' };
const FCOL = { boom: '#b6ff3b', crit: '#c13cff', cool: '#7fdcff', hiss: '#ef476f', zap: '#ff8c42', gold: '#ffd166', scan: '#8e6cff', mix: '#2ec4b6', skip: '#8fc4ff', cat: '#f3d9b1' };
const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const gsap = window.gsap;
gsap.defaults({ overwrite: 'auto' });
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const coarse = matchMedia('(pointer: coarse)').matches;

function store(kind, key, val) {
  try {
    const s = kind === 'l' ? localStorage : sessionStorage;
    if (val === undefined) return JSON.parse(s.getItem(key) || 'null');
    if (val === null) s.removeItem(key);
    else s.setItem(key, JSON.stringify(val));
  } catch { /* storage unavailable */ }
  return null;
}

function loadMe() {
  const saved = store('l', 'mow-me') || {};
  let key = store('s', 'mow-key');
  if (!key) { key = rid(); store('s', 'mow-key', key); }
  return {
    key,
    name: saved.name || '',
    avatar: saved.avatar || `${Math.floor(Math.random() * FURS.length)}-${Math.floor(Math.random() * ACCS.length)}`,
    color: COLORS.includes(saved.color) ? saved.color : COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

const app = {
  me: loadMe(),
  role: null,
  code: null,
  pub: null,
  mine: { cards: [], priv: null, top: null },
  seq: -1,
  host: null,
  client: null,
  sel: [],
  recvAt: 0,
  welcomed: false,
  lastN: -1,
  lastPriv: 0,
  queue: [],
  busy: false,
  playAnim: false,
  inGame: false,
  shownWin: 0,
  lastSec: -1,
  logs: [],
  buildTab: 'fur',
  codeShown: true,
  turnKey: '',
};
if (store('l', 'mow-calm')) document.body.classList.add('calm');

function hit(kind, extra = {}) {
  if (params.has('nohit')) return;
  try { fetch(RELAY_URL + '/hit', { method: 'POST', body: JSON.stringify({ game: 'meowltdown', kind, name: app.me.name || '', wd: navigator.webdriver ? 1 : 0, ...extra }), keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}

const toast = (msg, kind = '') => note(msg, kind === 'bad' ? 4200 : 2800);

let modalState = null;
function modal(html, { tag = null, lock = false, wide = false, cls = '', onClose } = {}) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'pp-sheet-back';
  back.innerHTML = `<div class="pp-sheet mow-sheet ${wide ? 'wide' : ''} ${cls}">${html}</div>`;
  const at = Date.now();
  back.addEventListener('click', (e) => { if (e.target === back && !lock && Date.now() - at > 400) closeModal(); });
  document.body.appendChild(back);
  modalState = { back, tag, onClose };
  return back.firstElementChild;
}
function closeModal() {
  if (!modalState) return;
  const { back, onClose } = modalState;
  modalState = null;
  back.remove();
  if (onClose) onClose();
}
const modalTag = () => modalState?.tag || null;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalState && !modalState.tag?.includes(':')) closeModal(); });

function ask(title, body, okLabel, danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const card = modal(`<h2>${esc(title)}</h2><p class="sh-fine left">${body}</p><div class="sh-actions"><button class="pp-btn ghost" data-x="no">${esc(t('cancel'))}</button><button class="pp-btn ${danger ? 'danger' : 'primary'}" data-x="yes">${esc(okLabel)}</button></div>`, {
      onClose: () => { if (!done) resolve(false); },
    });
    card.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => { done = true; closeModal(); resolve(b.dataset.x === 'yes'); }));
  });
}

function show(screen) {
  for (const id of ['home', 'lobby', 'table']) {
    const el = document.getElementById(id);
    const on = id === screen;
    if (el.hidden === !on) continue;
    el.hidden = !on;
    if (on && !F.calm()) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.22 });
  }
  document.body.classList.toggle('in-table', screen === 'table');
  if (screen !== 'table') { keepAwake(false); hideBomb(true); document.body.classList.remove('sh-my-turn'); }
}

const P = (id) => app.pub?.players.find((p) => p.id === id);
const isHost = () => app.role === 'host';
const myTurn = () => app.pub && app.pub.phase === 'play' && app.pub.turn === app.me.key && app.pub.stage === 'act';
const amIn = () => { const p = P(app.me.key); return p && !p.out && !p.spectator && app.pub.order.includes(p.id); };
function dispName(p) {
  if (!p) return t('someone');
  const m = p.bot && /^Bot (\d+)$/.exec(p.name);
  return m ? t('botN', { n: m[1] }) : p.name;
}
const nameOf = (id) => (id === app.me.key ? t('you') : dispName(P(id)));
const cname = (k) => (CARDS[k] ? t('c_' + k) : k);
const fnOf = (k) => FN[k] || 'cat';

function cardHtml(k, { id = null, cls = '' } = {}) {
  if (!k) return `<div class="card back ${cls}"><div class="cb"><b>☢</b><small>${esc(t('backMark'))}</small></div></div>`;
  const f = fnOf(k);
  const pk = CARDS[k]?.pack;
  return `<div class="card f-${f} k-${k} ${cls}" ${id != null ? `data-card="${id}"` : ''} data-k="${k}">
    <div class="band"><span>${esc(t('fn_' + f))}</span><span>${pk === 'chaos' ? '🌀' : pk === 'mega' ? '💥' : ''}</span></div>
    <div class="art">${cardArt(k)}</div>
    <div class="nm">${esc(cname(k))}</div>
    <div class="rl">${esc(t('r_' + k))}</div>
  </div>`;
}

function avatarHtml(p, mood = 'normal', cls = '') {
  if (!p) return '';
  return `<span class="cat-sticker ${cls}" style="--c:${esc(p.color)}">${catSvg(p.avatar, mood)}</span>`;
}

function renderHome() {
  applyI18n();
  document.title = `${t('gameName')} · Meow-ltdown`;
  $('#heroLogo').innerHTML = logo('meowltdown');
  $('#heroLogo').setAttribute('aria-label', t('gameName'));
  $('#brandIc').innerHTML = logo('meowltdown');
  $$('[data-action="lang"]').forEach((b) => { b.textContent = getLang() === 'zh' ? 'EN' : '中文'; });
  if (document.activeElement !== $('#nameIn')) $('#nameIn').value = app.me.name;
  $('#mePreview').innerHTML = avatarHtml(app.me, 'happy', 'big');
  renderBuilder();
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code && !$('#codeIn').value) $('#codeIn').value = code;
  const saved = savedHost();
  $('#resumeBox').hidden = !saved;
  if (saved) $('#resumeTxt').textContent = t('resumeTxt', { code: saved.code });
  const steps = [['coolant', 'how1'], ['peek', 'how2'], ['meltdown', 'how3'], ['hiss', 'how4']];
  $('#howto').innerHTML = `<h2>${esc(t('howTitle'))}</h2><ol class="how-steps">${steps.map(([k, s], i) => `<li style="--tilt:${tilt('h' + i)}deg"><span class="hs-art f-${fnOf(k)}">${i === 0 ? catSvg(app.me.avatar, 'happy') : cardArt(k)}</span><span><b>${esc(t(s + 't'))}</b><small>${esc(t(s + 'd'))}</small></span></li>`).join('')}</ol>
    <div class="how-meta"><span class="pp-chip">👥 ${esc(t('players240'))}</span><span class="pp-chip">⏱ ${esc(t('mins'))}</span><span class="pp-chip">🎙️ ${esc(t('voiceChip'))}</span></div>`;
}

function renderBuilder() {
  const [f, a] = app.me.avatar.split('-').map(Number);
  $('#buildTabs').innerHTML = ['fur', 'gear', 'colour'].map((k) => `<button type="button" data-btab="${k}" class="${app.buildTab === k ? 'on' : ''}">${esc(t('tab_' + k))}</button>`).join('');
  let html = '';
  if (app.buildTab === 'fur') html = FURS.map((c, i) => `<button type="button" data-fur="${i}" class="sw ${i === f ? 'on' : ''}" style="--a:${c[0]};--b:${c[2]}" aria-label="${esc(t('tab_fur'))} ${i + 1}"></button>`).join('');
  else if (app.buildTab === 'gear') html = ACCS.map((_, i) => `<button type="button" data-acc="${i}" class="gear ${i === a ? 'on' : ''}">${catSvg(`${f}-${i}`)}<small>${esc(t('acc_' + i))}</small></button>`).join('');
  else html = COLORS.map((c) => `<button type="button" data-col="${c}" class="sw col ${c === app.me.color ? 'on' : ''}" style="--a:${c};--b:${c}" aria-label="${c}"></button>`).join('');
  $('#buildRow').innerHTML = html;
  $('#buildRow').className = 'build-row ' + app.buildTab;
}

function saveMe() {
  app.me.name = $('#nameIn').value.trim().slice(0, 20);
  store('l', 'mow-me', { name: app.me.name, avatar: app.me.avatar, color: app.me.color });
}

function needName() {
  saveMe();
  if (app.me.name) return true;
  toast(t('needName'), 'bad');
  $('#nameIn').focus();
  F.shake($('#nameIn'), 6, 0.3);
  return false;
}

function setUrl(code) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  u.searchParams.delete('bots');
  history.replaceState(null, '', u);
}

function resetView() {
  app.seq = -1;
  app.pub = null;
  app.lastN = -1;
  app.queue = [];
  app.sel = [];
  app.shownWin = 0;
  app.logs = [];
  app.turnKey = '';
}

function beginHost(resume) {
  const code = resume ? resume.code : randomCode();
  if (resume) app.me.key = resume.me.key;
  store('s', 'mow-key', app.me.key);
  app.role = 'host';
  app.code = code;
  resetView();
  document.body.classList.add('is-host');
  setUrl(code);
  show('lobby');
  app.host = startHost({
    code,
    me: { ...app.me },
    resume,
    bots: Math.min(39, parseInt(params.get('bots') || '0', 10) || 0),
    onUpdate: (pub, mine) => { onMine(mine); onPub(pub); },
    onFx,
    onReady: () => {},
    onError: () => toast(t('netTrouble'), 'bad'),
    onToast: () => {},
  });
  hit('host', { room: code });
}

function beginJoin(code) {
  app.role = 'client';
  app.code = code;
  resetView();
  app.welcomed = false;
  document.body.classList.remove('is-host');
  store('s', 'mow-seat', { code });
  setUrl(code);
  toast(t('joining', { code }));
  const join = () => app.client && app.client.send({ t: 'join', key: app.me.key, name: app.me.name, avatar: app.me.avatar, color: app.me.color });
  app.client = joinHost(code, {
    onOpen: () => join(),
    onData: (m) => {
      if (!m) return;
      if (m.t === 'welcome') {
        if (!app.welcomed) { toast(t('joined')); hit('join', { room: code }); }
        app.welcomed = true;
        if (m.spectator) toast(t('watching'));
      } else if (m.t === 'state') {
        if (m.seq < app.seq && m.seq > 2) return;
        app.seq = m.seq;
        onPub(m.pub);
      } else if (m.t === 'hand') {
        onMine(m);
        if (app.pub) renderTable();
      } else if (m.t === 'fx') onFx(m);
      else if (m.t === 'vo') V.handle(m);
      else if (m.t === 'rejoin') join();
      else if (m.t === 'kicked') { toast(t('kicked'), 'bad'); leaveRoom(true); }
      else if (m.t === 'err') errToast(m.err);
    },
    onClose: () => { if (app.welcomed) toast(t('reconnecting')); },
    onError: (e) => {
      toast(e.type === 'peer-unavailable' ? t('noRoom', { code }) : t('noConnect'), 'bad');
      leaveRoom(true);
    },
  });
}

function leaveRoom(silent) {
  V.leaveCall(true);
  V.stopPTT();
  if (app.host) { app.host.destroy(); app.host = null; }
  if (app.client) {
    if (!silent) app.client.send({ t: 'leave' });
    const c = app.client;
    app.client = null;
    setTimeout(() => c.destroy(), 150);
  }
  store('s', 'mow-seat', null);
  app.role = null;
  document.body.classList.remove('is-host', 'danger');
  resetView();
  setUrl(null);
  closeModal();
  F.geiger(0);
  setMood('lobby');
  renderHome();
  show('home');
}

function errToast(e) {
  const k = 'e_' + e;
  const s = t(k);
  if (s !== k) toast(s, 'bad');
}

function send(m) {
  if (app.role === 'host') return m.t === 'act' ? app.host.act(m) : app.host.react(m);
  if (app.client) app.client.send(m);
  return null;
}

function act(a, extra = {}) {
  if (!app.pub) return null;
  const m = { t: 'act', a, ctx: app.pub.turnId, ...extra };
  const res = send(m);
  if (res) errToast(res);
  if (app.role === 'client') {
    let n = 0;
    const again = () => {
      if (!app.client || !app.pub || app.pub.turnId !== m.ctx || n++ >= 3) return;
      app.client.send(m);
      setTimeout(again, 2200);
    };
    setTimeout(again, 2200);
  }
  return res;
}

function onMine(m) {
  const prev = app.mine;
  app.mine = { cards: m.cards || [], priv: m.priv || null, top: m.top || null };
  const ids = new Set(app.mine.cards.map((c) => c.i));
  app.sel = app.sel.filter((i) => ids.has(i));
  const pv = app.mine.priv;
  if (pv && pv.n !== app.lastPriv) {
    const first = app.lastPriv === 0 && prev.cards.length === 0;
    app.lastPriv = pv.n;
    if (!first) enqueue(() => privShow(pv), 'priv');
  }
}

function danger() {
  const p = app.pub;
  if (!p || p.phase !== 'play' || !p.deck) return 0;
  const alive = p.order.filter((id) => !P(id)?.out).length;
  const b = p.bombs ?? Math.max(0, alive - 1);
  return Math.min(1, b / p.deck);
}

function onPub(pub) {
  const prev = app.pub;
  app.pub = pub;
  app.recvAt = performance.now();
  if (pub.hurried && (pub.who || pub.turn) === app.me.key && app.hurryNote !== pub.turnId) { app.hurryNote = pub.turnId; toast(t('hurry_you'), 'bad'); }
  if (pub.phase === 'lobby') {
    app.inGame = false;
    app.lastN = -1;
    app.logs = [];
    hideBomb(true);
    show('lobby');
    renderLobby();
    setMood('lobby');
    return;
  }
  if (!app.inGame) {
    app.inGame = true;
    if (P(app.me.key) && !P(app.me.key).spectator) hit('game', { room: pub.code, players: pub.players.filter((x) => !x.bot && !x.spectator).length });
  }
  show('table');
  keepAwake(pub.phase !== 'over');
  if (prev && prev.phase !== 'lobby') {
    const known = new Set(prev.players.map((x) => x.id));
    for (const x of pub.players) if (!known.has(x.id) && x.id !== app.me.key) { toast(t(x.spectator ? 'joinedSpec' : 'joinedP', { name: dispName(x) })); sfx.pop(); }
  }
  const fresh = app.lastN < 0;
  if (!fresh) for (const e of pub.log) if (e.n > app.lastN) enqueue((fast) => animate(e, fast), e.k);
  if (fresh) app.logs = pub.log.slice(-12);
  if (pub.log.length) app.lastN = Math.max(app.lastN, pub.log[pub.log.length - 1].n);
  if (fresh && pub.log.length && pub.log[0].k === 'deal' && pub.log.length < 3) enqueue(() => animate(pub.log[0]), 'deal');
  renderTable();
  if (!app.busy) syncBomb();
  if (pub.phase === 'over') setMood('victory');
  else { setMood('play'); setDanger(danger(), pub.deck); }
  if (pub.phase === 'over' && app.shownWin !== pub.round && !app.queue.length && !app.busy) showResults();
}

function enqueue(fn, tag) {
  app.queue.push({ fn, tag });
  if (!app.busy) pump();
}

async function pump() {
  app.busy = true;
  while (app.queue.length) {
    const { fn } = app.queue.shift();
    try { await fn(app.queue.length > 3); } catch (e) { console.error(e); }
  }
  app.busy = false;
  syncBomb();
  renderTable();
  if (app.pub && app.pub.phase === 'over' && app.shownWin !== app.pub.round) showResults();
}

function seatEl(pid) {
  if (pid === app.me.key && amIn()) return $('#hand');
  return document.querySelector(`.seat[data-pid="${pid}"] .ava`) || $('#deck');
}

function rectOf(el) {
  if (!el) return { x: innerWidth / 2, y: innerHeight / 2, w: 100 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
}

function cardW() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-w')) || 96;
}

function flyCard(k, from, to, { dur = 0.4, flip = false, scale0 = 0.5, scale1 = 1, arc = -60, spin = 0, keep = false, delay = 0 } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.innerHTML = cardHtml(k);
    const el = wrap.firstElementChild;
    const w = cardW();
    el.style.width = w + 'px';
    $('#flyLayer').appendChild(el);
    const a = typeof from.x === 'number' ? from : rectOf(from);
    const b = typeof to.x === 'number' ? to : rectOf(to);
    const h = (w * 7) / 5;
    let backed = false;
    if (flip && k) { el.classList.add('flipping'); backed = true; }
    const o = { t: 0 };
    const cx = (a.x + b.x) / 2;
    const cy = Math.min(a.y, b.y) + arc;
    const rot0 = (Math.random() - 0.5) * 16;
    gsap.set(el, { x: a.x - w / 2, y: a.y - h / 2, scale: scale0, rotation: rot0 });
    gsap.to(o, {
      t: 1, duration: F.calm() ? dur * 0.6 : dur, delay, ease: 'power2.out',
      onUpdate: () => {
        const q = o.t;
        const x = (1 - q) ** 2 * a.x + 2 * (1 - q) * q * cx + q * q * b.x;
        const y = (1 - q) ** 2 * a.y + 2 * (1 - q) * q * cy + q * q * b.y;
        gsap.set(el, { x: x - w / 2, y: y - h / 2, scale: scale0 + (scale1 - scale0) * q, rotation: rot0 * (1 - q) + spin * q });
        if (backed && q > 0.45) { backed = false; el.classList.remove('flipping'); }
      },
      onComplete: () => { if (!keep) el.remove(); resolve(el); },
    });
  });
}

function stamp(parent, text, cls = '') {
  if (!parent) return null;
  const st = document.createElement('div');
  st.className = 'stamp ' + cls;
  st.textContent = text;
  parent.appendChild(st);
  gsap.fromTo(st, { scale: 2.6, opacity: 0, rotation: -24 }, { scale: 1, opacity: 1, rotation: -10 + (Math.random() - 0.5) * 8, duration: 0.22, ease: 'power3.in' });
  return st;
}

function pulse(el) {
  if (!el || F.calm()) return;
  gsap.fromTo(el, { scale: 1.18 }, { scale: 1, duration: 0.38, ease: 'back.out(3)', clearProps: 'scale' });
}

function seatBadge(pid, text, cls = '') {
  const s = document.querySelector(`.seat[data-pid="${pid}"]`);
  if (!s) return;
  const tag = document.createElement('div');
  tag.className = 'seat-pop ' + cls;
  tag.textContent = text;
  s.appendChild(tag);
  gsap.fromTo(tag, { scale: 2.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.28, ease: 'back.out(3)', onComplete: () => setTimeout(() => tag.remove(), 900) });
}

const pendingC = () => rectOf($('#pendingSlot').firstElementChild || $('#pendingSlot'));
const coreC = () => rectOf($('#deck'));

function logText(e) {
  const by = nameOf(e.by);
  switch (e.k) {
    case 'deal': return t('l_deal', { n: e.cnt, deck: e.deck });
    case 'play': {
      const what = e.type === 'single' ? cname(e.kinds[0]) : t('combo_' + e.type);
      let s = t('l_play', { by, what });
      if (e.target) s += t('l_on', { to: nameOf(e.target) });
      if (e.name) s += t('l_asks', { card: cname(e.name) });
      return s;
    }
    case 'hiss': return t(e.cancel ? 'l_hissBlock' : 'l_hissBack', { by });
    case 'cancelled': return t('l_cancel', { by, what: e.card ? cname(e.card) : t('combo_' + e.type) });
    case 'nap': return t('l_nap', { by });
    case 'overload': return t(e.carry ? 'l_overCarry' : 'l_over', { by, to: nameOf(e.to), n: e.cnt, carry: e.carry });
    case 'reverse': return t('l_reverse', { by });
    case 'peek': return t(e.alter ? 'l_recal' : 'l_peek', { by });
    case 'alter': return t('l_alter', { by });
    case 'scramble': return t('l_scramble', { by });
    case 'steal':
      if (!e.ok) return t('l_stealNone', { to: nameOf(e.to), from: nameOf(e.from) });
      if (e.type === 'bribe') return t('l_bribe', { from: nameOf(e.from), to: nameOf(e.to) });
      if (e.type === 'triple') return t('l_triple', { from: nameOf(e.from), to: nameOf(e.to), card: cname(e.card) });
      return t('l_steal', { from: nameOf(e.from), to: nameOf(e.to) });
    case 'salvage': return t('l_salvage', { by, card: cname(e.card) });
    case 'draw': return t(e.bottom ? 'l_drawBottom' : 'l_draw', { by });
    case 'meltdown': return t(e.held ? 'l_meltHeld' : 'l_melt', { by });
    case 'critical': return t('l_crit', { by });
    case 'critflip': return t('l_critflip', { by });
    case 'cool': return t('l_cool', { by });
    case 'place': return e.crit ? t('l_placeCrit', { by, pos: (e.pos ?? 0) + 1 }) : t('l_place', { by });
    case 'hold': return t('l_hold', { by });
    case 'boom': return t('l_boom', { by });
    case 'bury': return t('l_bury', { by });
    case 'vent': return t('l_vent', { n: e.cnt });
    case 'sudden': return t('l_sudden');
    case 'empty': return t('l_empty');
    case 'left': return t('l_left', { by });
    case 'win': return t('l_win', { by });
    default: return '';
  }
}

const LOG_TONE = { hiss: 'hiss', cancelled: 'hiss', meltdown: 'bad', boom: 'bad', critical: 'bad', critflip: 'bad', cool: 'good', steal: 'good', overload: 'bad', win: 'good', hold: 'bad' };
function logEv(e) {
  if (e.n != null && app.logs.some((x) => x.n === e.n)) { renderTicker(true); return; }
  app.logs.push(e);
  if (app.logs.length > 40) app.logs.shift();
  renderTicker(true);
}

function renderTicker(fresh = false) {
  const box = $('#ticker');
  const last = app.logs.slice(-2).filter((e) => logText(e));
  box.innerHTML = last.map((e) => `<div class="tk ${LOG_TONE[e.k] || ''}">${esc(logText(e))}</div>`).join('');
  renderSideLog();
  if (fresh && box.lastElementChild && !F.calm()) gsap.fromTo(box.lastElementChild, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.2 });
}

function renderSideLog() {
  const box = document.getElementById('sideLog');
  if (!box || !box.offsetParent) return;
  const list = [...app.logs].reverse().filter((e) => logText(e));
  setHtml(box, list.map((e) => `<div class="tk ${LOG_TONE[e.k] || ''}">${esc(logText(e))}</div>`).join('') || `<p class="sh-fine">${esc(t('logEmpty'))}</p>`);
}

function sideTitles() {
  $('#sideLogH').textContent = `📜 ${t('logTitle')}`;
  $('#sideChatH').textContent = `💬 ${t('ch_title')}`;
}

function renderPending() {
  const p = app.pub;
  const slot = $('#pendingSlot');
  if (!p || !p.pending || slot.querySelector('.card')) return;
  slot.innerHTML = p.pending.kinds.map((k) => cardHtml(k)).join('');
}
const clearPending = () => { $('#pendingSlot').innerHTML = ''; };

async function toDiscard() {
  const slot = $('#pendingSlot');
  const cards = [...slot.querySelectorAll('.card')];
  slot.querySelectorAll('.stamp').forEach((s) => s.remove());
  if (!cards.length) return;
  const d = rectOf($('#discardPile'));
  await Promise.all(cards.map((c, i) => {
    const r = c.getBoundingClientRect();
    c.style.visibility = 'hidden';
    return flyCard(c.dataset.k, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, d, { dur: 0.22, scale0: 1, scale1: 0.6, arc: -20, spin: (Math.random() - 0.5) * 30, delay: i * 0.03 });
  }));
  clearPending();
  renderDiscard();
}

async function riffle() {
  sfx.shuffle();
  const st = $('#deck .rc-stack');
  if (!F.calm()) await new Promise((r) => gsap.timeline({ onComplete: r }).to(st, { rotation: 200, scale: 0.9, duration: 0.25, ease: 'power2.in' }).to(st, { rotation: 360, scale: 1, duration: 0.3, ease: 'back.out(2)' }).set(st, { rotation: 0 }));
  F.burst(coreC().x, coreC().y, { color: FCOL.mix, n: 8 });
}

const hero = { res: null, tl: null };
function heroWait(ms) {
  return new Promise((r) => {
    const done = () => { clearTimeout(id); hero.res = null; r(); };
    const id = setTimeout(done, ms);
    hero.res = done;
  });
}
function skipHero() {
  if (hero.tl) hero.tl.progress(1);
  if (hero.res) hero.res();
}

async function animate(e, fast) {
  const sp = fast ? 0.5 : 1;
  const by = e.by;
  logEv(e);
  switch (e.k) {
    case 'deal': {
      sfx.deal();
      titleCard('☢', t('tc_deal'), t('tc_dealSub', { n: e.cnt, deck: e.deck }));
      const ids = app.pub.order.slice(0, 40);
      ids.forEach((pid, i) => flyCard(null, coreC(), rectOf(seatEl(pid)), { dur: 0.4, delay: Math.min(0.5, i * 0.025), scale0: 0.6, scale1: 0.35, arc: -40 }));
      await wait(500 + Math.min(500, ids.length * 25));
      break;
    }
    case 'play': {
      app.playAnim = true;
      sfx.play();
      const src = rectOf(seatEl(by));
      const n = e.kinds.length;
      const w = cardW() * 1.05;
      const base = rectOf($('#pendingSlot'));
      await Promise.all(e.kinds.map((k, i) => flyCard(k, src, { x: base.x + (i - (n - 1) / 2) * Math.min(w * 0.55, 60), y: base.y }, { dur: 0.32 * sp, flip: by !== app.me.key, scale0: 0.5, scale1: 1.05, arc: -50, delay: i * 0.04 })));
      renderPending();
      const c = pendingC();
      F.burst(c.x, c.y, { color: FCOL[fnOf(e.kinds[0])], n: 8, size: 140 });
      if (e.target) {
        const ts = document.querySelector(`.seat[data-pid="${e.target}"]`);
        if (ts) { ts.classList.add('target'); setTimeout(() => ts.classList.remove('target'), 1400); }
      }
      app.playAnim = false;
      renderDock();
      break;
    }
    case 'hiss': {
      const c = pendingC();
      sfx.hiss(e.depth);
      await flyCard('hiss', rectOf(seatEl(by)), c, { dur: 0.26 * sp, flip: by !== app.me.key, scale0: 0.6, scale1: 1.1, arc: -30, spin: -10 });
      sfx.stamp();
      F.burst(c.x, c.y, { color: FCOL.hiss, n: 12, size: 180 });
      F.shake($('#arena'), 4, 0.25);
      $('#pendingSlot').querySelectorAll('.stamp').forEach((s) => s.remove());
      stamp($('#pendingSlot'), e.cancel ? t(e.depth > 1 ? 'st_blockAgain' : 'st_block') : t('st_back'), e.cancel ? 'red' : 'blue');
      if (by === app.me.key) F.buzz(40);
      await wait(260 * sp);
      break;
    }
    case 'cancelled': {
      const cards = [...$('#pendingSlot').querySelectorAll('.card, .stamp')];
      sfx.lose();
      if (cards.length) await new Promise((r) => gsap.to(cards, { scale: 0.3, rotation: () => (Math.random() - 0.5) * 120, y: 60, opacity: 0, duration: 0.3 * sp, ease: 'power2.in', stagger: 0.03, onComplete: r }));
      clearPending();
      break;
    }
    case 'nap':
      await toDiscard();
      sfx.nap();
      seatBadge(by, 'Zzz', 'skip');
      await wait(220 * sp);
      break;
    case 'overload': {
      await toDiscard();
      sfx.zap();
      const b = rectOf(seatEl(e.to));
      F.burst(b.x, b.y, { color: FCOL.zap, n: 10, size: 120 });
      F.shake(document.querySelector(`.seat[data-pid="${e.to}"]`), 6, 0.3);
      seatBadge(e.to, `×${e.cnt}`, 'zap');
      if (e.to === app.me.key) F.buzz([40, 40, 80]);
      await wait(320 * sp);
      break;
    }
    case 'reverse':
      await toDiscard();
      sfx.reverse();
      $('#arena').classList.toggle('rev', e.dir < 0);
      F.burst(coreC().x, coreC().y, { color: FCOL.mix, n: 8, size: 220 });
      await wait(300 * sp);
      break;
    case 'peek':
      await toDiscard();
      sfx.peek();
      seatBadge(by, '👀', 'scan');
      await wait(200 * sp);
      break;
    case 'alter':
      sfx.shuffle();
      F.shake($('#deck .rc-stack'), 4, 0.25);
      await wait(200 * sp);
      break;
    case 'scramble':
      await toDiscard();
      await riffle();
      break;
    case 'steal': {
      await toDiscard();
      const a = rectOf(seatEl(e.from));
      const b = rectOf(seatEl(e.to));
      if (e.ok) {
        sfx.steal();
        await flyCard(e.card || null, a, b, { dur: 0.42 * sp, spin: 360, scale0: 0.5, scale1: 0.5, arc: -90 });
        pulse(seatEl(e.to));
      } else {
        sfx.lose();
        F.floatEmoji('🙅', t('nothing'), seatEl(e.from));
      }
      break;
    }
    case 'salvage':
      clearPending();
      sfx.steal();
      await flyCard(e.card, rectOf($('#discardPile')), rectOf(seatEl(by)), { dur: 0.42 * sp, scale0: 0.7, scale1: 0.5, arc: -90 });
      break;
    case 'draw': {
      clearPending();
      const mine = by === app.me.key;
      const d = danger();
      const st = $('#deck .rc-stack');
      if (d >= 0.3 && !fast && !F.calm()) {
        sfx.riser(0.35);
        await new Promise((r) => gsap.timeline({ onComplete: r }).to(st, { y: -6, duration: 0.18, ease: 'power1.out' }).to(st, { x: 2, duration: 0.04, repeat: 3, yoyo: true }).to(st, { y: 0, x: 0, duration: 0.1 }));
      } else pulse(st);
      sfx.draw();
      const from = e.bottom ? { x: coreC().x, y: coreC().y + 30 } : coreC();
      await flyCard(null, from, rectOf(seatEl(by)), { dur: 0.36 * sp, scale0: 0.9, scale1: mine ? 0.9 : 0.4, arc: -40 });
      if (!mine) pulse(seatEl(by));
      break;
    }
    case 'meltdown': await meltdownSeq(e, sp); break;
    case 'critical': await meltdownSeq({ ...e, crit: true }, sp); break;
    case 'critflip': await critFlipSeq(e, sp); break;
    case 'cool': await coolSeq(e, sp); break;
    case 'place': await placeSeq(e, sp); break;
    case 'hold':
      sfx.riser(0.4);
      bombTitle(t('bs_hold'), t('bs_holdSub', { name: nameOf(by) }));
      await heroWait(700 * sp);
      hideBomb();
      break;
    case 'boom': await boomSeq(e, sp); break;
    case 'bury':
      await toDiscard();
      sfx.card();
      F.shake($('#deck .rc-stack'), 4, 0.25);
      await wait(250 * sp);
      break;
    case 'vent':
      sfx.alarm();
      toast(t('l_vent', { n: e.cnt }));
      await riffle();
      break;
    case 'sudden':
      sfx.klaxon();
      titleCard('⏰', t('tc_sudden'), t('tc_suddenSub'), 'danger');
      await wait(900);
      break;
    case 'win':
      hideBomb();
      await wait(200);
      break;
    default: break;
  }
}

function bombUi(cls) {
  const st = $('#bombStage');
  st._gen = (st._gen || 0) + 1;
  gsap.killTweensOf(st);
  gsap.set(st, { opacity: 1 });
  st.className = 'bomb-stage ' + cls;
  if (st.hidden) {
    st.hidden = false;
    if (!F.calm()) gsap.fromTo(st, { opacity: 0 }, { opacity: 1, duration: 0.15 });
  }
  document.body.classList.add('danger');
  return st;
}

function hideBomb(now = false) {
  const st = $('#bombStage');
  document.body.classList.remove('danger');
  F.geiger(0);
  hero.tl = null;
  if (st.hidden) return;
  if (now || F.calm()) { st.hidden = true; return; }
  const gen = st._gen;
  gsap.to(st, { opacity: 0, duration: 0.22, onComplete: () => { if (st._gen !== gen) return; st.hidden = true; gsap.set(st, { opacity: 1 }); } });
}

function bombTitle(text, sub = '') {
  $('#bsTitle').textContent = text;
  $('#bsSub').textContent = sub;
  if (text && !F.calm()) gsap.fromTo('#bsTitle', { scale: 1.8, opacity: 0, rotation: -6 }, { scale: 1, opacity: 1, rotation: -2, duration: 0.24, ease: 'power3.in' });
}

const involved = (pid) => pid === app.me.key || !coarse;

async function meltdownSeq(e, sp) {
  clearPending();
  const crit = !!e.crit;
  bombUi(crit ? 'crit' : 'melt');
  $('#bsControls').innerHTML = '';
  $('#bsControls').dataset.key = '';
  $('#bsSkip').textContent = t('tapSkip');
  const holder = $('#bsCard');
  holder.innerHTML = cardHtml(null, { cls: 'big' });
  const card = holder.firstElementChild;
  duckHard(1800);
  sfx.riser(0.3);
  F.geiger(involved(e.by) ? 10 : 4);
  bombTitle('', '');
  const tl = gsap.timeline();
  hero.tl = tl;
  tl.fromTo(card, { y: 200, scale: 0.5, rotation: -8 }, { y: 0, scale: 1, rotation: 0, duration: 0.3 * sp, ease: 'power2.out' })
    .add(() => {
      holder.innerHTML = cardHtml(crit ? 'critical' : 'meltdown', { cls: 'big' });
      sfx.flip();
      sfx.alarm();
      F.flash(crit ? '#f3d6ff' : '#f4ffd0', 0.25, 0.9);
      const c = rectOf(holder);
      F.burst(c.x, c.y, { color: crit ? [FCOL.crit, '#fffdf6'] : [FCOL.boom, '#2b2a4c'], n: 18, size: 260 });
      F.shake($('#bombStage .bs-in'), 8, 0.5);
      F.buzz(e.by === app.me.key ? [80, 40, 160] : 20);
      const who = nameOf(e.by);
      if (crit) bombTitle(t('bs_crit'), t('bs_critSub', { name: who }));
      else bombTitle(t('bs_melt'), e.held ? t('bs_meltHeld', { name: who }) : e.cool ? t('bs_meltSub', { name: who }) : t('bs_meltNoCool', { name: who }));
    }, '+=0.15')
    .fromTo(holder, { scale: 1.12 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.4)' });
  F.geiger(e.cool ? 8 : 18);
  await heroWait(1500 * sp);
  if (hero.tl === tl) tl.progress(1);
  hero.tl = null;
  $('#bsSkip').textContent = '';
}

async function critFlipSeq(e, sp) {
  await meltdownSeq({ ...e, crit: true }, sp * 0.8);
  bombTitle(t('bs_crit'), t('bs_flipSub', { name: nameOf(e.by) }));
}

async function coolSeq(e, sp) {
  const holder = $('#bsCard');
  bombUi('melt');
  if (!holder.querySelector('.card')) holder.innerHTML = cardHtml('meltdown', { cls: 'big' });
  const c = rectOf(holder);
  $('#bsControls').innerHTML = '';
  $('#bsControls').dataset.key = '';
  sfx.card();
  await flyCard('coolant', rectOf(seatEl(e.by)), c, { dur: 0.32 * sp, scale0: 0.6, scale1: 1.2, arc: -110, spin: 360 });
  sfx.freeze();
  F.geiger(0);
  bombUi('cooled');
  const cardEl = holder.querySelector('.card');
  if (cardEl) cardEl.classList.add('frozen');
  F.flash('#dff6ff', 0.35, 0.8);
  F.burst(c.x, c.y, { color: [FCOL.cool, '#fffdf6', '#2e86de'], n: 16, size: 240 });
  stamp(holder, t('st_neutral'), 'blue big');
  bombTitle(t('bs_cool'), t('bs_coolSub', { name: nameOf(e.by) }));
  F.buzz(20);
  await heroWait(700 * sp);
}

async function placeSeq(e, sp) {
  const holder = $('#bsCard');
  $('#bsControls').innerHTML = '';
  const from = rectOf(holder);
  holder.innerHTML = '';
  sfx.card();
  await flyCard(e.crit ? 'critical' : null, from, coreC(), { dur: 0.4 * sp, scale0: 1.4, scale1: 0.6, arc: -80 });
  hideBomb();
  pulse($('#deck .rc-stack'));
  await wait(100);
}

async function boomSeq(e, sp) {
  bombUi(e.crit ? 'crit boom' : 'melt boom');
  $('#bsControls').innerHTML = '';
  $('#bsControls').dataset.key = '';
  $('#bsSkip').textContent = t('tapSkip');
  const holder = $('#bsCard');
  if (!holder.querySelector('.card')) holder.innerHTML = cardHtml(e.crit ? 'critical' : 'meltdown', { cls: 'big' });
  const card = holder.querySelector('.card');
  const c = rectOf(holder);
  F.geiger(0);
  duckHard(1600);
  const tl = gsap.timeline();
  hero.tl = tl;
  tl.to(card, { scale: 1.12, duration: 0.25, ease: 'power2.in' })
    .add(() => {
      sfx.boom(!!e.crit, involved(e.by));
      F.flash('#fffdf6', 0.4, 1);
      F.burst(c.x, c.y, { color: e.crit ? [FCOL.crit, '#2b2a4c', '#fffdf6'] : [FCOL.boom, '#2b2a4c', '#ffd166'], n: 28, size: 340 });
      F.shake($('#bombStage .bs-in'), 12, 0.6);
      F.buzz([160, 60, 240]);
      card.classList.add('torn');
      bombTitle(t(e.by === app.me.key ? 'bs_boomYou' : 'bs_boom', { name: nameOf(e.by) }), e.by === app.me.key ? t('bs_boomYouSub') : '');
    })
    .to(card, { scale: 0.85, rotation: -8, y: 30, opacity: 0, duration: 0.5, ease: 'power2.in' }, '+=0.35');
  await heroWait(1200 * sp);
  if (hero.tl === tl) tl.progress(1);
  hero.tl = null;
  hideBomb();
  renderSeats();
  const seat = document.querySelector(`.seat[data-pid="${e.by}"]`);
  const m = seat?.querySelector('.melted');
  if (m && !F.calm()) gsap.fromTo(m, { scale: 3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, ease: 'power3.in' });
  if (e.by === app.me.key) sfx.lose();
  await wait(200);
}

function syncBomb() {
  const p = app.pub;
  if (!p || p.phase !== 'play') { hideBomb(); return; }
  const b = p.bomb;
  const mine = b && b.pid === app.me.key;
  const ctl = $('#bsControls');
  const st = $('#bombStage');
  if (!b || !['defuse', 'doom', 'place'].includes(p.stage)) {
    if (!st.hidden && p.stage !== 'after') hideBomb();
    return;
  }
  if (st.hidden) {
    const cooled = p.stage === 'place' && !b.crit;
    bombUi(b.crit ? 'crit' : cooled ? 'cooled' : 'melt');
    $('#bsCard').innerHTML = cardHtml(b.crit ? 'critical' : 'meltdown', { cls: 'big' + (cooled ? ' frozen' : '') });
    bombTitle(b.crit ? t('bs_crit') : cooled ? t('bs_cool') : t('bs_melt'), '');
    $('#bsSkip').textContent = '';
    ctl.dataset.key = '';
  }
  const key = `${p.turnId}:${mine}:${getLang()}`;
  if (ctl.dataset.key === key) return;
  ctl.dataset.key = key;
  if (p.stage === 'defuse' && mine) {
    const has = app.mine.cards.some((c) => c.k === 'coolant');
    const streak = p.settings.house.streak && has;
    ctl.innerHTML = has
      ? `<div class="sh-actions"><button class="pp-btn big cool-btn" data-action="cool">🧊 ${esc(t('useCool'))}</button>${streak ? `<button class="pp-btn big" data-action="hold">😼 ${esc(t('holdIt'))}</button>` : ''}</div><div class="bs-hint">${esc(t('coolAuto'))}</div>`
      : `<div class="bs-hint">${esc(t('noCool'))}</div>`;
    if (has && !F.calm()) gsap.fromTo(ctl.querySelector('.pp-btn'), { scale: 0.7 }, { scale: 1, duration: 0.35, ease: 'back.out(3)' });
  } else if (p.stage === 'place' && mine) {
    const n = p.deck;
    ctl.innerHTML = `<div class="place-ui">
      <div class="place-quick"><button class="pp-btn small ghost" data-pos="0">${esc(t('posTop'))}</button><button class="pp-btn small ghost" data-pos="1">${esc(t('pos2'))}</button><button class="pp-btn small ghost" data-pos="2">${esc(t('pos3'))}</button><button class="pp-btn small ghost" data-pos="${n}">${esc(t('posBottom'))}</button><button class="pp-btn small ghost" data-pos="rand">🎲 ${esc(t('posRand'))}</button></div>
      <input id="placeIn" type="range" min="0" max="${n}" value="${Math.floor(n / 2)}">
      <div class="place-val" id="placeVal"></div>
      <button class="pp-btn big ${b.crit ? 'crit-btn' : 'cool-btn'}" data-action="place">${esc(t(b.crit ? 'placeCrit' : 'placeHide'))}</button></div>`;
    const upd = () => { const v = +$('#placeIn').value; $('#placeVal').textContent = v === 0 ? t('posTopTxt') : v >= n ? t('posBottomTxt') : t('posNth', { n: v + 1, of: n }); };
    $('#placeIn').addEventListener('input', () => { upd(); sfx.click(); });
    upd();
  } else if (p.stage === 'place') {
    ctl.innerHTML = `<div class="bs-hint">${esc(t('hiding', { name: nameOf(b.pid) }))}</div>`;
  } else if (p.stage === 'defuse') {
    ctl.innerHTML = `<div class="bs-hint">${esc(t('reaching', { name: nameOf(b.pid) }))}</div>`;
  } else ctl.innerHTML = '';
}

async function privShow(pv) {
  if (pv.k === 'peek') {
    sfx.peek();
    const card = modal(`<h2>📟 ${esc(t('peekTitle'))}</h2><p class="sh-fine left">${esc(t('peekSub'))}</p>
      <div class="peek-row">${pv.cards.map((k, i) => `<div class="slot">${cardHtml(k)}<span>${esc(i === 0 ? t('nextDraw') : '#' + (i + 1))}</span></div>`).join('') || `<p>${esc(t('emptyReactor'))}</p>`}</div>
      <div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('gotIt'))}</button></div>`);
    if (!F.calm()) gsap.fromTo(card.querySelectorAll('.card'), { y: 30, opacity: 0, rotation: -6 }, { y: 0, opacity: 1, rotation: 0, duration: 0.25, stagger: 0.08, ease: 'back.out(2)' });
    if (pv.cards.some((k) => k === 'meltdown' || k === 'critical')) setTimeout(() => sfx.alarm(), 300);
    return;
  }
  if (pv.k === 'drew') { sfx.safe(); return; }
  if (pv.k === 'got') { toast(t('youGot', { card: cname(pv.cards[0]) })); sfx.select(); }
  if (pv.k === 'lost') toast(t('youLost', { card: cname(pv.cards[0]) }), 'bad');
}

function openAlter() {
  const p = app.pub;
  const pv = app.mine.priv;
  if (!pv || pv.k !== 'alter') return;
  const order = pv.cards.map((_, i) => i);
  const draw = () => {
    const card = modal(`<h2>🎛️ ${esc(t('c_recal'))}</h2><p class="sh-fine left">${esc(t('alterSub'))}</p>
      <div class="peek-row">${order.map((i, pos) => `<div class="slot">${cardHtml(pv.cards[i])}<div class="arrows"><button class="sh-icon" data-mv="${pos}:-1" ${pos === 0 ? 'disabled' : ''}>◀</button><button class="sh-icon" data-mv="${pos}:1" ${pos === order.length - 1 ? 'disabled' : ''}>▶</button></div></div>`).join('')}</div>
      <div class="sh-actions"><button class="pp-btn primary" data-x="ok">${esc(t('lockIn'))}</button></div>`, { lock: true, tag: 'alter:' + p.turnId });
    card.querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => {
      const [pos, d] = b.dataset.mv.split(':').map(Number);
      [order[pos], order[pos + d]] = [order[pos + d], order[pos]];
      sfx.card();
      draw();
    }));
    card.querySelector('[data-x="ok"]').addEventListener('click', () => { closeModal(); act('alter', { order }); });
  };
  draw();
}

function openSalvage() {
  const p = app.pub;
  const kinds = p.discardKinds.filter((k) => k !== 'meltdown' && k !== 'critical');
  const card = modal(`<h2>♻️ ${esc(t('salvTitle'))}</h2><p class="sh-fine left">${esc(t('salvSub'))}</p><div class="name-grid">${kinds.map((k) => `<button data-salv="${k}">${cardHtml(k)}</button>`).join('')}</div>`, { lock: true, wide: true, tag: 'salvage:' + p.turnId });
  card.querySelectorAll('[data-salv]').forEach((b) => b.addEventListener('click', () => { closeModal(); act('salvage', { k: b.dataset.salv }); }));
}

function openBury() {
  const p = app.pub;
  const n = Math.max(0, p.deck - 1);
  const card = modal(`<h2>🛢️ ${esc(t('c_contain'))}</h2><p class="sh-fine left">${esc(t('x_contain'))}</p>
    <div class="place-ui"><input id="buryIn" type="range" min="0" max="${n}" value="${Math.floor(n / 2)}"><div class="place-val" id="buryVal"></div></div>
    <div class="sh-actions"><button class="pp-btn primary" data-x="ok">${esc(t('buryIt'))}</button></div>`, { lock: true, tag: 'bury:' + p.turnId });
  const upd = () => { card.querySelector('#buryVal').textContent = t('posNth', { n: +card.querySelector('#buryIn').value + 1, of: n + 1 }); };
  card.querySelector('#buryIn').addEventListener('input', upd);
  upd();
  card.querySelector('[data-x="ok"]').addEventListener('click', () => { const v = +card.querySelector('#buryIn').value; closeModal(); act('bury', { pos: v }); });
}

function stageModals() {
  const p = app.pub;
  if (!p || p.phase !== 'play') return;
  const tag = modalTag();
  const meWho = p.who === app.me.key;
  if (meWho && p.stage === 'alter' && tag !== 'alter:' + p.turnId) openAlter();
  else if (meWho && p.stage === 'salvage' && tag !== 'salvage:' + p.turnId) openSalvage();
  else if (meWho && p.stage === 'bury' && tag !== 'bury:' + p.turnId) openBury();
  else if (tag && /^(alter|salvage|bury):/.test(tag) && !tag.endsWith(':' + p.turnId)) closeModal();
}

const PRESETS = [
  { id: 'quick', icon: '⚡', patch: { packs: { chaos: false, mega: false, party: true }, house: { timer: true, streak: false, sudden: false, double: false, nohiss: false }, hand: 5, reactSecs: 2, turnSecs: 20 } },
  { id: 'classic', icon: '🧪', patch: { packs: { chaos: false, mega: false, party: true }, house: { timer: false, streak: false, sudden: false, double: false, nohiss: false }, hand: 7, reactSecs: 3, turnSecs: 30 } },
  { id: 'chaos', icon: '🌀', patch: { packs: { chaos: true, mega: true, party: true }, house: { timer: false, streak: true, sudden: true, double: false, nohiss: false }, hand: 7, reactSecs: 3, turnSecs: 30, suddenMins: 8 } },
];

function presetNow(st) {
  const found = PRESETS.find((pr) => Object.entries(pr.patch).every(([k, v]) => (typeof v === 'object' ? Object.entries(v).every(([a, b]) => !!st[k][a] === b) : st[k] === v)));
  return found ? found.id : 'custom';
}

function renderLobby() {
  const p = app.pub;
  if (!p) return;
  renderHome();
  $('#topCode').innerHTML = `<span class="${app.codeShown ? '' : 'blur'}">${esc(p.code)}</span> 👁`;
  const seated = p.players.filter((x) => !x.spectator);
  const n = seated.length;
  $('#lobbyCount').textContent = `${n}/40`;
  const want = Math.max(4, Math.min(40, n + 2));
  const empties = Math.max(0, want - p.players.length);
  setHtml($('#lobbyPlayers'), p.players.map((x) => `<div class="sh-seat ${x.id === app.me.key ? 'me' : ''} ${!x.on && !x.bot ? 'off' : ''}" data-pid="${esc(x.id)}" style="--tilt:${tilt(x.id)}deg">
      ${avatarHtml(x, 'normal')}<span class="nm">${esc(dispName(x))}</span>
      <span class="tg">${x.id === p.hostId ? '👑' : ''}${x.bot ? '🤖' : ''}${x.spectator ? '👀' : ''}${x.wins ? ` 🏆${x.wins}` : ''}</span>
      ${isHost() && x.id !== app.me.key ? `<button class="x" data-kick="${esc(x.id)}" aria-label="kick">✕</button>` : ''}</div>`).join('')
    + Array.from({ length: empties }, () => `<div class="sh-seat empty"><span class="cat-sticker ghost">＋</span><span class="nm">${esc(t('emptySeat'))}</span></div>`).join(''));
  const st = p.settings;
  const cur = presetNow(st);
  const host = isHost();
  const plan = p.plan;
  const chips = [
    ['voice', '🎙️', st.voice !== false, t('chipVoice')],
    ['chaos', '🌀', st.packs.chaos, t('pk_chaos')],
    ['mega', '💥', st.packs.mega, t('pk_mega')],
    ['timer', '⏱', st.house.timer, t('h_timer')],
  ];
  setHtml($('#setPanel'), `<div class="sh-head"><h2>${esc(t('pl_tab_setup'))}</h2><button class="pp-btn small ghost" data-action="rules">❓ ${esc(t('howTo'))}</button></div>
    <div class="hazard-rule"></div>
    <div class="sh-presets">${PRESETS.map((pr) => `<button class="sh-pre ${cur === pr.id ? 'on' : ''} ${host ? '' : 'ro'}" data-preset="${pr.id}" style="--tilt:${tilt(pr.id, 1)}deg"><span class="ic">${pr.icon}</span><b>${esc(t('pre_' + pr.id))}</b><small>${esc(t('pre_' + pr.id + 'd'))}</small></button>`).join('')}<button class="sh-pre custom ${cur === 'custom' ? 'on' : ''}" data-action="custom"><span class="ic">⚙️</span><b>${esc(t('pre_custom'))}</b><small>${esc(t(cur === 'custom' ? 'pre_customOn' : 'pre_customd'))}</small></button></div>
    <div class="sh-chips">${chips.map(([k, ic, on, label]) => `<button class="pp-chip ${on ? 'on' : ''} ${host ? '' : 'sh-ro'}" data-chip="${k}">${ic} ${esc(label)}</button>`).join('')}</div>
    <div class="lineup">
      <span class="lu melt">☢ ${esc(t('lu_melt', { n: plan.melt }))}</span>${plan.crit ? `<span class="lu crit">🟣 ${esc(t('lu_crit'))}</span>` : ''}
      <span class="lu cool">🧊 ${esc(t('lu_cool', { n: plan.coolDeck }))}</span>
      <span class="lu">🃏 ${esc(t('lu_copies', { n: plan.copies }))}</span>
      <span class="lu">✋ ${esc(t('lu_hand', { n: st.hand }))}</span>
    </div>
    ${n > plan.maxPlayers ? `<p class="warn">${esc(t('needParty'))}</p>` : ''}${n > 15 && st.packs.party ? `<p class="sh-fine left">${esc(t('bigRoom'))}</p>` : ''}`);
  const sb = $('#startBtn');
  sb.textContent = `☢ ${t('start')}`;
  const why = n < 2 ? t('needMore', { n: 2 - n }) : n > plan.maxPlayers ? t('needParty') : '';
  sb.disabled = !!why;
  $('#startWhy').textContent = host ? why || t('readyGo', { n }) : t('waitHost');
  if (modalTag() === 'custom') refreshCustom();
  lobbyUi().update();
}

let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'meowltdown',
      name: () => t('gameName'),
      tagline: () => t('blurb'),
      code: () => app.pub?.code || app.code || '',
      link: () => inviteUrl(),
      shown: () => app.codeShown,
      toggleShown: () => { app.codeShown = !app.codeShown; if (app.pub) renderLobby(); },
      count: () => (app.pub?.players || []).filter((x) => !x.spectator).length,
      min: () => 2,
      host: () => isHost(),
      me: () => app.me.key,
      players: () => app.pub?.players || [],
      invite: () => openInvite(),
      previewFrom: '#howto',
    });
  }
  return lobbyRef;
}

function setHtml(el, html) {
  const key = html.replace(/_\d+([")])/g, '$1');
  if (el._h === key) return false;
  el._h = key;
  el.innerHTML = html;
  return true;
}

function customRows() {
  const st = app.pub.settings;
  const rows = [
    { k: 'hand', type: 'step', list: [4, 5, 6, 7, 8, 9], val: st.hand, fmt: (v) => t('nCards', { n: v }) },
    { k: 'reactSecs', type: 'step', list: [2, 3, 4, 5, 6], val: st.reactSecs, fmt: (v) => t('nSec', { n: v }) },
    { k: 'turnSecs', type: 'step', list: [15, 20, 30, 45, 60, 90], val: st.turnSecs, fmt: (v) => t('nSec', { n: v }) },
  ];
  const packs = PACKS.map((x) => ({ k: 'pk:' + x.id, type: 'tog', val: !!st.packs[x.id], label: `${x.icon} ${t('pk_' + x.id)}`, sub: t('pkd_' + x.id) }));
  const house = HOUSE.map((x) => ({ k: 'h:' + x.id, type: 'tog', val: !!st.house[x.id], label: t('h_' + x.id), sub: t('hd_' + x.id) }));
  if (st.house.sudden) house.push({ k: 'suddenMins', type: 'step', list: [3, 5, 8, 10, 15, 20], val: st.suddenMins, fmt: (v) => t('nMin', { n: v }) });
  return { rows, packs, house, voice: { k: 'voice', type: 'tog', val: st.voice !== false, label: `🎙️ ${t('chipVoice')}`, sub: t('voiceSub') } };
}

function setRow(r) {
  const label = r.label || t('s_' + r.k);
  const sub = r.sub || t('sd_' + r.k);
  const ro = isHost() ? '' : 'sh-ro';
  const ctl = r.type === 'step'
    ? `<div class="sh-step ${ro}"><button data-set="${r.k}" data-d="-1">−</button><b>${esc(r.fmt(r.val))}</b><button data-set="${r.k}" data-d="1">+</button></div>`
    : `<button class="sh-tog ${r.val ? 'on' : ''} ${ro}" data-set="${r.k}" aria-pressed="${r.val}"></button>`;
  return `<div class="sh-setrow"><span>${esc(label)}<small>${esc(sub)}</small></span>${ctl}</div>`;
}

function customHtml() {
  const c = customRows();
  return `<div class="sh-set">${c.rows.map(setRow).join('')}</div><h3 class="sect">${esc(t('packs'))}</h3><div class="sh-set">${c.packs.map(setRow).join('')}</div><h3 class="sect">${esc(t('houseRules'))}</h3><div class="sh-set">${c.house.map(setRow).join('')}${setRow(c.voice)}</div>`;
}

function openCustom() {
  modal(`<h2>⚙️ ${esc(t('pre_custom'))}</h2><div id="customSets">${customHtml()}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('done'))}</button></div>`, { tag: 'custom', wide: true });
}
function refreshCustom() {
  const box = document.getElementById('customSets');
  if (box) setHtml(box, customHtml());
}

function changeSetting(el) {
  if (!isHost()) return;
  const st = app.pub.settings;
  const k = el.dataset.set;
  let patch;
  if (k.startsWith('pk:')) patch = { packs: { [k.slice(3)]: !st.packs[k.slice(3)] } };
  else if (k.startsWith('h:')) patch = { house: { [k.slice(2)]: !st.house[k.slice(2)] } };
  else if (k === 'voice') patch = { voice: st.voice === false };
  else {
    const c = customRows();
    const row = c.rows.concat(c.house).find((r) => r.k === k);
    if (!row) return;
    const i = Math.max(0, row.list.indexOf(st[k]));
    patch = { [k]: row.list[Math.max(0, Math.min(row.list.length - 1, i + Number(el.dataset.d)))] };
  }
  ui('tap');
  app.host.act({ a: 'settings', patch });
}

function inviteUrl() {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('room', app.code);
  return u.toString();
}

function openInvite() {
  const url = inviteUrl();
  const msg = `${t('inviteMsg', { code: app.code })} ${url}`;
  const card = modal(`<h2>🔗 ${esc(t('invite'))}</h2><div class="inv-code pp-code">${esc(app.code)}</div><div id="invQr" class="qr"></div>
    <div class="sh-actions"><a class="pp-btn wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="pp-btn primary" data-action="copy">${esc(t('copyLink'))}</button>${navigator.share ? `<button class="pp-btn ghost" data-action="share">${esc(t('share'))}</button>` : ''}</div>
    <div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`);
  try { card.querySelector('#invQr').innerHTML = qrSvg(url); } catch { /* qr failed */ }
}

function copyInvite() {
  const url = inviteUrl();
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast(t('copied')), () => toast(url));
}

function landscape() {
  return matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
}

function shortLand() {
  return matchMedia('(orientation: landscape) and (max-height: 430px)').matches;
}

const total0 = (hw, hh) => 4 * (hw + hh) * 0.9;

function layoutSeats() {
  const p = app.pub;
  const arena = $('#arena');
  const W = arena.clientWidth;
  const H = arena.clientHeight;
  const ids = p.order.length ? p.order : p.players.filter((x) => !x.spectator).map((x) => x.id);
  const n = ids.length;
  const meIdx = Math.max(0, ids.indexOf(app.me.key));
  const phone = W < 820 || landscape();
  const box = $('#seats');
  box.classList.toggle('compact', n > (phone ? 6 : 10) || landscape());
  box.classList.toggle('tiny', n > (phone ? 12 : 22));
  const chip = shortLand();
  box.classList.toggle('chip', chip);
  box.classList.remove('dots');
  if (chip) return chipSeats(p, ids, meIdx, W, H, box);
  const tiny = box.classList.contains('tiny');
  const comp = box.classList.contains('compact');
  const s0 = box.querySelector('.seat:not(.turn)');
  const sw = Math.max(chip ? (tiny ? 80 : 108) : tiny ? (phone ? 54 : 70) : comp ? 70 : phone ? 86 : 96, s0 && !chip ? s0.offsetWidth : 0);
  const sh = Math.max(chip ? (tiny ? 32 : 40) : tiny ? 56 : comp ? 76 : 92, s0 && !chip ? s0.offsetHeight : 0);
  const top = chip ? 6 : 14;
  const bottom = chip ? 6 : phone ? 26 : 44;
  const cx = W / 2;
  const cy = top + (H - top - bottom) / 2;
  const hh = Math.max(40, (H - top - bottom) / 2 - sh / 2);
  const hw = Math.max(60, phone ? W / 2 - sw / 2 - 6 : Math.min(W / 2 - sw / 2 - 10, hh * 1.9 + 160));
  const core = $('#core');
  core.style.left = cx + 'px';
  core.style.top = cy + 'px';
  const crowded = tiny && total0(hw, hh) / n < sw + 6;
  const stagger = crowded ? sh * 0.9 : 0;
  box.classList.toggle('crowded', crowded);
  const mw = s0 ? s0.offsetWidth + 3 : sw;
  const mh = s0 ? s0.offsetHeight + 4 : sh;
  const key = `${W}x${H}|${ids.join()}|${meIdx}|${mw}x${mh}|${crowded}`;
  if (app.seatKey === key) return app.seatPos;
  const POW = 2 / 7;
  const STEPS = 720;
  const pts = [];
  let total = 0;
  for (let k = 0; k <= STEPS; k++) {
    const a = Math.PI / 2 + (k / STEPS) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const pt = { x: cx + Math.sign(c) * Math.abs(c) ** POW * hw, y: cy + Math.sign(s) * Math.abs(s) ** POW * hh };
    if (k) total += Math.hypot(pt.x - pts[k - 1].x, pt.y - pts[k - 1].y);
    pt.len = total;
    pts.push(pt);
  }
  const pos = ids.map((id, i) => {
    const want = (((i - meIdx + n) % n) / n) * total;
    let j = 0;
    while (j < STEPS - 1 && pts[j + 1].len <= want) j++;
    const a0 = pts[j];
    const a1 = pts[j + 1];
    const f = a1.len > a0.len ? Math.min(1, Math.max(0, (want - a0.len) / (a1.len - a0.len))) : 0;
    let x = a0.x + (a1.x - a0.x) * f;
    let y = a0.y + (a1.y - a0.y) * f;
    if (stagger && i % 2) {
      const dx = cx - x;
      const dy = cy - y;
      const d = Math.hypot(dx, dy) || 1;
      x += (dx / d) * stagger;
      y += (dy / d) * stagger;
    }
    return { id, x, y };
  });
  relaxSeats(pos, { W, H, sw: mw, sh: mh, top: 4, bottom: chip ? 4 : phone ? 34 : 44, core: { x: cx, y: cy, w: core.offsetWidth + 6, h: core.offsetHeight + 4 }, pin: ids[meIdx] });
  app.seatKey = key;
  app.seatPos = pos;
  return pos;
}

function chipSeats(p, ids, meIdx, W, H, box) {
  const n = ids.length;
  const core = $('#core');
  const cw = core.offsetWidth;
  core.style.left = cw / 2 + 10 + 'px';
  core.style.top = H / 2 + 'px';
  const x0 = cw + 22;
  const fits = (sw, sh, g) => Math.max(1, Math.floor((W - x0 - 4) / (sw + g))) * Math.max(1, Math.floor((H - 4) / (sh + g))) >= n;
  const tiny = !fits(108, 40, 10);
  const dots = tiny && !fits(80, 32, 10);
  const ds = [36, 32, 28, 24].find((d) => fits(d, d, 6)) || 24;
  box.classList.toggle('tiny', tiny);
  box.classList.toggle('dots', dots);
  box.classList.remove('compact', 'crowded');
  box.style.setProperty('--dot', ds + 'px');
  const sw = dots ? ds : tiny ? 80 : 108;
  const sh = dots ? ds : tiny ? 32 : 40;
  const cols = Math.max(1, Math.min(n, Math.floor((W - x0 - 4) / (sw + (dots ? 6 : 10)))));
  const rows = Math.ceil(n / cols);
  const gx = (W - x0 - cols * sw) / (cols + 1);
  const gy = Math.max(6, (H - rows * sh) / (rows + 1));
  const key = `chip|${W}x${H}|${ids.join()}|${meIdx}|${cw}`;
  if (app.seatKey === key) return app.seatPos;
  const pos = ids.map((id, i) => {
    const k = (i - meIdx + n) % n;
    const c = k % cols;
    const r = Math.floor(k / cols);
    return { id, x: x0 + gx + c * (sw + gx) + sw / 2, y: gy + r * (sh + gy) + sh / 2 };
  });
  app.seatKey = key;
  app.seatPos = pos;
  return pos;
}

function relaxSeats(pos, { W, H, sw, sh, top, bottom, core, pin }) {
  const minX = sw / 2 + 2;
  const maxX = W - sw / 2 - 2;
  const minY = top + sh / 2;
  const maxY = H - bottom - sh / 2;
  for (let it = 0; it < 400; it++) {
    let moved = false;
    for (let i = 0; i < pos.length; i++) {
      const a = pos[i];
      for (let j = i + 1; j < pos.length; j++) {
        const b = pos[j];
        const ox = sw - Math.abs(a.x - b.x);
        const oy = sh - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        const wa = a.id === pin ? 0 : b.id === pin ? 1 : 0.5;
        if (ox < oy) {
          const d = (a.x < b.x ? -1 : 1) * ox;
          a.x += d * wa;
          b.x -= d * (1 - wa);
        } else {
          const d = (a.y < b.y ? -1 : 1) * oy;
          a.y += d * wa;
          b.y -= d * (1 - wa);
        }
      }
    }
    for (const a of pos) {
      const ox = (core.w + sw) / 2 - Math.abs(a.x - core.x);
      const oy = (core.h + sh) / 2 - Math.abs(a.y - core.y);
      if (ox > 0 && oy > 0) {
        if (ox < oy) a.x += (a.x < core.x ? -1 : 1) * ox;
        else a.y += (a.y < core.y ? -1 : 1) * oy;
      }
      a.x = Math.min(maxX, Math.max(minX, a.x));
      a.y = Math.min(maxY, Math.max(minY, a.y));
    }
    if (!moved) break;
  }
}

function renderSeats() {
  const p = app.pub;
  const pos = layoutSeats();
  const box = $('#seats');
  const keep = new Set();
  const lang = getLang();
  pos.forEach(({ id, x, y }, i) => {
    const pl = P(id);
    if (!pl) return;
    keep.add(id);
    let s = box.querySelector(`.seat[data-pid="${id}"]`);
    if (!s) {
      s = document.createElement('div');
      s.className = 'seat';
      s.dataset.pid = id;
      s.style.setProperty('--tilt', `${tilt(id, 3)}deg`);
      box.appendChild(s);
    }
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    const turn = p.phase === 'play' && p.turn === id;
    s.classList.toggle('turn', turn);
    s.classList.toggle('me', id === app.me.key);
    s.classList.toggle('out', pl.out);
    s.classList.toggle('off', !pl.on && !pl.bot);
    const mood = pl.out ? 'dead' : p.bomb && p.bomb.pid === id ? 'scared' : p.winner === id ? 'happy' : 'normal';
    const sig = `${pl.avatar}|${pl.color}|${mood}|${pl.cards}|${pl.name}|${turn ? p.turnsLeft : 0}|${lang}|${i}`;
    if (s._sig !== sig) {
      s._sig = sig;
      s.innerHTML = `<span class="no">${i + 1}</span><div class="ava">${avatarHtml(pl, mood)}<span class="cc">${pl.cards}</span>${turn && p.turnsLeft > 1 ? `<span class="tl">×${p.turnsLeft}</span>` : ''}</div>
        <div class="melted">${esc(t('melted'))}</div><div class="nm">${esc(id === app.me.key ? t('you') : dispName(pl))}${pl.bot ? ' 🤖' : ''}</div>`;
    }
  });
  for (const s of [...box.children]) if (!keep.has(s.dataset.pid)) s.remove();
}

function renderDiscard() {
  const p = app.pub;
  setHtml($('#discardPile'), p.discard.slice(-3).map((k, i) => cardHtml(k).replace('class="card', `style="--r:${((i * 37) % 22) - 11}deg" class="card`)).join('') || `<div class="disc-empty">${esc(t('discard'))}</div>`);
}

function renderMeter() {
  const p = app.pub;
  const d = danger();
  const pct = Math.round(d * 100);
  const tier = d > 0.6 || (p.deck <= 3 && p.deck > 0) ? 4 : d > 0.35 ? 3 : d > 0.2 ? 2 : d > 0.1 ? 1 : 0;
  const m = $('#meter');
  const sig = `${pct}|${tier}|${getLang()}`;
  if (m._sig === sig) return;
  m._sig = sig;
  m.className = 'meter t' + tier;
  m.innerHTML = `<span class="mt-l">☢ ${esc(t('odds'))}</span><span class="mt-bar">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.ceil(d * 10) ? 'on' : ''}"></i>`).join('')}</span><b>${pct}%</b>`;
  $('#deck').style.setProperty('--heat', ['#06d6a0', '#9be15d', '#ffd166', '#ff8c42', '#ef476f'][tier]);
  $('#deck').classList.toggle('hot', tier >= 3);
}

function nowText() {
  const p = app.pub;
  const me = app.me.key;
  if (p.phase === 'over') return [t('now_over', { name: nameOf(p.winner) }), ''];
  if (!amIn() && p.stage === 'act') return [t(P(me)?.out ? 'now_out' : 'now_spec', { name: nameOf(p.turn) }), 'idle'];
  switch (p.stage) {
    case 'deal': return [t('now_deal'), 'idle'];
    case 'act':
      if (p.turn === me) return [p.turnsLeft > 1 ? t('now_mineN', { n: p.turnsLeft }) : t('now_mine'), ''];
      return [t('now_wait', { name: nameOf(p.turn) }), 'idle'];
    case 'react': {
      const pd = p.pending;
      const has = amIn() && app.mine.cards.some((c) => c.k === 'hiss') && !p.settings.house.nohiss;
      const what = pd ? (pd.type === 'single' ? cname(pd.k) : t('combo_' + pd.type)) : '';
      if (has) return [t(pd && pd.hiss % 2 ? 'now_hissBack' : 'now_hiss', { name: nameOf(pd?.by), what }), ''];
      return [t('now_played', { name: nameOf(pd?.by), what }), 'idle'];
    }
    case 'defuse': return [t('now_defuse', { name: nameOf(p.bomb?.pid) }), ''];
    case 'doom': return [t('now_doom', { name: nameOf(p.bomb?.pid) }), ''];
    case 'place': return [t('hiding', { name: nameOf(p.bomb?.pid) }), 'idle'];
    case 'give': return p.who === me ? [t('now_give', { name: nameOf(p.giveTo) }), ''] : [t('now_giving', { name: nameOf(p.who), to: nameOf(p.giveTo) }), 'idle'];
    case 'alter': return [t('now_alter', { name: nameOf(p.who) }), 'idle'];
    case 'salvage': return [t('now_salvage', { name: nameOf(p.who) }), 'idle'];
    case 'bury': return [t('now_bury', { name: nameOf(p.who) }), 'idle'];
    case 'after': return [t('now_after'), 'idle'];
    default: return ['', 'idle'];
  }
}

function localClassify(ids) {
  const cards = ids.map((i) => app.mine.cards.find((c) => c.i === i)).filter(Boolean);
  const kinds = cards.map((c) => c.k);
  if (!cards.length || kinds.some((k) => k === 'meltdown' || k === 'critical')) return null;
  if (cards.length === 1) return PLAYABLE.has(kinds[0]) && kinds[0] !== 'hiss' ? { type: 'single', k: kinds[0] } : null;
  const same = kinds.every((k) => k === kinds[0]);
  if (same && cards.length === 2) return { type: 'pair' };
  if (same && cards.length === 3) return { type: 'triple' };
  if (cards.length === 5 && new Set(kinds).size === 5) return { type: 'five' };
  return null;
}

function renderDock() {
  const p = app.pub;
  if (!p) return;
  const box = $('#dockActions');
  let html = '';
  const hb = $('#hissBar');
  let hiss = false;
  if (p.phase === 'over') html = '';
  else if (!amIn()) {
    const me = P(app.me.key);
    html = `<span class="dock-note">${esc(t(me && me.out ? 'dock_out' : 'dock_spec'))}</span>`;
  } else if (p.stage === 'give' && p.who === app.me.key) {
    const c = app.mine.cards.find((x) => x.i === app.sel[0]);
    html = `<button class="pp-btn primary" data-action="give" ${c ? '' : 'disabled'}>🐟 ${esc(c ? t('giveX', { card: cname(c.k) }) : t('tapGive'))}</button>`;
  } else {
    hiss = p.stage === 'react' && !!p.pending && !p.settings.house.nohiss && !app.playAnim && app.mine.cards.some((c) => c.k === 'hiss');
    if (myTurn()) {
      const c = localClassify(app.sel);
      const label = !app.sel.length ? t('tapCard') : c ? (c.type === 'single' ? t('playX', { card: cname(c.k) }) : t('playX', { card: t('combo_' + c.type) })) : t('badPlay');
      html += `<button class="pp-btn play-btn" data-action="play" ${c ? '' : 'disabled'}>${esc(label)}</button>`;
      html += `<button class="pp-btn primary draw-btn" data-action="draw">☢ ${esc(t('draw'))}</button>`;
    }
  }
  setHtml(box, html);
  const hsig = hiss ? `${p.turnId}|${p.pending.hiss}|${getLang()}` : '';
  if (hb._sig !== hsig) {
    hb._sig = hsig;
    hb.hidden = !hiss;
    if (hiss) {
      hb.innerHTML = `<button class="hiss-btn" data-action="hiss"><span class="hb-ic">🙀</span><b>${esc(t(p.pending.hiss % 2 ? 'hissUnblock' : 'hissBtn'))}</b><span class="hb-bar"><i id="hissFill"></i></span></button>`;
      if (!F.calm()) gsap.fromTo(hb.firstElementChild, { y: 40, scale: 0.8 }, { y: 0, scale: 1, duration: 0.15, ease: 'back.out(2)' });
      F.buzz(30);
    }
  }
}

function renderSelInfo() {
  const box = $('#selInfo');
  const c = app.sel.length === 1 ? app.mine.cards.find((x) => x.i === app.sel[0]) : null;
  const on = !!c && app.pub.phase === 'play';
  const sig = on ? `${c.k}|${getLang()}` : '';
  if (box._sig === sig) return;
  box._sig = sig;
  box.hidden = !on;
  if (on) box.innerHTML = `<b class="f-${fnOf(c.k)}">${esc(cname(c.k))}</b> ${esc(t('x_' + c.k))}`;
}

function renderHand() {
  const p = app.pub;
  const box = $('#hand');
  const giving = p.stage === 'give' && p.who === app.me.key;
  const cards = [...app.mine.cards].sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || a.i - b.i);
  const n = cards.length;
  const W = box.clientWidth || innerWidth;
  const cw = cardW();
  const raw = n > 1 ? ((W - 30 - cw) / (n - 1) - cw) / (2 * cw) : 0;
  const ov = n > 1 ? Math.min(-0.04, Math.max(-0.245, raw)) : 0;
  const crowded = raw < -0.245;
  const hs = initHScroll(box);
  box.style.setProperty('--ov', ov);
  const sig = cards.map((c) => c.i).join(',') + '|' + crowded + '|' + app.sel.join(',') + '|' + giving + '|' + myTurn() + '|' + (p.stage === 'react') + '|' + getLang() + '|' + W;
  if (box._sig === sig) return;
  box._sig = sig;
  const have = new Map([...box.querySelectorAll(':scope > .card')].map((el) => [Number(el.dataset.card), el]));
  const keep = new Set();
  cards.forEach((c, idx) => {
    const sel = app.sel.includes(c.i);
    const d = n > 1 ? (idx - (n - 1) / 2) / ((n - 1) / 2) : 0;
    const flat = shortLand() || crowded;
    const rot = flat ? 0 : d * Math.min(8, n * 1.2);
    const lift = flat ? 0 : d * d * Math.min(12, n * 1.5);
    const dim = !giving && !myTurn() && !(c.k === 'hiss' && p.stage === 'react');
    let el = have.get(c.i);
    if (!el || el.dataset.lang !== getLang()) {
      const tp = document.createElement('template');
      tp.innerHTML = cardHtml(c.k, { id: c.i }).trim();
      const fresh = tp.content.firstElementChild;
      fresh.dataset.lang = getLang();
      if (el) el.replaceWith(fresh);
      el = fresh;
    }
    keep.add(el);
    el.classList.toggle('sel', sel);
    el.classList.toggle('pick', giving);
    el.classList.toggle('dim', dim);
    el.style.setProperty('--rot', `${rot}deg`);
    el.style.setProperty('--lift', `${lift}px`);
    if (box.children[idx] !== el) box.insertBefore(el, box.children[idx] || null);
  });
  for (const el of [...box.children]) if (!keep.has(el)) el.remove();
  const known = box._ids;
  box._ids = new Set(cards.map((c) => c.i));
  if (known && !F.calm()) {
    for (const c of cards) {
      if (known.has(c.i)) continue;
      const el = box.querySelector(`.card[data-card="${c.i}"]`);
      if (el) gsap.fromTo(el, { y: -60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'back.out(1.8)', clearProps: 'y,opacity' });
    }
  }
  hs.update();
  if (app.sel.length) hs.reveal(box.querySelector(`.card[data-card="${app.sel[app.sel.length - 1]}"]`));
}

function phaseHead() {
  const p = app.pub;
  if (p.phase === 'over') return [t('ph_over'), t('ph_round', { n: p.round })];
  const alive = p.order.filter((id) => !P(id)?.out).length;
  const title = p.stage === 'act' ? (p.turn === app.me.key ? t('ph_yours') : t('ph_turn', { name: nameOf(p.turn) })) : t('ph_' + (p.stage || 'deal'));
  return [title, t('ph_sub', { n: p.round, alive, deck: p.deck })];
}

function turnLayer() {
  const p = app.pub;
  const strip = $('#turnStrip');
  const on = p.phase === 'play' && p.stage === 'act' && p.turn;
  const mine = on && p.turn === app.me.key;
  document.body.classList.toggle('sh-my-turn', !!mine);
  if (!on) { strip.hidden = true; return; }
  const ids = p.order;
  let nextId = null;
  let i = ids.indexOf(p.turn);
  for (let k = 0; k < ids.length; k++) { i = (i + p.dir + ids.length) % ids.length; if (!P(ids[i])?.out) { nextId = ids[i]; break; } }
  strip.hidden = false;
  strip.className = 'sh-turn-strip' + (mine ? ' mine' : '');
  const html = mine
    ? `🔔 ${esc(t('turnYou'))}${p.turnsLeft > 1 ? ` · ×${p.turnsLeft}` : ''}`
    : `<span class="tw">${avatarHtml(P(p.turn), 'normal', 'mini')}<b>${esc(t('turnOf', { name: nameOf(p.turn) }))}</b></span>${nextId && nextId !== p.turn ? `<span class="tn">${esc(nextId === app.me.key ? t('turnNextYou') : t('turnNext', { name: nameOf(nextId) }))}</span>` : ''}`;
  setHtml(strip, html);
  const turnStart = `${p.round}:${p.turn}`;
  if (app.turnKey === turnStart) return;
  app.turnKey = turnStart;
  if (mine) splash();
  else if (nextId === app.me.key) { F.buzz(50); ui('tap'); }
}

function splash() {
  const el = $('#turnSplash');
  sfx.turn();
  F.buzz([60, 40, 60]);
  el.style.setProperty('--tc', app.me.color);
  el.innerHTML = `<div class="ts-in">${avatarHtml(app.me, 'happy', 'big')}<div class="ts-t">${esc(t('turnYou'))}</div><div class="ts-s">${esc(t('turnHint'))}</div></div>`;
  el.hidden = false;
  el.onclick = () => { el.hidden = true; };
  if (!F.calm()) gsap.fromTo(el.firstChild, { scale: 0.6, opacity: 0, rotation: -6 }, { scale: 1, opacity: 1, rotation: -2, duration: 0.25, ease: 'back.out(2)' });
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; }, 900);
}

function titleCard(icon, title, sub = '', tone = '') {
  const el = $('#ppTitle');
  el.className = 'pp-title ' + tone;
  el.querySelector('.ic').textContent = icon;
  el.querySelector('.tt').textContent = title;
  el.querySelector('.ts').textContent = sub;
  void el.offsetWidth;
  el.classList.add('on');
  ui('reveal');
  el.onclick = () => el.classList.remove('on');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), 1200);
}

function renderTable() {
  renderSideLog();
  const p = app.pub;
  if (!p || p.phase === 'lobby') return;
  const over = p.phase === 'over' && app.shownWin === p.round;
  $('#arena').hidden = over;
  $('#handDock').hidden = over;
  $('#results').hidden = !over;
  const [pt, ps] = phaseHead();
  setHtml($('#phaseTitle'), esc(pt));
  setHtml($('#phaseSub'), esc(ps));
  const [now, cls] = nowText();
  const nl = $('#nowLine');
  if (nl._t !== now) {
    nl._t = now;
    nl.textContent = now;
    nl.className = 'sh-now ' + cls;
    if (cls !== 'idle' && !F.calm()) gsap.fromTo(nl, { scale: 0.96 }, { scale: 1, duration: 0.2, ease: 'back.out(2)' });
  }
  if (over) { document.body.classList.remove('sh-my-turn'); $('#turnStrip').hidden = true; renderResults(); return; }
  renderSeats();
  $('#deckCount').textContent = p.deck;
  $('#arena').classList.toggle('rev', p.dir < 0);
  renderMeter();
  const cm = $('#critMark');
  cm.hidden = p.crit < 0;
  if (p.crit >= 0) cm.textContent = p.crit === 0 ? t('critTop') : t('critPos', { n: p.crit + 1 });
  if (!app.busy) {
    renderDiscard();
    if (p.stage === 'react') renderPending();
    else clearPending();
  }
  turnLayer();
  renderDock();
  renderSelInfo();
  renderVoice();
  renderHand();
  stageModals();
  if (!app.busy) syncBomb();
}

function showResults() {
  const p = app.pub;
  app.shownWin = p.round;
  closeModal();
  const mine = p.winner === app.me.key;
  if (mine) sfx.win(); else sfx.pop();
  renderTable();
  setTimeout(() => {
    const h = document.querySelector('#results .sh-hero');
    const r = h ? rectOf(h) : { x: innerWidth / 2, y: innerHeight / 3 };
    confetti(r.x, r.y, mine ? 60 : 30);
  }, 1500);
}

function renderResults() {
  const p = app.pub;
  const ranks = [...p.players].filter((x) => p.order.includes(x.id)).sort((a, b) => (a.place || 99) - (b.place || 99));
  const w = P(p.winner);
  const top = [ranks[1], ranks[0], ranks[2]];
  const podium = `<div class="pp-podium">${top.map((x, k) => (x ? `<div class="pd p${[2, 1, 3][k]}">${[2, 1, 3][k] === 1 ? '<span class="crown">👑</span>' : ''}${avatarHtml(x, x.out ? 'dead' : 'happy')}<span class="nm">${esc(dispName(x))}</span><div class="blk">${[2, 1, 3][k]}</div></div>` : '')).join('')}</div>`;
  const html = `${podium}
    <div class="sh-hero">${w ? avatarHtml(w, 'happy') : ''}<h2>${esc(p.winner === app.me.key ? t('res_you') : t('res_win', { name: dispName(w) }))}</h2><p class="sh-fine">${esc(t('res_sub', { n: p.round }))}</p></div>
    <div class="sh-actions">${isHost() ? `<button class="pp-btn big primary" data-action="again">☢ ${esc(t('again'))}</button><button class="pp-btn big ghost" data-action="tolobby">${esc(t('toLobby'))}</button>` : `<p class="sh-fine">${esc(t('waitHost'))}</p>`}</div>
    <div class="pp-card res-list"><h3>${esc(t('res_list'))}</h3>${ranks.map((x) => `<div class="rl-row ${x.id === p.winner ? 'win' : ''}"><b>#${x.place || '-'}</b>${avatarHtml(x, x.out ? 'dead' : 'happy', 'mini')}<span class="nm">${esc(dispName(x))}</span><span class="grow"></span><span class="pts">${x.id === p.winner ? '+1 🏆' : '☢'}</span><span class="tot">🏆 ${x.wins}</span></div>`).join('')}</div>`;
  setHtml($('#results'), html);
}

function pickTarget(titleText, cb, { allowEmpty = false } = {}) {
  const p = app.pub;
  const others = p.order.map(P).filter((x) => x && !x.out && x.id !== app.me.key);
  const card = modal(`<h2>🎯 ${esc(titleText)}</h2><div class="target-grid">${others.map((x) => `<button data-tg="${esc(x.id)}" ${!allowEmpty && !x.cards ? 'disabled' : ''}>${avatarHtml(x, 'scared')}<b>${esc(dispName(x))}</b><small>${esc(t('nCards', { n: x.cards }))}</small></button>`).join('')}</div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('cancel'))}</button></div>`, { wide: others.length > 6 });
  card.querySelectorAll('[data-tg]').forEach((b) => b.addEventListener('click', () => { closeModal(); cb(b.dataset.tg); }));
}

function pickName(cb) {
  const kinds = Object.keys(CARDS).filter((k) => k !== 'meltdown' && k !== 'critical' && (!CARDS[k].pack || app.pub.settings.packs[CARDS[k].pack]));
  const card = modal(`<h2>${esc(t('nameCard'))}</h2><div class="name-grid">${kinds.map((k) => `<button data-nm="${k}">${cardHtml(k)}</button>`).join('')}</div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('cancel'))}</button></div>`, { wide: true });
  card.querySelectorAll('[data-nm]').forEach((b) => b.addEventListener('click', () => { closeModal(); cb(b.dataset.nm); }));
}

function doPlay() {
  const c = localClassify(app.sel);
  if (!c || !myTurn()) return;
  const ids = [...app.sel];
  const go = (extra = {}) => { app.sel = []; act('play', { ids, ...extra }); };
  if (c.type === 'pair') return pickTarget(t('pickSteal'), (tg) => go({ target: tg }));
  if (c.type === 'triple') return pickTarget(t('pickDemand'), (tg) => pickName((nm) => go({ target: tg, name: nm })));
  if (c.type === 'single' && TARGETED.has(c.k)) return pickTarget(t(c.k === 'target' ? 'pickOverload' : 'pickBribe'), (tg) => go({ target: tg }), { allowEmpty: c.k === 'target' });
  return go();
}

function rules() {
  const list = ['meltdown', 'coolant', 'hiss', 'nap', 'overload', 'peek', 'scramble', 'bribe', 'cat1', 'reverse', 'bottom', 'recal', 'target', 'critical', 'contain'];
  modal(`<div class="rules"><h2>${esc(t('rulesTitle'))}</h2>
    <p>${t('rules1')}</p><p>${t('rules2')}</p>
    <h3>${esc(t('rulesCombo'))}</h3><ul><li>${t('combo2')}</li><li>${t('combo3')}</li><li>${t('combo5')}</li></ul>
    <h3>${esc(t('rulesHiss'))}</h3><p>${t('rulesHissTxt')}</p>
    <h3>${esc(t('rulesCards'))}</h3><div class="cardlist">${list.map((k) => `<div class="cl-item">${cardHtml(k)}<small>${esc(t('x_' + k))}</small></div>`).join('')}</div>
    <div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('letsGo'))}</button></div></div>`, { wide: true });
}

function credits() {
  modal(`<h2>${esc(t('credits'))}</h2><div class="rules"><p>${t('credits1')}</p><p>${t('credits2')}</p><p class="sh-fine left">${t('credits3')}</p></div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
}

function openMenu() {
  const inGame = app.pub && app.pub.phase !== 'lobby';
  const card = modal(`<h2>☰ ${esc(t('menu'))}</h2>
    <div class="sh-set">
      <div class="sh-setrow"><span>${esc(t('langLabel'))}</span><button class="pp-btn small ghost" data-m="lang">${getLang() === 'zh' ? 'English' : '中文'}</button></div>
      <div class="sh-setrow"><span>🔊 ${esc(t('sound'))}</span><input type="range" id="sfxVol" min="0" max="100" value="${Math.round(F.getSfxVolume() * 100)}"></div>
      <div class="sh-setrow"><span>🎵 ${esc(t('music'))}<small>${esc(t('musicSub'))}</small></span><input type="range" id="musVol" min="0" max="100" value="${Math.round(getMusicVolume() * 100)}"></div>
      <div class="sh-setrow"><span>${esc(t('motion'))}</span><div class="sh-seg"><button data-motion="full" class="${document.body.classList.contains('calm') ? '' : 'on'}">${esc(t('mFull'))}</button><button data-motion="calm" class="${document.body.classList.contains('calm') ? 'on' : ''}">${esc(t('mCalm'))}</button></div></div>
      <div><div class="sh-setrow"><span>${esc(t('quality'))} <small>${esc(t('qNow', { q: t('q_' + quality()) }))}</small></span></div><div class="sh-seg">${['auto', 'high', 'med', 'low'].map((m) => `<button data-q="${m}" class="${qualityMode() === m ? 'on' : ''}">${esc(t('q_' + m))}</button>`).join('')}</div></div>
    </div>
    <div class="sh-actions">
      <button class="pp-btn ghost" data-action="rules">❓ ${esc(t('howTo'))}</button>
      ${isHost() && inGame && app.pub.phase === 'play' ? `<button class="pp-btn danger" data-action="tolobby">${esc(t('endRound'))}</button>` : ''}
      ${isHost() && inGame ? `<button class="pp-btn ghost" data-action="hostmenu">👥 ${esc(t('players'))}</button>` : ''}
      <button class="pp-btn ghost" data-action="leave">🚪 ${esc(t('leave'))}</button>
      <button class="pp-btn primary" data-close>${esc(t('close'))}</button>
    </div>`, { tag: 'menu' });
  card.querySelector('#musVol').addEventListener('input', (e) => setMusicVolume(e.target.value / 100));
  card.querySelector('#sfxVol').addEventListener('input', (e) => F.setSfxVolume(e.target.value / 100));
  card.querySelector('#sfxVol').addEventListener('change', () => sfx.select());
}

function hostMenu() {
  const p = app.pub;
  modal(`<h2>👥 ${esc(t('players'))}</h2><div class="target-grid">${p.players.filter((x) => x.id !== app.me.key).map((x) => `<button data-kick="${esc(x.id)}">${avatarHtml(x)}<b>${esc(dispName(x))}</b><small>${esc(t('remove'))}</small></button>`).join('')}</div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`, { wide: true });
}

function openBoard() {
  const p = app.pub;
  if (!p) return;
  const list = [...p.players].filter((x) => !x.spectator || x.wins).sort((a, b) => b.wins - a.wins || (a.place || 99) - (b.place || 99));
  modal(`<h2>🏆 ${esc(t('board'))}</h2><div class="res-list">${list.map((x, i) => `<div class="rl-row ${x.out ? 'out' : ''}"><b>${i + 1}</b>${avatarHtml(x, x.out ? 'dead' : 'normal', 'mini')}<span class="nm">${esc(dispName(x))}</span><span class="grow"></span><span class="pts">🂠 ${x.cards}</span><span class="tot">🏆 ${x.wins}</span></div>`).join('')}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
}

function openLog() {
  const list = [...app.logs].reverse().filter((e) => logText(e));
  modal(`<h2>📜 ${esc(t('logTitle'))}</h2><div class="log-list">${list.map((e) => `<div class="tk ${LOG_TONE[e.k] || ''}">${esc(logText(e))}</div>`).join('') || `<p class="sh-fine">${esc(t('logEmpty'))}</p>`}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
}

function speak(pid, lv) {
  const a = document.querySelector(`.seat[data-pid="${pid}"] .ava`);
  if (!a) return;
  a.classList.toggle('talk', lv > 0.02);
  clearTimeout(a._talk);
  if (lv > 0.02) a._talk = setTimeout(() => a.classList.remove('talk'), 280);
}

function renderVoice() {
  if (!app.pub) return;
  const calls = V.inCallSet();
  $$('.seat').forEach((el) => {
    el.classList.toggle('incall', calls.has(el.dataset.pid));
    el.classList.toggle('vmuted', V.isBlocked(el.dataset.pid));
  });
}

function onFx(m) {
  const p = P(m.from);
  if (!p) return;
  const at = document.querySelector(`.seat[data-pid="${m.from}"] .ava`);
  if (m.k === 'react') { F.floatEmoji(m.e, dispName(p), at); sfx.pop(); return; }
  if (m.k === 'chat') {
    sfx.chat();
    const b = document.createElement('div');
    b.className = 'bubble';
    b.innerHTML = `<b>${esc(dispName(p))}</b>`;
    b.appendChild(document.createTextNode(m.text));
    const r = rectOf(at);
    b.style.left = Math.min(innerWidth - 230, Math.max(8, r.x - 40)) + 'px';
    b.style.top = Math.max(60, r.y - 90) + 'px';
    document.body.appendChild(b);
    gsap.fromTo(b, { scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'back.out(2)' });
    gsap.to(b, { opacity: 0, y: -10, delay: 4.5, duration: 0.3, onComplete: () => b.remove() });
  }
}

let hurryBtn = null;
const HURRY_STAGES = ['act', 'place', 'bury', 'give', 'alter', 'salvage'];
function hurryTick(p) {
  const tm = $('#timer');
  if (!hurryBtn) hurryBtn = initHurry({ mount: tm.parentNode, before: tm, onHurry: () => { if (app.pub) app.host.act({ a: 'hurry', ctx: app.pub.turnId }); } });
  let key = null;
  let name = '';
  if (p && isHost() && p.phase === 'play' && !$('#table').hidden && !p.left && HURRY_STAGES.includes(p.stage)) {
    const who = P(p.who || p.turn);
    if (who && !who.bot && who.on !== false && who.id !== app.me.key) { key = `${p.turnId}`; name = dispName(who); }
  }
  hurryBtn.update(key, name);
}

function timerLoop() {
  const p = app.pub;
  const tm = $('#timer');
  hurryTick(p);
  if (!p || p.phase !== 'play' || $('#table').hidden) { if (!tm.hidden) tm.hidden = true; return; }
  const rem = Math.max(0, p.left - (performance.now() - app.recvAt));
  const frac = p.dur ? Math.min(1, rem / p.dur) : 0;
  const sec = Math.ceil(rem / 1000);
  const fill = document.getElementById('hissFill');
  if (fill && p.stage === 'react') fill.style.transform = `scaleX(${frac})`;
  const showT = !!(p.left > 0 && p.dur && ['act', 'give', 'alter', 'salvage', 'bury', 'defuse', 'place'].includes(p.stage));
  if (tm.hidden === showT) tm.hidden = !showT;
  if (showT) {
    tm.querySelector('i').style.transform = `scaleX(${frac})`;
    const s = String(sec);
    const b = tm.querySelector('b');
    if (b.textContent !== s) b.textContent = s;
    const urgent = sec <= 5 && (p.turn === app.me.key || p.who === app.me.key || p.bomb?.pid === app.me.key);
    tm.classList.toggle('warn', sec <= 5);
    if (urgent && sec !== app.lastSec && sec > 0) { app.lastSec = sec; sfx.tick(); }
  }
  if (!$('#bombStage').hidden && p.dur && ['defuse', 'doom', 'place'].includes(p.stage)) $('#bsBar').style.transform = `scaleX(${frac})`;
}
setInterval(timerLoop, 100);

const PEEK = { vars: ['--card-w'], cls: 'mow-peek' };
bindPeek($('#hand'), '.card', { opts: () => PEEK });
const topDiscard = () => { const c = $('#discardPile').querySelectorAll('.card'); return c[c.length - 1] || null; };
bindPeek($('#discardPile'), '.card', { pick: topDiscard, opts: () => PEEK });
$('#discardPile').addEventListener('click', () => { const c = topDiscard(); if (c) openPeek(c, PEEK); });

function setAvatar(f, a) {
  app.me.avatar = `${f}-${a}`;
  saveMe();
  renderHome();
  if (!F.calm()) gsap.fromTo('#mePreview .cat-sticker', { scale: 1.2, rotation: 8 }, { scale: 1, rotation: 0, duration: 0.3, ease: 'back.out(3)' });
}

const RAND = { zh: ['阿喵', '橘子博士', '咪咪', '小黑', '豆腐猫', '肥仔', '福气', '奶茶', '团子'], en: ['Dr. Fluff', 'Mochi', 'Captain Purr', 'Biscuit', 'Nugget', 'Pickles', 'Noodle', 'Tofu'] };

document.addEventListener('click', async (e) => {
  sfx.unlock();
  kickMusic();
  if (!$('#bombStage').hidden && e.target.closest('#bombStage') && !e.target.closest('button, input')) { skipHero(); return; }
  if (e.target.closest('[data-close]')) { closeModal(); return; }
  const btab = e.target.closest('[data-btab]');
  if (btab) { app.buildTab = btab.dataset.btab; renderBuilder(); ui('tap'); return; }
  const fur = e.target.closest('[data-fur]');
  if (fur) { setAvatar(fur.dataset.fur, app.me.avatar.split('-')[1]); sfx.select(); return; }
  const acc = e.target.closest('[data-acc]');
  if (acc) { setAvatar(app.me.avatar.split('-')[0], acc.dataset.acc); sfx.pop(); return; }
  const col = e.target.closest('[data-col]');
  if (col) { app.me.color = col.dataset.col; saveMe(); renderHome(); sfx.select(); return; }
  const pre = e.target.closest('[data-preset]');
  if (pre) { if (isHost()) { const pr = PRESETS.find((x) => x.id === pre.dataset.preset); app.host.act({ a: 'settings', patch: pr.patch }); ui('stamp'); } return; }
  const chip = e.target.closest('[data-chip]');
  if (chip) {
    if (!isHost()) return;
    const k = chip.dataset.chip;
    const st = app.pub.settings;
    const patch = k === 'voice' ? { voice: st.voice === false } : k === 'timer' ? { house: { timer: !st.house.timer } } : { packs: { [k]: !st.packs[k] } };
    app.host.act({ a: 'settings', patch });
    ui('tap');
    return;
  }
  const set = e.target.closest('[data-set]');
  if (set) { changeSetting(set); return; }
  const q = e.target.closest('[data-q]');
  if (q) { setQualityMode(q.dataset.q); openMenu(); return; }
  const motion = e.target.closest('[data-motion]');
  if (motion) { const c = motion.dataset.motion === 'calm'; document.body.classList.toggle('calm', c); store('l', 'mow-calm', c ? 1 : null); openMenu(); return; }
  const mm = e.target.closest('[data-m]');
  if (mm && mm.dataset.m === 'lang') { toggleLang(); openMenu(); return; }
  const kick = e.target.closest('[data-kick]');
  if (kick && isHost()) {
    const x = P(kick.dataset.kick);
    closeModal();
    if (x && await ask(t('kickQ'), t('kickBody', { name: esc(dispName(x)) }), t('remove'), true)) app.host.act({ a: 'kick', pid: x.id });
    return;
  }
  const seatTap = e.target.closest('.seat');
  if (seatTap && seatTap.dataset.pid !== app.me.key && app.pub && app.pub.settings.voice !== false && !$('#table').hidden) {
    const x = P(seatTap.dataset.pid);
    if (x && !x.bot) {
      const m = V.isBlocked(x.id);
      if (await ask(t(m ? 'unmuteQ' : 'muteQ'), t(m ? 'unmuteBody' : 'muteBody', { name: esc(dispName(x)) }), t(m ? 'unmute' : 'mute'))) { V.toggleBlock(x.id); renderVoice(); }
      return;
    }
  }
  const react = e.target.closest('[data-react]');
  if (react) {
    send({ t: 'react', e: react.dataset.react });
    if (app.role === 'client') F.floatEmoji(react.dataset.react, app.me.name, react);
    pulse(react);
    return;
  }
  const pos = e.target.closest('[data-pos]');
  if (pos && $('#placeIn')) {
    const v = pos.dataset.pos === 'rand' ? Math.floor(Math.random() * (+$('#placeIn').max + 1)) : +pos.dataset.pos;
    $('#placeIn').value = v;
    $('#placeIn').dispatchEvent(new Event('input'));
    return;
  }
  const hc = e.target.closest('#hand .card');
  if (hc) {
    const id = Number(hc.dataset.card);
    const p = app.pub;
    if (p.stage === 'give' && p.who === app.me.key) { app.sel = [id]; sfx.select(); renderTable(); return; }
    if (hc.dataset.k === 'hiss' && p.stage === 'react' && p.pending && amIn() && !app.playAnim) { act('hiss', { ids: [id] }); return; }
    if (!myTurn() || hc.dataset.k === 'meltdown') { app.sel = app.sel.includes(id) ? [] : [id]; F.shake(hc, 4, 0.2); renderSelInfo(); return; }
    if (app.sel.includes(id)) { app.sel = app.sel.filter((x) => x !== id); sfx.deselect(); }
    else { app.sel.push(id); sfx.select(); }
    renderTable();
    return;
  }
  const b = e.target.closest('[data-action]');
  if (!b) return;
  switch (b.dataset.action) {
    case 'lang': toggleLang(); break;
    case 'nextfur': { const [f, a] = app.me.avatar.split('-').map(Number); setAvatar((f + 1) % FURS.length, a); sfx.pop(); break; }
    case 'randname': { const list = RAND[getLang()]; $('#nameIn').value = list[Math.floor(Math.random() * list.length)] + Math.floor(Math.random() * 90 + 10); saveMe(); ui('tap'); break; }
    case 'create': if (needName()) beginHost(null); break;
    case 'join': {
      if (!needName()) return;
      const code = $('#codeIn').value.trim().toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(code)) { toast(t('badCode'), 'bad'); return; }
      beginJoin(code);
      break;
    }
    case 'resume': { const s = savedHost(); if (s) beginHost(s); break; }
    case 'forget': clearSavedHost(); $('#resumeBox').hidden = true; break;
    case 'credits': credits(); break;
    case 'rules': rules(); break;
    case 'invite': openInvite(); break;
    case 'custom': openCustom(); break;
    case 'togglecode': app.codeShown = !app.codeShown; if (app.pub) renderLobby(); break;
    case 'copy': copyInvite(); break;
    case 'share':
      if (navigator.share) navigator.share({ title: t('gameName'), text: t('inviteMsg', { code: app.code }), url: inviteUrl() }).catch(() => {});
      else copyInvite();
      break;
    case 'start': {
      const err = app.host.act({ a: 'start' });
      if (err) errToast(err);
      else ui('stamp');
      break;
    }
    case 'addbot': app.host.act({ a: 'bot' }); sfx.pop(); break;
    case 'again': closeModal(); app.host.act({ a: 'again' }); break;
    case 'tolobby': closeModal(); app.host.act({ a: 'lobby' }); break;
    case 'play': doPlay(); break;
    case 'draw': app.sel = []; act('draw'); break;
    case 'give': if (app.sel.length) { const id = app.sel[0]; app.sel = []; act('give', { ids: [id] }); } break;
    case 'hiss': act('hiss'); break;
    case 'cool': act('cool'); b.disabled = true; break;
    case 'hold': act('hold'); break;
    case 'place': act('place', { pos: +$('#placeIn').value }); b.disabled = true; break;
    case 'menu': openMenu(); break;
    case 'board': openBoard(); break;
    case 'log': openLog(); break;
    case 'hostmenu': hostMenu(); break;
    case 'chat': {
      const card = modal(`<h2>💬 ${esc(t('sayTitle'))}</h2><input id="chatIn" class="pp-input" maxlength="140" placeholder="${esc(t('sayPh'))}" autocomplete="off"><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('cancel'))}</button><button class="pp-btn primary" id="chatGo">${esc(t('send'))}</button></div>`);
      const input = card.querySelector('#chatIn');
      setTimeout(() => input.focus(), 50);
      const go = () => { const v = input.value.trim(); closeModal(); if (v) { send({ t: 'chat', text: v }); if (app.role === 'client') onFx({ k: 'chat', from: app.me.key, text: v }); } };
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
      card.querySelector('#chatGo').addEventListener('click', go);
      break;
    }
    case 'leave': {
      closeModal();
      if (await ask(t('leaveQ'), esc(t(isHost() ? 'leaveHost' : 'leaveGuest')), t('leave'), true)) leaveRoom(false);
      break;
    }
    default: break;
  }
});

$('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('[data-action="join"]').click(); });
$('#nameIn').addEventListener('change', saveMe);
window.addEventListener('beforeunload', (e) => {
  if (isHost() && app.pub && app.pub.players.some((p) => p.on && !p.bot && p.id !== app.me.key)) { e.preventDefault(); e.returnValue = ''; }
});
const relayout = () => { if (app.pub && app.pub.phase !== 'lobby') { $('#hand')._sig = null; renderTable(); } };
window.addEventListener('resize', relayout);
let arenaSize = '';
new ResizeObserver(() => {
  const a = $('#arena');
  const k = `${a.clientWidth}x${a.clientHeight}`;
  if (k === arenaSize || !a.clientWidth) return;
  arenaSize = k;
  requestAnimationFrame(relayout);
}).observe($('#arena'));
mountChat($('#sideChat'));
sideTitles();
window.addEventListener('orientationchange', () => setTimeout(relayout, 250));

onLang(() => {
  sideTitles();
  renderHome();
  if (!app.pub) return;
  if (app.pub.phase === 'lobby') renderLobby();
  else {
    $('#hand')._sig = null;
    $('#results')._h = null;
    $('#hissBar')._sig = null;
    renderTicker();
    renderTable();
    syncBomb();
  }
  if (modalTag() === 'custom') refreshCustom();
});

F.onSfx(null);
initPwa({ toast });
V.initVoice({
  audioCtx: F.audioCtx,
  hold: F.holdAudio,
  duck,
  volume: F.getSfxVolume,
  sfx: { turn: () => sfx.turn(), click: () => sfx.click(), pop: () => sfx.pop() },
  players: () => app.pub?.players || [],
  me: () => app.me.key,
  enabled: () => !!app.pub && app.pub.settings.voice !== false,
  toast,
  onSpeaking: speak,
  onChange: renderVoice,
  onClip: (from) => toast(t('voiceClip', { name: nameOf(from) })),
});
initQuality({ key: 'mow-quality' });
renderHome();
hit('visit');

const seat = store('s', 'mow-seat');
const urlCode = (params.get('room') || '').toUpperCase();
const saved = savedHost();
if (saved && urlCode === saved.code && saved.me?.key === app.me.key) beginHost(saved);
else if (seat && urlCode && seat.code === urlCode && app.me.name) beginJoin(urlCode);
else if (params.has('bots') && params.has('autostart') && app.me.name) beginHost(null);

window.__mow = app;
initFeedback({ game: 'meowltdown' });
