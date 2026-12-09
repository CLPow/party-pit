import { t, getLang } from '../../shared/i18n.js';
import { confetti, tilt, ui } from '../../shared/paper.js';
import { app, $, $$, esc, setHtml, P, rawName, nm, av, hooks, mySeat, physical, isHost, reduced, lowFx } from './state.js';
import { tile, setTiles } from './tiles.js';
import { counts, waits, sortTiles, RS } from './hand.js';
import { sfx, buzz } from './fx.js';
import { tileName, fanName, rsName } from './strings.js';
import { initHurry } from '../../shared/hurry.js';
import { initHScroll } from '../../shared/hscroll.js';
import { openPeek } from '../../shared/peek.js';

const WINDS = ['東', '南', '西', '北'];
const windName = (w) => t('wind' + w);

function tleft(dl, at) { return Math.max(0, dl - (performance.now() - at)); }

export function relSeat(T, s) {
  const me = mySeat();
  const base = me >= 0 ? me : 0;
  return (s - base + T.n) % T.n;
}

function sideOf(T, s) {
  const r = relSeat(T, s);
  if (r === 0) return 'me';
  if (T.n === 3) return r === 1 ? 'right' : 'left';
  return ['me', 'right', 'top', 'left'][r];
}

export function visibleCounts(T) {
  const v = new Array(34).fill(0);
  if (!T) return v;
  for (let s = 0; s < T.n; s++) {
    for (const c of T.ponds[s]) v[c]++;
    for (const m of T.melds[s]) {
      if (m.t === 'chow') { v[m.tile]++; v[m.tile + 1]++; v[m.tile + 2]++; } else v[m.tile] += m.t === 'kong' ? 4 : 3;
    }
  }
  return v;
}

function remaining(T, hand, c) {
  const v = visibleCounts(T);
  const mine = hand.filter((x) => x === c).length;
  return Math.max(0, 4 - v[c] - mine);
}

function seatHtml(T, s) {
  const pid = T.seats[s];
  const p = P(pid);
  const side = sideOf(T, s);
  const turn = (T.stage === 'discard' || T.stage === 'claim') && T.turn === s && T.stage === 'discard';
  const sw = (s - T.dealer + T.n) % T.n;
  const melds = T.melds[s].map((m) => `<span class="ms">${setTiles(m, 'xs')}</span>`).join('');
  const fl = T.flowers[s].length ? `<span class="fl">${T.flowers[s].map((c) => tile(c, 'xs')).join('')}</span>` : '';
  return `<div class="seat vt s-${side} ${turn ? 'turn' : ''} ${p && !p.on && !p.bot ? 'off' : ''}" data-pid="${esc(pid)}" data-seat="${s}" style="--c:${esc(p?.color || '#2e86de')};--tilt:${tilt(pid, 1.2).toFixed(2)}deg">
    <div class="st-head">${av(p, 'sm')}<div class="st-nm"><b>${esc(rawName(p))}</b><small><span class="wd ${s === T.dealer ? 'dealer' : ''}">${WINDS[sw]}</span><span class="pt">${T.pts[s] > 0 ? '+' : ''}${T.pts[s]}</span><span class="hc" title="${esc(t('handCount'))}">${tile(-1, 'xs')}${T.hc[s]}</span>${T.idle?.[s] ? `<span class="afk">💤 ${esc(t('afkTag'))}</span>` : ''}</small></div></div>
    ${melds || fl ? `<div class="st-sets">${melds}${fl}</div>` : ''}
  </div>`;
}

function pondHtml(T, s) {
  const pond = T.ponds[s];
  const isLast = T.last && T.last.s === s && pond.length && pond[pond.length - 1] === T.last.c;
  return `<div class="pond" data-seat="${s}">${pond.map((c, i) => tile(c, 'pd' + (isLast && i === pond.length - 1 ? ' last' : ''))).join('')}</div>`;
}

function centerHtml(T) {
  const lab = (s) => {
    const side = sideOf(T, s);
    const sw = (s - T.dealer + T.n) % T.n;
    return `<span class="cw cw-${side} ${T.turn === s && T.stage !== 'over' && T.stage !== 'done' ? 'on' : ''}">${WINDS[sw]}</span>`;
  };
  const turnP = P(T.seats[T.turn]);
  let mid = '';
  if (T.stage === 'claim' && T.claimOn) mid = `<div class="cc-claim">${tile(T.claimOn.c, 'md')}</div>`;
  else if (T.stage === 'over' || T.stage === 'done') mid = `<div class="cc-big">${T.result?.kind === 'draw' ? esc(t('drawShort')) : '🀄'}</div>`;
  else mid = `<div class="cc-big">${WINDS[T.wind % 4]}</div>`;
  return `<div class="center pp-tape" data-n="${T.n}">${Array.from({ length: T.n }, (_, s) => lab(s)).join('')}
    ${mid}
    <div class="cc-l1">${esc(t('roundLine', { w: windName(T.wind % 4), n: T.handNo }))}</div>
    <div class="cc-l2">${esc(t('tilesLeft', { n: T.left }))}</div>
    <div class="cc-l3">${T.stage === 'discard' ? esc(t('turnOfShort', { name: T.seats[T.turn] === app.me.key ? t('you') : rawName(turnP) })) : T.stage === 'claim' ? esc(t('claimWait')) : '&nbsp;'}</div>
  </div>`;
}

function boardHtml(T) {
  const seat = { top: '', left: '', right: '' };
  const pond = { top: '', left: '', right: '', me: '' };
  for (let s = 0; s < T.n; s++) {
    const side = sideOf(T, s);
    const mine = side === 'me' && mySeat() >= 0;
    if (!mine && side !== 'me') seat[side] = seatHtml(T, s);
    else if (!mine) seat.me = seatHtml(T, s);
    pond[side] = pondHtml(T, s);
  }
  if (physical()) {
    const last = T.last ? `<div class="phys-last">${tile(T.last.c, 'lg')}<small>${esc(t('lastBy', { name: nm(T.seats[T.last.s]) }))}</small></div>` : '';
    return `<div class="phys"><div class="phys-seats">${T.seats.map((pid, s) => (pid === app.me.key ? '' : seatHtml(T, s))).join('')}</div><div class="phys-mid">${centerHtml(T)}${last}</div><p class="phys-note">${esc(t('physNote'))}</p></div>`;
  }
  return `<div class="tbl n${T.n}">
    <div class="srow">${seat.left}${seat.top}${seat.right}</div>
    <div class="pt">${pond.top}</div>
    <div class="pl">${pond.left}</div>
    <div class="mid">${centerHtml(T)}</div>
    <div class="pr">${pond.right}</div>
    <div class="pm">${seat.me || ''}${pond.me}</div>
  </div>`;
}

