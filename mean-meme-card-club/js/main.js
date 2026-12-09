import { initVoice } from '../../shared/voice.js';
import { initQuality, qualityMode, setQualityMode } from '../../shared/perf.js';
import { initFeedback } from '../../shared/feedback.js';
import { logo } from '../../shared/logos.js';
import { note, sheet, tilt } from '../../shared/paper.js';
import { joinHost, randomCode, RELAY_URL } from './net.js';
import { startHost, savedHost, clearSavedHost } from './host.js';
import { catalogue, loadDataset, presetPacks } from './cards.js';
import { sfx, buzz, burst, floatSticker, isMuted, setMuted } from './fx.js';
import { initPwa, keepAwake } from './pwa.js';
import { initHurry } from '../../shared/hurry.js';
import { initHScroll } from '../../shared/hscroll.js';
import { openPeek, bindPeek } from '../../shared/peek.js';
import { initLobby } from '../../shared/lobby.js';
import '../../shared/ff.js';
import { mountChat, openChatSheet } from '../../shared/chat.js';
import { qrSvg } from '../../shared/qr.js';
import { t, tx, getLang, toggleLang, onLang } from './i18n.js';
import { renderPacksSheet } from './packsui.js';

const AVATARS = ['😈', '🤡', '👽', '🤖', '👻', '💀', '🐸', '🦝', '🦆', '🐙', '🦄', '🐔', '🌚', '🍑', '🌶️', '🧠', '🤠', '🥸', '😎', '🫠', '🤪', '🐒', '🦖', '🐧', '🍕', '🧛', '🧟', '🐼'];
const COLORS = ['#ff5c8a', '#8e6cff', '#2e86de', '#06d6a0', '#ffd166', '#ff8c42', '#ef476f', '#7bd3f7', '#c6a7ff', '#f4ead8'];
const NAMES_ZH = ['毒舌王', '阿明', '小美', '靓仔', '肥仔', '咸鱼', '奶茶', '榴莲', '拉茶', '大头', '阿杰', '小龙'];
const NAMES_EN = ['Ah Ming', 'Mei Mei', 'Leng Zai', 'Durian', 'Teh Tarik', 'Kopi', 'Milo', 'Roti', 'Cendol', 'Satay', 'Chaos', 'Gremlin'];
const PRESETS = [
  { id: 'quick', icon: '⚡', patch: { goal: 5, hand: 7, submitSecs: 45, judgeSecs: 30 } },
  { id: 'classic', icon: '🃏', patch: { goal: 8, hand: 10, submitSecs: 0, judgeSecs: 0 } },
  { id: 'big', icon: '🏟️', patch: { goal: 4, hand: 8, submitSecs: 60, judgeSecs: 45 } },
];
const SEC_LIST = [0, 30, 45, 60, 90, 120, 180];
const STEP_LISTS = { goal: [3, 5, 8, 10, 15, 20, 0], hand: [7, 8, 10, 12, 15], submitSecs: SEC_LIST, judgeSecs: SEC_LIST, blanks: [0, 10, 25, 50, 100] };
const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const low = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const saved = store('l', 'mmcc-me') || {};
  let key = store('s', 'mmcc-key');
  if (!key) { key = rid(); store('s', 'mmcc-key', key); }
  return {
    key,
    name: saved.name || '',
    avatar: saved.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)],
    color: saved.color || COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

const app = {
  me: loadMe(),
  role: null,
  code: null,
  pub: null,
  hand: [],
  seq: -1,
  host: null,
  client: null,
  sel: [],
  texts: {},
  recvAt: 0,
  welcomed: false,
  retry: null,
  lastTickSec: -1,
  codeShown: true,
  sheet: null,
  custom: null,
};

function hit(kind, extra = {}) {
  if (params.has('nohit')) return;
  try { fetch(RELAY_URL + '/hit', { method: 'POST', body: JSON.stringify({ game: 'mean-meme-card-club', kind, name: app.me.name || '', wd: navigator.webdriver ? 1 : 0, ...extra }), keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}

function toast(msg, kind = '') {
  note(tx(msg), kind === 'bad' ? 4500 : 2800);
  const last = document.querySelector('.pp-toasts')?.lastElementChild;
  if (last && kind) last.classList.add(kind);
}

function openSheet(html, { cls = '', onClose } = {}) {
  closeSheet();
  const s = sheet(`<div class="mm-sheet ${cls}">${html}</div>`, {
    onClose: () => {
      if (app.sheet === s) app.sheet = null;
      if (app.custom === s) app.custom = null;
      if (onClose) onClose();
    },
  });
  app.sheet = s;
  return s;
}
function closeSheet() {
  if (app.sheet) { const s = app.sheet; app.sheet = null; s.close(); }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

function ask(title, body, okLabel, danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet(`<h2>${esc(title)}</h2><p>${body}</p><div class="mm-actions"><button class="pp-btn ghost" data-x="no">${t('cancel')}</button><button class="pp-btn ${danger ? 'danger' : 'primary'}" data-x="yes">${esc(okLabel)}</button></div>`, { onClose: () => { if (!done) resolve(false); } });
    s.el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => { done = true; closeSheet(); resolve(b.dataset.x === 'yes'); }));
  });
}

function prompt(title, placeholder, maxlen = 120) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet(`<h2>${esc(title)}</h2><input id="pIn" class="pp-input" maxlength="${maxlen}" placeholder="${esc(placeholder)}" autocomplete="off"><div class="mm-actions"><button class="pp-btn ghost" data-x="no">${t('cancel')}</button><button class="pp-btn primary" data-x="yes">${t('ok')}</button></div>`, { onClose: () => { if (!done) resolve(null); } });
    const input = s.el.querySelector('#pIn');
    setTimeout(() => input.focus(), 50);
    const finish = (ok) => { done = true; const v = input.value.trim(); closeSheet(); resolve(ok && v ? v : null); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); });
    s.el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => finish(b.dataset.x === 'yes')));
  });
}

function show(screen) {
  for (const id of ['home', 'lobby', 'table']) document.getElementById(id).hidden = id !== screen;
  $('#handDock').hidden = screen !== 'table';
  if (screen !== 'table') { document.body.classList.remove('sh-my-turn'); $('#turnStrip').hidden = true; }
  keepAwake(screen !== 'home');
}

const avatar = (p, cls = '') => `<span class="av ${cls}" style="--c:${esc(p?.color || '#8d89ad')}">${esc(p?.avatar || '❔')}</span>`;

function applyStatic() {
  $$('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  $$('[data-t-ph]').forEach((el) => { el.placeholder = t(el.dataset.tPh); });
  $$('[data-t-title]').forEach((el) => { el.title = t(el.dataset.tTitle); el.setAttribute('aria-label', t(el.dataset.tTitle)); });
  $$('[data-action="lang"]').forEach((b) => { b.textContent = t('langBtn'); });
  $('#heroLogo').setAttribute('aria-label', t('gameName'));
  document.title = getLang() === 'zh' ? '毒舌卡牌 Mean Meme Card Club' : 'Mean Meme Card Club 毒舌卡牌';
}

function blackHtml(text, answers = null) {
  let i = 0;
  const parts = esc(text).split(/_+/);
  if (!answers) return parts.join('<span class="blank"></span>');
  let out = parts[0];
  for (let k = 1; k < parts.length; k++) {
    const a = answers[i++];
    out += (a ? `<span class="fill">${esc(String(a).replace(/[.。]$/, ''))}</span>` : '<span class="blank"></span>') + parts[k];
  }
  while (i < answers.length) out += ` <span class="fill">${esc(answers[i++])}</span>`;
  return out;
}
const hallHtml = (text) => esc(text).replace(/\[\[(.*?)\]\]/g, '<span class="fill">$1</span>');
const packName = (n) => String(n || '').replace(/^CAH:?\s*/i, '');

const P = (id) => app.pub?.players.find((p) => p.id === id);
const meP = () => P(app.me.key);
const isHost = () => app.role === 'host';
const amJudge = () => app.pub && app.pub.judge === app.me.key;
const canSubmit = () => {
  const p = app.pub;
  const me = meP();
  return p && p.phase === 'submit' && me && !me.spectator && !amJudge() && !me.sub;
};

function renderHowto() {
  const ill = [
    '<span class="k">?</span>',
    '<span class="k">?</span><span class="w">😈</span>',
    '<span class="w bk w2"></span><span class="w">💬</span>',
    `<span class="w">🏆</span><span class="st">${esc(t('stamp'))}</span>`,
  ];
  $('#howto').innerHTML = `<h2>${t('howTo')}</h2><div class="mm-steps">${[1, 2, 3, 4].map((i) => `<div class="mm-step"><div class="mm-ill">${ill[i - 1]}</div><div><b>${i}. ${esc(t('ht' + i))}</b><p>${esc(t('hs' + i))}</p></div></div>`).join('')}</div><p class="sh-fine">${esc(t('htFoot'))}</p>`;
}

function randName() {
  const list = getLang() === 'en' ? NAMES_EN : NAMES_ZH;
  return list[Math.floor(Math.random() * list.length)] + (10 + Math.floor(Math.random() * 90));
}

function renderHome() {
  if (!$('#heroLogo').firstChild) $('#heroLogo').innerHTML = logo('mean-meme-card-club');
  if (!app.me.name) { app.me.name = randName(); saveMe(true); }
  $('#nameIn').value = app.me.name;
  $('#meAv').innerHTML = `${avatar(app.me)}<i>🔄</i>`;
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code) $('#codeIn').value = code;
  const saved = savedHost();
  $('#resumeBox').hidden = !saved;
  if (saved) $('#resumeCode').textContent = saved.code;
  setHtml($('#homeFacts'), [['👥', t('factPlayers')], ['⏱', t('factTime')], ['🎙', t('factVoice')]].map(([i, x]) => `<span>${i} ${esc(x)}</span>`).join(''));
  renderHowto();
}

