import { initFeedback } from './shared/feedback.js';
import { initPwa } from './shared/pwa.js';
import { RELAY_BASE } from './shared/relay.js';
import { t, addStrings, getLang, toggleLang, onLang, applyI18n, L } from './shared/i18n.js';
import { tilt, note, sheet, ui } from './shared/paper.js';
import './shared/ff.js';

export const GAMES = [
  { id: 'hi-fan-tian', name: { zh: '嗨翻天', en: 'Hi Fan Tian' }, players: '2–40', mins: '10–60', tags: ['big', 'voice', 'zh', 'room', 'quick'], color: '#ff5c8a', isNew: true, mood: { zh: '派对合集', en: 'Party box' }, desc: { zh: '一个房间玩一整晚：谁是卧底、你画我猜、数字炸弹、真心话大冒险、心有灵犀、狼人杀。', en: 'One room, a whole night: Undercover, Draw & Guess, Number Bomb, Truth or Dare, Mind Meld and Werewolf.' } },
  { id: 'mahjong', name: { zh: '麻将', en: 'Mahjong' }, players: '2–40', mins: '15–60', tags: ['big', 'voice', 'zh', 'room'], color: '#18885a', isNew: true, mood: { zh: '经典麻将', en: 'Classic mahjong' }, desc: { zh: '马来西亚、港式、台湾十六张，房间人多就自动分桌；还有 40 人一起抢牌的全场同摸。', en: 'Malaysian, Hong Kong and Taiwan 16-tile. Big rooms split into tables, or everyone races in Room Rush.' } },
  { id: 'landlords', name: { zh: '大地主', en: 'Landlords' }, players: '2–32', mins: '30–60', tags: ['big', 'voice'], color: '#2e86de', mood: { zh: '买地盖楼', en: 'Property trading' }, desc: { zh: '掷骰子买下世界城市，盖摩天楼，让朋友破产。', en: 'Roll, buy world cities, build skyscrapers and bankrupt your friends.' } },
  { id: 'meowltdown', name: { zh: '喵爆实验室', en: 'Meow-ltdown' }, players: '2–40', mins: '10–20', tags: ['big', 'voice', 'quick'], color: '#06d6a0', mood: { zh: '抽卡别爆', en: 'Push your luck' }, desc: { zh: '实验室猫咪轮流从反应堆抽卡，谁抽到熔毁谁出局。', en: 'Lab cats draw from a reactor until someone pulls the Meltdown.' } },
  { id: 'tunnel-traitors', name: { zh: '矿道叛徒', en: 'Tunnel Traitors' }, players: '3–32', mins: '20–40', tags: ['big', 'voice'], color: '#ff8c42', mood: { zh: '找出内鬼', en: 'Hidden traitors' }, desc: { zh: '大家一起挖金矿，叛徒却偷偷弄塌矿道。', en: 'Dig toward the gold together while traitors quietly cave the tunnels in.' } },
  { id: 'deal-rush', name: { zh: '抢地契', en: 'Deal Rush' }, players: '2–32', mins: '15–30', tags: ['big', 'quick'], color: '#2e86de', mood: { zh: '集齐城市', en: 'Set collecting' }, desc: { zh: '大地主的卡牌版：存钱、集齐城市、收租、抢走朋友的好牌。', en: 'The fast card spin-off of Landlords: bank cash, collect city sets, steal deals.' } },
  { id: 'mean-meme-card-club', name: { zh: '毒舌卡牌', en: 'Mean Meme Card Club' }, players: '3–50', mins: '15–45', tags: ['big', 'zh', 'quick'], color: '#8e6cff', mood: { zh: '填空搞笑', en: 'Fill in the blank' }, desc: { zh: '一个裁判一道题，大家出最毒的牌，看谁最好笑。', en: 'One judge, one prompt, everyone plays their worst card.' } },
];

const FILTERS = [['all', '🎲'], ['big', '👥'], ['voice', '🎙️'], ['quick', '⚡'], ['room', '🏠'], ['zh', '🀄']];
let filter = 'all';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id) => `${id}/icons/icon-192.png`;