const vp = { w: innerWidth, h: innerHeight };
addEventListener('resize', () => { vp.w = innerWidth; vp.h = innerHeight; });
const landPhone = () => vp.w > vp.h && vp.h <= 540;

const bigScreen = () => vp.w >= 1500 && vp.h >= 900;
const hugeScreen = () => vp.w >= 2200 && vp.h >= 1250;
const portraitPhone = () => vp.w < vp.h && vp.w <= 560;

function sizeBoard() {
  const b = $('#board');
  const T = app.tbl;
  if (!b || !T) return;
  let longest = 0;
  for (let s = 0; s < T.n; s++) longest = Math.max(longest, T.ponds[s].length);
  const lp = landPhone();
  const dock = $('#dock');
  const bh = lp ? b.clientHeight : vp.h - (b.getBoundingClientRect().top + scrollY) - (dock && !dock.hidden ? dock.offsetHeight : 0) - 22;
  const key = `${vp.w}x${vp.h}:${app.display}:${lp ? longest : Math.ceil(Math.max(18, longest) / 6)}:${Math.round(bh / 12)}`;
  if (b._k === key) return;
  b._k = key;
  const w = b.clientWidth;
  let pw;
  let cols;
  let mcols;
  if (lp) {
    const sideW = (w - 36) / 3.7;
    const avail = bh - 88;
    for (pw = Math.max(18, Math.min(22, Math.floor((vp.h - 110) / 9))); pw > 13; pw--) {
      mcols = Math.max(8, Math.min(22, Math.floor((sideW * 1.7 - 8) / (pw + 1))));
      if (2 * (Math.max(1, Math.ceil(longest / mcols)) * (pw * 1.5 + 2) + 8) <= avail) break;
    }
    mcols = Math.max(8, Math.min(22, Math.floor((sideW * 1.7 - 8) / (pw + 1))));
    cols = Math.max(4, Math.min(10, Math.floor((sideW - 8) / (pw + 1))));
  } else {
    const center = Math.max(118, Math.min(hugeScreen() ? 270 : bigScreen() ? 210 : vp.w >= 900 && vp.h <= 900 ? 140 : 170, w * 0.3));
    const side = (w - center - 40) / 2;
    const cap = app.display ? 46 : hugeScreen() ? 60 : bigScreen() ? 46 : portraitPhone() ? 30 : 38;
    const low = portraitPhone() ? 22 : 18;
    const seatsH = b.querySelector('.srow')?.offsetHeight || 90;
    const n = Math.max(18, longest);
    for (pw = cap; pw > low; pw--) {
      mcols = Math.max(6, Math.min(22, Math.floor(((w - 40) * 0.9) / (pw + 1))));
      cols = Math.max(3, Math.min(8, Math.floor((side - 8) / (pw + 1))));
      const row = pw * 1.5 + 3;
      const midH = Math.max(center, Math.ceil(n / cols) * row + 8);
      if (seatsH + midH + 2 * (Math.ceil(n / mcols) * row + 8) + 60 <= bh) break;
    }
    mcols = Math.max(6, Math.min(22, Math.floor(((w - 40) * 0.9) / (pw + 1))));
    cols = Math.max(3, Math.min(8, Math.floor((side - 8) / (pw + 1))));
  }
  b.style.setProperty('--pw', pw + 'px');
  b.style.setProperty('--pcols', cols);
  b.style.setProperty('--mcols', mcols);
}

function sizeRack(count, gap) {
  const r = $('#rack');
  if (!r) return;
  const key = `${vp.w}x${vp.h}:${$('#myMelds')?.childElementCount}`;
  if (!r._hs) r._hs = initHScroll(r);
  if (r._k !== key) { r._k = key; r._w = r.clientWidth - 6; }
  const w = r._w;
  const max = landPhone() ? Math.min(44, Math.floor(vp.h / 10)) : hugeScreen() ? 86 : bigScreen() ? 66 : vp.w > 900 ? 56 : 46;
  const min = landPhone() ? 30 : portraitPhone() ? 32 : 26;
  const tw = Math.max(min, Math.min(max, Math.floor((w - (gap ? 12 : 0)) / Math.max(1, count))));
  if (r._tw !== tw) { r._tw = tw; r.style.setProperty('--tw', tw + 'px'); }
}

export function myHandState() {
  if (app.pub?.mode === 'rush') {
    const r = app.priv.rush;
    if (!r) return { hand: [], drawn: null };
    return { hand: r.hand, drawn: r.took, rush: true };
  }
  const pv = app.priv;
  return { hand: pv.hand || [], drawn: pv.drawn ?? null };
}

function hintInfo() {
  const T = app.tbl;
  const pv = app.priv;
  if (!T || !pv.hand || !app.prefs.hint || app.pub.mode === 'rush' || (T.stage !== 'discard' && T.stage !== 'claim')) return null;
  const melds = T.melds[pv.seat]?.length || 0;
  const h = pv.hand;
  const key = `${T.rs}|${melds}|${h.join(',')}`;
  if (hintMemo.key !== key) hintMemo = { key, v: hintFor(h, T.rs, melds) };
  return hintMemo.v;
}

let hintMemo = { key: '', v: null };
function hintFor(h, rs, melds) {
  if (h.length % 3 === 1) {
    const w = waits(counts(h), rs, melds);
    return w.length ? { now: w } : null;
  }
  if (h.length % 3 === 2) {
    const by = new Map();
    for (const c of new Set(h)) {
      const rest = h.slice();
      rest.splice(rest.indexOf(c), 1);
      const w = waits(counts(rest), rs, melds);
      if (w.length) by.set(c, w);
    }
    return by.size ? { by } : null;
  }
  return null;
}

function rushHint() {
  if (!app.prefs.hint) return null;
  const r = app.priv.rush;
  if (!r || app.pub.rush?.stage !== 'beat') return null;
  const h = r.took != null ? [...r.hand, r.took] : r.hand;
  const key = `rush|${h.join(',')}`;
  if (hintMemo.key !== key) hintMemo = { key, v: hintFor(h, 'hk', 0) };
  return hintMemo.v;
}