function saveMe(keep) {
  if (!keep) app.me.name = $('#nameIn').value.trim().slice(0, 20);
  store('l', 'mmcc-me', { name: app.me.name, avatar: app.me.avatar, color: app.me.color });
}

function needName() {
  saveMe();
  if (app.me.name) return true;
  toast(t('needName'), 'bad');
  $('#nameIn').focus();
  return false;
}

function openFace() {
  const s = openSheet(`<h2>${t('faceTitle')}</h2><div class="mm-faces">${AVATARS.map((a) => `<button data-av="${a}" class="${a === app.me.avatar ? 'on' : ''}">${a}</button>`).join('')}</div>
    <div class="mm-sec">${t('colorTitle')}</div><div class="mm-colors">${COLORS.map((c) => `<button data-col="${c}" style="background:${c}" class="${c === app.me.color ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>
    <div class="mm-actions"><button class="pp-btn primary" data-close>${t('done')}</button></div>`);
  s.el.addEventListener('click', (e) => {
    const av = e.target.closest('[data-av]');
    const col = e.target.closest('[data-col]');
    if (av) { app.me.avatar = av.dataset.av; s.el.querySelectorAll('[data-av]').forEach((b) => b.classList.toggle('on', b === av)); sfx.pop(); }
    if (col) { app.me.color = col.dataset.col; s.el.querySelectorAll('[data-col]').forEach((b) => b.classList.toggle('on', b === col)); sfx.select(); }
    if (av || col) { saveMe(); $('#meAv').innerHTML = `${avatar(app.me)}<i>🔄</i>`; }
  });
}

function setUrl(code) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  u.searchParams.delete('bots');
  history.replaceState(null, '', u);
}

function beginHost(resume) {
  const code = resume ? resume.code : randomCode();
  if (resume) app.me.key = resume.me.key;
  store('s', 'mmcc-key', app.me.key);
  app.role = 'host';
  app.code = code;
  app.seq = -1;
  app.pub = null;
  setUrl(code);
  show('lobby');
  app.host = startHost({
    code,
    me: { ...app.me },
    resume,
    zh: getLang() === 'zh',
    bots: Math.min(60, parseInt(params.get('bots') || '0', 10) || 0),
    onUpdate: (pub, hand) => { onHand(hand); onPub(pub); },
    onFx,
    onReady: () => {},
    onError: () => toast(t('netTrouble'), 'bad'),
    onToast: (m, k, v) => toast(tx(m, v), k),
  });
  hit('host', { room: code });
}

function beginJoin(code) {
  app.role = 'client';
  app.code = code;
  app.seq = -1;
  app.pub = null;
  app.welcomed = false;
  store('s', 'mmcc-seat', { code });
  setUrl(code);
  toast(t('joining', { code }));
  const join = () => app.client && app.client.send({ t: 'join', key: app.me.key, name: app.me.name, avatar: app.me.avatar, color: app.me.color });
  app.client = joinHost(code, {
    onOpen: () => join(),
    onData: (m) => {
      if (!m) return;
      if (m.t === 'welcome') {
        if (!app.welcomed) { toast(t('youIn'), 'good'); hit('join', { room: code }); }
        app.welcomed = true;
        if (m.spectator) toast(t('fullSpectate'));
      } else if (m.t === 'state') {
        if (m.seq < app.seq && m.seq > 2) return;
        app.seq = m.seq;
        onPub(m.pub);
      } else if (m.t === 'hand') {
        onHand(m.cards);
        renderTable(app.pub);
      } else if (m.t === 'fx') {
        onFx(m);
      } else if (m.t === 'rejoin') {
        join();
      } else if (m.t === 'kicked') {
        toast(t('kicked'), 'bad');
        leaveRoom(true);
      } else if (m.t === 'err') {
        if (m.err === 'reveal-first') toast(t('flipFirst'));
      }
    },
    onClose: () => { if (app.welcomed) toast(t('reconnecting')); },
    onError: (e) => {
      toast(e.type === 'peer-unavailable' ? t('noRoom', { code }) : t('noConnect'), 'bad');
      leaveRoom(true);
    },
  });
}

function leaveRoom(silent) {
  if (app.host) { app.host.destroy(); app.host = null; }
  if (app.client) {
    if (!silent) app.client.send({ t: 'leave' });
    const c = app.client;
    app.client = null;
    setTimeout(() => c.destroy(), 150);
  }
  store('s', 'mmcc-seat', null);
  app.role = null;
  app.pub = null;
  app.hand = [];
  app.sel = [];
  setUrl(null);
  closeSheet();
  renderHome();
  show('home');
}

function send(m) {
  if (app.role === 'host') {
    if (m.t === 'act') return app.host.act(m);
    return app.host.react(m);
  }
  if (app.client) app.client.send(m);
  return null;
}

function act(a, extra = {}) {
  const p = app.pub;
  const m = { t: 'act', a, ctx: p.roundId + ':' + p.phase, ...extra };
  const res = send(m);
  if (app.role === 'client' && a === 'submit') {
    clearTimeout(app.retry);
    let n = 0;
    const again = () => {
      const me = meP();
      if (!app.client || !app.pub || app.pub.roundId + ':' + app.pub.phase !== m.ctx || me?.sub || n++ >= 3) return;
      app.client.send(m);
      app.retry = setTimeout(again, 3000);
    };
    app.retry = setTimeout(again, 3000);
  }
  if (res === 'reveal-first') toast(t('flipFirst'));
  return res;
}

function onHand(cards) {
  const ids = new Set(cards.map((c) => c.c));
  app.sel = app.sel.filter((c) => ids.has(c));
  app.hand = cards;
}

function onPub(pub) {
  const prev = app.pub;
  for (const x of pub.players) { const m = x.bot && /^Bot (\d+)$/.exec(x.name); if (m) x.name = t('botN', { n: m[1] }); }
  app.pub = pub;
  app.recvAt = performance.now();
  const me = pub.players.find((p) => p.id === app.me.key);
  if (pub.phase === 'lobby') app.inGame = false;
  else if (!app.inGame) {
    app.inGame = true;
    hit('game', { room: pub.code, players: pub.players.filter((x) => !x.bot).length });
  }
  if (pub.phase === 'lobby') {
    show('lobby');
    renderLobby();
    return;
  }
  if (app.custom) closeSheet();
  show('table');
  const newRound = !prev || prev.roundId !== pub.roundId;
  if (newRound) {
    app.sel = [];
    app.texts = {};
    if (pub.phase === 'submit') {
      sfx.deal();
      const j = P(pub.judge);
      if (amJudge()) { sfx.judge(); buzz(30); }
      titleCard({ icon: amJudge() ? '👑' : '🃏', title: t('round', { n: pub.round }), sub: amJudge() ? t('tc_youJudge') : t('tc_play', { judge: j ? j.name : t('theJudge') }), me: amJudge() });
    }
  }
  if (prev && prev.phase !== 'lobby') {
    const known = new Set(prev.players.map((x) => x.id));
    for (const x of pub.players) {
      if (known.has(x.id) || x.id === app.me.key || x.rando) continue;
      toast(t(x.spectator ? 'joinedSpec' : 'joinedClub', { who: `${x.avatar} ${x.name}` }), 'good');
      sfx.pop();
    }
  }
  if (prev && prev.phase === 'submit' && pub.phase === 'submit' && pub.subCount > prev.subCount) sfx.submitted();
  if (prev && pub.phase === 'judge' && prev.phase !== 'judge') {
    sfx.flip();
    titleCard({ icon: '🃏', title: t('tc_flip'), sub: t('tc_flipSub', { n: pub.subs.length }), me: amJudge() });
    if (amJudge()) buzz([60, 40, 60]);
  }
  if (prev && pub.phase === 'judge' && prev.phase === 'judge' && pub.reveal > prev.reveal) sfx.flip();
  if (prev && pub.phase === 'judge' && prev.phase === 'judge' && pub.focus !== prev.focus && pub.focus >= 0) sfx.select();
  const won = (pub.phase === 'result' || pub.phase === 'over') && !!pub.winner && (!prev || prev.roundId !== pub.roundId || (prev.phase !== 'result' && prev.phase !== 'over'));
  renderTable(prev, won);
  if (won) {
    const w = P(pub.winner.pid);
    const card = document.querySelector('.mm-sub.win');
    setTimeout(() => sfx.stamp(), low() ? 0 : 120);
    burst(card, pub.winner.pid === app.me.key ? 60 : 36);
    if (pub.winner.pid === app.me.key) { setTimeout(() => sfx.win(), 250); buzz([30, 50, 30]); toast(t('youWon'), 'good'); }
    const row = document.querySelector(`.sb[data-pid="${pub.winner.pid}"]`);
    if (w && pub.phase === 'result') floatSticker('+1', w.name, card || row, 'plus');
    if (row) { const sc = row.querySelector('.sc'); sc.classList.remove('bump'); void sc.offsetWidth; sc.classList.add('bump'); }
  }
  if (pub.phase === 'over' && (!prev || prev.phase !== 'over')) {
    sfx.fanfare();
    setTimeout(() => burst(document.querySelector('.pp-podium .p1'), 70), low() ? 0 : 1400);
  }
  if (me && me.spectator && newRound && prev) toast(t('spectating'));
}

function onFx(m) {
  const p = P(m.from);
  if (!p) return;
  const row = document.querySelector(`.sb[data-pid="${m.from}"]`);
  const visible = row && row.offsetParent ? row : null;
  if (m.k === 'react') { floatSticker(m.e, p.name, visible); return; }
  if (m.k === 'chat') {
    sfx.chat();
    const b = document.createElement('div');
    b.className = 'mm-bubble';
    b.innerHTML = `<b>${esc(p.avatar)} ${esc(p.name)}</b>`;
    b.appendChild(document.createTextNode(m.text));
    const r = visible ? visible.getBoundingClientRect() : null;
    const existing = $$('.mm-bubble').length;
    b.style.left = Math.max(8, Math.min(innerWidth - 270, r ? r.left + 10 : 16)) + 'px';
    b.style.top = (r ? r.bottom + 6 : 110 + existing * 60) + 'px';
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 4700);
  }
}

function titleCard({ icon, title, sub, me }) {
  if (low()) return;
  let el = document.getElementById('titleCard');
  if (!el) {
    el = document.createElement('div');
    el.id = 'titleCard';
    el.addEventListener('click', () => el.classList.remove('on'));
    document.body.appendChild(el);
  }
  el.className = 'pp-title mm-title' + (me ? ' me' : '');
  el.innerHTML = `<div class="in"><div class="ic">${icon}</div><div class="tt">${esc(title)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`;
  void el.offsetWidth;
  el.classList.add('on');
  sfx.title();
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), 1300);
}

function setHtml(el, html) {
  if (el._h === html) return false;
  el._h = html;
  el.innerHTML = html;
  return true;
}

function presetOf(s) {
  const hit = PRESETS.find((pr) => Object.entries(pr.patch).every(([k, v]) => s[k] === v));
  return hit ? hit.id : 'custom';
}

function renderLobby() {
  const p = app.pub;
  if (!p) return;
  if (!$('#lobbyLogo').firstChild) $('#lobbyLogo').innerHTML = logo('mean-meme-card-club');
  $('#topCode').innerHTML = `<span class="${app.codeShown ? '' : 'blur'}">${esc(p.code)}</span> 👁`;
  $$('.host-only').forEach((e) => { e.hidden = !isHost(); });
  const n = p.players.filter((x) => !x.spectator).length;
  $('#lobbyCount').textContent = `${n}/50`;
  const want = Math.min(50, Math.max(6, n + 2));
  const empties = Math.max(0, want - p.players.length);
  setHtml($('#lobbyPlayers'), p.players.map((x) => `<div class="sh-seat lp ${x.id === app.me.key ? 'me' : ''} ${x.on || x.bot ? '' : 'off'}" data-pid="${esc(x.id)}">
      ${avatar(x)}<span class="nm">${esc(x.name)}</span><span class="tg">${x.id === p.hostId ? '👑' : ''}${x.bot ? '🤖' : ''}${x.spectator ? '👀' : ''}${x.id === app.me.key ? ` ${esc(t('you'))}` : ''}</span>
      ${isHost() && x.id !== app.me.key && !x.rando ? `<button class="x" data-kick="${esc(x.id)}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div>`).join('')
    + Array.from({ length: empties }, () => `<div class="sh-seat empty"><span class="av">＋</span><span class="nm">${t('emptySeat')}</span></div>`).join(''));

  const s = p.settings;
  const cur = presetOf(s);
  const ro = isHost() ? '' : 'ro';
  setHtml($('#presetPanel'), `<div class="sh-head"><h2>${t('roomStyle')}</h2>${isHost() ? '' : `<span class="sh-count">${t('hostOnly')}</span>`}</div>
    <div class="sh-presets">${PRESETS.map((pr) => `<button class="sh-pre ${cur === pr.id ? 'on' : ''} ${ro}" data-preset="${pr.id}"><span class="ic">${pr.icon}</span><b>${t('pre_' + pr.id)}</b><small>${t('pre_' + pr.id + '_d')}</small></button>`).join('')}
      <button class="sh-pre custom ${cur === 'custom' ? 'on' : ''}" data-action="custom"><span class="ic">⚙️</span><b>${t('pre_custom')}</b><small>${cur === 'custom' ? t('pre_custom_on') : t('pre_custom_d')}</small></button></div>
    <div class="mm-sec">${t('options')}</div>
    <div class="sh-chips"><button class="pp-chip ${s.rando ? 'on' : ''} ${ro}" data-chip="rando">${t('chipRando')}</button><button class="pp-chip ${s.blanks ? 'on' : ''} ${ro}" data-chip="blanks">${t('chipBlanks')}${s.blanks ? ` ×${s.blanks}` : ''}</button><button class="pp-chip ${s.swaps ? 'on' : ''} ${ro}" data-chip="swaps">${t('chipSwaps')}</button></div>`);
  const chips = p.packNames.map((nm) => `<span>${esc(packName(nm))}</span>`).join('') + (p.packCount > p.packNames.length ? `<span>${t('morePacks', { n: p.packCount - p.packNames.length })}</span>` : '');
  setHtml($('#deckPanel'), `<div class="mm-deckrow"><div class="mm-deckart"><i></i><i></i><i></i><b>?</b></div><div class="mm-deckinfo"><h3>${t('deck')} · ${t('deckPacks', { n: p.packCount })}</h3><div class="mm-packchips">${chips}</div>
    ${isHost() ? `<div><button class="pp-btn small" data-action="packs">${t('choosePacks')}</button></div>` : ''}${p.mixed ? `<div class="mm-warn">${t('mixedWarn')}</div>` : ''}</div></div>`);

  const active = p.players.filter((x) => x.on && !x.spectator).length;
  const short = Math.max(0, 3 - active);
  const sb = $('#startBtn');
  if (!sb.dataset.busy) { sb.textContent = `🃏 ${t('start')}`; sb.disabled = short > 0; }
  $('#startWhy').textContent = !isHost() ? t('waitHost') : short > 0 ? t('needMore', { n: short }) : t('readyGo', { n: active });
  if (app.custom) refreshCustom();
  lobbyUi().update();
}

let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'mean-meme-card-club',
      name: () => t('gameName'),
      tagline: () => t('tagline'),
      code: () => app.code || app.pub?.code || '',
      link: () => inviteUrl(),
      shown: () => app.codeShown,
      toggleShown: () => { app.codeShown = !app.codeShown; if (app.pub) renderLobby(); },
      count: () => (app.pub?.players || []).filter((x) => x.on && !x.spectator).length,
      min: () => 3,
      host: () => isHost(),
      me: () => app.me.key,
      players: () => (app.pub?.players || []).filter((x) => !x.spectator),
      invite: () => openInvite(),
      previewFrom: '#howto',
    });
  }
  return lobbyRef;
}