function recent() {
  try { return (JSON.parse(localStorage.getItem('pp-recent') || '[]') || []).filter((id) => GAMES.some((g) => g.id === id)).slice(0, 5); } catch { return []; }
}
function remember(id) {
  try { localStorage.setItem('pp-recent', JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 6))); } catch { /* storage unavailable */ }
}

function render() {
  applyI18n();
  document.getElementById('langBtn').textContent = getLang() === 'zh' ? 'EN' : '中文';
  document.querySelector('[data-act=settings]').setAttribute('aria-label', t('settings'));
  document.title = getLang() === 'zh' ? 'Party Pit 派对坑' : 'Party Pit';
  renderFeatured();
  document.getElementById('stats').innerHTML = [['🎲', t('st_games', { n: GAMES.length })], ['👥', t('st_players')], ['📵', t('st_free')]].map(([i, x]) => `<span><b>${i}</b>${esc(x)}</span>`).join('');
  const rec = recent();
  document.getElementById('recentWrap').hidden = !rec.length;
  document.getElementById('recent').innerHTML = rec.map((id) => { const g = GAMES.find((x) => x.id === id); return `<a href="${id}/" data-go="${id}"><img src="${icon(id)}" alt="" width="34" height="34">${esc(L(g.name))}</a>`; }).join('');
  document.getElementById('filters').innerHTML = FILTERS.map(([k, ic]) => `<button class="pp-chip ${filter === k ? 'on' : ''}" data-filter="${k}">${ic} ${t('f_' + k)}</button>`).join('');
  document.getElementById('board').innerHTML = GAMES.filter((g) => filter === 'all' || g.tags.includes(filter)).map((g) => `
    <a class="gcard pp-card ${g.isNew ? 'new' : ''}" data-new="${t('new')}" href="${g.id}/" data-go="${g.id}" style="--gc:${g.color};--tilt:${tilt(g.id).toFixed(2)}deg">
      <span class="pin"></span>
      <div class="cover"><img src="${icon(g.id)}" alt="" width="108" height="108" decoding="async"></div>
      <div class="meta"><b>${esc(L(g.name))}</b><p>${esc(L(g.desc))}</p>
        <div class="facts"><span>👥 ${g.players}</span><span>⏱ ${g.mins}${t('minShort')}</span><span>${esc(L(g.mood))}</span></div>
        <span class="pp-btn small primary play" style="--accent:${g.color}">${t('play')} ▶</span></div>
    </a>`).join('');
  document.getElementById('howSteps').innerHTML = [1, 2, 3].map((i) => `<li><b>${t('how' + i)}</b> ${t('howd' + i)}</li>`).join('');
}

