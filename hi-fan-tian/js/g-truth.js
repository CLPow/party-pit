import { CARDS } from './content-truthdare.js';

const LEVELS = { mild: ['mild'], spicy: ['mild', 'spicy'] };
import { MINIS, startMini, miniAct, miniTick, miniLeave, miniBot, miniPub, pickMini } from './g-mini.js';
import { shuffle, pick, clampInt, secsOrOff, dueAt, cleanText, whereOf, applyFx, MAX_PLAYERS } from './core.js';

export const id = 'truth';
export const min = 2;
export const max = MAX_PLAYERS;
const SPIN_MS = 4200;
const VERDICT_MS = 3800;
const NICKS = [
  { zh: '小笨猪', en: 'Little Piggy' }, { zh: '奶茶王子', en: 'Milk Tea Prince' }, { zh: '榴莲侠', en: 'Durian Hero' },
  { zh: '拉茶大师', en: 'Teh Tarik Master' }, { zh: '迟到大王', en: 'Late King' }, { zh: '饭桶', en: 'Rice Bucket' },
  { zh: '睡神', en: 'Sleep God' }, { zh: '吃货', en: 'Foodie' }, { zh: '咸鱼', en: 'Salted Fish' }, { zh: '萌萌哒', en: 'Cutie Pie' },
];

export function defaults() {
  return { rounds: 8, picker: 'mini', minis: [...MINIS], source: 'players', level: 'mild', chooseSecs: 0, judgeSecs: 0, swaps: 1 };
}

export function settle(s) {
  return {
    rounds: clampInt(s.rounds, 1, 40, 8),
    source: s.source === 'deck' ? 'deck' : 'players',
    picker: s.picker === 'wheel' ? 'wheel' : 'mini',
    minis: Array.isArray(s.minis) && s.minis.filter((x) => MINIS.includes(x)).length ? s.minis.filter((x) => MINIS.includes(x)) : [...MINIS],
    level: s.level === 'spicy' || s.spicy ? 'spicy' : 'mild',
    chooseSecs: secsOrOff(s.chooseSecs, 5, 40, 0),
    judgeSecs: secsOrOff(s.judgeSecs, 8, 40, 0),
    swaps: clampInt(s.swaps, 0, 3, 1),
    targets: Array.isArray(s.targets) ? s.targets.slice(0, 40) : undefined,
  };
}

export function start(B, set, ids, now, rng) {
  const queue = Array.isArray(set.targets) ? set.targets.filter((x) => ids.includes(x)) : null;
  const rounds = queue ? queue.length : set.rounds;
  const g = {
    set,
    ids: [...ids],
    queue,
    qi: 0,
    rounds,
    round: 0,
    spinner: queue ? B.hostId : pick(ids, rng),
    picked: Object.fromEntries(ids.map((x) => [x, 0])),
    swapsLeft: Object.fromEntries(ids.map((x) => [x, set.swaps])),
    tally: Object.fromEntries(ids.map((x) => [x, 0])),
    target: null,
    kind: null,
    card: null,
    judge: {},
    verdict: null,
    nick: null,
    hist: [],
    over: null,
    botAt: {},
  };
  if (!ids.includes(g.spinner)) g.spinner = ids[0];
  toSpin(B, g, now, rng);
  return g;
}

function toSpin(B, g, now, rng) {
  g.round++;
  g.phase = 'spin';
  g.mini = null;
  g.target = null;
  g.kind = null;
  g.card = null;
  g.judge = {};
  g.verdict = null;
  g.nick = null;
  g.deadline = now + 12000;
  g.botAt = {};
  if (!g.queue && g.set.picker === 'mini' && rng) {
    const live = g.ids.filter((x) => { const p = B.players.find((q) => q.id === x); return p && (p.on || p.bot); });
    if (live.length >= 2) {
      g.lastMini = pickMini(g.set.minis, g.lastMini, rng);
      g.mini = startMini(g.lastMini, live, now, rng);
      g.phase = 'mini';
      g.deadline = 0;
    }
  }
}