function setRows() {
  const s = app.pub.settings;
  const secFmt = (v) => (v ? (v >= 60 ? t('mins', { n: v / 60 }) : t('secs', { n: v })) : t('off'));
  const rows = [
    { k: 'goal', fmt: (v) => (v || t('endless')) },
    { k: 'hand' },
    { k: 'submitSecs', l: 's_sub', fmt: secFmt },
    { k: 'judgeSecs', l: 's_judge', fmt: secFmt },
    { k: 'blanks', fmt: (v) => (v || t('none')) },
    { k: 'rando', tog: true },
    { k: 'swaps', tog: true },
  ];
  const html = rows.map((r) => {
    const lk = r.l || 's_' + r.k;
    const v = s[r.k];
    const ctl = r.tog
      ? `<button class="sh-tog ${v ? 'on' : ''}" data-set="${r.k}" aria-pressed="${!!v}" aria-label="${esc(t(lk))}"></button>`
      : `<div class="sh-step"><button data-set="${r.k}" data-d="-1" aria-label="−">−</button><b>${esc(r.fmt ? r.fmt(v) : v)}</b><button data-set="${r.k}" data-d="1" aria-label="+">+</button></div>`;
    return `<div class="sh-setrow"><span>${t(lk)}<small>${t(lk + '_d')}</small></span>${ctl}</div>`;
  }).join('');
  const ids = app.pub.packIds;
  const zhOnly = ids.length && ids.every((id) => id.startsWith('zh'));
  const sOnly = ids.join() === 's';
  const deck = `<div class="sh-setrow"><span>${t('s_deck')}<small>${t('s_deck_d')} · ${t('deckPacks', { n: app.pub.packCount })}</small></span></div>
    <div class="sh-row" style="flex-wrap:wrap"><div class="sh-seg" style="flex:1"><button data-deck="zh" class="${zhOnly ? 'on' : ''}">${t('dk_zh')}</button><button data-deck="s" class="${sOnly ? 'on' : ''}">${t('dk_s')}</button></div><button class="pp-btn small" data-action="packs">${t('choosePacks')}</button></div>`;
  return `<div class="sh-set">${html}${deck}</div>`;
}

