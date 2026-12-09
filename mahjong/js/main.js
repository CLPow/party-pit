import { initVoice, isInCall, leaveCall } from '../../shared/voice.js';
import { initQuality, qualityMode, setQualityMode } from '../../shared/perf.js';
import { initFeedback } from '../../shared/feedback.js';
import { initLobby } from '../../shared/lobby.js';
import { qrSvg } from '../../shared/qr.js';
import { isDesk, onFormFactor } from '../../shared/ff.js';
import { logo } from '../../shared/logos.js';
import { t, getLang, toggleLang, onLang, applyI18n } from '../../shared/i18n.js';
import { note, tilt, ui } from '../../shared/paper.js';
import { joinHost, randomCode, RELAY_URL } from './net.js';
import { startHost, savedHost, clearSavedHost } from './host.js';
import { MAX_PLAYERS, tableSizes, CAPS } from './room.js';
import { RS } from './hand.js';
import { RULES, rsName, fanName, FAN_TABLE } from './strings.js';
import { app, $, $$, esc, setHtml, P, isHost, rawName, nm, av, hooks, voiceAllowed } from './state.js';
import { mountSprite, tile } from './tiles.js';
import { renderRail } from './rail.js';
import { renderGame, renderResults, timerTick, bindRack, claimClick, boardSheetHtml, titleCard } from './view.js';
import { sfx, buzz, unlockAudio, getSfxVolume, setSfxVolume } from './fx.js';
import { initPwa, keepAwake } from './pwa.js';

const EMOJI = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄', '🐯', '🐧', '🐨', '🐵', '🦉', '🐳'];
const COLORS = ['#2e86de', '#14b5d6', '#ff5c8a', '#ffd166', '#06d6a0', '#ff8c42', '#8e6cff', '#ef476f'];
const NAMES_ZH = ['阿明', '小美', '阿强', '靓仔', '肥仔', '小龙', '阿花', '大头', '咸鱼', '奶茶', '榴莲', '拉茶', '阿杰', '小乐'];
const NAMES_EN = ['Ah Ming', 'Mei Mei', 'Jason', 'Leng Zai', 'Durian', 'Teh Tarik', 'Kopi', 'Ah Boy', 'Milo', 'Roti', 'Cendol', 'Satay'];
const PRESETS = [
  { id: 'my', icon: '🌺', patch: { mode: 'classic', rs: 'my4', minFan: 3, cap: 10 } },
  { id: 'hk', icon: '🀄', patch: { mode: 'classic', rs: 'hk', minFan: 3, cap: 10 } },
  { id: 'tw', icon: '🀅', patch: { mode: 'classic', rs: 'tw', minFan: 0, cap: 0 } },
  { id: 'rush', icon: '⚡', patch: { mode: 'rush' } },
];
const LISTS = { minFan: [0, 1, 2, 3, 4, 5, 6, 8], cap: CAPS, claimSecs: [3, 4, 5, 6, 8, 10], turnSecs: [0, 10, 15, 20, 30, 45], rounds: [1, 2, 4], minutes: [15, 20, 30, 45, 60, 90], beatSecs: [4, 5, 6, 8, 10], rushRounds: [3, 5, 8, 10] };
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
  const saved = store('l', 'mj-me') || {};
  let key = store('s', 'mj-key');
  if (!key) { key = rid(); store('s', 'mj-key', key); }
  return { key, name: saved.name || '', emoji: saved.emoji || EMOJI[Math.floor(Math.random() * EMOJI.length)], color: saved.color || COLORS[Math.floor(Math.random() * COLORS.length)], where: saved.where || 'here' };
}
app.me = loadMe();
app.prefs = { win: false, pass: false, hint: true, ...(store('l', 'mj-prefs') || {}) };

function hit(kind, extra = {}) {
  if (params.has('nohit')) return;
  try { fetch(RELAY_URL + '/hit', { method: 'POST', body: JSON.stringify({ game: 'mahjong', kind, name: app.me.name || '', wd: navigator.webdriver ? 1 : 0, ...extra }), keepalive: true, mode: 'cors' }).catch(() => {}); } catch { /* offline */ }
}

const toast = (msg) => note(msg);

function modal(html, { tag = null, wide = false } = {}) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'pp-sheet-back mj-sheet';
  back.innerHTML = `<div class="pp-sheet ${wide ? 'wide' : ''}">${html}</div>`;
  const at = Date.now();
  back.addEventListener('click', (e) => { if (e.target === back && Date.now() - at > 450) closeModal(); });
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
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && app.modal) closeModal(); });

