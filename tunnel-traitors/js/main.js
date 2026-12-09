import { initVoice } from '../../shared/voice.js';
import { initQuality, qualityMode, setQualityMode } from '../../shared/perf.js';
import { initFeedback } from '../../shared/feedback.js';
import { initHurry } from '../../shared/hurry.js';
import { openPeek, bindPeek, peekOpen } from '../../shared/peek.js';
import { initHScroll } from '../../shared/hscroll.js';
import { initLobby } from '../../shared/lobby.js';
import { mountChat } from '../../shared/chat.js';
import { qrSvg } from '../../shared/qr.js';
import '../../shared/ff.js';
import { logo } from '../../shared/logos.js';
import { note, sheet, confetti, tilt, ui } from '../../shared/paper.js';
import { setLang, onLang, applyI18n, t as st } from '../../shared/i18n.js';
import { t, getLang, cardName, cardRule, roleName, roleDesc, packName, packDesc, toolName, quickLines, botLine, botName } from './strings.js';
import { joinHost, randomCode, RELAY_URL } from './net.js';
import { startHost, savedHost, clearSavedHost } from './host.js';
import * as R from './rules.js';
import { Board, tileSvg, actionArt } from './board.js';
import { sfx, unlockAudio, getSfxVolume, setSfxVolume, burst, center, floatText, shake, onSfx } from './fx.js';
import { setMood, kickMusic, getMusicVolume, setMusicVolume, duck } from './music.js';
import { initPwa, keepAwake } from './pwa.js';

const AVATARS = ['⛏️', '🧔', '👷', '👩‍🔧', '🧑‍🚒', '🤠', '🦫', '🐀', '🦡', '🐻', '🦉', '🐸', '👹', '🧌', '🧙', '🥷', '🕵️', '🤖', '👽', '💀', '🦝', '🐲', '🧛', '🧟'];
const COLORS = ['#ff8c42', '#ef476f', '#06d6a0', '#2e86de', '#8e6cff', '#ff5c8a', '#14b8a6', '#ffd166', '#f97316', '#e5e7eb'];
const PRESETS = [
  { id: 'quick', icon: '⚡', patch: { packs: [], rounds: 1, turnSecs: 20, traitors: 0, hand: 0 } },
  { id: 'classic', icon: '⛏️', patch: { packs: [], rounds: 3, turnSecs: 0, traitors: 0, hand: 0 } },
  { id: 'big', icon: '👥', patch: { packs: ['crews', 'tricks'], rounds: 3, turnSecs: 0, traitors: 0, hand: 0 } },
  { id: 'chaos', icon: '🧨', patch: { packs: R.PACKS.map((p) => p.id), rounds: 3, turnSecs: 0, traitors: 0, hand: 0 } },
];
const TURN_LIST = [0, 15, 20, 30, 45, 60, 90];
const TR_LIST = Array.from({ length: 13 }, (_, i) => i);
const HAND_LIST = [0, 3, 4, 5, 6, 7];
const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
const calm = () => document.body.classList.contains('q-low') || matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const saved = store('l', 'tt-me') || {};
  let key = store('s', 'tt-key');
  if (!key) { key = rid(); store('s', 'tt-key', key); }
  return {
    key,
    name: saved.name || '',
    avatar: saved.avatar || AVATARS[Math.floor(Math.random() * AVATARS.length)],
    color: saved.color || COLORS[Math.floor(Math.random() * COLORS.length)],
  };
}

const app = {
  me: loadMe(), role: null, code: null, pub: null, raw: null, priv: null, seq: -1, host: null, client: null,
  sel: null, recvAt: 0, welcomed: false, lastLog: 0, lastTickSec: -1, roleShownFor: -1, board: null,
  showRole: false, endShown: -1, inGame: false, retry: null, gameHit: -1, lastTurnNo: -1, claimOpen: null, voices: {},
  codeShown: true, resultsView: false,
};

const localize = (raw) => ({ ...raw, players: raw.players.map((p) => (p.bot ? { ...p, name: botName(p.name) } : p)) });

function hit(kind, extra = {}) {
  if (params.has('nohit')) return;
  try { fetch(RELAY_URL + '/hit', { method: 'POST', body: JSON.stringify({ game: 'tunnel-traitors', kind, name: app.me.name || '', wd: navigator.webdriver ? 1 : 0, ...extra }), keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}

function toast(msg, kind = '') {
  note(t(msg));
  if (kind === 'bad') ui('error');
}

let cur = null;
function openSheet(html, { sticky = false, cls = '', onClose } = {}) {
  closeSheet();
  const s = sheet(html, { onClose: () => { if (cur === s) cur = null; onClose?.(); } });
  if (cls) s.el.classList.add(...cls.split(' '));
  s.sticky = sticky;
  const back = s.el.parentElement;
  if (sticky) back.addEventListener('click', (e) => { if (e.target === back) e.stopImmediatePropagation(); }, true);
  cur = s;
  ui('rustle');
  return s;
}
function closeSheet() {
  if (!cur) return;
  const s = cur;
  cur = null;
  s.close();
}
const sheetOpen = () => !!cur;

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (cur) { if (!cur.sticky) closeSheet(); } else clearSel(); }
  if ((e.key === 'r' || e.key === 'R') && !/input|textarea/i.test(e.target.tagName)) rotateSel();
});

function ask(title, body, okLabel, danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet(`<h3>${esc(title)}</h3><p>${body}</p><div class="tt-acts"><button class="pp-btn ghost" data-x="no">${esc(t('cancel'))}</button><button class="pp-btn ${danger ? 'danger' : 'primary'}" data-x="yes">${esc(okLabel)}</button></div>`, {
      onClose: () => { if (!done) resolve(false); },
    });
    s.el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => { done = true; closeSheet(); resolve(b.dataset.x === 'yes'); }));
  });
}

function promptText(title, placeholder, maxlen = 140) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet(`<h3>${esc(title)}</h3><input id="pIn" class="pp-input" maxlength="${maxlen}" placeholder="${esc(placeholder)}" autocomplete="off"><div class="tt-acts"><button class="pp-btn ghost" data-x="no">${esc(t('cancel'))}</button><button class="pp-btn primary" data-x="yes">${esc(t('send'))}</button></div>`, {
      onClose: () => { if (!done) resolve(null); },
    });
    const input = s.el.querySelector('#pIn');
    setTimeout(() => input.focus(), 50);
    const finish = (ok) => { done = true; const v = input.value.trim(); closeSheet(); resolve(ok && v ? v : null); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); });
    s.el.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => finish(b.dataset.x === 'yes')));
  });
}

function show(screen) {
  for (const id of ['home', 'lobby', 'game']) {
    const el = document.getElementById(id);
    el.hidden = id !== screen;
  }
  if (screen !== 'game') { document.body.classList.remove('sh-my-turn', 'tt-over'); $('#splash').hidden = true; }
  keepAwake(screen !== 'home');
  setMood(screen === 'game' ? 'play' : 'lobby');
}

const avatar = (p, extra = '') => `<span class="pp-avatar ${extra}" style="--c:${esc(p?.color || '#888')}">${esc(p?.avatar || '❔')}</span>`;
const P = (id) => app.pub?.players.find((p) => p.id === id);
const meP = () => P(app.me.key);
const isHost = () => app.role === 'host';
const myTurn = () => app.pub && app.pub.phase === 'play' && app.pub.turn === app.me.key;
const nm = (id) => { const p = P(id); return p ? `${p.avatar} ${p.name}` : t('someone'); };
const claimText = (c) => (P(c.pid)?.bot && c.says ? botLine(c.says, c.goal + 1, c.pid + c.goal) : c.text);

function langLabel() { return getLang() === 'zh' ? 'EN' : '中文'; }

function applyStatic() {
  applyI18n();
  $$('[data-langbtn]').forEach((b) => { b.textContent = langLabel(); });
  document.title = t('docTitle');
  $('#heroLogo').setAttribute('aria-label', t('gameName'));
  const hint = $('#installHint');
  if (hint && /iphone|ipad|ipod/i.test(navigator.userAgent)) { hint.textContent = t('iosHint'); $('#installBtn').textContent = t('install'); }
}

function renderHowto() {
  const steps = [
    { art: tileSvg('back'), em: '🗡️', k: 1 },
    { art: tileSvg('p10', 0), em: '⛏️', k: 2 },
    { art: tileSvg('back'), em: '🔍', k: 3 },
    { art: tileSvg('gold'), em: '🎉', k: 4 },
  ];
  $('#howto').innerHTML = `<h2>${esc(t('howTitle'))}</h2><div class="tt-steps">${steps.map((s) => `<div class="tt-step"><div class="art" style="--tilt:${tilt('how' + s.k, 5).toFixed(1)}deg">${s.art}<span class="em">${s.em}</span></div><div><b><span class="no">${s.k}</span>${esc(t('how' + s.k + 't'))}</b><small>${esc(t('how' + s.k + 's'))}</small></div></div>`).join('')}</div>`;
}

function renderHome() {
  $('#heroLogo').innerHTML = logo('tunnel-traitors');
  $$('[data-minilogo]').forEach((e) => { if (!e.innerHTML) e.innerHTML = logo('tunnel-traitors'); });
  $('#nameIn').value = app.me.name;
  const av = $('#meAv');
  av.style.setProperty('--c', app.me.color);
  av.innerHTML = `${esc(app.me.avatar)}<i>🔄</i>`;
  const code = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code) $('#codeIn').value = code;
  const saved = savedHost();
  $('#resumeBox').hidden = !saved;
  if (saved) $('#resumeCode').textContent = saved.code;
  renderHowto();
}

function openAvatar() {
  openSheet(`<h3>${esc(t('avatarTitle'))}</h3><div class="tt-avgrid">${AVATARS.map((a) => `<button type="button" data-av="${a}" class="${a === app.me.avatar ? 'on' : ''}">${a}</button>`).join('')}</div><div class="sh-label">${esc(t('colourTitle'))}</div><div class="tt-colors">${COLORS.map((c) => `<button type="button" data-col="${c}" style="background:${c}" class="${c === app.me.color ? 'on' : ''}" aria-label="${c}"></button>`).join('')}</div><div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('done'))}</button></div>`);
}

function saveMe() {
  app.me.name = $('#nameIn').value.trim().slice(0, 20);
  store('l', 'tt-me', { name: app.me.name, avatar: app.me.avatar, color: app.me.color });
}

function needName() {
  saveMe();
  if (app.me.name) return true;
  toast('needName', 'bad');
  $('#nameIn').focus();
  shake($('#nameIn'));
  return false;
}

function setUrl(code) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  u.searchParams.delete('bots');
  history.replaceState(null, '', u);
}

function resetRoomState() {
  app.seq = -1;
  app.pub = null;
  app.raw = null;
  app.priv = null;
  app.sel = null;
  app.lastLog = 0;
  app.roleShownFor = -1;
  app.endShown = -1;
  app.resultsView = false;
}

function beginHost(resume) {
  const code = resume ? resume.code : randomCode();
  if (resume) app.me.key = resume.me.key;
  store('s', 'tt-key', app.me.key);
  app.role = 'host';
  app.code = code;
  resetRoomState();
  setUrl(code);
  show('lobby');
  app.host = startHost({
    code,
    me: { ...app.me },
    resume,
    bots: Math.min(40, parseInt(params.get('bots') || '0', 10) || 0),
    onUpdate: (pub, priv) => { onPriv(priv); onPub(pub); },
    onFx,
    onReady: () => {},
    onError: () => { toast('netTrouble', 'bad'); },
  });
  hit('host', { room: code });
}