function openCustom() {
  if (!app.pub) return;
  app.custom = openSheet(`<h2>${t('customTitle')}</h2><div id="customSets" class="mm-setsheet ${isHost() ? '' : 'ro'}">${setRows()}</div><div class="mm-actions"><button class="pp-btn primary" data-close>${t('done')}</button></div>`);
}
function refreshCustom() {
  const box = document.getElementById('customSets');
  if (box && app.pub) setHtml(box, setRows());
}

function changeSetting(el) {
  if (!isHost()) return;
  const s = app.pub.settings;
  const k = el.dataset.set;
  let v;
  if (el.classList.contains('sh-tog')) v = !s[k];
  else {
    const list = STEP_LISTS[k];
    const i = Math.max(0, list.indexOf(s[k]));
    v = list[Math.max(0, Math.min(list.length - 1, i + Number(el.dataset.d)))];
  }
  sfx.select();
  app.host.act({ a: 'settings', patch: { [k]: v } });
}

function inviteUrl() {
  return location.origin + location.pathname + '?room=' + app.code;
}

function openInvite() {
  const url = inviteUrl();
  const msg = `${t('invMsg')} ${app.code} ${url}`;
  const s = openSheet(`<div class="mm-inv"><h2>${t('invTitle')}</h2><div class="code">${esc(app.code)}</div><div id="invQr" class="mm-qr">${qrSvg(url)}</div>
    <div class="sh-row"><a class="pp-btn" style="background:#25d366;color:#fff" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="pp-btn primary" data-x="copy">${t('copyLink')}</button>${navigator.share ? `<button class="pp-btn ghost" data-x="share">${t('share')}</button>` : ''}</div>
    <button class="pp-btn ghost small" data-close>${t('close')}</button></div>`);
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === 'copy') copyInvite();
    if (b.dataset.x === 'share') navigator.share({ title: t('gameName'), text: msg, url }).catch(() => {});
  });
}

function copyInvite() {
  const url = inviteUrl();
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
    () => toast(t('copied'), 'good'),
    () => openSheet(`<h2>${t('invTitle')}</h2><input class="pp-input" value="${esc(url)}" readonly onclick="this.select()"><div class="mm-actions"><button class="pp-btn primary" data-close>${t('close')}</button></div>`),
  );
}

async function openPacks() {
  if (!isHost()) return;
  const sh = openSheet(`<h2>${t('packsTitle')}</h2><div class="mm-spin"></div><p class="muted" style="text-align:center">${t('packsLoading')}</p>`, { cls: 'mm-packs' });
  let ds = null;
  let offline = false;
  try { ds = await loadDataset(); } catch { offline = true; }
  if (app.sheet !== sh) return;
  renderPacksSheet(sh.el.querySelector('.mm-sheet'), {
    cat: catalogue(ds),
    selected: app.pub.packIds,
    offline,
    onSave: (ids) => { app.host.act({ a: 'settings', patch: { packs: ids } }); closeSheet(); toast(t('packsUpdated'), 'good'); },
    onCancel: closeSheet,
  });
}

function lenCls(text) {
  const n = String(text || '').length;
  return n > 230 ? 'len-xl' : n > 120 ? 'len-l' : n > 70 ? 'len-m' : '';
}

function nowLine() {
  const p = app.pub;
  const j = P(p.judge);
  const me = meP();
  const jn = j ? `<b>${esc(j.avatar)} ${esc(j.name)}</b>` : esc(t('theJudge'));
  if (p.phase === 'wait') return esc(tx(p.note || 'Waiting for more players…'));
  if (me?.spectator && p.phase !== 'result' && p.phase !== 'over') return p.phase === 'submit' ? t('now_spec_sub', { judge: jn }) : t('now_spec_judge', { judge: jn });
  if (p.phase === 'submit') {
    if (amJudge()) return t('now_judge_wait');
    if (me?.sub) return t('now_locked');
    return p.black?.pick > 1 ? t('now_pickN', { n: p.black.pick, judge: jn }) : t('now_pick1', { judge: jn });
  }
  if (p.phase === 'judge') {
    if (amJudge()) return p.reveal < p.subs.length ? t('now_flip') : t('now_choose');
    return t('now_reading', { judge: jn });
  }
  if (p.phase === 'result') {
    const w = P(p.winner?.pid);
    return w ? t('now_won', { who: `<b>${esc(w.avatar)} ${esc(w.name)}</b>` }) + (p.note ? ` <span class="muted">${esc(tx(p.note))}</span>` : '') : esc(tx(p.note));
  }
  if (p.phase === 'over') {
    const w = P(p.podium[0]);
    return w ? t('now_gameWon', { who: `<b>${esc(w.name)}</b>` }) : t('ph_over');
  }
  return '';
}

function myTurn() {
  const p = app.pub;
  if (canSubmit()) return 'play';
  return amJudge() && p.phase === 'judge' ? 'judge' : '';
}

function renderTurn() {
  const p = app.pub;
  const strip = $('#turnStrip');
  const mine = myTurn();
  document.body.classList.toggle('sh-my-turn', !!mine && !low());
  if (p.phase !== 'submit' && p.phase !== 'judge') { strip.hidden = true; return; }
  strip.hidden = false;
  strip.className = 'sh-turn-strip' + (mine ? ' mine' : '');
  const j = P(p.judge);
  const left = p.players.filter((x) => x.on && !x.spectator && x.id !== p.judge && !x.sub).length;
  setHtml(strip, mine
    ? `<b>${t(mine === 'play' ? 'turn_play' : 'turn_judge')}</b>`
    : `<span>${avatar(j, 's')} ${esc(t('turn_of', { name: j?.name || '?' }))}</span>${p.phase === 'submit' ? `<span>${esc(t('turn_left', { n: left }))}</span>` : ''}`);
}