function show(screen) {
  for (const id of ['home', 'lobby', 'table']) document.getElementById(id).hidden = id !== screen;
  if (screen !== 'table') { keepAwake(false); document.body.classList.remove('sh-my-turn'); }
}

function applyStatic() {
  applyI18n();
  $$('[data-langbtn]').forEach((b) => { b.textContent = getLang() === 'zh' ? 'EN' : '中文'; });
  $('#heroLogo').setAttribute('aria-label', t('gameName'));
  document.title = t('docTitle');
}

const randName = () => {
  const list = getLang() === 'en' ? NAMES_EN : NAMES_ZH;
  return list[Math.floor(Math.random() * list.length)] + (10 + Math.floor(Math.random() * 90));
};

function renderHow() {
  const art = [
    `<div class="hw-art">${tile(31, 'md')}${tile(32, 'md r2')}</div>`,
    `<div class="hw-art">${[10, 11, 12].map((c) => tile(c, 'sm')).join('')}</div>`,
    `<div class="hw-art"><span class="hw-btn">${esc(t('cl_pung'))}</span></div>`,
    `<div class="hw-art"><span class="hw-sticker">${esc(t('cl_win'))}</span></div>`,
  ];
  setHtml($('#howto'), `<h2>${esc(t('howTitle'))}</h2><ol class="how-steps">${[1, 2, 3, 4].map((i) => `<li style="--tilt:${tilt('how' + i, 2).toFixed(2)}deg">${art[i - 1]}<div><b>${esc(t('how' + i))}</b><p>${esc(t('how' + i + 'd'))}</p></div></li>`).join('')}</ol>`);
}

function placeHomeHero() {
  const grid = $('#home .sh-home-grid');
  const card = $('#home .home-card');
  let hero = $('#homeHero');
  if (!hero) {
    hero = document.createElement('div');
    hero.id = 'homeHero';
    hero.className = 'home-hero';
    hero.innerHTML = '<div class="hh-fan" aria-hidden="true"></div>';
    grid.prepend(hero);
  }
  const parts = [$('#heroLogo'), $('#home .sh-gname'), $('#home .sh-tagline')];
  const side = isDesk() || document.documentElement.classList.contains('ff-land');
  const target = side ? hero : card;
  if (parts[0].parentElement !== target) {
    const ref = side ? hero.firstChild : card.firstChild;
    parts.forEach((el) => target.insertBefore(el, ref));
  }
  setHtml(hero.querySelector('.hh-fan'), [5, 13, 22, 31, 41, 27, 33].map((c, i) => `<div class="lf" style="--i:${i - 3}">${tile(c, 'fan')}</div>`).join(''));
}

function renderHome() {
  if (!$('#heroLogo').firstChild) $('#heroLogo').innerHTML = logo('mahjong');
  placeHomeHero();
  if (!app.me.name) { app.me.name = randName(); saveMe(true); }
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
  renderHow();
}

addEventListener('resize', () => { if (!$('#home').hidden) placeHomeHero(); });
onFormFactor(() => { placeHomeHero(); if (app.pub && app.pub.phase !== 'lobby') { renderGame(); renderRail(); } });

function saveMe(keepInput) {
  if (!keepInput) app.me.name = $('#nameIn').value.trim().slice(0, 20);
  store('l', 'mj-me', { name: app.me.name, emoji: app.me.emoji, color: app.me.color, where: app.me.where });
}

function needName() {
  saveMe();
  if (app.me.name) return true;
  toast(t('needName'));
  $('#nameIn').focus();
  return false;
}

function setUrl(code, display) {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code);
  else u.searchParams.delete('room');
  if (display) u.searchParams.set('screen', '1');
  else u.searchParams.delete('screen');
  history.replaceState(null, '', u);
}

function resetView() {
  app.seq = -1;
  app.tseq = -1;
  app.pub = null;
  app.tbl = null;
  app.priv = {};
  app.inGame = false;
  app.lift = null;
  app.lastLn = -1;
  app.lastTid = null;
  app.winShown = '';
  app.resultsFor = 0;
  app.turnKey = '';
  app.wasMine = false;
  app.rushKey = '';
  closeModal();
  $('#winBox').hidden = true;
}