function beginJoin(code) {
  app.role = 'client';
  app.code = code;
  resetRoomState();
  app.welcomed = false;
  store('s', 'tt-seat', { code });
  setUrl(code);
  toast(t('joining', { code }));
  const join = () => app.client && app.client.send({ t: 'join', key: app.me.key, name: app.me.name, avatar: app.me.avatar, color: app.me.color });
  app.client = joinHost(code, {
    onOpen: () => join(),
    onData: (m) => {
      if (!m) return;
      if (m.t === 'welcome') {
        if (!app.welcomed) { toast('joined'); ui('success'); hit('join', { room: code }); }
        app.welcomed = true;
        if (m.spectator) toast('spectate');
        else if (m.wait) toast('waitRound');
      } else if (m.t === 'state') {
        if (m.seq < app.seq && m.seq > 2) return;
        app.seq = m.seq;
        onPub(m.pub);
      } else if (m.t === 'priv') {
        onPriv(m.priv);
        if (app.pub && app.pub.phase !== 'lobby') { renderGame(); maybeShowRole(); maybeClaim(); }
      } else if (m.t === 'fx') {
        onFx(m);
      } else if (m.t === 'rejoin') {
        join();
      } else if (m.t === 'kicked') {
        toast('kicked', 'bad');
        leaveRoom(true);
      } else if (m.t === 'err') {
        errToast(m.err);
      }
    },
    onClose: () => { if (app.welcomed) toast('hiccup'); },
    onError: (e) => {
      toast(e.type === 'peer-unavailable' ? t('notFound', { code }) : t('cantConnect'), 'bad');
      leaveRoom(true);
    },
  });
}

const ERRS = { 'tools-broken': 'err_tools', illegal: 'err_illegal', 'bad-target': 'err_target', 'not-your-turn': 'err_turn', 'claim-first': 'err_claim', 'say-something': 'err_say', 'pick-verdict': 'err_verdict' };
function errToast(err) {
  if (ERRS[err]) toast(ERRS[err], 'bad');
}