function renderRack() {
  const { hand, drawn, rush } = myHandState();
  const rack = $('#rack');
  if (!hand.length && drawn == null) { setHtml(rack, ''); rack.hidden = true; return; }
  rack.hidden = false;
  const list = hand.slice();
  if (drawn != null && !rush) list.splice(list.lastIndexOf(drawn), 1);
  const sorted = sortTiles(list);
  const hint = rush ? rushHint() : hintInfo();
  const L = app.lift;
  let liftedAt = -1;
  if (L) liftedAt = L.d ? -2 : sorted.indexOf(L.c);
  if (L && liftedAt === -1) app.lift = null;
  if (L && L.d && drawn == null) app.lift = null;
  const can = canDiscard();
  const tcls = (c, lifted) => `rt${lifted ? ' up' : ''}${hint?.by?.has(c) ? ' ting' : ''}${can ? ' can' : ''}`;
  let groups = '';
  let prevSuit = -1;
  sorted.forEach((c, i) => {
    const suit = c < 27 ? Math.floor(c / 9) : 3;
    if (prevSuit >= 0 && suit !== prevSuit) groups += '<span class="gap"></span>';
    prevSuit = suit;
    groups += tile(c, tcls(c, liftedAt === i), `data-i="${i}" data-c="${c}"`);
  });
  const dr = drawn != null ? `<span class="drawn-wrap">${tile(drawn, tcls(drawn, liftedAt === -2) + ' new', `data-i="d" data-c="${drawn}"`)}</span>` : '';
  sizeRack(sorted.length + (drawn != null ? 1 : 0) + 0.6, drawn != null);
  setHtml(rack, `<div class="rk">${groups}</div>${dr}`);
  if (rack._hs) {
    rack._hs.update();
    const up = rack.querySelector('.rt.up');
    if (up) rack._hs.reveal(up);
  }
}

function canDiscard() {
  if (app.pub?.mode === 'rush') return app.priv.rush?.took != null;
  const T = app.tbl;
  return !!T && T.stage === 'discard' && T.turn === mySeat() && app.priv.hand?.length % 3 === 2;
}

function liftedCode() {
  const { hand, drawn } = myHandState();
  if (!app.lift) return null;
  if (app.lift.d) return drawn;
  return hand.includes(app.lift.c) ? app.lift.c : null;
}

function renderHelper() {
  const el = $('#helper');
  if (app.display) { setHtml(el, ''); return; }
  const rush = app.pub?.mode === 'rush';
  const hint = rush ? rushHint() : hintInfo();
  const { hand } = myHandState();
  const T = app.tbl;
  const lc = liftedCode();
  let ting = '';
  const waitsChips = (w) => w.map((c) => { const n = rush ? '' : remaining(T, hand, c); return `<span class="wt">${tile(c, 'xs')}${rush ? '' : `<b class="${n ? '' : 'zero'}">×${n}</b>`}</span>`; }).join('');
  if (hint?.now) ting = `<span class="ting-l">${esc(t('tingNow'))}</span>${waitsChips(hint.now)}`;
  else if (hint?.by && lc != null && hint.by.has(lc)) ting = `<span class="ting-l">${esc(t('tingIf', { t: tileName(lc) }))}</span>${waitsChips(hint.by.get(lc))}`;
  else if (hint?.by) ting = `<span class="ting-l soft">${esc(t('tingDots'))}</span>`;
  const toggles = rush ? `<button class="atg ${app.prefs.win ? 'on' : ''}" data-pref="win">${esc(t('autoWin'))}</button>`
    : `<button class="atg ${app.prefs.win ? 'on' : ''}" data-pref="win">${esc(t('autoWin'))}</button><button class="atg ${app.prefs.pass ? 'on' : ''}" data-pref="pass">${esc(t('autoPass'))}</button>`;
  const show = T || rush;
  setHtml(el, show && app.priv && (app.priv.hand || app.priv.rush) ? `<div class="ting">${ting}</div><div class="tgs">${toggles}</div>` : '');
}

function renderMyMelds() {
  const el = $('#myMelds');
  const T = app.tbl;
  const s = mySeat();
  if (!T || s < 0 || app.pub.mode === 'rush') { setHtml(el, ''); return; }
  const melds = T.melds[s].map((m) => `<span class="ms">${setTiles(m, 'sm')}</span>`).join('');
  const fl = T.flowers[s].map((c) => tile(c, 'sm')).join('');
  const sw = (s - T.dealer + T.n) % T.n;
  setHtml(el, `<span class="me-tag vt" data-pid="${esc(app.me.key)}"><span class="wd ${s === T.dealer ? 'dealer' : ''}">${WINDS[sw]}</span>${s === T.dealer ? `<span class="dl">${esc(t('dealerTag'))}</span>` : ''}<b class="pt">${T.pts[s] > 0 ? '+' : ''}${T.pts[s]}</b></span>${melds}${fl ? `<span class="fl">${fl}</span>` : ''}`);
}

function previewFor(o, c) {
  if (o.a === 'win') return tile(c, 'xs');
  if (o.a === 'kong') return [c, c, c, c].map((x) => tile(x, 'xs')).join('');
  if (o.a === 'pung') return [c, c, c].map((x) => tile(x, 'xs')).join('');
  if (o.a === 'chow') return [o.st, o.st + 1, o.st + 2].map((x) => tile(x, 'xs' + (x === c ? ' got' : ''))).join('');
  return '';
}