function beginHost(resume) {
  const code = resume ? resume.code : randomCode();
  if (resume) app.me.key = resume.me.key;
  store('s', 'mj-key', app.me.key);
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
    onUpdate: (pub, tbl, priv) => {
      app.recvAt = performance.now();
      if (tbl) { app.tbl = tbl; app.trecvAt = app.recvAt; } else if (pub.phase !== 'play' || pub.mode === 'rush') app.tbl = null;
      app.priv = priv || {};
      app.precvAt = app.recvAt;
      app.privN++;
      onPub(pub);
    },
    onFx,
    onReady: () => { syncPrefs(); },
    onError: () => toast(t('cantReach')),
    onToast: () => toast(t('needMore1')),
  });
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
        if (!app.welcomed) { toast(display ? t('tvOn') : t('joined')); if (!display) { hit('join', { room: code }); syncPrefs(); } }
        app.welcomed = true;
        if (m.spectator) toast(t('spectate'));
      } else if (m.t === 'state') {
        if (m.seq < app.seq && m.seq > 2) return;
        app.seq = m.seq;
        app.recvAt = performance.now();
        if (m.pub.phase !== 'play' || m.pub.mode === 'rush') app.tbl = null;
        onPub(m.pub);
      } else if (m.t === 'tbl') {
        if (m.seq < app.tseq && m.seq > 2) return;
        app.tseq = m.seq;
        app.tbl = m.tbl;
        app.trecvAt = performance.now();
        if (app.pub && app.pub.phase === 'play') { renderGame(); renderRail(); }
      } else if (m.t === 'hand') {
        const { t: _t, ...rest } = m;
        app.priv = rest;
        app.precvAt = performance.now();
        app.privN++;
        if (app.pub && app.pub.phase === 'play') renderGame();
      } else if (m.t === 'fx') onFx(m);
      else if (m.t === 'rejoin') join();
      else if (m.t === 'kicked') { toast(t('kicked')); leaveRoom(true); }
      else if (m.t === 'err') errToast(m.err);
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
  try { if (isInCall()) leaveCall(true); } catch { /* voice idle */ }
  app.role = null;
  app.code = null;
  app.display = false;
  document.body.classList.remove('is-host', 'sh-my-turn', 'display', 'phys', 'rush-mode');
  resetView();
  setUrl(null);
  applyStatic();
  renderHome();
  show('home');
}

function errToast(e) {
  if (!e || e === 'stale') return;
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
  const m = { t: 'act', a, hn: app.tbl?.handNo, ...extra };
  if (app.pub.mode === 'rush' || a === 'prefs' || a === 'watch') delete m.hn;
  const res = send(m);
  if (res) errToast(res);
  if (app.role === 'client' && a !== 'prefs' && a !== 'watch') {
    const n0 = app.privN;
    setTimeout(() => { if (app.client && app.privN === n0) app.client.send({ ...m, retry: 1 }); }, 2200);
  }
  return res;
}

function syncPrefs() {
  const m = { t: 'act', a: 'prefs', win: app.prefs.win, pass: app.prefs.pass };
  if (app.role === 'host') app.host?.act(m);
  else app.client?.send(m);
}

hooks.act = act;
hooks.send = send;
hooks.toast = toast;
hooks.modal = modal;
hooks.closeModal = closeModal;
hooks.modalTag = modalTag;