function leaveRoom(silent) {
  if (app.host) { app.host.destroy(); app.host = null; }
  if (app.client) {
    if (!silent) app.client.send({ t: 'leave' });
    const c = app.client;
    app.client = null;
    setTimeout(() => c.destroy(), 150);
  }
  store('s', 'tt-seat', null);
  app.role = null;
  resetRoomState();
  setUrl(null);
  closeSheet();
  $('#results').hidden = true;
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

function playCard(extra) {
  const p = app.pub;
  const m = { t: 'act', a: 'play', ctx: p.roundId + ':' + p.turnNo, ...extra };
  const res = send(m);
  if (res) { errToast(res); return; }
  clearSel();
  if (app.role === 'client') {
    clearTimeout(app.retry);
    let n = 0;
    const sentAt = app.pub.log.length ? app.pub.log[app.pub.log.length - 1].i : 0;
    const again = () => {
      if (!app.client || !app.pub || app.pub.roundId + ':' + app.pub.turnNo !== m.ctx || n++ >= 3) return;
      if (app.pub.await || app.pub.log.some((e) => e.i > sentAt && e.pid === app.me.key)) return;
      app.client.send(m);
      app.retry = setTimeout(again, 2500);
    };
    app.retry = setTimeout(again, 2500);
  }
}

function onPriv(priv) {
  const prev = app.priv;
  app.priv = priv;
  if (app.sel && !priv.hand.some((c) => c.id === app.sel.id)) app.sel = null;
  if (prev && priv.rid === prev.rid && priv.role !== prev.role && priv.role) {
    sfx.reveal();
    showRoleCard(t('roleSwapped'));
  }
  if (prev && priv.rid === prev.rid) {
    for (const [pid, role] of Object.entries(priv.intel)) {
      if (prev.intel[pid] !== role) {
        openSheet(`<div class="tt-rolewrap tt-intel role-${role}"><h3>🕵️ ${esc(t('intelTitle'))}</h3><p>${esc(t('intelBody', { name: nm(pid) }))}</p><div class="tt-rolecard on"><div class="flip"><div class="face back"></div><div class="face front"><div class="ric">${R.ROLES[role].icon}</div><div class="rname">${esc(roleName(role))}</div><p>${esc(roleDesc(role))}</p></div></div></div><div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('intelOk'))}</button></div></div>`);
      }
    }
    for (const gi of Object.keys(priv.peeks)) if (prev.peeks[gi] === undefined) sfx.peek();
  }
}

function onPub(raw) {
  const prev = app.pub;
  app.raw = raw;
  const pub = localize(raw);
  app.pub = pub;
  app.recvAt = performance.now();
  if (pub.hurried && (pub.await ? pub.await.pid : pub.turn) === app.me.key && app.hurryNote !== pub.hurried) { app.hurryNote = pub.hurried; note(st('hurry_you')); ui('error'); }
  if (pub.phase === 'lobby') {
    app.inGame = false;
    app.resultsView = false;
    $('#results').hidden = true;
    document.body.classList.remove('tt-over');
    if (cur && cur.el.classList.contains('tt-resultsheet')) closeSheet();
    show('lobby');
    renderLobby();
    return;
  }
  if (app.gameHit !== pub.roundId && pub.round === 1 && !app.inGame) {
    app.inGame = true;
    app.gameHit = pub.roundId;
    hit('game', { room: pub.code, players: pub.players.filter((x) => !x.bot && !x.spectator).length });
  }
  app.inGame = true;
  const firstView = !prev || prev.phase === 'lobby';
  show('game');
  if (firstView) {
    app.lastLog = pub.log.length ? pub.log[pub.log.length - 1].i : 0;
    sideLog(null);
    pub.log.slice(-40).forEach((e) => { const line = logLine(e); if (line) sideLog(e.a, line); });
  }
  if (prev && prev.phase === 'over' && pub.phase === 'play') { app.resultsView = false; $('#results').hidden = true; document.body.classList.remove('tt-over'); }
  if (prev && prev.phase !== 'lobby') {
    const known = new Set(prev.players.map((x) => x.id));
    for (const x of pub.players) {
      if (known.has(x.id) || x.id === app.me.key) continue;
      toast(t(x.spectator ? 'watching' : 'joinedMine', { who: `${x.avatar} ${x.name}` }));
    }
  }
  renderGame();
  const fresh = pub.log.filter((e) => e.i > app.lastLog);
  if (fresh.length) app.lastLog = fresh[fresh.length - 1].i;
  if (fresh.length > 12) fresh.splice(0, fresh.length - 12);
  fresh.forEach((e, i) => setTimeout(() => animateLog(e), i * 120));
  if (pub.phase === 'play' && pub.turn === app.me.key && app.lastTurnNo !== pub.turnNo) {
    sfx.turn();
    if (!sheetOpen()) splash();
    try { navigator.vibrate?.([20, 40, 20]); } catch { /* not supported */ }
  }
  if (app.lastTurnNo !== pub.turnNo) requestAnimationFrame(() => $('#players .pl.turn')?.scrollIntoView({ block: 'nearest' }));
  app.lastTurnNo = pub.turnNo;
  maybeShowRole();
  maybeClaim();
  if ((pub.phase === 'end' || pub.phase === 'over') && app.endShown !== pub.roundId) {
    app.endShown = pub.roundId;
    const goldHit = fresh.some((e) => e.a === 'reveal' && e.gold);
    setTimeout(() => roundOver(), goldHit ? 1700 : 500);
  }
  const nearGold = pub.phase === 'play' && (pub.goals.some((g) => g.open) || pub.deck < pub.order.length);
  setMood(pub.phase === 'play' ? (nearGold ? 'tension' : 'play') : pub.phase === 'over' ? 'victory' : 'play');
}

function maybeShowRole() {
  const pub = app.pub;
  if (!pub || pub.phase !== 'play' || app.roleShownFor === pub.roundId || !app.priv || app.priv.rid !== pub.roundId || !app.priv.role) return;
  app.roleShownFor = pub.roundId;
  setTimeout(() => showRoleCard(t('roleRound', { r: pub.round, n: pub.settings.rounds })), 350);
}

function maybeClaim() {
  const pub = app.pub;
  if (!pub || pub.phase !== 'play' || !pub.await || pub.await.pid !== app.me.key) return;
  if (app.claimOpen === pub.roundId + ':' + pub.turnNo) return;
  if (!app.priv || app.priv.rid !== pub.roundId || app.priv.peeks[pub.await.goal] === undefined) return;
  openClaim();
}

function openClaim() {
  const pub = app.pub;
  const a = pub.await;
  app.claimOpen = pub.roundId + ':' + pub.turnNo;
  const gi = a.goal;
  const n = gi + 1;
  const saw = app.priv?.peeks?.[gi];
  const st = { says: null, voice: null, rec: null, sent: false };
  const s = openSheet(`<div class="tt-claim">
      <div class="head"><div class="tile-s">${tileSvg(saw ? 'gold' : 'rockL')}</div>
        <div><h3>${esc(t('claimTitle', { n }))}</h3><p>${esc(t('claimSaw'))} <span class="saw">${esc(saw ? t('cbGold') : t('cbRock'))}</span></p><p class="req">${esc(t('claimHint'))}</p></div></div>
      <div class="sh-seg"><button data-says="gold">${esc(t('claimGold'))}</button><button data-says="rock">${esc(t('claimRock'))}</button></div>
      <div class="quick" id="cQuick"></div>
      <div class="inrow"><input id="cText" class="pp-input" maxlength="160" placeholder="${esc(t('claimPh'))}" autocomplete="off"><button class="pp-btn ghost mic" id="cMic" type="button">🎤</button></div>
      <div class="vrow" id="cVoice" hidden><button class="pp-btn small ghost" id="cPlay" type="button">${esc(t('claimPlay'))}</button><span id="cVLen"></span><button class="pp-btn small danger" id="cDel" type="button">${esc(t('claimDel'))}</button></div>
      <p class="req">${esc(t('claimReq'))} <span id="cLeft"></span></p>
      <div class="tt-acts"><button class="pp-btn primary big" id="cSend" disabled>${esc(t('claimSend'))}</button></div>
    </div>`, { sticky: true, cls: 'tt-claimsheet' });
  const card = s.el;
  const text = card.querySelector('#cText');
  const sendBtn = card.querySelector('#cSend');
  const mic = card.querySelector('#cMic');
  const ok = () => { sendBtn.disabled = !st.says || (text.value.trim().length < 2 && !st.voice); };
  const quick = () => {
    card.querySelector('#cQuick').innerHTML = st.says ? quickLines(st.says, n).map((q) => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('') : '';
  };
  card.querySelectorAll('[data-says]').forEach((b) => b.addEventListener('click', () => {
    st.says = b.dataset.says;
    card.querySelectorAll('[data-says]').forEach((x) => x.classList.toggle('on', x === b));
    sfx.select();
    quick();
    ok();
  }));
  card.querySelector('#cQuick').addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (!q) return;
    text.value = q.dataset.q;
    ok();
  });
  text.addEventListener('input', ok);
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !sendBtn.disabled) sendBtn.click(); });
  const stopRec = () => { if (st.rec && st.rec.state === 'recording') st.rec.stop(); };
  mic.addEventListener('click', async () => {
    if (st.rec && st.rec.state === 'recording') { stopRec(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('voiceNo', 'bad'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('micBlocked', 'bad'); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported?.(x)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
    const chunks = [];
    const t0 = Date.now();
    st.rec = rec;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const tick = setInterval(() => { mic.textContent = `⏹ ${Math.ceil((Date.now() - t0) / 1000)}`; }, 250);
    const cap = setTimeout(stopRec, 12000);
    rec.onstop = () => {
      clearInterval(tick);
      clearTimeout(cap);
      stream.getTracks().forEach((x) => x.stop());
      mic.textContent = '🎤';
      mic.classList.remove('rec');
      const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
      const fr = new FileReader();
      fr.onload = () => {
        st.voice = String(fr.result);
        if (st.voice.length > 215000) { st.voice = null; toast('voiceLong', 'bad'); }
        card.querySelector('#cVoice').hidden = !st.voice;
        card.querySelector('#cVLen').textContent = st.voice ? t('claimVoiceLen', { s: ((Date.now() - t0) / 1000).toFixed(1) }) : '';
        ok();
      };
      fr.readAsDataURL(blob);
    };
    rec.start();
    mic.classList.add('rec');
    sfx.click();
  });
  card.querySelector('#cPlay').addEventListener('click', () => { if (st.voice) new Audio(st.voice).play().catch(() => {}); });
  card.querySelector('#cDel').addEventListener('click', () => { st.voice = null; card.querySelector('#cVoice').hidden = true; ok(); });
  const left = setInterval(() => {
    if (!document.body.contains(card) || !app.pub?.await || app.pub.await.pid !== app.me.key) {
      clearInterval(left);
      stopRec();
      if (!st.sent && cur === s) closeSheet();
      return;
    }
    const rem = Math.max(0, app.pub.left - (performance.now() - app.recvAt));
    const el = card.querySelector('#cLeft');
    if (el) el.textContent = t('claimLeft', { s: Math.ceil(rem / 1000) });
  }, 300);
  sendBtn.addEventListener('click', () => {
    if (sendBtn.disabled) return;
    st.sent = true;
    clearInterval(left);
    const p = app.pub;
    const m = { t: 'act', a: 'claim', ctx: p.roundId + ':' + p.turnNo, says: st.says, text: text.value.trim(), voice: st.voice || undefined };
    closeSheet();
    ui('stamp');
    const res = send(m);
    if (res) { toast('err_claimFail', 'bad'); app.claimOpen = null; return; }
    if (app.role === 'client') {
      let n2 = 0;
      const again = () => { if (!app.client || !app.pub?.await || app.pub.await.pid !== app.me.key || n2++ >= 3) return; app.client.send(m); setTimeout(again, 3000); };
      setTimeout(again, 3000);
    }
  });
  if (window.matchMedia('(pointer: fine)').matches) setTimeout(() => text.focus(), 150);
}

function claimBubble(e) {
  if (app.resultsView || app.pub?.phase !== 'play') return;
  const g = app.pub?.goals?.[e.goal];
  const c = g && app.board ? app.board.screenOf(g.x, g.y) : null;
  const p = P(e.pid);
  if (!p) return;
  const b = document.createElement('div');
  b.className = 'tt-bubble ' + (e.auto ? 'silent' : e.says);
  const verdict = e.auto ? t('cbSilent') : e.says === 'gold' ? t('cbGold') : t('cbRock');
  const text = e.auto ? '' : claimText(e);
  b.innerHTML = `<div class="h">${avatar(p)}<b>${esc(p.name)}</b><span class="v">${esc(verdict)}</span><span class="n">${esc(t('cbVein', { n: e.goal + 1 }))}</span></div>${text ? `<div class="tx">“${esc(text)}”</div>` : ''}${e.voice ? `<button data-voice="${esc(e.pid)}:${e.goal}">${esc(t('cbPlay'))}</button>` : ''}`;
  document.body.append(b);
  const w = b.offsetWidth, h = b.offsetHeight;
  const x = c ? Math.max(10, Math.min(innerWidth - w - 10, c.x - w - c.size * 0.6)) : (innerWidth - w) / 2;
  const y = c ? Math.max(70, Math.min(innerHeight - h - 180, c.y - h / 2)) : innerHeight * 0.3;
  b.style.left = x + 'px';
  b.style.top = y + 'px';
  const life = e.voice ? 9000 : 6500;
  setTimeout(() => b.classList.add('out'), life);
  setTimeout(() => b.remove(), life + 500);
}

function playVoice(k) {
  const data = app.voices[k];
  if (!data) return;
  try { duck(1); new Audio(data).play().catch(() => toast('tapVoice')); } catch { /* audio unavailable */ }
}

function showRoleCard(sub) {
  const role = app.priv?.role;
  if (!role) return;
  const r = R.ROLES[role];
  const pub = app.pub;
  const inPlay = pub.rolesInPlay;
  const s = openSheet(`<div class="tt-rolewrap role-${role}">
      <p class="sh-fine">${esc(sub)}</p>
      <div class="tt-rolecard" id="roleCard"><div class="flip">
        <div class="face back"><span class="tt-mini">${logo('tunnel-traitors')}</span><b>${esc(t('roleBack'))}</b></div>
        <div class="face front"><div class="ric">${r.icon}</div><div class="rname">${esc(roleName(role))}</div><p>${esc(roleDesc(role))}</p></div>
      </div></div>
      <p class="sh-fine">${inPlay ? esc(t('roleHidden', { t: inPlay.traitors, n: pub.order.length })) : ''}</p>
      <div class="tt-acts"><button class="pp-btn primary big" data-close>${esc(t('roleGo'))}</button></div>
    </div>`);
  sfx.reveal();
  const rc = s.el.querySelector('#roleCard');
  setTimeout(() => { rc.classList.add('on'); ui('peel'); }, calm() ? 0 : 450);
}

function titleCard({ icon = '', title = '', sub = '', cls = '', extra = '', ms = 1500 }) {
  let el = document.getElementById('ttTitle');
  if (!el) {
    el = document.createElement('div');
    el.id = 'ttTitle';
    el.addEventListener('click', () => el.classList.remove('on'));
    document.body.append(el);
  }
  el.className = 'pp-title ' + cls;
  el.innerHTML = `<div class="in"><div class="ic">${icon}</div><div class="tt">${esc(title)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}${extra}</div>`;
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('on'), ms);
  return new Promise((res) => {
    const iv = setInterval(() => { if (!el.classList.contains('on')) { clearInterval(iv); res(); } }, 100);
  });
}

function splash() {
  const el = $('#splash');
  const me = meP();
  el.innerHTML = `<div class="in">${avatar(me)}<b>${esc(t('turnYou'))}</b><small>${esc(t('turnSplashSub'))}</small></div>`;
  el.hidden = false;
  ui('stamp');
  clearTimeout(el._t);
  el.onclick = () => { el.hidden = true; };
  el._t = setTimeout(() => { el.hidden = true; }, 1100);
}

async function roundOver() {
  const pub = app.pub;
  const res = pub?.result;
  if (!res) return;
  if (res.roles) {
    const trs = pub.order.filter((id) => res.roles[id] === 'traitor').map(P).filter(Boolean);
    sfx.sting();
    await titleCard({
      icon: '🗡️', cls: 'traitor', ms: 1600,
      title: trs.length ? t('revealTitle') : t('revealNone'),
      extra: trs.length ? `<div class="tt-tr-list">${trs.map((p, i) => `<span style="animation-delay:${250 + i * 90}ms">${avatar(p)}${esc(p.name)}</span>`).join('')}</div>` : '',
    });
  }
  if (!app.pub || app.pub.roundId !== pub.roundId) return;
  if (app.pub.phase === 'over') showFinal();
  else showResult();
}

function resultRows(res) {
  const pub = app.pub;
  return pub.order.map((id) => {
    const p = P(id);
    if (!p) return '';
    const role = res.roles?.[id];
    const got = res.pay[id] || 0;
    return `<div class="tt-rrow ${id === app.me.key ? 'me' : ''}">${avatar(p)}<div class="nm">${esc(p.name)}${role ? `<small class="role-${role}">${R.ROLES[role].icon} ${esc(roleName(role))}</small>` : ''}</div><div class="got ${got ? 'yes' : ''}">${got ? '+' + got + ' 💰' : '—'}</div><div class="tot">${p.gold}</div></div>`;
  }).join('');
}

function whyLine(res) {
  const dig = res.side === 'dig';
  return res.why === 'gold' ? (dig ? t('whyGold', { name: nm(res.finder) }) : t('whyGoldBad')) : res.why === 'abandon' ? t('whyAbandon') : t('whyEmpty');
}

function showResult() {
  const pub = app.pub;
  const res = pub.result;
  if (!res || pub.phase !== 'end') return;
  const dig = res.side === 'dig';
  const thefts = (res.thefts || []).map((x) => `<li>${esc(t('theft', { by: nm(x.by), from: nm(x.from) }))}</li>`).join('');
  const s = openSheet(`<div class="tt-res-head ${dig ? 'dig' : 'trt'}"><h3>${esc(dig ? t('resDig') : t('resTrt'))}</h3><p>${esc(whyLine(res))}</p>
      ${res.crewsOk ? `<p class="sh-fine">${esc(t('crews', { a: t(res.crewsOk.a ? 'crewOk' : 'crewNo'), c: t(res.crewsOk.c ? 'crewOk' : 'crewNo') }))}</p>` : ''}
      ${res.roles ? '' : `<p class="sh-fine">${esc(t('revealHidden'))}</p>`}</div>
      <div class="tt-rlist"><div class="tt-rrow head"><span></span><span>${esc(t('colMiner'))}</span><span>${esc(t('colRound'))}</span><span>${esc(t('colTotal'))}</span></div>${resultRows(res)}</div>
      ${thefts ? `<ul class="tt-thefts">${thefts}</ul>` : ''}
      <p class="tt-next" id="nextIn">${esc(t('nextSoon'))}</p>
      <div class="tt-acts">${isHost() ? `<button class="pp-btn primary" data-action="next">${esc(t('nextNow'))}</button>` : ''}<button class="pp-btn ghost" data-close>${esc(t('seeBoard'))}</button></div>`, { cls: 'tt-resultsheet' });
  s.el.querySelectorAll('.tt-rrow:not(.head)').forEach((r, i) => { r.style.animationDelay = i * 35 + 'ms'; });
  const meGot = res.pay[app.me.key] || 0;
  if (dig) { sfx.gold(); confetti(innerWidth / 2, innerHeight * 0.25, 40); } else sfx.fail();
  if (meGot) setTimeout(() => { sfx.coin(); floatText(innerWidth / 2, innerHeight / 2, `+${meGot} 💰`, { size: 40 }); }, 600);
  updateResultTimer();
}

function showFinal() {
  const pub = app.pub;
  if (!pub || pub.phase !== 'over') return;
  app.resultsView = true;
  $$('.tt-bubble, .tt-chatb').forEach((x) => x.classList.add('out'));
  document.body.classList.add('tt-over');
  closeSheet();
  renderFinal();
  sfx.fanfare();
  setTimeout(() => confetti(innerWidth / 2, innerHeight * 0.3, 60), 1500);
}

function heroLine(pod) {
  const tied = pod.filter((x) => x.gold === pod[0].gold).map((x) => P(x.id).name);
  if (tied.length < 2) return t('heroWin', { name: tied[0] });
  const sep = getLang() === 'zh' ? '、' : ', ';
  return t('heroTie', { name: tied.slice(0, 3).join(sep) + (tied.length > 3 ? ` +${tied.length - 3}` : '') });
}

function renderFinal() {
  const pub = app.pub;
  const res = pub.result;
  const pod = (pub.podium || []).filter((x) => P(x.id));
  const top = pod.slice(0, 3);
  const cell = (x, rank) => {
    if (!x) return '';
    const p = P(x.id);
    return `<div class="pd p${rank}">${rank === 1 ? '<span class="crown">👑</span>' : ''}${avatar(p)}<span class="nm">${esc(p.name)}</span><span class="g">${esc(t('goldN', { n: x.gold }))}</span><div class="blk">${rank}</div></div>`;
  };
  const win = top[0] ? P(top[0].id) : null;
  const list = pod.map((x, i) => {
    const p = P(x.id);
    const role = res?.roles?.[x.id];
    return `<div class="tt-rrow ${x.id === app.me.key ? 'me' : ''}" style="animation-delay:${i * 35}ms">${avatar(p)}<div class="nm">${i + 1}. ${esc(p.name)}${role ? `<small class="role-${role}">${R.ROLES[role].icon} ${esc(roleName(role))}</small>` : ''}</div><div class="got ${res?.pay[x.id] ? 'yes' : ''}">${res?.pay[x.id] ? '+' + res.pay[x.id] : ''}</div><div class="tot">${x.gold}</div></div>`;
  }).join('');
  const html = `<div class="sh-results">
    <div class="pp-podium">${cell(top[1], 2)}${cell(top[0], 1)}${cell(top[2], 3)}</div>
    <div class="sh-hero"><h2>${esc(win ? heroLine(pod) : t('noScores'))}</h2>${win ? `<p>${esc(t(pub.settings.rounds === 1 ? 'heroSub1' : 'heroSub', { g: top[0].gold, r: pub.settings.rounds }))}</p>` : ''}${res ? `<p>${esc(res.side === 'dig' ? t('resDig') : t('resTrt'))} · ${esc(whyLine(res))}</p>` : ''}</div>
    <div class="pp-card sh-panel"><h3>${esc(t('resultsTitle'))}</h3><div class="tt-rlist">${list}</div>
      <div class="tt-hist">${(pub.hist || []).map((h) => `<span>${h.round}. ${h.side === 'dig' ? '💰 ' + esc(t('histDig')) : '🗡️ ' + esc(t('histTrt'))}</span>`).join('')}</div></div>
    <div class="sh-actions">${isHost() ? `<button class="pp-btn primary big" data-action="again">${esc(t('playAgain'))}</button><button class="pp-btn ghost big" data-action="tolobby">${esc(t('backLobby'))}</button>` : `<div class="sh-now idle">${esc(t('waitNext'))}</div>`}</div>
    <p class="sh-fine"><button class="sh-link" data-action="seeboard">${esc(t('seeBoard'))}</button></p>
  </div>`;
  const el = $('#results');
  el.hidden = false;
  setHtml(el, html);
}

function updateResultTimer() {
  const el = document.getElementById('nextIn');
  if (!el || !app.pub || app.pub.phase !== 'end') return;
  const rem = Math.max(0, app.pub.left - (performance.now() - app.recvAt));
  el.textContent = t('nextIn', { r: app.pub.round + 1, n: app.pub.settings.rounds, s: Math.ceil(rem / 1000) });
}

function logLine(e) {
  const who = esc(nm(e.pid));
  const tgt = e.target ? esc(nm(e.target)) : '';
  const tool = e.tool ? `${R.TOOL_ICON[e.tool]} ${esc(toolName(e.tool))}` : '';
  const n = e.goal + 1;
  switch (e.a) {
    case 'place': return t('l_place', { who, card: esc(cardName(e.k, R.CARDS)) });
    case 'discard': return t('l_discard', { who });
    case 'break': return t('l_break', { who, tgt, tool });
    case 'fix': return e.pid === e.target ? t('l_fixSelf', { who, tool }) : t('l_fix', { who, tgt, tool });
    case 'cave': return t('l_cave', { who });
    case 'dyn': return t('l_dyn', { who });
    case 'survey': return t('l_survey', { who, n });
    case 'claim': {
      if (e.auto) return t('l_claimSilent', { who, n });
      const txt = claimText(e);
      return t('l_claim', { who, n, v: e.says === 'gold' ? t('cbGold') : t('cbRock') }) + (txt ? ` · “${esc(txt)}”` : '') + (e.voice ? ' 🎙️' : '');
    }
    case 'reveal': return e.gold ? t('l_revealGold', { n }) : t('l_revealRock', { n });
    case 'pick': return t('l_pick', { who });
    case 'handsoff': return t('l_handsoff', { who, tgt });
    case 'shack': return t('l_shack', { who, tgt });
    case 'free': return t('l_free', { who, tgt });
    case 'interro': return t('l_interro', { who, tgt });
    case 'badge': return e.pid === e.target ? t('l_badgeSelf', { who }) : t('l_badge', { who, tgt });
    case 'hswap': return t('l_hswap', { who, tgt });
    case 'flood': return t('l_flood', { who });
    case 'pump': return t('l_pump', { who });
    case 'bats': return t('l_bats', { who, tgt });
    case 'round': return t('l_round', { r: e.round });
    case 'end': return e.side === 'dig' ? t('l_endDig') : t('l_endTrt');
    default: return '';
  }
}

function feed(e) {
  const line = logLine(e);
  if (!line) return;
  const box = $('#feed');
  const d = document.createElement('div');
  d.className = 'fl ' + e.a;
  d.innerHTML = line;
  box.append(d);
  while (box.children.length > 4) box.firstElementChild.remove();
  sideLog(e.a, line);
  setTimeout(() => d.classList.add('out'), 7000);
  setTimeout(() => d.remove(), 7600);
}

const sideLines = [];
function sideLog(cls, html) {
  if (cls === null) sideLines.length = 0;
  else { sideLines.push({ cls, html }); if (sideLines.length > 80) sideLines.shift(); }
  const box = $('#sideLog');
  if (!box) return;
  box.innerHTML = sideLines.length ? [...sideLines].reverse().map((l) => `<div class="fl ${esc(l.cls || '')}">${l.html}</div>`).join('') : `<p class="sh-fine">${esc(t('logEmpty'))}</p>`;
}

function sideTitles() {
  $('#sideLogH').textContent = `📜 ${t('logTitle')}`;
  $('#sideChatH').textContent = `💬 ${st('ch_title')}`;
}

const rowOf = (pid) => document.querySelector(`.pl[data-pid="${CSS.escape(pid || '')}"]`);
const rowCenter = (pid) => { const r = rowOf(pid); return r && r.offsetParent ? center(r) : null; };

function animateLog(e) {
  feed(e);
  const b = app.board;
  const at = (x, y) => (b ? b.screenOf(x, y) : null);
  switch (e.a) {
    case 'place': {
      sfx.dig();
      const el = b.tileAt(e.x, e.y);
      if (el) b.dropIn(el);
      b.ensureVisible(e.x, e.y);
      const c = at(e.x, e.y);
      if (c) setTimeout(() => burst(c.x, c.y + c.size * 0.3, { n: 8, spread: 40 }), 260);
      break;
    }
    case 'discard': ui('peel'); break;
    case 'break': {
      sfx.clank();
      const r = rowOf(e.target);
      if (r) shake(r);
      const c = rowCenter(e.target);
      if (c) floatText(c.x, c.y, '💥' + R.TOOL_ICON[e.tool], { size: 28 });
      break;
    }
    case 'fix': {
      sfx.fix();
      const c = rowCenter(e.target);
      if (c) floatText(c.x, c.y, '✨' + R.TOOL_ICON[e.tool], { size: 26 });
      break;
    }
    case 'cave': {
      sfx.rumble();
      ui('peel');
      const c = at(e.x, e.y);
      if (c) burst(c.x, c.y, { colors: ['#c9a46e', '#7b746b', '#f4ead8'], n: 14, spread: 60 });
      shake($('#board'));
      break;
    }
    case 'dyn': {
      sfx.boom();
      const c = at(e.x, e.y);
      if (c) burst(c.x, c.y, { colors: ['#ff8c42', '#ffd166', '#f4ead8', '#7b746b'], n: 24, spread: 120 });
      shake($('#board'));
      break;
    }
    case 'flood': case 'pump': sfx.splash(); break;
    case 'survey': if (e.pid !== app.me.key) sfx.peek(); break;
    case 'claim': sfx.chat(); claimBubble(e); break;
    case 'reveal': {
      const g = app.pub.goals[e.goal];
      const c = g && at(g.x, g.y);
      if (e.gold) {
        sfx.gold();
        if (c) confetti(c.x, c.y, 50);
        titleCard({ icon: '💰', title: t('goldTitle'), sub: t('goldSub', { name: nm(e.pid) }), cls: 'gold', ms: 1500 });
      } else {
        sfx.rock();
        if (c) floatText(c.x, c.y - 20, t('rockFloat'), { size: 20 });
      }
      break;
    }
    case 'bats': { sfx.bats(); const c = rowCenter(e.target); if (c) floatText(c.x, c.y, '🦇🦇', { size: 28 }); break; }
    case 'shack': case 'free': case 'handsoff': case 'pick': case 'interro': case 'badge': case 'hswap': {
      sfx.whoosh();
      const c = rowCenter(e.target || e.pid);
      if (c) floatText(c.x, c.y, actionArt(e.k).icon, { size: 28 });
      break;
    }
    case 'round': sfx.deal(); break;
    default: break;
  }
}

function onFx(m) {
  const p = P(m.from);
  if (!p) return;
  if (m.k === 'voice') {
    const k = m.from + ':' + m.goal;
    app.voices[k] = m.data;
    const keys = Object.keys(app.voices);
    if (keys.length > 30) delete app.voices[keys[0]];
    if (m.from !== app.me.key) setTimeout(() => playVoice(k), 400);
    return;
  }
  const c = rowCenter(m.from) || { x: innerWidth * (0.2 + Math.random() * 0.6), y: innerHeight - 160 };
  if (m.k === 'react') { floatText(c.x, c.y, m.e, { size: 34 }); return; }
  if (m.k === 'chat') {
    sfx.chat();
    const b = document.createElement('div');
    b.className = 'tt-chatb';
    b.innerHTML = `<b>${esc(p.avatar)} ${esc(p.name)}</b>`;
    b.appendChild(document.createTextNode(m.text));
    const row = rowOf(m.from);
    const r = row && row.offsetParent ? row.getBoundingClientRect() : null;
    const n = $$('.tt-chatb').length;
    b.style.left = Math.min(innerWidth - 250, r ? r.right + 10 : 16) + 'px';
    b.style.top = (r ? r.top : 90 + n * 56) + 'px';
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 5000);
  }
}