function renderScoreboard() {
  const p = app.pub;
  const list = [...p.players].sort((a, b) => b.score - a.score || (a.spectator - b.spectator));
  const top = list[0]?.score || 0;
  const html = `<div class="sb-title">${t('scores')} <span>${t('nPlaying', { n: list.filter((x) => !x.spectator).length })}</span></div>` + list.map((x, i) => {
    const judge = x.id === p.judge && p.phase !== 'over';
    const st = x.spectator ? t('st_spec') : !x.on ? t('st_away') : judge ? t('st_judge') : p.phase === 'submit' ? (x.sub ? t('st_played') : t('st_think')) : '';
    const rk = list.filter((y) => !y.spectator && y.score > x.score).length;
    const medal = x.score > 0 && rk < 3 && !x.spectator ? ['🥇', '🥈', '🥉'][rk] : '';
    return `<div class="sb ${judge ? 'judge' : ''} ${x.sub ? 'done' : ''} ${x.on ? '' : 'off'} ${x.id === app.me.key ? 'me' : ''} ${x.score && x.score === top ? 'lead' : ''}" data-pid="${esc(x.id)}">
      ${judge ? `<span class="tag">${t('judgeTag')}</span>` : ''}${avatar(x)}${medal ? `<span class="medal">${medal}</span>` : ''}<div class="who"><div class="nm">${esc(x.name)}${x.id === app.me.key ? ` · ${esc(t('you'))}` : ''}</div><div class="st">${st}</div></div><div class="sc">${x.score}</div></div>`;
  }).join('');
  setHtml($('#scoreboard'), html);
}

function renderTable(prev, won = false) {
  const p = app.pub;
  if (!p || p.phase === 'lobby') return;
  $('#phaseTitle').textContent = p.phase === 'over' ? t('ph_over') : `${t('round', { n: p.round })} · ${t('ph_' + p.phase)}`;
  $('#phaseSub').textContent = `${p.settings.goal ? t('toGoal', { n: p.settings.goal }) : t('endlessSub')} · ${p.code}`;
  renderScoreboard();
  const nowEl = $('#now');
  setHtml(nowEl, nowLine());
  nowEl.classList.toggle('idle', !myTurn());
  renderTurn();
  renderStage(prev, won);
  renderHand();
}

function blackCard(text, answers, pick = 1, cls = '') {
  return `<div class="mm-black ${lenCls(text + (answers || []).join(' '))} ${cls}" id="blackCard">${blackHtml(text, answers)}${pick > 1 ? `<span class="pick">${t('pickN', { n: pick })}</span>` : ''}<span class="brand"><i></i>${esc(t('gameName'))}</span></div>`;
}

function subFace(sub) {
  const cls = lenCls(sub.cards.join(' '));
  return sub.cards.map((c, i) => `<div class="mm-white ${cls}">${sub.cards.length > 1 ? `<span class="n">${i + 1}</span>` : ''}${esc(c)}<span class="brand">${esc(t('gameName'))}</span></div>`).join('');
}

function fanVars(i, n) {
  const fan = n <= 7 && innerWidth >= 130 * n + 60;
  const mid = (n - 1) / 2;
  if (fan) return { fan, r: (i - mid) * 5, y: Math.abs(i - mid) ** 2 * 5 };
  return { fan, r: tilt(app.pub.roundId + ':' + i, 2.4), y: 0 };
}