function onFx(m) {
  if (m.k === 'react') {
    const el = document.querySelector(`[data-pid="${CSS.escape(m.from)}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = 'floater';
    f.textContent = m.e;
    f.style.left = `${Math.max(20, Math.min(innerWidth - 20, r.left + r.width / 2))}px`;
    f.style.top = `${Math.max(60, r.top + 6)}px`;
    $('#fly').appendChild(f);
    setTimeout(() => f.remove(), 1500);
  }
  if (m.k === 'chat') toast(`${nm(m.from)}: ${m.text}`);
}

function onPub(pub) {
  app.pub = pub;
  if (pub.phase === 'lobby') {
    app.inGame = false;
    app.resultsFor = 0;
    app.tbl = null;
    $('#winBox').hidden = true;
    show('lobby');
    renderLobby();
    refreshCustom();
    checkVoice();
    return;
  }
  if (!app.inGame) {
    app.inGame = true;
    app.lastLn = -1;
    const me = P(app.me.key);
    if (me && !me.spectator) hit('game', { room: pub.code, players: pub.players.filter((p) => !p.bot && !p.spectator).length });
    if (pub.phase === 'play') {
      const sz = pub.tables.map((x) => x.n);
      titleCard({ icon: pub.mode === 'rush' ? '⚡' : '🀄', title: pub.mode === 'rush' ? t('modeRush') : t('tcStart'), sub: pub.mode === 'rush' ? t('rushGo') : sz.length > 1 ? t('tcTables', { s: sz.join(' + ') }) : rsName(pub.tables[0]?.rs || pub.settings.rs) });
    }
  }
  if (app.modal && ['custom', 'invite'].includes(modalTag())) closeModal();
  if (modalTag() === 'board') { const el = app.modal.el.querySelector('.pp-sheet'); if (el) setHtml(el, boardSheetHtml()); }
  show('table');
  keepAwake(pub.phase === 'play');
  renderGame();
  renderRail();
  checkVoice();
}

function inviteUrl(display) { return `${location.origin}${location.pathname}?room=${app.code}${display ? '&screen=1' : ''}`; }

function curPreset(st) {
  if (st.mode === 'rush') return 'rush';
  const p = PRESETS.find((x) => x.patch.mode === 'classic' && x.patch.rs === st.rs && x.patch.minFan === st.minFan && x.patch.cap === st.cap);
  return p ? p.id : 'custom';
}

function seatedN() { return app.pub.players.filter((x) => !x.spectator && !x.fill).length; }

function planText(n, st) {
  if (st.mode === 'rush') return t('planRush', { n });
  const sizes = tableSizes(n, st.fill3);
  if (!sizes.length) return '';
  const bots = sizes.reduce((a, b) => a + b, 0) - n;
  return t(sizes.length > 1 ? 'planTables' : 'planOne', { s: sizes.join(' + '), k: sizes.length }) + (bots ? t('planBots', { n: bots }) : '');
}

function renderLobby() {
  const p = app.pub;
  applyStatic();
  $('#topCode').innerHTML = `<span class="${app.codeShown ? '' : 'blur'}">${esc(app.code || p.code)}</span> 👁`;
  const seated = p.players.filter((x) => !x.spectator && !x.fill);
  const n = seated.length;
  const st = p.settings;
  $('#lobbyCount').textContent = `${n}/${MAX_PLAYERS}`;
  const want = st.mode === 'rush' ? Math.max(6, n + 2) : Math.max(4, Math.ceil((n + 1) / 4) * 4);
  const empties = Math.max(0, Math.min(MAX_PLAYERS, want) - n);
  const hyb = st.play === 'hybrid';
  setHtml($('#lobbyPlayers'), seated.map((x) => `<div class="sh-seat vt ${x.id === app.me.key ? 'me' : ''} ${!x.on && !x.bot ? 'off' : ''}" data-pid="${esc(x.id)}" style="--tilt:${tilt(x.id, 1.5).toFixed(2)}deg">${av(x)}<span class="nm">${esc(rawName(x))}</span><span class="tg">${x.id === p.hostId ? '👑' : ''}${x.bot ? '🤖' : ''}${hyb && !x.bot ? (x.where === 'away' ? '🌐' : '📍') : ''}</span>${isHost() && x.id !== app.me.key ? `<button class="x" data-kick="${esc(x.id)}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div>`).join('')
    + Array.from({ length: empties }, () => `<div class="sh-seat empty"><span class="pp-avatar ghost">＋</span><span class="nm">${esc(t('emptySeat'))}</span><span class="tg"></span></div>`).join(''));
  const sizes = st.mode === 'rush' ? [] : tableSizes(Math.max(1, n), st.fill3);
  setHtml($('#tablePlan'), `<div class="tp-line">${esc(planText(Math.max(1, n), st))}</div>${sizes.length > 1 ? `<div class="tp-tables">${sizes.map((k, i) => `<span class="tp" style="--tilt:${tilt('tp' + i, 2).toFixed(2)}deg"><b>${i + 1}</b>${tile(-1, 'xs').repeat(k)}</span>`).join('')}</div>` : ''}${hyb ? `<div class="where-row"><span>${esc(t('whereQ'))}</span><button class="pp-chip ${P(app.me.key)?.where !== 'away' ? 'on' : ''}" data-where="here">📍 ${esc(t('whereHere'))}</button><button class="pp-chip ${P(app.me.key)?.where === 'away' ? 'on' : ''}" data-where="away">🌐 ${esc(t('whereAway'))}</button></div>` : ''}`);
  const cur = curPreset(st);
  const ro = isHost() ? '' : 'ro';
  setHtml($('#presets'), PRESETS.map((pr) => `<button class="sh-pre ${cur === pr.id ? 'on' : ''} ${ro}" data-preset="${pr.id}"><span class="ic">${pr.icon}</span><b>${esc(t('p_' + pr.id))}</b><small>${esc(t('p_' + pr.id + 'd'))}</small></button>`).join('')
    + `<button class="sh-pre custom ${cur === 'custom' ? 'on' : ''}" data-action="custom"><span class="ic">⚙️</span><b>${esc(t('custom'))}</b><small>${esc(t(cur === 'custom' ? 'customOn' : 'customSub'))}</small></button>`);
  const playIc = { online: '🌐', physical: '🏠', hybrid: '🔀' };
  const chips = [`<button class="pp-chip on ${ro}" data-action="custom">${playIc[st.play]} ${esc(t('play_' + st.play))}</button>`];
  if (st.mode === 'classic') {
    chips.push(`<button class="pp-chip ${ro}" data-action="custom">${esc(rsName(st.rs))}</button>`);
    chips.push(`<button class="pp-chip ${ro}" data-action="custom">${esc(st.minFan ? t(st.rs === 'tw' ? 'minTai' : 'minFan', { n: st.minFan }) : t('noMin'))}${st.cap ? ' · ' + esc(t('capN', { n: st.cap })) : ''}</button>`);
    chips.push(`<button class="pp-chip ${ro}" data-action="custom">⏱ ${esc(st.length === 'timer' ? t('lenTimer', { m: st.minutes }) : t('lenRounds' + st.rounds))}</button>`);
  } else {
    chips.push(`<button class="pp-chip ${ro}" data-action="custom">⏱ ${esc(t('beatN', { s: st.beatSecs }))}</button>`, `<button class="pp-chip ${ro}" data-action="custom">${esc(t('roundsN', { n: st.rushRounds }))}</button>`);
  }
  if (p.displays) chips.push(`<span class="pp-chip">📺 ${esc(t('tvCount', { n: p.displays }))}</span>`);
  setHtml($('#lobbyChips'), chips.join(''));
  setHtml($('#lobbyFan'), [0, 13, 22, 31, 41].map((c, i) => `<div class="lf" style="--i:${i - 2}">${tile(c, 'fan')}</div>`).join(''));
  const need = st.mode === 'rush' ? 2 : 1;
  const short = Math.max(0, need - n);
  $('#startBtn').disabled = short > 0;
  $('#startWhy').textContent = short ? t('needMore', { n: short }) : st.mode === 'rush' ? t('readyRush', { n }) : t('readyGo', { n, s: planText(n, st) });
  if (app.display) $('#guestWhy').textContent = t('tvLobby');
  lobbyUi().update();
}

let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'mahjong',
      name: () => t('gameName'),
      tagline: () => t('tagline'),
      code: () => app.code || app.pub?.code || '',
      link: () => inviteUrl(),
      shown: () => app.codeShown,
      toggleShown: () => { app.codeShown = !app.codeShown; if (app.pub) renderLobby(); },
      count: () => (app.pub?.players || []).filter((x) => !x.spectator && !x.fill).length,
      min: () => (app.pub?.settings.mode === 'rush' ? 2 : 1),
      host: () => isHost(),
      me: () => app.me.key,
      players: () => (app.pub?.players || []).filter((x) => !x.fill),
      invite: () => openInvite(),
      previewFrom: '#howto',
    });
  }
  return lobbyRef;
}

