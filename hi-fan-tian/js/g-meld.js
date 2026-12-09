import { PROMPTS } from './content-meld.js';
import { shuffle, pick, clampInt, secsOrOff, dueAt, norm, cleanText, MAX_PLAYERS } from './core.js';

export const id = 'meld';
export const min = 3;
export const max = MAX_PLAYERS;
const SCORE_MS = 6000;

export function defaults() {
  return { rounds: 8, answerSecs: 0, mergeSecs: 20 };
}

export function settle(s) {
  return {
    rounds: clampInt(s.rounds, 3, 20, 8),
    answerSecs: secsOrOff(s.answerSecs, 10, 90, 0),
    mergeSecs: clampInt(s.mergeSecs, 5, 60, 20),
  };
}

export function start(B, set, ids, now, rng) {
  B.mem = B.mem || {};
  const used = (B.mem.md = B.mem.md || []);
  let pool = PROMPTS.filter((p) => !used.includes(p.id));
  if (pool.length < set.rounds) { used.length = 0; pool = [...PROMPTS]; }
  const prompts = shuffle([...pool], rng).slice(0, set.rounds);
  for (const p of prompts) used.push(p.id);
  if (used.length > 400) used.splice(0, used.length - 400);
  const g = { set, ids: [...ids], prompts, round: 0, total: Object.fromEntries(ids.map((x) => [x, 0])), over: null, botAt: {} };
  nextRound(g, now);
  return g;
}

function nextRound(g, now) {
  if (g.round >= g.prompts.length) { finish(g); return; }
  g.prompt = g.prompts[g.round];
  g.round++;
  g.phase = 'answer';
  g.answers = {};
  g.groups = null;
  g.gained = null;
  g.deadline = dueAt(now, g.set.answerSecs);
  g.botAt = {};
}

function group(g, now) {
  const map = new Map();
  for (const [pid, text] of Object.entries(g.answers)) {
    const k = norm(text);
    if (!k) continue;
    if (!map.has(k)) map.set(k, { key: k, label: text, ids: [] });
    map.get(k).ids.push(pid);
  }
  g.groups = [...map.values()].sort((a, b) => b.ids.length - a.ids.length);
  g.phase = 'groups';
  g.deadline = now + g.set.mergeSecs * 1000;
}

function score(g, now) {
  const top = g.groups.length ? g.groups[0].ids.length : 0;
  const tops = g.groups.filter((gr) => gr.ids.length === top);
  g.gained = {};
  g.herd = top >= 2 && tops.length === 1 ? tops[0].key : null;
  if (g.herd) for (const pid of tops[0].ids) g.gained[pid] = 1;
  const singles = g.groups.filter((gr) => gr.ids.length === 1);
  g.cowMoved = false;
  if (singles.length === 1 && g.groups.length > 1) {
    const who = singles[0].ids[0];
    if (g.cow !== who) { g.cow = who; g.cowMoved = true; }
  }
  for (const pid of g.ids) {
    g.gained[pid] = g.gained[pid] || 0;
    g.total[pid] += g.gained[pid];
  }
  g.phase = 'score';
  g.deadline = now + SCORE_MS;
}

function finish(g) {
  const ranked = [...g.ids].sort((a, b) => (b === g.cow ? -1 : 0) - (a === g.cow ? -1 : 0) || g.total[b] - g.total[a]);
  const bonus = [5, 3, 2];
  const pts = {};
  const rank = (x) => (x === g.cow ? ranked.length - 1 : ranked.filter((y) => y !== g.cow && g.total[y] > g.total[x]).length);
  ranked.forEach((x) => { const r = rank(x); pts[x] = g.total[x] > 0 ? (r < 3 ? bonus[r] : 1) : 0; });
  const low = Math.min(...g.ids.map((x) => g.total[x]));
  g.phase = 'over';
  g.deadline = 0;
  const allTied = g.ids.every((x) => g.total[x] === low);
  const losers = g.cow && g.ids.includes(g.cow) ? [g.cow] : allTied ? [] : g.ids.filter((x) => g.total[x] === low);
  g.over = { winners: ranked.filter((x) => rank(x) === 0 && g.total[x] > 0), losers, pts, total: g.total, cow: g.cow || null };
}

