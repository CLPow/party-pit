import { t, addStrings } from './i18n.js';
import { esc, patch, slots, seat, onAct, onPick, pop, avatar } from './ui.js';
import { PALETTE } from './g-draw.js';
import { dprCap } from '../../shared/perf.js';
import { MAX_PLAYERS } from './core.js';

export const icon = '🎨';
export const color = '#3ddc84';
export const name = () => t('dr_name');
export const blurb = () => t('dr_blurb');

export const presets = (n) => [
  { id: 'std', icon: '🎨', name: t('drp_std'), desc: t('drpd_std'), patch: { drawSecs: 80, drawers: 8, lvl: 0, hints: true } },
  { id: 'quick', icon: '⚡', name: t('drp_quick'), desc: t('drpd_quick'), patch: { drawSecs: 50, drawers: 5, lvl: 1, hints: true } },
  { id: 'all', icon: '👨‍👩‍👧‍👦', name: t('drp_all'), desc: t('drpd_all'), patch: { drawSecs: 70, drawers: 0, lvl: 0, hints: true } },
  { id: 'hard', icon: '🧠', name: t('drp_hard'), desc: t('drpd_hard'), patch: { drawSecs: 100, drawers: 8, lvl: 3, hints: false } },
];

const SIZES = [4, 10, 24];
const st = { tool: 'pen', clearArm: 0, segs: [], q: -1, cv: null, cx: null, w: 0, h: 0, col: 0, size: 1, drawing: false, last: null, stroke: 0, batch: [], timer: 0, amDrawer: false, send: null, ro: null };

export function settingsUI(s, n) {
  return [
    { k: 'drawSecs', type: 'step', label: t('dr_secs'), min: 30, max: 180, step: 10, val: s.drawSecs, fmt: (v) => t('secs', { n: v }) },
    { k: 'drawers', type: 'step', label: t('dr_drawers'), sub: t('dr_drawersSub'), min: 0, max: MAX_PLAYERS, val: s.drawers, fmt: (v) => (v && v < n ? v : t('dr_all')) },
    { k: 'lvl', type: 'seg', num: true, label: t('dr_lvl'), opts: [[0, t('dr_mix')], [1, t('dr_easy')], [2, t('dr_mid')], [3, t('dr_hard')]], val: s.lvl },
    { k: 'hints', type: 'tog', label: t('dr_hints'), sub: t('dr_hintsSub'), val: s.hints },
  ];
}

export function rules() { return t('dr_rules'); }

export function title(c) {
  const g = c.g;
  const sub = t('dr_sub', { n: g.turn + 1, m: g.turnsTotal });
  if (g.phase === 'choose') return { title: g.drawer === c.me ? t('dr_tPick') : t('dr_tPicking', { name: c.name(g.drawer) }), sub };
  if (g.phase === 'draw') return { title: g.drawer === c.me ? t('dr_tYouDraw') : t('dr_tDraws', { name: c.name(g.drawer) }), sub };
  return { title: t('dr_tReveal'), sub };
}

export const phaseKey = (c) => `${c.g.turn}`;

export function turnOf(c) {
  const g = c.g;
  if (g.phase !== 'choose' && g.phase !== 'draw') return null;
  return { id: g.drawer, next: null, what: g.phase === 'choose' ? t('dr_pickWord') : t('dr_tYouDraw'), key: `${g.turn}:${g.phase}` };
}
export function narration(c) {
  const g = c.g;
  if (g.phase === 'choose') return t('dr_nTurn', { name: c.rawName(g.drawer) });
  return '';
}
export function onPhase(c) {
  const g = c.g;
  if (g.phase === 'choose' && g.drawer === c.me) { c.sfx('turn'); c.buzz(60); }
  if (g.phase === 'reveal') c.sfx('reveal');
}

export function enter() {
  st.segs = [];
  st.q = -1;
}