function setHtml(el, html) {
  if (el._h === html) return false;
  el._h = html;
  el.innerHTML = html;
  return true;
}

const seatedN = (p) => p.players.filter((x) => !x.spectator).length;
const fmtTurn = (v) => (v ? (v >= 60 ? t('mins', { n: v / 60 }) : t('secs', { n: v })) : t('off'));
const fmtAuto = (v) => (v ? String(v) : t('auto'));

function presetOf(set) {
  const hit = PRESETS.find((pr) => Object.entries(pr.patch).every(([k, v]) => (Array.isArray(v) ? v.join(',') === (set[k] || []).join(',') : set[k] === v)));
  return hit ? hit.id : 'custom';
}

function previewLine(p) {
  const n = seatedN(p);
  if (n < 3) return t('previewFew');
  const tc = p.settings.traitors ? Math.min(n - 1, p.settings.traitors) : R.traitorCount(n);
  const tr = p.settings.traitors ? `${tc}` : `${Math.max(0, tc - 1)}–${tc}`;
  const gc = R.goalCount(n);
  return t('preview', { n, tr, gc, gold: gc === 7 ? 2 : 1, hand: R.handSize(n, p.settings.hand) });
}

function renderLobby() {
  const p = app.pub;
  if (!p) return;
  const host = isHost();
  $$('.host-only').forEach((e) => { e.hidden = !host; });
  setHtml($('#topCode'), `<span class="${app.codeShown ? '' : 'blur'}">${esc(p.code || app.code)}</span> 👁`);
  const n = seatedN(p);
  $('#playerCount').textContent = `${n}/${R.MAX_SEATS}`;
  const want = Math.min(R.MAX_SEATS, Math.max(6, n + 2));
  const empties = Math.max(0, want - p.players.length);
  const seats = p.players.map((x) => `<div class="sh-seat ${x.id === app.me.key ? 'me' : ''} ${x.on || x.bot ? '' : 'off'}" data-pid="${esc(x.id)}">${avatar(x, 'tt-seat-av')}<span class="nm">${esc(x.name)}${x.id === app.me.key ? ` (${esc(t('you'))})` : ''}</span><span class="tg">${x.id === p.hostId ? '👑' : ''}${x.bot ? '🤖' : ''}${x.spectator ? '👀' : ''}</span>${host && x.id !== app.me.key ? `<button class="x" data-kick="${esc(x.id)}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div>`).join('')
    + Array.from({ length: empties }, () => `<div class="sh-seat empty"><span class="pp-avatar tt-seat-av" style="--c:transparent">＋</span><span class="nm">${esc(t('emptySeat'))}</span><span class="tg"></span></div>`).join('');
  setHtml($('#lobbyPlayers'), seats);
  const s = p.settings;
  const curP = presetOf(s);
  const ro = host ? '' : 'sh-ro';
  setHtml($('#setPanel'), `<div class="tt-set-head"><h2>${esc(t('presets'))}</h2><button class="pp-btn small ghost" data-action="rules">${esc(t('rulesLink'))}</button></div>
    <div class="sh-presets">${PRESETS.map((pr) => `<button class="sh-pre ${curP === pr.id ? 'on' : ''} ${ro}" data-preset="${pr.id}"><span class="ic">${pr.icon}</span><b>${esc(t('pre_' + pr.id))}</b><small>${esc(t('pre_' + pr.id + '_d'))}</small></button>`).join('')}<button class="sh-pre custom ${curP === 'custom' ? 'on' : ''}" data-action="custom"><span class="ic">⚙️</span><b>${esc(t('custom'))}</b><small>${esc(curP === 'custom' ? t('customOn') : t('customSub'))}</small></button></div>
    <div class="tt-sub">${esc(t('packsTitle'))}</div>
    <div class="sh-chips ${host ? '' : 'ro'}">${R.PACKS.map((pk) => `<button class="pp-chip ${s.packs.includes(pk.id) ? 'on' : ''}" data-pack="${pk.id}" title="${esc(packDesc(pk.id))}">${pk.icon} ${esc(packName(pk.id))}</button>`).join('')}</div>
    <p class="tt-preview">${esc(previewLine(p))}</p>
    <p class="sh-fine">${esc(host ? t('joinMid') : t('onlyHost'))}</p>`);
  const sb = $('#startBtn');
  if (!sb.dataset.busy) sb.textContent = t('start');
  sb.disabled = n < 3;
  $('#startWhy').textContent = host ? (n < 3 ? t('needMore', { n: 3 - n }) : t('readyGo', { n })) : t('waitHost');
  refreshCustom();
  lobbyUi().update();
}

let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'tunnel-traitors',
      name: () => t('gameName'),
      tagline: () => t('tagline'),
      code: () => app.pub?.code || app.code || '',
      link: () => inviteUrl(),
      shown: () => app.codeShown,
      toggleShown: () => { app.codeShown = !app.codeShown; if (app.pub) renderLobby(); },
      count: () => (app.pub ? seatedN(app.pub) : 0),
      min: () => 3,
      host: () => isHost(),
      me: () => app.me.key,
      players: () => app.pub?.players || [],
      invite: () => openInvite(),
      previewFrom: '#howto',
    });
  }
  return lobbyRef;
}