let featIdx = (() => { const picks = GAMES.map((g, i) => (g.isNew ? i : -1)).filter((i) => i >= 0); return picks.length ? picks[Math.floor(Date.now() / 864e5) % picks.length] : 0; })();
let featTimer = 0;
function renderFeatured() {
  const f = GAMES[featIdx];
  const feat = document.getElementById('featured');
  feat.style.setProperty('--fc', f.color);
  feat.innerHTML = `<div class="f-body"><span class="kicker">${f.isNew ? t('featured') : t('spotlight')}</span><h2>${esc(L(f.name))}</h2><p>${esc(L(f.desc))}</p><div class="tags"><span>👥 ${f.players}</span><span>⏱ ${f.mins} ${t('min')}</span><span>${esc(L(f.mood))}</span></div><a class="pp-btn big" href="${f.id}/" data-go="${f.id}">🎉 ${t('hostRoom')}</a></div><div class="art"><img src="${icon(f.id)}" alt="" width="192" height="192"></div>
    <div class="f-nav"><button type="button" class="f-arrow" data-feat="-1" aria-label="prev">‹</button><div class="f-dots">${GAMES.map((g, i) => `<button type="button" data-featto="${i}" class="${i === featIdx ? 'on' : ''}" style="--dc:${g.color}" aria-label="${esc(L(g.name))}"></button>`).join('')}</div><button type="button" class="f-arrow" data-feat="1" aria-label="next">›</button></div>`;
  armFeatured();
}
function armFeatured() {
  clearTimeout(featTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  featTimer = setTimeout(() => {
    const feat = document.getElementById('featured');
    if (feat.matches(':hover, :focus-within') || document.hidden) { armFeatured(); return; }
    featIdx = (featIdx + 1) % GAMES.length;
    renderFeatured();
  }, 7000);
}

let joining = false;
async function joinCode(code) {
  if (joining) return;
  joining = true;
  const btn = document.querySelector('#joinForm [type=submit]');
  btn.disabled = true;
  btn.textContent = '…';
  let game = null;
  let offline = false;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 6000);
  try {
    const r = await fetch(`${RELAY_BASE}/whichgame?code=${encodeURIComponent(code)}`, { mode: 'cors', signal: ac.signal });
    if (r.ok) game = (await r.json()).game;
    else offline = true;
  } catch { offline = true; }
  clearTimeout(timer);
  joining = false;
  btn.disabled = false;
  btn.textContent = t('join');
  if (game && GAMES.some((g) => g.id === game)) { remember(game); location.href = `${game}/?room=${code}`; return; }
  ui('pop');
  const s = sheet(`<h2>${t('whichGame')}</h2><p>${t(offline ? 'whichGameOff' : 'whichGameSub', { code })}</p><div class="pick-games">${GAMES.map((g) => `<button data-pick="${g.id}"><img src="${icon(g.id)}" alt="" width="34" height="34">${esc(L(g.name))}</button>`).join('')}</div><div class="sheet-foot"><button class="pp-btn ghost small" data-close>${t('cancel')}</button></div>`);
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    remember(b.dataset.pick);
    location.href = `${b.dataset.pick}/?room=${code}`;
  });
}


document.getElementById('joinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  ui('stamp');
  const code = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (code.length !== 5) { note(t('codeBad')); ui('error'); codeIn.focus(); return; }
  codeIn.blur();
  joinCode(code);
});
const codeIn = document.getElementById('code');
codeIn.addEventListener('input', () => {
  const v = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (v !== codeIn.value) codeIn.value = v;
});

document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { remember(go.dataset.go); ui('peel'); return; }
  const fb = e.target.closest('[data-feat], [data-featto]');
  if (fb) { featIdx = fb.dataset.featto != null ? Number(fb.dataset.featto) : (featIdx + Number(fb.dataset.feat) + GAMES.length) % GAMES.length; ui('peel'); renderFeatured(); return; }
  const f = e.target.closest('[data-filter]');
  if (f) { filter = f.dataset.filter; ui('tap'); render(); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  if (a.dataset.act === 'lang') { ui('rustle'); toggleLang(); }
  if (a.dataset.act === 'settings') openSettings();
});

function openSettings() {
  const body = () => {
    const big = document.documentElement.classList.contains('pp-big');
    return `<h2>⚙️ ${t('settings')}</h2>
    <div class="set-list">
      <button class="pp-btn ghost wide" data-s="lang">🔤 ${t('language')}: ${getLang() === 'zh' ? '中文' : 'English'}</button>
      <button class="pp-btn ghost wide" data-s="big" aria-pressed="${big}">🔍 ${t('bigText')}: ${big ? t('on') : t('off')}</button>
    </div><div class="sheet-foot"><button class="pp-btn primary small" data-close>${t('done')}</button></div>`;
  };
  const s = sheet(body());
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    ui('tap');
    if (b.dataset.s === 'lang') toggleLang();
    if (b.dataset.s === 'big') {
      const on = !document.documentElement.classList.contains('pp-big');
      document.documentElement.classList.toggle('pp-big', on);
      try { localStorage.setItem('pp-big', on ? '1' : '0'); } catch { /* storage unavailable */ }
    }
    const k = b.dataset.s;
    s.el.innerHTML = body();
    s.el.querySelector('[data-close]').addEventListener('click', s.close);
    s.el.querySelector(`[data-s="${k}"]`).focus();
  });
}

