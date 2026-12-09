import { SPACES, GROUPS, FORTUNE, TREASURY, JAIL, PARKING, START, JAIL_FINE, PASS_START } from './board.js';
import {
  P, calcRent, buildError, sellError, mortgageError, unmortgageError, unmortgageCost, netWorth, MAX_PLAYERS, ownable,
  propertyValue, unownedCount, metricOf, terminalError, zoneError, buildCost, marketMult, bestTeleport,
} from './rules.js';
import * as fx from './fx.js';
import { initPwa, keepAwake } from './pwa.js';
import { setMood, kickMusic, getMusicVolume, setMusicVolume, duck } from './music.js';
import {
  PACKS, HOUSE_RULES, packOn, activePacks, PARK_COST, FACTORY_COST, UNZONE_COST, TERMINAL_COST, SKIM_AMT, SWIPE_AMT,
} from './packs.js';
import { t, getLang, toggleLang, onLang, applyI18n } from '../../shared/i18n.js';
import { note, sheet, tilt, ui as paper, setUiVolume, uiVolume } from '../../shared/paper.js';
import { logo } from '../../shared/logos.js';
import { initHurry } from '../../shared/hurry.js';
import { qualityMode, setQualityMode, quality } from '../../shared/perf.js';
import { isPhone as ffPhone, onFormFactor } from '../../shared/ff.js';
import { initLobby } from '../../shared/lobby.js';
import { qrSvg } from '../../shared/qr.js';
import { sendChat, onChat, chatPops } from '../../shared/chat.js';
import {
  spName, groupName, cardText, trLog, localPlayers, trErr, modeName, modeIcon, modeDesc, modeLine, packName, packDesc, houseName, houseDesc,
  marketText, marketShort, randomName, CITY_ICON, winLabel, whyText,
} from './strings.js';

const gsap = window.gsap;
const $ = (sel, root = document) => root.querySelector(sel);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isLow = () => document.body.classList.contains('q-low') || reduceMQ.matches;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function btn(label, cls, onClick, disabled = false, title = '') {
  const b = el('button', 'pp-btn ' + (cls || ''), label);
  b.type = 'button';
  b.disabled = !!disabled;
  if (disabled) b.dataset.off = '1';
  if (title) b.title = title;
  b.addEventListener('click', () => {
    paper('tap');
    const group = b.closest('.actions, .deed-actions');
    const btns = group ? [...group.querySelectorAll('button')] : [];
    btns.forEach((x) => { x.disabled = true; });
    onClick();
    if (group) {
      setTimeout(() => {
        if (!group.isConnected) return;
        btns.forEach((x) => { if (x.isConnected && !x.dataset.off) x.disabled = false; });
      }, 4000);
    }
  });
  return b;
}

const load = (k) => { try { return localStorage.getItem('landlords-' + k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem('landlords-' + k, v); } catch { /* storage unavailable */ } };

export const EMOJIS = ['🦊', '🐼', '🐸', '🐯', '🦁', '🐵', '🐧', '🦄', '🐙', '🦖', '🐳', '🦉', '🐢', '🐝', '🦋', '🐞',
  '🐨', '🐰', '🐶', '🐱', '🐮', '🐷', '🐲', '👽', '🤖', '👻', '🎩', '🚗', '🚀', '⚓', '🎸', '🍕'];
const EMOTES = ['😂', '😎', '😱', '😡', '👏', '🔥', '💸', '🙏', '🤝', '💀'];
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const DIE_ROT = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

let H = null;
let latest = null;
let latestRaw = null;
let busyAt = 0;
const queue = [];
let busy = false;
let speed = 1;
let inGame = false;
let gameOverShown = false;

const cells = [];
const tokens = {};
const shownPos = {};
const rows = {};
const cashShown = {};
let propShown = [];
let lastLogId = 0;
const seenTrades = new Set();
let spaceModal = null;
let chosenEmoji = null;

const me = () => (latest ? P(latest, H.me()) : null);
const pl = (id) => (latest ? P(latest, id) : null);
const avHtml = (p, cls = '') => `<span class="ll-av ${cls}" style="--c:${p ? p.color : '#ccc'}">${esc(p ? p.emoji : '👀')}</span>`;

export function initUI(handlers) {
  H = handlers;
  buildHome();
  buildBoard();
  buildScene();
  buildDice();
  setupCamera();
  setupSide();
  setupLobbyControls();
  setupPhone();
  setupGlobal();
  initPwa({ toast });
  fx.onSfx(duck);
  const wake = () => { fx.unlockAudio(); kickMusic(); };
  document.addEventListener('pointerdown', wake, true);
  document.addEventListener('keydown', wake, true);
  setInterval(ambientTick, 9000);
  setInterval(frame, 250);
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select, button, a')) return;
    if (document.querySelector('.pp-sheet-back') || $('#side').classList.contains('open') || !$('#turnSplash').hidden) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      const b = $('#actions .primary:not(:disabled)') || $('#buyBox .primary:not(:disabled)');
      if (b) { e.preventDefault(); b.click(); }
    }
  });
  onChat((m) => {
    if (m.x) addChat(m.from, m.x);
    else if (m.e && inGame) showEmote(m.from, m.e);
  });
  onLang(relang);
  relang();
}

function relang() {
  applyI18n();
  document.title = t('docTitle');
  const lbl = getLang() === 'zh' ? 'EN' : '中文';
  ['#homeLang', '#lobbyLang'].forEach((s) => { const b = $(s); if (b) b.textContent = lbl; });
  $('#heroLogo').setAttribute('aria-label', t('gameName'));
  $('#nameIn').placeholder = t('namePh');
  renderHow();
  renderResume();
  cells.forEach((c, i) => fillCell(c, i));
  if (latestRaw) latest = localPlayers(latestRaw);
  if (latest) {
    if (latest.phase === 'lobby') renderLobby(latest);
    else {
      $('#feed').innerHTML = '';
      lastLogId = 0;
      Object.values(rows).forEach((r) => { $('.chips', r).dataset.sig = ''; });
      if (latest.phase !== 'lobby') render(latest);
      $('#actions').dataset.key = '';
      $('#buyBox').dataset.key = '';
      if (aucUI) { aucUI = null; $('#auctionBox').innerHTML = ''; }
      renderActions(latest);
      renderCenter(latest);
      if (gameOverShown) renderResults(latest);
    }
  }
  if (customSheet) fillCustom();
  updateBadge();
}

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => { s.classList.toggle('active', s.id === id); s.hidden = s.id !== id; });
  if (id !== 'lobby') chatPops(id !== 'game');
  document.body.dataset.screen = id;
}

export function setHomeStatus(text, kind = '') {
  const s = $('#homeStatus');
  s.textContent = text;
  s.className = 'll-status ' + kind;
  document.querySelectorAll('#createBtn, #joinBtn').forEach((b) => { b.disabled = kind === 'busy'; });
}

export const toast = fx.toast;
export const isBusy = () => busy || queue.length > 0;

/* ---------- global ---------- */

function setupGlobal() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const k = a.dataset.act;
    if (k === 'lang') { paper('tap'); toggleLang(); }
    else if (k === 'rules') openRules();
    else if (k === 'credits') openCredits();
    else if (k === 'menu') openMenu();
  });
}

/* ---------- home ---------- */

function setAv(b, emoji, color = 'var(--accent)') {
  b.textContent = emoji;
  b.style.setProperty('--c', color);
}

function buildHome() {
  $('#heroLogo').innerHTML = logo('landlords');
  chosenEmoji = load('emoji');
  if (!EMOJIS.includes(chosenEmoji)) chosenEmoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
  setAv($('#meAv'), chosenEmoji);
  $('#meAv').onclick = openTokenPicker;
  const nameIn = $('#nameIn');
  nameIn.value = load('name') || '';
  $('#randName').onclick = () => { paper('pop'); nameIn.value = randomName(); };
  const codeIn = $('#codeIn');
  const q = new URLSearchParams(location.search).get('room');
  if (q) {
    codeIn.value = q.toUpperCase().slice(0, 5);
    $('#joinBtn').classList.add('primary');
    $('#createBtn').classList.remove('primary');
  }
  codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  const go = (fn) => {
    fx.unlockAudio();
    let name = nameIn.value.trim();
    if (!name) { name = randomName(); nameIn.value = name; }
    save('name', name);
    save('emoji', chosenEmoji);
    fn(name, chosenEmoji);
  };
  $('#createBtn').onclick = () => { paper('stamp'); go((name, emoji) => H.onCreate({ name, emoji })); };
  $('#joinBtn').onclick = () => go((name, emoji) => {
    const code = codeIn.value.trim();
    if (code.length !== 5) { fx.shake(codeIn, 8); codeIn.focus(); paper('error'); return; }
    paper('stamp');
    H.onJoin({ code, name, emoji });
  });
  $('#homeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (document.activeElement) document.activeElement.blur();
    (codeIn.value.length === 5 ? $('#joinBtn') : $('#createBtn')).click();
  });
  $('#resumeBtn').onclick = () => { const r = lastRoom(); if (r) { codeIn.value = r.code; $('#joinBtn').click(); } };
  $('#forgetBtn').onclick = () => { save('last', ''); renderResume(); };
  if (!isLow()) {
    gsap.from('.sh-home-card', { y: 30, opacity: 0, duration: 0.38, ease: 'back.out(1.6)', clearProps: 'transform,opacity' });
    gsap.from('.sh-how', { y: 30, opacity: 0, duration: 0.38, delay: 0.12, ease: 'back.out(1.6)', clearProps: 'transform,opacity' });
  }
}

function openTokenPicker() {
  paper('rustle');
  const sh = sheet(`<h2>${esc(t('pickToken'))}</h2><div class="token-grid">${EMOJIS.map((e) => `<button type="button" class="ll-av ${e === chosenEmoji ? 'sel' : ''}" data-emo="${e}">${e}</button>`).join('')}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('done'))}</button></div>`);
  sh.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-emo]');
    if (!b) return;
    chosenEmoji = b.dataset.emo;
    save('emoji', chosenEmoji);
    setAv($('#meAv'), chosenEmoji);
    sh.el.querySelectorAll('[data-emo]').forEach((x) => x.classList.toggle('sel', x === b));
    paper('pop');
    if (!isLow()) gsap.fromTo(b, { scale: 0.6, rotation: -15 }, { scale: 1, rotation: 0, duration: 0.38, ease: 'back.out(3)' });
  });
}

function lastRoom() {
  try {
    const r = JSON.parse(load('last') || 'null');
    if (r && r.code && Date.now() - r.at < 3 * 3600e3) return r;
  } catch { /* bad json */ }
  return null;
}
export function rememberRoom(code) { save('last', JSON.stringify({ code, at: Date.now() })); }

function renderResume() {
  const r = lastRoom();
  const box = $('#resumeBox');
  box.hidden = !r || new URLSearchParams(location.search).has('room');
  if (r) $('#resumeTxt').textContent = t('resumeTxt', { code: r.code });
}

function renderHow() {
  const steps = [['🏠', 'how1t', 'how1'], ['🎲', 'how2t', 'how2'], ['🏙️', 'how3t', 'how3'], ['👑', 'how4t', 'how4']];
  $('#howCard').innerHTML = `<h2>${esc(t('howTitle'))}</h2><div class="how-steps">${steps.map(([ic, tt, tx], k) => `<div class="how-step" style="--tilt:${tilt('how' + k, 2).toFixed(2)}deg"><span class="how-ic">${ic}</span><div><b>${k + 1}. ${esc(t(tt))}</b><p>${esc(t(tx))}</p></div></div>`).join('')}</div><p class="sh-fine">${esc(t('howFoot'))}</p>`;
}