export function act(B, g, pid, m, now) {
  switch (m.a) {
    case 'answer': {
      if (g.phase !== 'answer') return 'not-now';
      const t = cleanText(m.text, 24);
      if (!norm(t)) return 'empty';
      g.answers[pid] = t;
      if (g.ids.every((x) => g.answers[x] || !B.players.find((p) => p.id === x)?.on)) group(g, now);
      return null;
    }
    case 'merge': {
      if (g.phase !== 'groups' || pid !== B.hostId) return 'not-now';
      const a = g.groups.find((x) => x.key === m.from);
      const b = g.groups.find((x) => x.key === m.into);
      if (!a || !b || a === b) return 'bad';
      b.ids.push(...a.ids);
      g.groups = g.groups.filter((x) => x !== a).sort((x, y) => y.ids.length - x.ids.length);
      return null;
    }
    case 'split': {
      if (g.phase !== 'groups' || pid !== B.hostId) return 'not-now';
      const gr = g.groups.find((x) => x.ids.includes(m.who));
      if (!gr || gr.ids.length < 2) return 'bad';
      gr.ids = gr.ids.filter((x) => x !== m.who);
      g.groups.push({ key: norm(g.answers[m.who]) + ':' + m.who, label: g.answers[m.who], ids: [m.who] });
      g.groups.sort((x, y) => y.ids.length - x.ids.length);
      return null;
    }
    case 'next':
      if (pid !== B.hostId) return 'not-now';
      if (g.phase === 'answer') { group(g, now); return null; }
      if (g.phase === 'groups') { score(g, now); return null; }
      if (g.phase === 'score') { nextRound(g, now); return null; }
      return 'not-now';
    default:
      return 'unknown';
  }
}

export const hurryKey = (B, g) => (g.phase === 'answer' && !g.deadline ? `answer:${g.round}` : null);
export function hurry(B, g, now, ms) {
  if (!hurryKey(B, g)) return 'not-now';
  g.deadline = now + ms;
  return null;
}

export function tick(B, g, now) {
  if (g.phase === 'answer' && !g.deadline && Object.keys(g.answers).length && g.ids.every((x) => g.answers[x] || !B.players.find((p) => p.id === x)?.on)) { group(g, now); return true; }
  if (!g.deadline || now < g.deadline) return false;
  if (g.phase === 'answer') group(g, now);
  else if (g.phase === 'groups') score(g, now);
  else if (g.phase === 'score') nextRound(g, now);
  else return false;
  return true;
}

const BOT_ANS = {
  zh: ['不知道', '红色', '猫', '榴莲', '吉隆坡', '7', '咖啡', '睡觉', '妈妈', '手机'],
  en: ['dunno', 'red', 'cat', 'durian', 'KL', '7', 'coffee', 'sleep', 'mum', 'phone'],
};

export function bot(B, g, now, rng) {
  if (g.phase !== 'answer') return false;
  let changed = false;
  for (const x of g.ids) {
    if (!B.players.find((p) => p.id === x)?.bot || g.answers[x]) continue;
    if (!g.botAt[x]) g.botAt[x] = now + 2000 + rng() * 8000;
    if (now < g.botAt[x]) continue;
    const others = Object.values(g.answers);
    const list = B.lang === 'en' ? BOT_ANS.en : BOT_ANS.zh;
    const t = others.length && rng() < 0.6 ? pick(others, rng) : pick(list, rng);
    act(B, g, x, { a: 'answer', text: t }, now);
    changed = true;
    if (g.phase !== 'answer') break;
  }
  return changed;
}

export function leave(B, g, pid, now) {
  g.ids = g.ids.filter((x) => x !== pid);
  if (g.phase === 'over') return;
  delete g.answers[pid];
  if (g.groups) {
    for (const gr of g.groups) gr.ids = gr.ids.filter((x) => x !== pid);
    g.groups = g.groups.filter((gr) => gr.ids.length);
  }
  if (g.ids.length < 2) finish(g);
}

export function pub(B, g) {
  const open = g.phase !== 'answer';
  return {
    phase: g.phase,
    set: g.set,
    deadline: g.deadline,
    round: g.round,
    rounds: g.prompts.length,
    prompt: g.prompt,
    answered: Object.keys(g.answers || {}),
    groups: open ? g.groups : null,
    gained: g.phase === 'score' || g.phase === 'over' ? g.gained : null,
    total: g.total,
    herd: g.phase === 'score' || g.phase === 'over' ? g.herd || null : null,
    cow: g.cow || null,
    cowMoved: g.phase === 'score' ? !!g.cowMoved : false,
  };
}

export function priv(B, g, pid) {
  return { playing: g.ids.includes(pid), answer: g.answers ? g.answers[pid] || null : null };
}
