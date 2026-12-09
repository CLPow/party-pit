import { initVoice } from '../../shared/voice.js';
import { initQuality, qualityMode, setQualityMode } from '../../shared/perf.js';
import { initFeedback } from '../../shared/feedback.js';
import { logo } from '../../shared/logos.js';
import { t, getLang, toggleLang, onLang, applyI18n } from '../../shared/i18n.js';
import { note, tilt, ui } from '../../shared/paper.js';
import { joinHost, randomCode, RELAY_URL } from './net.js';
import { startHost, savedHost, clearSavedHost } from './host.js';
import { GROUPS, G, cardInfo, HAND_MAX, PLAYS, setsToWin, bestCover, MAX_PLAYERS } from './rules.js';
import { RULES, gName, actName } from './strings.js';
import { esc, cardHtml, cardName, cardBack, bankNote, actIcon } from './cards.js';
import { sfx, buzz, unlockAudio, getSfxVolume, setSfxVolume } from './fx.js';
import { initPwa, keepAwake } from './pwa.js';
import { initHurry } from '../../shared/hurry.js';
import { initHScroll } from '../../shared/hscroll.js';
import { openPeek, bindPeek } from '../../shared/peek.js';
import { initLobby } from '../../shared/lobby.js';
import { isDesk, onFormFactor } from '../../shared/ff.js';
import { mountChat } from '../../shared/chat.js';
import { qrSvg } from '../../shared/qr.js';

const EMOJI = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄', '🐯', '🐧', '🐨', '🐵', '🦉', '🐳'];
const COLORS = ['#2e86de', '#14b5d6', '#ff5c8a', '#ffd166', '#06d6a0', '#ff8c42', '#8e6cff', '#ef476f'];
const NAMES_ZH = ['阿明', '小美', '阿强', '靓仔', '肥仔', '小龙', '阿花', '大头', '咸鱼', '奶茶', '榴莲', '拉茶', '阿杰', '小乐'];
const NAMES_EN = ['Ah Ming', 'Mei Mei', 'Jason', 'Leng Zai', 'Durian', 'Teh Tarik', 'Kopi', 'Ah Boy', 'Milo', 'Roti', 'Cendol', 'Satay'];
const PRESETS = [
  { id: 'quick', icon: '⚡', patch: { timer: true, turnSecs: 30, reactSecs: 4 } },
  { id: 'classic', icon: '🏙️', patch: { timer: false, reactSecs: 6 } },
  { id: 'big', icon: '👥', patch: { timer: true, turnSecs: 45, reactSecs: 5 } },
  { id: 'chill', icon: '☕', patch: { timer: false, reactSecs: 10 } },
];
const TURN_LIST = [20, 30, 45, 60, 90, 120, 180];
const REACT_LIST = [3, 4, 5, 6, 8, 10, 12];
const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowFx = () => reduced || document.body.classList.contains('q-low');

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
  const saved = store('l', 'dr-me') || {};
  let key = store('s', 'dr-key');
  if (!key) { key = rid(); store('s', 'dr-key', key); }
  return {
    key,
    name: saved.name || '',
    emoji: saved.emoji || EMOJI[Math.floor(Math.random() * EMOJI.length)],
    color: saved.color || COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

const app = { me: loadMe(), role: null, code: null, pub: null, hand: [], seq: -1, host: null, client: null, welcomed: false, lastN: -1, inGame: false, shownWin: 0, recvAt: 0, modal: null, codeShown: true, seenHand: null, sets: new Map(), playFrom: null, lines: [], resultsFor: 0 };

function hit(kind, extra = {}) {
  if (params.has('nohit')) return;
  try { fetch(RELAY_URL + '/hit', { method: 'POST', body: JSON.stringify({ game: 'deal-rush', kind, name: app.me.name || '', wd: navigator.webdriver ? 1 : 0, ...extra }), keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}

const toast = (msg) => note(msg);

function modal(html, { tag = null, lock = false, wide = false } = {}) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'pp-sheet-back dr-sheet';
  back.innerHTML = `<div class="pp-sheet ${wide ? 'wide' : ''}">${html}</div>`;
  const at = Date.now();
  back.addEventListener('click', (e) => { if (e.target === back && !lock && Date.now() - at > 400) closeModal(); });
  back.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal()));
  document.body.appendChild(back);
  app.modal = { el: back, tag };
  ui('rustle');
  return back.firstElementChild;
}
function closeModal() {
  if (!app.modal) return;
  app.modal.el.remove();
  app.modal = null;
}
const modalTag = () => app.modal?.tag || null;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && app.modal && !['pay', 'discard'].includes(modalTag())) closeModal(); });

function show(screen) {
  for (const id of ['home', 'lobby', 'table']) {
    const el = document.getElementById(id);
    el.hidden = id !== screen;
  }
  if (screen !== 'table') { keepAwake(false); document.body.classList.remove('sh-my-turn'); }
}

const P = (id) => app.pub?.players.find((p) => p.id === id);
const isHost = () => app.role === 'host';
const myTurn = () => app.pub && app.pub.phase === 'play' && app.pub.turn === app.me.key;
const canPlay = () => myTurn() && app.pub.stage === 'act';
function rawName(p) {
  if (!p) return '?';
  const m = p.bot && /^Bot (\d+)$/.exec(p.name || '');
  return m ? t('botName', { n: m[1] }) : p.name || '?';
}
const nm = (id) => (id === app.me.key ? t('you') : rawName(P(id)));
const av = (p, cls = '') => `<span class="pp-avatar ${cls}" style="--c:${esc(p?.color || '#2e86de')}">${esc(p?.emoji || '🙂')}</span>`;
const goal = () => setsToWin(app.pub.phase === 'lobby' ? Math.max(2, seatedN()) : app.pub.order.length);
const seatedN = () => app.pub.players.filter((x) => !x.spectator).length;

function gCount(p, g) { return p.table.filter((e) => e.g === g).length; }
function gComplete(p, g) { const l = p.table.filter((e) => e.g === g); return l.length >= G[g].size && l.some((e) => !cardInfo(e.k).any); }
function rentFor(p, g) {
  const c = Math.min(gCount(p, g), G[g].size);
  if (!c) return 0;
  let r = G[g].rent[c - 1];
  if (gComplete(p, g)) { const u = p.ups[g]; if (u?.sky != null) r += 3; if (u?.term != null) r += 4; }
  return r;
}
const lockedIds = (p) => new Set(p.table.filter((e) => gComplete(p, e.g)).map((e) => e.id));

function setHtml(el, html) {
  if (!el || el._h === html) return false;
  el._h = html;
  el.innerHTML = html;
  return true;
}

function applyStatic() {
  applyI18n();
  $$('[data-langbtn]').forEach((b) => { b.textContent = getLang() === 'zh' ? 'EN' : '中文'; });
  $('#heroLogo').setAttribute('aria-label', t('gameName'));
  if (!app.pub || app.pub.phase === 'lobby') document.title = t('docTitle');
}

const randName = () => {
  const list = getLang() === 'en' ? NAMES_EN : NAMES_ZH;
  return list[Math.floor(Math.random() * list.length)] + (10 + Math.floor(Math.random() * 90));
};

function renderHow() {
  const art = [
    `<div class="hw-art"><span class="mini-env">🔗</span></div>`,
    `<div class="hw-art fan3">${cardBack('xs')}${cardBack('xs')}${cardBack('xs')}</div>`,
    `<div class="hw-art">${bankNote(2, 'xs r1')}${bankNote(5, 'xs r2')}</div>`,
    `<div class="hw-art"><span class="hw-sticker">★</span></div>`,
  ];
  setHtml($('#howto'), `<h2>${esc(t('howTitle'))}</h2><ol class="how-steps">${[1, 2, 3, 4].map((i) => `<li style="--tilt:${tilt('how' + i, 2).toFixed(2)}deg">${art[i - 1]}<div><b>${esc(t('how' + i))}</b><p>${esc(t('how' + i + 'd'))}</p></div></li>`).join('')}</ol>`);
}

function renderHome() {
  if (!$('#heroLogo').firstChild) $('#heroLogo').innerHTML = logo('deal-rush');
  if (!app.me.name) { app.me.name = randName(); store('l', 'dr-me', { name: app.me.name, emoji: app.me.emoji, color: app.me.color }); }
  $('#nameIn').value = app.me.name;
  const ma = $('#meAv');
  ma.textContent = app.me.emoji;
  ma.style.setProperty('--c', app.me.color);
  setHtml($('#avPick'), `<div class="sh-label">${esc(t('pickToken'))}</div><div class="pick-row">${EMOJI.map((e) => `<button type="button" data-emoji="${e}" class="${e === app.me.emoji ? 'on' : ''}">${e}</button>`).join('')}</div><div class="sh-label">${esc(t('pickColor'))}</div><div class="pick-row colors">${COLORS.map((c) => `<button type="button" data-col="${c}" style="background:${c}" class="${c === app.me.color ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div>`);
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code && !$('#codeIn').value) $('#codeIn').value = code;
  const saved = savedHost();
  $('#resumeBox').hidden = !saved;
  if (saved) $('#resumeCode').textContent = saved.code;
  setHtml($('#homeFacts'), [['👥', t('factPlayers')], ['⏱', t('factTime')], ['🎙', t('factVoice')]].map(([i, x]) => `<span>${i} ${esc(x)}</span>`).join(''));
  renderHow();
}

function saveMe() {
  app.me.name = $('#nameIn').value.trim().slice(0, 20);
  store('l', 'dr-me', { name: app.me.name, emoji: app.me.emoji, color: app.me.color });
}

function needName() {
  saveMe();
  if (app.me.name) return true;
  toast(t('needName'));
  $('#nameIn').focus();
  return false;
}

function setUrl(code) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  history.replaceState(null, '', u);
}

function resetView() {
  app.seq = -1;
  app.pub = null;
  app.lastN = -1;
  app.shownWin = 0;
  app.inGame = false;
  app.seenHand = null;
  app.sets = new Map();
  app.lines = [];
  app.resultsFor = 0;
  closeModal();
}

