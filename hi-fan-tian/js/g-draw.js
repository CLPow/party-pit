import { WORDS } from './content-draw.js';
import { shuffle, pick, clampInt, norm, cleanText, whereOf, MAX_PLAYERS } from './core.js';

export const id = 'draw';
export const min = 2;
export const max = MAX_PLAYERS;
const REVEAL_MS = 5000;
const MAX_POINTS = 24000;
export const PALETTE = ['#1b1b1f', '#ffffff', '#e5383b', '#ff8c1a', '#ffd60a', '#38b000', '#00b4d8', '#3a0ca3', '#9d4edd', '#8d5524', '#ff8fab', '#6c757d'];

export function defaults() {
  return { drawSecs: 80, drawers: 8, lvl: 0, hints: true, chooseSecs: 12 };
}

export function settle(s) {
  return {
    drawSecs: clampInt(s.drawSecs, 30, 180, 80),
    drawers: clampInt(s.drawers, 0, MAX_PLAYERS, 8),
    lvl: clampInt(s.lvl, 0, 3, 0),
    hints: !!s.hints,
    chooseSecs: clampInt(s.chooseSecs, 5, 30, 12),
  };
}

export function start(B, set, ids, now, rng) {
  const n = set.drawers && set.drawers < ids.length ? set.drawers : ids.length;
  const g = {
    set,
    ids: [...ids],
    drawers: shuffle([...ids], rng).slice(0, n),
    turn: -1,
    score: Object.fromEntries(ids.map((x) => [x, 0])),
    over: null,
    botAt: {},
    ink: [],
    inkPts: 0,
    feed: [],
    turns: [],
  };
  nextTurn(B, g, now, rng);
  return g;
}

function words(B, g, rng) {
  B.mem = B.mem || {};
  const used = (B.mem.dw = B.mem.dw || []);
  const ok = (w) => !g.set.lvl || w.lvl === g.set.lvl;
  let pool = WORDS.filter((w) => ok(w) && !used.includes(w.id));
  if (pool.length < 3) { used.length = 0; pool = WORDS.filter(ok); }
  const out = shuffle([...pool], rng).slice(0, 3);
  for (const w of out) used.push(w.id);
  if (used.length > 600) used.splice(0, used.length - 600);
  return out;
}

function nextTurn(B, g, now, rng) {
  while (++g.turn < g.drawers.length && !g.ids.includes(g.drawers[g.turn]));
  if (g.turn >= g.drawers.length) { finish(g); return; }
  g.drawer = g.drawers[g.turn];
  g.options = words(B, g, rng);
  g.word = null;
  g.phase = 'choose';
  g.phaseAt = now;
  g.deadline = now + g.set.chooseSecs * 1000;
  g.got = [];
  g.close = {};
  g.ink = [];
  g.inkPts = 0;
  g.inkSeq = (g.inkSeq || 0) + 1;
  g.feed = [];
  g.hint = [];
  g.rerolled = false;
  g.likes = {};
  g.cut = false;
  g.botAt = {};
}

function chooseWord(g, k, now, rng) {
  g.word = g.options[k] || g.options[0];
  g.phase = 'draw';
  g.started = now;
  g.deadline = now + g.set.drawSecs * 1000;
  const zh = [...g.word.zh];
  const en = [...g.word.en];
  g.hintOrder = { zh: shuffle(zh.map((_, i) => i), rng), en: shuffle(en.map((_, i) => i).filter((i) => en[i] !== ' '), rng) };
  g.hint = 0;
}

const eligible = (g) => g.ids.filter((x) => x !== g.drawer);
const answers = (w) => [w.zh, w.en, ...(w.alt || [])].map(norm).filter(Boolean);

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function isClose(t, w) {
  for (const a of answers(w)) {
    const cjk = /[㐀-鿿]/.test(a);
    if (cjk) {
      const hit = [...a].filter((ch) => t.includes(ch)).length;
      if (a.length >= 2 && hit >= a.length - 1 && hit > 0) return true;
    } else if (a.length >= 4 && lev(t, a) <= 1) return true;
  }
  return false;
}