function renderClaims() {
  const bar = $('#claimBar');
  const T = app.tbl;
  const pv = app.priv;
  if (!T || app.pub.mode === 'rush' || app.display) { bar.hidden = true; setHtml(bar, ''); return; }
  const unit = RS[T.rs].unit === 'tai' ? 'taiN' : 'fanN';
  if (pv.opts && T.stage === 'claim' && T.claimOn) {
    const c = T.claimOn.c;
    const key = `c:${T.handNo}:${T.log.length ? T.log[T.log.length - 1].n : 0}`;
    const chows = pv.opts.filter((o) => o.a === 'chow');
    let btns = '';
    if (app.chowPick && chows.length > 1) {
      btns = chows.map((o) => `<button class="cb chow" data-cl="chow" data-st="${o.st}"><b>${esc(t('cl_chow'))}</b><span class="pv">${previewFor(o, c)}</span></button>`).join('') + `<button class="cb pass" data-cl="back"><b>${esc(t('back'))}</b></button>`;
    } else {
      for (const o of pv.opts) {
        if (o.a === 'chow') continue;
        btns += `<button class="cb ${o.a}" data-cl="${o.a}"><b>${esc(t('cl_' + o.a))}</b>${o.a === 'win' ? `<small>${esc(t(unit, { n: o.fan }))}</small>` : ''}<span class="pv">${previewFor(o, c)}</span></button>`;
      }
      if (chows.length === 1) btns += `<button class="cb chow" data-cl="chow" data-st="${chows[0].st}"><b>${esc(t('cl_chow'))}</b><span class="pv">${previewFor(chows[0], c)}</span></button>`;
      else if (chows.length > 1) btns += `<button class="cb chow" data-cl="chowpick"><b>${esc(t('cl_chow'))}</b><small>${esc(t('chowN', { n: chows.length }))}</small></button>`;
      btns += `<button class="cb pass" data-cl="pass"><b>${esc(t('cl_pass'))}</b></button>`;
    }
    bar.hidden = false;
    const html = `<div class="cb-head">${tile(c, 'sm')}<span>${esc(t('claimQ', { name: nm(T.seats[T.claimOn.from]) }))}</span></div><div class="cb-row">${btns}</div><i class="cb-time"></i>`;
    if (setHtml(bar, html) || app.claimKey !== key) {
      const left = tleft(pv.cdl, app.precvAt);
      const bar2 = bar.querySelector('.cb-time');
      if (bar2 && !lowFx()) { bar2.style.transition = 'none'; bar2.style.transform = `scaleX(${Math.min(1, left / pv.cdur)})`; void bar2.offsetWidth; bar2.style.transition = `transform ${left}ms linear`; bar2.style.transform = 'scaleX(0)'; }
      if (app.claimKey !== key) { app.claimKey = key; buzz(pv.opts.some((o) => o.a === 'win') ? [60, 40, 60] : 30); ui('pop'); }
    }
    return;
  }
  app.chowPick = false;
  if (pv.self && T.stage === 'discard' && T.turn === mySeat() && (pv.self.win != null || pv.self.kongs.length)) {
    let btns = '';
    if (pv.self.win != null) btns += `<button class="cb win" data-cl="win"><b>${esc(t('cl_zimo'))}</b><small>${esc(t(unit, { n: pv.self.win }))}</small><span class="pv">${tile(pv.drawn, 'xs')}</span></button>`;
    for (const k of pv.self.kongs) btns += `<button class="cb kong" data-cl="kong" data-c="${k}"><b>${esc(t('cl_kong'))}</b><span class="pv">${[k, k, k, k].map((x) => tile(x, 'xs')).join('')}</span></button>`;
    bar.hidden = false;
    setHtml(bar, `<div class="cb-head"><span>${esc(t(pv.self.win != null ? 'selfWinQ' : 'selfKongQ'))}</span></div><div class="cb-row">${btns}</div>`);
    return;
  }
  bar.hidden = true;
  setHtml(bar, '');
}

function nowText() {
  const pub = app.pub;
  const T = app.tbl;
  if (app.display) return [t('tvWatching', { n: (T?.id ?? 0) + 1 }), false];
  if (pub.phase === 'over') return [t('finalLine'), false];
  if (pub.mode === 'rush') {
    const R = pub.rush;
    const r = app.priv.rush;
    if (!R) return ['', false];
    if (R.stage === 'beat') {
      if (!r) return [t('watching'), false];
      if (r.canWin) return [t('rushCanWin'), true];
      if (r.took != null) return [t('rushPickOut'), true];
      if (r.acted) return [t('rushWaitBeat'), false];
      return [t('rushDecide'), true];
    }
    if (R.stage === 'reveal') return [R.last?.winners.length ? (R.last.winners[0].pid === app.me.key ? t('youWin') : t('rushRevealWin', { name: nm(R.last.winners[0].pid) })) : t('rushRevealNone'), false];
    return [t('rushNext'), false];
  }
  if (!T) return [t('watching'), false];
  const s = mySeat();
  if (T.stage === 'done') return [t('tableDone'), false];
  if (T.stage === 'over') return [T.result?.kind === 'win' ? (T.seats[T.result.s] === app.me.key ? t('youWin') : t('nowWin', { name: nm(T.seats[T.result.s]) })) : t('nowDraw'), false];
  if (s < 0) return [t('watchingTable', { n: T.id + 1 }), false];
  if (app.priv.opts) return [t('nowClaim'), true];
  if (T.stage === 'discard' && T.turn === s) return [app.priv.self?.win != null ? t('nowSelfWin') : T.idle?.[s] ? t('nowAfk') : t('nowDiscard'), true];
  if (T.stage === 'claim') return [t('nowClaimWait'), false];
  return [t('nowWait', { name: nm(T.seats[T.turn]) }), false];
}

export function timerTick() {
  const el = $('#timer');
  if (!el || !app.pub || app.pub.phase !== 'play') { if (el) el.hidden = true; return; }
  let rem = 0;
  let dur = 0;
  if (app.pub.mode === 'rush') {
    const R = app.pub.rush;
    if (R && R.stage === 'beat') { rem = tleft(R.dl, app.recvAt); dur = R.dur; }
  } else if (app.tbl && app.tbl.stage === 'discard') { rem = tleft(app.tbl.dl, app.trecvAt); dur = app.tbl.dur; }
  if (!dur) { el.hidden = true; return; }
  el.hidden = false;
  const s = Math.ceil(rem / 1000);
  el.querySelector('b').textContent = s;
  el.querySelector('i').style.transform = `scaleX(${Math.min(1, rem / dur).toFixed(3)})`;
  el.classList.toggle('warn', rem < 4000);
  const beat = $('#rush .beat i');
  if (beat && app.pub.mode === 'rush') beat.style.transform = `scaleX(${Math.min(1, rem / Math.max(1, dur)).toFixed(3)})`;
  const ws = $('#winBox .wc-next b');
  if (ws && app.tbl && app.tbl.stage === 'over') ws.textContent = Math.ceil(tleft(app.tbl.dl, app.trecvAt) / 1000);
}

