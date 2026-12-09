import { initVoice, isInCall, leaveCall, joinCall } from '../../shared/voice.js';
import { initQuality, qualityMode, setQualityMode } from '../../shared/perf.js';
import { initFeedback } from '../../shared/feedback.js';
import { logo } from '../../shared/logos.js';
import '../../shared/paper.js';
import { joinHost, randomCode, RELAY_URL } from './net.js';
import { startHost, savedHost, clearSavedHost } from './host.js';
import { initPwa, keepAwake } from './pwa.js';
import { t, setLang, uiLang, onLang, word, pickLang } from './i18n.js';
import { $, $$, esc, patch, avatar, pop } from './ui.js';
import { sfx, buzz, unlockAudio, narrate, getNarrate, setNarrate, getSfxVolume, setSfxVolume } from './fx.js';
import { GAME_ORDER, GAMES } from './box.js';
import * as vUndercover from './v-undercover.js';
import * as vDraw from './v-draw.js';
import * as vBomb from './v-bomb.js';
import * as vTruth from './v-truth.js';
import * as vMeld from './v-meld.js';
import * as vWolf from './v-wolf.js';
import { startPass } from './pass.js';
import { initHurry } from '../../shared/hurry.js';
import { initLobby } from '../../shared/lobby.js';
import { qrSvg } from '../../shared/qr.js';
import { mountChat } from '../../shared/chat.js';
import { isDesk, onFormFactor } from '../../shared/ff.js';
import * as narr from './narrator.js';

const VIEWS = { undercover: vUndercover, draw: vDraw, bomb: vBomb, truth: vTruth, meld: vMeld, wolf: vWolf };
const EMOJI = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄', '🐯', '🐧', '🐨', '🐵', '🦉', '🐳', '🐲', '🦖'];
const COLORS = ['#ff3d7f', '#ffb020', '#3ddc84', '#22d3ee', '#9b6bff', '#ff7a45', '#f4d03f', '#2ec4b6'];
const params = new URLSearchParams(location.search);
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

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
  const saved = store('l', 'hft-me') || {};
  let key = store('s', 'hft-key');
  if (!key) { key = rid(); store('s', 'hft-key', key); }
  return {
    key,
    name: saved.name || '',
    emoji: saved.emoji || EMOJI[Math.floor(Math.random() * EMOJI.length)],
    color: saved.color || COLORS[Math.floor(Math.random() * COLORS.length)],
    where: saved.where || 'away',
  };
}

const app = window.__hft = { me: loadMe(), role: null, code: null, pub: null, priv: {}, seq: -1, host: null, client: null, welcomed: false, display: false, clockOff: 0, lastPhaseKey: '', lastGameKey: '', modalFor: null, lastDeadline: 0 };

function hit(kind, extra = {}) {
  if (params.has('nohit')) return;
  try { fetch(RELAY_URL + '/hit', { method: 'POST', body: JSON.stringify({ game: 'hi-fan-tian', kind, name: app.me.name || '', wd: navigator.webdriver ? 1 : 0, ...extra }), keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  const box = $('#toasts');
  box.appendChild(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.classList.add('out'), 3000);
  setTimeout(() => el.remove(), 3500);
}

function modal(html, { tag = null, lock = false, wide = false } = {}) {
  const m = $('#modal');
  const card = $('#modalCard');
  card.className = 'modal-card' + (wide ? ' wide' : '');
  card.innerHTML = html;
  m.hidden = false;
  m._lock = lock;
  m._openAt = Date.now();
  app.modalFor = tag;
  if (window.gsap) window.gsap.fromTo(card, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.22, ease: 'power2.out' });
  return card;
}
function closeModal(force = true) {
  const m = $('#modal');
  if (m.hidden || (!force && m._lock)) return;
  m.hidden = true;
  app.modalFor = null;
}
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && Date.now() - ($('#modal')._openAt || 0) > 450) closeModal(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(false); });

function show(screen) {
  if (screen !== 'table') { document.body.classList.remove('my-turn'); $('#turnStrip').hidden = true; $('#turnSplash').hidden = true; }
  for (const id of ['home', 'lobby', 'table', 'pass']) {
    const el = document.getElementById(id);
    const on = id === screen;
    if (el.hidden === !on) continue;
    el.hidden = !on;
    if (on && window.gsap) window.gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.25 });
  }
  if (screen !== 'table') { keepAwake(false); document.body.classList.remove('night'); }
}

const P = (id) => app.pub?.players.find((p) => p.id === id);
const isHost = () => app.role === 'host';
const myWhere = () => P(app.me.key)?.where || app.me.where;

function applyI18n() {
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  $$('.langbtn').forEach((b) => { b.textContent = uiLang() === 'zh' ? 'EN' : '中文'; });
  $('#nameIn').placeholder = t('namePh');
  document.title = uiLang() === 'zh' ? '嗨翻天 Hi Fan Tian' : 'Hi Fan Tian 嗨翻天';
}

function gameName(id) { return VIEWS[id] ? VIEWS[id].name() : id; }

const NAMES_ZH = ['阿明', '小美', '阿强', '靓仔', '肥仔', '小龙', '阿花', '大头', '咸鱼', '奶茶', '榴莲', '拉茶', '小猪', '阿杰', '阿伟', '小乐'];
const NAMES_EN = ['Ah Ming', 'Mei Mei', 'Jason', 'Leng Zai', 'Durian', 'Teh Tarik', 'Kopi', 'Ah Boy', 'Milo', 'Roti', 'Cendol', 'Satay'];
const randName = () => {
  const list = uiLang() === 'en' ? NAMES_EN : NAMES_ZH;
  return list[Math.floor(Math.random() * list.length)] + (10 + Math.floor(Math.random() * 90));
};
let howtoIdx = 0;
let howtoTimer = 0;
function renderHowto() {
  const steps = [1, 2, 3, 4].map((i) => ({ i: ['🎉', '📲', '🎮', '🏆'][i - 1], t: t('ht' + i), s: t('hs' + i) }));
  const st = steps[howtoIdx % steps.length];
  patch($('#howto'), `<div class="ht-title">${t('howTo')}</div><div class="ht-card"><div class="ht-ico">${st.i}</div><b>${howtoIdx % steps.length + 1}. ${esc(st.t)}</b><p>${esc(st.s)}</p></div><div class="ht-dots">${steps.map((_, k) => `<button data-action="ht" data-k="${k}" class="${k === howtoIdx % steps.length ? 'on' : ''}" aria-label="${k + 1}"></button>`).join('')}</div><div class="ht-games">${GAME_ORDER.map((g) => `<span title="${esc(gameName(g))}">${VIEWS[g].icon}<small>${esc(gameName(g))}</small></span>`).join('')}</div>`);
  clearInterval(howtoTimer);
  howtoTimer = setInterval(() => { if ($('#home').hidden) return; howtoIdx++; renderHowto(); }, 5000);
}