function spin(B, g, now, rng) {
  let target;
  if (g.queue) target = g.queue[g.qi++] || g.ids[0];
  else {
    const low = Math.min(...g.ids.map((x) => g.picked[x]));
    const pool = g.ids.filter((x) => g.picked[x] === low && x !== g.spinner);
    target = pick(pool.length ? pool : g.ids.filter((x) => x !== g.spinner), rng) || g.ids[0];
  }
  g.picked[target] = (g.picked[target] || 0) + 1;
  g.target = target;
  g.phase = 'spinning';
  g.spinSeed = Math.floor(rng() * 1e6);
  g.deadline = now + SPIN_MS;
}

function drawCard(B, g, rng) {
  B.mem = B.mem || {};
  const used = (B.mem.td = B.mem.td || []);
  const where = whereOf(B, g.target);
  const fit = (c) => c.kind === g.kind && (LEVELS[g.set.level] || LEVELS.mild).includes(c.lvl) && (c.where === 'any' || c.where === where) && (!c.fx || !c.fx.rename || g.ids.length > 1);
  let pool = CARDS.filter((c) => fit(c) && !used.includes(c.id) && c.id !== g.card?.id);
  if (!pool.length) {
    for (let i = used.length - 1; i >= 0; i--) if (CARDS.find((c) => c.id === used[i] && fit(c))) used.splice(i, 1);
    pool = CARDS.filter((c) => fit(c) && c.id !== g.card?.id);
  }
  const c = pick(pool, rng);
  used.push(c.id);
  if (used.length > 300) used.shift();
  return c;
}

function toAsk(B, g, now) {
  g.card = null;
  g.phase = 'ask';
  g.phaseAt = now;
  g.deadline = 0;
  g.botAt = {};
}

function startPerform(g, now) {
  g.phase = 'perform';
  g.phaseAt = now;
  g.nick = null;
  g.deadline = 0;
  g.botAt = {};
}

function toPerform(B, g, now, rng) {
  if (g.set.source === 'players') { toAsk(B, g, now); return; }
  g.card = drawCard(B, g, rng);
  g.phase = 'perform';
  g.phaseAt = now;
  g.nick = null;
  g.deadline = now + (g.card.secs || (g.kind === 'truth' ? 60 : 60)) * 1000;
  g.botAt = {};
}

function applyCardFx(B, g, rng) {
  const f = g.card?.fx;
  if (!f) return;
  if (f.emoji) applyFx(B, g.target, { emoji: f.emoji });
  if (f.badge) applyFx(B, g.target, { badge: f.badge });
  if (f.rename) {
    const n = g.nick || (B.lang === 'en' ? pick(NICKS, rng).en : pick(NICKS, rng).zh);
    applyFx(B, g.target, { name: n });
  }
}

function toJudge(B, g, now) {
  g.phase = 'judge';
  g.judge = {};
  g.deadline = dueAt(now, g.set.judgeSecs);
  g.botAt = {};
}

function verdict(B, g, now, rng) {
  const votes = Object.values(g.judge);
  const yes = votes.filter((v) => v === 1).length;
  const no = votes.filter((v) => v === 0).length;
  const pass = !g.chicken && yes >= no;
  g.verdict = { pass, yes, no, chicken: !!g.chicken };
  g.chicken = false;
  g.tally[g.target] += pass ? 2 : g.verdict.chicken ? -2 : -1;
  if (pass) applyCardFx(B, g, rng);
  g.hist.push({ target: g.target, card: g.card.id, kind: g.kind, pass });
  g.phase = 'verdict';
  g.deadline = now + VERDICT_MS;
}

function next(B, g, now, rng = Math.random) {
  if (g.round >= g.rounds) { finish(g); return; }
  if (!g.queue) g.spinner = g.ids.includes(g.target) ? g.target : g.ids[0];
  toSpin(B, g, now, rng);
}

function finish(g) {
  const pts = {};
  for (const x of g.ids) pts[x] = g.queue ? 0 : g.tally[x];
  const low = Math.min(...g.ids.map((x) => g.tally[x]));
  const losers = g.queue ? [] : g.ids.filter((x) => g.tally[x] === low && low < 0);
  g.phase = 'over';
  g.deadline = 0;
  g.over = { winners: [], losers, pts, hist: g.hist };
}

const voters = (g) => g.ids.filter((x) => x !== g.target);

