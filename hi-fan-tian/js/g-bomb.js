import { shuffle, clampInt, MAX_PLAYERS } from './core.js';

export const id = 'bomb';
export const min = 2;
export const max = MAX_PLAYERS;
const BOOM_MS = 4500;

export function defaults() {
  return { max: 100, turnSecs: 10, cards: true, lives: 1, endAfter: 3, speedup: true };
}

export function settle(s) {
  return {
    max: [50, 100, 200, 500, 1000].includes(+s.max) ? +s.max : 100,
    turnSecs: clampInt(s.turnSecs, 5, 30, 10),
    cards: !!s.cards,
    lives: clampInt(s.lives, 1, 5, 1),
    endAfter: clampInt(s.endAfter, 0, 39, 3),
    speedup: !!s.speedup,
  };
}

export function start(B, set, ids, now, rng) {
  const g = {
    set,
    ids: [...ids],
    order: shuffle([...ids], rng),
    round: 0,
    hearts: Object.fromEntries(ids.map((x) => [x, set.lives])),
    outList: [],
    losses: Object.fromEntries(ids.map((x) => [x, 0])),
    booms: [],
    over: null,
    botAt: {},
  };
  newRound(g, now, rng, g.order[Math.floor(rng() * g.order.length)]);
  return g;
}

function newRound(g, now, rng, first) {
  g.round++;
  g.lo = 0;
  g.hi = g.set.max + 1;
  g.bomb = 1 + Math.floor(rng() * g.set.max);
  g.dir = rng() < 0.5 ? 1 : -1;
  g.cur = g.order.includes(first) ? first : g.order[0];
  g.cards = Object.fromEntries(g.order.map((x) => [x, g.set.cards ? { skip: 1, rev: 1, pick: 1 } : { skip: 0, rev: 0, pick: 0 }]));
  g.log = [];
  g.chain = false;
  g.phase = 'turn';
  g.boom = null;
  g.deadline = now + secsFor(g) * 1000;
}

function secsFor(g) {
  if (!g.set.speedup) return g.set.turnSecs;
  const span = g.hi - g.lo - 1;
  if (span <= 5) return Math.max(5, Math.round(g.set.turnSecs * 0.5));
  if (span <= 15) return Math.max(5, Math.round(g.set.turnSecs * 0.75));
  return g.set.turnSecs;
}

function step(g, from) {
  const k = g.order.indexOf(from);
  const n = g.order.length;
  return g.order[(((k + g.dir) % n) + n) % n];
}

function pass(g, to, now) {
  g.cur = to;
  g.deadline = now + secsFor(g) * 1000;
}

function guess(g, pid, n, now) {
  g.log.push({ k: 'n', id: pid, n });
  if (g.log.length > 30) g.log.shift();
  if (n === g.bomb) {
    g.losses[pid]++;
    g.hearts[pid] = Math.max(0, g.hearts[pid] - 1);
    g.booms.push({ id: pid, round: g.round, n });
    g.phase = 'boom';
    g.boom = { id: pid, n };
    g.deadline = now + BOOM_MS;
    return;
  }
  g.chain = false;
  if (n < g.bomb) g.lo = n;
  else g.hi = n;
  pass(g, step(g, pid), now);
}

export function act(B, g, pid, m, now, rng) {
  if (m.a === 'next' && pid === B.hostId && g.phase === 'boom') { g.deadline = now; return null; }
  if (g.phase !== 'turn') return 'not-now';
  if (g.cur !== pid) return 'not-your-turn';
  const c = g.cards[pid];
  if (m.a !== 'guess' && g.chain) return 'no-chain';
  switch (m.a) {
    case 'guess': {
      const n = Math.round(+m.n);
      if (!Number.isFinite(n) || n <= g.lo || n >= g.hi) return 'out-of-range';
      guess(g, pid, n, now);
      return null;
    }
    case 'skip':
      if (!c.skip) return 'no-card';
      c.skip--;
      g.log.push({ k: 'skip', id: pid });
      g.chain = true;
      pass(g, step(g, pid), now);
      return null;
    case 'rev':
      if (!c.rev) return 'no-card';
      c.rev--;
      g.dir = -g.dir;
      g.log.push({ k: 'rev', id: pid });
      g.chain = true;
      pass(g, step(g, pid), now);
      return null;
    case 'pick':
      if (!c.pick) return 'no-card';
      if (!g.order.includes(m.target) || m.target === pid) return 'bad-target';
      c.pick--;
      g.log.push({ k: 'pick', id: pid, to: m.target });
      g.chain = true;
      pass(g, m.target, now);
      return null;
    default:
      return 'unknown';
  }
}