function openCredits() {
  paper('rustle');
  sheet(`<h2>${esc(t('credits'))}</h2><p>${esc(t('creditsTxt'))}</p><p class="sh-fine">${esc(t('privacyTxt'))}</p><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
}

/* ---------- lobby ---------- */

const PRESETS = [
  { id: 'quick', icon: '⚡', patch: { mode: 'rounds', rounds: 5, startCash: 1500, turnSeconds: 30, packs: { turbo: true } } },
  { id: 'classic', icon: '👑', patch: { mode: 'classic', startCash: 1500, turnSeconds: 0, packs: {} } },
  { id: 'party', icon: '🎉', patch: { mode: 'time', minutes: 30, startCash: 2000, turnSeconds: 0, packs: { turbo: true, market: true, zoning: true } } },
  { id: 'chaos', icon: '🌪️', patch: { mode: 'time', minutes: 20, startCash: 1500, turnSeconds: 0, packs: Object.fromEntries(PACKS.map((p) => [p.id, true])), house: { doubleStart: true, starterDeeds: true } } },
];
const normPacks = (o) => PACKS.map((p) => (o && o[p.id] ? 1 : 0)).join('');

function presetOf(st) {
  const hit = PRESETS.find((pr) => {
    const x = pr.patch;
    if (x.mode !== st.mode || x.startCash !== st.startCash || x.turnSeconds !== st.turnSeconds) return false;
    if (x.mode === 'time' && x.minutes !== st.minutes) return false;
    if (x.mode === 'rounds' && x.rounds !== st.rounds) return false;
    return normPacks(x.packs) === normPacks(st.packs);
  });
  return hit ? hit.id : 'custom';
}

function applyPreset(id) {
  const pr = PRESETS.find((x) => x.id === id);
  if (!pr || !H.isHost()) return;
  const patch = { ...pr.patch, packs: Object.fromEntries(PACKS.map((p) => [p.id, !!pr.patch.packs[p.id]])) };
  if (pr.patch.house) patch.house = Object.fromEntries(HOUSE_RULES.map((h) => [h.id, !!pr.patch.house[h.id]]));
  H.setSettings(patch);
}

let codeShown = true;
function setupLobbyControls() {
  $('#topCode').onclick = () => { codeShown = !codeShown; paper('tap'); if (latest) renderLobby(latest); };
  $('#inviteBtn').onclick = openInvite;
  $('#addBotBtn').onclick = () => { paper('pop'); H.addBot(); };
  $('#startBtn').onclick = () => { paper('stamp'); H.start(); };
  $('#presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b || !H.isHost()) return;
    paper('pop');
    if (b.dataset.preset === 'custom') openCustom();
    else applyPreset(b.dataset.preset);
  });
  $('#packChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pack]');
    if (!b || !H.isHost() || !latest) return;
    paper('tap');
    const cur = { ...(latest.settings.packs || {}) };
    cur[b.dataset.pack] = !cur[b.dataset.pack];
    H.setSettings({ packs: cur });
  });
  $('#lobbyPlayers').addEventListener('click', (e) => {
    const x = e.target.closest('[data-kick]');
    if (x && H.isHost()) { paper('peel'); H.kick(x.dataset.kick); }
  });
}

function openInvite() {
  paper('rustle');
  const url = inviteUrl();
  const msg = `${t('inviteMsg')} ${url}`;
  const sh = sheet(`<h2>🔗 ${esc(t('invite'))}</h2><p class="sh-fine">${esc(t('inviteSub'))}</p><div class="inv-code">${esc(H.roomCode())}</div><div id="invQr" class="inv-qr"></div>
    <div class="sh-actions"><a class="pp-btn ll-wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a><button class="pp-btn primary" data-copy>${esc(t('copyLink'))}</button>${navigator.share ? `<button class="pp-btn ghost" data-share>${esc(t('share'))}</button>` : ''}</div>
    <div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`);
  try { sh.el.querySelector('#invQr').innerHTML = qrSvg(url, { light: '#fffdf6' }); } catch { /* qr failed */ }
  sh.el.querySelector('[data-copy]').onclick = async () => {
    try { await navigator.clipboard.writeText(url); toast(t('copied'), 'good'); } catch { toast(url); }
    paper('success');
  };
  const sb = sh.el.querySelector('[data-share]');
  if (sb) sb.onclick = () => navigator.share({ title: t('gameName'), text: t('inviteMsg'), url }).catch(() => {});
}

let customSheet = null;
function openCustom() {
  paper('rustle');
  customSheet = sheet(`<h2>⚙️ ${esc(t('customTitle'))}</h2><div class="sh-set" id="customSets"></div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('done'))}</button></div>`, { onClose: () => { customSheet = null; } });
  fillCustom();
  customSheet.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]');
    if (!b || !H.isHost() || !latest) return;
    const st = latest.settings;
    const k = b.dataset.set;
    paper('tap');
    const step = (list, cur) => list[Math.max(0, Math.min(list.length - 1, Math.max(0, list.indexOf(cur)) + Number(b.dataset.d)))];
    if (k === 'mode') H.setSettings({ mode: b.dataset.v });
    else if (k === 'minutes') H.setSettings({ minutes: step(MINUTES, st.minutes) });
    else if (k === 'rounds') H.setSettings({ rounds: step(ROUNDS, st.rounds) });
    else if (k === 'startCash') H.setSettings({ startCash: step(CASHES, st.startCash) });
    else if (k === 'turnSeconds') H.setSettings({ turnSeconds: step(TIMERS, st.turnSeconds) });
    else if (k === 'pack') H.setSettings({ packs: { ...(st.packs || {}), [b.dataset.v]: !(st.packs || {})[b.dataset.v] } });
    else if (k === 'house') H.setSettings({ house: { ...(st.house || {}), [b.dataset.v]: !(st.house || {})[b.dataset.v] } });
  });
}
const MINUTES = [5, 10, 15, 20, 30, 45, 60];
const ROUNDS = [5, 10, 15, 20, 30];
const CASHES = [1000, 1500, 2000, 3000];
const TIMERS = [0, 20, 30, 45, 60, 90];

function fillCustom() {
  if (!customSheet || !latest) return;
  const st = latest.settings;
  const host = H.isHost();
  const ro = host ? '' : ' sh-ro';
  const row = (label, sub, ctl) => `<div class="sh-setrow${ro}"><span>${esc(label)}<small>${esc(sub)}</small></span>${ctl}</div>`;
  const stepper = (k, val) => `<div class="sh-step"><button data-set="${k}" data-d="-1">−</button><b>${esc(val)}</b><button data-set="${k}" data-d="1">+</button></div>`;
  const tog = (k, v, on) => `<button class="sh-tog ${on ? 'on' : ''}" data-set="${k}" data-v="${v}" aria-pressed="${!!on}"></button>`;
  let h = `<div class="${ro}"><div class="sh-setrow"><span>${esc(t('setMode'))}<small>${esc(modeDesc(st.mode))}</small></span></div><div class="sh-seg">${['classic', 'time', 'property', 'rounds'].map((m) => `<button data-set="mode" data-v="${m}" class="${st.mode === m ? 'on' : ''}">${modeIcon(m)} ${esc(modeName(m))}</button>`).join('')}</div></div>`;
  if (st.mode === 'time') h += row(t('setMinutes'), t('setMinutesSub'), stepper('minutes', t('minN', { n: st.minutes })));
  if (st.mode === 'rounds') h += row(t('setRounds'), t('setRoundsSub'), stepper('rounds', t('roundsN', { n: st.rounds })));
  h += row(t('setCash'), t('setCashSub'), stepper('startCash', money(st.startCash)));
  h += row(t('setTimer'), t('setTimerSub'), stepper('turnSeconds', st.turnSeconds ? t('secN', { n: st.turnSeconds }) : t('timerOff')));
  h += `<div class="ll-sub">${esc(t('packsTitle'))}</div>`;
  PACKS.forEach((p) => { h += row(`${p.icon} ${packName(p.id)}`, packDesc(p.id), tog('pack', p.id, (st.packs || {})[p.id])); });
  if ((st.packs || {}).house) {
    h += `<div class="ll-sub">🏠 ${esc(t('houseTitle'))}</div>`;
    HOUSE_RULES.forEach((r) => { h += row(houseName(r.id), houseDesc(r.id), tog('house', r.id, (st.house || {})[r.id])); });
  }
  $('#customSets', customSheet.el).innerHTML = h;
}

let lobbyShownOnce = false;
let lobbyRef = null;
function lobbyUi() {
  if (!lobbyRef) {
    lobbyRef = initLobby({
      root: '#lobby',
      game: 'landlords',
      name: () => t('gameName'),
      tagline: () => t('blurb'),
      code: () => H.roomCode() || '',
      link: () => inviteUrl(),
      shown: () => codeShown,
      toggleShown: () => { codeShown = !codeShown; if (latest) renderLobby(latest); },
      count: () => (latest ? latest.players.length : 0),
      min: () => 2,
      host: () => H.isHost(),
      me: () => H.me(),
      players: () => (latest ? latest.players : []),
      invite: () => openInvite(),
      preview: () => lobbyPreview(),
    });
  }
  return lobbyRef;
}

function lobbyPreview() {
  if (!latest) return '';
  const st = latest.settings;
  const cur = presetOf(st);
  const pr = PRESETS.find((x) => x.id === cur);
  const packs = st.packs || {};
  const on = PACKS.filter((p) => packs[p.id]);
  const facts = [modeLine(st), `💵 ${money(st.startCash)}`, `⏳ ${st.turnSeconds ? t('secN', { n: st.turnSeconds }) : t('timerOff')}`];
  const how = $('#howCard .how-steps');
  return `<div class="ll-pv">
    <div class="ll-pv-mode"><span class="ic">${pr ? pr.icon : '⚙️'}</span><div><small>${esc(t('thisGame'))}</small><b>${esc(pr ? t('pre_' + pr.id) : t('pre_custom'))}</b><p>${esc(pr ? t('pre_' + pr.id + 'D') : modeDesc(st.mode))}</p></div></div>
    <div class="ll-pv-facts">${facts.map((x) => `<span>${esc(x)}</span>`).join('')}${on.map((p) => `<span class="pk">${p.icon} ${esc(packName(p.id))}</span>`).join('')}</div>
  </div>${how ? `<h3>${esc(t('howTitle'))}</h3><div class="how-steps">${how.innerHTML}</div>` : ''}`;
}

function inviteUrl() {
  return `${location.origin}${location.pathname}?room=${H.roomCode()}`;
}

function renderLobby(s) {
  if (inGame || gameOverShown) resetGame();
  showScreen('lobby');
  chatPops(true);
  document.body.classList.remove('sh-my-turn');
  if (!lobbyShownOnce) {
    lobbyShownOnce = true;
    if (!isLow()) gsap.from('#lobby .pp-card', { y: 24, opacity: 0, stagger: 0.08, duration: 0.38, ease: 'back.out(1.6)', clearProps: 'transform,opacity' });
  }
  const host = H.isHost();
  $('#topCode').innerHTML = `<span class="${codeShown ? '' : 'blur'}">${esc(H.roomCode() || '')}</span> 👁`;
  const n = s.players.length;
  const want = Math.min(MAX_PLAYERS, Math.max(6, n + 2));
  const seats = s.players.map((p) => `<div class="sh-seat ${p.id === H.me() ? 'me' : ''} ${!p.connected && !p.bot ? 'off' : ''}" data-pid="${esc(p.id)}" style="--tilt:${tilt(p.id, 1.5).toFixed(2)}deg">${avHtml(p)}<span class="nm">${esc(p.name)}</span><span class="tg">${p.id === H.hostPid() ? '👑' : ''}${p.bot ? '🤖' : ''}${p.id === H.me() ? esc(t('you')) : ''}</span>${host && p.bot ? `<button class="x" data-kick="${p.id}" aria-label="${esc(t('remove'))}">✕</button>` : ''}</div>`).join('')
    + Array.from({ length: Math.max(0, want - n) }, () => `<div class="sh-seat empty"><span class="ll-av ghost">＋</span><span class="nm">${esc(t('emptySeat'))}</span><span class="tg"></span></div>`).join('');
  const box = $('#lobbyPlayers');
  if (box.dataset.sig !== seats) {
    box.dataset.sig = seats;
    box.innerHTML = seats;
  }
  $('#lobbyCount').textContent = `${n}/${MAX_PLAYERS}`;
  $('#addBotBtn').hidden = !host;
  $('#addBotBtn').disabled = n >= MAX_PLAYERS;
  const st = s.settings;
  const cur = presetOf(st);
  $('#presets').innerHTML = PRESETS.map((pr) => `<button type="button" class="sh-pre ${cur === pr.id ? 'on' : ''} ${host ? '' : 'ro'}" data-preset="${pr.id}" style="--tilt:${tilt(pr.id, 1).toFixed(2)}deg"><span class="ic">${pr.icon}</span><b>${esc(t('pre_' + pr.id))}</b><small>${esc(t('pre_' + pr.id + 'D'))}</small></button>`).join('')
    + `<button type="button" class="sh-pre custom ${cur === 'custom' ? 'on' : ''}" data-preset="custom"><span class="ic">⚙️</span><b>${esc(t('pre_custom'))}</b><small>${esc(cur === 'custom' ? t('pre_customOn') : t('pre_customD'))}</small></button>`;
  const packs = st.packs || {};
  $('#packChips').innerHTML = PACKS.map((p) => `<button type="button" class="pp-chip ${packs[p.id] ? 'on' : ''} ${host ? '' : 'sh-ro'}" data-pack="${p.id}" title="${esc(packDesc(p.id))}">${p.icon} ${esc(packName(p.id))}</button>`).join('');
  const houseOnList = packs.house ? HOUSE_RULES.filter((r) => (st.house || {})[r.id]).map((r) => houseName(r.id)) : [];
  $('#setSummary').innerHTML = [modeLine(st), `💵 ${t('setCash')} ${money(st.startCash)}`, `⏳ ${st.turnSeconds ? t('secN', { n: st.turnSeconds }) : t('timerOff')}`, ...(houseOnList.length ? [`🏠 ${houseOnList.join(' · ')}`] : [])].map((x) => `<span>${esc(x)}</span>`).join('');
  const sb = $('#startBtn');
  sb.hidden = !host;
  sb.disabled = n < 2;
  $('#startWhy').textContent = !host ? t('waitHost') : n < 2 ? t('needMore', { n: 2 - n }) : t('readyGo', { n });
  fillCustom();
  lobbyUi().update();
}

/* ---------- board ---------- */

function coord(i) {
  const side = Math.floor(i / 16);
  const pos = i % 16;
  if (side === 0) return [17, 17 - pos];
  if (side === 1) return [17 - pos, 1];
  if (side === 2) return [1, 1 + pos];
  return [1 + pos, 17];
}

const towers = [];

function buildScene() {
  const sky = el('div', 'skyline');
  GROUPS.forEach((g, gi) => {
    const tw = el('div', 'tower');
    tw.style.setProperty('--g', g.color);
    tw.style.height = `${44 + ((gi * 37) % 5) * 8}px`;
    const flag = el('div', 'tflag');
    flag.hidden = true;
    tw.append(el('i', 'twin'), flag);
    sky.append(tw);
    towers[gi] = { t: tw, flag, key: '' };
  });
  $('.skyline-wrap').append(sky);
  $('#logo').innerHTML = `<div class="cl-sticker">${logo('landlords')}</div><div class="cl-name"></div><div class="cl-pot"><span>🏺</span><b id="potCenter">$0</b><small data-t="jackpot"></small></div>`;
}

function renderSkyline(s) {
  $('#logo .cl-name').textContent = t('gameName');
  GROUPS.forEach((g, gi) => {
    const tw = towers[gi];
    if (!tw) return;
    const ids = SPACES.filter((sp) => sp.type === 'city' && sp.group === gi).map((sp) => sp.i);
    const owners = new Set(ids.map((i) => s.props[i] && s.props[i].o));
    const owner = owners.size === 1 ? [...owners][0] : null;
    const dev = ids.reduce((a, i) => a + ((s.props[i] && s.props[i].h) || 0), 0) / ids.length;
    const owned = ids.filter((i) => s.props[i] && s.props[i].o).length / ids.length;
    const p = owner ? pl(owner) : null;
    const key = `${owner}|${dev}|${owned}`;
    if (tw.key === key) return;
    const first = !tw.key;
    tw.key = key;
    const base = 44 + ((gi * 37) % 5) * 8;
    const h = base + owned * 26 + dev * 18;
    if (first || isLow()) gsap.set(tw.t, { height: h });
    else gsap.to(tw.t, { height: h, duration: 0.38, ease: 'back.out(1.8)' });
    tw.t.classList.toggle('lit', owned > 0);
    tw.flag.hidden = !p;
    if (p) {
      tw.flag.textContent = p.emoji;
      tw.flag.style.setProperty('--c', p.color);
    }
  });
}

function fillCell(cell, i) {
  const sp = SPACES[i];
  const txt = $('.txt', cell);
  const corner = i % 16 === 0;
  txt.innerHTML = '';
  if (sp.type === 'city') {
    const name = spName(i);
    const long = getLang() === 'zh' ? name.length > 4 : name.split(' ').some((w) => w.length > 8);
    txt.append(el('div', 'cicon', CITY_ICON[sp.name] || '🏙️'), el('div', 'name' + (long ? ' long' : ''), name), el('div', 'price', money(sp.price)));
  } else if (corner) {
    txt.append(el('div', 'corner-icon', sp.icon), el('div', 'name', spName(i)));
    const sub = el('div', 'sub', sp.type === 'parking' ? money(Math.max(0, potShown)) : t('corner_' + sp.type, { m: money(PASS_START) }));
    if (sp.type === 'parking') sub.id = 'potLabel';
    txt.append(sub);
  } else {
    const price = sp.price ? money(sp.price) : sp.amount ? t('payX', { m: money(sp.amount) }) : '';
    const icon = sp.type === 'fortune' ? '🍀' : sp.type === 'treasury' ? '🏦' : sp.icon;
    txt.append(el('div', 'icon', icon), el('div', 'name', spName(i)), el('div', 'price', price));
  }
  const ms = $('.mstamp', cell);
  if (ms) ms.textContent = t('mortgagedStamp');
}

function buildBoard() {
  const board = $('#board');
  SPACES.forEach((sp, i) => {
    const [r, c] = coord(i);
    const side = Math.floor(i / 16);
    const corner = i % 16 === 0;
    const cell = el('div', `cell s${side} t-${sp.type}${corner ? ' corner' : ''}`);
    cell.style.gridArea = `${r} / ${c}`;
    const inner = el('div', 'inner');
    if (sp.type === 'city') {
      const band = el('div', 'band');
      band.style.setProperty('--g', GROUPS[sp.group].color);
      band.append(el('div', 'houses'));
      inner.append(band);
    }
    inner.append(el('div', 'txt'));
    if (ownable(i)) {
      const owner = el('div', 'owner');
      owner.append(el('span', 'owner-emo'));
      inner.append(owner, el('div', 'mstamp'));
    }
    cell.append(inner);
    fillCell(cell, i);
    cell.addEventListener('click', () => {
      if (cam.dragged) return;
      if (warpPick(i)) return;
      openSpace(i);
    });
    board.append(cell);
    cells[i] = cell;
  });
}

const SPEED_FACE_SLOT = { 1: 1, 2: 2, 3: 3, bus: 4, tycoon: 5 };

function buildDice() {
  const d3 = $('#die3');
  for (let f = 1; f <= 6; f++) {
    const face = el('div', `face f${f}`);
    if (f <= 3) for (let k = 0; k < 9; k++) face.append(el('span', PIPS[f].includes(k) ? 'pip' : 'pip off'));
    else face.append(el('span', 'speed-emo', f === 4 ? '🚌' : '🎩'));
    d3.append(face);
  }
  gsap.set(d3, { rotationX: 0, rotationY: 0 });
  for (const id of ['die1', 'die2']) {
    const d = $('#' + id);
    for (let f = 1; f <= 6; f++) {
      const face = el('div', `face f${f}`);
      for (let k = 0; k < 9; k++) face.append(el('span', PIPS[f].includes(k) ? 'pip' : 'pip off'));
      d.append(face);
    }
    gsap.set(d, { rotationX: 0, rotationY: 0 });
  }
}

function cellCenter(i) {
  const c = cells[i];
  return [c.offsetLeft + c.offsetWidth / 2, c.offsetTop + c.offsetHeight / 2];
}

/* ---------- camera ---------- */

const cam = { s: 1, x: 0, y: 0, fit: 1, follow: true, dragged: false };

const zoomOk = typeof CSS !== 'undefined' && CSS.supports('zoom', '2');
function applyCam() {
  const st = $('#stage');
  if (zoomOk) {
    const z = String(cam.s);
    if (st.style.zoom !== z) st.style.zoom = z;
    st.style.transform = `translate(${cam.x / cam.s}px, ${cam.y / cam.s}px)`;
  } else {
    st.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.s})`;
  }
  const vp = $('#viewport');
  if (!isPhone() && cam.fit && cam.s <= cam.fit * 1.02) {
    vp.style.setProperty('--ctop', `${Math.round(cam.y + 92 * cam.s)}px`);
    vp.style.setProperty('--cbot', `${Math.round(vp.clientHeight - cam.y - 908 * cam.s)}px`);
    vp.classList.add('whole');
  } else if (vp.classList.contains('whole')) {
    vp.classList.remove('whole');
  }
}