function placeHomeHero() {
  const grid = $('#home .home-grid');
  const card = $('#home .home-card');
  let hero = $('#homeHero');
  if (!hero) {
    hero = document.createElement('div');
    hero.id = 'homeHero';
    hero.className = 'home-hero';
    hero.innerHTML = '<p class="hh-tag"></p><div class="hh-games"></div>';
    grid.prepend(hero);
  }
  const lg = $('#heroLogo');
  const target = isDesk() ? hero : card;
  if (lg.parentElement !== target) target.insertBefore(lg, target.firstChild);
  hero.querySelector('.hh-tag').textContent = t('tagline');
  patch(hero.querySelector('.hh-games'), GAME_ORDER.map((g, i) => `<span class="hh-g" style="--gc:${VIEWS[g].color};--i:${i}"><i>${VIEWS[g].icon}</i><b>${esc(gameName(g))}</b></span>`).join(''));
}

function renderHome() {
  $('#heroLogo').innerHTML = logo('hi-fan-tian', { text: true });
  placeHomeHero();
  if (!app.me.name) { app.me.name = randName(); saveMe(true); }
  $('#nameIn').value = app.me.name;
  patch($('#meAv'), `${avatar(app.me, 'big')}<i>🔄</i>`);
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code) $('#codeIn').value = code;
  const saved = savedHost();
  $('#resumeBox').hidden = !saved;
  if (saved) $('#resumeCode').textContent = saved.code;
  renderHowto();
}

onFormFactor(() => { placeHomeHero(); if (app.pub && app.pub.phase !== 'lobby') renderRail(); });

function cycleAvatar() {
  const i = EMOJI.indexOf(app.me.emoji);
  app.me.emoji = EMOJI[(i + 1) % EMOJI.length];
  app.me.color = COLORS[(COLORS.indexOf(app.me.color) + 1) % COLORS.length];
  saveMe();
  renderHome();
}

function saveMe(keep) {
  if (!keep) app.me.name = $('#nameIn').value.trim().slice(0, 14) || app.me.name;
  store('l', 'hft-me', { name: app.me.name, emoji: app.me.emoji, color: app.me.color, where: app.me.where });
}

function needName() {
  saveMe();
  if (app.me.name) return true;
  toast(t('needName'), 'bad');
  $('#nameIn').focus();
  return false;
}

function setUrl(code, extra) {
  const u = new URL(location.href);
  u.searchParams.delete('screen');
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  if (extra) u.searchParams.set('screen', '1');
  history.replaceState(null, '', u);
}

function resetView() {
  app.seq = -1;
  app.pub = null;
  app.priv = {};
  app.lastPhaseKey = '';
  app.lastGameKey = '';
  $('#stage')._key = null;
  closeModal();
}

function beginHost(resume) {
  const code = resume ? resume.code : randomCode();
  if (resume) app.me.key = resume.me.key;
  store('s', 'hft-key', app.me.key);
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
    onUpdate: (pub, priv) => { app.priv = priv; onPub(pub); },
    onFx,
    onInk: (seg) => viewInk({ t: 'ink', d: seg }),
    onReady: () => {},
    onError: () => { toast(t('cantReach'), 'bad'); },
    onToast: (m, k) => toast(errText(m), k),
  });
  if (!resume) app.host.where(app.me.where);
  hit('host', { room: code });
}

function beginJoin(code, display = false) {
  app.role = 'client';
  app.code = code;
  app.display = display;
  resetView();
  app.welcomed = false;
  document.body.classList.remove('is-host');
  document.body.classList.toggle('display', display);
  setUrl(code, display);
  toast(t('joining', { code }));
  const join = () => app.client && app.client.send(display ? { t: 'join', display: true } : { t: 'join', key: app.me.key, name: app.me.name, emoji: app.me.emoji, color: app.me.color, where: app.me.where });
  app.client = joinHost(code, {
    onOpen: () => join(),
    onData: (m) => {
      if (!m) return;
      if (m.t === 'welcome') {
        if (!app.welcomed) { toast(display ? t('displayOn') : t('joined'), 'good'); hit(display ? 'display' : 'join', { room: code }); }
        app.welcomed = true;
        if (m.spectator) toast(t('spectate'));
      } else if (m.t === 'state') {
        if (m.seq < app.seq && m.seq > 2) return;
        app.seq = m.seq;
        if (m.pub.now) app.clockOff = m.pub.now - Date.now();
        onPub(m.pub);
      } else if (m.t === 'priv') {
        const { t: _t, ...rest } = m;
        app.priv = rest;
        if (app.pub) scheduleRender();
      } else if (m.t === 'ink' || m.t === 'inkfull') viewInk(m);
      else if (m.t === 'fx') onFx(m);
      else if (m.t === 'rejoin') join();
      else if (m.t === 'kicked') { toast(t('kicked'), 'bad'); leaveRoom(true); }
      else if (m.t === 'err') toast(errText(m.err), 'bad');
    },
    onClose: () => { if (app.welcomed) toast(t('hiccup')); },
    onError: (e) => {
      toast(e.type === 'peer-unavailable' ? t('notFound', { code }) : t('cantConnect'), 'bad');
      leaveRoom(true);
    },
  });
}

function leaveRoom(silent = false) {
  narr.stop();
  if (app.host) { app.host.destroy(); app.host = null; }
  if (app.client) { if (!silent) app.client.send({ t: 'leave' }); app.client.destroy(); app.client = null; }
  try { if (isInCall()) leaveCall(true); } catch { /* voice idle */ }
  app.role = null;
  app.code = null;
  app.display = false;
  document.body.classList.remove('is-host', 'display', 'night');
  resetView();
  setUrl(null);
  setTimer(0);
  renderHome();
  show('home');
}

const errText = (e) => {
  const k = 'err_' + e;
  const s = t(k);
  if (s !== k) return s;
  if (/^need-(\d+)$/.test(e)) return t('need', { n: e.split('-')[1] });
  return t('err_not-now');
};

function send(m) {
  unlockAudio();
  if (app.host) {
    const err = app.host.play(m);
    if (err) toast(errText(err), 'bad');
    return !err;
  }
  if (app.client) app.client.send({ t: 'act', m });
  return true;
}

function sendInk(d) {
  if (app.host) app.host.ink(d);
  else if (app.client) app.client.send({ t: 'ink', d });
}