function award(g, pid, now) {
  if (g.got.some((x) => x.id === pid)) return;
  const k = g.got.length;
  const left = Math.max(0, g.deadline - now) / (g.set.drawSecs * 1000);
  const pts = Math.round(Math.max(20, 100 - k * 12) * (0.5 + 0.5 * left));
  g.got.push({ id: pid, at: now, pts });
  g.score[pid] += pts;
  const el = eligible(g).length;
  if (!g.cut && el >= 3 && g.got.length / el >= 0.6 && g.deadline - now > 15000) { g.cut = true; g.deadline = now + 15000; }
  g.feed.push({ k: 'got', id: pid });
  if (g.feed.length > 60) g.feed.shift();
}

function endTurn(g, now) {
  const el = eligible(g).length || 1;
  const dpts = Math.round(Math.min(120, (120 * g.got.length) / el));
  g.score[g.drawer] += dpts;
  g.turns.push({ drawer: g.drawer, word: g.word, got: g.got.map((x) => x.id), dpts });
  g.phase = 'reveal';
  g.deadline = now + REVEAL_MS;
  g.dpts = dpts;
}

export function act(B, g, pid, m, now, rng) {
  switch (m.a) {
    case 'reroll':
      if (g.phase !== 'choose' || pid !== g.drawer || g.rerolled) return 'not-now';
      g.rerolled = true;
      g.options = words(B, g, rng);
      return null;
    case 'like':
      if ((g.phase !== 'draw' && g.phase !== 'reveal') || pid === g.drawer) return 'not-now';
      g.likes[pid] = m.v > 0 ? 1 : -1;
      return null;
    case 'choose':
      if (g.phase !== 'choose' || pid !== g.drawer) return 'not-now';
      chooseWord(g, clampInt(m.k, 0, 2, 0), now, rng);
      return null;
    case 'guess': {
      if (g.phase !== 'draw' || pid === g.drawer) return 'not-now';
      const raw = cleanText(m.text, 40);
      const t = norm(raw);
      if (!t) return 'empty';
      const done = g.got.some((x) => x.id === pid);
      if (!done && (answers(g.word).includes(t) || answers(g.word).some((a) => (a.length >= 2 && /[\u3400-\u9fff]/.test(a) ? t.includes(a) : a.length >= 3 && t.includes(a))))) {
        award(g, pid, now);
        if (eligible(g).every((x) => g.got.some((y) => y.id === x))) endTurn(g, now);
        return null;
      }
      if (!done && isClose(t, g.word)) g.close[pid] = now;
      g.feed.push({ k: done ? 'in' : 'msg', id: pid, text: raw });
      if (g.feed.length > 60) g.feed.shift();
      return null;
    }
    case 'tap': {
      if (g.phase !== 'draw' || (pid !== g.drawer && pid !== B.hostId)) return 'not-now';
      if (!eligible(g).includes(m.target)) return 'bad-target';
      if (whereOf(B, m.target) !== 'here') return 'not-here';
      award(g, m.target, now);
      if (eligible(g).every((x) => g.got.some((y) => y.id === x))) endTurn(g, now);
      return null;
    }
    case 'giveup':
      if (g.phase !== 'draw' || (pid !== g.drawer && pid !== B.hostId)) return 'not-now';
      endTurn(g, now);
      return null;
    case 'next':
      if (pid !== B.hostId || g.phase !== 'reveal') return 'not-now';
      g.deadline = now;
      return null;
    default:
      return 'unknown';
  }
}