function hudSpace() {
  if (isLand()) return { top: 40, bottom: 0, left: 66, right: 168 };
  if (isPhone()) return { top: 44, bottom: 0, left: 0, right: 0 };
  return { top: 0, bottom: 0, left: 0, right: 56 };
}

const maxZoom = () => Math.max(cam.fit * 4, 1.2);

function startZoom() {
  if (isLand()) return Math.max(cam.fit * 2.2, 0.85);
  if (isPhone()) return cam.fit * 2.4;
  return cam.fit;
}

function clampCam() {
  applyCam();
  const v = $('#viewport').getBoundingClientRect();
  const b = $('#board').getBoundingClientRect();
  if (cam.s <= cam.fit * 1.02) {
    const hs = hudSpace();
    cam.x += v.left + hs.left + (v.width - hs.left - hs.right) / 2 - (b.left + b.width / 2);
    cam.y += v.top + hs.top + (v.height - hs.top - hs.bottom) / 2 - (b.top + b.height / 2);
    return;
  }
  const mx = v.width * 0.2;
  const my = v.height * 0.16;
  if (b.width < v.width - 2 * mx) cam.x += v.left + v.width / 2 - (b.left + b.width / 2);
  else if (b.left > v.left + mx) cam.x -= b.left - (v.left + mx);
  else if (b.right < v.right - mx) cam.x += v.right - mx - b.right;
  if (b.height < v.height - 2 * my) cam.y += v.top + v.height / 2 - (b.top + b.height / 2);
  else if (b.top > v.top + my) cam.y -= b.top - (v.top + my);
  else if (b.bottom < v.bottom - my) cam.y += v.bottom - my - b.bottom;
}

function fitCam(keepZoom = false, whole = false) {
  const r = $('#viewport').getBoundingClientRect();
  if (!r.width) return;
  const ratio = cam.fit ? cam.s / cam.fit : 1;
  const hs = hudSpace();
  const availH = r.height - hs.top - hs.bottom;
  const availW = r.width - hs.left - hs.right;
  cam.fit = Math.min(availW, availH) / 1030;
  cam.s = cam.fit;
  cam.x = hs.left + (availW - 1000 * cam.s) / 2;
  cam.y = hs.top + (availH - 1000 * cam.s) / 2;
  applyCam();
  cam.s = whole ? cam.fit : keepZoom ? cam.fit * Math.max(1, ratio) : startZoom();
  clampCam();
  applyCam();
}

function zoomAt(px, py, factor) {
  const ns = Math.max(cam.fit, Math.min(maxZoom(), cam.s * factor));
  const k = ns / cam.s;
  cam.x = px - (px - cam.x) * k;
  cam.y = py - (py - cam.y) * k;
  cam.s = ns;
  clampCam();
  applyCam();
}

let probe = null;
function screenOf(bx, by) {
  if (!probe) {
    probe = el('div', 'probe');
    $('#board').append(probe);
  }
  probe.style.transform = `translate(${bx}px, ${by}px)`;
  const r = probe.getBoundingClientRect();
  return { x: r.left, y: r.top };
}

function panTo(bx, by, dur = 0.45) {
  if (!cam.follow || cam.s <= cam.fit * 1.05) return;
  const r = $('#viewport').getBoundingClientRect();
  const pt = screenOf(bx, by);
  const hs = hudSpace();
  const target = { x: cam.x + (r.left + hs.left + (r.width - hs.left - hs.right) / 2 - pt.x), y: cam.y + (r.top + hs.top + (r.height - hs.top - hs.bottom) / 2 - pt.y) };
  if (isLow()) { cam.x = target.x; cam.y = target.y; clampCam(); applyCam(); return; }
  gsap.to(cam, {
    x: target.x, y: target.y, duration: Math.min(dur, 0.38), ease: 'power2.out', overwrite: true,
    onUpdate() { clampCam(); applyCam(); },
  });
}

function setupCamera() {
  const vp = $('#viewport');
  const pts = new Map();
  let start = null;
  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    gsap.killTweensOf(cam);
    zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  vp.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, .g-dock, .sh-now, .market-bar, .cam-ctrls')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cam.dragged = false;
    start = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, s: cam.s, d: 0 };
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      start.d = Math.hypot(a.x - b.x, a.y - b.y);
      start.mx = (a.x + b.x) / 2;
      start.my = (a.y + b.y) / 2;
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = vp.getBoundingClientRect();
    if (pts.size >= 2 && start.d) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const target = Math.max(cam.fit, Math.min(maxZoom(), start.s * (d / start.d)));
      zoomAt(start.mx - r.left, start.my - r.top, target / cam.s);
      cam.dragged = true;
      return;
    }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) cam.dragged = true;
    if (cam.dragged) {
      gsap.killTweensOf(cam);
      cam.x = start.cx + dx;
      cam.y = start.cy + dy;
      clampCam();
      applyCam();
    }
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (!pts.size) {
      start = null;
      setTimeout(() => { cam.dragged = false; }, 0);
    } else {
      const [a] = [...pts.values()];
      start = { x: a.x, y: a.y, cx: cam.x, cy: cam.y, s: cam.s, d: 0 };
    }
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  const zc = (f) => () => {
    const r = vp.getBoundingClientRect();
    gsap.killTweensOf(cam);
    paper('tap');
    zoomAt(r.width / 2, r.height / 2, f);
  };
  $('#zoomIn').onclick = zc(1.3);
  $('#zoomOut').onclick = zc(1 / 1.3);
  $('#zoomFit').onclick = () => {
    gsap.killTweensOf(cam);
    paper('tap');
    fitCam(false, true);
  };
  $('#followBtn').onclick = (e) => {
    cam.follow = !cam.follow;
    e.currentTarget.classList.toggle('on', cam.follow);
    toast(cam.follow ? t('camFollow') : t('camStay'));
  };
  window.addEventListener('resize', () => { if (inGame) { fitCam(true); layoutTokens(0); followActive(0); } });
  if (typeof ResizeObserver !== 'undefined') {
    let lastH = 0;
    let lastW = 0;
    new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (!inGame || !width || (Math.abs(width - lastW) < 2 && Math.abs(height - lastH) < 2)) return;
      lastW = width;
      lastH = height;
      fitCam(true);
      followActive(0);
    }).observe(vp);
  }
}

/* ---------- tokens ---------- */

function ensureToken(p) {
  let tk = tokens[p.id];
  if (!tk) {
    tk = el('div', 'token');
    tk.append(el('span', 'te'), el('span', 'bars'));
    $('#tokens').append(tk);
    tokens[p.id] = tk;
    shownPos[p.id] = p.pos;
    const [x, y] = cellCenter(p.pos);
    gsap.set(tk, { x, y });
    if (!isLow()) gsap.from(tk, { scale: 0, duration: 0.38, ease: 'back.out(3)', delay: Math.random() * 0.3 });
  }
  $('.te', tk).textContent = p.emoji;
  tk.style.setProperty('--c', p.color);
  tk.style.setProperty('--tilt', `${tilt(p.id, 8).toFixed(1)}deg`);
  return tk;
}

function layoutTokens(dur = 0.3, skip = null) {
  if (!latest) return;
  const groups = {};
  latest.players.forEach((p) => {
    if (!tokens[p.id] || p.bankrupt) return;
    const pos = shownPos[p.id];
    (groups[pos] = groups[pos] || []).push(p.id);
  });
  for (const pos of Object.keys(groups)) {
    const ids = groups[pos];
    const c = cells[pos];
    const [cx, cy] = cellCenter(pos);
    const n = ids.length;
    const cols = Math.ceil(Math.sqrt(n));
    const rws = Math.ceil(n / cols);
    const sx = cols > 1 ? Math.min(20, (c.offsetWidth - 26) / (cols - 1)) : 0;
    const sy = rws > 1 ? Math.min(20, (c.offsetHeight - 26) / (rws - 1)) : 0;
    ids.forEach((id, k) => {
      if (id === skip) return;
      const x = cx + ((k % cols) - (cols - 1) / 2) * sx;
      const y = cy + (Math.floor(k / cols) - (rws - 1) / 2) * sy;
      if (!dur || isLow()) gsap.set(tokens[id], { x, y });
      else gsap.to(tokens[id], { x, y, duration: dur, ease: 'power2.out', overwrite: 'auto' });
    });
  }
}

function syncTokens(s) {
  s.players.forEach((p) => {
    if (p.bankrupt) {
      if (tokens[p.id]) { tokens[p.id].remove(); delete tokens[p.id]; }
      return;
    }
    const tk = ensureToken(p);
    shownPos[p.id] = p.pos;
    tk.classList.toggle('jailed', p.inJail);
    tk.classList.toggle('active', s.phase === 'playing' && s.players[s.turn].id === p.id);
    tk.classList.toggle('mine', p.id === H.me());
  });
  layoutTokens(0.3);
}

/* ---------- update queue ---------- */

export function pushUpdate(s0, ev) {
  const s = localPlayers(s0);
  latestRaw = s0;
  latest = s;
  if (s.phase === 'lobby') { renderLobby(s); return; }
  queue.push({ s: s0, ev });
  if (!busy) run();
}

async function run() {
  busy = true;
  busyAt = Date.now();
  renderActions(latest);
  while (queue.length) {
    const { s: raw, ev } = queue.shift();
    const s = localPlayers(raw);
    speed = queue.length > 4 ? 4 : queue.length > 1 ? 2 : 1;
    if (!inGame) enterGame(s);
    for (const e of ev) {
      if (document.hidden) break;
      try { await Promise.race([animate(e, s), fx.wait(6000)]); } catch (err) { console.error(err); }
    }
    try { render(s); } catch (err) { console.error(err); }
  }
  busy = false;
  if (latest && latest.phase !== 'lobby') { renderActions(latest); renderNow(latest); }
}

function enterGame(s) {
  inGame = true;
  keepAwake(true);
  showScreen('game');
  document.body.classList.add('ingame');
  fitCam();
  requestAnimationFrame(() => followActive(0));
  s.players.forEach((p) => { if (!p.bankrupt) ensureToken(p); });
  layoutTokens(0);
  if (!isLow()) gsap.from('.cell', { scale: 0.6, opacity: 0, duration: 0.3, stagger: { each: 0.004, from: 'start' }, ease: 'back.out(2)', clearProps: 'transform,opacity' });
}

function resetGame() {
  inGame = false;
  gameOverShown = false;
  queue.length = 0;
  Object.keys(tokens).forEach((id) => { tokens[id].remove(); delete tokens[id]; });
  Object.keys(rows).forEach((id) => { rows[id].remove(); delete rows[id]; });
  Object.keys(cashShown).forEach((id) => delete cashShown[id]);
  propShown = [];
  lastLogId = 0;
  potShown = -1;
  lastUnowned = null;
  $('#feed').innerHTML = '';
  $('#players').dataset.order = '';
  $('#actions').dataset.key = '';
  $('#buyBox').dataset.key = '';
  $('#buyBox').innerHTML = '';
  $('#auctionBox').innerHTML = '';
  aucUI = null;
  towers.forEach((tw) => { tw.key = ''; });
  cells.forEach((c) => {
    c.classList.remove('owned', 'mortgaged', 'boom', 'crash', 'factory');
    const h = $('.houses', c);
    if (h) h.innerHTML = '';
    c.querySelectorAll('.zbadge, .tbadge').forEach((b) => b.remove());
  });
  document.body.classList.remove('ingame', 'sh-my-turn');
  keepAwake(false);
}

function render(s) {
  renderCells(s);
  syncTokens(s);
  renderPlayers(s);
  renderMe(s);
  renderCenter(s);
  renderFeed(s);
  renderTrades(s);
  if (spaceModal) fillSpace(spaceModal.body, spaceModal.i, s);
  if (s.phase === 'over') showGameOver(s);
}

const sleep = (ms) => fx.wait(ms / speed);

/* ---------- title cards & turn cues ---------- */

let titleEl = null;
function titleCard({ icon = '', title = '', sub = '', tone = '', ms = 1200 }) {
  if (!titleEl) {
    titleEl = el('div', 'pp-title ll-title');
    titleEl.addEventListener('click', () => titleEl._done && titleEl._done());
    document.body.append(titleEl);
  }
  titleEl.className = 'pp-title ll-title ' + tone;
  titleEl.innerHTML = `<div class="in"><div class="ic">${icon}</div><div class="tt">${esc(title)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`;
  void titleEl.offsetWidth;
  titleEl.classList.add('on');
  paper('reveal');
  return new Promise((res) => {
    let done = false;
    const fin = () => {
      if (done) return;
      done = true;
      titleEl.classList.remove('on');
      titleEl._done = null;
      setTimeout(res, 160);
    };
    titleEl._done = fin;
    setTimeout(fin, Math.min(1400, ms / speed));
  });
}

let lastSplashTurn = -1;
function splash(p) {
  const s = $('#turnSplash');
  s.style.setProperty('--tc', p.color);
  s.innerHTML = `<div class="ts-in">${avHtml(p, 'xl')}<div class="ts-t">${esc(t('yourTurn'))}</div><div class="ts-s">${esc(t('yourTurnSub'))}</div></div>`;
  s.hidden = false;
  if (!isLow()) gsap.fromTo(s.firstChild, { scale: 0.6, rotation: -8, opacity: 0 }, { scale: 1, rotation: -2, opacity: 1, duration: 0.38, ease: 'back.out(2)' });
  clearTimeout(s._t);
  const hide = () => { s.hidden = true; };
  s.onclick = hide;
  s._t = setTimeout(hide, 1100);
}

function renderTurnCues(s) {
  const strip = $('#turnStrip');
  const p = me();
  if (s.phase !== 'playing') {
    strip.hidden = true;
    document.body.classList.remove('sh-my-turn');
    return;
  }
  const c = s.players[s.turn];
  const mine = !!p && c.id === p.id;
  document.body.classList.toggle('sh-my-turn', mine);
  let next = null;
  for (let k = 1; k < s.players.length; k++) {
    const q = s.players[(s.turn + k) % s.players.length];
    if (!q.bankrupt) { next = q; break; }
  }
  const nextMe = next && p && next.id === p.id && !mine;
  strip.hidden = false;
  strip.className = 'sh-turn-strip' + (mine ? ' mine' : nextMe ? ' soon' : '');
  const html = mine
    ? `<b>🔔 ${esc(t('yourTurn'))}</b>`
    : `<span class="tw">${avHtml(c, 'sm')} <b>${esc(t('turnOf', { name: c.name }))}</b></span>${next && next.id !== c.id ? `<span class="tn">${nextMe ? `⚡ ${esc(t('nextYou'))}` : esc(t('nextIs', { name: next.name }))}</span>` : ''}`;
  if (strip.dataset.h !== html) { strip.dataset.h = html; strip.innerHTML = html; }
}

function renderNow(s) {
  const box = $('#nowLine');
  if (!s || s.phase !== 'playing') { box.hidden = true; return; }
  box.hidden = false;
  const c = s.players[s.turn];
  const p = me();
  const mine = !!p && c.id === p.id;
  let txt = '';
  let idle = !mine;
  if (s.stage === 'auction' && s.auction) {
    txt = t('nowAuction', { sp: spName(s.auction.sp) });
    idle = !p || p.bankrupt;
  } else if (mine) {
    if (s.stage === 'roll') txt = p.inJail ? t('nowJail') : t('nowRoll');
    else if (s.stage === 'buy' && s.pending != null) txt = t('nowBuy', { sp: spName(s.pending), m: money(SPACES[s.pending].price) });
    else if (s.stage === 'end') txt = t('nowEnd');
    else if (s.stage === 'bus') txt = t('nowBus');
    else if (s.stage === 'teleport') txt = t('nowWarp');
    else txt = t('nowMoving');
  } else if (!p) txt = t('nowSpectate', { name: c.name });
  else if (p.bankrupt) txt = t('nowOut');
  else txt = t('verb_' + (s.stage || 'roll'), { name: c.name });
  box.classList.toggle('idle', idle);
  if (box.textContent !== txt) {
    box.textContent = txt;
    if (!idle && !isLow()) gsap.fromTo(box, { y: -8, opacity: 0.4 }, { y: 0, opacity: 1, duration: 0.22, ease: 'back.out(2)' });
  }
}

/* ---------- phone layout ---------- */

const isPhone = () => ffPhone();
const isLand = () => ffPhone() && innerWidth > innerHeight && innerHeight <= 600;
let layoutKey = '';
let sheetTab = null;
let unread = 0;