function openInvite() {
  const url = inviteUrl();
  const msg = `${t('inviteMsg')} ${app.code} ${url}`;
  const card = modal(`<h2>🔗 ${esc(t('invite'))}</h2><div class="inv-code">${esc(app.code)}</div><div id="invQr" class="qr"></div><div class="sh-actions"><a class="pp-btn wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="pp-btn primary" data-m="copy">${esc(t('copyLink'))}</button>${navigator.share ? `<button class="pp-btn ghost" data-m="share">${esc(t('share'))}</button>` : ''}</div><p class="sh-fine">📺 ${esc(t('tvHint'))} <button class="sh-link" data-m="copytv">${esc(t('copyTv'))}</button></p><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`, { tag: 'invite' });
  try { card.querySelector('#invQr').innerHTML = qrSvg(url, { light: '#fffdf6' }); } catch { /* qr failed */ }
}

function seg(key, opts, cur, ro) {
  return `<div class="sh-seg mini ${ro}">${opts.map(([v, label]) => `<button data-seg="${key}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${esc(label)}</button>`).join('')}</div>`;
}
function stepper(key, label, ro) {
  return `<div class="sh-step ${ro}"><button data-set="${key}" data-d="-1">−</button><b>${esc(label)}</b><button data-set="${key}" data-d="1">+</button></div>`;
}
const row = (title, sub, ctrl, cls = '') => `<div class="sh-setrow ${cls}"><span>${esc(title)}<small>${esc(sub)}</small></span>${ctrl}</div>`;