function hostAct(m) {
  if (!app.host) return;
  const err = app.host.act(m);
  if (err && err !== 'not-now') toast(errText(err), 'bad');
}

function setWhere(w) {
  app.me.where = w;
  saveMe();
  if (app.host) app.host.where(w);
  else if (app.client) app.client.send({ t: 'where', where: w });
}

function setMic(on) {
  if (on && !isInCall()) setTimeout(() => { if (voiceAllowed()) joinCall().catch(() => {}); }, 600);
  if (app.host) app.host.mic(on);
  else if (app.client) app.client.send({ t: 'mic', on });
}

function onFx(m) {
  if (m.k === 'typing') { vBomb.onFx(m); return; }
  if (m.k !== 'react') return;
  const el = document.querySelector(`.seat[data-pid="${CSS.escape(m.from)}"]`);
  if (!el || !window.gsap) return;
  const b = document.createElement('div');
  b.textContent = m.e;
  b.style.cssText = 'position:absolute;left:50%;top:0;font-size:28px;pointer-events:none;z-index:5';
  el.appendChild(b);
  window.gsap.fromTo(b, { y: 0, x: '-50%', opacity: 1 }, { y: -50, opacity: 0, duration: 1.2, ease: 'power1.out', onComplete: () => b.remove() });
}

function viewInk(m) {
  if (!app.pub || app.pub.game !== 'draw') return;
  vDraw.onInk(m);
}