addStrings({
  zh: {
    joinLabel: '朋友给了你房间号？在这里输入',
    heroTitle: '一大群人，一起开派对',
    heroSub: '手机或电脑打开就能玩的派对游戏。开个房间，把房号丢进群里，几秒就开局。',
    st_games: '{n} 款游戏',
    st_players: '2–50 人同场',
    st_free: '免下载免注册',
    spotlight: '推荐',
    join: '加入',
    featured: '新游戏',
    hostRoom: '开房间',
    recent: '再玩一次',
    allGames: '全部游戏',
    play: '开玩',
    new: '新！',
    min: '分钟',
    minShort: '分钟',
    f_all: '全部',
    f_big: '大团体',
    f_voice: '语音',
    f_quick: '快速',
    f_room: '线下',
    f_zh: '中文',
    howTitle: '怎么玩？三步就好',
    how1: '选游戏，开房间。',
    howd1: '不用下载，不用注册。',
    how2: '把房间号或链接发到 WhatsApp。',
    howd2: '朋友用手机打开就能加入，最多 40 人。',
    how3: '开语音或面对面，开玩！',
    howd3: '每个游戏都支持线上、线下和混合玩法。',
    install: '📲 安装到手机',
    privacy: '隐私政策',
    madeFor: '为一大群朋友而做',
    whichGame: '这个房间是哪个游戏？',
    whichGameSub: '找不到房间 {code} 的游戏，请选择朋友在玩的游戏：',
    whichGameOff: '现在连不上服务器，查不到房间 {code}。请选择朋友在玩的游戏：',
    cancel: '取消',
    codeBad: '房间号是 5 个字母或数字',
    settings: '设置',
    language: '语言',
    bigText: '大字模式',
    on: '开',
    off: '关',
    done: '完成',
  },
  en: {
    joinLabel: 'Got a room code from a friend? Enter it here',
    heroTitle: 'Party games for the whole crowd',
    heroSub: 'Play on any phone or computer. Host a room, drop the code in your group chat, and start in seconds.',
    st_games: '{n} games',
    st_players: '2–50 players',
    st_free: 'No download, no sign-up',
    spotlight: 'Spotlight',
    join: 'Join',
    featured: 'New game',
    hostRoom: 'Host a room',
    recent: 'Play again',
    allGames: 'All games',
    play: 'Play',
    new: 'NEW!',
    min: 'min',
    minShort: 'm',
    f_all: 'All',
    f_big: 'Big groups',
    f_voice: 'Voice',
    f_quick: 'Quick',
    f_room: 'In person',
    f_zh: 'Chinese',
    howTitle: 'How it works: three steps',
    how1: 'Pick a game and host a room.',
    howd1: 'No download, no sign-up.',
    how2: 'Share the code or link on WhatsApp.',
    howd2: 'Friends join from their phones, up to 40 players.',
    how3: 'Hop on a call or sit together and play!',
    howd3: 'Every game supports online, in-person and mixed play.',
    install: '📲 Install the app',
    privacy: 'Privacy',
    madeFor: 'Made for big groups of friends',
    whichGame: 'Which game is this room?',
    whichGameSub: 'We couldn’t find room {code}. Pick the game your friends are playing:',
    whichGameOff: 'We can’t reach the server to look up room {code}. Pick the game your friends are playing:',
    cancel: 'Cancel',
    codeBad: 'Room codes are 5 letters or numbers',
    settings: 'Settings',
    language: 'Language',
    bigText: 'Large text',
    on: 'On',
    off: 'Off',
    done: 'Done',
  },
});

try { if (localStorage.getItem('pp-big') === '1') document.documentElement.classList.add('pp-big'); } catch { /* storage unavailable */ }
onLang(render);
render();
initFeedback({ game: 'hub', always: true });
initPwa({ toast: (m) => note(m) });