function customRows() {
  const st = app.pub.settings;
  const ro = isHost() ? '' : 'ro';
  const unitK = st.rs === 'tw' ? 'minTai' : 'minFan';
  let html = row(t('s_mode'), t('s_moded'), seg('mode', [['classic', t('modeClassic')], ['rush', t('modeRush')]], st.mode, ro), 'stack');
  html += row(t('s_play'), t('s_playd_' + st.play), seg('play', [['online', t('play_online')], ['physical', t('play_physical')], ['hybrid', t('play_hybrid')]], st.play, ro), 'stack');
  if (st.mode === 'classic') {
    html += row(t('s_rs'), t('s_rsd_' + st.rs), seg('rs', [['my4', t('rs_my4')], ['hk', t('rs_hk')], ['tw', t('rs_tw')]], st.rs, ro), 'stack');
    html += row(t('s_min'), t('s_mind'), stepper('minFan', st.minFan ? t(unitK, { n: st.minFan }) : t('noMin'), ro));
    html += row(t('s_cap'), t('s_capd'), stepper('cap', st.cap ? t('capN', { n: st.cap }) : t('noCap'), ro));
    html += row(t('s_len'), t('s_lend'), seg('length', [['rounds', t('lenByRounds')], ['timer', t('lenByTimer')]], st.length, ro), 'stack');
    html += st.length === 'rounds' ? row(t('s_rounds'), t('s_roundsd'), stepper('rounds', t('lenRounds' + st.rounds), ro)) : row(t('s_minutes'), t('s_minutesd'), stepper('minutes', t('minsN', { n: st.minutes }), ro));
    html += row(t('s_turn'), t('s_turnd'), stepper('turnSecs', st.turnSecs ? t('secs', { n: st.turnSecs }) : t('timerOff'), ro));
    html += row(t('s_claim'), t('s_claimd'), stepper('claimSecs', t('secs', { n: st.claimSecs }), ro));
    html += row(t('s_fill'), t('s_filld'), seg('fill3', [['three', t('fill_three')], ['bot', t('fill_bot')]], st.fill3, ro), 'stack');
  } else {
    html += row(t('s_beat'), t('s_beatd'), stepper('beatSecs', t('secs', { n: st.beatSecs }), ro));
    html += row(t('s_rushRounds'), t('s_rushRoundsd'), stepper('rushRounds', t('roundsN', { n: st.rushRounds }), ro));
  }
  html += `<h3 class="set-h">${esc(t('s_info'))}</h3><p class="set-note">${esc(planText(Math.max(1, seatedN()), st))}</p>`;
  return html;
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
  const list = LISTS[k];
  let i = list.indexOf(st[k]);
  if (i < 0) i = 0;
  ui('tap');
  app.host.act({ a: 'settings', patch: { [k]: list[Math.max(0, Math.min(list.length - 1, i + Number(el.dataset.d)))] } });
}

function rules() {
  const rs = app.pub?.tables?.[0]?.rs || app.pub?.settings?.rs || 'my4';
  const mode = app.pub?.mode || app.pub?.settings?.mode || 'classic';
  const table = FAN_TABLE[rs].map(([k, v]) => `<span class="fr"><b>${esc(fanName(k))}</b><i>${esc(v === 'L' ? t('limitV') : String(v))}</i></span>`).join('');
  modal(`<h2>❓ ${esc(t('rules'))}</h2><div class="rules">${RULES[getLang()]({ rs, rsName: rsName(rs), mode })}</div>${mode === 'rush' ? '' : `<h3 class="set-h">${esc(t('fanTable', { rs: rsName(rs) }))}</h3><div class="fan-table">${table}</div>`}<div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('ok'))}</button></div>`, { wide: true, tag: 'rules' });
}

function credits() {
  modal(`<h2>${esc(t('credits'))}</h2><p>${esc(t('creditsBody'))}</p><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('ok'))}</button></div>`, { tag: 'credits' });
}