export function onInk(m) {
  if (m.t === 'inkfull') {
    if (st.amDrawer && st.q === m.q) return;
    st.q = m.q;
    st.segs = m.more ? st.segs.concat(m.ink || []) : (m.ink || []);
    if (m.last || !m.more) redraw();
    return;
  }
  const d = m.d;
  if (!d) return;
  if (st.amDrawer) return;
  if (d.q !== st.q) { st.q = d.q; st.segs = []; redraw(); }
  if (d.op === 'clear') { st.segs = []; redraw(); return; }
  if (d.op === 'undo') { st.segs = st.segs.filter((s) => s.i !== d.i); redraw(); return; }
  st.segs.push(d);
  drawSeg(d);
}

function setupCanvas(wrap) {
  if (st.cv && st.cv.isConnected && wrap.contains(st.cv)) return;
  const cv = document.createElement('canvas');
  wrap.appendChild(cv);
  st.cv = cv;
  st.cx = cv.getContext('2d');
  if (st.ro) st.ro.disconnect();
  st.ro = new ResizeObserver(() => resize());
  st.ro.observe(wrap);
  resize();
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', up);
}

function resize() {
  const cv = st.cv;
  if (!cv) return;
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap(), 2);
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  if (w === st.w && h === st.h) return;
  st.w = w;
  st.h = h;
  cv.width = w;
  cv.height = h;
  redraw();
}

function redraw() {
  const cx = st.cx;
  if (!cx) return;
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, st.w, st.h);
  for (const s of st.segs) drawSeg(s);
}

function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

function flood(x0, y0, col) {
  const cx = st.cx;
  const w = st.w;
  const h = st.h;
  const x = Math.max(0, Math.min(w - 1, Math.round(x0)));
  const y = Math.max(0, Math.min(h - 1, Math.round(y0)));
  const img = cx.getImageData(0, 0, w, h);
  const d = img.data;
  const at = (y * w + x) * 4;
  const tr = d[at];
  const tg = d[at + 1];
  const tb = d[at + 2];
  const [fr, fg, fb] = hexRgb(col);
  if (Math.abs(tr - fr) + Math.abs(tg - fg) + Math.abs(tb - fb) < 12) return;
  const same = (i) => Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb) < 60;
  const stack = [[x, y]];
  while (stack.length) {
    const [px, py] = stack.pop();
    let lx = px;
    let i = (py * w + lx) * 4;
    while (lx >= 0 && same(i)) { lx--; i -= 4; }
    lx++;
    i += 4;
    let up = false;
    let down = false;
    while (lx < w && same(i)) {
      d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; d[i + 3] = 255;
      if (py > 0) { const u = i - w * 4; if (same(u)) { if (!up) { stack.push([lx, py - 1]); up = true; } } else up = false; }
      if (py < h - 1) { const v = i + w * 4; if (same(v)) { if (!down) { stack.push([lx, py + 1]); down = true; } } else down = false; }
      lx++;
      i += 4;
    }
  }
  cx.putImageData(img, 0, 0);
}

function drawSeg(s) {
  const cx = st.cx;
  if (!cx || !s.p || s.p.length < 2) return;
  if (s.f) { flood((s.p[0] / 1000) * st.w, (s.p[1] / 1000) * st.h, PALETTE[s.c] || '#000'); return; }
  const k = st.w / 1000;
  cx.strokeStyle = PALETTE[s.c] || '#000';
  cx.fillStyle = cx.strokeStyle;
  cx.lineWidth = Math.max(1, s.w * k);
  cx.lineCap = 'round';
  cx.lineJoin = 'round';
  const p = s.p;
  if (p.length === 2) {
    cx.beginPath();
    cx.arc(p[0] * k, p[1] * k, cx.lineWidth / 2, 0, Math.PI * 2);
    cx.fill();
    return;
  }
  cx.beginPath();
  cx.moveTo(p[0] * k, p[1] * k);
  for (let i = 2; i + 3 < p.length; i += 2) {
    const mx = ((p[i] + p[i + 2]) / 2) * k;
    const my = ((p[i + 1] + p[i + 3]) / 2) * k;
    cx.quadraticCurveTo(p[i] * k, p[i + 1] * k, mx, my);
  }
  cx.lineTo(p[p.length - 2] * k, p[p.length - 1] * k);
  cx.stroke();
}

function pt(e) {
  const r = st.cv.getBoundingClientRect();
  return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000)];
}