function beginHost(resume) {
  const code = resume ? resume.code : randomCode();
  if (resume) app.me.key = resume.me.key;
  store('s', 'dr-key', app.me.key);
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
    onUpdate: (pub, mine) => { app.hand = mine.hand; onPub(pub); },
    onFx,
    onReady: () => {},
    onError: () => toast(t('cantReach')),
    onToast: () => toast(t('need2')),
  });
  hit('host', { room: code });
}

function beginJoin(code) {
  app.role = 'client';
  app.code = code;
  resetView();
  app.welcomed = false;
  document.body.classList.remove('is-host');
  setUrl(code);
  toast(t('joining', { code }));
  const join = () => app.client && app.client.send({ t: 'join', key: app.me.key, name: app.me.name, emoji: app.me.emoji, color: app.me.color });
  app.client = joinHost(code, {
    onOpen: () => join(),
    onData: (m) => {
      if (!m) return;
      if (m.t === 'welcome') {
        if (!app.welcomed) { toast(t('joined')); hit('join', { room: code }); }
        app.welcomed = true;
        app.seq = -1;
        if (m.spectator) toast(t('spectate'));
      } else if (m.t === 'state') {
        if (m.seq < app.seq && m.seq > 2) return;
        app.seq = m.seq;
        onPub(m.pub);
      } else if (m.t === 'hand') {
        app.hand = m.hand || [];
        if (app.pub && app.pub.phase !== 'lobby') { renderHand(); }
      } else if (m.t === 'fx') onFx(m);
      else if (m.t === 'rejoin') join();
      else if (m.t === 'kicked') { toast(t('kicked')); leaveRoom(true); }
      else if (m.t === 'err') { errToast(m.err); if (m.a === 'pay' || m.a === 'discard') setTimeout(() => { if (app.pub) stagePrompts(); }, 60); }
    },
    onClose: () => { if (app.welcomed) toast(t('hiccup')); },
    onError: (e) => {
      toast(e.type === 'peer-unavailable' ? t('notFound', { code }) : t('cantConnect'));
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
  app.role = null;
  app.code = null;
  document.body.classList.remove('is-host', 'sh-my-turn');
  resetView();
  setUrl(null);
  applyStatic();
  renderHome();
  show('home');
}

function errToast(e) {
  if (!e) return;
  if (/^pick-/.test(e)) { toast(t('err_pick', { n: e.slice(5) })); return; }
  const k = 'err_' + e;
  const s = t(k);
  if (s !== k) { toast(s); sfx.bad(); }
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
  if (res) { errToast(res); if (a === 'pay' || a === 'discard') setTimeout(() => { if (app.pub) stagePrompts(); }, 60); }
  if (app.role === 'client') {
    let n = 0;
    const again = () => {
      if (!app.client || !app.pub || app.pub.turnId !== m.ctx || n++ >= 2) return;
      app.client.send(m);
      setTimeout(again, 2500);
    };
    setTimeout(again, 2500);
  }
  return res;
}

function onFx(m) {
  if (m.k === 'react') {
    const el = boardEl(m.from);
    if (!el || reduced) return;
    const r = clampRect(el.getBoundingClientRect());
    const f = document.createElement('div');
    f.className = 'floater';
    f.textContent = m.e;
    f.style.left = `${r.left + r.width / 2}px`;
    f.style.top = `${r.top + 6}px`;
    $('#fly').appendChild(f);
    setTimeout(() => f.remove(), 1500);
  }
  if (m.k === 'chat') toast(`${nm(m.from)}: ${m.text}`);
}

function describe(e) {
  const c = (k) => (!k ? '' : cardInfo(k).type === 'wild' ? t(cardInfo(k).any ? 'wildAny' : 'wildTwo') : cardName(k));
  switch (e.k) {
    case 'place': return [t('l_place', { a: nm(e.pid), c: c(e.card), g: gName(e.g) }), 'place'];
    case 'bank': return [t('l_bank', { a: nm(e.pid), m: e.v }), 'coin'];
    case 'rent': return [(e.targets.length === 1 ? t('l_rentOne', { a: nm(e.pid), b: nm(e.targets[0]), g: gName(e.g), m: e.amount }) : t('l_rentAll', { a: nm(e.pid), g: gName(e.g), m: e.amount })) + (e.double ? t('l_double') : ''), 'rent'];
    case 'action': return [e.targets.length === 1 ? t('l_actionOn', { a: nm(e.pid), b: nm(e.targets[0]), n: actName(e.card) }) : t('l_action', { a: nm(e.pid), n: actName(e.card) }), 'deal'];
    case 'veto': return [t(e.blocked ? 'l_veto' : 'l_vetoBack', { a: nm(e.pid) }), 'veto'];
    case 'paid': return [t(e.amount < e.owed ? 'l_paidAll' : 'l_paid', { a: nm(e.pid), b: nm(e.to), m: e.amount }), 'coin'];
    case 'broke': return [t('l_broke', { a: nm(e.pid) }), null];
    case 'took': return [t('l_took', { a: nm(e.pid), b: nm(e.from), c: c(e.card) }), 'steal'];
    case 'swapped': return [t('l_swapped', { a: nm(e.pid), b: nm(e.with) }), 'steal'];
    case 'takeover': return [t('l_takeover', { a: nm(e.pid), b: nm(e.from), g: gName(e.g) }), 'steal'];
    case 'blocked': return [t('l_blocked'), 'veto'];
    case 'upgrade': return [t('l_upgrade', { a: nm(e.pid), n: actName(e.card), g: gName(e.g) }), 'place'];
    case 'payday': return [t('l_payday', { a: nm(e.pid) }), 'deal'];
    case 'timeout': return [t('l_timeout', { a: nm(e.pid) }), null];
    case 'hurry': return [e.pid ? t('l_hurry', { a: nm(e.pid) }) : t('l_hurryAll'), null];
    case 'reshuffle': return [t('l_reshuffle'), 'deal'];
    case 'move': return [t('l_move', { a: nm(e.pid), g: gName(e.g) }), 'tap'];
    case 'upsdrop': return [t('l_upsdrop', { a: nm(e.pid), g: gName(e.g) }), null];
    default: return null;
  }
}

function onPub(pub) {
  const prev = app.pub;
  app.pub = pub;
  app.recvAt = performance.now();
  if (pub.phase === 'lobby') {
    app.inGame = false;
    app.resultsFor = 0;
    show('lobby');
    renderLobby();
    refreshCustom();
    return;
  }
  const starting = !app.inGame;
  if (starting) {
    app.inGame = true;
    const me = P(app.me.key);
    if (me && !me.spectator) hit('game', { room: pub.code, players: pub.order.filter((id) => !P(id)?.bot).length });
  }
  if (app.modal && ['custom', 'invite'].includes(modalTag())) closeModal();
  show('table');
  keepAwake(pub.phase === 'play');
  const fresh = app.lastN < 0;
  const evs = fresh ? [] : pub.log.filter((e) => e.n > app.lastN);
  if (pub.log.length) app.lastN = Math.max(app.lastN, pub.log[pub.log.length - 1].n);
  if (fresh) app.lines = pub.log.map(describe).filter(Boolean).slice(-3).map((d) => d[0]);
  const before = new Map((prev?.players || []).map((p) => [p.id, p.sets.slice()]));
  renderTable();
  if (fresh && pub.phase === 'play' && pub.log.some((e) => e.k === 'start') && pub.log.length < 6) titleCard({ icon: '🏙️', title: t('tc_start'), sub: t('tc_startSub', { n: goal() }) });
  playEvents(evs);
  if (prev && prev.phase !== 'lobby') {
    for (const p of pub.players) {
      const was = before.get(p.id) || [];
      const fresh2 = p.sets.filter((g) => !was.includes(g));
      if (!fresh2.length) continue;
      fresh2.forEach((g, i) => setTimeout(() => burst(groupEl(p.id, g) || boardEl(p.id)), 420 + i * 160));
      if (p.id === app.me.key) { sfx.set(); toast(t('setDoneToast', { n: p.sets.length, g: goal() })); buzz([40, 30, 80]); }
    }
  }
  stagePrompts();
  if (pub.phase === 'over' && app.shownWin !== pub.round) {
    app.shownWin = pub.round;
    const w = P(pub.winner);
    setTimeout(() => {
      if (app.pub?.phase !== 'over') return;
      sfx.win();
      stamp(boardEl(pub.winner), 'pulse');
      titleCard({ icon: '🏆', title: pub.winner === app.me.key ? t('tc_winYou') : t('tc_win', { name: rawName(w) }), tone: 'win' });
    }, 500);
    setTimeout(() => { if (app.pub?.phase === 'over') renderResults(); }, 1900);
  }
}

function inviteUrl() { return `${location.origin}${location.pathname}?room=${app.code}`; }

function curPreset(st) {
  const p = PRESETS.find((x) => x.patch.timer === st.timer && x.patch.reactSecs === st.reactSecs && (!st.timer || x.patch.turnSecs === st.turnSecs));
  return p ? p.id : 'custom';
}

function renderLobby() {
  const p = app.pub;
  applyStatic();
  $('#topCode').innerHTML = `<span class="${app.codeShown ? '' : 'blur'}">${esc(app.code || p.code)}</span> 👁`;
  const seated = p.players.filter((x) => !x.spectator);
  const n = seated.length;
  $('#lobbyCount').textContent = `${n}/${MAX_PLAYERS}`;
  const want = Math.min(MAX_PLAYERS, Math.max(6, n + 2));
  const empties = Math.max(0, want - n);
  setHtml($('#lobbyPlayers'), seated.map((x) => `<div class="sh-seat vt ${x.id === app.me.key ? 'me' : ''} ${!x.on && !x.bot ? 'off' : ''}" data-pid="${esc(x.id)}" style="--tilt:${tilt(x.id, 1.5).toFixed(2)}deg">${av(x)}<span class="nm">${esc(rawName(x))}</span><span class="tg">${x.id === p.hostId ? '👑' : ''}${x.bot ? '🤖' : ''}</span>${isHost() && x.id !== app.me.key ? `<button class="x" data-kick="${esc(x.id)}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div>`).join('')
    + Array.from({ length: empties }, () => `<div class="sh-seat empty"><span class="pp-avatar ghost">＋</span><span class="nm">${esc(t('emptySeat'))}</span><span class="tg"></span></div>`).join(''));
  const st = p.settings;
  const cur = curPreset(st);
  const ro = isHost() ? '' : 'ro';
  setHtml($('#presets'), PRESETS.map((pr) => `<button class="sh-pre ${cur === pr.id ? 'on' : ''} ${ro}" data-preset="${pr.id}"><span class="ic">${pr.icon}</span><b>${esc(t('p_' + pr.id))}</b><small>${esc(t('p_' + pr.id + 'd'))}</small></button>`).join('')
    + `<button class="sh-pre custom ${cur === 'custom' ? 'on' : ''}" data-action="custom"><span class="ic">⚙️</span><b>${esc(t('custom'))}</b><small>${esc(t(cur === 'custom' ? 'customOn' : 'customSub'))}</small></button>`);
  setHtml($('#lobbyChips'), `<button class="pp-chip ${st.timer ? 'on' : ''} ${ro}" data-action="custom">${esc(st.timer ? t('chipTimer', { s: st.turnSecs }) : t('chipNoTimer'))}</button><button class="pp-chip ${ro}" data-action="custom">${esc(t('chipVeto', { s: st.reactSecs }))}</button><span class="pp-chip">${esc(t('chipDecks', { n: p.decks }))}</span><span class="pp-chip on">${esc(t('chipGoal', { n: goal() }))}</span>`);
  const short = Math.max(0, 2 - n);
  $('#startBtn').disabled = short > 0;
  $('#startWhy').textContent = short ? t('needMore', { n: short }) : t('readyGo', { n });
  lobbyUi().update();
}

let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'deal-rush',
      name: () => t('gameName'),
      tagline: () => t('tagline'),
      code: () => app.code || app.pub?.code || '',
      link: () => inviteUrl(),
      shown: () => app.codeShown,
      toggleShown: () => { app.codeShown = !app.codeShown; if (app.pub) renderLobby(); },
      count: () => (app.pub ? seatedN() : 0),
      min: () => 2,
      host: () => isHost(),
      me: () => app.me.key,
      players: () => (app.pub?.players || []).filter((x) => !x.spectator),
      invite: () => openInvite(),
      preview: () => `<div class="lobby-fan pv-fan" aria-hidden="true">${['p:ea:2', 'm5', 'swipe', 'r:me:ce', 'w:oc:ea:4'].map((k, i) => `<div class="lf" style="--i:${i - 2}">${cardHtml(k)}</div>`).join('')}</div>${$('#howto').innerHTML}`,
    });
  }
  return lobbyRef;
}