function topBar() {
  const pub = app.pub;
  const T = app.tbl;
  let title = '';
  let sub = '';
  if (pub.mode === 'rush') {
    const R = pub.rush;
    title = t('rushTitle', { r: R?.round || 1, n: R?.rounds || 1 });
    sub = R && R.stage === 'beat' ? t('rushSub', { b: R.beat, m: R.maxBeats }) : t('modeRush');
  } else if (T) {
    title = t('roundLine', { w: windName(T.wind % 4), n: T.handNo });
    const lim = T.minFan ? t(RS[T.rs].unit === 'tai' ? 'minTai' : 'minFan', { n: T.minFan }) : '';
    sub = [pub.tables.length > 1 ? t('tableN', { n: T.id + 1 }) : '', rsName(T.rs), lim, pub.endsIn ? t('endsIn', { m: Math.ceil(pub.endsIn / 60000) }) : ''].filter(Boolean).join(' · ');
  }
  setHtml($('#phaseTitle'), esc(pub.phase === 'over' ? t('gameOver') : title));
  setHtml($('#phaseSub'), esc(sub));
  const strip = $('#turnStrip');
  const [line, hot] = nowText();
  const mine = pub.phase === 'play' && hot;
  document.body.classList.toggle('sh-my-turn', mine && !app.display);
  if (pub.phase !== 'play' || app.display) strip.hidden = true;
  else if (pub.mode !== 'rush' && T && T.stage === 'discard') {
    strip.hidden = false;
    strip.className = 'sh-turn-strip' + (T.turn === mySeat() ? ' mine' : '');
    const nx = T.seats[(T.turn + 1) % T.n];
    setHtml(strip, T.turn === mySeat() ? esc(t('stripMine')) : `<span>${esc(t('stripTurn', { name: nm(T.seats[T.turn]) }))}</span><span>${esc(t('stripNext', { name: nm(nx) }))}</span>`);
  } else strip.hidden = true;
  const now = $('#nowLine');
  now.className = 'sh-now' + (hot ? '' : ' idle');
  setHtml(now, esc(line));
}

function rushHtml() {
  const R = app.pub.rush;
  if (!R) return '';
  const r = app.priv.rush;
  const pub = app.pub;
  const people = pub.players.filter((p) => R.pts[p.id] != null);
  const rank = people.slice().sort((a, b) => (R.pts[b.id] || 0) - (R.pts[a.id] || 0));
  const ic = { take: '✋', swap: '🔁', pass: '💨', win: '🀄' };
  const dots = Array.from({ length: R.maxBeats }, (_, i) => `<i class="${i < R.beat ? 'on' : ''}"></i>`).join('');
  let mid = '';
  if (R.stage === 'beat') {
    const acts = r ? `<div class="rr-acts">
        <button class="pp-btn big rr-take" data-rr="take" ${r.acted || r.took != null ? 'disabled' : ''}>✋ ${esc(t('rrTake'))}</button>
        <button class="pp-btn big ghost rr-pass" data-rr="pass" ${r.acted && r.acted !== 'take' ? 'disabled' : ''}>💨 ${esc(t('rrPass'))}</button>
        <button class="pp-btn big rr-win ${r.canWin ? 'hot' : ''}" data-rr="win" ${r.canWin ? '' : 'disabled'}>${esc(t('cl_win'))}!</button>
      </div>` : '';
    mid = `<div class="rr-flip"><div class="flip-card" data-rr="take">${tile(R.flip, 'xl')}</div><div class="beat"><i></i></div><small>${esc(t('rrFlipNo', { b: R.beat, m: R.maxBeats }))}</small></div>${acts}`;
    if (R.winners.length) mid += `<div class="rr-wins">${R.winners.map((w) => `<span class="rw">${av(P(w.pid), 'xs')}<b>${esc(nm(w.pid))}</b> +${w.pts}</span>`).join('')}</div>`;
  } else if (R.stage === 'reveal' && R.last) {
    const L = R.last;
    mid = L.winners.length ? `<div class="rr-reveal">${L.winners.map((w) => `<div class="rv pp-card" style="--tilt:${tilt(w.pid, 1.4).toFixed(2)}deg"><div class="rv-h">${av(P(w.pid), 'sm')}<b>${esc(nm(w.pid))}</b><span class="rank">${w.rank === 0 ? '🥇' : '🥈'}</span><b class="pts">+${w.pts}</b></div><div class="rv-hand">${w.hand.map((c) => tile(c, 'sm' + (c === L.tile ? ' got' : ''))).join('')}</div><div class="rv-items">${w.items.map(([k, v]) => `<span class="fi">${esc(fanName(k))} +${v}</span>`).join('')}</div></div>`).join('')}</div>`
      : `<div class="rr-reveal none pp-card"><h3>${esc(t('rushNoWin'))}</h3><p>${esc(L.ready.length ? t('rushReady', { names: L.ready.map((id) => nm(id)).join('、') }) : t('rushNobodyReady'))}</p></div>`;
  } else {
    mid = `<div class="rr-flip"><div class="flip-card wait">${tile(-1, 'xl')}</div><small>${esc(R.round ? t('rushNext') : t('rushFirst'))}</small></div>`;
  }
  return `<div class="rr-head"><span class="pp-chip on">${esc(t('rushTitle', { r: R.round || 1, n: R.rounds }))}</span><div class="rr-dots">${dots}</div></div>
    ${mid}
    <div class="rr-board pp-card"><h3>${esc(t('leaderboard'))}</h3><div class="rr-list">${rank.map((p, i) => [p, i]).filter(([p, i]) => i < (innerWidth > 900 ? 12 : 5) || p.id === app.me.key).map(([p, i]) => `<div class="rl vt ${p.id === app.me.key ? 'me' : ''}" data-pid="${esc(p.id)}"><span class="rk">${i + 1}</span>${av(p, 'xs')}<b>${esc(rawName(p))}</b><span class="st">${R.stage === 'beat' ? ic[R.acted[p.id]] || '🤔' : ''}</span><span class="pts">${R.pts[p.id] || 0}</span></div>`).join('')}</div>${rank.length > (innerWidth > 900 ? 12 : 5) + 1 ? `<button class="sh-link more" data-action="board">${esc(t('seeAll', { n: rank.length }))}</button>` : ''}</div>`;
}