function down(e) {
  if (!st.amDrawer) return;
  e.preventDefault();
  if (st.tool === 'fill') {
    const p = pt(e);
    st.stroke++;
    const seg = { i: st.stroke, f: 1, c: st.col, p };
    st.segs.push(seg);
    drawSeg(seg);
    if (st.send) st.send({ op: 'fill', i: st.stroke, c: st.col, x: p[0], y: p[1] });
    return;
  }
  st.cv.setPointerCapture?.(e.pointerId);
  st.drawing = true;
  st.stroke++;
  const p = pt(e);
  st.last = p;
  st.batch = [...p];
  const seg = { i: st.stroke, c: st.col, w: SIZES[st.size], p: [...p] };
  st.segs.push(seg);
  drawSeg(seg);
  schedule();
}

function move(e) {
  if (!st.drawing) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  const cur = st.segs[st.segs.length - 1];
  for (const ev of evs) {
    const p = pt(ev);
    if (st.last && Math.abs(p[0] - st.last[0]) + Math.abs(p[1] - st.last[1]) < 4) continue;
    const piece = { i: st.stroke, c: st.col, w: SIZES[st.size], p: [...st.last, ...p] };
    drawSeg(piece);
    cur.p.push(...p);
    st.batch.push(...p);
    st.last = p;
  }
  schedule();
}

function up() {
  if (!st.drawing) return;
  st.drawing = false;
  flush();
}

function schedule() {
  if (st.timer) return;
  st.timer = setTimeout(flush, 50);
}

function flush() {
  clearTimeout(st.timer);
  st.timer = 0;
  if (st.batch.length < 2 || !st.send) return;
  const p = st.batch;
  st.batch = st.drawing && st.last ? [...st.last] : [];
  for (let k = 0; k < p.length; k += 398) st.send({ i: st.stroke, c: st.col, w: SIZES[st.size], p: p.slice(Math.max(0, k - 2), k + 398) });
}

function tools() {
  return `<div class="tools ctl">${PALETTE.map((c, i) => `<button class="sw ${st.col === i && st.tool !== 'eraser' ? 'on' : ''}" style="background:${c}" data-a="col${i}" aria-label="${c}"></button>`).join('')}<span class="tsep"></span>${SIZES.map((sz, i) => `<button class="sz ${st.size === i ? 'on' : ''}" data-a="sz${i}"><i style="width:${Math.max(4, sz / 1.6)}px;height:${Math.max(4, sz / 1.6)}px"></i></button>`).join('')}<span class="tsep"></span><button class="tl ${st.tool === 'pen' ? 'on' : ''}" data-a="tool-pen" title="pen">✏️</button><button class="tl ${st.tool === 'fill' ? 'on' : ''}" data-a="tool-fill" title="fill">🪣</button><button class="tl ${st.tool === 'eraser' ? 'on' : ''}" data-a="tool-eraser" title="eraser">🧽</button><button class="tl" data-a="undo" title="undo">↶</button><button class="tl ${st.clearArm > Date.now() ? 'warn' : ''}" data-a="clear" title="clear">${st.clearArm > Date.now() ? '❗' : '🗑️'}</button></div>`;
}

function hintHtml(c) {
  const g = c.g;
  if (!g.hint) return '';
  const showEn = c.cl === 'en' || (c.cl === 'auto' && document.documentElement.lang === 'en');
  const main = showEn ? g.hint.en : g.hint.zh;
  return `<div class="hintword">${esc([...main].join(' '))}<small>${t('dr_letters', { n: [...main.replace(/ /g, '')].length })}</small></div>`;
}

function feedHtml(c) {
  const g = c.g;
  const inner = c.priv.inner || [];
  const rows = g.feed.map((f) => f.k === 'got' ? `<div class="got">✅ ${esc(c.name(f.id))} ${t('dr_got')}</div>` : `<div><b>${esc(c.name(f.id))}</b>${esc(f.text)}</div>`);
  for (const f of inner) rows.push(`<div class="in"><b>${esc(c.name(f.id))}</b>${esc(f.text)}</div>`);
  if (!rows.length) rows.push(`<div class="sys">${g.phase === 'choose' ? t('dr_picking') : t('dr_feedEmpty')}</div>`);
  return `<div class="feed" id="feed">${rows.join('')}</div>`;
}