export function act(B, g, pid, m, now, rng) {
  switch (m.a) {
    case 'mini':
      if (g.phase !== 'mini' || !g.mini) return 'not-now';
      return miniAct(g.mini, pid, m.m || {}, now, rng);
    case 'spin':
      if (g.phase !== 'spin') return 'not-now';
      if (pid !== g.spinner && pid !== B.hostId) return 'not-your-turn';
      spin(B, g, now, rng);
      return null;
    case 'choose':
      if (g.phase !== 'choose' || pid !== g.target) return 'not-now';
      if (m.kind !== 'truth' && m.kind !== 'dare') return 'bad';
      g.kind = m.kind;
      toPerform(B, g, now, rng);
      return null;
    case 'inspire':
      if (g.phase !== 'ask') return 'not-now';
      g.card = drawCard(B, g, rng);
      return null;
    case 'asked':
      if (g.phase !== 'ask') return 'not-now';
      if (!g.card) g.card = { id: 'custom', kind: g.kind, lvl: 'mild', zh: '', en: '', custom: true };
      startPerform(g, now);
      return null;
    case 'swap':
      if (g.phase !== 'perform' || pid !== g.target || g.card?.custom || g.set.source === 'players') return 'not-now';
      if (!g.swapsLeft[pid]) return 'no-swaps';
      g.swapsLeft[pid]--;
      toPerform(B, g, now, rng);
      return null;
    case 'nick': {
      if (g.phase !== 'perform' || !g.card?.fx?.rename || pid === g.target || g.nick) return 'not-now';
      const t = cleanText(m.text, 14);
      if (!t) return 'empty';
      g.nick = t;
      g.nickBy = pid;
      return null;
    }
    case 'chicken':
      if (g.phase !== 'perform' && g.phase !== 'ask') return 'not-now';
      if (pid !== g.target) return 'not-now';
      if (!g.card) g.card = { id: 'custom', kind: g.kind, lvl: 'mild', zh: '', en: '', custom: true };
      g.judge = {};
      g.chicken = true;
      verdict(B, g, now, rng);
      return null;
    case 'done':
      if (g.phase !== 'perform' || (pid !== g.target && pid !== B.hostId)) return 'not-now';
      toJudge(B, g, now);
      return null;
    case 'judge':
      if (g.phase !== 'judge' || pid === g.target || !g.ids.includes(pid)) return 'not-now';
      g.judge[pid] = m.v ? 1 : 0;
      if (voters(g).every((x) => g.judge[x] !== undefined || !B.players.find((p) => p.id === x)?.on)) verdict(B, g, now, rng);
      return null;
    case 'next':
      if (pid !== B.hostId) return 'not-now';
      if (g.phase === 'verdict' || g.phase === 'spinning') { g.deadline = now; return null; }
      if (g.phase === 'judge') { verdict(B, g, now, rng); return null; }
      return 'not-now';
    default:
      return 'unknown';
  }
}

export const hurryKey = (B, g) => ((g.phase === 'choose' || g.phase === 'judge') && !g.deadline ? `${g.phase}:${g.hist.length}:${g.target}` : null);
export function hurry(B, g, now, ms) {
  if (!hurryKey(B, g)) return 'not-now';
  g.deadline = now + ms;
  return null;
}

export function tick(B, g, now, rng) {
  const tp = B.players.find((p) => p.id === g.target);
  if ((g.phase === 'choose' || g.phase === 'ask' || g.phase === 'perform') && (!tp || (!tp.on && !tp.bot)) && now - (g.phaseAt || 0) > 4000) { next(B, g, now); return true; }
  if (g.phase === 'mini' && g.mini) {
    const ch = miniTick(g.mini, now, rng);
    if (g.mini.phase === 'done') {
      const t = g.mini.loser && g.ids.includes(g.mini.loser) ? g.mini.loser : pick(g.ids, rng);
      g.picked[t] = (g.picked[t] || 0) + 1;
      g.target = t;
      g.phase = 'choose';
      g.phaseAt = now;
      g.deadline = dueAt(now, g.set.chooseSecs);
      g.botAt = {};
      return true;
    }
    return ch;
  }
  if (g.phase === 'judge' && !g.deadline && voters(g).length && voters(g).every((x) => g.judge[x] !== undefined || !B.players.find((p) => p.id === x)?.on)) { verdict(B, g, now, rng); return true; }
  if (!g.deadline || now < g.deadline) return false;
  switch (g.phase) {
    case 'spin': spin(B, g, now, rng); return true;
    case 'spinning':
      g.phase = 'choose';
      g.phaseAt = now;
      g.deadline = dueAt(now, g.set.chooseSecs);
      g.botAt = {};
      return true;
    case 'choose': g.kind = rng() < 0.5 ? 'truth' : 'dare'; toPerform(B, g, now, rng); return true;
    case 'perform': toJudge(B, g, now); return true;
    case 'judge': verdict(B, g, now, rng); return true;
    case 'verdict': next(B, g, now); return true;
    default: return false;
  }
}