function openInvite() {
  const url = inviteUrl();
  const msg = `${t('inviteMsg')} ${app.code} ${url}`;
  const card = modal(`<h2>🔗 ${esc(t('invite'))}</h2><div class="inv-code">${esc(app.code)}</div><div id="invQr" class="qr">${qrSvg(url)}</div><div class="sh-actions"><a class="pp-btn wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="pp-btn primary" data-m="copy">${esc(t('copyLink'))}</button>${navigator.share ? `<button class="pp-btn ghost" data-m="share">${esc(t('share'))}</button>` : ''}</div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`, { tag: 'invite' });
}

function customRows() {
  const st = app.pub.settings;
  const n = Math.max(2, seatedN());
  const ro = isHost() ? '' : 'ro';
  return `<div class="sh-setrow"><span>${esc(t('s_timer'))}<small>${esc(t('s_timerd'))}</small></span><button class="sh-tog ${st.timer ? 'on' : ''} ${ro}" data-set="timer" aria-pressed="${st.timer}"></button></div>
    ${st.timer ? `<div class="sh-setrow"><span>${esc(t('s_turn'))}<small>${esc(t('s_turnd'))}</small></span><div class="sh-step ${ro}"><button data-set="turnSecs" data-d="-1">−</button><b>${esc(t('secs', { n: st.turnSecs }))}</b><button data-set="turnSecs" data-d="1">+</button></div></div>` : ''}
    <div class="sh-setrow"><span>${esc(t('s_react'))}<small>${esc(t('s_reactd'))}</small></span><div class="sh-step ${ro}"><button data-set="reactSecs" data-d="-1">−</button><b>${esc(t('secs', { n: st.reactSecs }))}</b><button data-set="reactSecs" data-d="1">+</button></div></div>
    <h3 class="set-h">${esc(t('s_info'))}</h3>
    <div class="sh-setrow"><span>${esc(t('s_goal'))}<small>${esc(t('s_goald'))}</small></span><b class="set-val">${esc(t('chipGoal', { n: setsToWin(n) }))}</b></div>
    <div class="sh-setrow"><span>${esc(t('s_decks'))}<small>${esc(t('s_decksd'))}</small></span><b class="set-val">${esc(t('chipDecks', { n: app.pub.decks }))}</b></div>
    <div class="sh-setrow"><span>${esc(t('s_plays'))}</span><b class="set-val">${esc(t('nPlays', { n: PLAYS }))}</b></div>
    <div class="sh-setrow"><span>${esc(t('s_hand'))}</span><b class="set-val">${esc(t('nCards', { n: HAND_MAX }))}</b></div>`;
}
function openCustom() {
  modal(`<h2>⚙️ ${esc(t('customTitle'))}</h2><div class="sh-set" id="customSets">${customRows()}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('done'))}</button></div>`, { tag: 'custom' });
}
function refreshCustom() {
  if (modalTag() !== 'custom') return;
  const box = document.getElementById('customSets');
  if (box) setHtml(box, customRows());
}
function changeSetting(el) {
  if (!isHost()) return;
  const st = app.pub.settings;
  const k = el.dataset.set;
  let patch;
  if (k === 'timer') patch = { timer: !st.timer };
  else {
    const list = k === 'turnSecs' ? TURN_LIST : REACT_LIST;
    let i = list.indexOf(st[k]);
    if (i < 0) i = list.findIndex((v) => v > st[k]) - (Number(el.dataset.d) > 0 ? 1 : 0);
    patch = { [k]: list[Math.max(0, Math.min(list.length - 1, i + Number(el.dataset.d)))] };
  }
  ui('tap');
  app.host.act({ a: 'settings', patch });
}

function groupPips(p) {
  return GROUPS.filter((g) => gCount(p, g.id)).map((g) => {
    const c = Math.min(gCount(p, g.id), g.size);
    const full = gComplete(p, g.id);
    return `<span class="pg ${full ? 'full' : ''}" data-g="${g.id}" style="--g:${g.color}" title="${esc(gName(g.id))} ${c}/${g.size}">${Array.from({ length: g.size }, (_, i) => `<i class="${i < c ? '' : 'e'}"></i>`).join('')}</span>`;
  }).join('');
}

function oppHtml(p, pub) {
  const turn = pub.turn === p.id && pub.phase === 'play';
  const pd = pub.pending;
  const hitMe = pub.stage === 'react' && pd && pd.targets.includes(p.id) && pd.chain[p.id] % 2 === 0;
  const win = pub.phase === 'over' && pub.winner === p.id;
  return `<button class="oboard vt ${turn ? 'turn' : ''} ${p.on || p.bot ? '' : 'off'} ${hitMe ? 'hit' : ''} ${win ? 'win' : ''}" data-pid="${esc(p.id)}" style="--c:${esc(p.color)};--tilt:${tilt(p.id, 1.4).toFixed(2)}deg">
    <i class="pin"></i>
    <span class="ob-head">${av(p, 'sm')}<b class="nm">${esc(rawName(p))}</b></span>
    <span class="ob-stats"><span class="ob-sets" title="${esc(t('oppSets'))}">★ ${p.sets.length}/${goal()}</span><span class="env" title="${esc(t('oppBank'))}">✉ ${p.worth}M</span><span class="ob-hand" title="${esc(t('oppHand'))}">🂠 ${p.hand}</span></span>
    <span class="ob-groups">${groupPips(p) || `<em>${esc(t('noCities'))}</em>`}</span>
    <span class="hit-mark">🎯</span>
  </button>`;
}

function renderOpps(list, pub) {
  const box = $('#opps');
  const keep = new Set();
  let prev = null;
  for (const p of list) {
    const html = oppHtml(p, pub);
    let el = [...box.children].find((c) => c.dataset.pid === p.id);
    if (!el || el._h !== html) {
      const tpl = document.createElement('template');
      tpl.innerHTML = html.trim();
      const n = tpl.content.firstElementChild;
      n._h = html;
      if (el) el.replaceWith(n); else box.appendChild(n);
      el = n;
    }
    if (el.previousElementSibling !== prev) { if (prev) prev.after(el); else box.prepend(el); }
    prev = el;
    keep.add(p.id);
  }
  for (const c of [...box.children]) if (!keep.has(c.dataset.pid)) c.remove();
}

function colsHtml(p, { movable = false } = {}) {
  return GROUPS.filter((g) => gCount(p, g.id)).map((g) => {
    const cards = p.table.filter((e) => e.g === g.id);
    const full = gComplete(p, g.id);
    const u = p.ups[g.id] || {};
    return `<div class="gcol ${full ? 'full' : ''}" data-g="${g.id}" style="--g:${g.color};--tilt:${tilt(p.id + g.id, 1.2).toFixed(2)}deg">
      <div class="gc-head"><b>${esc(gName(g.id))}</b><small>${Math.min(cards.length, g.size)}/${g.size} · ${esc(t('rentTag', { n: rentFor(p, g.id) }))}</small></div>
      <div class="gc-stack" style="--n:${cards.length}">${cards.map((e, i) => `<div class="gs" style="--i:${i}">${cardHtml(e.k, { id: e.id, cls: movable && cardInfo(e.k).type === 'wild' ? 'movable' : '', mini: true })}</div>`).join('')}</div>
      ${u.sky != null || u.term != null ? `<div class="ups">${u.sky != null ? '<span class="up">🏢</span>' : ''}${u.term != null ? '<span class="up">🛫</span>' : ''}</div>` : ''}
      ${full ? `<span class="done-stk">${esc(t('complete'))} ✓</span>` : ''}
    </div>`;
  }).join('');
}