function playTableEvents(T, fresh) {
  const evs = fresh ? [] : T.log.filter((e) => e.n > app.lastLn);
  if (T.log.length) app.lastLn = Math.max(app.lastLn, T.log[T.log.length - 1].n);
  for (const e of evs) {
    const who = T.seats[e.s];
    switch (e.k) {
      case 'discard': sfx.clack(); break;
      case 'pung': case 'chow': sfx.claim(); stampSeat(who, t('cl_' + e.k)); break;
      case 'kong': sfx.kong(); stampSeat(who, t('cl_kong')); break;
      case 'addkong': sfx.kong(); stampSeat(who, t('cl_kong')); break;
      case 'flower': sfx.flower(); if (who === app.me.key) hooks.toast(t('gotFlower', { t: tileName(e.c) })); break;
      case 'bite': sfx.bite(); hooks.toast(t('bite_' + e.what, { name: nm(who), v: e.v })); stampSeat(who, t('biteStamp')); break;
      case 'hand': if (e.no > 1 || T.handNo === 1) titleCard({ icon: WINDS[e.wind % 4], title: t('roundLine', { w: windName(e.wind % 4), n: e.no }), sub: t('dealerIs', { name: nm(T.seats[e.dealer]) }) }); break;
      case 'draw': sfx.draw0(); break;
      default: break;
    }
  }
}

export function stampSeat(pid, text) {
  if (lowFx()) return;
  const el = pid === app.me.key ? $('#myMelds') : $(`#board .seat[data-pid="${CSS.escape(pid)}"]`);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const s = document.createElement('div');
  s.className = 'act-stk';
  s.textContent = text;
  s.style.left = `${r.left + r.width / 2}px`;
  s.style.top = `${r.top + Math.min(r.height / 2, 40)}px`;
  $('#fly').appendChild(s);
  setTimeout(() => s.remove(), 1200);
}

export function titleCard({ icon, title, sub = '', tone = '' }) {
  const el = $('#titleCard');
  el.className = 'pp-title ' + tone;
  el.innerHTML = `<div class="in"><div class="ic">${esc(icon)}</div><div class="tt">${esc(title)}</div>${sub ? `<div class="ts">${esc(sub)}</div>` : ''}</div>`;
  void el.offsetWidth;
  el.classList.add('on');
  ui('reveal');
  clearTimeout(el._t);
  el.onclick = () => el.classList.remove('on');
  el._t = setTimeout(() => el.classList.remove('on'), 1200);
}

function turnSplash() {
  const el = $('#titleCard');
  const me = P(app.me.key);
  el.className = 'pp-title splash';
  el.style.setProperty('--tc', me?.color || '#2e86de');
  el.innerHTML = `<div class="in">${av(me, 'big')}<div class="tt">${esc(t('turnYou'))}</div><div class="ts">${esc(t('nowDiscard'))}</div></div>`;
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(el._t);
  el.onclick = () => el.classList.remove('on');
  el._t = setTimeout(() => el.classList.remove('on'), 900);
}

function turnCue() {
  const T = app.tbl;
  const pub = app.pub;
  if (app.display) return;
  let key = '';
  if (pub.mode === 'rush') {
    const R = pub.rush;
    key = R && R.stage === 'beat' && app.priv.rush ? `r${R.round}:${R.beat}` : '';
    if (key && key !== app.turnKey) { sfx.draw(); if (physical()) buzz(60); }
  } else {
    const mine = !!T && T.stage === 'discard' && T.turn === mySeat();
    if (mine && !app.wasMine) {
      sfx.turn();
      if (physical()) { turnSplash(); buzz([140, 70, 140, 70, 220]); } else buzz([40, 30, 40]);
    }
    app.wasMine = mine;
  }
  app.turnKey = key;
}

function winOverlay() {
  const T = app.tbl;
  const box = $('#winBox');
  if (!T || !T.result || T.stage !== 'over') { if (!box.hidden && !(T && T.stage === 'over')) { box.hidden = true; setHtml(box, ''); } return; }
  const key = `${T.id}:${T.handNo}`;
  if (app.winShown === key) return;
  app.winShown = key;
  const r = T.result;
  const unit = r.unit === 'tai' ? 'taiN' : 'fanN';
  const pays = T.seats.map((pid, s) => `<div class="py ${r.deltas[s] > 0 ? 'up' : r.deltas[s] < 0 ? 'down' : ''}" style="--i:${s}">${av(P(pid), 'xs')}<b>${esc(nm(pid))}</b><span>${r.deltas[s] > 0 ? '+' : ''}${r.deltas[s]}</span></div>`).join('');
  let html;
  if (r.kind === 'win') {
    const wp = P(T.seats[r.s]);
    const hand = r.hand.slice();
    hand.splice(hand.lastIndexOf(r.tile), 1);
    const items = r.items.map(([k, v], i) => `<li style="--i:${i}"><b>${esc(fanName(k))}</b><span>+${v}</span></li>`).join('');
    const n = r.items.length;
    html = `<div class="win-card pp-card">
      <div class="wc-head">${av(wp, 'big')}<div><h2>${esc(T.seats[r.s] === app.me.key ? t('youWin') : t('someoneWins', { name: rawName(wp) }))}</h2><p>${esc(r.self ? t('winSelf') : t('winFrom', { name: nm(T.seats[r.from]) }))}</p></div><span class="pp-stamp wc-stamp">${esc(t(r.self ? 'stampZimo' : 'stampHu'))}</span></div>
      <div class="wc-hand">${r.melds.map((m) => `<span class="ms">${setTiles(m, 'md')}</span>`).join('')}<span class="ms">${sortTiles(hand).map((c) => tile(c, 'md')).join('')}</span><span class="ms win-t">${tile(r.tile, 'md got')}</span></div>
      ${r.flowers.length ? `<div class="wc-fl">${r.flowers.map((c) => tile(c, 'sm')).join('')}</div>` : ''}
      <ul class="wc-items">${items}</ul>
      <div class="wc-total" style="--i:${n}">${esc(t('totalN', { v: t(unit, { n: r.total }) }))}${r.limit ? ` <span class="lim">${esc(t('limitHit'))}</span>` : ''}</div>
      <div class="wc-pay" style="--i:${n + 1}">${pays}</div>
      <div class="wc-foot"><span class="wc-next">${esc(t('nextIn'))} <b>${Math.ceil(T.dl / 1000)}</b>s</span><button class="pp-btn small ghost" data-action="closewin">${esc(t('close'))}</button></div>
    </div>`;
    const step = lowFx() ? 0 : 380;
    r.items.forEach((_, i) => setTimeout(() => ui('stamp'), 600 + i * step));
    setTimeout(() => {
      sfx.win();
      if (T.seats[r.s] === app.me.key || !lowFx()) confetti(innerWidth / 2, innerHeight / 3, T.seats[r.s] === app.me.key ? 80 : 40);
    }, 600 + n * step);
    if (T.seats[r.s] === app.me.key) buzz([60, 40, 120]);
  } else {
    html = `<div class="win-card pp-card draw"><div class="wc-head"><div class="draw-ic">${tile(-1, "md")}${tile(-1, "md")}</div><div><h2>${esc(t('drawTitle'))}</h2><p>${esc(t('drawSub'))}</p></div></div><div class="wc-foot"><span class="wc-next">${esc(t('nextIn'))} <b>${Math.ceil(T.dl / 1000)}</b>s</span><button class="pp-btn small ghost" data-action="closewin">${esc(t('close'))}</button></div></div>`;
  }
  box.hidden = false;
  box.classList.toggle('instant', lowFx());
  setHtml(box, html);
}