function renderStage(prev, won) {
  const p = app.pub;
  const top = $('#stageTop');
  const area = $('#subsArea');
  const newRound = !prev || prev.roundId !== p.roundId;
  if (p.phase === 'wait') {
    setHtml(top, `<div class="mm-black">${esc(tx(p.note || 'Waiting for more players…'))}<span class="brand"><i></i>${esc(t('gameName'))}</span></div>`);
    setHtml(area, isHost() ? `<div class="mm-bar"><button class="pp-btn" data-action="addbot">${t('addBot')}</button><button class="pp-btn ghost" data-action="tolobby">${t('backLobby')}</button></div>` : '');
    return;
  }
  if (p.phase === 'over') { renderOver(top, area); return; }
  if (!p.black) return;
  if (newRound && prev && scrollY > 0) scrollTo({ top: 0, behavior: low() ? 'auto' : 'smooth' });

  if (p.phase === 'submit') {
    const mine = app.sel.map((c) => app.hand.find((h) => h.c === c)).filter(Boolean);
    let zone = '';
    if (canSubmit()) {
      zone = mine.length
        ? `<div class="mm-slot" id="dropZone">${mine.map((h, i) => `<div class="mm-white ${lenCls(h.t)}" data-unsel="${h.c}">${p.black.pick > 1 ? `<span class="slot-n">${i + 1}</span>` : ''}${esc(h.blank ? app.texts[h.c] || t('blankPh') : h.t)}<span class="brand">${t('tapRemove')}</span></div>`).join('')}</div>`
        : `<div class="mm-drop" id="dropZone">${t('dropHint')}</div>`;
    } else if (meP()?.sub) zone = `<div class="mm-drop ok">${t('locked')}</div>`;
    const answers = canSubmit() && mine.length ? mine.map((h) => (h.blank ? app.texts[h.c] || '…' : h.t)) : null;
    setHtml(top, blackCard(p.black.text, answers, p.black.pick, newRound && !low() ? 'enter' : '') + zone);
    const subs = p.players.filter((x) => x.on && !x.spectator && x.id !== p.judge);
    const k = Math.min(p.subCount, 14);
    const prevCount = prev && prev.roundId === p.roundId && prev.phase === 'submit' ? Math.min(prev.subCount, 14) : 0;
    setHtml(area, `<div class="mm-pile">${Array.from({ length: k }, (_, i) => `<div class="fd ${i >= prevCount && !low() ? 'up' : ''}" style="--x:${((i - (k - 1) / 2) * 12).toFixed(0)}px;--r:${tilt(p.roundId + i, 10).toFixed(1)}deg"></div>`).join('')}</div>
      <div class="mm-count">${p.subCount} / ${subs.length}</div>
      <div class="mm-wait">${subs.map((x) => avatar(x, x.sub ? 'done' : 'pending').replace('<span class="av', `<span title="${esc(x.name)}" class="av`)).join('')}</div>`);
    return;
  }

  const focusSub = p.phase === 'judge' && p.focus >= 0 ? p.subs[p.focus] : p.winner ? p.subs[p.winner.idx] : null;
  setHtml(top, blackCard(p.black.text, focusSub ? focusSub.cards : null, p.black.pick, won && !low() ? 'pulse' : ''));
  const judge = amJudge() && p.phase === 'judge';
  const n = p.subs.length;
  const prevSame = prev && prev.roundId === p.roundId;
  const prevReveal = prevSame && prev.phase === 'judge' ? prev.reveal : prevSame && prev.phase !== 'submit' ? n : 0;
  const entering = !prevSame || prev.phase === 'submit';
  let fanOn = false;
  const items = p.subs.map((s, i) => {
    const v = fanVars(i, n);
    fanOn = v.fan;
    const style = `--r:${v.r.toFixed(1)}deg;--y:${v.y.toFixed(0)}px;--d:${Math.min(i, 12) * 50}ms`;
    const deal = entering && p.phase === 'judge' && !low() ? 'dealt' : '';
    if (!s) {
      const next = judge && i === p.reveal;
      return `<div class="mm-sub ${next ? 'next' : ''} ${deal}" style="${style}" data-sub="${i}" ${next ? 'data-reveal="1"' : ''}><span class="num">#${i + 1}</span><div class="back"><b>毒</b></div></div>`;
    }
    const win = p.winner && p.winner.idx === i;
    const owner = s.pid ? P(s.pid) : null;
    const flip = p.phase === 'judge' && i >= prevReveal && i < p.reveal && !low() ? 'flipin' : '';
    const cls = [judge && p.reveal >= n ? 'can' : '', p.phase === 'judge' && p.focus === i ? 'focus' : '', win ? 'win' : '', p.winner && !win ? 'lose' : '', flip, deal].join(' ');
    return `<div class="mm-sub ${cls}" style="${style}" data-sub="${i}" ${judge ? 'data-focus="1"' : ''}><span class="num">#${i + 1}</span><div class="face ${s.cards.length > 1 ? 'multi' : ''}">${subFace(s)}</div>${win ? `<span class="mm-stamp ${won && !low() ? 'go' : ''}">${esc(t('stamp'))}</span>` : ''}${owner ? `<div class="mm-owner">${avatar(owner)}${esc(owner.name)}</div>` : s.pid ? `<div class="mm-owner">${t('leftPlayer')}</div>` : ''}</div>`;
  }).join('');
  let bar = '';
  if (judge) {
    bar = `<div class="mm-bar">${p.reveal < n ? `<button class="pp-btn ghost" data-action="revealAll">${t('flipAll')}</button>` : ''}${p.reveal >= n ? `<button class="pp-btn big primary" data-action="crown" ${p.focus >= 0 ? '' : 'disabled'}>${t('crown')}</button>` : ''}</div>`;
  } else if (p.phase === 'result' && isHost()) {
    bar = `<div class="mm-bar"><button class="pp-btn" data-action="next">${t('nextRound')}</button></div>`;
  }
  setHtml(area, `<div class="mm-spread ${fanOn ? 'fan' : ''}">${items}</div>${bar}`);
  if (won) {
    const w = document.querySelector('.mm-sub.win');
    if (w && w.getBoundingClientRect().bottom > innerHeight - 40) w.scrollIntoView({ behavior: low() ? 'auto' : 'smooth', block: 'center' });
  }
}

function renderOver(top, area) {
  const p = app.pub;
  const pod = p.podium.map((id) => P(id)).filter(Boolean);
  const champ = pod[0];
  const order = [[pod[1], 2], [pod[0], 1], [pod[2], 3]];
  const best = champ ? p.hall.find((h) => h.pid === champ.id) : null;
  const ranked = [...p.players].filter((x) => !x.spectator).sort((a, b) => b.score - a.score);
  setHtml(top, `<div class="sh-results mm-results">
    <div class="pp-podium">${order.filter(([x]) => x).map(([x, k]) => `<div class="pd p${k}">${k === 1 ? '<span class="crown">👑</span>' : ''}${avatar(x, k === 1 ? 'l' : '')}<span class="nm">${esc(x.name)}</span><span class="sc">${t('ptsN', { n: x.score })}</span><div class="blk">${k}</div></div>`).join('')}</div>
    ${champ ? `<div class="sh-hero mm-hero-card"><h2>🏆 ${esc(champ.name)}</h2><div class="muted">${t('champ')} · ${t('champSub', { n: champ.score })}</div>${best ? `<div class="mm-sec">${t('bestCard')}</div><div class="mm-black">${hallHtml(best.text)}<span class="brand"><i></i>${esc(t('gameName'))}</span></div>` : ''}</div>` : ''}
    <div class="pp-card sh-panel"><h3 class="mm-panel-h">${t('points')}</h3><div class="mm-pts">${ranked.map((x, i) => `<div class="${i === 0 && x.score ? 'win' : ''}"><b>${i + 1}</b>${avatar(x, 's')}<span class="nm">${esc(x.name)}</span><span class="pt">${x.score}</span></div>`).join('')}</div></div>
    <div class="sh-actions">${isHost() ? `<button class="pp-btn big primary" data-action="again">${t('playAgain')}</button><button class="pp-btn big ghost" data-action="tolobby">${t('backLobby')}</button>` : `<p class="muted">${t('waitNew')}</p>`}</div>
  </div>`);
  setHtml(area, p.hall.length ? `<div class="pp-card sh-panel" style="width:100%;max-width:760px"><h3 class="mm-panel-h">🏆 ${t('hall')}</h3><div class="mm-hall">${p.hall.map(hallItem).join('')}</div></div>` : '');
}

function hallItem(h, i = 0) {
  const o = P(h.pid);
  return `<div class="hi" style="--r:${tilt(h.round + ':' + i, 1.6).toFixed(1)}deg">${hallHtml(h.text)}<div class="by">${o ? avatar(o) + esc(o.name) : esc(t('someoneLeft'))} · ${t('roundN', { n: h.round })}</div></div>`;
}

function fitHand(el = $('#hand')) {
  const hs = initHScroll(el);
  el.classList.remove('pp-hscroll');
  requestAnimationFrame(() => hs?.update());
  if (getComputedStyle(el).display === 'grid') return;
  const cards = el.querySelectorAll('.mm-white');
  const w = cards[0]?.offsetWidth;
  if (cards.length < 2 || !w) return;
  const ov = Math.max(-Math.round(w * 0.12), Math.min(10, (el.clientWidth - 32 - cards.length * w) / (cards.length - 1)));
  el.style.setProperty('--ov', ov.toFixed(1) + 'px');
}
addEventListener('resize', () => fitHand());

function renderHand() {
  const p = app.pub;
  const handEl = $('#hand');
  const me = meP();
  const can = canSubmit();
  const noHand = !me || me.spectator || p.phase !== 'submit' || amJudge();
  handEl.hidden = noHand;
  handEl.classList.toggle('locked', !can);
  const ids = app.hand.map((h) => h.c).join(',');
  if (handEl._ids !== ids) {
    const old = new Set((handEl._ids || '').split(',').filter(Boolean));
    const first = !handEl._ids;
    handEl._ids = ids;
    const mid = (app.hand.length - 1) / 2;
    let k = 0;
    handEl.innerHTML = app.hand.map((h, i) => {
      const fresh = !old.has(String(h.c)) && !low();
      const d = fresh ? `--d:${(first ? i : k++) * 45}ms;` : '';
      return `<div class="mm-white ${h.blank ? 'blank-card' : lenCls(h.t)} ${fresh ? 'deal' : ''}" data-card="${h.c}" style="${d}--r:${((i - mid) * 1.4).toFixed(1)}deg;--y:${(Math.abs(i - mid) ** 2 * 0.6).toFixed(0)}px">${h.blank ? `<span class="bl">${t('blankCard')}</span>` : esc(h.t)}<span class="brand">${esc(t('gameName'))}</span></div>`;
    }).join('');
  }
  fitHand(handEl);
  $$('#hand .mm-white').forEach((el) => {
    const i = app.sel.indexOf(Number(el.dataset.card));
    el.classList.toggle('sel', i >= 0);
    const bl = el.querySelector('.bl');
    if (bl) {
      const typed = app.texts[Number(el.dataset.card)];
      bl.textContent = typed && i >= 0 ? typed : t('blankCard');
      bl.classList.toggle('typed', !!(typed && i >= 0));
    }
    let n = el.querySelector('.slot-n');
    if (i >= 0 && p.black?.pick > 1) {
      if (!n) { n = document.createElement('span'); n.className = 'slot-n'; el.appendChild(n); }
      n.textContent = i + 1;
    } else if (n) n.remove();
  });
  let bar = '';
  if (can) {
    const pick = p.black.pick;
    const ready = app.sel.length === pick;
    bar = ready
      ? `<button class="pp-btn primary" data-action="play">${pick > 1 ? t('playThese') : t('playThis')}</button><button class="pp-btn ghost small" data-action="clearsel">${t('undo')}</button>`
      : `<span class="hint">${pick > 1 ? t('chooseMore', { n: pick - app.sel.length }) : t('dragHint')}</span>`;
    if (p.settings.swaps && me.score >= 1) bar += `<button class="pp-btn ghost small" data-action="swap">${t('swapBtn')}</button>`;
  } else if (me && !me.spectator && amJudge() && p.phase === 'submit') bar = `<span class="hint">${t('judgeRest')}</span>`;
  else if (me?.sub && p.phase === 'submit') bar = `<span class="hint">${t('lockedWait')}</span>`;
  setHtml($('#handBar'), bar);
}

async function choose(c, viaDrag = false) {
  if (!canSubmit()) return;
  const p = app.pub;
  const i = app.sel.indexOf(c);
  if (i >= 0) {
    app.sel.splice(i, 1);
    sfx.deselect();
    renderTable(app.pub);
    return;
  }
  const h = app.hand.find((x) => x.c === c);
  if (!h) return;
  if (h.blank) {
    const typed = await prompt(t('writeOwn'), t('writePh'), 120);
    if (!typed) return;
    app.texts[c] = typed;
  }
  if (app.sel.length >= p.black.pick) app.sel.shift();
  app.sel.push(c);
  sfx.select();
  buzz(10);
  renderTable(app.pub);
  if (viaDrag && p.black.pick === 1) playSelected();
}

function playSelected() {
  const p = app.pub;
  if (!canSubmit() || app.sel.length !== p.black.pick) return;
  const ids = [...app.sel];
  const texts = {};
  for (const c of ids) if (c < 0) texts[c] = app.texts[c] || '';
  const target = $('#blackCard')?.getBoundingClientRect();
  if (target && !low()) {
    ids.forEach((c, i) => {
      const el = document.querySelector(`#hand .mm-white[data-card="${c}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const ghost = el.cloneNode(true);
      ghost.classList.remove('sel', 'deal');
      Object.assign(ghost.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', margin: 0, zIndex: 65, width: r.width + 'px', transform: 'none' });
      document.body.appendChild(ghost);
      const dx = target.left + target.width / 2 - (r.left + r.width / 2) + i * 18;
      const dy = target.top + target.height * 0.6 - (r.top + r.height / 2);
      const a = ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${-6 + i * 6}deg) scale(.55)`, opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.5,0,.7,.4)' });
      a.onfinish = () => ghost.remove();
    });
  }
  sfx.play();
  buzz(25);
  act('submit', { ids, texts });
  app.sel = [];
}

let drag = null;
let suppressClickUntil = 0;
function setupDrag() {
  const hand = $('#hand');
  hand.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.mm-white');
    if (!card || !canSubmit() || e.button > 0) return;
    drag = { card, x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.on) {
      if (dy > -14 || Math.abs(dx) > Math.abs(dy)) {
        if (Math.abs(dx) > 14) drag = null;
        return;
      }
      drag.on = true;
      const r = drag.card.getBoundingClientRect();
      const ghost = drag.card.cloneNode(true);
      ghost.classList.remove('sel', 'deal');
      ghost.style.width = r.width + 'px';
      ghost.style.minHeight = r.height + 'px';
      drag.ox = e.clientX - r.left;
      drag.oy = e.clientY - r.top;
      drag.ghost = ghost;
      drag.card.style.opacity = '0.3';
      $('#drag-layer').appendChild(ghost);
      try { drag.card.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      sfx.select();
    }
    drag.ghost.style.left = e.clientX - drag.ox + 'px';
    drag.ghost.style.top = e.clientY - drag.oy + 'px';
    const dz = $('#dropZone');
    const zone = dz && dz.offsetParent ? dz : $('#blackCard');
    const over = zone && hitTest(zone, e.clientX, e.clientY, 60);
    if (zone) zone.classList.toggle('hot', !!over);
    drag.over = over;
  }, { passive: true });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    d.card.style.opacity = '';
    $('#dropZone')?.classList.remove('hot');
    $('#blackCard')?.classList.remove('hot');
    suppressClickUntil = performance.now() + 300;
    d.ghost.remove();
    if (d.over) choose(Number(d.card.dataset.card), true);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

function hitTest(el, x, y, pad = 0) {
  const r = el.getBoundingClientRect();
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}

function openChat() {
  openChatSheet();
}
mountChat($('#tblChat'));

function openHall() {
  const h = app.pub?.hall || [];
  openSheet(`<h2>🏆 ${t('hall')}</h2>${h.length ? `<div class="mm-hall">${h.map(hallItem).join('')}</div>` : `<p class="muted">${t('hallEmpty')}</p>`}<div class="mm-actions"><button class="pp-btn primary" data-close>${t('close')}</button></div>`);
}

function openRules() {
  openSheet(`<h2>❓ ${t('howTo')}</h2><div class="mm-rules">${t('rulesBody')}</div><div class="mm-actions"><button class="pp-btn primary" data-close>${t('close')}</button></div>`);
}

function openCredits() {
  openSheet(`<h2>${t('credits')}</h2><div class="mm-rules">${t('creditsBody')}</div><div class="mm-actions"><button class="pp-btn primary" data-close>${t('close')}</button></div>`);
}

function openScores() {
  const p = app.pub;
  const list = [...p.players].filter((x) => !x.spectator).sort((a, b) => b.score - a.score);
  const s = openSheet(`<h2>🏆 ${t('scores')}</h2><div class="mm-pts">${list.map((x, i) => `<div class="${i === 0 && x.score ? 'win' : ''}"><b>${i + 1}</b>${avatar(x, 's')}<span class="nm">${esc(x.name)}${x.id === p.judge && p.phase !== 'over' ? ` · ${t('st_judge')}` : ''}</span><span class="pt">${x.score}</span></div>`).join('')}</div>
    <div class="mm-actions">${p.hall.length ? `<button class="pp-btn ghost" data-x="hall">${t('m_hall')}</button>` : ''}<button class="pp-btn primary" data-close>${t('close')}</button></div>`);
  s.el.addEventListener('click', (e) => { if (e.target.closest('[data-x="hall"]')) openHall(); });
}

function openMenu() {
  const p = app.pub;
  const q = qualityMode();
  const inGame = p && p.phase !== 'lobby';
  const others = p ? p.players.filter((x) => x.id !== app.me.key && !x.rando) : [];
  const hostBlock = isHost() && inGame ? `<div class="mm-sec">${t('m_host')}</div><div class="mm-list">
      ${p.phase === 'result' || p.phase === 'wait' ? `<button class="pp-btn" data-m="next">${t('h_next')}</button>` : ''}
      ${p.phase === 'submit' || p.phase === 'judge' ? `<button class="pp-btn" data-m="next">${t(p.phase === 'judge' ? 'h_forceJ' : 'h_force')}</button>` : ''}
      <button class="pp-btn ghost" data-m="addbot">${t('addBot')}</button>
      <button class="pp-btn ghost" data-m="rando">${t('chipRando')} · ${p.settings.rando ? '✓' : t('off')}</button>
      <button class="pp-btn ghost" data-m="invite">🔗 ${t('invite')}</button>
      <button class="pp-btn danger" data-m="end">${t('h_end')}</button></div>
    <div class="mm-sec">${t('h_players')}</div>${others.map((x) => `<div class="mm-prow">${avatar(x, 's')}<span class="nm">${esc(x.name)}${x.on ? '' : ` <span class="muted">${t('away')}</span>`}</span><button class="mm-mini-btn" data-kick="${esc(x.id)}">${t('remove')}</button></div>`).join('') || `<p class="muted">${t('nobody')}</p>`}` : '';
  const s = openSheet(`<h2>☰ ${t('menu')}</h2><div class="mm-menu">
    <div class="sh-setrow"><span>${t('m_lang')}</span><button class="pp-btn small ghost" data-m="lang">${getLang() === 'zh' ? 'English' : '中文'}</button></div>
    <div class="sh-setrow"><span>${t('m_sound')}</span><button class="sh-tog ${isMuted() ? '' : 'on'}" data-m="sound" aria-pressed="${!isMuted()}" aria-label="${esc(t('m_sound'))}"></button></div>
    <div class="sh-setrow"><span>${t('m_quality')}</span></div>
    <div class="sh-seg">${['auto', 'low', 'med', 'high'].map((m) => `<button data-q="${m}" class="${q === m ? 'on' : ''}">${t('q_' + m)}</button>`).join('')}</div>
    <div class="mm-list">${inGame ? `<button class="pp-btn ghost" data-m="hall">${t('m_hall')}</button>` : ''}<button class="pp-btn ghost" data-m="rules">${t('m_rules')}</button><button class="pp-btn ghost" data-m="leave">${t('m_leave')}</button></div>
    ${hostBlock}</div>
    <div class="mm-actions"><button class="pp-btn primary" data-close>${t('close')}</button></div>`);
  s.el.addEventListener('click', async (e) => {
    const qb = e.target.closest('[data-q]');
    if (qb) { setQualityMode(qb.dataset.q); s.el.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b === qb)); return; }
    const b = e.target.closest('[data-m]');
    if (!b) return;
    const m = b.dataset.m;
    if (m === 'lang') { closeSheet(); toggleLang(); return; }
    if (m === 'sound') { setMuted(!isMuted()); b.classList.toggle('on', !isMuted()); b.setAttribute('aria-pressed', !isMuted()); sfx.select(); return; }
    if (m === 'hall') { openHall(); return; }
    if (m === 'rules') { openRules(); return; }
    if (m === 'invite') { openInvite(); return; }
    if (m === 'leave') { closeSheet(); confirmLeave(); return; }
    if (m === 'next') app.host.act({ a: 'next' });
    if (m === 'addbot') app.host.act({ a: 'bot' });
    if (m === 'rando') app.host.act({ a: 'settings', patch: { rando: !p.settings.rando } });
    if (m === 'end') {
      closeSheet();
      if (await ask(t('endQ'), t('endD'), t('h_end'), true)) app.host.act({ a: 'lobby' });
      return;
    }
    closeSheet();
  });
}