function envelopeHtml(p, id = '') {
  const notes = p.bank.slice(-6).map((b, i) => bankNote(cardInfo(b.k).v, `pk pk${i}`)).join('');
  return `<div class="envelope" ${id ? `id="${id}"` : ''}><div class="env-notes">${notes}</div><div class="env-body"><small>${esc(t('bank'))}</small><b>${p.worth}M</b></div></div>`;
}

function mineHtml(p) {
  const cols = colsHtml(p, { movable: canPlay() });
  return `<div class="myboard vt" data-pid="${esc(p.id)}">
    <i class="pin l"></i><i class="pin r"></i>
    <div class="mb-head">${av(p, 'sm')}<b>${esc(t('myTable'))}</b><span class="mb-sets">★ ${esc(t('setsOf', { n: p.sets.length, g: goal() }))}</span></div>
    <div class="mb-body"><div class="cols">${cols || `<p class="empty-note">${esc(t('emptyTable'))}</p>`}</div>${envelopeHtml(p, 'myBank')}</div>
  </div>`;
}

function nowText(pub) {
  const me = app.me.key;
  const pd = pub.pending;
  if (pub.phase === 'over') return [t('now_over'), false];
  if (P(me)?.spectator) return [t('watching'), false];
  const tn = nm(pub.turn);
  if (pub.stage === 'act') return pub.turn === me ? [PLAYS - pub.plays > 0 ? t('now_act', { n: PLAYS - pub.plays }) : t('now_actDone'), true] : [t('now_wait', { name: tn }), false];
  if (pub.stage === 'react') return pd && pd.targets.includes(me) && pd.chain[me] % 2 === 0 ? [t('now_reactMe'), true] : [t('now_react'), false];
  if (pub.stage === 'pay') return pd?.debts?.[me] != null ? [t('now_payMe'), true] : [t('now_pay', { n: Object.keys(pd?.debts || {}).length }), false];
  if (pub.stage === 'discard') return pub.turn === me ? [t('now_discardMe', { n: HAND_MAX }), true] : [t('now_discard', { name: tn }), false];
  return ['', false];
}

function renderTable() {
  const pub = app.pub;
  if (!pub || pub.phase === 'lobby') return;
  const me = P(app.me.key);
  const over = pub.phase === 'over';
  const tp = P(pub.turn);
  setHtml($('#phaseTitle'), esc(over ? t('now_over') : myTurn() ? t('turnYou') : t('turnOf', { name: rawName(tp) })));
  setHtml($('#phaseSub'), esc(t('goalSub', { n: goal(), d: pub.deck })));
  const strip = $('#turnStrip');
  if (over || !tp) strip.hidden = true;
  else {
    strip.hidden = false;
    const next = pub.order[(pub.order.indexOf(pub.turn) + 1) % pub.order.length];
    strip.className = 'sh-turn-strip' + (myTurn() ? ' mine' : '');
    strip.style.setProperty('--tc', tp.color);
    setHtml(strip, myTurn()
      ? `<span>🔔 ${esc(t('turnYou'))}</span>`
      : `<span class="tw">${av(tp, 'xs')}<b>${esc(t('turnOf', { name: rawName(tp) }))}</b></span><span class="tn">${next === app.me.key ? `⚡ ${esc(t('turnNextYou'))}` : esc(t('turnNext', { name: nm(next) }))}</span>`);
  }
  document.body.classList.toggle('sh-my-turn', canPlay());
  const [nt, urgent] = nowText(pub);
  const nl = $('#nowLine');
  setHtml(nl, esc(nt));
  nl.classList.toggle('idle', !urgent);
  const opps = pub.order.filter((id) => id !== app.me.key).map(P).filter(Boolean);
  renderOpps(opps, pub);
  $('#opps').classList.toggle('many', opps.length > 8);
  $('#deckCount').textContent = pub.deck;
  setHtml($('#discPile'), `${pub.discardTop ? cardHtml(pub.discardTop, { mini: true }) : '<div class="card slot"></div>'}<small>${esc(t('discardPile'))}</small>`);
  setHtml($('#mine'), me && !me.spectator ? mineHtml(me) : `<p class="empty-note pp-tape">${esc(t('watching'))}</p>`);
  const logBox = placeLog();
  setHtml(logBox, app.lines.map((l) => `<p>${esc(l)}</p>`).join(''));
  const showRes = over && app.resultsFor === pub.round;
  $('#game').hidden = showRes;
  $('#nowLine').hidden = showRes;
  $('#results').hidden = !showRes;
  $('#dock').hidden = showRes || !me || me.spectator;
  renderHand();
  const ttl = `${myTurn() && pub.phase === 'play' ? '● ' : ''}${t('gameName')}`;
  if (document.title !== ttl) document.title = ttl;
  timerTick();
}