function customRows() {
  const s = app.pub.settings;
  const step = (k, label, sub, val) => `<div class="sh-setrow"><span>${esc(label)}<small>${esc(sub)}</small></span><div class="sh-step"><button data-set="${k}" data-d="-1">−</button><b>${esc(val)}</b><button data-set="${k}" data-d="1">+</button></div></div>`;
  const tog = (attr, label, sub, on) => `<div class="sh-setrow"><span>${esc(label)}<small>${esc(sub)}</small></span><button class="sh-tog ${on ? 'on' : ''}" ${attr} aria-pressed="${on}"></button></div>`;
  return step('rounds', t('s_rounds'), t('s_rounds_d'), s.rounds)
    + step('turnSecs', t('s_turn'), t('s_turn_d'), fmtTurn(s.turnSecs))
    + step('traitors', t('s_traitors'), t('s_traitors_d'), fmtAuto(s.traitors))
    + step('hand', t('s_hand'), t('s_hand_d'), fmtAuto(s.hand))
    + tog('data-tog="revealRoles"', t('s_reveal'), t('s_reveal_d'), s.revealRoles)
    + `<div class="tt-sub">${esc(t('packsTitle'))}</div>`
    + R.PACKS.map((pk) => tog(`data-pack="${pk.id}"`, `${pk.icon} ${packName(pk.id)}`, packDesc(pk.id), s.packs.includes(pk.id))).join('');
}

function openCustom() {
  openSheet(`<h3>⚙️ ${esc(t('custom'))}</h3><div class="sh-set tt-setlist ${isHost() ? '' : 'sh-ro'}" id="customSets">${customRows()}</div><div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('done'))}</button></div>`, { cls: 'tt-customsheet' });
}

function refreshCustom() {
  const box = document.getElementById('customSets');
  if (box && app.pub?.phase === 'lobby') setHtml(box, customRows());
}

function changeSetting(k, d) {
  const s = app.pub.settings;
  const lists = { turnSecs: TURN_LIST, traitors: TR_LIST, hand: HAND_LIST };
  let v;
  if (k === 'rounds') v = Math.max(1, Math.min(5, s.rounds + d));
  else {
    const list = lists[k];
    const i = Math.max(0, list.indexOf(s[k]));
    v = list[Math.max(0, Math.min(list.length - 1, i + d))];
  }
  ui('tap');
  app.host.act({ a: 'settings', patch: { [k]: v } });
}

function inviteUrl() {
  return location.origin + location.pathname + '?room=' + app.code;
}

function openInvite() {
  const url = inviteUrl();
  const msg = `${t('inviteMsg')} ${app.code} ${url}`;
  const s = openSheet(`<div class="tt-inv"><h3>${esc(t('inviteTitle'))}</h3><div class="code">${esc(app.code)}</div><div class="tt-qr" id="invQr"></div>
    <div class="tt-acts"><a class="pp-btn" style="background:#25d366" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="pp-btn primary" data-action="copy">${esc(t('copyLink'))}</button>${navigator.share ? `<button class="pp-btn ghost" data-action="share">${esc(t('share'))}</button>` : ''}</div>
    <div class="tt-acts"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div></div>`);
  try { s.el.querySelector('#invQr').innerHTML = qrSvg(url, { dark: '#2b1d12' }); } catch { /* qr failed */ }
}

function copyInvite() {
  const url = inviteUrl();
  (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
    () => { toast('copied'); ui('success'); },
    () => openSheet(`<h3>${esc(t('inviteTitle'))}</h3><input class="pp-input" value="${esc(url)}" readonly onclick="this.select()"><div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`),
  );
}

function boardState() {
  return R.boardFromPub(app.pub);
}

function targetState() {
  const pub = app.pub;
  return {
    order: pub.order,
    players: pub.players,
    rolePool: [1],
    hands: Object.fromEntries(pub.players.map((p) => [p.id, new Array(p.cards).fill(0)])),
    intel: { [app.me.key]: app.priv?.intel || {} },
  };
}

function selectCard(id) {
  if (!app.priv) return;
  const c = app.priv.hand.find((x) => x.id === id);
  if (!c) return;
  if (app.sel && app.sel.id === id) {
    if (R.CARDS[c.k].type === 'path') rotateSel();
    else clearSel();
    return;
  }
  $$('#hand .tcard .art').forEach((a) => { a.style.transform = ''; });
  app.sel = { id, k: c.k, r: 0 };
  app.pending = null;
  sfx.select();
  updateSelection();
}

function rotateSel() {
  if (!app.sel || R.CARDS[app.sel.k].type !== 'path') return;
  app.sel.r = app.sel.r ? 0 : 1;
  sfx.rotate();
  if (app.pending) {
    const [px, py] = app.pending.split(',').map(Number);
    if (R.canPlace(boardState(), app.sel.k, app.sel.r, px, py)) setTimeout(() => { if (app.sel) { app.board.preview(app.sel.k, app.sel.r, px, py); markPending(); } }, 0);
    else app.pending = null;
  }
  const el = document.querySelector(`#hand .tcard[data-id="${app.sel.id}"] .art`);
  if (el) el.style.transform = app.sel.r ? 'rotate(180deg)' : '';
  updateSelection();
}

function clearSel() {
  app.sel = null;
  app.pending = null;
  $$('#hand .tcard .art').forEach((a) => { a.style.transform = ''; });
  updateSelection();
}