function openMenu() {
  const q = qualityMode();
  const pub = app.pub;
  const others = isHost() && pub ? pub.players.filter((p) => p.id !== app.me.key && !p.fill) : [];
  const tog = (k, on) => `<button class="sh-tog ${on ? 'on' : ''}" data-pref="${k}" aria-pressed="${on}"></button>`;
  const card = modal(`<h2>☰ ${esc(t('menu'))}</h2>
    <div class="sh-set">
      <div class="sh-setrow"><span>${esc(t('lang'))}</span><button class="pp-btn small ghost" data-m="lang">${getLang() === 'zh' ? 'English' : '中文'}</button></div>
      <div class="sh-setrow"><span>${esc(t('sound'))}</span><input type="range" min="0" max="100" value="${Math.round(getSfxVolume() * 100)}" id="sVol" class="vol"></div>
      <div class="sh-setrow"><span>${esc(t('music'))}<small>${esc(t('musicNone'))}</small></span><button class="sh-tog ro" aria-disabled="true"></button></div>
      <div class="sh-setrow"><span>${esc(t('hintToggle'))}<small>${esc(t('hintToggled'))}</small></span>${tog('hint', app.prefs.hint)}</div>
      <div class="sh-setrow"><span>${esc(t('autoWin'))}<small>${esc(t('autoWind'))}</small></span>${tog('win', app.prefs.win)}</div>
      <div class="sh-setrow"><span>${esc(t('autoPass'))}<small>${esc(t('autoPassd'))}</small></span>${tog('pass', app.prefs.pass)}</div>
      <div><div class="sh-setrow" style="margin-bottom:6px"><span>${esc(t('quality'))}</span></div><div class="sh-seg">${['auto', 'low', 'med', 'high'].map((m) => `<button data-q="${m}" class="${q === m ? 'on' : ''}">${esc(t('q_' + m))}</button>`).join('')}</div></div>
    </div>
    ${isHost() && pub && pub.phase !== 'lobby' ? `<h3 class="set-h">${esc(t('hostTools'))}</h3><div class="menu-opts"><button class="pp-btn ghost wide" data-m="lobby">${esc(t('backLobby'))}</button></div><div class="kick-list">${others.map((p) => `<div class="kick-row">${av(p, 'xs')}<span>${esc(rawName(p))}${p.on || p.bot ? '' : ` <small class="muted">(${esc(t('offline'))})</small>`}</span><button class="pp-btn small ghost" data-kick="${esc(p.id)}">${esc(t('remove'))}</button></div>`).join('') || `<p class="muted">${esc(t('nobodyElse'))}</p>`}</div>` : ''}
    <div class="sh-actions"><button class="pp-btn ghost" data-m="rules">${esc(t('rules'))}</button><button class="pp-btn ghost" data-action="reactmenu">😂 ${esc(t('react'))}</button><button class="pp-btn danger" data-m="leave">${esc(t('leave'))}</button><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`, { tag: 'menu' });
  card.querySelector('#sVol').addEventListener('input', (e) => setSfxVolume(e.target.value / 100));
  card.querySelector('#sVol').addEventListener('change', () => sfx.clack());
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

function openBoard() {
  if (!app.pub || app.pub.phase === 'lobby') return;
  modal(boardSheetHtml(), { tag: 'board' });
}

function openTvJoin() {
  const card = modal(`<h2>📺 ${esc(t('tvTitle'))}</h2><p>${esc(t('tvBody'))}</p><div class="sh-row"><input id="tvCode" class="pp-input pp-code grow" maxlength="5" autocapitalize="characters" placeholder="ABCDE"><button class="pp-btn primary" data-m="tvgo">${esc(t('join'))}</button></div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`, { tag: 'tv' });
  card.querySelector('#tvCode').value = $('#codeIn').value;
}

async function share() {
  const url = inviteUrl();
  if (navigator.share) { try { await navigator.share({ title: t('gameName'), text: `${t('inviteMsg')} ${app.code}`, url }); return; } catch { /* cancelled */ } }
  copyLink();
}
async function copyLink(display) {
  try { await navigator.clipboard.writeText(inviteUrl(display)); toast(t('copied')); } catch { toast(inviteUrl(display)); }
}

function setPref(k) {
  app.prefs[k] = !app.prefs[k];
  store('l', 'mj-prefs', app.prefs);
  ui('tap');
  if (k !== 'hint') syncPrefs();
  $$(`[data-pref="${k}"]`).forEach((b) => { b.classList.toggle('on', app.prefs[k]); b.setAttribute('aria-pressed', app.prefs[k]); });
  if (app.pub && app.pub.phase === 'play') { $('#helper')._h = null; renderGame(); }
}

document.addEventListener('click', (e) => {
  unlockAudio();
  const b = e.target.closest('[data-action], [data-emoji], [data-col], [data-kick], [data-react], [data-preset], [data-set], [data-seg], [data-m], [data-q], [data-cl], [data-rr], [data-pref], [data-watch], [data-where]');
  if (!b) return;
  if (b.dataset.emoji) { app.me.emoji = b.dataset.emoji; saveMe(); renderHome(); ui('tap'); return; }
  if (b.dataset.col) { app.me.color = b.dataset.col; saveMe(); renderHome(); ui('tap'); return; }
  if (b.dataset.kick) { if (isHost()) { app.host.act({ a: 'kick', pid: b.dataset.kick }); if (modalTag() === 'menu') closeModal(); } return; }
  if (b.dataset.preset) { if (isHost()) { const pr = PRESETS.find((x) => x.id === b.dataset.preset); app.host.act({ a: 'settings', patch: pr.patch }); ui('stamp'); } return; }
  if (b.dataset.set) { changeSetting(b); return; }
  if (b.dataset.seg) { if (isHost()) { const k = b.dataset.seg; const v = b.dataset.v; const patch = { [k]: v }; if (k === 'rs') { patch.minFan = RS[v].minFan; patch.cap = RS[v].cap; } app.host.act({ a: 'settings', patch }); ui('tap'); } return; }
  if (b.dataset.q) { setQualityMode(b.dataset.q); b.parentElement.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b)); return; }
  if (b.dataset.react) { send({ t: 'react', e: b.dataset.react }); if (!isHost()) onFx({ k: 'react', from: app.me.key, e: b.dataset.react }); closeModal(); return; }
  if (b.dataset.cl) { claimClick(b); return; }
  if (b.dataset.pref) { setPref(b.dataset.pref); return; }
  if (b.dataset.where) {
    app.me.where = b.dataset.where;
    saveMe();
    if (isHost()) app.host.act({ a: 'where', where: app.me.where }); else app.client?.send({ t: 'act', a: 'where', where: app.me.where });
    ui('tap');
    return;
  }
  if (b.dataset.watch != null) { act('watch', { tid: Number(b.dataset.watch) }); app.lastLn = -1; closeModal(); return; }
  if (b.dataset.rr) {
    const k = b.dataset.rr;
    if (k === 'take' && app.priv.rush && (app.priv.rush.acted || app.priv.rush.took != null)) return;
    ui(k === 'win' ? 'stamp' : 'tap');
    act(k);
    return;
  }
  if (b.dataset.m) {
    switch (b.dataset.m) {
      case 'copy': copyLink(); return;
      case 'copytv': copyLink(true); return;
      case 'share': share(); return;
      case 'lang': toggleLang(); return;
      case 'rules': rules(); return;
      case 'leave': confirmLeave(); return;
      case 'leaveyes': closeModal(); leaveRoom(false); return;
      case 'lobby': closeModal(); app.host?.act({ a: 'lobby' }); return;
      case 'tvgo': {
        const code = (document.getElementById('tvCode')?.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        if (code.length !== 5) { toast(t('codeLen')); return; }
        closeModal();
        beginJoin(code, true);
        return;
      }
      default: return;
    }
  }
  const a = b.dataset.action;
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
    case 'tv': openTvJoin(); return;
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
    case 'closewin': $('#winBox').hidden = true; return;
    default:
  }
});