function randomGuess(g, rng) {
  return g.lo + 1 + Math.floor(rng() * (g.hi - g.lo - 1));
}

export function tick(B, g, now, rng) {
  if (!g.deadline || now < g.deadline) return false;
  if (g.phase === 'turn') {
    g.log.push({ k: 'auto', id: g.cur });
    guess(g, g.cur, randomGuess(g, rng), now);
    return true;
  }
  if (g.phase === 'boom') {
    const id = g.boom.id;
    let first = id;
    if (g.hearts[id] <= 0 && g.order.includes(id)) {
      first = step(g, id);
      g.order = g.order.filter((x) => x !== id);
      g.outList.push(id);
    }
    const goal = Math.min(g.set.endAfter || g.ids.length - 1, g.ids.length - 1);
    if (g.outList.length >= goal || g.order.length <= 1) finish(g);
    else newRound(g, now, rng, first);
    return true;
  }
  return false;
}

function finish(g) {
  const pts = {};
  const losers = g.outList.filter((x) => g.ids.includes(x));
  const winners = g.ids.filter((x) => !losers.includes(x));
  for (const x of g.ids) pts[x] = losers.includes(x) ? 0 : 2 + (g.hearts[x] || 0);
  g.phase = 'over';
  g.deadline = 0;
  g.over = { winners, losers, pts, booms: g.booms, losses: g.losses, outList: [...g.outList] };
}

export function bot(B, g, now, rng) {
  if (g.phase !== 'turn' || !B.players.find((p) => p.id === g.cur)?.bot) return false;
  const k = `${g.round}:${g.log.length}`;
  if (g.botAt.k !== k) { g.botAt = { k, at: now + 900 + rng() * 1800 }; return false; }
  if (now < g.botAt.at) return false;
  const span = g.hi - g.lo - 1;
  const c = g.cards[g.cur];
  if (span <= 6 && rng() < 0.6 && !g.chain) {
    if (c.skip) return !act(B, g, g.cur, { a: 'skip' }, now, rng);
    if (c.rev) return !act(B, g, g.cur, { a: 'rev' }, now, rng);
    if (c.pick) {
      const others = g.order.filter((x) => x !== g.cur);
      return !act(B, g, g.cur, { a: 'pick', target: others[Math.floor(rng() * others.length)] }, now, rng);
    }
  }
  const mid = (g.lo + g.hi) / 2;
  const spread = Math.max(1, span * 0.35);
  let n = Math.round(mid + (rng() - 0.5) * 2 * spread);
  n = Math.max(g.lo + 1, Math.min(g.hi - 1, n));
  return !act(B, g, g.cur, { a: 'guess', n }, now, rng);
}

export function leave(B, g, pid, now) {
  g.ids = g.ids.filter((x) => x !== pid);
  if (g.phase === 'over') return;
  const next = g.cur === pid ? step(g, pid) : null;
  g.order = g.order.filter((x) => x !== pid);
  if (g.order.length < 2) { finish(g); return; }
  if (next) pass(g, next === pid ? g.order[0] : next, now);
}

export function pub(B, g) {
  return {
    phase: g.phase,
    set: g.set,
    deadline: g.deadline,
    round: g.round,
    lo: g.lo,
    hi: g.hi,
    cur: g.cur,
    dir: g.dir,
    order: g.order,
    cards: g.cards,
    chain: !!g.chain,
    log: g.log.slice(-12),
    losses: g.losses,
    hearts: g.hearts,
    outList: g.outList,
    goal: Math.min(g.set.endAfter || g.ids.length - 1, g.ids.length - 1),
    boom: g.boom,
    bomb: g.phase === 'boom' || g.phase === 'over' ? g.bomb : null,
    secs: secsFor(g),
  };
}

export function priv(B, g, pid) {
  return { playing: g.ids.includes(pid) };
}