export function ink(B, g, pid, d) {
  if (g.phase !== 'draw' || pid !== g.drawer || !d || typeof d !== 'object') return null;
  if (d.op === 'clear') { g.ink = []; g.inkPts = 0; return { op: 'clear', q: g.inkSeq }; }
  if (d.op === 'undo') {
    const last = g.ink.length ? g.ink[g.ink.length - 1].i : null;
    if (last == null) return null;
    g.ink = g.ink.filter((x) => x.i !== last);
    g.inkPts = g.ink.reduce((a, x) => a + x.p.length / 2, 0);
    return { op: 'undo', i: last, q: g.inkSeq };
  }
  if (d.op === 'fill') {
    const seg = { i: clampInt(d.i, 0, 1e6, 0), f: 1, c: clampInt(d.c, 0, PALETTE.length - 1, 0), p: [clampInt(d.x, 0, 1000, 0), clampInt(d.y, 0, 1000, 0)] };
    if (g.ink.filter((x) => x.f).length >= 60) return null;
    g.ink.push(seg);
    return { ...seg, q: g.inkSeq };
  }
  if (!Array.isArray(d.p) || d.p.length < 2 || d.p.length > 400) return null;
  const p = [];
  for (let k = 0; k + 1 < d.p.length; k += 2) {
    const x = Math.round(+d.p[k]);
    const y = Math.round(+d.p[k + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    p.push(Math.max(0, Math.min(1000, x)), Math.max(0, Math.min(1000, y)));
  }
  if (g.inkPts + p.length / 2 > MAX_POINTS) return null;
  const seg = { i: clampInt(d.i, 0, 1e6, 0), c: clampInt(d.c, 0, PALETTE.length - 1, 0), w: clampInt(d.w, 1, 60, 6), p, e: d.e ? 1 : 0 };
  g.ink.push(seg);
  g.inkPts += p.length / 2;
  return { ...seg, q: g.inkSeq };
}

export function tick(B, g, now, rng) {
  const dp = B.players.find((p) => p.id === g.drawer);
  if ((g.phase === 'choose' || g.phase === 'draw') && (!dp || (!dp.on && !dp.bot)) && now - (g.phaseAt || 0) > 5000) {
    g.turns.push({ drawer: g.drawer, word: g.word, got: [], dpts: 0, left: true });
    g.phase = 'reveal';
    g.deadline = now + 1500;
    return true;
  }
  if (g.phase === 'draw' && g.set.hints) {
    const frac = (now - g.started) / (g.set.drawSecs * 1000);
    const want = frac > 0.7 ? 2 : frac > 0.45 ? 1 : 0;
    if (want > g.hint) { g.hint = want; return true; }
  }
  if (!g.deadline || now < g.deadline) return false;
  if (g.phase === 'choose') { chooseWord(g, Math.floor(rng() * g.options.length), now, rng); return true; }
  if (g.phase === 'draw') { endTurn(g, now); return true; }
  if (g.phase === 'reveal') { nextTurn(B, g, now, rng); return true; }
  return false;
}

function finish(g) {
  const ranked = [...g.ids].sort((a, b) => g.score[b] - g.score[a]);
  const pts = {};
  const bonus = [5, 3, 2];
  ranked.forEach((x, i) => { pts[x] = g.score[x] > 0 ? (i < 3 && g.score[x] > 0 ? bonus[i] : 1) : 0; });
  const low = Math.min(...g.ids.map((x) => g.score[x]));
  g.phase = 'over';
  g.deadline = 0;
  const allTied = g.ids.every((x) => g.score[x] === low);
  g.over = { winners: ranked.slice(0, 1), losers: g.ids.length > 2 && !allTied ? g.ids.filter((x) => g.score[x] === low) : [], pts, score: g.score, turns: g.turns };
}

export function bot(B, g, now, rng) {
  const isBot = (x) => B.players.find((p) => p.id === x)?.bot;
  let changed = false;
  if (g.phase === 'choose' && isBot(g.drawer)) {
    if (!g.botAt.ch) g.botAt.ch = now + 1500 + rng() * 1500;
    if (now >= g.botAt.ch) changed = !act(B, g, g.drawer, { a: 'choose', k: Math.floor(rng() * 3) }, now, rng);
  } else if (g.phase === 'draw') {
    const frac = (now - g.started) / (g.set.drawSecs * 1000);
    for (const x of eligible(g)) {
      if (!isBot(x) || g.got.some((y) => y.id === x)) continue;
      if (!g.botAt[x]) g.botAt[x] = now + 3000 + rng() * 6000;
      if (now < g.botAt[x]) continue;
      g.botAt[x] = now + 4000 + rng() * 6000;
      const right = rng() < 0.15 + frac * 0.6;
      act(B, g, x, { a: 'guess', text: right ? (B.lang === 'en' ? g.word.en : g.word.zh) : pick(['?', '哈哈', 'hmm', '是猫吗', '房子？'], rng) }, now, rng);
      changed = true;
      if (g.phase !== 'draw') break;
    }
  }
  return changed;
}

export function botInk(B, g, now, rng) {
  if (g.phase !== 'draw' || !B.players.find((p) => p.id === g.drawer)?.bot) return null;
  if (g.botAt.ink && now < g.botAt.ink) return null;
  g.botAt.ink = now + 700 + rng() * 900;
  g.botStroke = (g.botStroke || 0) + 1;
  const p = [];
  let x = 200 + rng() * 600;
  let y = 200 + rng() * 600;
  for (let k = 0; k < 8; k++) {
    x = Math.max(20, Math.min(980, x + (rng() - 0.5) * 160));
    y = Math.max(20, Math.min(980, y + (rng() - 0.5) * 160));
    p.push(Math.round(x), Math.round(y));
  }
  return ink(B, g, g.drawer, { i: g.botStroke, c: Math.floor(rng() * 9), w: 6, p });
}

export function leave(B, g, pid, now) {
  g.ids = g.ids.filter((x) => x !== pid);
  if (g.phase === 'over') return;
  if (g.ids.length < 2) { finish(g); return; }
  if (g.drawer === pid && (g.phase === 'choose' || g.phase === 'draw')) {
    g.turns.push({ drawer: pid, word: g.word, got: [], dpts: 0, left: true });
    g.phase = 'reveal';
    g.deadline = now + 1500;
  } else if (g.phase === 'draw' && eligible(g).length && eligible(g).every((x) => g.got.some((y) => y.id === x))) endTurn(g, now);
}

function mask(word, order, n) {
  const ch = [...word];
  const show = new Set(order.slice(0, n));
  return ch.map((c, i) => (c === ' ' ? ' ' : show.has(i) ? c : '_')).join('');
}

export function pub(B, g) {
  const live = g.phase === 'draw';
  return {
    phase: g.phase,
    set: g.set,
    deadline: g.deadline,
    turn: g.turn,
    turnsTotal: g.drawers.length,
    drawer: g.drawer,
    inkSeq: g.inkSeq,
    hint: live && g.word ? { zh: mask(g.word.zh, g.hintOrder.zh, g.hint), en: mask(g.word.en, g.hintOrder.en, g.hint) } : null,
    got: g.got ? g.got.map((x) => ({ id: x.id, pts: x.pts })) : [],
    feed: (g.feed || []).filter((f) => f.k !== 'in').slice(-30),
    word: g.phase === 'reveal' || g.phase === 'over' ? g.word : null,
    rerolled: !!g.rerolled,
    likes: g.likes ? Object.values(g.likes).reduce((a, v) => { if (v > 0) a.up++; else a.down++; return a; }, { up: 0, down: 0 }) : { up: 0, down: 0 },
    cut: !!g.cut,
    dpts: g.phase === 'reveal' ? g.dpts : 0,
    score: g.score,
  };
}

export function priv(B, g, pid) {
  const mine = { playing: g.ids.includes(pid) };
  if (pid === g.drawer) {
    if (g.phase === 'choose') mine.options = g.options;
    if (g.word) mine.word = g.word;
  }
  if (g.got && g.got.some((x) => x.id === pid)) {
    mine.word = g.word;
    mine.inner = (g.feed || []).filter((f) => f.k === 'in').slice(-20);
  }
  if (g.close && g.close[pid]) mine.close = g.close[pid];
  if (g.likes) mine.like = g.likes[pid] || 0;
  return mine;
}