function applyLayout() {
  const phone = isPhone();
  layoutKey = `${phone}|${isLand()}`;
  document.body.classList.toggle('phone', phone);
  document.body.classList.toggle('land', isLand());
  const dice = $('#diceArea');
  if (phone) $('#dockDice').append(dice);
  else $('#logo').after(dice);
  const talk = ['.side-chat', '#emotes', '#feed', '#chatForm'].map((q) => $(q));
  (phone ? $('#side') : $('#sideR')).append(...talk);
  if (!phone) closeSheet();
  if (inGame) {
    fitCam();
    layoutTokens(0);
    followActive(0);
  }
}

function followActive(dur = 0.5) {
  if (!latest || latest.phase !== 'playing') return;
  const c = latest.players[latest.turn];
  const tk = c && tokens[c.id];
  if (tk) panTo(gsap.getProperty(tk, 'x'), gsap.getProperty(tk, 'y'), dur);
}

function openSheet(tab) {
  const side = $('#side');
  if (side.classList.contains('open') && sheetTab === tab) { closeSheet(); return; }
  sheetTab = tab;
  side.dataset.tab = tab;
  $('.sheet-title', side).textContent = tab === 'chat' ? `💬 ${t('chatLog')}` : `👥 ${t('landlords')}`;
  side.classList.add('open');
  $('#sheetBackdrop').classList.add('show');
  document.querySelectorAll('.tabbar .tab').forEach((b) => b.classList.toggle('on', b.id === tab + 'Tab'));
  if (tab === 'chat') {
    unread = 0;
    updateBadge();
    const feed = $('#feed');
    feed.scrollTop = feed.scrollHeight;
  }
  paper('rustle');
}

function closeSheet() {
  const side = $('#side');
  if (!side.classList.contains('open')) return;
  side.classList.remove('open');
  $('#sheetBackdrop').classList.remove('show');
  document.querySelectorAll('.tabbar .tab').forEach((b) => b.classList.remove('on'));
  if (document.activeElement && document.activeElement.id === 'chatIn') document.activeElement.blur();
  sheetTab = null;
}

function updateBadge() {
  const b = $('#chatBadge');
  b.hidden = unread === 0;
  b.textContent = unread > 9 ? '9+' : String(unread);
}

function setupPhone() {
  $('#playersTab').onclick = () => openSheet('players');
  $('#chatTab').onclick = () => openSheet('chat');
  $('#tradeTab').onclick = () => { closeSheet(); openTrade(); };
  $('#scoreBtn').onclick = () => { if (isPhone()) openSheet('players'); else openScore(); };
  $('#sheetClose').onclick = closeSheet;
  $('#sheetBackdrop').onclick = closeSheet;
  $('#chatIn').addEventListener('focus', () => {
    if (isPhone()) setTimeout(() => { $('#feed').scrollTop = $('#feed').scrollHeight; }, 300);
  });
  onFormFactor(applyLayout);
  addEventListener('resize', () => { if (`${isPhone()}|${isLand()}` !== layoutKey) applyLayout(); }, { passive: true });
  applyLayout();
}