export function bot(B, g, now, rng) {
  const isBot = (x) => B.players.find((p) => p.id === x)?.bot;
  const due = (k, lo, hi) => {
    if (!g.botAt[k]) g.botAt[k] = now + lo + rng() * (hi - lo);
    return now >= g.botAt[k];
  };
  let changed = false;
  if (g.phase === 'mini' && g.mini) {
    for (const [x, a] of miniBot(g.mini, isBot, now, rng)) if (!miniAct(g.mini, x, a, now, rng)) changed = true;
    return changed;
  }
  if (g.phase === 'spin' && isBot(g.spinner) && due('spin', 1200, 2500)) changed = !act(B, g, g.spinner, { a: 'spin' }, now, rng);
  else if (g.phase === 'choose' && isBot(g.target) && due('ch', 1000, 3000)) changed = !act(B, g, g.target, { a: 'choose', kind: rng() < 0.5 ? 'truth' : 'dare' }, now, rng);
  else if (g.phase === 'ask' && (isBot(g.spinner) || isBot(g.target)) && due('ask', 2500, 5000)) changed = !act(B, g, isBot(g.spinner) ? g.spinner : g.target, { a: 'asked' }, now, rng);
  else if (g.phase === 'perform' && isBot(g.target) && due('pf', 3000, 6000)) changed = !act(B, g, g.target, { a: 'done' }, now, rng);
  else if (g.phase === 'judge') {
    for (const x of voters(g)) {
      if (!isBot(x) || g.judge[x] !== undefined || !due('j' + x, 800, 4000)) continue;
      act(B, g, x, { a: 'judge', v: rng() < 0.8 }, now, rng);
      changed = true;
      if (g.phase !== 'judge') break;
    }
  }
  return changed;
}

export function leave(B, g, pid, now) {
  g.ids = g.ids.filter((x) => x !== pid);
  if (g.phase === 'over') return;
  if (g.queue) {
    const k = g.queue.indexOf(pid);
    if (k >= 0) {
      g.queue.splice(k, 1);
      if (k < g.qi) g.qi--;
      g.rounds = Math.max(g.round, g.rounds - 1);
    }
    if (g.qi >= g.queue.length && g.target === pid) { finish(g); return; }
  }
  if (g.ids.length < 2) { finish(g); return; }
  if (g.mini) miniLeave(g.mini, pid, now, Math.random);
  if (g.spinner === pid) g.spinner = g.ids[0];
  if (g.target === pid) next(B, g, now);
  delete g.judge[pid];
}

export function pub(B, g) {
  return {
    phase: g.phase,
    set: { ...g.set, targets: undefined },
    penalty: !!g.queue,
    deadline: g.deadline,
    round: g.round,
    rounds: g.rounds,
    spinner: g.spinner,
    target: g.phase === 'spin' ? null : g.target,
    spinSeed: g.spinSeed,
    mini: g.phase === 'mini' && g.mini ? miniPub(g.mini) : null,
    kind: g.kind,
    card: g.card ? { id: g.card.id, kind: g.card.kind, lvl: g.card.lvl, zh: g.card.zh, en: g.card.en, fx: g.card.fx || null, secs: g.card.secs || 60, custom: !!g.card.custom } : null,
    swapsLeft: g.swapsLeft,
    nick: g.nick,
    judged: Object.keys(g.judge),
    verdict: g.verdict,
    tally: g.tally,
    ids: g.ids,
  };
}

export function priv(B, g, pid) {
  return { playing: g.ids.includes(pid), judge: g.judge[pid] };
}