function updateSelection() {
  const pub = app.pub;
  const sel = app.sel;
  const b = app.board;
  const info = $('#selInfo');
  $$('#hand .tcard').forEach((el) => el.classList.toggle('sel', !!sel && Number(el.dataset.id) === sel.id));
  if (sel) $('#hand')._hs?.reveal($(`#hand .tcard[data-id="${sel.id}"]`));
  $$('.pl').forEach((el) => el.classList.remove('target'));
  $('#rotBtn').hidden = true;
  $('#selfBtn').hidden = true;
  $('#discBtn').hidden = !sel || !myTurn();
  $('#cancelBtn').hidden = !sel;
  if (b) { b.highlight([]); if (!app.pending) b.preview(null); }
  if (!sel || !pub || pub.phase !== 'play') { info.innerHTML = ''; app.pending = null; b?.preview(null); return; }
  const c = R.CARDS[sel.k];
  const turn = myTurn();
  const head = `<b>${c.type === 'act' ? actionArt(sel.k).icon + ' ' : ''}${esc(cardName(sel.k, R.CARDS))}</b>`;
  if (c.type === 'path') {
    $('#rotBtn').hidden = false;
    const me = meP();
    if (!R.canDig(me)) {
      info.innerHTML = `${head}<span class="warn">${esc(t('sel_cantDig', { why: t(me.shack ? 'why_shack' : 'why_tools') }))}</span>`;
      return;
    }
    const cells = R.legalCells(boardState(), sel.k, sel.r);
    b.highlight(cells, turn ? 'place' : 'ghost');
    if (app.pending && !cells.some(([cx, cy]) => cx + ',' + cy === app.pending)) { app.pending = null; b.preview(null); }
    info.innerHTML = `${head}<span>${esc(cells.length ? (turn ? t('sel_drag') : t('sel_spots', { n: cells.length })) : t('sel_none'))}</span>`;
    markPending();
    return;
  }
  info.innerHTML = `${head}<span>${esc(cardRule(sel.k, R.CARDS))}</span>`;
  if (!turn) return;
  if (c.target === 'self') { $('#selfBtn').hidden = false; return; }
  if (c.target === 'goal') {
    const gs = R.cellTargets({ goals: app.pub.goals.map((g) => ({ ...g, open: !!g.open })) }, 'survey');
    b.highlight([], 'act', gs);
    info.innerHTML += `<span class="hint2">${esc(t('sel_goal'))}</span>`;
    return;
  }
  if (c.target === 'cell') {
    const cells = R.cellTargets(boardState(), sel.k);
    b.highlight(cells, sel.k === 'pump' || sel.k === 'flood' ? 'water' : 'danger');
    info.innerHTML += `<span class="hint2">${esc(cells.length ? t('sel_cell') : t('sel_noCell'))}</span>`;
    markPending();
    return;
  }
  const ts = R.targets(targetState(), app.me.key, sel.k);
  ts.forEach((id) => rowOf(id)?.classList.add('target'));
  info.innerHTML += `<span class="hint2">${esc(ts.length ? t('sel_player') : t('sel_noPlayer'))}</span>`;
  if (window.matchMedia('(max-width: 820px), (orientation: landscape) and (max-height: 560px)').matches && ts.length) $('#players').classList.add('open');
}

let suppressClick = 0;
function setupPeek() {
  bindPeek($('#hand'), '.tcard', { opts: () => ({ cls: 'tt-peek' }) });
  const board = $('#board');
  let at = null;
  board.addEventListener('pointerdown', (e) => { at = { x: e.clientX, y: e.clientY }; }, true);
  const tileAt = () => (at ? document.elementsFromPoint(at.x, at.y).find((x) => x.classList?.contains('tile') && !x.classList.contains('preview') && !x.classList.contains('tear')) : null);
  bindPeek(board, '*', { delay: 480, pick: tileAt, opts: () => ({ cls: 'tt-peek', width: Math.min(240, innerWidth * 0.6) }) });
}

function setupHandDrag() {
  setupPeek();
  const hand = $('#hand');
  let d = null;
  hand.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.tcard');
    if (!card || e.button > 0) return;
    d = { card, id: Number(card.dataset.id), x: e.clientX, y: e.clientY, pid: e.pointerId, on: false, drop: null };
  });
  window.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.pid) return;
    if (peekOpen()) { d = null; return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.hypot(dx, dy) < 12 || Math.abs(dy) < Math.abs(dx) * 0.8) return;
      if (!myTurn()) { d = null; return; }
      if (!app.sel || app.sel.id !== d.id) selectCard(d.id);
      d.on = true;
      d.ghost = d.card.cloneNode(true);
      d.ghost.classList.add('drag-ghost');
      d.ghost.classList.remove('sel', 'new');
      d.ghost.removeAttribute('style');
      document.body.append(d.ghost);
      d.card.classList.add('lifted');
      ui('peel');
    }
    suppressClick = performance.now() + 400;
    const gw = d.ghost.offsetWidth, gh = d.ghost.offsetHeight;
    d.ghost.style.transform = `translate(${e.clientX - gw / 2}px, ${e.clientY - gh * 0.9}px) rotate(${Math.max(-12, Math.min(12, dx * 0.04))}deg)`;
    const under = document.elementFromPoint(e.clientX, e.clientY - gh * 0.45);
    const hl = under?.closest?.('#board .hl:not(.ghost)');
    const pl = under?.closest?.('.pl.target');
    const sel = app.sel;
    d.drop = null;
    $$('.pl.drop').forEach((x) => x.classList.remove('drop'));
    if (hl && !hl.dataset.goal) {
      d.drop = { x: Number(hl.dataset.x), y: Number(hl.dataset.y) };
      if (R.CARDS[sel.k].type === 'path') app.board.preview(sel.k, sel.r, d.drop.x, d.drop.y);
    } else if (hl && hl.dataset.goal) {
      d.drop = { goal: Number(hl.dataset.goal) };
    } else if (pl) {
      d.drop = { pid: pl.dataset.pid };
      pl.classList.add('drop');
    } else app.board?.preview(null);
    d.ghost.classList.toggle('over', !!d.drop);
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.pid) return;
    const c = d;
    d = null;
    if (!c.on) return;
    c.card.classList.remove('lifted');
    $$('.pl.drop').forEach((x) => x.classList.remove('drop'));
    c.ghost.remove();
    if (c.drop && app.sel) {
      if (c.drop.pid) onPlayerTap(c.drop.pid);
      else if (c.drop.goal !== undefined) onGoal(c.drop.goal);
      else onCell(c.drop.x, c.drop.y, 'drop');
      return;
    }
    app.board?.preview(null);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

async function onPlayerTap(pid) {
  const sel = app.sel;
  if (!sel || !myTurn()) return false;
  const c = R.CARDS[sel.k];
  if (c.type !== 'act' || c.target !== 'player') return false;
  if (!R.targets(targetState(), app.me.key, sel.k).includes(pid)) { toast('notTarget', 'bad'); return true; }
  let tool;
  if (c.fix && c.fix.length > 1) {
    const p = P(pid);
    const opts = [...c.fix].filter((x) => p.tools[x]);
    if (opts.length > 1) {
      tool = await new Promise((resolve) => {
        let done = false;
        const s = openSheet(`<h3>${esc(t('fixWhich'))}</h3><div class="tt-acts">${opts.map((x) => `<button class="pp-btn primary" data-tool="${x}">${R.TOOL_ICON[x]} ${esc(toolName(x))}</button>`).join('')}</div>`, { onClose: () => { if (!done) resolve(null); } });
        s.el.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => { done = true; closeSheet(); resolve(b.dataset.tool); }));
      });
      if (!tool) return true;
    }
  }
  if (sel.k === 'hswap' && !(await ask(t('swapQ'), esc(t('swapBody', { name: nm(pid) })), t('swapOk')))) return true;
  $('#players').classList.remove('open');
  playCard({ id: sel.id, target: pid, tool });
  return true;
}

function onCell(x, y, type) {
  if (peekOpen()) return;
  const sel = app.sel;
  if (!sel || !myTurn()) return;
  const c = R.CARDS[sel.k];
  const at = x + ',' + y;
  if (type !== 'mouse' && type !== 'drop' && app.pending !== at) {
    app.pending = at;
    sfx.select();
    if (c.type === 'path') app.board.preview(sel.k, sel.r, x, y);
    markPending();
    return;
  }
  app.pending = null;
  app.board.preview(null);
  if (c.type === 'path') playCard({ id: sel.id, x, y, r: sel.r });
  else if (c.target === 'cell') playCard({ id: sel.id, x, y });
}

function markPending() {
  $$('#board .hl').forEach((h) => h.classList.toggle('pending', app.pending === h.dataset.x + ',' + h.dataset.y));
  $('#selInfo .hint3')?.remove();
  if (app.pending) $('#selInfo').insertAdjacentHTML('beforeend', `<span class="hint2 hint3">${esc(t('sel_confirm'))}</span>`);
}

function onHover(cell) {
  const sel = app.sel;
  if (!sel || !myTurn() || R.CARDS[sel.k].type !== 'path' || !cell) { if (!app.pending) app.board?.preview(null); return; }
  app.board.preview(sel.k, sel.r, cell[0], cell[1]);
}

function onGoal(gi) {
  if (peekOpen()) return;
  const sel = app.sel;
  if (!sel || !myTurn() || sel.k !== 'survey') return;
  playCard({ id: sel.id, goal: gi });
}

function toolBadges(p) {
  const tl = Object.keys(R.TOOLS).map((k) => `<span class="tool ${p.tools?.[k] ? 'broken' : ''}" title="${esc(toolName(k))}${p.tools?.[k] ? ' · ' + esc(t('broken')) : ''}">${R.TOOL_ICON[k]}</span>`).join('');
  return `${tl}${p.shack ? `<span class="tool broken" title="${esc(t('shackled'))}">⛓️</span>` : ''}${p.pick ? `<span class="tool pick" title="${esc(t('pickReady'))}">🫳${p.pick > 1 ? p.pick : ''}</span>` : ''}`;
}

function upcoming(k) {
  const pub = app.pub;
  if (!pub || pub.phase !== 'play') return [];
  const order = pub.order.filter((id) => { const p = P(id); return p && !p.wait && !p.spectator; });
  const i = order.indexOf(pub.turn);
  if (i < 0) return [];
  const out = [];
  for (let j = 1; j <= Math.min(k, order.length - 1); j++) out.push(order[(i + j) % order.length]);
  return out;
}

function renderPlayers() {
  const pub = app.pub;
  const order = pub.order.length ? pub.order : pub.players.map((p) => p.id);
  const rest = pub.players.filter((p) => !order.includes(p.id));
  const intel = app.priv?.intel || {};
  const roles = pub.result?.roles;
  const nextId = upcoming(1)[0];
  const rows = [...order.map(P).filter(Boolean), ...rest].map((p) => {
    const turn = pub.phase === 'play' && pub.turn === p.id;
    const state = pub.phase !== 'play' ? '' : pub.await?.pid === p.id ? `<span class="pst">${esc(t('pst_report'))}</span>` : turn ? `<span class="pst">${esc(t(p.bot ? 'pst_think' : 'pst_dig'))}</span>` : p.id === nextId ? `<span class="pst next">${esc(t('pst_next'))}</span>` : '';
    const known = roles?.[p.id] || intel[p.id] || (p.id === app.me.key && app.showRole ? app.priv?.role : null);
    const lies = (pub.claims || []).filter((c) => c.pid === p.id && c.lie).length;
    const truths = (pub.claims || []).filter((c) => c.pid === p.id && c.lie === false).length;
    return `<div class="pl ${turn ? 'turn' : ''} ${p.id === app.me.key ? 'me' : ''} ${p.on || p.bot ? '' : 'off'} ${p.wait || p.spectator ? 'wait' : ''}" data-pid="${esc(p.id)}">
      ${avatar(p)}
      <div style="min-width:0"><div class="pn">${esc(p.name)}${p.id === pub.hostId ? ' 👑' : ''}${p.bot ? ` <small>${esc(t('bot'))}</small>` : ''}${known ? ` <span class="rk role-${known}" title="${esc(roleName(known))}">${R.ROLES[known].icon}</span>` : ''}${lies ? ` <span class="badge" title="${esc(t('liar'))}">🤥${lies > 1 ? lies : ''}</span>` : ''}${truths ? ` <span class="badge" title="${esc(t('honest'))}">✅${truths > 1 ? truths : ''}</span>` : ''}${state}</div>
        <div class="ps">${p.spectator ? `<small>${esc(t('pst_watch'))}</small>` : p.wait ? `<small>${esc(t('pst_wait'))}</small>` : `${toolBadges(p)}<span class="cards" title="${esc(t('cardsInHand', { n: p.cards }))}">🂠 ${p.cards}</span>`}</div></div>
      <div class="goldc" title="${esc(t('goldCount', { n: p.gold }))}">${p.gold}</div>
    </div>`;
  }).join('');
  if (setHtml($('#players'), rows)) updateSelection();
}