function openScore() {
  if (!latest) return;
  paper('rustle');
  const s = latest;
  const list = [...s.players].sort((a, b) => (a.bankrupt - b.bankrupt) || netWorth(s, b) - netWorth(s, a));
  sheet(`<h2>🏆 ${esc(t('scoreboard'))}</h2><div class="score-list">${list.map((p, k) => `<div class="score-row ${p.id === H.me() ? 'me' : ''} ${p.bankrupt ? 'out' : ''}"><span class="rk">${k + 1}</span>${avHtml(p, 'sm')}<span class="nm">${esc(p.name)}</span><span class="v">${p.bankrupt ? esc(t('bankruptTag')) : `${money(p.cash)} <small>· ${esc(t('worthShort'))} ${money(netWorth(s, p))}</small>`}</span></div>`).join('')}</div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
}

/* ---------- animations ---------- */

async function animate(e, s) {
  switch (e.k) {
    case 'start':
      fx.sfx.fanfare();
      await titleCard({ icon: '🎲', title: t('gameOn'), sub: `${modeLine(s.settings)} · ${t('nLandlords', { n: s.players.length })}`, ms: 1300 });
      break;
    case 'turn': return animTurn(e);
    case 'hurry': {
      const p = pl(e.pid);
      if (!p) break;
      toast(e.pid === H.me() ? t('hurry_you') : t('hurry_sent', { name: p.name }));
      if (e.pid === H.me() && navigator.vibrate) navigator.vibrate([80, 60, 80]);
      break;
    }
    case 'round':
      toast(t('roundN', { n: e.r }));
      break;
    case 'dice': return animDice(e);
    case 'move': return animMove(e);
    case 'land': {
      const c = cells[e.sp];
      c.classList.remove('flash');
      void c.offsetWidth;
      c.classList.add('flash');
      break;
    }
    case 'pay': return animPay(e);
    case 'buy':
    case 'sold': return animSold(e);
    case 'card': return animCard(e);
    case 'jail': return animJail(e);
    case 'free': {
      const tk = tokens[e.pid];
      if (tk) {
        tk.classList.remove('jailed');
        const c = fx.center(tk);
        fx.burst(c.x, c.y, { colors: ['#ffd166', '#2e86de'], n: 18, shape: 'star' });
        paper('peel');
      }
      await sleep(300);
      break;
    }
    case 'build':
    case 'sell':
      setHouses(e.sp, e.h, true);
      if (propShown[e.sp]) propShown[e.sp].h = e.h;
      await sleep(e.k === 'build' ? 250 : 120);
      break;
    case 'mortgage':
      cells[e.sp].classList.toggle('mortgaged', e.m);
      if (propShown[e.sp]) propShown[e.sp].m = e.m;
      if (e.m && !isLow()) gsap.fromTo($('.mstamp', cells[e.sp]), { scale: 2.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'power4.in' });
      paper('stamp');
      await sleep(200);
      break;
    case 'liquidate': {
      const c = fx.center(tokens[e.pid]);
      if (c) fx.floatText(c.x, c.y - 20, t('soldAssets', { m: money(e.amt) }), { color: '#c98a00', size: 16 });
      break;
    }
    case 'monopoly': {
      const p = pl(e.pid);
      const g = GROUPS[e.g];
      fx.sfx.fanfare();
      for (const i of SPACES.filter((x) => x.group === e.g && x.type === 'city').map((x) => x.i)) {
        const c = fx.center(cells[i]);
        fx.burst(c.x, c.y, { colors: [g.color, '#ffd166'], n: 20, shape: 'star', speed: 5 });
        if (!isLow()) gsap.fromTo(cells[i], { scale: 1.2, zIndex: 5 }, { scale: 1, zIndex: 0, duration: 0.38, ease: 'back.out(3)', clearProps: 'zIndex' });
      }
      await titleCard({ icon: '🏘️', title: t('monoTitle', { name: p ? p.name : '?', g: groupName(e.g) }), sub: t('monoSub'), tone: 'gold', ms: 1200 });
      break;
    }
    case 'bankrupt': return animBankrupt(e);
    case 'tradeOffer':
      if (e.to === H.me()) fx.sfx.chat();
      break;
    case 'trade': {
      const a = pl(e.from);
      const b = pl(e.to);
      fx.sfx.buy();
      const ca = fx.center(tokens[e.from]);
      const cb = fx.center(tokens[e.to]);
      if (ca && cb) fx.flyCoins(ca, cb, 3, speed).then(() => fx.flyCoins(cb, ca, 3, speed));
      await fx.banner(t('dealTitle'), `${a ? a.name : '?'} ⇄ ${b ? b.name : '?'}`, 'blue', 0.7 / speed);
      break;
    }
    case 'tradeNo':
      if (e.from === H.me() && !e.cancelled) toast(t('tradeDeclined', { name: pl(e.to)?.name || '?' }) + (e.why ? ` (${trErr(e.why)})` : ''), 'bad');
      break;
    case 'bid': {
      fx.sfx.bid();
      const r = rows[e.pid];
      const c = fx.center(r ? $('.ll-av', r) : null) || fx.center($('#auctionBox .auction'));
      if (c) fx.floatText(c.x, c.y, money(e.amt), { color: '#c98a00', size: 16, rise: 40 });
      break;
    }
    case 'auction':
      paper('rustle');
      break;
    case 'clock': {
      const label = e.left >= 60000 ? t('minsLeft', { n: e.left / 60000 }) : t('secsLeft', { n: e.left / 1000 });
      fx.sfx.turn();
      await titleCard({ icon: '⏱️', title: label, sub: t('clockSub'), tone: 'red', ms: 1000 });
      break;
    }
    case 'market': {
      const good = ['boom', 'bull', 'tourism', 'stimulus'].includes(e.kind);
      if (good) fx.sfx.fanfare(); else fx.sfx.fail();
      const hit = [];
      SPACES.forEach((sp) => {
        if (e.group != null ? sp.type === 'city' && sp.group === e.group : e.kind === 'tourism' ? sp.type === 'airport' : e.kind === 'blackout' ? sp.type === 'utility' : ownable(sp.i)) hit.push(sp.i);
      });
      if (!isLow()) hit.forEach((i) => gsap.fromTo(cells[i], { scale: 1.12 }, { scale: 1, duration: 0.38, ease: 'back.out(3)' }));
      await titleCard({ icon: '📰', title: t('breaking'), sub: marketText(e.kind, e.group), tone: good ? 'green' : 'red', ms: 1400 });
      break;
    }
    case 'caught': {
      const tk = tokens[e.pid];
      fx.sfx.jail();
      fx.shake($('#viewport'), 10);
      if (tk) {
        const c = fx.center(tk);
        fx.burst(c.x, c.y, { colors: ['#ef476f', '#2e86de', '#ffd166'], n: 30, shape: 'star', speed: 6 });
      }
      await fx.banner(t('caughtTitle'), t(e.kind === 'skim' ? 'caughtSkim' : 'caughtSwipe', { a: pl(e.by)?.name || '?', b: pl(e.pid)?.name || '?' }), 'red', 0.9 / speed);
      break;
    }
    case 'falseAccuse':
      fx.sfx.fail();
      await fx.banner(t('wrongTitle'), t('wrongSub', { a: pl(e.pid)?.name || '?', b: pl(e.target)?.name || '?' }), 'orange', 0.7 / speed);
      break;
    case 'tycoon': {
      const tk = tokens[e.pid];
      if (tk) {
        const c = fx.center(tk);
        fx.floatText(c.x, c.y - 30, t('tycoonMove'), { color: '#c98a00', size: 20 });
      }
      fx.sfx.whoosh();
      await sleep(400);
      break;
    }
    case 'zone':
      setZone(e.sp, e.z, true);
      if (propShown[e.sp]) propShown[e.sp].z = e.z;
      await sleep(380);
      break;
    case 'terminal':
      setTerminal(e.sp, e.on, true);
      if (propShown[e.sp]) propShown[e.sp].t = e.on;
      await sleep(320);
      break;
    case 'win':
      fx.sfx.fanfare();
      await titleCard({ icon: '🏆', title: t('end_' + (s.endReason || 'last')), sub: (pl(e.pid)?.name || '') + ' ' + t('winsWord'), tone: 'gold', ms: 1400 });
      break;
    default:
      break;
  }
  return undefined;
}

async function animTurn(e) {
  const p = pl(e.pid);
  if (!p) return;
  Object.entries(tokens).forEach(([id, tk]) => tk.classList.toggle('active', id === e.pid));
  const tk = tokens[e.pid];
  if (tk) {
    panTo(gsap.getProperty(tk, 'x'), gsap.getProperty(tk, 'y'), 0.38);
    if (!isLow()) gsap.fromTo(tk, { scale: 1.5 }, { scale: 1, duration: 0.38, ease: 'back.out(3)' });
  }
  const r = rows[e.pid];
  if (r && !isPhone()) r.scrollIntoView({ block: 'nearest' });
  if (e.pid === H.me() && latest && latest.turnId !== lastSplashTurn) {
    lastSplashTurn = latest.turnId;
    fx.sfx.turn();
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
    splash(p);
    await sleep(500);
  } else await sleep(120);
}

async function animDice(e) {
  const [a, b] = e.d;
  fx.sfx.dice();
  const area = $('#diceArea');
  area.classList.remove('dbl');
  const set = [[$('#die1'), a], [$('#die2'), b]];
  if (e.sp != null) set.push([$('#die3'), SPEED_FACE_SLOT[e.sp]]);
  if (isLow()) {
    set.forEach(([d, v]) => { const [rx, ry] = DIE_ROT[v]; gsap.set(d, { rotationX: rx, rotationY: ry }); });
    await sleep(120);
  } else {
    const tl = gsap.timeline();
    set.forEach(([d, v], k) => {
      const [rx, ry] = DIE_ROT[v];
      const sx = 360 * (1 + Math.floor(Math.random() * 2));
      const sy = 360 * (1 + Math.floor(Math.random() * 2));
      gsap.set(d, { rotationX: gsap.getProperty(d, 'rotationX') % 360, rotationY: gsap.getProperty(d, 'rotationY') % 360 });
      tl.to(d, { rotationX: rx + sx, rotationY: ry + sy, duration: 0.62 / speed, ease: 'power3.out' }, k * 0.05);
      tl.fromTo(d.parentElement, { y: -70, x: k ? 30 : -30, rotation: k ? 25 : -25 }, { y: 0, x: 0, rotation: 0, duration: 0.62 / speed, ease: 'bounce.out' }, k * 0.05);
    });
    tl.fromTo(area, { scale: 1.12 }, { scale: 1, duration: 0.18, ease: 'back.out(3)' });
    await tl.then();
  }
  paper('stamp');
  if (typeof e.sp === 'number' && a === b && b === e.sp) {
    area.classList.add('dbl');
    fx.sfx.fanfare();
    const c = fx.center(area);
    fx.confetti(c.x, c.y);
    await titleCard({ icon: '⚡', title: t('triples'), sub: t('triplesSub'), tone: 'gold', ms: 900 });
  } else if (a === b) {
    area.classList.add('dbl');
    const c = fx.center(area);
    fx.stampAt(c.x, c.y - 50, t('doubles'), 'gold');
    paper('pop');
  }
  const c = fx.center(area);
  const label = e.sp === 'bus' ? t('busFace') : e.sp === 'tycoon' ? `${a + b} + 🎩` : typeof e.sp === 'number' ? String(a + b + e.sp) : String(a + b);
  fx.floatText(isPhone() ? c.x + 70 : c.x, isPhone() ? c.y - 10 : c.y + 58, label, { color: '#2b2a4c', size: 30, rise: 26, dur: 0.9 });
  await sleep(200);
}

async function animMove(e) {
  const tk = tokens[e.pid];
  if (!tk || !e.path.length) return;
  const last = e.path[e.path.length - 1];
  if (e.fly || isLow()) {
    const [x, y] = cellCenter(last);
    if (e.fly && !isLow()) {
      const sx = gsap.getProperty(tk, 'x');
      const sy = gsap.getProperty(tk, 'y');
      fx.sfx.whoosh();
      panTo(x, y, 0.38);
      tk.classList.add('moving');
      await gsap.to(tk, { keyframes: { x: [(sx + x) / 2, x], y: [Math.min(sy, y) - 180, y] }, rotation: 360, scale: 1.4, duration: 0.8 / speed, ease: 'power2.inOut' }).then();
      gsap.set(tk, { rotation: 0, scale: 1 });
      tk.classList.remove('moving');
    } else {
      gsap.set(tk, { x, y });
      panTo(x, y, 0);
    }
    shownPos[e.pid] = last;
    fx.sfx.land();
    layoutTokens(0.2);
    await sleep(120);
    return;
  }
  tk.classList.add('moving');
  const per = (e.path.length > 14 ? 0.09 : e.path.length > 7 ? 0.12 : 0.16) / speed;
  const tl = gsap.timeline();
  let py = gsap.getProperty(tk, 'y');
  e.path.forEach((i, k) => {
    const [x, y] = cellCenter(i);
    const at = k * per;
    tl.to(tk, { x, duration: per, ease: 'none' }, at);
    tl.to(tk, { y: Math.min(py, y) - 22, duration: per / 2, ease: 'power1.out' }, at);
    tl.to(tk, { y, duration: per / 2, ease: 'power1.in' }, at + per / 2);
    tl.to(tk, { scaleY: 0.8, scaleX: 1.15, duration: per * 0.2, yoyo: true, repeat: 1, ease: 'power1.out' }, at + per * 0.85);
    tl.call(() => {
      fx.sfx.hop();
      panTo(x, y, per * 3);
      if (i === START && e.path.length > 1) {
        const c = fx.center(cells[START]);
        fx.burst(c.x, c.y, { colors: ['#06d6a0', '#ffd166', '#2e86de'], n: 24, shape: 'star', speed: 5 });
      }
    }, null, at);
    py = y;
  });
  await tl.then();
  tk.classList.remove('moving');
  shownPos[e.pid] = last;
  fx.sfx.land();
  layoutTokens(0.22);
  await sleep(160);
}

function anchor(id) {
  if (id === 'bank') return fx.center($('#logo .cl-sticker'));
  if (id === 'pot') return fx.center(cells[PARKING]);
  if (tokens[id]) return fx.center(tokens[id]);
  const r = rows[id];
  return r ? fx.center($('.ll-av', r)) : fx.center($('#logo'));
}

function bumpCash(pid, delta) {
  if (cashShown[pid] == null) return;
  animateCash(pid, cashShown[pid] + delta);
}

function animateCash(pid, to) {
  const r = rows[pid];
  const from = cashShown[pid] ?? to;
  cashShown[pid] = to;
  const targets = [r ? $('.pcash', r) : null, pid === H.me() ? $('#meBar .me-cash') : null, pid === H.me() ? $('#meMini .mm-cash') : null].filter(Boolean);
  if (isLow()) targets.forEach((x) => { x.textContent = money(to); });
  else {
    const o = { v: from };
    gsap.to(o, { v: to, duration: 0.38, ease: 'power2.out', onUpdate() { targets.forEach((x) => { x.textContent = money(o.v); }); } });
  }
  targets.forEach((x) => {
    x.classList.remove('up', 'down');
    void x.offsetWidth;
    x.classList.add(to >= from ? 'up' : 'down');
  });
}

async function animPay(e) {
  if (e.quiet) {
    if (e.from !== 'bank' && e.from !== 'pot') bumpCash(e.from, -e.amt);
    if (e.to !== 'bank' && e.to !== 'pot') bumpCash(e.to, e.amt);
    if (e.to === 'pot') setPot(potShown + e.amt);
    return;
  }
  const a = anchor(e.from);
  const b = anchor(e.to);
  const n = Math.max(2, Math.min(8, Math.round(e.amt / 60)));
  const flight = fx.flyCoins(a, b, n, speed);
  if (e.from !== 'bank' && e.from !== 'pot') {
    bumpCash(e.from, -e.amt);
    if (a) fx.floatText(a.x, a.y - 18, `−${money(e.amt)}`, { color: '#ef476f', size: 18 });
  }
  if (e.jackpot) {
    fx.sfx.jackpot();
    const c = fx.center(cells[PARKING]);
    fx.confetti(c.x, c.y);
    fx.banner(t('jackpotWin', { m: money(e.amt) }), pl(e.to)?.name || '', 'gold', 1);
  }
  if (e.why === 'Passed START') {
    const c = fx.center(cells[START]);
    fx.floatText(c.x, c.y - 30, t('passStart', { m: money(e.amt) }), { color: '#06a77d', size: 18 });
  }
  if (e.why && e.why.startsWith('Rent') && a) {
    fx.stampAt(a.x, a.y - 48, whyText(e.why), 'blue');
    paper('rustle');
  }
  await Promise.race([flight, fx.wait(800 / speed)]);
  if (e.to !== 'bank' && e.to !== 'pot') {
    bumpCash(e.to, e.amt);
    if (b) fx.floatText(b.x, b.y - 18, `+${money(e.amt)}`, { color: '#06a77d', size: 18 });
  }
  if (e.to === 'pot' || e.from === 'pot') setPot(e.to === 'pot' ? (potShown + e.amt) : 0);
  await sleep(e.jackpot ? 1000 : 120);
}

function deedMini(i, p) {
  const sp = SPACES[i];
  const d = el('div', 'deed-fly');
  const band = sp.type === 'city' ? GROUPS[sp.group].color : '#2e86de';
  d.innerHTML = `<div class="df-face df-back"><span>🏠</span><b>${esc(t('deedWord'))}</b></div><div class="df-face df-front"><div class="df-band" style="background:${band}"></div><div class="df-ic">${sp.type === 'city' ? (CITY_ICON[sp.name] || '🏙️') : sp.icon}</div><div class="df-name">${esc(spName(i))}</div><div class="df-own">${avHtml(p, 'sm')}<span>${esc(p.name)}</span></div><div class="df-stamp">${esc(t('soldStamp'))}</div></div>`;
  return d;
}

async function animSold(e) {
  const p = pl(e.pid);
  if (e.k === 'sold') {
    const box = $('#auctionBox .auction');
    if (box) {
      const st = el('div', 'stamp', p ? t('soldStamp') : t('noSale'));
      box.append(st);
      paper('stamp');
      if (!isLow()) gsap.fromTo(st, { scale: 2.6, opacity: 0, rotation: -25 }, { scale: 1, opacity: 1, rotation: -12, duration: 0.22, ease: 'power4.in' });
      await sleep(800);
    }
    if (!p) return;
  }
  const i = e.sp;
  if (e.free) {
    paper('pop');
    setOwner(i, { o: e.pid, h: 0, m: false }, true);
    await sleep(70);
    return;
  }
  fx.sfx.buy();
  if (!isLow() && speed < 3) {
    const c = fx.center(cells[i]);
    const d = deedMini(i, p);
    $('#fxLayer').append(d);
    const mid = { x: innerWidth / 2, y: innerHeight * 0.42 };
    gsap.set(d, { x: c.x, y: c.y, xPercent: -50, yPercent: -50, scale: 0.3, rotationY: 0 });
    const tl = gsap.timeline({ onComplete: () => d.remove() });
    tl.to(d, { x: mid.x, y: mid.y, scale: 1, rotation: -3, duration: 0.3 / speed, ease: 'back.out(1.6)' })
      .to(d, { rotationY: 180, duration: 0.38 / speed, ease: 'back.out(1.4)' })
      .call(() => paper('stamp'))
      .fromTo($('.df-stamp', d), { scale: 2.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.18, ease: 'power4.in' })
      .to(d, { x: c.x, y: c.y, scale: 0.2, opacity: 0, duration: 0.3 / speed, ease: 'power2.in' }, '+=0.35');
    await tl.then();
    fx.burst(c.x, c.y, { colors: [p.color, '#ffd166'], n: 18, shape: 'star', speed: 4 });
  }
  setOwner(i, { o: e.pid, h: 0, m: false }, true);
  await sleep(200);
}

async function animCard(e) {
  const p = pl(e.pid);
  const box = $('#cardBox');
  const deckIdx = e.deck === 'fortune' ? 'fortune' : 'treasury';
  const icon = (e.deck === 'fortune' ? FORTUNE : TREASURY)[e.idx].icon;
  box.innerHTML = '';
  const card = el('div', `bigcard ${deckIdx}`);
  card.innerHTML = `<div class="bc-face bc-back"><div class="bc-logo">${e.deck === 'fortune' ? '🍀' : '🏦'}</div><div class="bc-deck">${esc(t(deckIdx))}</div></div>
    <div class="bc-face bc-front"><div class="bc-title">${esc(t(deckIdx))}</div><div class="bc-icon">${icon}</div><div class="bc-text">${esc(cardText(e.deck, e.idx))}</div><div class="bc-who">${p ? `${esc(p.emoji)} ${esc(p.name)}` : ''}</div></div>`;
  box.append(card);
  card.addEventListener('click', () => { card._skip = true; });
  paper('rustle');
  if (isLow()) {
    gsap.set(card, { rotationY: 180 });
    await sleep(1500);
  } else {
    const deck = $(`.deck.${e.deck}`);
    const dc = fx.center(deck);
    const bc = fx.center(box);
    const dx = dc ? dc.x - bc.x : 0;
    const dy = dc ? dc.y - bc.y : -200;
    const tl = gsap.timeline();
    tl.fromTo(card, { x: dx, y: dy, scale: 0.3, rotation: -12, rotationY: 0 }, { x: 0, y: 0, scale: 1, rotation: -2, duration: 0.38 / speed, ease: 'back.out(1.4)' })
      .to(card, { rotationY: 180, duration: 0.38 / speed, ease: 'back.out(1.6)' });
    await tl.then();
    for (let k = 0; k < 16 && !card._skip; k++) await sleep(100);
    await gsap.to(card, { y: -80, opacity: 0, scale: 0.85, rotation: 6, duration: 0.22 / speed, ease: 'power2.in' }).then();
  }
  box.innerHTML = '';
}

async function animJail(e) {
  const tk = tokens[e.pid];
  if (!tk) return;
  const [x, y] = cellCenter(JAIL);
  fx.sfx.whoosh();
  panTo(x, y, 0.38);
  if (isLow()) gsap.set(tk, { x, y });
  else {
    const sx = gsap.getProperty(tk, 'x');
    const sy = gsap.getProperty(tk, 'y');
    await gsap.to(tk, { keyframes: { x: [(sx + x) / 2, x], y: [Math.min(sy, y) - 140, y] }, rotation: 360, duration: 0.7 / speed, ease: 'power2.inOut' }).then();
    gsap.set(tk, { rotation: 0 });
  }
  shownPos[e.pid] = JAIL;
  tk.classList.add('jailed');
  fx.sfx.jail();
  fx.shake($('#viewport'), 10);
  layoutTokens(0.22);
  await fx.banner(t('toJail'), pl(e.pid)?.name || '', 'red', 0.5 / speed);
}

async function animBankrupt(e) {
  const p = pl(e.pid);
  const tk = tokens[e.pid];
  fx.sfx.fail();
  if (tk) {
    if (!isLow()) gsap.to(tk, { scale: 0, rotation: 90, duration: 0.3, onComplete: () => tk.remove() });
    else tk.remove();
    delete tokens[e.pid];
  }
  if (!p) return;
  const card = el('div', 'tear');
  const face = `<div class="tear-in">${avHtml(p, 'xl')}<b>${esc(p.name)}</b><span class="tear-stamp">${esc(t('bankruptStamp'))}</span><small>${esc(e.to && pl(e.to) ? t('bankruptTo', { name: pl(e.to).name }) : t('bankruptBank'))}</small></div>`;
  card.innerHTML = `<div class="half l">${face}</div><div class="half r">${face}</div>`;
  card.addEventListener('click', () => { card._skip = true; });
  document.body.append(card);
  paper('stamp');
  if (isLow()) {
    await sleep(1200);
    card.remove();
    return;
  }
  const tl = gsap.timeline();
  tl.fromTo(card, { scale: 0.6, opacity: 0, rotation: -6 }, { scale: 1, opacity: 1, rotation: -2, duration: 0.3, ease: 'back.out(2)' })
    .fromTo($('.tear-stamp', card.firstChild), { scale: 2.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.18, ease: 'power4.in' })
    .add(() => paper('peel'), '+=0.45')
    .to($('.half.l', card), { x: -60, y: 120, rotation: -22, opacity: 0, duration: 0.5, ease: 'power2.in' }, '>')
    .to($('.half.r', card), { x: 60, y: 140, rotation: 18, opacity: 0, duration: 0.5, ease: 'power2.in' }, '<');
  await Promise.race([tl.then(), new Promise((r) => { const id = setInterval(() => { if (card._skip) { clearInterval(id); r(); } }, 100); setTimeout(() => clearInterval(id), 1700); })]);
  card.remove();
}

/* ---------- cells ---------- */

function setOwner(i, pr, animate) {
  const c = cells[i];
  const o = $('.owner', c);
  const p = pr.o ? pl(pr.o) : null;
  propShown[i] = { ...(propShown[i] || { h: 0, m: false }), o: pr.o };
  c.classList.toggle('owned', !!p);
  c.style.setProperty('--oc', p ? p.color : 'transparent');
  if (p) {
    o.style.setProperty('--c', p.color);
    $('.owner-emo', o).textContent = p.emoji;
    if (animate && !isLow()) gsap.fromTo($('.owner-emo', o), { scale: 2.2, opacity: 0, rotation: -30 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.3, ease: 'back.out(2.5)' });
  }
}

function setHouses(i, h, animate) {
  const box = $('.houses', cells[i]);
  if (!box) return;
  const first = box.firstChild;
  const prev = first && first.classList.contains('sky') ? 6 : first && first.classList.contains('hotel') ? 5 : box.childElementCount;
  box.innerHTML = '';
  if (h === 6) box.append(el('div', 'sky'));
  else if (h === 5) box.append(el('div', 'hotel'));
  else for (let k = 0; k < h; k++) box.append(el('div', 'house'));
  if (animate && h !== prev) {
    if (h > prev) {
      const last = box.lastChild;
      if (last && !isLow()) gsap.fromTo(last, { y: -24, scale: 1.8, opacity: 0, rotation: -20 }, { y: 0, scale: 1, opacity: 1, rotation: 0, duration: 0.3, ease: 'back.out(3)' });
      fx.sfx.build();
      paper('peel');
      const c = fx.center(cells[i]);
      fx.burst(c.x, c.y, { colors: [h === 6 ? '#2e86de' : h === 5 ? '#ef476f' : '#06d6a0', '#ffd166'], n: h >= 5 ? 26 : 12, speed: 4, shape: h >= 5 ? 'star' : 'circle' });
    } else paper('peel');
  }
}

function renderCells(s) {
  s.props.forEach((pr, i) => {
    if (!pr) return;
    const prev = propShown[i];
    if (!prev || prev.o !== pr.o) {
      if (pr.o) setOwner(i, pr, !!prev);
      else {
        cells[i].classList.remove('owned');
        propShown[i] = { o: null, h: 0, m: false };
      }
    }
    if (!prev || prev.h !== pr.h) setHouses(i, pr.h, !!prev);
    if (!prev || prev.z !== pr.z) setZone(i, pr.z, !!prev);
    if (!prev || prev.t !== pr.t) setTerminal(i, pr.t, !!prev);
    cells[i].classList.toggle('mortgaged', pr.m);
    const local = (s.market || []).filter((e) => e.target !== 'all');
    const mm = local.length ? marketMult({ ...s, market: local }, i) : 1;
    cells[i].classList.toggle('boom', mm > 1.001);
    cells[i].classList.toggle('crash', mm < 0.999);
    propShown[i] = { o: pr.o, h: pr.h, m: pr.m, z: pr.z, t: pr.t };
  });
  const p = me();
  document.body.classList.toggle('picking', s.phase === 'playing' && s.stage === 'teleport' && !!p && s.players[s.turn].id === p.id && !busy);
  setPot(s.pot);
  renderSkyline(s);
}

function badge(i, cls) {
  let b = $('.' + cls, cells[i]);
  if (!b) {
    b = el('div', cls);
    $('.inner', cells[i]).append(b);
  }
  return b;
}

function setZone(i, z, animate) {
  const b = badge(i, 'zbadge');
  b.textContent = z === 'park' ? '🌳' : z === 'factory' ? '🏭' : '';
  b.hidden = !z;
  cells[i].classList.toggle('factory', z === 'factory');
  if (animate && z) {
    if (!isLow()) gsap.fromTo(b, { scale: 2.4, opacity: 0, y: -30 }, { scale: 1, opacity: 1, y: 0, duration: 0.3, ease: 'back.out(2.5)' });
    const c = fx.center(cells[i]);
    fx.burst(c.x, c.y, { colors: z === 'park' ? ['#06d6a0', '#a7f3d0'] : ['#8d89ad', '#2b2a4c'], n: 18, speed: 4, shape: z === 'park' ? 'star' : 'shard' });
    paper('peel');
  }
}

function setTerminal(i, on, animate) {
  const b = badge(i, 'tbadge');
  b.textContent = on ? '🛫' : '';
  b.hidden = !on;
  if (animate && on) {
    if (!isLow()) gsap.fromTo(b, { scale: 0, rotation: -90 }, { scale: 1, rotation: 0, duration: 0.3, ease: 'back.out(3)' });
    paper('peel');
  }
}

function warpPick(i) {
  const s = latest;
  const p = me();
  if (!s || !p || s.phase !== 'playing' || s.stage !== 'teleport' || s.players[s.turn].id !== p.id) return false;
  paper('stamp');
  document.body.classList.remove('picking');
  H.send({ t: 'teleport', sp: i });
  return true;
}

let cheatTurn = -1;
function openCheat(s) {
  const p = me();
  if (!p) return;
  paper('rustle');
  const others = s.players.filter((q) => !q.bankrupt && q.id !== p.id);
  const sh = sheet(`<h2>🃏 ${esc(t('cheatTitle'))}</h2><p class="sh-fine">${esc(t('cheatSub'))}</p>
    <button class="pp-btn primary wide" data-skim>💵 ${esc(t('skimBtn', { m: money(SKIM_AMT) }))}</button>
    <div class="ll-sub">${esc(t('swipeFrom', { m: money(SWIPE_AMT) }))}</div>
    <div class="pick-row">${others.map((q) => `<button class="pick-p" data-q="${q.id}">${avHtml(q)}<span>${esc(q.name)}</span></button>`).join('')}</div>
    <div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`);
  const go = (a, msg) => {
    cheatTurn = s.turnId;
    H.send(a);
    sh.close();
    toast(msg, 'good');
    $('#actions').dataset.key = '';
    renderActions(latest);
  };
  sh.el.querySelector('[data-skim]').onclick = () => go({ t: 'cheat', kind: 'skim' }, t('skimmed'));
  sh.el.querySelectorAll('[data-q]').forEach((b) => {
    b.onclick = () => go({ t: 'cheat', kind: 'swipe', target: b.dataset.q }, t('swiped', { name: P(s, b.dataset.q)?.name || '?' }));
  });
}

function openAccuse(s) {
  const p = me();
  if (!p) return;
  paper('rustle');
  const cands = [s.players[s.turn], s.prevPid ? P(s, s.prevPid) : null].filter((q, k, arr) => q && !q.bankrupt && q.id !== p.id && arr.indexOf(q) === k);
  const sh = sheet(`<h2>🚨 ${esc(t('accuseTitle'))}</h2><p class="sh-fine">${esc(t('accuseSub'))}</p>
    <div class="pick-row">${cands.map((q) => `<button class="pick-p" data-q="${q.id}">${avHtml(q)}<span>${esc(q.name)}</span></button>`).join('') || `<p>${esc(t('nobodyAccuse'))}</p>`}</div>
    <div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`);
  sh.el.querySelectorAll('[data-q]').forEach((b) => {
    b.onclick = () => { paper('stamp'); H.send({ t: 'accuse', target: b.dataset.q }); sh.close(); };
  });
}

let potShown = -1;
function setPot(v) {
  if (v === potShown) return;
  const from = Math.max(0, potShown);
  potShown = v;
  const lbls = [$('#potLabel'), $('#potCenter')].filter(Boolean);
  if (isLow()) lbls.forEach((l) => { l.textContent = money(v); });
  else {
    const o = { v: from };
    gsap.to(o, { v, duration: 0.38, onUpdate() { lbls.forEach((l) => { l.textContent = money(o.v); }); } });
    gsap.fromTo(cells[PARKING], { scale: 1.1 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' });
  }
}

/* ---------- sidebar ---------- */

function setupSide() {
  const em = $('#emotes');
  EMOTES.forEach((e) => {
    const b = el('button', 'emote', e);
    b.type = 'button';
    b.onclick = () => {
      if (b.dataset.cool) return;
      b.dataset.cool = '1';
      setTimeout(() => { delete b.dataset.cool; }, 700);
      H.emote(e);
    };
    em.append(b);
  });
  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#chatIn');
    const tx = inp.value.trim();
    if (tx && sendChat(tx)) inp.value = '';
  });
  $('#tradeBtn').onclick = () => openTrade();
  $('#accuseBtn').onclick = () => { paper('tap'); if (latest) openAccuse(latest); };
}

function renderPlayers(s) {
  const list = $('#players');
  const order = s.players.map((p) => p.id).join(',');
  s.players.forEach((p) => {
    let r = rows[p.id];
    if (!r) {
      r = el('div', 'prow');
      r.dataset.pid = p.id;
      r.innerHTML = '<span class="ll-av"></span><div class="pinfo"><div class="pname"><span class="nm"></span><span class="badges"></span></div><div class="chips"></div></div><div class="pcash"></div>';
      r.addEventListener('click', (ev) => {
        if (ev.target.closest('.chip')) return;
        const tk = tokens[p.id];
        if (tk) {
          panTo(gsap.getProperty(tk, 'x'), gsap.getProperty(tk, 'y'), 0.38);
          if (!isLow()) gsap.fromTo(tk, { scale: 1.7 }, { scale: 1, duration: 0.38, ease: 'back.out(3)' });
        }
      });
      rows[p.id] = r;
      cashShown[p.id] = p.cash;
      $('.pcash', r).textContent = money(p.cash);
      list.append(r);
    }
    const av = $('.ll-av', r);
    av.textContent = p.emoji;
    av.style.setProperty('--c', p.color);
    $('.nm', r).textContent = p.name;
    const badges = [];
    if (p.id === H.hostPid()) badges.push('👑');
    if (p.bot) badges.push('🤖');
    if (p.inJail) badges.push('🔒');
    if (p.jailCards) badges.push('🗝️');
    if (!p.connected && !p.bot) badges.push('📴');
    $('.badges', r).textContent = badges.join(' ');
    r.classList.toggle('turn', s.phase === 'playing' && s.players[s.turn].id === p.id);
    r.classList.toggle('me', p.id === H.me());
    r.classList.toggle('out', p.bankrupt);
    if (cashShown[p.id] !== p.cash) animateCash(p.id, p.cash);
    const owned = [];
    s.props.forEach((pr, i) => { if (pr && pr.o === p.id) owned.push(i); });
    const sig = owned.map((i) => `${i}:${s.props[i].h}:${s.props[i].m ? 1 : 0}`).join(',');
    const chips = $('.chips', r);
    if (chips.dataset.sig !== sig) {
      chips.dataset.sig = sig;
      chips.innerHTML = '';
      owned.forEach((i) => chips.append(chipEl(i, s.props[i])));
    }
  });
  if (list.dataset.order !== order) {
    list.dataset.order = order;
    s.players.forEach((p) => list.append(rows[p.id]));
  }
  $('#aliveCount').textContent = `${s.players.filter((p) => !p.bankrupt).length} / ${s.players.length}`;
}

function chipEl(i, pr) {
  const sp = SPACES[i];
  const c = el('span', 'chip' + (pr && pr.m ? ' m' : ''));
  if (sp.type === 'city') c.style.background = GROUPS[sp.group].color;
  else c.textContent = sp.icon;
  if (pr && pr.h) c.dataset.h = pr.h >= 5 ? 'H' : String(pr.h);
  c.title = spName(i);
  c.addEventListener('click', () => openSpace(i));
  return c;
}

function renderMe(s) {
  const p = me();
  const bar = $('#meBar');
  const mini = $('#meMini');
  if (!p) {
    $('.me-avatar', bar).textContent = '👀';
    $('.me-name', bar).textContent = t('spectating');
    $('.me-cash', bar).textContent = '';
    $('.me-worth', bar).textContent = '';
    $('#tradeBtn').disabled = true;
    mini.innerHTML = `<span class="ll-av sm">👀</span><span class="mm-cash">${esc(t('spectating'))}</span>`;
    return;
  }
  const av = $('.me-avatar', bar);
  av.textContent = p.emoji;
  av.style.setProperty('--c', p.color);
  $('.me-name', bar).textContent = p.name + (p.bankrupt ? ` · ${t('bankruptTag')}` : '');
  if (!$('.me-cash', bar).dataset.init) {
    $('.me-cash', bar).dataset.init = '1';
    $('.me-cash', bar).textContent = money(p.cash);
  }
  if (!mini.dataset.init) {
    mini.dataset.init = '1';
    mini.innerHTML = `${avHtml(p, 'sm')}<span class="mm-cash">${money(p.cash)}</span>`;
  }
  $('.me-worth', bar).textContent = t('netWorth', { m: money(netWorth(s, p)) });
  $('#tradeBtn').disabled = p.bankrupt || s.phase !== 'playing';
  $('#tradeTab').disabled = p.bankrupt || s.phase !== 'playing';
}

function renderFeed(s) {
  const feed = $('#feed');
  const fresh = s.log.filter((l) => l.id > lastLogId);
  if (!fresh.length) return;
  lastLogId = fresh[fresh.length - 1].id;
  const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
  fresh.slice(-30).forEach((l) => {
    const line = el('div', 'fl');
    const p = l.pid ? P(s, l.pid) : null;
    if (p) {
      const dot = el('span', 'dot');
      dot.style.background = p.color;
      line.append(dot);
    }
    line.append(document.createTextNode(trLog(l.t, s)));
    feed.append(line);
  });
  while (feed.childElementCount > 150) feed.firstChild.remove();
  if (atBottom) feed.scrollTop = feed.scrollHeight;
}

export function addChat(pid, text) {
  const p = pl(pid);
  const feed = $('#feed');
  const line = el('div', 'fl chat');
  const who = el('b', '', `${p ? p.emoji + ' ' + p.name : t('spectator')}: `);
  if (p) who.style.color = `color-mix(in srgb, ${p.color} 55%, #2b2a4c)`;
  line.append(who, document.createTextNode(text));
  feed.append(line);
  feed.scrollTop = feed.scrollHeight;
  if (!inGame) return;
  fx.sfx.chat();
  if (isPhone() && sheetTab !== 'chat' && pid !== H.me()) {
    unread++;
    updateBadge();
    toast(`${p ? p.emoji + ' ' + p.name : t('spectator')}: ${text.length > 60 ? text.slice(0, 60) + '…' : text}`);
  }
  const tk = tokens[pid];
  if (tk && inGame) {
    const c = fx.center(tk);
    const bub = el('div', 'bubble', text.length > 40 ? text.slice(0, 40) + '…' : text);
    $('#fxLayer').append(bub);
    gsap.set(bub, { x: c.x, y: c.y - 26, xPercent: -50, yPercent: -100 });
    gsap.timeline({ onComplete: () => bub.remove() })
      .from(bub, { scale: 0, duration: 0.22, ease: 'back.out(2)' })
      .to(bub, { opacity: 0, duration: 0.3 }, 3);
  }
}

export function showEmote(pid, e) {
  const tk = tokens[pid];
  const r = rows[pid];
  [tk, r ? $('.ll-av', r) : null].forEach((src, k) => {
    const c = fx.center(src);
    if (!c || (k === 0 && !inGame) || !c.x) return;
    const n = isLow() ? 1 : 3;
    for (let m = 0; m < n; m++) {
      const d = el('div', 'emote-float', e);
      $('#fxLayer').append(d);
      gsap.set(d, { x: c.x + (Math.random() - 0.5) * 30, y: c.y, xPercent: -50, yPercent: -50 });
      gsap.timeline({ delay: m * 0.12, onComplete: () => d.remove() })
        .from(d, { scale: 0, duration: 0.22, ease: 'back.out(3)' })
        .to(d, { y: c.y - 100 - Math.random() * 30, rotation: (Math.random() - 0.5) * 40, duration: 1.2, ease: 'power1.out' }, 0)
        .to(d, { opacity: 0, duration: 0.3 }, 0.9);
    }
  });
  paper('pop');
}

/* ---------- center & HUD ---------- */

function renderCenter(s) {
  const c = s.players[s.turn];
  const p = me();
  if (c) {
    const mine = p && c.id === p.id;
    $('#phaseTitle').textContent = s.phase === 'over' ? t('gameOver') : `${t('roundN', { n: s.round })} · ${mine ? t('yourTurnShort') : t('turnOf', { name: c.name })}`;
  }
  if (s.settings.mode === 'property') {
    const left = unownedCount(s);
    if (lastUnowned != null && left < lastUnowned && s.phase === 'playing') {
      const mark = [10, 5, 3, 1].find((m) => left <= m && lastUnowned > m);
      if (mark) fx.banner(t('propsLeft', { n: left }), t('propsLeftSub'), 'blue', 0.8);
    }
    lastUnowned = left;
  }
  const mb = $('#marketBar');
  const fx2 = (s.market || []).filter((e) => e.kind !== 'stimulus' && e.kind !== 'proptax');
  mb.hidden = !packOn(s, 'market') || !fx2.length || s.phase !== 'playing';
  const mtxt = fx2.map((e) => `${marketShort(e)} (${e.until - s.round + 1})`).join(' · ');
  if (mb.textContent !== mtxt) mb.textContent = mtxt;
  $('#die3').parentElement.hidden = !packOn(s, 'turbo');
  const canAccuse = packOn(s, 'cheats') && s.phase === 'playing' && p && !p.bankrupt && !(s.accused || {})[`${s.turnId}:${p.id}`]
    && (s.players[s.turn].id !== p.id || (s.prevPid && s.prevPid !== p.id));
  $('#accuseBtn').hidden = !canAccuse;
  renderTurnCues(s);
  renderNow(s);
  renderBuy(s);
  renderAuction(s);
}

function renderActions(s, force = false) {
  const box = $('#actions');
  const hold = busy && !force;
  if (!s || s.phase === 'lobby') return;
  const c = s.players[s.turn];
  const p = me();
  const mine = s.phase === 'playing' && c && p && c.id === p.id;
  const key = [getLang(), s.phase, s.turnId, s.stage, mine, hold, p && p.inJail, p && p.jailCards, p && p.cash >= JAIL_FINE, (s.choices || []).join(','), cheatTurn === s.turnId].join('|');
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML = '';
  if (s.phase !== 'playing') return;
  if (!mine) return;
  if (hold) return;
  if (s.stage === 'roll') {
    box.append(btn(`🎲 ${t('roll')}`, 'primary big', () => H.send({ t: 'roll' })));
    if (p.inJail) {
      box.append(btn(t('payBail', { m: money(JAIL_FINE) }), '', () => H.send({ t: 'payJail' }), p.cash < JAIL_FINE));
      if (p.jailCards) box.append(btn(`🗝️ ${t('useCard')}`, '', () => H.send({ t: 'useCard' })));
    }
  } else if (s.stage === 'end') {
    box.append(btn(`${t('endTurn')} ➜`, 'primary big', () => H.send({ t: 'end' })));
  } else if (s.stage === 'bus') {
    const best = Math.max(...s.choices);
    s.choices.forEach((n) => {
      const b = btn(`🚌 ${t('moveN', { n })}`, n === best ? 'primary' : '', () => H.send({ t: 'busPick', n }));
      const dest = cells[(p.pos + n) % SPACES.length];
      b.addEventListener('mouseenter', () => dest.classList.add('preview'));
      b.addEventListener('mouseleave', () => dest.classList.remove('preview'));
      b.addEventListener('click', () => dest.classList.remove('preview'));
      box.append(b);
    });
  } else if (s.stage === 'teleport') {
    box.append(btn(`✨ ${t('bestPick')}`, 'primary', () => H.send({ t: 'teleport', sp: bestTeleport(s, p) })));
  }
  if (packOn(s, 'cheats') && ['roll', 'end', 'buy'].includes(s.stage) && cheatTurn !== s.turnId) {
    const cb = el('button', 'pp-btn ghost cheat-btn', '🃏');
    cb.type = 'button';
    cb.title = t('cheat');
    cb.onclick = () => openCheat(latest);
    box.append(cb);
  }
  if (!isLow()) [...box.children].forEach((ch, k) => gsap.from(ch, { y: 18, opacity: 0, scale: 0.85, delay: k * 0.05, duration: 0.22, ease: 'back.out(2)', clearProps: 'transform,opacity' }));
}

function deedEl(s, i, compact = false) {
  const sp = SPACES[i];
  const pr = s.props[i];
  const d = el('div', 'deed' + (compact ? ' compact' : ''));
  d.style.setProperty('--g', sp.type === 'city' ? GROUPS[sp.group].color : sp.type === 'airport' ? '#2e86de' : '#ffd166');
  const head = el('div', 'deed-head');
  head.append(
    el('div', 'deed-kicker', sp.type === 'city' ? groupName(sp.group) : t(sp.type === 'airport' ? 'airport' : 'utility')),
    el('div', 'deed-name', (sp.type === 'city' ? (CITY_ICON[sp.name] || '') : sp.icon) + ' ' + spName(i)),
  );
  d.append(head);
  const body = el('div', 'deed-body');
  const row = (a, b, hl = false) => {
    const r = el('div', 'drow' + (hl ? ' hl' : ''));
    r.append(el('span', '', a), el('span', '', b));
    body.append(r);
  };
  row(t('price'), money(sp.price));
  if (!compact) {
    if (sp.type === 'city') {
      const full = pr && pr.o && pr.h === 0 && SPACES.filter((x) => x.group === sp.group && x.type === 'city').every((x) => s.props[x.i].o === pr.o);
      row(t('rent'), money(sp.rent[0]), pr && pr.o && pr.h === 0 && !full);
      row(t('fullSet'), money(sp.rent[0] * 2), full);
      [1, 2, 3, 4].forEach((k) => row(t('housesN', { n: k }), money(sp.rent[k]), pr && pr.h === k));
      row(t('hotel'), money(sp.rent[5]), pr && pr.h === 5);
      if (packOn(s, 'sky')) row(`🏙️ ${t('skyscraper')}`, money(sp.rent[6]), pr && pr.h === 6);
      row(t('houseCost'), money(sp.houseCost));
      if (packOn(s, 'sky')) row(t('skyCost'), money(buildCost(i, 6)));
    } else if (sp.type === 'airport') {
      [1, 2, 3, 4].forEach((n) => row(t('airportsN', { n }), money(25 * 2 ** (n - 1))));
      if (packOn(s, 'sky')) row(`🛫 ${t('terminal')} (${money(TERMINAL_COST)})`, t('rentX2'), pr && pr.t);
    } else {
      row(t('util1'), t('util1v'));
      row(t('util2'), t('util2v'));
    }
    row(t('mortgage'), money(sp.price / 2));
  }
  d.append(body);
  return d;
}

function renderBuy(s) {
  const box = $('#buyBox');
  if (s.phase !== 'playing' || s.stage !== 'buy' || s.pending == null) {
    if (box.dataset.key) {
      box.dataset.key = '';
      const kids = [...box.children];
      if (isLow()) kids.forEach((k) => k.remove());
      else gsap.to(kids, { scale: 0.8, opacity: 0, duration: 0.12, onComplete: () => kids.forEach((k) => k.remove()) });
    }
    return;
  }
  const key = `${s.turnId}:${s.pending}:${getLang()}`;
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML = '';
  const c = s.players[s.turn];
  const sp = SPACES[s.pending];
  const d = deedEl(s, s.pending, c.id !== H.me());
  const acts = el('div', 'deed-actions');
  if (c.id === H.me()) {
    acts.append(
      btn(t('buyFor', { m: money(sp.price) }), 'primary', () => H.send({ t: 'buy' }), c.cash < sp.price, c.cash < sp.price ? t('notEnough') : ''),
      btn(`🔨 ${t('toAuction')}`, '', () => H.send({ t: 'decline' })),
    );
  } else acts.append(el('div', 'waiting', `${c.emoji} ${t('verb_buy', { name: c.name })}`));
  d.append(acts);
  box.append(d);
  paper('rustle');
  if (!isLow()) gsap.fromTo(d, { rotationY: -90, scale: 0.6, opacity: 0 }, { rotationY: 0, scale: 1, opacity: 1, duration: 0.38, ease: 'back.out(1.5)' });
}

let aucUI = null;
function renderAuction(s) {
  const box = $('#auctionBox');
  if (s.phase !== 'playing' || s.stage !== 'auction' || !s.auction) {
    if (aucUI) { aucUI = null; box.innerHTML = ''; }
    return;
  }
  const a = s.auction;
  const key = `${s.turnId}:${a.sp}`;
  if (!aucUI || aucUI.key !== key) {
    box.innerHTML = '';
    const wrap = el('div', 'auction');
    const head = el('div', 'auc-head');
    const timer = el('div', 'sh-timer');
    timer.innerHTML = '<i></i><b></b>';
    head.append(el('div', 'auc-title', `🔨 ${t('auction')}`), timer);
    const bid = el('div', 'auc-bid', '$0');
    const who = el('div', 'auc-who', t('noBids'));
    const btns = el('div', 'auc-btns');
    const custom = el('div', 'auc-custom');
    const inp = el('input', 'pp-input');
    inp.type = 'number';
    inp.min = '1';
    inp.placeholder = t('amount');
    const cb = el('button', 'pp-btn small', t('bid'));
    cb.type = 'button';
    cb.onclick = () => { const v = Math.floor(Number(inp.value)); if (v > 0) { paper('tap'); H.send({ t: 'bid', amt: v }); inp.value = ''; } };
    inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') cb.click(); });
    custom.append(inp, cb);
    wrap.append(head, deedEl(s, a.sp, true), bid, who, btns, custom);
    box.append(wrap);
    aucUI = { key, wrap, bid, who, btns, custom, lastBid: -1, timer };
    if (!isLow()) gsap.fromTo(wrap, { scale: 0.5, rotation: -6, opacity: 0 }, { scale: 1, rotation: -1, opacity: 1, duration: 0.38, ease: 'back.out(2)' });
  }
  const u = aucUI;
  if (u.lastBid !== a.bid) {
    u.lastBid = a.bid;
    u.bid.textContent = money(a.bid);
    if (!isLow()) gsap.fromTo(u.bid, { scale: 1.4 }, { scale: 1, duration: 0.22, ease: 'back.out(3)' });
  }
  const bidder = a.bidder ? P(s, a.bidder) : null;
  u.who.innerHTML = bidder ? `${avHtml(bidder, 'sm')} ${esc(t('leads', { name: bidder.name }))}` : esc(t('noBids'));
  const p = me();
  const canBid = p && !p.bankrupt && a.bidder !== p.id;
  const sig = [a.bid, canBid, p && p.cash, getLang()].join('|');
  if (u.btns.dataset.sig !== sig) {
    u.btns.dataset.sig = sig;
    u.btns.innerHTML = '';
    if (p && !p.bankrupt) {
      [10, 50, 100].forEach((inc) => {
        const amt = a.bid + inc;
        const b = el('button', 'pp-btn small bidb', `+${inc} → ${money(amt)}`);
        b.type = 'button';
        b.disabled = !canBid || amt > p.cash;
        b.onclick = () => { paper('tap'); H.send({ t: 'bid', amt }); };
        u.btns.append(b);
      });
    } else u.btns.append(el('div', 'waiting', t('watching')));
    u.custom.hidden = !canBid;
  }
}

/* ---------- frame loop (timers) ---------- */

let lastTickSec = -1;
let lastUnowned = null;
const TOTAL_PROPS = SPACES.filter((_, i) => ownable(i)).length;

function modeBarText(s, now) {
  const st = s.settings;
  if (st.mode === 'time') {
    const left = Math.max(0, Math.ceil((s.endsAt - now) / 1000));
    return t('subTime', { clock: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` });
  }
  if (st.mode === 'property') return t('subProperty', { a: TOTAL_PROPS - unownedCount(s), b: TOTAL_PROPS });
  if (st.mode === 'rounds') return t('subRounds', { a: Math.min(s.round, st.rounds), b: st.rounds });
  return t('subClassic');
}

function moodFor(s) {
  if (!s || s.phase === 'lobby') return 'lobby';
  if (s.phase === 'over') return 'victory';
  const now = Date.now() + H.offset();
  const mine = s.players[s.turn] && s.players[s.turn].id === H.me();
  if (s.stage === 'auction' || (s.endsAt && s.endsAt - now < 60000) || (mine && s.turnEnds && s.turnEnds - now < 10000)) return 'tension';
  return 'play';
}

const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

function ambientTick() {
  if (!inGame || quality() !== 'high' || document.hidden || !latest || latest.phase !== 'playing') return;
  if (Math.random() < 0.6) flyPlane();
}

function flyPlane() {
  const ports = SPACES.filter((sp) => sp.type === 'airport').map((sp) => sp.i);
  const a = ports[Math.floor(Math.random() * ports.length)];
  const rest = ports.filter((x) => x !== a);
  const b = rest[Math.floor(Math.random() * rest.length)];
  const [x1, y1] = cellCenter(a);
  const [x2, y2] = cellCenter(b);
  const plane = el('div', 'plane', '✈️');
  $('#ambient').append(plane);
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + 45;
  gsap.set(plane, { x: x1, y: y1, rotation: ang, opacity: 0 });
  gsap.timeline({ onComplete: () => plane.remove() })
    .to(plane, { opacity: 1, duration: 0.4 })
    .to(plane, { x: x2, y: y2, duration: 5, ease: 'sine.inOut' }, 0)
    .to(plane, { opacity: 0, duration: 0.4 }, 4.6);
}

let hurryUI = null;

function frame() {
  const s = latest;
  setMood(moodFor(s));
  if (!s || s.phase !== 'playing') { $('#timer').hidden = true; return; }
  const now = Date.now() + H.offset();
  if (busy && Date.now() - busyAt > 3500 && s.players[s.turn].id === H.me()) {
    if (s.stage === 'buy') renderBuy(s);
    else if (['roll', 'end', 'bus', 'teleport'].includes(s.stage)) renderActions(s, true);
  }
  const sub = modeBarText(s, now);
  const ps = $('#phaseSub');
  if (ps.textContent !== sub) ps.textContent = sub;
  const tm = $('#timer');
  const cp = s.players[s.turn];
  if (H.isHost()) {
    if (!hurryUI) hurryUI = initHurry({ mount: tm.parentNode, before: tm, onHurry: () => H.hurry() });
    const can = s.stage !== 'auction' && !s.turnEnds && cp && !cp.bot && cp.connected && cp.id !== H.me();
    hurryUI.update(can ? `${s.turnId}:${s.stage}` : null, cp ? cp.name : '');
  }
  const showBar = s.settings.turnSeconds || s.hurried === s.turnId || (cp && !cp.connected && !cp.bot);
  if ((!s.turnEnds || !showBar) && s.stage !== 'auction') {
    tm.hidden = true;
  } else {
  const total = (s.settings.turnSeconds || (s.hurried === s.turnId ? 20 : 12)) * 1000;
  const rem = s.stage === 'auction' ? total : Math.max(0, s.turnEnds - now);
  const frac = Math.max(0, Math.min(1, rem / total));
  tm.hidden = s.stage === 'auction';
  $('i', tm).style.transform = `scaleX(${frac})`;
  $('b', tm).textContent = String(Math.ceil(rem / 1000));
  tm.classList.toggle('warn', rem < 10000);
  const mine = s.players[s.turn].id === H.me();
  const sec = Math.ceil(rem / 1000);
  if (mine && rem < 6000 && rem > 0 && sec !== lastTickSec && !busy && s.stage !== 'auction') {
    lastTickSec = sec;
    fx.sfx.tick();
  }
  }
  if (aucUI && s.auction) {
    const ar = Math.max(0, s.auction.ends - now);
    $('i', aucUI.timer).style.transform = `scaleX(${Math.min(1, ar / 10000)})`;
    $('b', aucUI.timer).textContent = String(Math.ceil(ar / 1000));
    aucUI.timer.classList.toggle('warn', ar < 3000);
  }
}

/* ---------- menu & sheets ---------- */

function openMenu() {
  paper('rustle');
  const q = qualityMode();
  const s = latest;
  const playing = s && s.phase === 'playing';
  const pct = (v) => Math.round(v * 100);
  const sh = sheet(`<h2>☰ ${esc(t('menu'))}</h2>
    <div class="sh-set">
      <div class="sh-setrow"><span>🌐 ${esc(t('language'))}</span><div class="sh-seg ll-seg-sm"><button data-lang="zh" class="${getLang() === 'zh' ? 'on' : ''}">中文</button><button data-lang="en" class="${getLang() === 'en' ? 'on' : ''}">English</button></div></div>
      <div class="sh-setrow"><span>🔊 ${esc(t('sound'))}</span><input type="range" min="0" max="100" value="${pct(fx.getSfxVolume())}" data-vol="sfx"></div>
      <div class="sh-setrow"><span>🎵 ${esc(t('music'))}</span><input type="range" min="0" max="100" value="${pct(getMusicVolume())}" data-vol="music"></div>
      <div><div class="sh-setrow"><span>✨ ${esc(t('graphics'))}<small>${esc(t('graphicsSub', { q: t('q_' + quality()) }))}</small></span></div>
      <div class="sh-seg">${['auto', 'low', 'med', 'high'].map((m) => `<button data-q="${m}" class="${q === m ? 'on' : ''}">${esc(t('q_' + m))}</button>`).join('')}</div></div>
    </div>
    <div class="sh-actions">
      <button class="pp-btn ghost" data-m="rules">📜 ${esc(t('howToPlay'))}</button>
      ${playing && H.isHost() ? `<button class="pp-btn ghost" data-m="end">🏁 ${esc(t('endGame'))}</button>` : ''}
      ${H.roomCode() ? `<button class="pp-btn danger" data-m="leave">🚪 ${esc(t('leave'))}</button>` : ''}
    </div>
    <div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`);
  sh.el.addEventListener('input', (e) => {
    const r = e.target.closest('[data-vol]');
    if (!r) return;
    const v = Number(r.value) / 100;
    if (r.dataset.vol === 'sfx') { fx.setSfxVolume(v); setUiVolume(v * 0.8); }
    else { fx.unlockAudio(); setMusicVolume(v); }
  });
  sh.el.addEventListener('change', (e) => { if (e.target.dataset.vol === 'sfx') fx.sfx.coin(); });
  sh.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang],[data-q],[data-m]');
    if (!b) return;
    paper('tap');
    if (b.dataset.lang) {
      sh.close();
      if (b.dataset.lang !== getLang()) toggleLang();
      openMenu();
    } else if (b.dataset.q) {
      setQualityMode(b.dataset.q);
      sh.el.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b));
    } else if (b.dataset.m === 'rules') { sh.close(); openRules(); }
    else if (b.dataset.m === 'end') { sh.close(); confirmEnd(); }
    else if (b.dataset.m === 'leave') { sh.close(); confirmLeave(); }
  });
}

function confirmLeave() {
  const sh = sheet(`<h2>🚪 ${esc(t('leaveQ'))}</h2><p>${esc(H.isHost() ? t('leaveHost') : t('leaveGuest'))}</p><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('stay'))}</button><button class="pp-btn danger" data-yes>${esc(t('leave'))}</button></div>`);
  sh.el.querySelector('[data-yes]').onclick = () => { save('last', ''); location.href = location.pathname; };
}

function openSpace(i) {
  if (!latest) return;
  paper('rustle');
  const sh = sheet('<div class="space-modal"></div><div class="sh-actions"><button class="pp-btn primary" data-close></button></div>', { onClose: () => { if (spaceModal && spaceModal.sh === sh) spaceModal = null; } });
  $('[data-close]', sh.el).textContent = t('close');
  const body = $('.space-modal', sh.el);
  spaceModal = { i, body, sh };
  fillSpace(body, i, latest);
}

function fillSpace(body, i, s) {
  body.innerHTML = '';
  const sp = SPACES[i];
  if (!ownable(i)) {
    const card = el('div', 'info-card t-' + sp.type);
    const icon = sp.type === 'fortune' ? '🍀' : sp.type === 'treasury' ? '🏦' : sp.icon;
    card.append(el('div', 'info-icon', icon), el('div', 'info-name', spName(i)), el('div', 'info-text', t('info_' + sp.type, { m: money(PASS_START), f: money(JAIL_FINE) })));
    if (sp.type === 'tax') card.append(el('div', 'info-amt', money(sp.amount)));
    if (sp.type === 'parking') card.append(el('div', 'info-amt', t('jackpotIs', { m: money(s.pot) })));
    body.append(card);
    return;
  }
  const pr = s.props[i];
  body.append(deedEl(s, i));
  const info = el('div', 'space-owner');
  const owner = pr.o ? P(s, pr.o) : null;
  if (owner) {
    info.innerHTML = `${avHtml(owner, 'sm')} ${esc(t('ownedBy', { name: owner.name }))}${pr.m ? ` · ${esc(t('mortgagedTag'))}` : ''}`;
    if (!pr.m) info.append(el('div', 'rent-now', t('rentNow', { v: sp.type === 'utility' ? t(calcRent(s, i, 1) >= 10 ? 'util2v' : 'util1v') : money(calcRent(s, i)) })));
    const notes = [];
    if (pr.z === 'park') notes.push(`🌳 ${t('notePark')}`);
    if (pr.z === 'factory') notes.push(`🏭 ${t('noteFactory')}`);
    if (pr.t) notes.push(`🛫 ${t('noteTerminal')}`);
    const mm = marketMult(s, i);
    if (Math.abs(mm - 1) > 0.001) notes.push(`📰 ${t('noteMarket', { x: +mm.toFixed(2) })}`);
    if (notes.length) info.append(el('div', 'hint', notes.join(' · ')));
  } else info.textContent = t('forSale');
  body.append(info);
  const myId = H.me();
  if (owner && owner.id === myId && s.phase === 'playing' && !owner.bankrupt) {
    const acts = el('div', 'manage');
    const mk = (label, ty, err) => {
      const b = el('button', 'pp-btn small' + (ty === 'build' ? ' primary' : ' ghost'), label);
      b.type = 'button';
      b.disabled = !!err;
      if (err) b.title = trErr(err);
      b.onclick = () => { paper('tap'); H.send({ t: ty, sp: i }); };
      acts.append(b);
    };
    if (sp.type === 'city') {
      const next = pr.h + 1;
      mk(`${next === 6 ? `🏙️ ${t('skyscraper')}` : next === 5 ? `🏨 ${t('hotel')}` : `🏠 ${t('house')}`} (${money(buildCost(i, Math.min(next, 6)))})`, 'build', buildError(s, myId, i));
      mk(t('sellBld', { m: money(buildCost(i, Math.max(pr.h, 1)) / 2) }), 'sell', sellError(s, myId, i));
    }
    if (sp.type === 'airport' && packOn(s, 'sky')) {
      const tb = el('button', 'pp-btn small ghost', pr.t ? t('sellTerminal', { m: money(TERMINAL_COST / 2) }) : `🛫 ${t('terminal')} (${money(TERMINAL_COST)})`);
      tb.type = 'button';
      const terr = terminalError(s, myId, i, !pr.t);
      tb.disabled = !!terr;
      if (terr) tb.title = trErr(terr);
      tb.onclick = () => { paper('tap'); H.send({ t: 'terminal', sp: i, on: !pr.t }); };
      acts.append(tb);
    }
    if (pr.m) mk(t('unmortgageBtn', { m: money(unmortgageCost(i)) }), 'unmortgage', unmortgageError(s, myId, i));
    else mk(t('mortgageBtn', { m: money(sp.price / 2) }), 'mortgage', mortgageError(s, myId, i));
    body.append(acts);
    const err = sp.type === 'city' ? buildError(s, myId, i) : null;
    if (err && err !== 'Not enough cash' && err !== 'Already has a hotel' && err !== 'Already has a skyscraper') body.append(el('div', 'hint', trErr(err)));
  }
  const meP = myId ? P(s, myId) : null;
  if (sp.type === 'city' && packOn(s, 'zoning') && s.phase === 'playing' && meP && !meP.bankrupt) {
    const z = el('div', 'manage');
    const mz = (label, kind) => {
      const err = zoneError(s, myId, i, kind);
      const b = el('button', 'pp-btn small ghost', label);
      b.type = 'button';
      b.disabled = !!err;
      if (err) b.title = trErr(err);
      b.onclick = () => { paper('tap'); H.send({ t: 'zone', sp: i, kind }); };
      z.append(b);
    };
    if (pr.o === myId && !pr.z) mz(`🌳 ${t('park')} (${money(PARK_COST)})`, 'park');
    if (pr.o === myId && pr.z === 'factory') mz(`🧹 ${t('clearFactory')} (${money(UNZONE_COST)})`, 'clear');
    if (pr.o && pr.o !== myId && !pr.z) mz(`🏭 ${t('factory')} (${money(FACTORY_COST)})`, 'factory');
    if (z.childElementCount) {
      body.append(z);
      const zerr = zoneError(s, myId, i, pr.o === myId ? (pr.z === 'factory' ? 'clear' : 'park') : 'factory');
      if (zerr && zerr !== 'Not enough cash') body.append(el('div', 'hint', trErr(zerr)));
    }
  }
}

function openRules() {
  paper('rustle');
  const on = latest && latest.phase !== 'lobby' ? activePacks(latest.settings) : [];
  const items = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10'].map((k) => `<li>${t(k, { m: money(PASS_START), f: money(JAIL_FINE) })}</li>`).join('');
  const packs = PACKS.map((p) => `<li>${p.icon} <b>${esc(packName(p.id))}</b>：${esc(packDesc(p.id))}${on.some((x) => x.id === p.id) ? ` <span class="pp-chip on mini">${esc(t('onNow'))}</span>` : ''}</li>`).join('');
  sheet(`<div class="rules"><h2>📜 ${esc(t('howToPlay'))}</h2><ul>${items}</ul><h3>🧩 ${esc(t('packsTitle'))}</h3><ul>${packs}</ul><p class="sh-fine">${esc(t('rulesTips'))}</p></div><div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('gotIt'))}</button></div>`);
}

function confirmEnd() {
  if (!H.isHost() || !latest || latest.phase !== 'playing') return;
  paper('rustle');
  const sh = sheet(`<div class="confirm"><div class="cf-icon">🏁</div><h2>${esc(t('endQ'))}</h2><p>${esc(t('endSub', { rule: t('endRule_' + (latest.settings.mode || 'classic')) }))}</p></div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('keepPlaying'))}</button><button class="pp-btn danger" data-yes>🏁 ${esc(t('endGame'))}</button></div>`);
  sh.el.querySelector('[data-yes]').onclick = () => { sh.close(); H.endGame(); };
}

/* ---------- trading ---------- */

function tradable(s, pid) {
  const out = [];
  s.props.forEach((pr, i) => {
    if (!pr || pr.o !== pid) return;
    const sp = SPACES[i];
    if (sp.type === 'city' && SPACES.some((x) => x.group === sp.group && x.type === 'city' && s.props[x.i].h > 0)) return;
    out.push(i);
  });
  return out;
}

function tchip(i, m) {
  const sp = SPACES[i];
  const sw = sp.type === 'city' ? `<span class="tsw" style="background:${GROUPS[sp.group].color}"></span>` : `<span class="tsw">${sp.icon}</span>`;
  return `<span class="tchip${m ? ' m' : ''}" data-i="${i}">${sw}<span>${esc(spName(i))}</span></span>`;
}

function openTrade(toPid = null, prefill = null) {
  const s = latest;
  const myId = H.me();
  const mine = me();
  if (!s || !mine || mine.bankrupt || s.phase !== 'playing') return;
  const others = s.players.filter((p) => !p.bankrupt && p.id !== myId);
  if (!others.length) return;
  paper('rustle');
  let target = toPid && others.some((p) => p.id === toPid) ? toPid : others[0].id;
  const give = new Set(prefill ? prefill.give.props : []);
  const get = new Set(prefill ? prefill.get.props : []);
  const cash = { give: prefill ? prefill.give.cash : 0, get: prefill ? prefill.get.cash : 0 };
  const sh = sheet(`<div class="trade"><h2>🤝 ${esc(t('makeDeal'))}</h2><div class="pick-row" id="trPick"></div><div class="trade-cols" id="trCols"></div><button class="pp-btn primary big wide" id="trSend">${esc(t('sendOffer'))}</button></div><div class="sh-actions"><button class="pp-btn ghost" data-close>${esc(t('close'))}</button></div>`);
  const root = sh.el;
  function draw() {
    const st = latest;
    const them = P(st, target);
    const meNow = P(st, myId);
    if (!them || !meNow) return;
    $('#trPick', root).innerHTML = others.map((p) => `<button class="pick-p ${p.id === target ? 'sel' : ''}" data-q="${p.id}">${avHtml(p)}<span>${esc(p.name)}</span></button>`).join('');
    const mineT = tradable(st, myId);
    const theirsT = tradable(st, target);
    [...give].forEach((i) => { if (!mineT.includes(i)) give.delete(i); });
    [...get].forEach((i) => { if (!theirsT.includes(i)) get.delete(i); });
    cash.give = Math.min(cash.give, meNow.cash);
    cash.get = Math.min(cash.get, them.cash);
    const col = (side, title, list, set, max) => `<div class="trade-col"><div class="tc-title">${title}</div>
      <div class="tc-label">${esc(t('offerLbl'))}</div><div class="tc-offer">${[...set].map((i) => tchip(i, st.props[i].m)).join('') || `<div class="tc-empty">${esc(t('tapToAdd'))}</div>`}</div>
      <div class="tc-cash"><span>💵</span><input type="range" min="0" step="10" max="${max}" value="${cash[side]}" data-cash="${side}"><b>${money(cash[side])}</b></div>
      <div class="tc-label">${esc(t('available'))}</div><div class="tc-pool" data-side="${side}">${list.filter((i) => !set.has(i)).map((i) => tchip(i, st.props[i].m)).join('') || `<div class="tc-empty">${esc(t('noTradable'))}</div>`}</div></div>`;
    $('#trCols', root).innerHTML = col('give', esc(t('youGive')), mineT, give, meNow.cash) + '<div class="trade-arrows">⇄</div>' + col('get', `${avHtml(them, 'sm')} ${esc(t('theyGive', { name: them.name }))}`, theirsT, get, them.cash);
  }
  root.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q) { target = q.dataset.q; get.clear(); cash.get = 0; paper('pop'); draw(); return; }
    const c = e.target.closest('.tchip[data-i]');
    if (c) {
      const i = Number(c.dataset.i);
      const side = c.closest('.trade-col').querySelector('[data-side]').dataset.side;
      const set = side === 'give' ? give : get;
      if (set.has(i)) set.delete(i); else set.add(i);
      paper('peel');
      draw();
    }
  });
  root.addEventListener('input', (e) => {
    const r = e.target.closest('[data-cash]');
    if (!r) return;
    cash[r.dataset.cash] = Number(r.value);
    r.nextElementSibling.textContent = money(Number(r.value));
  });
  draw();
  $('#trSend', root).onclick = () => {
    const offer = { t: 'propose', to: target, give: { cash: cash.give, props: [...give] }, get: { cash: cash.get, props: [...get] } };
    if (!offer.give.props.length && !offer.get.props.length && !offer.give.cash && !offer.get.cash) {
      fx.shake($('#trSend', root), 6);
      paper('error');
      return;
    }
    H.send(offer);
    paper('success');
    sh.close();
    toast(t('offerSent'), 'good');
  };
}

function sideSummary(side) {
  return `<div class="offer-side">${side.props.map((i) => tchip(i, false)).join('')}${side.cash ? `<div class="offer-cash">💵 ${money(side.cash)}</div>` : ''}${!side.props.length && !side.cash ? `<div class="tc-empty">${esc(t('nothing'))}</div>` : ''}</div>`;
}

const tradeModals = {};
function renderTrades(s) {
  const myId = H.me();
  for (const tr of s.trades) {
    if (tr.to === myId && !seenTrades.has(tr.id)) {
      seenTrades.add(tr.id);
      showIncoming(s, tr);
    }
  }
  for (const id of Object.keys(tradeModals)) {
    if (!s.trades.some((tr) => String(tr.id) === id)) {
      tradeModals[id].close();
      delete tradeModals[id];
    }
  }
  const out = $('#myOffers');
  const mineOut = s.trades.filter((tr) => tr.from === myId);
  const sig = mineOut.map((tr) => tr.id).join(',') + getLang();
  if (out.dataset.sig === sig) return;
  out.dataset.sig = sig;
  out.innerHTML = '';
  mineOut.forEach((tr) => {
    const to = P(s, tr.to);
    const r = el('div', 'offer-pill', `⏳ ${t('offerTo', { name: to ? to.name : '?' })}`);
    const x = el('button', 'pp-btn small ghost', t('cancel'));
    x.type = 'button';
    x.onclick = () => H.send({ t: 'tradeCancel', id: tr.id });
    r.append(x);
    out.append(r);
  });
}

function showIncoming(s, tr) {
  const from = P(s, tr.from);
  paper('peel');
  const sh = sheet(`<div class="incoming"><h2>${avHtml(from, 'sm')} ${esc(t('wantsTrade', { name: from.name }))}</h2><div class="trade-cols"><div class="trade-col"><div class="tc-title">${esc(t('youGet'))}</div>${sideSummary(tr.give)}</div><div class="trade-arrows">⇄</div><div class="trade-col"><div class="tc-title">${esc(t('youGive'))}</div>${sideSummary(tr.get)}</div></div></div>
    <div class="sh-actions"><button class="pp-btn primary" data-r="yes">✅ ${esc(t('accept'))}</button><button class="pp-btn ghost" data-r="no">❌ ${esc(t('decline'))}</button><button class="pp-btn ghost" data-r="counter">↩️ ${esc(t('counter'))}</button></div>`);
  tradeModals[tr.id] = sh;
  sh.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    paper('tap');
    H.send({ t: 'tradeReply', id: tr.id, accept: b.dataset.r === 'yes' });
    delete tradeModals[tr.id];
    sh.close();
    if (b.dataset.r === 'counter') setTimeout(() => openTrade(tr.from, { give: tr.get, get: tr.give }), 300);
  });
}

/* ---------- game over ---------- */

function showGameOver(s) {
  if (gameOverShown) return;
  gameOverShown = true;
  keepAwake(false);
  document.body.classList.remove('sh-my-turn');
  $('#turnStrip').hidden = true;
  setTimeout(() => renderResults(s, true), 300);
}

function renderResults(s, fresh = false) {
  if (!s || !s.ranking) return;
  showScreen('results');
  const winners = s.winners && s.winners.length ? s.winners : [{ key: 'worth', label: 'Richest landlord', pid: s.winner }];
  const key = winners[0].key;
  const ranked = s.ranking.map((id) => P(s, id)).filter(Boolean);
  $('#resTitle').textContent = `🏆 ${t('resultTitle')}`;
  $('#resSub').textContent = `${modeLine(s.settings)} · ${t('roundN', { n: Math.min(s.round, 999) })}`;
  const host = H.isHost();
  const top = ranked.slice(0, 3);
  const pod = top.length ? `<div class="pp-podium">${[top[1], top[0], top[2]].map((p, k) => (p ? `<div class="pd p${[2, 1, 3][k]}">${[2, 1, 3][k] === 1 ? '<span class="crown">👑</span>' : ''}${avHtml(p, 'lg')}<span class="nm">${esc(p.name)}</span><small>${money(metricOf(s, p, key))}</small><div class="blk">${[2, 1, 3][k]}</div></div>` : '')).join('')}</div>` : '';
  const heroes = winners.map((w) => {
    const p = P(s, w.pid);
    return p ? `<div class="hero-w">${avHtml(p, 'xl')}<div><div class="hw-l">${esc(winLabel(w.label))}</div><h2>${esc(p.name)}</h2><div class="hw-v">${money(metricOf(s, p, w.key))}</div></div></div>` : '';
  }).join('');
  const keys = new Set(winners.map((w) => w.key));
  const rowsH = ranked.map((p, k) => `<div class="go-row ${p.id === H.me() ? 'me' : ''} ${p.bankrupt ? 'out' : ''}"><span class="go-rank">${k + 1}</span>${avHtml(p, 'sm')}<span class="go-name">${esc(p.name)}</span>${p.bankrupt ? `<span class="num out">${esc(t('bankruptTag'))}</span><span class="num"></span><span class="num"></span>` : ['cash', 'property', 'worth'].map((c) => `<span class="num ${keys.has(c) ? 'key' : ''}">${money(metricOf(s, p, c))}</span>`).join('')}</div>`).join('');
  $('#resBody').innerHTML = `${pod}
    <div class="sh-hero"><div class="hero-ws">${heroes}</div><p class="sh-fine">${esc(t('rankedBy', { m: t('metric_' + key) }))}</p></div>
    <div class="pp-card go-table"><div class="go-row head"><span>#</span><span></span><span>${esc(t('landlord'))}</span><span class="num">${esc(t('cash'))}</span><span class="num">${esc(t('property'))}</span><span class="num">${esc(t('worth'))}</span></div>${rowsH}</div>
    <div class="sh-actions">
      ${host ? `<button class="pp-btn primary big" data-res="again">🔁 ${esc(t('playAgain'))}</button><button class="pp-btn big" data-res="lobby">🏠 ${esc(t('backLobby'))}</button>` : `<p class="sh-fine">${esc(t('waitHostNext'))}</p>`}
      <button class="pp-btn big ghost" data-res="board">🗺️ ${esc(t('viewBoard'))}</button>
    </div>`;
  $('#resBody').onclick = (e) => {
    const b = e.target.closest('[data-res]');
    if (!b) return;
    paper('tap');
    if (b.dataset.res === 'board') { showScreen('game'); fitCam(false, true); toastBack(); }
    else if (b.dataset.res === 'again') H.toLobby(true);
    else H.toLobby(false);
  };
  if (fresh) {
    paper('success');
    fx.fireworks(3);
    if (!isLow()) {
      gsap.from('#resBody .sh-hero', { y: 30, scale: 0.8, opacity: 0, duration: 0.38, delay: 1.6, ease: 'back.out(2)', clearProps: 'transform,opacity' });
      gsap.from('#resBody .go-row', { x: 24, opacity: 0, stagger: 0.03, duration: 0.22, delay: 1.9, clearProps: 'transform,opacity' });
    }
  }
}

function toastBack() {
  const b = el('button', 'pp-btn primary back-res', `🏆 ${t('backResults')}`);
  b.type = 'button';
  b.onclick = () => { b.remove(); if (latest) renderResults(latest); };
  document.body.append(b);
}