let timerIv = 0;
function setTimer(deadline, totalMs) {
  const el = $('#timer');
  if (!deadline) {
    el.hidden = true;
    clearInterval(timerIv);
    timerIv = 0;
    app.lastDeadline = 0;
    return;
  }
  if (deadline === app.lastDeadline) return;
  app.lastDeadline = deadline;
  const bar = el.querySelector('i');
  const num = el.querySelector('b');
  const left = () => deadline - (Date.now() + app.clockOff);
  const total = Math.max(1000, totalMs || left());
  el.hidden = false;
  bar.style.transition = 'none';
  bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left() / total))})`;
  void bar.offsetWidth;
  bar.style.transition = `transform ${Math.max(0, left())}ms linear`;
  bar.style.transform = 'scaleX(0)';
  let lastS = -1;
  const upd = () => {
    const s = Math.max(0, Math.ceil(left() / 1000));
    if (s === lastS) return;
    lastS = s;
    num.textContent = s;
    el.classList.toggle('warn', s <= 5);
    if (s <= 3 && s > 0 && app.pub?.phase === 'play' && (app.pub.mode === 'online' || app.display || document.body.classList.contains('my-turn'))) sfx('tick');
    if (s === 0) { clearInterval(timerIv); timerIv = 0; }
  };
  clearInterval(timerIv);
  upd();
  timerIv = setInterval(upd, 250);
}

function ctx() {
  const pub = app.pub;
  return {
    pub,
    g: pub.g,
    priv: app.priv || {},
    me: app.display ? null : app.me.key,
    host: isHost(),
    display: app.display,
    mode: pub.mode,
    cl: pub.lang,
    P,
    name: (id) => (id === app.me.key ? t('you') : P(id)?.name || '?'),
    rawName: (id) => P(id)?.name || '?',
    where: (id) => P(id)?.where || 'away',
    W: (w) => word(w, pub.lang),
    L: (o) => pickLang(o),
    send,
    sendInk,
    toast,
    sfx,
    buzz,
    now: () => Date.now() + app.clockOff,
    timer: setTimer,
    stage: $('#stage'),
    modal,
    closeModal,
    rerender: () => render(),
    typing: (v) => { if (app.host) app.host.typing(v); else if (app.client) app.client.send({ t: 'typing', v }); },
    narrate: (line) => { if (judgeVoiceGame(app.pub)) narr.say(line, uiLang(), { voice: narrateHere(app.pub) }); },
  };
}

const judgeVoiceGame = (pub) => !!pub && pub.game === 'wolf' && !pub.penaltyRun;

function narrateHere(pub) {
  if (!judgeVoiceGame(pub)) return false;
  if (app.display) return true;
  if (pub.mode === 'online') return true;
  if (pub.mode === 'hybrid') return myWhere() === 'away' || pub.roomMic === app.me.key;
  return isHost() && !pub.displays;
}

function onPub(pub) {
  const prev = app.pub;
  app.pub = pub;
  checkVoiceMode();
  if (prev && prev.phase !== pub.phase && pub.phase === 'done') sfx('win');
  scheduleRender();
}

let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; render(); });
}

function render() {
  const pub = app.pub;
  if (!pub) return;
  document.body.classList.toggle('mode-offline', pub.mode === 'offline');
  if (pub.phase === 'lobby') {
    setTimer(0);
    show('lobby');
    renderLobby();
    return;
  }
  show('table');
  keepAwake(pub.phase === 'play');
  if (pub.phase === 'done') {
    document.body.classList.remove('my-turn');
    $('#turnStrip').hidden = true;
    setTimer(0);
    document.body.classList.remove('night');
    renderDone();
    renderRail();
    return;
  }
  const V = VIEWS[pub.game];
  const c = ctx();
  const gk = pub.game + ':' + (pub.g?.ids || []).join(',').length + ':' + pub.played + ':' + (pub.penaltyRun ? 'p' : '');
  if (gk !== app.lastGameKey) { app.lastGameKey = gk; $('#stage')._key = null; V.enter?.(c); }
  const head = V.title(c);
  patch($('#phaseTitle'), esc(head.title));
  patch($('#phaseSub'), esc(head.sub || ''));
  const pk = pub.game + ':' + (pub.g?.phase || '') + ':' + (V.phaseKey ? V.phaseKey(c) : '');
  if (pk !== app.lastPhaseKey) {
    app.lastPhaseKey = pk;
    const card = V.card?.(c);
    if (card) titleCard(card);
    const line = V.narration?.(c);
    if (line && judgeVoiceGame(pub)) narr.say(typeof line === 'string' ? { text: line } : line, uiLang(), { voice: narrateHere(pub) });
    V.onPhase?.(c);
  }
  V.render(c);
  turnLayer(V, c);
  hurryCheck();
  renderRail();
}

let railChat = false;
function renderRail() {
  const pub = app.pub;
  let r = $('#rail');
  const on = isDesk() && pub && pub.phase !== 'lobby' && !app.display;
  document.body.classList.toggle('has-rail', !!on);
  if (!on) { if (r) r.hidden = true; return; }
  if (!r) {
    r = document.createElement('aside');
    r.id = 'rail';
    r.className = 'hft-rail';
    r.innerHTML = '<section class="rl-card rl-score"><h3 class="rl-h"></h3><div class="rl-rows"></div></section><section class="rl-card rl-chatbox"><h3 class="rl-h"></h3><div class="rl-chat"></div></section>';
    $('#table').appendChild(r);
  }
  r.hidden = false;
  if (!railChat) { railChat = true; mountChat(r.querySelector('.rl-chat')); }
  const hs = r.querySelectorAll('.rl-h');
  hs[0].textContent = `🏆 ${t('nightBoard')}`;
  hs[1].textContent = `💬 ${uiLang() === 'zh' ? '聊天' : 'Chat'}`;
  const list = [...pub.players].filter((p) => !p.spectator).sort((a, b) => (b.score || 0) - (a.score || 0));
  patch(r.querySelector('.rl-rows'), list.map((p, i) => `<div class="rl-row ${p.id === app.me.key ? 'me' : ''} ${!p.on && !p.bot ? 'off' : ''}" data-pid="${esc(p.id)}"><span class="rk">${i + 1}</span>${avatar(p)}<b>${esc(p.name)}</b><span class="pts">${p.score || 0}</span></div>`).join(''));
}

let hurryUi = null;
function hurryCheck() {
  if (!hurryUi) {
    const box = document.querySelector('#table .tb-right');
    if (!box) return;
    hurryUi = initHurry({ mount: box, before: $('#timer'), onHurry: () => { sfx('tap'); hostAct({ a: 'hurry' }); } });
  }
  const g = app.pub?.g;
  const ok = isHost() && !app.display && app.pub.phase === 'play' && g && g.hurryKey;
  const who = ok && g.target && g.phase === 'choose' ? P(g.target)?.name || '' : '';
  hurryUi.update(ok ? `${app.pub.game}:${app.pub.played}:${g.hurryKey}` : null, who);
}

function titleCard({ icon, title, sub, tone }) {
  let el = document.getElementById('titleCard');
  if (!el) {
    el = document.createElement('div');
    el.id = 'titleCard';
    el.className = 'title-card';
    el.addEventListener('click', () => el.classList.remove('on'));
    document.body.appendChild(el);
  }
  el.className = 'title-card' + (tone ? ' ' + tone : '');
  el.innerHTML = `<div class="tc-in"><div class="tc-ico">${icon || ''}</div><div class="tc-t">${esc(title || '')}</div>${sub ? `<div class="tc-s">${esc(sub)}</div>` : ''}</div>`;
  void el.offsetWidth;
  el.classList.add('on');
  sfx('reveal');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), 1700);
}

let lastTurnKey = '';
function turnLayer(V, c) {
  const tn = V.turnOf ? V.turnOf(c) : null;
  const strip = $('#turnStrip');
  const mine = !!tn && !app.display && tn.id === app.me.key;
  document.body.classList.toggle('my-turn', mine);
  if (!tn || !tn.id) {
    strip.hidden = true;
    lastTurnKey = '';
    return;
  }
  const p = P(tn.id);
  const nextMe = !app.display && tn.next === app.me.key;
  strip.hidden = false;
  strip.className = 'turn-strip' + (mine ? ' mine' : nextMe ? ' soon' : '');
  strip.style.setProperty('--tc', p?.color || '#ff3d7f');
  patch(strip, mine
    ? `<b>🔔 ${esc(t('turnYou'))}</b><span>${esc(tn.what || '')}</span>`
    : `<span class="tw">${avatar(p)}<b>${esc(t('turnOf', { name: p?.name || '?' }))}</b></span>${tn.next ? `<span class="tn">${nextMe ? `⚡ ${esc(t('turnNextYou'))}` : esc(t('turnNext', { name: P(tn.next)?.name || '?' }))}</span>` : ''}`);
  const key = `${app.pub.game}:${tn.key}:${tn.id}`;
  if (key === lastTurnKey) return;
  lastTurnKey = key;
  if (mine) splash(tn);
  else if (nextMe) { buzz(70); sfx('tap'); }
}

function splash(tn) {
  const el = $('#turnSplash');
  const me = P(app.me.key);
  const phys = app.pub.mode === 'offline' || (app.pub.mode === 'hybrid' && myWhere() === 'here');
  el.style.setProperty('--tc', me?.color || '#ff3d7f');
  el.innerHTML = `<div class="ts-in">${avatar(me, 'ts-av')}<div class="ts-t">${esc(t('turnYou'))}</div><div class="ts-s">${esc(tn.what || '')}</div>${phys ? `<div class="ts-h">${esc(t('turnShow'))}</div>` : ''}</div>`;
  el.hidden = false;
  buzz(phys ? [140, 70, 140, 70, 260] : [90, 50, 90]);
  sfx('turn');
  clearTimeout(el._t);
  const hide = () => { el.hidden = true; };
  el.onclick = hide;
  if (window.gsap && !document.body.classList.contains('q-low')) window.gsap.fromTo(el.firstChild, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
  el._t = setTimeout(hide, phys ? 1800 : 1100);
}

let codeShown = true;
function presetOf(V, set, n, mode) {
  const list = V.presets ? V.presets(n, mode) : [];
  const hit = list.find((pr) => Object.entries(pr.patch).every(([k, v]) => JSON.stringify(set[k]) === JSON.stringify(v)));
  return { list, cur: hit ? hit.id : 'custom' };
}

function renderLobby() {
  const pub = app.pub;
  $('#topCode').innerHTML = `<span class="${codeShown ? '' : 'blur'}">${esc(app.code || '')}</span> 👁`;
  const seated = pub.players.filter((p) => !p.spectator);
  const n = seated.length;
  $('#lobbyCount').textContent = `${n}/40`;
  const G = GAMES[pub.pickedGame];
  const want = Math.max(G.min, Math.min(40, Math.max(6, n + 2)));
  const empties = Math.max(0, want - pub.players.length);
  patch($('#lobbyPlayers'), pub.players.map((p) => `<div class="sg sh-seat ${p.id === app.me.key ? 'me' : ''} ${!p.on && !p.bot ? 'off' : ''}" data-pid="${esc(p.id)}">${avatar(p)}<span class="nm">${esc(p.name)}</span><span class="tags">${p.id === pub.hostId ? '👑' : ''}${p.bot ? '🤖' : ''}${pub.mode === 'hybrid' ? (p.where === 'here' ? '📍' : '🌐') : ''}${pub.roomMic === p.id ? '🎤' : ''}</span>${isHost() && p.id !== app.me.key ? `<button class="x" data-kick="${esc(p.id)}" aria-label="kick">✕</button>` : ''}</div>`).join('') + Array.from({ length: empties }, () => `<div class="sg empty"><span class="av ghost">＋</span><span class="nm">${t('emptySeat')}</span></div>`).join(''));
  patch($('#sceneBar'), `<button class="chip-btn ${isHost() ? '' : 'ro'}" data-action="scene">${t('m_' + pub.mode)} <small>▾</small></button><button class="chip-btn ${isHost() ? '' : 'ro'}" data-action="wordlang">🔤 ${t('cl_' + pub.lang)} <small>▾</small></button><button class="chip-btn ${pub.penalty ? 'on' : ''} ${isHost() ? '' : 'ro'}" data-action="penalty">😈 ${pub.penalty ? t('penOn') : t('penOff')}</button>${pub.displays ? `<span class="chip-note">${t('displays', { n: pub.displays })}</span>` : ''}`);
  const wp = $('#wherePanel');
  wp.hidden = pub.mode !== 'hybrid' || app.display;
  if (!wp.hidden) {
    const mine = myWhere();
    const micName = pub.roomMic ? P(pub.roomMic)?.name : null;
    patch(wp, `<span>${t('whereTitle')}</span><div class="seg cool mini">${['here', 'away'].map((w) => `<button data-where="${w}" class="${mine === w ? 'on' : ''}">${t(w)}</button>`).join('')}</div>${mine === 'here' ? `<button class="btn small ${pub.roomMic === app.me.key ? 'good' : 'ghost'}" data-mic="${pub.roomMic === app.me.key ? 0 : 1}">${pub.roomMic === app.me.key ? t('roomMicOn') : t('roomMic')}</button>` : ''}<small>${micName ? t('micIs', { name: esc(micName) }) : t('noMic')}</small>`);
  }
  patch($('#pickPanel'), GAME_ORDER.map((g) => {
    const Gx = GAMES[g];
    const V = VIEWS[g];
    return `<button class="gcard ${pub.pickedGame === g ? 'on' : ''} ${n < Gx.min ? 'dis' : ''} ${isHost() ? '' : 'ro'}" data-pick="${g}" style="--gc:${V.color}"><span class="gi">${V.icon}</span><b>${esc(V.name())}</b><small>${t('playersRange', { min: Gx.min, max: Gx.max })}</small></button>`;
  }).join(''));
  const V = VIEWS[pub.pickedGame];
  const set = pub.gset[pub.pickedGame];
  const { list, cur } = presetOf(V, set, n, pub.mode);
  const extras = V.extras ? V.extras(set, n, pub.mode) : [];
  patch($('#setPanel'), `<div class="pp-head"><div><div class="pp-ico">${V.icon}</div></div><div class="grow"><h2>${esc(V.name())}</h2><p>${esc(V.blurb())}</p></div><button class="btn small ghost" data-rules="${pub.pickedGame}">❓ ${t('howTo')}</button></div>
    <div class="presets">${list.map((pr) => `<button class="pre ${cur === pr.id ? 'on' : ''} ${isHost() ? '' : 'ro'}" data-preset="${pr.id}"><span class="pi">${pr.icon}</span><b>${esc(pr.name)}</b><small>${esc(pr.desc)}</small></button>`).join('')}<button class="pre more ${cur === 'custom' ? 'on' : ''}" data-action="custom"><span class="pi">⚙️</span><b>${t('customize')}</b><small>${cur === 'custom' ? t('customOn') : t('customSub')}</small></button></div>
    ${extras.length ? `<div class="extras">${extras.map((x) => `<button class="chip-btn ${x.val ? 'on' : ''} ${isHost() ? '' : 'ro'}" data-extra="${x.k}">${x.label}</button>`).join('')}</div>` : ''}
    ${V.lineup ? `<div class="pp-lineup">${V.lineup(set, n, pub.mode)}</div>` : ''}`);
  const sb = $('#startBtn');
  const short = Math.max(0, G.min - n);
  sb.textContent = t('startGame', { game: V.name() });
  sb.disabled = short > 0;
  $('#startWhy').textContent = short > 0 ? t('needMore', { n: short }) : t('readyGo', { n });
  refreshCustom();
  lobbyUi().update();
  if (app.display) patch($('#setPanel'), `<div class="tv-join"><div class="lbl">${t('roomCode')}</div><div class="room-code">${esc(app.code)}</div><div id="qr" class="qr big"></div><p>${t('tvJoin')}</p></div>`), drawQr();
}

let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'hi-fan-tian',
      name: () => (uiLang() === 'zh' ? '嗨翻天' : 'Hi Fan Tian'),
      tagline: () => t('tagline'),
      logoHtml: () => logo('hi-fan-tian'),
      code: () => app.code || '',
      link: () => `${location.origin}${location.pathname}?room=${app.code}`,
      shown: () => codeShown,
      toggleShown: () => { codeShown = !codeShown; if (app.pub) renderLobby(); },
      count: () => (app.pub?.players || []).filter((p) => !p.spectator).length,
      min: () => GAMES[app.pub?.pickedGame]?.min || 2,
      host: () => isHost(),
      me: () => app.me.key,
      players: () => app.pub?.players || [],
      invite: () => openInvite(),
      preview: () => {
        const g = app.pub?.pickedGame;
        const V = g && VIEWS[g];
        if (!V) return '';
        return `<div class="hft-pv" style="--gc:${V.color}"><span class="gi">${V.icon}</span><div class="grow"><small>${esc(t('nowPlaying'))}</small><b>${esc(V.name())}</b><p>${esc(V.blurb())}</p></div><button class="btn small ghost" data-rules="${g}">❓ ${esc(t('howTo'))}</button></div>`;
      },
    });
  }
  return lobbyRef;
}

function openInvite() {
  const url = `${location.origin}${location.pathname}?room=${app.code}`;
  const msg = `${t('inviteMsg')} ${url}`;
  const card = modal(`<h2>🔗 ${t('invite')}</h2><div class="inv-code">${esc(app.code)}</div><div id="invQr" class="qr big"></div><div class="actions"><a class="btn good" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="btn hot" data-m="copylink">${t('copyLink')}</button>${navigator.share ? `<button class="btn ghost" data-m="share">${t('share')}</button>` : ''}</div><div class="actions"><button class="btn ghost" data-m="close">${t('close')}</button></div>`);
  try { card.querySelector('#invQr').innerHTML = qrSvg(url); } catch { /* qr failed */ }
}

function openScene() {
  if (!isHost()) return;
  const pub = app.pub;
  modal(`<h2>${t('mode')}</h2><div class="scene-opts">${['online', 'offline', 'hybrid'].map((m) => `<button class="scene ${pub.mode === m ? 'on' : ''}" data-mode="${m}"><b>${t('m_' + m)}</b><small>${t('md_' + m)}</small></button>`).join('')}</div><div class="actions"><button class="btn hot" data-m="close">${t('close')}</button></div>`);
}

function openWordLang() {
  if (!isHost()) return;
  const pub = app.pub;
  modal(`<h2>🔤 ${t('contentLang')}</h2><div class="scene-opts">${['auto', 'zh', 'en', 'both'].map((v) => `<button class="scene ${pub.lang === v ? 'on' : ''}" data-wl="${v}"><b>${t('cl_' + v)}</b><small>${t('cld_' + v)}</small></button>`).join('')}</div><div class="actions"><button class="btn hot" data-m="close">${t('close')}</button></div>`);
}

function openCustom() {
  const pub = app.pub;
  const V = VIEWS[pub.pickedGame];
  const set = pub.gset[pub.pickedGame];
  const n = pub.players.filter((p) => !p.spectator).length;
  const rows = V.settingsUI(set, n, pub.mode);
  const card = modal(`<h2>⚙️ ${esc(V.name())} · ${t('customize')}</h2><div class="sets setPanel-ctl" id="customSets">${rows.map(setRow).join('')}</div><div class="actions"><button class="btn hot" data-m="close">${t('done')}</button></div>`, { tag: 'custom', wide: true });
  card.classList.add('custom-sheet');
}

function refreshCustom() {
  if (app.modalFor !== 'custom') return;
  const pub = app.pub;
  const V = VIEWS[pub.pickedGame];
  const n = pub.players.filter((p) => !p.spectator).length;
  const box = document.getElementById('customSets');
  if (box) patch(box, V.settingsUI(pub.gset[pub.pickedGame], n, pub.mode).map(setRow).join(''));
}

function setRow(r) {
  let ctl = '';
  if (r.type === 'step') ctl = `<div class="step"><button data-set="${r.k}" data-d="-1">−</button><b>${esc(r.fmt ? r.fmt(r.val) : r.val)}</b><button data-set="${r.k}" data-d="1">+</button></div>`;
  else if (r.type === 'tog') ctl = `<button class="tog ${r.val ? 'on' : ''}" data-set="${r.k}" data-tog="1" aria-pressed="${!!r.val}"></button>`;
  else if (r.type === 'seg') ctl = `<div class="seg" style="min-width:0">${r.opts.map(([v, l]) => `<button data-set="${r.k}" data-v="${esc(v)}" class="${String(r.val) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  else if (r.type === 'pair') ctl = `<div class="pairrow"><input data-pair="${r.k}" data-side="civ" maxlength="12" placeholder="${esc(t('uc_civPh'))}" value="${esc(r.val?.civ || '')}"><input data-pair="${r.k}" data-side="uw" maxlength="12" placeholder="${esc(t('uc_ucPh'))}" value="${esc(r.val?.uw || '')}"></div>`;
  else if (r.type === 'chips') ctl = `<div class="chips">${r.opts.map(([v, l]) => `<button class="chip ${r.val.includes(v) ? 'on' : ''}" data-set="${r.k}" data-chip="${esc(v)}">${esc(l)}</button>`).join('')}</div>`;
  if (r.type === 'chips' || r.type === 'seg' || r.type === 'pair') return `<div><div class="setrow" style="margin-bottom:6px"><span>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></div>${ctl}</div>`;
  return `<div class="setrow"><span>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>${ctl}</div>`;
}

function changeSetting(el) {
  if (!isHost()) return;
  const pub = app.pub;
  const k = el.dataset.set;
  if (k === '_lang') { hostAct({ a: 'settings', patch: { lang: el.dataset.v } }); return; }
  if (k === '_pen') { hostAct({ a: 'settings', patch: { penalty: !pub.penalty } }); return; }
  const gid = pub.pickedGame;
  const V = VIEWS[gid];
  const set = pub.gset[gid];
  const row = V.settingsUI(set, pub.players.filter((p) => !p.spectator).length, pub.mode).find((r) => r.k === k);
  if (!row) return;
  let v;
  if (row.type === 'step') {
    const list = row.list;
    if (list) {
      const i = Math.max(0, list.indexOf(set[k]));
      v = list[Math.max(0, Math.min(list.length - 1, i + Number(el.dataset.d)))];
    } else v = Math.max(row.min, Math.min(row.max, (set[k] || 0) + Number(el.dataset.d) * (row.step || 1)));
  } else if (row.type === 'tog') v = !set[k];
  else if (row.type === 'seg') v = row.num ? Number(el.dataset.v) : el.dataset.v;
  else if (row.type === 'chips') {
    const c = el.dataset.chip;
    v = set[k].includes(c) ? set[k].filter((x) => x !== c) : [...set[k], c];
    if (!v.length) return;
  }
  sfx('tap');
  hostAct({ a: 'settings', patch: { game: gid, set: { [k]: v } } });
}

function renderDone() {
  const pub = app.pub;
  const r = pub.result;
  const V = VIEWS[r.game];
  const c = ctx();
  patch($('#phaseTitle'), esc(r.penalty ? t('doPenalty') : `${V.icon} ${V.name()} · ${t('resultTitle')}`));
  patch($('#phaseSub'), esc(t('played', { n: pub.played })));
  const stage = $('#stage');
  stage._key = 'done';
  const hero = V.resultHero(c, r);
  const pts = Object.entries(r.pts || {}).sort((a, b) => b[1] - a[1]);
  const losers = (r.losers || []).filter((id) => P(id));
  const canPen = isHost() && pub.penalty && !r.penalty && losers.length;
  const tiers = [];
  for (const [id, v] of pts) {
    if (v <= 0) continue;
    const tier = tiers.find((x) => x.v === v);
    if (tier) tier.ids.push(id);
    else if (tiers.length < 3) tiers.push({ v, ids: [id] });
  }
  const podSlot = (tier, rank) => {
    if (!tier) return '';
    const shown = tier.ids.slice(0, 3);
    const more = tier.ids.length - shown.length;
    const label = tier.ids.length === 1 ? esc(c.name(tier.ids[0])) : esc(t('podTie', { n: tier.ids.length }));
    return `<div class="pd p${rank}">${rank === 1 ? '<span>👑</span>' : ''}<div class="pd-avs">${shown.map((id) => avatar(P(id))).join('')}${more > 0 ? `<span class="pd-more">+${more}</span>` : ''}</div><span class="nm">${label}</span><div class="bar">${rank}</div></div>`;
  };
  const podium = !r.penalty && tiers.length ? `<div class="podium">${podSlot(tiers[1], 2)}${podSlot(tiers[0], 1)}${podSlot(tiers[2], 3)}</div>` : '';
  const html = `
    ${podium}
    <div class="result-hero">${hero}</div>
    ${V.resultDetail ? V.resultDetail(c, r) : ''}
    ${!r.penalty && pts.length ? `<div class="card"><h3>${t('pointsGained')}</h3><div class="ptlist">${pts.map(([id, v]) => `<div class="${(r.winners || []).includes(id) ? 'win' : ''}">${avatar(P(id))}<span class="nm">${esc(c.name(id))}</span><span class="pt ${v ? '' : 'z'}">+${v}</span></div>`).join('')}</div></div>` : ''}
    ${canPen ? `<div class="hint">${esc(t('penaltyFor', { names: losers.map((id) => c.rawName(id)).join('、') }))}</div>` : ''}
    <div class="actions host-only">
      ${canPen ? `<button class="btn big bad" data-done="penalty">${t('doPenalty')}</button>` : ''}
      <button class="btn big hot" data-done="again">${r.penalty && pub.prevResult ? t('again') : t('again')}</button>
      <button class="btn big ghost" data-done="lobby">${t('nextGame')}</button>
    </div>
    <div class="guest-only hint">${t('waitNext')}</div>`;
  if (patch(stage, html)) pop(stage.firstElementChild);
}

function openBoard() {
  const pub = app.pub;
  if (!pub) return;
  const list = [...pub.players].sort((a, b) => b.score - a.score);
  const any = list.some((p) => p.score);
  modal(`<h2>🏆 ${t('nightBoard')}</h2><p class="hint">${t('played', { n: pub.played })}</p>${any ? `<div class="board">${list.map((p, i) => `<div class="br"><span class="rk">${i === 0 && p.score > 0 ? '👑' : i + 1}</span>${avatar(p)}<span class="nm">${esc(p.name)}${i === 0 && p.score > 0 ? ` <span class="badge-tag">MVP</span>` : ''}</span><span class="sc">${p.score}</span></div>`).join('')}</div>` : `<p class="hint">${t('noScores')}</p>`}
    ${pub.history.length ? `<div style="height:10px"></div><div class="timeline">${pub.history.map((h) => `<span>${VIEWS[h.game].icon} ${esc(VIEWS[h.game].name())}</span>`).join('')}</div>` : ''}
    <div class="actions">${isHost() && pub.phase !== 'play' && any ? `<button class="btn ghost" data-m="reset">${t('resetScores')}</button>` : ''}<button class="btn hot" data-m="close">${t('close')}</button></div>`, { tag: 'board' });
}

function openRules(gid) {
  const V = VIEWS[gid];
  modal(`<h2>${V.icon} ${t('rulesOf', { game: V.name() })}</h2><div class="rules">${V.rules()}</div><div class="actions"><button class="btn hot" data-m="close">${t('close')}</button></div>`, { wide: true });
}

function openMenu() {
  const pub = app.pub;
  const q = qualityMode();
  modal(`<h2>☰ ${t('menu')}</h2>
    <div class="sets">
      <div class="setrow"><span>${t('quality')}</span></div>
      <div class="seg">${['auto', 'low', 'med', 'high'].map((m) => `<button data-q="${m}" class="${q === m ? 'on' : ''}">${t('q_' + m)}</button>`).join('')}</div>
      <div class="setrow"><span>${t('sound')}</span><button class="tog ${getSfxVolume() > 0 ? 'on' : ''}" data-m="sfx"></button></div>
      ${pub && (pub.game === 'wolf' || pub.pickedGame === 'wolf') ? `<div class="setrow"><span>${t('narrate')}</span><button class="tog ${getNarrate() ? 'on' : ''}" data-m="narr"></button></div>` : ''}
      <div class="setrow"><span>中文 / English</span><button class="btn small ghost" data-m="lang">${uiLang() === 'zh' ? 'English' : '中文'}</button></div>
    </div>
    <div class="actions">
      ${pub && pub.game ? `<button class="btn ghost" data-rules="${pub.game}">${t('howTo')}</button>` : ''}
      ${isHost() && pub && pub.phase === 'play' ? `<button class="btn bad" data-m="abort">${t('abort')}</button>` : ''}
      <button class="btn ghost" data-m="leave">${t('leaveRoom')}</button>
      <button class="btn hot" data-m="close">${t('close')}</button>
    </div>`);
}

function confirmLeave() {
  modal(`<h2>${t('confirmLeave')}</h2><div class="actions"><button class="btn ghost" data-m="close">${t('no')}</button><button class="btn bad" data-m="leaveyes">${t('yes')}</button></div>`);
}

function openDisplayJoin() {
  modal(`<h2>📺 ${t('displayJoin')}</h2><p class="hint">${t('displayCode')}</p><input id="dispCode" maxlength="5" placeholder="ABCDE" style="text-transform:uppercase;text-align:center;letter-spacing:.2em"><div class="actions"><button class="btn ghost" data-m="close">${t('no')}</button><button class="btn hot" data-m="dispgo">${t('join')}</button></div>`);
  setTimeout(() => $('#dispCode')?.focus(), 50);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action],[data-mode],[data-where],[data-mic],[data-pick],[data-set],[data-kick],[data-done],[data-m],[data-rules],[data-q],[data-preset],[data-extra],[data-wl]');
  if (!el) return;
  unlockAudio();
  if (el.dataset.preset) {
    if (!isHost()) return;
    const V = VIEWS[app.pub.pickedGame];
    const pr = (V.presets ? V.presets(app.pub.players.length, app.pub.mode) : []).find((x) => x.id === el.dataset.preset);
    if (pr) { sfx('tap'); hostAct({ a: 'settings', patch: { game: app.pub.pickedGame, set: pr.patch } }); }
    return;
  }
  if (el.dataset.extra) {
    if (!isHost()) return;
    const k = el.dataset.extra;
    const cur = app.pub.gset[app.pub.pickedGame][k];
    sfx('tap');
    hostAct({ a: 'settings', patch: { game: app.pub.pickedGame, set: { [k]: !cur } } });
    return;
  }
  if (el.dataset.wl) { if (isHost()) { hostAct({ a: 'settings', patch: { lang: el.dataset.wl } }); closeModal(); } return; }
  if (el.dataset.mode) { if (isHost()) { sfx('tap'); hostAct({ a: 'settings', patch: { mode: el.dataset.mode } }); closeModal(); } return; }
  if (el.dataset.where) { sfx('tap'); setWhere(el.dataset.where); return; }
  if (el.dataset.mic !== undefined) { sfx('tap'); setMic(el.dataset.mic === '1'); return; }
  if (el.dataset.pick) { if (isHost()) { sfx('tap'); hostAct({ a: 'settings', patch: { pickedGame: el.dataset.pick } }); } return; }
  if (el.dataset.set) { changeSetting(el); return; }
  if (el.dataset.kick) { hostAct({ a: 'kick', pid: el.dataset.kick }); return; }
  if (el.dataset.rules) { openRules(el.dataset.rules); return; }
  if (el.dataset.q) { setQualityMode(el.dataset.q); openMenu(); return; }
  if (el.dataset.done) { hostAct({ a: el.dataset.done }); return; }
  if (el.dataset.m) {
    const m = el.dataset.m;
    if (m === 'close') closeModal();
    else if (m === 'reset') { hostAct({ a: 'reset' }); closeModal(); }
    else if (m === 'sfx') { setSfxVolume(getSfxVolume() > 0 ? 0 : 0.7); openMenu(); }
    else if (m === 'narr') { setNarrate(!getNarrate()); openMenu(); }
    else if (m === 'lang') { setLang(uiLang() === 'zh' ? 'en' : 'zh'); openMenu(); }
    else if (m === 'abort') { hostAct({ a: 'abort' }); closeModal(); }
    else if (m === 'leave') confirmLeave();
    else if (m === 'copylink') { const url = `${location.origin}${location.pathname}?room=${app.code}`; navigator.clipboard?.writeText(url).then(() => toast(t('copied'), 'good')).catch(() => toast(url)); }
    else if (m === 'share') { const url = `${location.origin}${location.pathname}?room=${app.code}`; navigator.share?.({ title: '嗨翻天 Hi Fan Tian', text: t('inviteMsg'), url }).catch(() => {}); }
    else if (m === 'leaveyes') { closeModal(); leaveRoom(); }
    else if (m === 'dispgo') {
      const code = ($('#dispCode').value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      if (code.length === 5) { closeModal(); beginJoin(code, true); }
    }
    return;
  }
  const a = el.dataset.action;
  switch (a) {
    case 'lang': setLang(uiLang() === 'zh' ? 'en' : 'zh'); break;
    case 'avatar': cycleAvatar(); break;
    case 'randname': app.me.name = randName(); $('#nameIn').value = app.me.name; saveMe(true); break;
    case 'ht': howtoIdx = Number(el.dataset.k) || 0; renderHowto(); break;
    case 'scene': openScene(); break;
    case 'wordlang': openWordLang(); break;
    case 'penalty': if (isHost()) hostAct({ a: 'settings', patch: { penalty: !app.pub.penalty } }); break;
    case 'invite': openInvite(); break;
    case 'custom': openCustom(); break;
    case 'togglecode': codeShown = !codeShown; if (app.pub) renderLobby(); break;
    case 'create': if (needName()) beginHost(null); break;
    case 'join': {
      const code = $('#codeIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
      if (code.length !== 5) { $('#codeIn').focus(); return; }
      if (needName()) beginJoin(code);
      break;
    }
    case 'resume': { const s = savedHost(); if (s && needName()) beginHost(s); break; }
    case 'forget': clearSavedHost(); renderHome(); break;
    case 'pass': saveMe(); show('pass'); startPass({ el: $('#pass'), me: app.me, exit: () => { renderHome(); show('home'); }, toast }); break;
    case 'display': openDisplayJoin(); break;
    case 'rules': openRules(app.pub?.pickedGame || 'undercover'); break;
    case 'credits': modal(`<h2>${t('credits')}</h2><div class="rules">${t('credits_body')}</div><div class="actions"><button class="btn hot" data-m="close">${t('close')}</button></div>`); break;
    case 'copy': {
      const url = `${location.origin}${location.pathname}?room=${app.code}`;
      navigator.clipboard?.writeText(url).then(() => toast(t('copied'), 'good')).catch(() => toast(url));
      break;
    }
    case 'share': {
      const url = `${location.origin}${location.pathname}?room=${app.code}`;
      if (navigator.share) navigator.share({ title: '嗨翻天 Hi Fan Tian', text: `${t('roomCode')}: ${app.code}`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => toast(t('copied'), 'good'));
      break;
    }
    case 'addbot': hostAct({ a: 'bot' }); break;
    case 'start': unlockAudio(); hostAct({ a: 'start' }); break;
    case 'leave': confirmLeave(); break;
    case 'board': openBoard(); break;
    case 'menu': openMenu(); break;
    default: break;
  }
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-pair]');
  if (!el || !isHost()) return;
  const box = el.closest('.pairrow');
  const civ = box.querySelector('[data-side="civ"]').value.trim();
  const uw = box.querySelector('[data-side="uw"]').value.trim();
  hostAct({ a: 'settings', patch: { game: app.pub.pickedGame, set: { [el.dataset.pair]: civ && uw ? { civ, uw } : null } } });
});

$('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('[data-action="join"]').click(); });
$('#nameIn').addEventListener('change', saveMe);

function drawQr() {
  const box = $('#qr');
  if (!box || !app.code || box.dataset.code === app.code) return;
  box.dataset.code = app.code;
  try { box.innerHTML = qrSvg(`${location.origin}${location.pathname}?room=${app.code}`); } catch { box.innerHTML = ''; }
}

function voiceAllowed() {
  const pub = app.pub;
  if (!pub || app.display || !(app.host || app.client)) return false;
  if (pub.mode === 'online') return true;
  if (pub.mode === 'hybrid') return myWhere() === 'away' || pub.roomMic === app.me.key;
  return false;
}

let wasAllowed = false;
function checkVoiceMode() {
  const ok = voiceAllowed();
  if (wasAllowed && !ok) { try { if (isInCall()) { leaveCall(true); toast(app.pub?.mode === 'hybrid' ? t('roomMicTip') : t('md_offline')); } } catch { /* idle */ } }
  wasAllowed = ok;
}

onLang(() => {
  applyI18n();
  if ($('#home').hidden === false) renderHome();
  $('#stage')._key = null;
  if (app.pub) render();
});

document.body.style.setProperty('--mc', app.me.color);
applyI18n();
renderHome();
initPwa({ toast: (m, k) => toast(m, k) });
initFeedback({ game: 'hi-fan-tian' });
initVoice({ talkSelector: '.seat', me: () => app.me.key, enabled: voiceAllowed, players: () => app.pub?.players || [], toast: (m, k) => toast(m, k) });
initQuality({ key: 'hft-quality' });
document.documentElement.lang = uiLang() === 'zh' ? 'zh-Hans' : 'en';

const autoCode = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const ownRoom = savedHost();
if (autoCode && params.get('screen')) beginJoin(autoCode, true);
else if (autoCode && ownRoom && ownRoom.code === autoCode && ownRoom.me?.key === app.me.key) beginHost(ownRoom);
else if (autoCode && app.me.name) beginJoin(autoCode);