function renderHand() {
  const priv = app.priv;
  const hand = priv && priv.rid === app.pub.roundId ? priv.hand : [];
  const me = meP();
  const ids = hand.map((c) => c.id).join(',') + ':' + app.pub.phase + ':' + getLang();
  const el = $('#hand');
  el.classList.toggle('my-turn', myTurn());
  if (el._ids === ids) return;
  const prevIds = new Set((el._ids || '').split(':')[0].split(',').filter(Boolean).map(Number));
  const hadAny = prevIds.size > 0;
  el._ids = ids;
  if (!me || me.spectator || me.wait) {
    el.innerHTML = `<p class="empty">${esc(t(me?.spectator ? 'handWatch' : 'handWait'))}</p>`;
    return;
  }
  if (!hand.length) {
    el.innerHTML = `<p class="empty">${app.pub.phase === 'play' ? esc(t('handEmpty')) : ''}</p>`;
    return;
  }
  const mid = (hand.length - 1) / 2;
  el.innerHTML = hand.map((c, i) => {
    const d = R.CARDS[c.k];
    const o = i - mid;
    const fresh = hadAny && !prevIds.has(c.id) ? ' new' : '';
    const st = `style="--rot:${Math.max(-9, Math.min(9, o * 3)).toFixed(1)}deg;--dy:${Math.min(8, o * o * 2).toFixed(1)}px"`;
    const name = esc(cardName(c.k, R.CARDS));
    const rule = esc(cardRule(c.k, R.CARDS));
    if (d.type === 'path') return `<button class="tcard path ${d.dead ? 'dead' : ''}${fresh}" data-id="${c.id}" ${st} title="${rule}"><span class="art">${tileSvg(c.k, 0)}</span><span class="cn">${name}</span><span class="cr">${rule}</span></button>`;
    const a = actionArt(c.k);
    return `<button class="tcard ${a.tone}${fresh}" data-id="${c.id}" ${st} title="${rule}"><span class="art"><span class="ai">${a.icon}</span></span><span class="cn">${name}</span><span class="cr">${rule}</span></button>`;
  }).join('');
  if (app.sel && app.sel.r) { const a = el.querySelector(`.tcard[data-id="${app.sel.id}"] .art`); if (a) a.style.transform = 'rotate(180deg)'; }
  fitHand();
  updateSelection();
}

function fitHand() {
  const el = $('#hand');
  const hs = initHScroll(el);
  const cards = el.querySelectorAll('.tcard');
  const n = cards.length;
  if (n > 1) {
    const w = cards[0].offsetWidth;
    const avail = el.clientWidth - 30;
    const step = Math.max(w * 0.6, Math.min(w - 6, (avail - w) / (n - 1)));
    el.style.setProperty('--ml', `${(step - w).toFixed(1)}px`);
  }
  hs.update();
}
addEventListener('resize', () => { if (app.pub && app.pub.phase !== 'lobby') fitHand(); });

function renderRoleChip() {
  const role = app.priv?.role;
  const chip = $('#roleChip');
  const me = meP();
  if (!role || !me || me.spectator || me.wait || app.pub.phase === 'lobby') { chip.hidden = true; return; }
  chip.hidden = false;
  if (app.showRole) {
    chip.className = 'tt-role shown role-' + role;
    chip.innerHTML = `${R.ROLES[role].icon} ${esc(roleName(role))} <small>${esc(t('tapHide'))}</small>`;
  } else {
    chip.className = 'tt-role';
    chip.innerHTML = `🕵️ ${esc(t('yourRole'))} <small>${esc(t('tapPeek'))}</small>`;
  }
}

function renderStatus() {
  const pub = app.pub;
  const now = $('#now');
  const strip = $('#turnStrip');
  let line = '';
  let mine = false;
  let who = null;
  const me = meP();
  if (pub.phase === 'play' && pub.await) {
    who = P(pub.await.pid);
    mine = pub.await.pid === app.me.key;
    line = esc(mine ? t('now_report', { n: pub.await.goal + 1 }) : t('now_reportOther', { name: who?.name || '?', n: pub.await.goal + 1 }));
  } else if (pub.phase === 'play') {
    who = P(pub.turn);
    if (pub.turn === app.me.key) {
      mine = true;
      line = esc(R.canDig(me) ? t('now_myTurn') : me.shack ? t('now_myTurnShack') : t('now_myTurnBroken'));
    } else if (who) line = esc(me?.spectator ? t('now_watch') : me?.wait ? t('now_next') : t(who.bot ? 'now_waitBot' : 'now_wait', { name: who.name }));
  } else if (pub.phase === 'end') line = `${esc(t('now_end'))} <button class="sh-link" data-action="result">${esc(t('seeResults'))}</button>`;
  else if (pub.phase === 'over') line = `${esc(t('now_over'))} <button class="sh-link" data-action="final">${esc(t('finalResults'))}</button>`;
  setHtml(now, line);
  now.classList.toggle('idle', !mine);
  document.body.classList.toggle('sh-my-turn', mine && !calm());
  if (pub.phase === 'play' && who) {
    const next = upcoming(1)[0];
    strip.hidden = false;
    strip.className = 'sh-turn-strip' + (mine ? ' mine' : '');
    setHtml(strip, mine ? `<span>🔔 ${esc(t('turnYou'))}</span>` : `<span>${esc(who.avatar)} ${esc(t('turnOf', { name: who.name }))}</span>${next ? `<span>${esc(next === app.me.key ? t('nextYou') : t('nextUp', { name: P(next)?.name || '?' }))}</span>` : ''}`);
  } else strip.hidden = true;
  const ttl = mine ? `● ${t('turnYou')} ${t('docTitle')}` : t('docTitle');
  if (document.title !== ttl) document.title = ttl;
  const hand = $('#handWrap');
  const wait = pub.phase === 'play' && !mine && who ? t('now_wait', { name: who.name }) : '';
  if (hand.dataset.wait !== wait) hand.dataset.wait = wait;
}

function renderGame() {
  const pub = app.pub;
  if (!pub || pub.phase === 'lobby') return;
  if (!app.board) app.board = new Board($('#board'), { onCell, onGoal, onHover });
  $('#phaseTitle').textContent = t('round', { r: pub.round, n: pub.settings.rounds });
  $('#phaseSub').textContent = `🂠 ${t('deckLeft', { n: pub.deck })} · ${t('roomSub', { code: pub.code || app.code })}`;
  $('#phaseSub').title = t('deckTitle', { n: pub.deck });
  const lit = new Set([...R.reach(boardState())].map((id) => id.split('#')[0]));
  app.board.render(pub, app.priv, { lit, claims: pub.claims || [] });
  renderPlayers();
  renderHand();
  renderRoleChip();
  renderStatus();
  if (app.sel) updateSelection();
  if (pub.phase === 'over' && app.resultsView) renderFinal();
}

let hurryBtn = null;
function hurryTick(p) {
  const el = $('#timer');
  if (!hurryBtn) hurryBtn = initHurry({ mount: el.parentNode, before: el, onHurry: () => { if (app.pub?.hkey) app.host.act({ a: 'hurry', k: app.pub.hkey }); } });
  let key = null;
  let name = '';
  if (p && isHost() && p.phase === 'play' && p.hkey && !$('#game').hidden) {
    const who = P(p.await ? p.await.pid : p.turn);
    if (who && !who.bot && who.on !== false && who.id !== app.me.key) { key = p.hkey; name = who.name; }
  }
  hurryBtn.update(key, name);
}

function timerLoop() {
  const p = app.pub;
  const el = $('#timer');
  hurryTick(p);
  if ($('#game').hidden) document.body.classList.remove('sh-my-turn');
  if (!p || !p.left || p.phase !== 'play' || $('#game').hidden) { el.hidden = true; updateResultTimer(); return; }
  if (p.await && p.await.pid !== app.me.key && !p.settings.turnSecs) { el.hidden = true; return; }
  const rem = Math.max(0, p.left - (performance.now() - app.recvAt));
  const sec = Math.ceil(rem / 1000);
  el.hidden = false;
  el.querySelector('b').textContent = sec;
  el.querySelector('i').style.transform = `scaleX(${p.dur ? Math.min(1, rem / p.dur).toFixed(3) : 0})`;
  const urgent = sec <= 8 && (myTurn() || p.await?.pid === app.me.key);
  el.classList.toggle('warn', sec <= 8);
  if (urgent && sec !== app.lastTickSec && sec > 0) { app.lastTickSec = sec; sfx.tick(); }
}
setInterval(timerLoop, 250);