function renderHand() {
  const pub = app.pub;
  if (!pub) return;
  const ok = canPlay();
  const hand = $('#hand');
  const ids = app.hand.map((c) => c.id);
  const html = app.hand.map((c, i) => `<div class="hc" data-id="${c.id}" style="--hz:${i}">${cardHtml(c.k, { id: c.id, cls: ok ? 'can' : '' })}</div>`).join('') || `<p class="empty-note">${esc(t('noHand'))}</p>`;
  const changed = setHtml(hand, html);
  hand.classList.toggle('idle', !ok);
  $('#endBtn').hidden = !ok;
  $('#endBtn').textContent = t('endTurn');
  setHtml($('#dockInfo'), ok ? `<b>${PLAYS - pub.plays}</b> ${esc(t('playsLeft', { n: PLAYS - pub.plays }).replace(/^\d+\s*/, ''))} · ${esc(t('handCount', { n: app.hand.length }))}${app.hand.length > HAND_MAX ? ` <span class="warn">(${esc(t('handMax', { n: HAND_MAX }))})</span>` : ''}` : esc(t('handCount', { n: app.hand.length })));
  if (changed) layoutFan();
  const seen = app.seenHand;
  app.seenHand = new Set(ids);
  if (!seen || !changed || lowFx()) return;
  const deck = $('#deckPile').getBoundingClientRect();
  let k = 0;
  for (const id of ids) {
    if (seen.has(id)) continue;
    const slot = hand.querySelector(`.hc[data-id="${id}"] .card`);
    if (!slot) continue;
    const r = slot.getBoundingClientRect();
    const dx = deck.left + deck.width / 2 - (r.left + r.width / 2);
    const dy = deck.top + deck.height / 2 - (r.top + r.height / 2);
    slot.animate([{ transform: `translate(${dx}px, ${dy}px) rotate(-18deg) scale(.55)`, opacity: 0.2 }, { transform: 'translate(0,0) rotate(3deg) scale(1.04)', opacity: 1, offset: 0.8 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: k * 90, easing: 'cubic-bezier(.2,.8,.2,1.1)', fill: 'backwards' });
    if (k === 0) setTimeout(() => sfx.deal(), 40);
    k++;
  }
}

function placeLog() {
  let box = $('.log-slip');
  if (!box) { box = document.createElement('div'); box.className = 'log-slip'; }
  const home = isDesk() ? $('#logSlot') : $('.piles');
  if (box.parentElement !== home) home.appendChild(box);
  return box;
}
mountChat($('#tblChat'));
onFormFactor(() => { placeLog(); if (app.pub && app.pub.phase !== 'lobby') { renderTable(); layoutFan(); } });

function fullCard(el) {
  const k = el?.dataset.k;
  if (!k) return null;
  const d = document.createElement('div');
  d.innerHTML = cardHtml(k);
  return d.firstElementChild;
}
function peekCard(el) {
  const c = fullCard(el);
  if (c) openPeek(c, { natural: true, cls: 'dr-peek', width: Math.min(300, innerWidth * 0.78) });
}
bindPeek(document.body, '.card[data-k]', { pick: fullCard, opts: () => ({ natural: true, cls: 'dr-peek', width: Math.min(300, innerWidth * 0.78) }) });

function layoutFan() {
  const hand = $('#hand');
  const hs = initHScroll(hand);
  const slots = [...hand.querySelectorAll('.hc')];
  const n = slots.length;
  if (!n) return;
  const mid = (n - 1) / 2;
  const w = slots[0].offsetWidth || 96;
  const h = slots[0].offsetHeight || 130;
  let spread = Math.min(4, 22 / Math.max(1, n));
  const room = hand.clientWidth - 28;
  let step = n > 1 ? Math.min(w - 6, (room - Math.sin(spread * mid * Math.PI / 180) * h * 2.6 - w) / (n - 1)) : 0;
  const scrolls = n > 1 && step < w * 0.68;
  if (scrolls) { step = w * 0.68; spread = 0.8; }
  hand.classList.toggle('scrolls', scrolls);
  slots.forEach((s, i) => {
    const d = i - mid;
    s.style.setProperty('--ml', i ? `${(step - w).toFixed(1)}px` : '0px');
    s.style.setProperty('--r', `${(d * spread).toFixed(2)}deg`);
    s.style.setProperty('--y', `${scrolls ? 0 : (Math.abs(d) * Math.abs(d) * 1.4 * spread / 5).toFixed(1)}px`);
  });
  hs?.update();
}
addEventListener('resize', () => { if (app.pub && app.pub.phase !== 'lobby') layoutFan(); });

let hurryUi = null;
function hurryTick() {
  const p = app.pub;
  if (!hurryUi) {
    const el = $('#timer');
    if (!el) return;
    hurryUi = initHurry({ mount: el.parentNode, before: el, onHurry: () => { if (isHost()) { app.host.act({ a: 'hurry' }); ui('tap'); } } });
  }
  const others = p?.stage === 'pay' ? Object.keys(p.pending?.debts || {}).filter((id) => id !== app.me.key) : [p?.turn].filter((id) => id && id !== app.me.key);
  const can = isHost() && p && p.phase === 'play' && !p.left && ['act', 'pay', 'discard'].includes(p.stage) && others.length > 0;
  if (!can) { hurryUi.update(null); return; }
  const who = others.map(nm).join(', ');
  hurryUi.update(`${p.turnId}:${p.stage}`, who);
}

function timerTick() {
  hurryTick();
  const p = app.pub;
  const el = $('#timer');
  if (!el) return;
  if (!p || p.phase !== 'play' || !p.left || !p.dur) { el.hidden = true; return; }
  const rem = Math.max(0, p.left - (performance.now() - app.recvAt));
  el.hidden = false;
  el.querySelector('b').textContent = Math.ceil(rem / 1000);
  el.querySelector('i').style.transform = `scaleX(${Math.min(1, rem / p.dur).toFixed(3)})`;
  el.classList.toggle('warn', rem < 8000);
}
setInterval(timerTick, 500);

function titleCard({ icon, title, sub = '', tone = '' }) {
  const el = $('#titleCard');
  el.className = 'pp-title ' + tone;
  el.innerHTML = `<div class="in"><div class="ic">${icon}</div><div class="tt">${esc(title)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`;
  void el.offsetWidth;
  el.classList.add('on');
  ui('reveal');
  clearTimeout(el._t);
  el.onclick = () => el.classList.remove('on');
  el._t = setTimeout(() => el.classList.remove('on'), tone === 'win' ? 1500 : 1300);
}

function turnSplash() {
  const el = $('#titleCard');
  const me = P(app.me.key);
  el.className = 'pp-title splash';
  el.style.setProperty('--tc', me?.color || '#2e86de');
  el.innerHTML = `<div class="in">${av(me, 'big')}<div class="tt">${esc(t('turnYou'))}</div><div class="ts">${esc(t('now_act', { n: PLAYS }))}</div></div>`;
  void el.offsetWidth;
  el.classList.add('on');
  sfx.turn();
  buzz([40, 40, 40]);
  clearTimeout(el._t);
  el.onclick = () => el.classList.remove('on');
  el._t = setTimeout(() => el.classList.remove('on'), 1100);
}

function clampRect(r) {
  const w = Math.max(20, r.width);
  const h = Math.max(20, r.height);
  const left = Math.max(-w / 2, Math.min(innerWidth - w / 2, r.left));
  const top = Math.max(-h / 2, Math.min(innerHeight - h / 2, r.top));
  return { left, top, width: w, height: h };
}
const rectOf = (el) => (el ? clampRect(el.getBoundingClientRect ? el.getBoundingClientRect() : el) : null);
function boardEl(pid) { return pid === app.me.key ? ($('#mine .myboard') || $('#hand')) : $(`#opps [data-pid="${CSS.escape(pid)}"]`); }
function groupEl(pid, g) { return pid === app.me.key ? $(`#mine .gcol[data-g="${g}"]`) : $(`#opps [data-pid="${CSS.escape(pid)}"] .pg[data-g="${g}"]`); }
function bankEl(pid) { return pid === app.me.key ? $('#myBank') : $(`#opps [data-pid="${CSS.escape(pid)}"] .env`); }
function srcOf(pid) {
  if (pid === app.me.key && app.playFrom && performance.now() - app.playFrom.at < 4000) { const r = app.playFrom.r; app.playFrom = null; return r; }
  return rectOf(boardEl(pid));
}

function fly(html, from, to, { delay = 0, dur = 380, rot = 0, cls = '', arc = 70 } = {}) {
  if (lowFx() || !from || !to) return;
  const el = document.createElement('div');
  el.className = 'flyer ' + cls;
  el.innerHTML = html;
  const fx = from.left + from.width / 2;
  const fy = from.top + from.height / 2;
  const dx = to.left + to.width / 2 - fx;
  const dy = to.top + to.height / 2 - fy;
  el.style.left = `${fx}px`;
  el.style.top = `${fy}px`;
  $('#fly').appendChild(el);
  const a = el.animate([
    { transform: 'translate(-50%,-50%) translate(0,0) scale(.7) rotate(0deg)', opacity: 0 },
    { transform: `translate(-50%,-50%) translate(${dx * 0.1}px,${dy * 0.1 - arc * 0.3}px) scale(1) rotate(${rot * 0.2}deg)`, opacity: 1, offset: 0.15 },
    { transform: `translate(-50%,-50%) translate(${dx * 0.5}px,${dy * 0.5 - arc}px) scale(1.05) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.55 },
    { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(.75) rotate(${rot}deg)`, opacity: 0.9 },
  ], { duration: dur, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
  a.onfinish = () => el.remove();
  setTimeout(() => el.remove(), delay + dur + 400);
}

function stamp(el, cls = 'stamp') {
  if (!el || reduced) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 600);
}

function sticker(text, el, cls = '') {
  if (!el || reduced) return;
  const r = rectOf(el);
  const s = document.createElement('div');
  s.className = 'pop-stk ' + cls;
  s.textContent = text;
  s.style.left = `${r.left + r.width / 2}px`;
  s.style.top = `${r.top + r.height / 2}px`;
  $('#fly').appendChild(s);
  setTimeout(() => s.remove(), 1300);
}

function burst(el) {
  if (!el) return;
  stamp(el, 'pulse');
  sticker(t('setDone'), el, 'set');
}

function tear(el) {
  if (!el || lowFx()) return;
  const r = rectOf(el);
  const d = document.createElement('div');
  d.className = 'tear';
  d.innerHTML = '<i></i><i></i>';
  d.style.left = `${r.left + r.width / 2}px`;
  d.style.top = `${r.top + Math.min(r.height / 2, 30)}px`;
  $('#fly').appendChild(d);
  setTimeout(() => d.remove(), 900);
}

function playEvents(evs) {
  if (!evs.length) return;
  let delay = 0;
  const me = app.me.key;
  let line = null;
  for (const e of evs) {
    const d = describe(e);
    if (d) {
      line = d[0];
      app.lines.push(d[0]);
      if (app.lines.length > 3) app.lines.shift();
      const involved = e.pid === me || e.to === me || e.from === me || e.with === me || (e.targets || []).includes(me);
      if (involved && e.pid !== me && !['place', 'bank', 'upgrade', 'move'].includes(e.k)) toast(d[0]);
    }
    const at = delay;
    const run = (f) => setTimeout(f, at);
    switch (e.k) {
      case 'turn':
        if (e.pid === me) run(() => turnSplash());
        else if (!lowFx()) { const to = rectOf(boardEl(e.pid)); const from = rectOf($('#deckPile')); for (let i = 0; i < Math.min(2, e.drew); i++) fly(cardBack('mini'), from, to, { delay: at + i * 90, dur: 360, rot: 12 }); }
        break;
      case 'place': {
        const from = srcOf(e.pid);
        run(() => { const to = groupEl(e.pid, e.g) || boardEl(e.pid); fly(cardHtml(e.card, { mini: true }), from, rectOf(to), { rot: -6 }); setTimeout(() => { stamp(to); sfx.place(); }, 340); });
        break;
      }
      case 'bank': {
        const from = srcOf(e.pid);
        run(() => { const to = bankEl(e.pid); fly(bankNote(e.v), from, rectOf(to), { rot: 10, arc: 40 }); setTimeout(() => { stamp(to); sfx.coin(); }, 340); });
        break;
      }
      case 'rent':
      case 'action':
      case 'payday': {
        const from = srcOf(e.pid);
        const k = e.k === 'payday' ? 'payday' : e.k === 'action' ? e.card : null;
        run(() => {
          const disc = $('#discPile');
          fly(k ? cardHtml(k) : `<div class="card t-rent mini"><div class="c-band">${esc(t('t_rent'))}</div><span class="c-ic">💰</span><b class="c-nm">${e.amount}M</b></div>`, from, rectOf(disc), { rot: 8, dur: 380, cls: 'big' });
          setTimeout(() => { stamp(disc); ui('stamp'); }, 360);
          if (d && d[1] && e.k !== 'action') sfx[d[1]]?.();
          if (e.k === 'action') sfx.deal();
          (e.targets || []).forEach((x) => setTimeout(() => stamp(boardEl(x), 'aim'), 460));
        });
        break;
      }
      case 'upgrade':
        run(() => { const to = groupEl(e.pid, e.g); fly(`<span class="up big">${actIcon(e.card)}</span>`, srcOf(e.pid), rectOf(to), { rot: -10 }); setTimeout(() => { stamp(to); sfx.place(); }, 400); });
        break;
      case 'veto':
        run(() => { sticker(`✋ ${actName('veto')}!`, boardEl(e.pid), 'veto'); sfx.veto(); stamp(boardEl(e.pid), 'shake'); });
        break;
      case 'blocked':
        run(() => sfx.veto());
        break;
      case 'paid': {
        const n = Math.max(1, Math.min(5, (e.cards || []).length));
        run(() => {
          const from = rectOf(bankEl(e.pid) || boardEl(e.pid));
          const to = rectOf(bankEl(e.to) || boardEl(e.to));
          (e.cards || ['m1']).slice(0, n).forEach((k, i) => { const v = cardInfo(k).v || 1; fly(cardInfo(k).type === 'money' || cardInfo(k).type === 'action' || cardInfo(k).type === 'rent' ? bankNote(v) : cardHtml(k, { mini: true }), from, to, { delay: i * 110, dur: 460, rot: (i % 2 ? 1 : -1) * 18, arc: 50 }); });
          sfx.rent();
          setTimeout(() => stamp(bankEl(e.to)), 460 + n * 110);
        });
        delay += n * 80;
        break;
      }
      case 'took':
        run(() => {
          const vb = boardEl(e.from);
          stamp(vb, 'yank');
          tear(vb);
          const to = groupEl(e.pid, e.g) || boardEl(e.pid);
          fly(cardHtml(e.card, { mini: true }), rectOf(vb), rectOf(to), { rot: 25, dur: 520, arc: 90, cls: 'stolen' });
          sfx.steal();
          setTimeout(() => stamp(to), 520);
        });
        delay += 200;
        break;
      case 'swapped':
        run(() => {
          const a = boardEl(e.pid);
          const b = boardEl(e.with);
          tear(a); tear(b);
          fly(cardHtml(e.take, { mini: true }), rectOf(b), rectOf(a), { rot: -20, dur: 520, cls: 'stolen' });
          fly(cardHtml(e.give, { mini: true }), rectOf(a), rectOf(b), { rot: 20, dur: 520, arc: -60 });
          sfx.steal();
        });
        delay += 200;
        break;
      case 'takeover':
        run(() => {
          titleCard({ icon: '🏴', title: t('tc_takeover'), sub: t('l_takeover', { a: nm(e.pid), b: nm(e.from), g: gName(e.g) }), tone: 'danger' });
          const vb = boardEl(e.from);
          stamp(vb, 'yank');
          tear(vb);
          const to = groupEl(e.pid, e.g) || boardEl(e.pid);
          for (let i = 0; i < Math.min(3, e.n || 3); i++) fly(cardHtml(`p:${e.g}:${i % G[e.g].size}`, { mini: true }), rectOf(vb), rectOf(to), { delay: i * 120, rot: 20 + i * 6, dur: 560, cls: 'stolen' });
          sfx.steal();
        });
        delay += 300;
        break;
      case 'reshuffle':
        run(() => { stamp($('#deckPile'), 'shuffle'); sfx.deal(); });
        break;
      default:
        if (d && d[1] && sfx[d[1]]) run(() => sfx[d[1]]());
    }
    delay += 140;
    if (delay > 1400) delay = 1400;
  }
  if (line) setHtml($('.log-slip'), app.lines.map((l) => `<p>${esc(l)}</p>`).join(''));
}

function pickList(title, items, cb, { sub = '' } = {}) {
  const card = modal(`<h2>${esc(title)}</h2>${sub ? `<p class="muted">${esc(sub)}</p>` : ''}<div class="pick-list">${items.map((it, i) => `<button class="pick ${it.disabled ? 'off' : ''}" data-i="${i}" ${it.disabled ? 'disabled' : ''}>${it.html}</button>`).join('')}</div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('cancel'))}</button></div>`, { wide: items.length > 4 });
  card.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const it = items[Number(b.dataset.i)]; closeModal(); ui('tap'); cb(it.v); }));
}