$('#nameIn').addEventListener('change', () => saveMe());
$('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('[data-action="join"]').click(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.pub && app.pub.phase !== 'lobby') renderGame(); });

let wasVoice = false;
function checkVoice() {
  const ok = voiceAllowed();
  $$('[data-ppv]').forEach((b) => { if (!ok) b.hidden = true; });
  if (wasVoice && !ok) { try { if (isInCall()) leaveCall(true); } catch { /* idle */ } }
  wasVoice = ok;
}

onLang(() => {
  applyStatic();
  renderHome();
  $$('[id]').forEach((el) => { el._h = null; });
  if (app.pub) {
    if (app.pub.phase === 'lobby') renderLobby();
    else { app.winShown = app.winShown ? 'x' : ''; renderGame(); renderRail(); if (app.resultsFor) renderResults(); }
  }
  const reopen = { menu: openMenu, rules, board: openBoard, custom: openCustom, invite: openInvite, credits }[modalTag()];
  if (reopen) reopen();
});

setInterval(timerTick, 250);
if (window.ResizeObserver) new ResizeObserver(([e]) => document.documentElement.style.setProperty('--dock-h', Math.round(e.contentRect.height + 10) + 'px')).observe($('#dock'));
mountSprite();
bindRack();
applyStatic();
renderHome();
initPwa({ toast: (m) => toast(m) });
hit('visit');
const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
if (roomParam && params.get('screen')) setTimeout(() => beginJoin(roomParam, true), 50);
else if (roomParam && store('l', 'mj-me')?.name && !params.has('nojoin')) setTimeout(() => { if (!app.role) beginJoin(roomParam); }, 50);
window.__mj = app;

initFeedback({ game: 'mahjong' });
initVoice({ talkSelector: '.vt', me: () => app.me.key, enabled: voiceAllowed, players: () => app.pub?.players || [], toast: (m) => toast(m) });
initQuality();