function playersHtml(c) {
  const g = c.g;
  const ranked = [...g.ids].sort((a, b) => (g.score[b] || 0) - (g.score[a] || 0));
  return `<div class="plist">${ranked.map((id, i) => {
    const got = g.got.find((x) => x.id === id);
    const p = c.P(id);
    return `<div class="pl ${got ? 'got' : ''} ${id === g.drawer ? 'drw' : ''} ${id === c.me ? 'me' : ''}" data-pid="${esc(id)}"><span class="rk">#${i + 1}</span>${avatar(p)}<span class="nm">${esc(c.name(id))}</span><span class="sc">${g.score[id] || 0}${got ? `<em>+${got.pts}</em>` : ''}</span>${id === g.drawer ? '<span class="pen">🖌️</span>' : ''}</div>`;
  }).join('')}</div>`;
}

function overlayHtml(c) {
  const g = c.g;
  if (g.phase === 'choose') {
    const p = c.P(g.drawer);
    if (g.drawer === c.me && c.priv.options) return `<div class="cv-over"><div class="ctr-title">${t('dr_pickWord')}</div><div class="opts3 ctl">${c.priv.options.map((w, i) => `<button class="btn ${['good', 'gold', 'bad'][w.lvl - 1] || 'ghost'}" data-a="w${i}">${esc(c.W({ zh: w.zh, en: w.en }))}<small>${'★'.repeat(w.lvl)}</small></button>`).join('')}</div>${g.rerolled ? '' : `<button class="btn small ghost ctl" data-a="reroll">🔄 ${t('dr_reroll')}</button>`}</div>`;
    return `<div class="cv-over">${avatar(p, 'spk')}<div class="ctr-title">${t('dr_isPicking', { name: esc(c.name(g.drawer)) })}</div></div>`;
  }
  if (g.phase === 'reveal') {
    const gains = [...g.got].sort((a, b) => b.pts - a.pts);
    return `<div class="cv-over reveal"><div class="ctr-sub">${t('dr_theWord')}</div><div class="cv-word">${esc(c.W(g.word))}</div><div class="cv-gains">${gains.map((x) => `<span>${esc(c.name(x.id))} <b>+${x.pts}</b></span>`).join('')}<span class="drw">🖌️ ${esc(c.name(g.drawer))} <b>+${g.dpts}</b></span></div><div class="ctr-sub">👍 ${g.likes.up} · 👎 ${g.likes.down}</div></div>`;
  }
  return '';
}

export function render(c) {
  const g = c.g;
  st.amDrawer = g.phase === 'draw' && g.drawer === c.me;
  st.send = c.sendInk;
  if (g.inkSeq !== st.q && g.phase !== 'draw') { st.q = g.inkSeq; st.segs = []; }
  const s = slots(c.stage, 'dr', ['now', 'grid']);
  if (!s.grid.querySelector('.drawlayout')) {
    s.grid.innerHTML = '<div class="drawlayout"><div class="dl-players" id="dlPlayers"></div><div class="dl-board"><div id="dlTop"></div><div class="drawwrap" id="drawwrap"><div id="dlOver"></div><div class="likes ctl" id="dlLikes"></div></div><div id="toolbar"></div></div><div class="dl-chat card"><div id="feedBox"></div><div id="closeBox"></div><div id="guessBox"></div></div></div>';
    st.cv = null;
  }
  onAct(c.stage, (a) => act(c, a));
  onPick(c.stage, (id) => c.send({ a: 'tap', target: id }));
  c.timer(g.phase === 'reveal' ? 0 : g.deadline, (g.phase === 'draw' ? g.set.drawSecs : g.set.chooseSecs) * 1000);
  const me = c.me;
  const drawer = g.drawer === me;
  const gotIt = g.got.some((x) => x.id === me);
  const word = c.priv.word || g.word;
  patch(s.now, c.display ? '' : `<div class="now-line ${drawer && g.phase !== 'reveal' ? '' : 'idle'}">${g.phase === 'choose' ? (drawer ? t('dr_pickWord') : t('dr_isPicking', { name: esc(c.name(g.drawer)) })) : g.phase === 'reveal' ? t('dr_nowReveal') : drawer ? t('dr_nowDraw', { w: esc(c.W(word)) }) : gotIt ? t('dr_nowGot') : c.mode === 'offline' ? t('dr_shout') : t('dr_nowGuess')}</div>`);
  patch(s.grid.querySelector('#dlPlayers'), playersHtml(c));
  patch(s.grid.querySelector('#dlTop'), g.phase === 'draw' ? (drawer || gotIt ? `<div class="hintword mine">${esc(c.W(word))}<small>${drawer ? t('dr_draw') : t('dr_youGot')}</small></div>` : hintHtml(c)) : g.phase === 'reveal' ? '' : `<div class="hintword"><small>${t('dr_sub', { n: g.turn + 1, m: g.turnsTotal })}</small></div>`);
  setupCanvas(s.grid.querySelector('#drawwrap'));
  patch(s.grid.querySelector('#dlOver'), overlayHtml(c));
  patch(s.grid.querySelector('#dlLikes'), (g.phase === 'draw' || g.phase === 'reveal') && !drawer && c.priv.playing ? `<button class="lk ${c.priv.like > 0 ? 'on' : ''}" data-a="like1">👍</button><button class="lk ${c.priv.like < 0 ? 'on' : ''}" data-a="like0">👎</button>` : '');
  patch(s.grid.querySelector('#toolbar'), st.amDrawer ? `${tools()}<div class="actions ctl"><button class="btn small ghost" data-a="giveup">${t('dr_giveup')}</button></div>` : c.host && g.phase === 'reveal' ? `<div class="actions"><button class="btn small ghost" data-a="next">${t('next')}</button></div>` : '');
  const fb = s.grid.querySelector('#feedBox');
  const f0 = fb.firstChild;
  const atBottom = !f0 || f0.scrollHeight - f0.scrollTop - f0.clientHeight < 30;
  if (patch(fb, feedHtml(c)) && atBottom) { const f = fb.firstChild; if (f) f.scrollTop = f.scrollHeight; }
  patch(s.grid.querySelector('#closeBox'), c.priv.close && !gotIt && c.now() - c.priv.close < 4000 ? `<div class="close-hint">${t('dr_close')}</div>` : '');
  const canGuess = g.phase === 'draw' && !drawer && c.priv.playing && c.mode !== 'offline';
  const gb = s.grid.querySelector('#guessBox');
  const gk = `${canGuess}:${gotIt}:${g.turn}`;
  if (gb._k !== gk) {
    gb._k = gk;
    gb.innerHTML = canGuess ? `<div class="inputrow ctl guessbar"><input id="guessIn" maxlength="40" placeholder="${esc(gotIt ? t('dr_chatPh') : t('dr_guessPh'))}" autocomplete="off" enterkeyhint="send"><button class="btn hot" data-a="guess">${t('dr_send')}</button></div>` : '';
  }
  const tap = g.phase === 'draw' && (drawer || c.host) && c.mode !== 'online';
  const pl = s.grid.querySelector('#dlPlayers');
  pl.querySelectorAll('.pl').forEach((el) => {
    const id = el.dataset.pid;
    const ok = tap && id !== g.drawer && !g.got.some((x) => x.id === id) && c.where(id) === 'here';
    el.classList.toggle('pickable', ok);
  });
}

function act(c, a) {
  if (a.startsWith('w')) { c.send({ a: 'choose', k: Number(a.slice(1)) }); return; }
  if (a === 'reroll') { c.sfx('tap'); c.send({ a: 'reroll' }); return; }
  if (a === 'like1' || a === 'like0') { c.sfx('tap'); c.send({ a: 'like', v: a === 'like1' ? 1 : -1 }); return; }
  if (a.startsWith('col')) { st.col = Number(a.slice(3)); if (st.tool === 'eraser') st.tool = 'pen'; c.sfx('tap'); c.rerender(); return; }
  if (a.startsWith('sz')) { st.size = Number(a.slice(2)); c.sfx('tap'); c.rerender(); return; }
  if (a.startsWith('tool-')) {
    st.tool = a.slice(5);
    if (st.tool === 'eraser') { st.prevCol = st.col; st.col = 1; } else if (st.col === 1 && st.prevCol != null) st.col = st.prevCol;
    if (st.tool === 'eraser') st.tool = 'eraser';
    c.sfx('tap');
    c.rerender();
    return;
  }
  if (a === 'undo') {
    const last = st.segs.length ? st.segs[st.segs.length - 1].i : null;
    if (last == null) return;
    st.segs = st.segs.filter((x) => x.i !== last);
    redraw();
    c.sendInk({ op: 'undo' });
    return;
  }
  if (a === 'clear') {
    if (st.clearArm > Date.now()) { st.clearArm = 0; st.segs = []; redraw(); c.sendInk({ op: 'clear' }); c.rerender(); return; }
    st.clearArm = Date.now() + 2500;
    c.rerender();
    setTimeout(() => c.rerender(), 2600);
    return;
  }
  if (a === 'guess') {
    const el = document.getElementById('guessIn');
    const v = el?.value || '';
    if (!v.trim()) return;
    c.send({ a: 'guess', text: v });
    el.value = '';
    el.focus();
    return;
  }
  if (a === 'giveup') { c.send({ a: 'giveup', host: c.g.drawer !== c.me }); return; }
  if (a === 'next') c.send({ a: 'next', host: true });
}

document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'guessIn') document.querySelector('[data-a="guess"]')?.click(); });

export function resultHero(c, r) {
  const w = r.winners[0];
  return `<div class="rh">🎨 ${w ? t('dr_win', { name: esc(c.name(w)) }) : ''}</div><div class="rs">${r.turns.map((x) => esc(c.W(x.word) || '?')).join(' · ')}</div>`;
}

export function resultDetail(c, r) {
  const ranked = Object.entries(r.score).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return `<div class="card"><div class="board">${ranked.map(([id, v], i) => `<div class="br"><span class="rk">${i + 1}</span>${avatar(c.P(id))}<span class="nm">${esc(c.name(id))}</span><span class="sc">${v}</span></div>`).join('')}</div></div>`;
}

addStrings({
  zh: {
    dr_name: '你画我猜',
    dr_reroll: '换一批词',
    dr_isPicking: '{name} 正在选词…',
    dr_theWord: '答案是',
    dr_feedEmpty: '在下面输入你的猜测 👇',
    dr_nowReveal: '看看谁猜中了！',
    dr_nowDraw: '画出「{w}」，不能写字哦',
    dr_nowGot: '你猜中了！可以和猜中的人聊天',
    dr_nowGuess: '看画，在下面输入答案，越快分越高',
    drp_std: '标准',
    drpd_std: '8 位画家，每人 80 秒，难度混合',
    drp_quick: '快速',
    drpd_quick: '5 位画家，50 秒，简单词',
    drp_all: '每人都画',
    drpd_all: '人人轮流画一次，适合小团体',
    drp_hard: '烧脑成语',
    drpd_hard: '只有难词和成语，不给提示',
    dr_blurb: '一个人画，大家抢答，越快分越高',
    dr_secs: '每轮画画时间',
    dr_drawers: '本局几人画',
    dr_drawersSub: '人多时只抽几个人画，节省时间',
    dr_all: '每人一次',
    dr_lvl: '难度',
    dr_mix: '混合',
    dr_easy: '简单',
    dr_mid: '中等',
    dr_hard: '困难',
    dr_hints: '提示字',
    dr_hintsSub: '时间过半后逐渐露出字',
    dr_sub: '第 {n}/{m} 位画家',
    dr_tPick: '选一个词来画',
    dr_tPicking: '{name} 在选词',
    dr_tYouDraw: '轮到你画！',
    dr_tDraws: '{name} 在画',
    dr_tReveal: '答案揭晓',
    dr_nTurn: '轮到{name}画画。',
    dr_pickWord: '选一个你会画的词',
    dr_picking: '正在选词…',
    dr_draw: '你要画',
    dr_wasWord: '答案是：<b>{w}</b>',
    dr_gotN: '{n} 人猜中',
    dr_drawerPts: '{name} +{n}',
    dr_youGot: '你猜中了',
    dr_letters: '{n} 个字',
    dr_got: '猜中了！',
    dr_close: '很接近了！🔥',
    dr_guessPh: '输入你的答案…',
    dr_chatPh: '和猜中的人聊天…',
    dr_send: '发送',
    dr_shout: '现场的人直接喊出答案，画家会点你。',
    dr_tapHint: '点一下在现场喊对答案的人（按顺序）',
    dr_giveup: '放弃这题',
    dr_win: '{name} 是今晚的神猜手！',
    dr_rules: `<h3>玩法</h3><p>轮到的人从 3 个词里选一个画出来，<b>不能写字</b>。其他人在下面输入答案，越早猜中分越高，画家也会因为有人猜中而得分。</p>