function targetTile(p, noteText) {
  return `<span class="tgt-board" style="--c:${esc(p.color)}"><i class="pin"></i>${av(p, 'sm')}<span class="tgt-t"><b>${esc(rawName(p))}</b><small>${esc(noteText)}</small><span class="ob-groups">${groupPips(p)}</span></span><span class="xh">🎯</span></span>`;
}

function pickTarget(title, cb, filter = () => true, noteFn = (p) => t('targetNote', { m: p.worth, s: p.sets.length })) {
  const others = app.pub.order.filter((id) => id !== app.me.key).map(P).filter(Boolean);
  const items = others.map((p) => ({ v: p.id, html: targetTile(p, noteFn(p)), disabled: !filter(p) }));
  if (!items.some((x) => !x.disabled)) { toast(t('nobody')); sfx.bad(); return; }
  items.sort((a, b) => a.disabled - b.disabled);
  pickList(title, items, cb);
}

function pickCity(pid, title, cb) {
  const p = P(pid);
  const locked = lockedIds(p);
  const items = p.table.map((e) => ({ v: e.id, disabled: locked.has(e.id), html: `${cardHtml(e.k, { mini: true })}<small>${esc(locked.has(e.id) ? t('inSet') : gName(e.g))}</small>` }));
  pickList(title, items, cb);
}

function cardMenu(id, slotEl) {
  const pub = app.pub;
  const c = app.hand.find((x) => x.id === id);
  if (!c) return;
  const me = P(app.me.key);
  const i = cardInfo(c.k);
  const opts = [];
  const left = PLAYS - pub.plays;
  const go = (fn) => () => { if (slotEl?.isConnected) app.playFrom = { r: rectOf(slotEl), at: performance.now() }; fn(); };
  const cnt = (g) => ({ a: Math.min(gCount(me, g) + 1, G[g].size), b: G[g].size });
  if (i.type === 'prop') opts.push({ label: t('o_place', { g: gName(i.g), ...cnt(i.g) }), run: go(() => act('play', { id, g: i.g })) });
  if (i.type === 'wild') for (const g of i.gs) if (!i.any || gCount(me, g)) opts.push({ label: t('o_placeAs', { g: gName(g), ...cnt(g) }), run: go(() => act('play', { id, g })) });
  if (i.type === 'wild' && i.any && !opts.length) for (const g of GROUPS) opts.push({ label: t('o_placeAs', { g: gName(g.id), ...cnt(g.id) }), run: go(() => act('play', { id, g: g.id })) });
  if (i.type === 'rent') {
    const dbl = app.hand.find((x) => x.k === 'double');
    for (const g of i.gs) {
      const r = rentFor(me, g);
      if (!r) continue;
      const fire = (double) => (i.any ? pickTarget(t('whoPays', { m: r * (double ? 2 : 1) }), (tg) => go(() => act('play', { id, g, target: tg, double }))()) : go(() => act('play', { id, g, double }))());
      opts.push({ label: t('o_rent', { g: gName(g), m: r, who: t(i.any ? 'o_rentOne' : 'o_rentAll') }), run: () => fire(undefined) });
      if (dbl && left >= 2) opts.push({ label: t('o_rentDouble', { g: gName(g), m: r * 2 }), run: () => fire(dbl.id) });
    }
    if (!opts.length) opts.push({ label: t('o_noRent'), disabled: true });
  }
  if (i.type === 'action') {
    switch (c.k) {
      case 'payday': opts.push({ label: t('o_payday'), run: go(() => act('play', { id })) }); break;
      case 'house': opts.push({ label: t('o_house'), run: go(() => act('play', { id })) }); break;
      case 'debt': opts.push({ label: t('o_debt'), run: () => pickTarget(t('whoPays5'), (tg) => go(() => act('play', { id, target: tg }))()) }); break;
      case 'swipe': opts.push({ label: t('o_swipe'), run: () => pickTarget(t('swipeWho'), (tg) => pickCity(tg, t('whichCity'), (take) => go(() => act('play', { id, target: tg, take }))()), (p) => p.table.some((e) => !lockedIds(p).has(e.id))) }); break;
      case 'swap': opts.push({
        label: t('o_swap'), run: () => {
          const mineFree = me.table.filter((e) => !lockedIds(me).has(e.id));
          if (!mineFree.length) { toast(t('needLoose')); sfx.bad(); return; }
          pickTarget(t('swapWho'), (tg) => pickCity(tg, t('theirCity'), (take) => pickCity(app.me.key, t('yourCity'), (give) => go(() => act('play', { id, target: tg, take, give }))())), (p) => p.table.some((e) => !lockedIds(p).has(e.id)));
        },
      }); break;
      case 'takeover': opts.push({
        label: t('o_takeover'), run: () => pickTarget(t('takeWho'), (tg) => {
          const p = P(tg);
          pickList(t('whichSet'), p.sets.map((g) => ({ v: g, html: `<span class="sw" style="--g:${G[g].color}"></span><span class="tgt-t"><b>${esc(gName(g))}</b><small>${esc(t('rentTag', { n: rentFor(p, g) }))}</small></span>` })), (g) => go(() => act('play', { id, target: tg, g }))());
        }, (p) => p.sets.length > 0, (p) => t('targetSets', { s: p.sets.length })),
      }); break;
      case 'sky':
      case 'term': {
        const ok = me.sets.filter((g) => !G[g].noUp && (c.k === 'sky' ? me.ups[g]?.sky == null : me.ups[g]?.sky != null && me.ups[g]?.term == null));
        for (const g of ok) opts.push({ label: t('o_build', { i: actIcon(c.k), g: gName(g), n: c.k === 'sky' ? 3 : 4 }), run: go(() => act('play', { id, g })) });
        if (!ok.length) opts.push({ label: t(c.k === 'sky' ? 'o_needSet' : 'o_needSky'), disabled: true });
        break;
      }
      case 'veto': opts.push({ label: t('o_veto'), disabled: true }); break;
      case 'double': opts.push({ label: t('o_double'), disabled: true }); break;
      default: break;
    }
  }
  if (i.type !== 'prop' && i.type !== 'wild') opts.push({ label: t('o_bank', { m: i.v }), run: go(() => act('play', { id, as: 'bank' })), bank: true });
  const card = modal(`<div class="menu-card">${cardHtml(c.k, { cls: 'hero' })}</div><div class="menu-opts">${opts.map((o, n) => `<button class="pp-btn wide ${o.disabled ? 'ghost' : o.bank ? 'ghost bankbtn' : n === 0 ? 'primary' : ''}" data-o="${n}" ${o.disabled ? 'disabled' : ''}>${esc(o.label)}</button>`).join('')}<button class="pp-btn ghost wide" data-close>${esc(t('cancel'))}</button></div>`, { tag: 'card:' + id });
  card.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { const o = opts[Number(b.dataset.o)]; closeModal(); ui('tap'); o.run(); }));
}

function boardSheet(pid) {
  const p = P(pid);
  if (!p) return;
  const notes = p.bank.map((b) => cardInfo(b.k).v + 'M').join(' · ');
  const safety = GROUPS.filter((g) => gCount(p, g.id)).map((g) => `<li><span class="sw" style="--g:${g.color}"></span>${esc(gName(g.id))}: ${esc(gComplete(p, g.id) ? t('safeSet') : t('looseSet'))}</li>`).join('');
  modal(`<div class="bs-head">${av(p)}<div><h2>${esc(rawName(p))}</h2><p class="muted">★ ${esc(t('setsOf', { n: p.sets.length, g: goal() }))} · ✉ ${p.worth}M · 🂠 ${p.hand}</p></div></div>
    <div class="myboard sheetboard"><div class="mb-body"><div class="cols">${colsHtml(p) || `<p class="empty-note">${esc(t('noCities'))}</p>`}</div>${envelopeHtml(p)}</div></div>
    ${notes ? `<p class="muted">${esc(t('bank'))}: ${esc(notes)}</p>` : ''}
    ${safety ? `<ul class="safety">${safety}</ul>` : ''}
    <div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`, { wide: true });
}