async function confirmLeave() {
  if (await ask(t('leaveQ'), isHost() ? t('leaveHost') : t('leaveGuest'), t('leave'), true)) leaveRoom(false);
}

let hurryUi = null;
function hurryLoop() {
  const p = app.pub;
  if (!hurryUi) {
    const el = $('#timer');
    if (!el) return;
    hurryUi = initHurry({ mount: el.parentNode, before: el, onHurry: () => { if (isHost()) { app.host.act({ a: 'hurry' }); sfx.pop(); } } });
  }
  const can = isHost() && p && !p.left && (p.phase === 'submit' || p.phase === 'judge') && !$('#table').hidden;
  if (!can) { hurryUi.update(null); return; }
  hurryUi.update(`${p.roundId}:${p.phase}:${p.subCount}:${p.reveal}`, p.phase === 'judge' ? (P(p.judge)?.name || '') : '');
}

function timerLoop() {
  hurryLoop();
  const p = app.pub;
  const el = $('#timer');
  if (!p || !p.left || !['submit', 'judge', 'result'].includes(p.phase) || $('#table').hidden) {
    el.hidden = true;
    return;
  }
  const rem = Math.max(0, p.left - (performance.now() - app.recvAt));
  const sec = Math.ceil(rem / 1000);
  el.hidden = false;
  $('#timerText').textContent = sec;
  const frac = p.dur ? Math.min(1, rem / p.dur) : 0;
  $('#timerBar').style.transform = `scaleX(${frac.toFixed(3)})`;
  const urgent = sec <= 10 && p.phase !== 'result' && (canSubmit() || (amJudge() && p.phase === 'judge'));
  el.classList.toggle('warn', sec <= 10 && p.phase !== 'result');
  if (urgent && sec !== app.lastTickSec && sec > 0) { app.lastTickSec = sec; sfx.tick(); }
}
setInterval(timerLoop, 250);