<h3>提示</h3><p>时间过半后会逐渐露出字。快猜中时会提示“很接近了”。</p>
<h3>线下 / 混合</h3><p>线下可以用大屏显示画布，大家直接喊答案，画家或房主点选喊对的人。混合模式下，线上的人打字，现场的人用喊的。</p>
<h3>大局</h3><p>人多时可以设定只抽几位画家，其他人都来抢答。</p>`,
  },
  en: {
    dr_name: 'Draw & Guess',
    dr_reroll: 'New words',
    dr_isPicking: '{name} is picking a word…',
    dr_theWord: 'The word was',
    dr_feedEmpty: 'Type your guess below 👇',
    dr_nowReveal: 'See who got it!',
    dr_nowDraw: 'Draw “{w}”. No letters!',
    dr_nowGot: 'You got it! Chat with the other solvers',
    dr_nowGuess: 'Watch the drawing and type your guess. Faster scores more',
    drp_std: 'Standard',
    drpd_std: '8 drawers, 80 s each, mixed words',
    drp_quick: 'Quick',
    drpd_quick: '5 drawers, 50 s, easy words',
    drp_all: 'Everyone draws',
    drpd_all: 'Each player draws once. Best for small groups',
    drp_hard: 'Brain burner',
    drpd_hard: 'Hard words and idioms only, no hints',
    dr_blurb: 'One draws, everyone races to guess. Faster is more points',
    dr_secs: 'Drawing time',
    dr_drawers: 'Drawers this game',
    dr_drawersSub: 'For big groups, only some players draw',
    dr_all: 'Everyone once',
    dr_lvl: 'Difficulty',
    dr_mix: 'Mixed',
    dr_easy: 'Easy',
    dr_mid: 'Medium',
    dr_hard: 'Hard',
    dr_hints: 'Letter hints',
    dr_hintsSub: 'Letters appear after half the time',
    dr_sub: 'Drawer {n}/{m}',
    dr_tPick: 'Pick a word to draw',
    dr_tPicking: '{name} is picking',
    dr_tYouDraw: 'Your turn to draw!',
    dr_tDraws: '{name} is drawing',
    dr_tReveal: 'The answer',
    dr_nTurn: '{name} is drawing next.',
    dr_pickWord: 'Pick one you can draw',
    dr_picking: 'Picking a word…',
    dr_draw: 'Draw',
    dr_wasWord: 'It was: <b>{w}</b>',
    dr_gotN: '{n} got it',
    dr_drawerPts: '{name} +{n}',
    dr_youGot: 'You got it',
    dr_letters: '{n} letters',
    dr_got: 'got it!',
    dr_close: 'So close! 🔥',
    dr_guessPh: 'Type your guess…',
    dr_chatPh: 'Chat with others who got it…',
    dr_send: 'Send',
    dr_shout: 'In the room, shout your guess. The drawer taps you.',
    dr_tapHint: 'Tap players in the room who shouted it right (in order)',
    dr_giveup: 'Give up',
    dr_win: '{name} is tonight’s best guesser!',
    dr_rules: `<h3>How to play</h3><p>The drawer picks one of 3 words and draws it. <b>No writing letters!</b> Everyone else types guesses. Guess sooner for more points; the drawer scores for every correct guess.</p>
<h3>Hints</h3><p>Letters appear after half the time. You get a “so close” nudge when you’re nearly there.</p>
<h3>In person / mixed</h3><p>In person, show the canvas on a big screen and shout answers. The drawer or host taps who got it. In mixed mode, online players type and the room shouts.</p>
<h3>Big groups</h3><p>Set a number of drawers so everyone else races to guess.</p>`,
  },
});