export function renderGame() {
  const pub = app.pub;
  if (!pub || pub.phase === 'lobby') return;
  document.body.classList.toggle('phys', physical());
  document.body.classList.toggle('rush-mode', pub.mode === 'rush');
  topBar();
  const res = $('#results');
  if (pub.phase === 'over') {
    $('#board').hidden = true;
    $('#rush').hidden = true;
    $('#dock').hidden = true;
    $('#winBox').hidden = true;
    if (app.resultsFor !== pub.game) renderResults();
    return;
  }
  res.hidden = true;
  $('#dock').hidden = app.display;
  if (pub.mode === 'rush') {
    $('#board').hidden = true;
    $('#rush').hidden = false;
    setHtml($('#rush'), rushHtml());
    $('#claimBar').hidden = true;
    setHtml($('#myMelds'), '');
    const key = pub.rush ? `${pub.rush.round}:${pub.rush.stage}` : '';
    if (key !== app.rushKey) {
      if (pub.rush?.stage === 'reveal' && pub.rush.last?.winners.length) { sfx.win(); if (pub.rush.last.winners.some((w) => w.pid === app.me.key)) confetti(innerWidth / 2, innerHeight / 3, 70); }
      if (pub.rush?.stage === 'beat' && pub.rush.beat === 1) titleCard({ icon: '🀄', title: t('rushTitle', { r: pub.rush.round, n: pub.rush.rounds }), sub: t('rushGo') });
      app.rushKey = key;
    }
    if (app.prefs.win && app.priv.rush?.canWin && !app.rushWinSent) { app.rushWinSent = true; hooks.act('win'); setTimeout(() => { app.rushWinSent = false; }, 800); }
  } else {
    $('#rush').hidden = true;
    const T = app.tbl;
    $('#board').hidden = !T;
    if (T) {
      if (app.lastTid !== T.id) { app.lastTid = T.id; app.lastLn = -1; }
      sizeBoard();
      setHtml($('#board'), boardHtml(T));
      playTableEvents(T, app.lastLn < 0);
      app.lastHand = `${T.id}:${T.handNo}`;
      winOverlay();
    }
    renderMyMelds();
    renderClaims();
  }
  renderRack();
  renderHelper();
  turnCue();
  hurryCheck();
  if (pub.mode !== 'rush' && app.tbl) sizeBoard();
  timerTick();
}

let hurryUi = null;
function hurryCheck() {
  const T = app.tbl;
  if (!hurryUi) {
    const tools = $('#table .sh-tools');
    if (!tools) return;
    hurryUi = initHurry({ mount: tools, before: $('#timer'), onHurry: () => { ui('tap'); app.host?.act({ a: 'hurry', tid: app.tbl?.id }); } });
  }
  const pub = app.pub;
  const pid = T && T.stage === 'discard' && T.hurry ? T.seats[T.turn] : null;
  const p = pid ? P(pid) : null;
  const ok = isHost() && pub.phase === 'play' && pub.mode !== 'rush' && p && !p.bot && p.on && pid !== app.me.key;
  hurryUi.update(ok ? `${T.id}:${T.handNo}:${T.hurry}` : null, ok ? rawName(p) : '');
}

export function rerenderRack() { renderRack(); renderHelper(); }

export function ranking() {
  const pub = app.pub;
  const tot = pub.totals || {};
  return pub.players.filter((p) => tot[p.id] != null && !p.fill).sort((a, b) => tot[b.id] - tot[a.id]);
}