function openScore() {
  const pub = app.pub;
  if (!pub) return;
  const list = pub.players.filter((p) => !p.spectator).slice().sort((a, b) => b.gold - a.gold);
  const any = list.some((p) => p.gold);
  openSheet(`<h3>🏆 ${esc(t('scoreboard'))}</h3>${any ? '' : `<p class="sh-fine">${esc(t('noScores'))}</p>`}<div class="tt-score">${list.map((p, i) => `<div class="row"><span class="rk">${i === 0 && p.gold ? '👑' : i + 1}</span>${avatar(p)}<b>${esc(p.name)}</b><span class="sc">${p.gold} 💰</span></div>`).join('')}</div>
    ${(pub.hist || []).length ? `<div class="tt-hist">${pub.hist.map((h) => `<span>${h.round}. ${h.side === 'dig' ? '💰 ' + esc(t('histDig')) : '🗡️ ' + esc(t('histTrt'))}</span>`).join('')}</div>` : ''}
    <div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
}

function menuHtml() {
  const p = app.pub;
  const q = qualityMode();
  const others = p ? p.players.filter((x) => x.id !== app.me.key) : [];
  const host = isHost() && p;
  return `<div class="tt-menu"><h3>☰ ${esc(t('menu'))}</h3>
    <div class="sh-set">
      <div class="sh-setrow"><span>${esc(t('menuLang'))}</span><div class="sh-seg"><button data-m="zh" class="${getLang() === 'zh' ? 'on' : ''}">中文</button><button data-m="en" class="${getLang() === 'en' ? 'on' : ''}">English</button></div></div>
      <div class="sh-setrow"><span>${esc(t('menuSound'))}</span><button class="sh-tog ${getSfxVolume() > 0 ? 'on' : ''}" data-m="sfx"></button></div>
      <div class="sh-setrow"><span>${esc(t('menuMusic'))}</span><button class="sh-tog ${getMusicVolume() > 0 ? 'on' : ''}" data-m="music"></button></div>
      <div><div class="sh-setrow" style="margin-bottom:6px"><span>${esc(t('menuQuality'))}</span></div><div class="sh-seg">${['auto', 'high', 'med', 'low'].map((m) => `<button data-q="${m}" class="${q === m ? 'on' : ''}">${esc(t('q_' + m))}</button>`).join('')}</div></div>
    </div>
    ${host && p.phase !== 'lobby' ? `<div class="tt-h">${esc(t('hostTools'))}</div><div class="tt-hbtns">
      ${p.phase === 'end' ? `<button class="pp-btn small primary" data-h="next">${esc(t('h_next'))}</button>` : ''}
      ${p.phase === 'play' && p.turn !== app.me.key ? `<button class="pp-btn small ghost" data-h="skip">${esc(t('h_skip'))}</button>` : ''}
      <button class="pp-btn small ghost" data-h="addbot">${esc(t('h_bot'))}</button>
      <button class="pp-btn small ghost" data-action="invite">🔗 ${esc(t('invite'))}</button>
      <button class="pp-btn small danger" data-h="lobby">${esc(t('h_end'))}</button></div>
      <div class="tt-plist">${others.map((x) => `<div class="row">${avatar(x)}<span>${esc(x.name)}${x.on || x.bot ? '' : ` · ${esc(t('away'))}`}</span><button class="pp-btn small ghost" data-kick="${esc(x.id)}">${esc(t('kickBtn'))}</button></div>`).join('') || `<p class="sh-fine">${esc(t('nobody'))}</p>`}</div>` : ''}
    <div class="tt-acts"><button class="pp-btn ghost" data-action="rules">${esc(t('menuRules'))}</button><button class="pp-btn ghost" data-action="leave">${esc(t('menuLeave'))}</button></div>
    <div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div></div>`;
}

function openMenu() {
  const s = openSheet(menuHtml(), { cls: 'tt-menusheet' });
  s.el.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    const q = e.target.closest('[data-q]')?.dataset.q;
    const h = e.target.closest('[data-h]')?.dataset.h;
    if (m === 'zh' || m === 'en') setLang(m);
    else if (m === 'sfx') setSfxVolume(getSfxVolume() > 0 ? 0 : 0.9);
    else if (m === 'music') { setMusicVolume(getMusicVolume() > 0 ? 0 : 0.45); kickMusic(); }
    else if (q) setQualityMode(q);
    else if (h === 'next') { closeSheet(); app.host.act({ a: 'next' }); return; }
    else if (h === 'skip') { closeSheet(); app.host.act({ a: 'skip' }); return; }
    else if (h === 'addbot') { app.host.act({ a: 'bot' }); toast(t('h_bot')); }
    else if (h === 'lobby') {
      closeSheet();
      if (await ask(t('endQ'), esc(t('endBody')), t('endOk'), true)) app.host.act({ a: 'lobby' });
      return;
    } else return;
    ui('tap');
    if (cur === s) s.el.innerHTML = menuHtml();
  });
}

function rulesSheet() {
  const pk = R.PACKS.map((p) => `<li><b>${p.icon} ${esc(packName(p.id))}</b>: ${esc(packDesc(p.id))}</li>`).join('');
  openSheet(`<div class="tt-rules"><h3>${esc(t('rulesTitle'))}</h3>
    <p>${t('rules1')}</p>
    <h4>${esc(t('rulesTurn'))}</h4><ol><li>${t('rulesT1')}</li><li>${t('rulesT2')}</li><li>${t('rulesT3')}</li></ol>
    <h4>${esc(t('rulesSurvey'))}</h4><p>${t('rulesS1')}</p><p>${t('rulesS2')}</p><p>${t('rulesS3')}</p>
    <h4>${esc(t('rulesBig'))}</h4><p>${t('rulesB1')}</p>
    <h4>${esc(t('rulesPacks'))}</h4><ul>${pk}</ul>
    <div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('gotIt'))}</button></div></div>`);
}

function creditsSheet() {
  openSheet(`<div class="tt-rules"><h3>${esc(t('creditsTitle'))}</h3><p>${t('credits1')}</p><p>${t('credits2')}</p><p class="sh-fine">${esc(t('credits3'))}</p><div class="tt-acts"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div></div>`);
}

document.addEventListener('click', async (e) => {
  unlockAudio();
  kickMusic();
  if (e.target.closest('.pp-sheet [data-close]')) { closeSheet(); return; }
  const av = e.target.closest('[data-av]');
  if (av) {
    app.me.avatar = av.dataset.av;
    saveMe();
    $$('[data-av]').forEach((b) => b.classList.toggle('on', b === av));
    renderHome();
    sfx.pop();
    return;
  }
  const col = e.target.closest('[data-col]');
  if (col) {
    app.me.color = col.dataset.col;
    saveMe();
    $$('[data-col]').forEach((b) => b.classList.toggle('on', b === col));
    renderHome();
    sfx.select();
    return;
  }
  const pre = e.target.closest('[data-preset]');
  if (pre && isHost()) {
    const pr = PRESETS.find((x) => x.id === pre.dataset.preset);
    if (pr) { ui('stamp'); app.host.act({ a: 'settings', patch: pr.patch }); }
    return;
  }
  const pack = e.target.closest('[data-pack]');
  if (pack && isHost() && app.pub?.phase === 'lobby') {
    const s = new Set(app.pub.settings.packs);
    if (s.has(pack.dataset.pack)) s.delete(pack.dataset.pack); else s.add(pack.dataset.pack);
    ui('tap');
    app.host.act({ a: 'settings', patch: { packs: [...s] } });
    return;
  }
  const st = e.target.closest('[data-set]');
  if (st && isHost() && app.pub?.phase === 'lobby') { changeSetting(st.dataset.set, Number(st.dataset.d)); return; }
  const tg = e.target.closest('[data-tog]');
  if (tg && isHost() && app.pub?.phase === 'lobby') { ui('tap'); app.host.act({ a: 'settings', patch: { [tg.dataset.tog]: !app.pub.settings[tg.dataset.tog] } }); return; }
  const kick = e.target.closest('[data-kick]');
  if (kick && isHost()) {
    const x = P(kick.dataset.kick);
    closeSheet();
    if (x && await ask(t('removeQ'), esc(t('removeBody', { name: x.name })), t('remove'), true)) app.host.act({ a: 'kick', pid: x.id });
    return;
  }
  const vb = e.target.closest('[data-voice]');
  if (vb) { playVoice(vb.dataset.voice); return; }
  const react = e.target.closest('[data-react]');
  if (react) {
    send({ t: 'react', e: react.dataset.react });
    if (app.role === 'client') { const c = center(react); floatText(c.x, c.y, react.dataset.react, { size: 30 }); }
    return;
  }
  const handCard = e.target.closest('#hand .tcard');
  if (handCard) { if (performance.now() > suppressClick) selectCard(Number(handCard.dataset.id)); return; }
  const pl = e.target.closest('.pl');
  if (pl && await onPlayerTap(pl.dataset.pid)) return;
  const b = e.target.closest('[data-action]');
  if (!b) {
    if (!e.target.closest('#players') && window.matchMedia('(max-width: 820px), (orientation: landscape) and (max-height: 560px)').matches && !e.target.closest('.tt-dock')) $('#players').classList.remove('open');
    return;
  }
  switch (b.dataset.action) {
    case 'lang': setLang(getLang() === 'zh' ? 'en' : 'zh'); break;
    case 'avatar': openAvatar(); break;
    case 'create': if (needName()) beginHost(null); break;
    case 'join': {
      if (!needName()) return;
      const code = $('#codeIn').value.trim().toUpperCase();
      if (!/^[A-Z0-9]{5}$/.test(code)) { toast('badCode', 'bad'); return; }
      beginJoin(code);
      break;
    }
    case 'resume': { const s = savedHost(); if (s) beginHost(s); break; }
    case 'forget': clearSavedHost(); $('#resumeBox').hidden = true; break;
    case 'credits': creditsSheet(); break;
    case 'rules': rulesSheet(); break;
    case 'invite': openInvite(); break;
    case 'custom': openCustom(); break;
    case 'togglecode': app.codeShown = !app.codeShown; if (app.pub) renderLobby(); break;
    case 'copy': copyInvite(); break;
    case 'share':
      if (navigator.share) navigator.share({ title: t('gameName'), text: `${t('inviteMsg')} ${app.code}`, url: inviteUrl() }).catch(() => {});
      else copyInvite();
      break;
    case 'start': {
      b.disabled = true;
      b.dataset.busy = '1';
      b.textContent = t('dealing');
      ui('stamp');
      const err = await app.host.act({ a: 'start' });
      delete b.dataset.busy;
      if (err) { renderLobby(); toast('err_few', 'bad'); }
      break;
    }
    case 'addbot': app.host.act({ a: 'bot' }); break;
    case 'next': closeSheet(); app.host.act({ a: 'next' }); break;
    case 'again': app.host.act({ a: 'lobby' }); app.host.act({ a: 'start' }); break;
    case 'tolobby': app.host.act({ a: 'lobby' }); break;
    case 'seeboard': app.resultsView = false; $('#results').hidden = true; document.body.classList.remove('tt-over'); app.board?.fit(true); break;
    case 'result': showResult(); break;
    case 'final': showFinal(); break;
    case 'board': openScore(); break;
    case 'menu': openMenu(); break;
    case 'chat': promptText(t('chatTitle'), t('chatPh')).then((v) => { if (v) send({ t: 'chat', text: v }); }); break;
    case 'role': app.showRole = !app.showRole; ui('peel'); renderRoleChip(); $('#players')._h = ''; renderPlayers(); break;
    case 'rotate': rotateSel(); break;
    case 'cancel': clearSel(); break;
    case 'playself': if (app.sel && myTurn()) playCard({ id: app.sel.id }); break;
    case 'discard': if (app.sel && myTurn()) playCard({ id: app.sel.id, discard: true }); break;
    case 'fit': app.board?.fit(true); break;
    case 'zin': app.board?.zoom(1.25); break;
    case 'zout': app.board?.zoom(0.8); break;
    case 'players': $('#players').classList.toggle('open'); break;
    case 'leave': {
      closeSheet();
      if (await ask(t('leaveQ'), esc(isHost() ? t('leaveHost') : t('leaveGuest')), t('leave'), true)) leaveRoom(false);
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
window.addEventListener('resize', () => { if (app.board && app.pub && app.pub.phase !== 'lobby' && Date.now() - app.board.lastUser > 3000) app.board.fit(false); });

onLang(() => {
  applyStatic();
  sideTitles();
  renderHome();
  if (app.raw) {
    app.pub = localize(app.raw);
    if (app.pub.phase === 'lobby') renderLobby();
    else renderGame();
  }
  if (cur && cur.el.classList.contains('tt-menusheet')) cur.el.innerHTML = menuHtml();
  else if (cur && cur.el.classList.contains('tt-customsheet')) openCustom();
});

onSfx(duck);
applyStatic();
initPwa({ toast });
applyStatic();
setupHandDrag();
renderHome();
mountChat($('#sideChat'));
sideTitles();
sideLog(null);
hit('visit');

const seat = store('s', 'tt-seat');
const urlCode = (params.get('room') || '').toUpperCase();
const saved = savedHost();
if (saved && urlCode === saved.code && saved.me?.key === app.me.key) beginHost(saved);
else if (seat && urlCode && seat.code === urlCode && app.me.name) beginJoin(urlCode);

window.__tt = app;

initFeedback({ game: 'tunnel-traitors' });
initVoice({ talkSelector: '.pl', me: () => app.me.key, enabled: () => !!app.pub && !!(app.host || app.client), players: () => app.pub?.players || [], toast });
initQuality({ key: 'tt-quality' });