function stagePrompts() {
  const pub = app.pub;
  const pd = pub.pending;
  const tag = modalTag();
  if (pub.phase !== 'play') { if (tag && /^(react|pay|discard)/.test(tag)) closeModal(); return; }
  const me = app.me.key;
  if (pub.stage === 'react' && pd) {
    const vetoes = app.hand.filter((c) => c.k === 'veto').length;
    const imTarget = pd.targets.includes(me) && pd.chain[me] % 2 === 0;
    const counters = pd.by === me ? pd.targets.filter((x) => pd.chain[x] % 2 === 1) : [];
    const key = `react:${pub.turnId}`;
    if (tag === key) return;
    if (imTarget) {
      const who = nm(pd.by);
      const what = pd.a === 'rent' ? t('w_rent', { name: who, m: pd.amount }) : pd.a === 'charge' ? t('w_charge', { name: who, m: pd.amount }) : pd.a === 'swipe' ? t('w_swipe', { name: who, c: cardName(pd.take) }) : pd.a === 'swap' ? t('w_swap', { name: who, c: cardName(pd.take), g: cardName(pd.give) }) : t('w_takeover', { name: who, s: gName(pd.g) });
      const shown = pd.a === 'swipe' || pd.a === 'swap' ? cardHtml(pd.take, { mini: true }) : pd.k ? cardHtml(pd.k, { mini: true }) : '';
      const card = modal(`<div class="alert-head"><span class="alert-ic">🎯</span><h2>${esc(pd.chain[me] ? t('vetoedBack') : t('incoming'))}</h2></div><div class="alert-body">${shown}<p>${esc(what)}</p></div><div class="menu-opts">${vetoes ? `<button class="pp-btn primary wide big" data-veto>${esc(t('vetoIt', { n: vetoes }))}</button>` : `<p class="muted">${esc(t('noVeto'))}</p>`}<button class="pp-btn ghost wide" data-close>${esc(t('letIt'))}</button></div>`, { tag: key });
      card.querySelector('[data-veto]')?.addEventListener('click', () => { closeModal(); sfx.veto(); act('veto'); });
      buzz(vetoes ? [60, 40, 60] : 40);
      return;
    }
    if (counters.length && vetoes) {
      const card = modal(`<div class="alert-head"><span class="alert-ic">✋</span><h2>${esc(t('vetoed'))}</h2></div><p>${esc(t('vetoedBy', { names: counters.map(nm).join(', ') }))}</p><div class="menu-opts">${counters.map((x) => `<button class="pp-btn primary wide" data-for="${esc(x)}">${esc(t('vetoFor', { name: nm(x) }))}</button>`).join('')}<button class="pp-btn ghost wide" data-close>${esc(t('accept'))}</button></div>`, { tag: key });
      card.querySelectorAll('[data-for]').forEach((b) => b.addEventListener('click', () => { closeModal(); sfx.veto(); act('veto', { for: b.dataset.for }); }));
      return;
    }
    if (tag?.startsWith('react:')) closeModal();
    return;
  }
  if (tag?.startsWith('react:')) closeModal();
  if (pub.stage === 'pay' && pd?.debts?.[me] != null) {
    if (modalTag() === 'pay') return;
    payModal(pd.debts[me], pd.by);
    return;
  }
  if (modalTag() === 'pay') closeModal();
  if (pub.stage === 'discard' && pub.turn === me) {
    if (modalTag() === 'discard') return;
    discardModal(app.hand.length - HAND_MAX);
    return;
  }
  if (modalTag() === 'discard') closeModal();
}

function payModal(owed, to) {
  const me = P(app.me.key);
  const items = [
    ...me.bank.map((b) => ({ id: b.id, k: b.k, v: cardInfo(b.k).v, where: t('bank') })),
    ...me.table.filter((e) => cardInfo(e.k).v > 0).map((e) => ({ id: e.id, k: e.k, v: cardInfo(e.k).v, where: gName(e.g) })),
    ...Object.values(me.ups).flatMap((u) => [['sky', u.sky], ['term', u.term]].filter((x) => x[1] != null)).map(([k, id]) => ({ id, k, v: cardInfo(k).v, where: t('payUp') })),
  ];
  const sel = new Set();
  const bankItems = items.filter((x) => x.where === t('bank'));
  const cover = bestCover(bankItems.map((x) => x.v), owed);
  if (cover) cover.forEach((i) => sel.add(bankItems[i].id));
  else for (const it of bankItems) sel.add(it.id);
  const total = items.reduce((a, x) => a + x.v, 0);
  const card = modal(`<div class="alert-head"><span class="alert-ic">✉</span><h2>${esc(t('payTitle', { name: nm(to), m: owed }))}</h2></div><p class="muted">${esc(t('payHint'))}</p><div class="pay-list">${items.map((it) => `<button class="pay-item" data-id="${it.id}">${cardInfo(it.k).type === 'money' ? bankNote(it.v, 'pay') : cardHtml(it.k, { mini: true })}<small>${esc(it.where)}</small></button>`).join('')}</div><div class="pay-foot"><span id="paySum" class="muted"></span><button class="pp-btn primary" id="payGo">${esc(t('payGo'))}</button></div>`, { tag: 'pay', lock: true, wide: true });
  const upd = () => {
    let s2 = 0;
    card.querySelectorAll('.pay-item').forEach((b) => { const on = sel.has(Number(b.dataset.id)); b.classList.toggle('on', on); if (on) s2 += items.find((x) => x.id === Number(b.dataset.id)).v; });
    card.querySelector('#paySum').textContent = t('paySel', { a: s2, b: owed });
    card.querySelector('#payGo').disabled = !(s2 >= owed || s2 >= total);
  };
  card.querySelectorAll('.pay-item').forEach((b) => b.addEventListener('click', () => { const id = Number(b.dataset.id); if (sel.has(id)) sel.delete(id); else sel.add(id); ui('tap'); upd(); }));
  card.querySelector('#payGo').addEventListener('click', () => { closeModal(); act('pay', { ids: [...sel] }); });
  upd();
}

function discardModal(n) {
  const sel = new Set();
  const card = modal(`<h2>${esc(t('discTitle'))}</h2><p class="muted">${esc(t('discHint', { max: HAND_MAX, n }))}</p><div class="pay-list">${app.hand.map((c) => `<button class="pay-item" data-id="${c.id}">${cardHtml(c.k, { mini: true })}</button>`).join('')}</div><div class="pay-foot"><span></span><button class="pp-btn primary" id="discGo" disabled>${esc(t('discGo'))}</button></div>`, { tag: 'discard', lock: true, wide: true });
  const upd = () => { card.querySelectorAll('.pay-item').forEach((b) => b.classList.toggle('on', sel.has(Number(b.dataset.id)))); card.querySelector('#discGo').disabled = sel.size !== n; };
  card.querySelectorAll('.pay-item').forEach((b) => b.addEventListener('click', () => { const id = Number(b.dataset.id); if (sel.has(id)) sel.delete(id); else if (sel.size < n) sel.add(id); ui('tap'); upd(); }));
  card.querySelector('#discGo').addEventListener('click', () => { closeModal(); act('discard', { ids: [...sel] }); });
}

function ranking() {
  const pub = app.pub;
  return pub.order.map(P).filter(Boolean).sort((a, b) => (b.id === pub.winner) - (a.id === pub.winner) || b.sets.length - a.sets.length || b.worth - a.worth);
}