export function renderResults() {
  const pub = app.pub;
  if (!pub || pub.phase !== 'over') return;
  if (hooks.modalTag() !== null && hooks.modalTag() !== 'menu') hooks.closeModal();
  app.resultsFor = pub.game;
  const tot = pub.totals;
  const rk = ranking();
  const pod = [rk[1], rk[0], rk[2]];
  const places = [2, 1, 3];
  const w = rk[0];
  const tblOf = (pid) => pub.tables.findIndex((x) => x.seats.includes(pid));
  const wins = pub.mode === 'rush' ? (pid) => pub.rush?.wins[pid] || 0 : null;
  const res = $('#results');
  res.hidden = false;
  setHtml(res, `
    <div class="pp-podium">${pod.map((p, i) => (p ? `<div class="pd p${places[i]}">${places[i] === 1 ? '<span class="crown">👑</span>' : ''}${av(p)}<span class="nm">${esc(rawName(p))}</span><div class="blk">${places[i]}</div></div>` : '')).join('')}</div>
    <div class="sh-hero"><div class="hero-ic">🀄</div><h2>${esc(w ? (w.id === app.me.key ? t('youTop') : t('topIs', { name: rawName(w) })) : t('gameOver'))}</h2><p>${esc(w ? t('topPts', { n: tot[w.id] }) : '')}</p></div>
    <div class="pp-card res-list"><h3>${esc(t('roomBoard'))}</h3>
      ${rk.map((p, i) => `<div class="res-row ${i === 0 ? 'win' : ''} ${p.id === app.me.key ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="who">${av(p, 'xs')}<b>${esc(rawName(p))}</b></span><span class="tb">${pub.mode === 'rush' ? `🀄 ${wins(p.id)}` : pub.tables.length > 1 ? esc(t('tableN', { n: tblOf(p.id) + 1 })) : ''}</span><span class="pts ${tot[p.id] > 0 ? 'up' : tot[p.id] < 0 ? 'down' : ''}">${tot[p.id] > 0 ? '+' : ''}${tot[p.id]}</span></div>`).join('')}
    </div>
    <div class="sh-actions">${isHost() ? `<button class="pp-btn big primary" data-action="again">${esc(t('again'))}</button><button class="pp-btn big ghost" data-action="tolobby">${esc(t('toLobby'))}</button>` : `<p class="muted">${esc(t('waitNext'))}</p>`}</div>`);
  if (w) setTimeout(() => { if (app.pub?.phase === 'over') { sfx.win(); confetti(innerWidth / 2, innerHeight / 3, 70); } }, 1500);
  window.scrollTo({ top: 0 });
}

let drag = null;
function rackTarget(e) { return e.target.closest?.('#rack .mt[data-i]'); }

function throwTile(el, c) {
  const rush = app.pub?.mode === 'rush';
  if (!canDiscard()) { hooks.toast(t(rush ? 'rushTakeFirst' : 'notYourTurn')); sfx.bad(); return; }
  if (el && !lowFx()) el.classList.add('throw');
  app.lift = null;
  sfx.clack();
  hooks.act(rush ? 'swap' : 'discard', { c });
}

function peekTiles(nodes, caption) {
  const first = nodes[0];
  const t0 = first?.classList.contains('mt') ? first : first?.querySelector('.mt');
  if (!t0) return;
  const tw = t0.offsetWidth || 20;
  const target = Math.min(64, Math.max(44, Math.floor(innerWidth / 9)));
  ui('tap');
  openPeek(nodes, { unit: first.offsetWidth * (target / tw), caption, cls: 'mj-peek' });
}

function bindPeeks() {
  const owner = (el) => {
    const T = app.tbl;
    const s = Number(el.closest('[data-seat]')?.dataset.seat);
    return T && s >= 0 ? rawName(P(T.seats[s])) : '';
  };
  $('#board').addEventListener('click', (e) => {
    const pond = e.target.closest('.pond');
    if (pond) { const tiles = [...pond.querySelectorAll('.mt')]; if (tiles.length) peekTiles(tiles, owner(pond)); return; }
    const sets = e.target.closest('.st-sets');
    if (sets) peekTiles([...sets.children], owner(sets));
  });
  $('#myMelds').addEventListener('click', (e) => {
    if (!e.target.closest('.ms, .fl')) return;
    const kids = [...$('#myMelds').querySelectorAll(':scope > .ms, :scope > .fl')];
    if (kids.length) peekTiles(kids, '');
  });
}

export function bindRack() {
  bindPeeks();
  const rack = $('#rack');
  rack.addEventListener('pointerdown', (e) => {
    const el = rackTarget(e);
    if (!el) return;
    drag = { el, x: e.clientX, y: e.clientY, at: performance.now() };
  });
  rack.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) { drag.el.style.transform = ''; drag = null; return; }
    if (dy < -10) drag.el.style.transform = `translateY(${Math.max(-60, dy)}px)`;
  });
  const end = (e, cancel) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    const dy = e.clientY - d.y;
    const dx = e.clientX - d.x;
    d.el.style.transform = '';
    if (cancel) return;
    const c = Number(d.el.dataset.c);
    if (dy < -32 && Math.abs(dy) > Math.abs(dx)) { throwTile(d.el, c); return; }
    if (Math.abs(dx) > 14 || Math.abs(dy) > 14) return;
    const isDrawn = d.el.dataset.i === 'd';
    const L = app.lift;
    if (L && L.c === c && !!L.d === isDrawn) { throwTile(d.el, c); return; }
    app.lift = { c, d: isDrawn };
    sfx.lift();
    rerenderRack();
  };
  rack.addEventListener('pointerup', (e) => end(e, false));
  rack.addEventListener('pointercancel', (e) => end(e, true));
  addEventListener('resize', () => { if (app.pub && app.pub.phase === 'play') { $('#rack')._k = null; $('#board')._k = null; renderGame(); } });
}

export function claimClick(b) {
  const k = b.dataset.cl;
  if (k === 'chowpick') { app.chowPick = true; ui('tap'); renderClaims(); return; }
  if (k === 'back') { app.chowPick = false; renderClaims(); return; }
  ui('stamp');
  if (k === 'chow') hooks.act('chow', { st: Number(b.dataset.st) });
  else if (k === 'kong' && b.dataset.c) hooks.act('kong', { c: Number(b.dataset.c) });
  else hooks.act(k);
  app.chowPick = false;
  $('#claimBar').hidden = true;
}

export function boardSheetHtml() {
  const pub = app.pub;
  const tot = pub.totals || {};
  const rk = ranking();
  const rows = rk.map((p, i) => `<div class="res-row ${p.id === app.me.key ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="who">${av(p, 'xs')}<b>${esc(rawName(p))}</b></span><span class="tb"></span><span class="pts">${(tot[p.id] || 0) > 0 ? '+' : ''}${tot[p.id] || 0}</span></div>`).join('');
  const tables = pub.mode === 'rush' ? '' : pub.tables.map((T) => `<div class="tb-card ${app.tbl && app.tbl.id === T.id ? 'on' : ''}"><div class="tb-h"><b>${esc(t('tableN', { n: T.id + 1 }))}</b><small>${esc(rsName(T.rs))} · ${T.done ? esc(t('tableDoneShort')) : esc(t('roundLine', { w: windName(T.wind % 4), n: T.handNo }))}</small><button class="pp-btn small ghost" data-watch="${T.id}">${esc(t('watch'))}</button></div><div class="tb-s">${T.seats.map((pid, s) => `<span>${av(P(pid), 'xs')}${esc(rawName(P(pid)))} <b>${T.pts[s] > 0 ? '+' : ''}${T.pts[s]}</b></span>`).join('')}</div></div>`).join('');
  return `<h2>🏆 ${esc(t('roomBoard'))}</h2><div class="res-list">${rows}</div>${tables ? `<h3 class="set-h">${esc(t('tables'))}</h3><div class="tb-list">${tables}</div>` : ''}<div class="sh-actions"><button class="pp-btn primary" data-close>${esc(t('close'))}</button></div>`;
}

export { getLang };
