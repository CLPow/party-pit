import { t, addStrings } from '../../shared/i18n.js';
import { mountChat } from '../../shared/chat.js';
import { isDesk } from '../../shared/ff.js';
import { app, $, esc, setHtml, P, rawName, av } from './state.js';
import { tile } from './tiles.js';
import { tileName } from './strings.js';
import { ranking } from './view.js';

addStrings({
  zh: { rl_table: '本桌', rl_room: '全场排名', rl_log: '牌局记录', rl_empty: '还没有动作', rl_discard: '打出', rl_pung: '碰', rl_chow: '吃', rl_kong: '杠', rl_addkong: '补杠', rl_flower: '补花', rl_win: '胡了！', rl_draw: '流局', rl_hand: '新一局', rl_bite: '咬到', rl_chat: '聊天' },
  en: { rl_table: 'This table', rl_room: 'Room ranking', rl_log: 'Table log', rl_empty: 'Nothing yet', rl_discard: 'threw', rl_pung: 'pung', rl_chow: 'chow', rl_kong: 'kong', rl_addkong: 'added kong', rl_flower: 'flower', rl_win: 'Mahjong!', rl_draw: 'Draw', rl_hand: 'New hand', rl_bite: 'bite', rl_chat: 'Chat' },
});

let chatMounted = false;

function rail() {
  let r = $('#rail');
  if (r) return r;
  r = document.createElement('aside');
  r.id = 'rail';
  r.className = 'mj-rail';
  r.innerHTML = `<section class="rl-card rl-score"><h3 class="rl-h"></h3><div class="rl-rows"></div></section>
    <section class="rl-card rl-logbox"><h3 class="rl-h"></h3><ol class="rl-log"></ol></section>
    <section class="rl-card rl-chatbox"><h3 class="rl-h"></h3><div class="rl-chat"></div></section>`;
  $('#table').appendChild(r);
  return r;
}

const who = (T, s) => {
  const pid = T.seats[s];
  return pid === app.me.key ? t('you') : rawName(P(pid));
};

function line(T, e) {
  const tl = (c) => (c == null ? '' : `<span class="rl-t" title="${esc(tileName(c))}">${tile(c, 'xs')}</span>`);
  switch (e.k) {
    case 'discard': return `<b>${esc(who(T, e.s))}</b> ${esc(t('rl_discard'))} ${tl(e.c)}`;
    case 'pung': case 'chow': case 'kong': case 'addkong': return `<b>${esc(who(T, e.s))}</b> <em class="cl">${esc(t('rl_' + e.k))}</em> ${tl(e.c)}`;
    case 'flower': return `<b>${esc(who(T, e.s))}</b> ${esc(t('rl_flower'))} ${tl(e.c)}`;
    case 'win': return `<b>${esc(who(T, e.s))}</b> <em class="win">${esc(t('rl_win'))}</em>${e.total != null ? ` +${esc(e.total)}` : ''}`;
    case 'bite': return `<b>${esc(who(T, e.s))}</b> ${esc(t('rl_bite'))}`;
    case 'draw': return `<em>${esc(t('rl_draw'))}</em>`;
    case 'hand': return `<em class="hd">${esc(t('rl_hand'))} · ${esc(t('roundLine', { w: t('wind' + (e.wind % 4)), n: e.no }))}</em>`;
    default: return '';
  }
}

export function renderRail() {
  const desk = isDesk();
  const pub = app.pub;
  const el = $('#rail');
  if (!desk || !pub || pub.phase === 'lobby' || app.display) {
    if (el) el.hidden = true;
    document.body.classList.remove('has-rail');
    return;
  }
  const r = rail();
  r.hidden = false;
  document.body.classList.add('has-rail');
  if (!chatMounted) { chatMounted = true; mountChat(r.querySelector('.rl-chat')); }
  const T = app.tbl;
  const heads = r.querySelectorAll('.rl-h');
  const rushy = pub.mode === 'rush' || !T;
  heads[0].textContent = rushy ? `🏆 ${t('rl_room')}` : `🀄 ${t('rl_table')}`;
  heads[1].textContent = `📜 ${t('rl_log')}`;
  heads[2].textContent = `💬 ${t('rl_chat')}`;
  r.querySelector('.rl-logbox').hidden = rushy;
  if (rushy) {
    const tot = pub.totals || {};
    const pts = pub.rush?.pts || {};
    const rk = pub.mode === 'rush' ? [...pub.players].filter((p) => !p.spectator && !p.fill).sort((a, b) => (pts[b.id] || 0) - (pts[a.id] || 0)) : ranking();
    setHtml(r.querySelector('.rl-rows'), rk.slice(0, 10).map((p, i) => `<div class="rl-row ${p.id === app.me.key ? 'me' : ''}" data-pid="${esc(p.id)}"><span class="rk">${i + 1}</span>${av(p, 'xs')}<b>${esc(rawName(p))}</b><span class="pts">${pub.mode === 'rush' ? pts[p.id] || 0 : tot[p.id] || 0}</span></div>`).join(''));
  } else {
    setHtml(r.querySelector('.rl-rows'), T.seats.map((pid, s) => {
      const p = P(pid);
      const turn = T.turn === s && T.stage === 'discard';
      return `<div class="rl-row ${pid === app.me.key ? 'me' : ''} ${turn ? 'turn' : ''}" data-pid="${esc(pid)}"><span class="rk">${esc(t('wind' + ((s - T.dealer + T.n) % T.n)))}</span>${av(p, 'xs')}<b>${esc(rawName(p))}</b>${T.dealer === s ? `<span class="dl">${esc(t('dealerTag'))}</span>` : ''}<span class="pts">${T.pts[s] > 0 ? '+' : ''}${T.pts[s]}</span></div>`;
    }).join(''));
    const evs = T.log.slice(-16).reverse();
    setHtml(r.querySelector('.rl-log'), evs.length ? evs.map((e) => `<li class="k-${e.k}">${line(T, e)}</li>`).join('') : `<li class="none">${esc(t('rl_empty'))}</li>`);
  }
}