function renderResults() {
  const pub = app.pub;
  if (!pub || pub.phase !== 'over') return;
  if (modalTag() !== null && modalTag() !== 'menu') closeModal();
  app.resultsFor = pub.round;
  const w = P(pub.winner);
  const rk = ranking();
  const pod = [rk[1], rk[0], rk[2]];
  const places = [2, 1, 3];
  setHtml($('#results'), `
    <div class="pp-podium">${pod.map((p, i) => (p ? `<div class="pd p${places[i]}">${places[i] === 1 ? '<span class="crown">👑</span>' : ''}${av(p)}<span class="nm">${esc(rawName(p))}</span><div class="blk">${places[i]}</div></div>` : '')).join('')}</div>
    <div class="sh-hero"><div class="hero-ic">🏆</div><h2>${esc(pub.winner === app.me.key ? t('tc_winYou') : t('tc_win', { name: rawName(w) }))}</h2>
      <p>${esc(t('winsWith'))} ${w ? w.sets.map((g) => `<span class="set-stk" style="--g:${G[g].color}">${esc(gName(g))}</span>`).join(' ') : ''}</p></div>
    <div class="pp-card res-list"><h3>${esc(t('ptsTitle'))}</h3>
      <div class="res-row hd"><span></span><span></span><span>${esc(t('colSets'))}</span><span>${esc(t('colBank'))}</span><span>${esc(t('colWins'))}</span></div>
      ${rk.map((p, i) => `<div class="res-row ${p.id === pub.winner ? 'win' : ''} ${p.id === app.me.key ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="who">${av(p, 'xs')}<b>${esc(rawName(p))}</b></span><span>★ ${p.sets.length}</span><span>${p.worth}M</span><span>🏆 ${p.wins}</span></div>`).join('')}
    </div>
    <div class="sh-actions">${isHost() ? `<button class="pp-btn big primary" data-action="again">${esc(t('again'))}</button><button class="pp-btn big ghost" data-action="tolobby">${esc(t('toLobby'))}</button>` : `<p class="muted">${esc(t('waitNext'))}</p>`}</div>`);
  renderTable();
  window.scrollTo({ top: 0 });
}

function openBoard() {
  if (!app.pub || app.pub.phase === 'lobby') return;
  const rk = ranking();
  modal(`<h2>${esc(t('boardTitle'))}</h2><div class="res-list"><div class="res-row hd"><span></span><span></span><span>${esc(t('colSets'))}</span><span>${esc(t('colBank'))}</span><span>${esc(t('colWins'))}</span></div>${rk.map((p, i) => `<div class="res-row ${p.id === app.me.key ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="who">${av(p, 'xs')}<b>${esc(rawName(p))}</b></span><span>★ ${p.sets.length}/${goal()}</span><span>${p.worth}M</span><span>🏆 ${p.wins}</span></div>`).join('')}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`, { tag: 'board' });
}

function rules() {
  modal(`<h2>❓ ${esc(t('rules'))}</h2><div class="rules">${RULES[getLang()]({ goal: app.pub ? goal() : 3, plays: PLAYS, hand: HAND_MAX })}</div><div class="rules-cards">${['p:se:2', 'm2', 'r:si:se', 'debt', 'veto'].map((k) => cardHtml(k)).join('')}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('ok'))}</button></div>`, { wide: true, tag: 'rules' });
}

function credits() {
  modal(`<h2>${esc(t('credits'))}</h2><p>${esc(t('creditsBody'))}</p><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('ok'))}</button></div>`, { tag: 'credits' });
}

function openMenu() {
  const q = qualityMode();
  const pub = app.pub;
  const others = isHost() && pub ? pub.players.filter((p) => p.id !== app.me.key) : [];
  const card = modal(`<h2>☰ ${esc(t('menu'))}</h2>
    <div class="sh-set">
      <div class="sh-setrow"><span>${esc(t('lang'))}</span><button class="pp-btn small ghost" data-m="lang">${getLang() === 'zh' ? 'English' : '中文'}</button></div>
      <div class="sh-setrow"><span>${esc(t('sound'))}</span><input type="range" min="0" max="100" value="${Math.round(getSfxVolume() * 100)}" id="sVol" class="vol"></div>
      <div class="sh-setrow"><span>${esc(t('music'))}<small>${esc(t('musicNone'))}</small></span><button class="sh-tog ro" aria-disabled="true"></button></div>
      <div><div class="sh-setrow" style="margin-bottom:6px"><span>${esc(t('quality'))}</span></div><div class="sh-seg">${['auto', 'low', 'med', 'high'].map((m) => `<button data-q="${m}" class="${q === m ? 'on' : ''}">${esc(t('q_' + m))}</button>`).join('')}</div></div>
    </div>
    ${isHost() && pub && pub.phase !== 'lobby' ? `<h3 class="set-h">${esc(t('hostTools'))}</h3><div class="menu-opts"><button class="pp-btn ghost wide" data-m="lobby">${esc(t('backLobby'))}</button></div><div class="kick-list">${others.map((p) => `<div class="kick-row">${av(p, 'xs')}<span>${esc(rawName(p))}${p.on || p.bot ? '' : ` <small class="muted">(${esc(t('offline'))})</small>`}</span><button class="pp-btn small ghost" data-kick="${esc(p.id)}">${esc(t('remove'))}</button></div>`).join('') || `<p class="muted">${esc(t('nobodyElse'))}</p>`}</div>` : ''}
    <div class="sh-actions"><button class="pp-btn ghost" data-m="rules">${esc(t('rules'))}</button><button class="pp-btn danger" data-m="leave">${esc(t('leave'))}</button><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`, { tag: 'menu' });
  card.querySelector('#sVol').addEventListener('input', (e) => setSfxVolume(e.target.value / 100));
  card.querySelector('#sVol').addEventListener('change', () => sfx.coin());
}

function confirmLeave() {
  modal(`<h2>${esc(t('leaveQ'))}</h2><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('no'))}</button><button class="pp-btn danger" data-m="leaveyes">${esc(t('yes'))}</button></div>`);
}

function reactMenu() {
  const card = modal(`<h2>${esc(t('react'))}</h2><div class="react-row">${['😂', '😱', '🤑', '😤', '🙏', '🔥', '👏', '💀'].map((e) => `<button class="sh-icon" data-react="${e}">${e}</button>`).join('')}</div><div class="sh-row"><input id="chatIn" class="pp-input grow" maxlength="140" placeholder="${esc(t('chatPh'))}"><button class="pp-btn primary" id="chatGo">${esc(t('send'))}</button></div>`, { tag: 'react' });
  const go = () => { const v = card.querySelector('#chatIn').value.trim(); if (v) send({ t: 'chat', text: v }); closeModal(); };
  card.querySelector('#chatGo').addEventListener('click', go);
  card.querySelector('#chatIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
}

async function share() {
  const url = inviteUrl();
  if (navigator.share) { try { await navigator.share({ title: t('gameName'), text: `${t('inviteMsg')} ${app.code}`, url }); return; } catch { /* cancelled */ } }
  copyLink();
}
async function copyLink() {
  try { await navigator.clipboard.writeText(inviteUrl()); toast(t('copied')); } catch { toast(inviteUrl()); }
}

document.addEventListener('click', (e) => {
  unlockAudio();
  const b = e.target.closest('[data-action], [data-emoji], [data-col], [data-kick], [data-react], [data-preset], [data-set], [data-m], [data-q]');
  if (b?.dataset.emoji) { app.me.emoji = b.dataset.emoji; saveMe(); renderHome(); ui('tap'); return; }
  if (b?.dataset.col) { app.me.color = b.dataset.col; saveMe(); renderHome(); ui('tap'); return; }
  if (b?.dataset.kick) { if (isHost()) { app.host.act({ a: 'kick', pid: b.dataset.kick }); if (modalTag() === 'menu') closeModal(); } return; }
  if (b?.dataset.preset) { if (isHost()) { const pr = PRESETS.find((x) => x.id === b.dataset.preset); app.host.act({ a: 'settings', patch: pr.patch }); ui('stamp'); } return; }
  if (b?.dataset.set) { changeSetting(b); return; }
  if (b?.dataset.q) { setQualityMode(b.dataset.q); b.parentElement.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b)); return; }
  if (b?.dataset.react) { send({ t: 'react', e: b.dataset.react }); if (!isHost()) onFx({ k: 'react', from: app.me.key, e: b.dataset.react }); closeModal(); return; }
  if (b?.dataset.m) {
    switch (b.dataset.m) {
      case 'copy': copyLink(); return;
      case 'share': share(); return;
      case 'lang': toggleLang(); return;
      case 'rules': rules(); return;
      case 'leave': confirmLeave(); return;
      case 'leaveyes': closeModal(); leaveRoom(false); return;
      case 'lobby': closeModal(); app.host?.act({ a: 'lobby' }); return;
      default: return;
    }
  }
  const a = b?.dataset.action;
  if (a) {
    switch (a) {
      case 'create': if (needName()) beginHost(null); return;
      case 'join': {
        if (app.role || !needName()) return;
        const code = $('#codeIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        if (code.length !== 5) { toast(t('codeLen')); return; }
        beginJoin(code);
        return;
      }
      case 'avatar': $('#avPick').hidden = !$('#avPick').hidden; ui('tap'); return;
      case 'randname': app.me.name = randName(); $('#nameIn').value = app.me.name; saveMe(); ui('scribble'); return;
      case 'lang': toggleLang(); return;
      case 'resume': { const s = savedHost(); if (s) beginHost(s); return; }
      case 'forget': clearSavedHost(); renderHome(); return;
      case 'leave': confirmLeave(); return;
      case 'rules': rules(); return;
      case 'credits': credits(); return;
      case 'menu': openMenu(); return;
      case 'board': openBoard(); return;
      case 'invite': openInvite(); return;
      case 'custom': openCustom(); return;
      case 'togglecode': app.codeShown = !app.codeShown; if (app.pub) renderLobby(); return;
      case 'addbot': app.host?.act({ a: 'bot' }); ui('pop'); return;
      case 'start': app.host?.act({ a: 'start' }); return;
      case 'tolobby': app.host?.act({ a: 'lobby' }); return;
      case 'again': app.resultsFor = 0; app.host?.act({ a: 'again' }); return;
      case 'reactmenu': reactMenu(); return;
      case 'end': if (myTurn()) { act('end'); ui('tap'); } return;
      default: return;
    }
  }
  const opp = e.target.closest('.oboard');
  if (opp) { boardSheet(opp.dataset.pid); return; }
  const hc = e.target.closest('#hand .hc');
  if (hc) {
    if (!canPlay()) { peekCard(hc.querySelector('.card')); return; }
    ui('tap');
    cardMenu(Number(hc.dataset.id), hc.querySelector('.card'));
    return;
  }
  const mv = e.target.closest('#mine .card.movable');
  if (mv && canPlay()) {
    const i = cardInfo(mv.dataset.k);
    pickList(t('moveTo'), i.gs.map((g) => ({ v: g, html: `<span class="sw" style="--g:${G[g].color}"></span><b>${esc(gName(g))}</b>` })), (g) => act('move', { id: Number(mv.dataset.cid), g }));
  }
});

$('#nameIn').addEventListener('change', saveMe);
$('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('[data-action="join"]').click(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.pub && app.pub.phase !== 'lobby') renderTable(); });

onLang(() => {
  applyStatic();
  renderHome();
  $$('[id]').forEach((el) => { el._h = null; });
  $$('.log-slip').forEach((el) => { el._h = null; });
  if (app.pub) {
    if (app.pub.log) app.lines = app.pub.log.map(describe).filter(Boolean).slice(-3).map((d) => d[0]);
    if (app.pub.phase === 'lobby') renderLobby(); else { renderTable(); if (app.resultsFor) renderResults(); }
  }
  const reopen = { menu: openMenu, rules, board: openBoard, custom: openCustom, invite: openInvite, credits }[modalTag()];
  if (reopen) reopen();
  else if (/^card:/.test(modalTag() || '')) cardMenu(Number(modalTag().slice(5)));
  else if (app.pub && /^(react:|pay$|discard$)/.test(modalTag() || '')) { closeModal(); stagePrompts(); }
});

if (window.ResizeObserver) new ResizeObserver(([e]) => document.documentElement.style.setProperty('--dock-h', Math.round(e.contentRect.height + 10) + 'px')).observe($('#dock'));
applyStatic();
renderHome();
initPwa({ toast: (m) => toast(m) });
hit('visit');
const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
if (roomParam && store('l', 'dr-me')?.name && !params.has('nojoin')) setTimeout(() => { if (!app.role) beginJoin(roomParam); }, 50);
window.__dr = app;

initFeedback({ game: 'deal-rush' });
initVoice({ talkSelector: '.vt', me: () => app.me.key, enabled: () => !!app.pub && !!(app.host || app.client), players: () => app.pub?.players || [], toast: (m) => toast(m) });
initQuality();