document.addEventListener('click', async (e) => {
  sfx.unlock();
  const kick = e.target.closest('[data-kick]');
  if (kick && isHost()) {
    const x = P(kick.dataset.kick);
    closeSheet();
    if (x && await ask(t('removeQ'), t('removeD', { name: esc(x.name) }), t('remove'), true)) app.host.act({ a: 'kick', pid: x.id });
    return;
  }
  const pre = e.target.closest('[data-preset]');
  if (pre && isHost()) { const pr = PRESETS.find((x) => x.id === pre.dataset.preset); app.host.act({ a: 'settings', patch: pr.patch }); sfx.pop(); return; }
  const chip = e.target.closest('[data-chip]');
  if (chip && isHost()) {
    const s = app.pub.settings;
    const k = chip.dataset.chip;
    app.host.act({ a: 'settings', patch: { [k]: k === 'blanks' ? (s.blanks ? 0 : 25) : !s[k] } });
    sfx.select();
    return;
  }
  const set = e.target.closest('#customSets [data-set]');
  if (set) { changeSetting(set); return; }
  const deck = e.target.closest('[data-deck]');
  if (deck && isHost()) { app.host.act({ a: 'settings', patch: { packs: presetPacks(catalogue(null), deck.dataset.deck) } }); sfx.pop(); return; }
  const react = e.target.closest('[data-react]');
  if (react) {
    send({ t: 'react', e: react.dataset.react });
    if (app.role === 'client') floatSticker(react.dataset.react, app.me.name, react);
    return;
  }
  const handCard = e.target.closest('#hand .mm-white');
  if (handCard) {
    if (performance.now() < suppressClickUntil) return;
    choose(Number(handCard.dataset.card));
    return;
  }
  const unsel = e.target.closest('[data-unsel]');
  if (unsel) { choose(Number(unsel.dataset.unsel)); return; }
  const sub = e.target.closest('.mm-sub');
  if (sub && amJudge() && app.pub.phase === 'judge') {
    const i = Number(sub.dataset.sub);
    if (sub.dataset.reveal) act('reveal');
    else if (app.pub.subs[i] && app.pub.reveal >= app.pub.subs.length) act('focus', { idx: i });
    else if (app.pub.subs[i]) toast(t('flipFirst'));
    return;
  }
  const b = e.target.closest('[data-action]');
  if (!b) return;
  switch (b.dataset.action) {
    case 'lang': toggleLang(); break;
    case 'face': openFace(); break;
    case 'randname': app.me.name = randName(); $('#nameIn').value = app.me.name; saveMe(true); sfx.pop(); break;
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
    case 'rules': openRules(); break;
    case 'credits': openCredits(); break;
    case 'invite': openInvite(); break;
    case 'togglecode': app.codeShown = !app.codeShown; if (app.pub) renderLobby(); break;
    case 'custom': openCustom(); break;
    case 'packs': openPacks(); break;
    case 'start': {
      b.disabled = true;
      b.dataset.busy = '1';
      b.textContent = t('starting');
      const err = await app.host.act({ a: 'start' });
      delete b.dataset.busy;
      if (err) renderLobby();
      break;
    }
    case 'addbot': app.host.act({ a: 'bot' }); break;
    case 'tolobby': app.host.act({ a: 'lobby' }); break;
    case 'again': app.host.act({ a: 'lobby' }); app.host.act({ a: 'start' }); break;
    case 'play': playSelected(); break;
    case 'clearsel': app.sel = []; renderTable(app.pub); break;
    case 'swap':
      if (await ask(t('swapQ'), t('swapD'), t('swapOk'))) act('swap');
      break;
    case 'revealAll': act('revealAll'); break;
    case 'crown':
      if (app.pub.focus >= 0) act('pick', { idx: app.pub.focus });
      break;
    case 'next': app.host.act({ a: 'next' }); break;
    case 'chat': openChat(); break;
    case 'scores': if (app.pub && app.pub.phase !== 'lobby') openScores(); break;
    case 'menu': openMenu(); break;
    default: break;
  }
});

$('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('[data-action="join"]').click(); });
$('#nameIn').addEventListener('change', () => saveMe());
window.addEventListener('beforeunload', (e) => {
  if (isHost() && app.pub && app.pub.players.some((p) => p.on && !p.bot && p.id !== app.me.key)) { e.preventDefault(); e.returnValue = ''; }
});

function rerender() {
  applyStatic();
  for (const sel of ['#presetPanel', '#deckPanel', '#scoreboard', '#stageTop', '#subsArea', '#handBar', '#lobbyPlayers', '#now', '#turnStrip']) { const el = $(sel); if (el) el._h = null; }
  const h = $('#hand');
  if (h) h._ids = null;
  renderHowto();
  if (app.pub && app.pub.phase === 'lobby') renderLobby();
  else if (app.pub) renderTable(app.pub);
}
onLang(rerender);
let rzT = 0;
window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { if (app.pub && !$('#table').hidden) { $('#subsArea')._h = null; renderTable(app.pub); } }, 200); });
applyStatic();
initPwa({ toast: (m, k) => toast(/installed/i.test(m) ? t('installed') : m, k) });
if (window.ResizeObserver) new ResizeObserver(([e]) => document.body.style.setProperty('--dock-h', Math.round(e.target.offsetHeight) + 'px')).observe($('#handDock'));
setupDrag();
bindPeek(document.body, '#hand .mm-white, .mm-sub .face .mm-white', {
  pick: (el) => { const f = el.closest('.face'); return f ? [...f.querySelectorAll('.mm-white')] : el; },
  opts: () => ({ natural: true, cls: 'mm-peek', width: 1 }),
});
renderHome();
show('home');
hit('visit');

const seat = store('s', 'mmcc-seat');
const urlCode = (params.get('room') || '').toUpperCase();
const saved = savedHost();
if (saved && urlCode === saved.code && saved.me?.key === app.me.key) {
  beginHost(saved);
} else if (seat && urlCode && seat.code === urlCode && app.me.name) {
  beginJoin(urlCode);
}

window.__mmcc = app;

initFeedback({ game: 'mean-meme-card-club' });
initVoice({ talkSelector: '.sb, .lp', me: () => app.me.key, enabled: () => !!app.pub && !!(app.host || app.client), players: () => app.pub?.players || [], toast });
initQuality();
