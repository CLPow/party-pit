import { PAIRS, UC_PACKS } from './content-undercover.js';
import { shuffle, pick, clampInt, norm, cleanText, makeTurns, speaker, nextSpeaker, dropFromTurns, makeVote, cast, allVoted, dropVoter, tally, MAX_PLAYERS } from './core.js';

export const id = 'undercover';
export const min = 3;
export const max = MAX_PLAYERS;
const DEAL_MS = 12000;
const REVEAL_MS = 6000;
const GUESS_SECS = 30;

export function defaults() {
  return { style: 'free', discussMin: 4, custom: null, speakSecs: 20, voteSecs: 0, uc: 0, blanks: 0, reveal: true, guess: true, typed: true, multi: true, pointVote: false, packs: UC_PACKS.map((p) => p.id).filter((p) => p !== 'abstract') };
}

export function settle(s) {
  const cp = s.custom && typeof s.custom === 'object' ? { civ: cleanText(s.custom.civ, 12), uw: cleanText(s.custom.uw, 12) } : null;
  return {
    style: s.style === 'turns' ? 'turns' : 'free',
    discussMin: clampInt(s.discussMin, 1, 15, 4),
    custom: cp && cp.civ && cp.uw && norm(cp.civ) !== norm(cp.uw) ? cp : null,
    speakSecs: clampInt(s.speakSecs, 8, 90, 20),
    voteSecs: clampInt(s.voteSecs, 0, 120, 0) && Math.max(15, clampInt(s.voteSecs, 0, 120, 0)),
    uc: clampInt(s.uc, 0, 12, 0),
    blanks: clampInt(s.blanks, 0, 4, 0),
    reveal: !!s.reveal,
    guess: !!s.guess,
    typed: !!s.typed,
    multi: !!s.multi,
    pointVote: !!s.pointVote,
    packs: Array.isArray(s.packs) ? s.packs.filter((p) => UC_PACKS.some((x) => x.id === p)) : defaults().packs,
  };
}

export const autoUc = (n) => Math.max(1, Math.round(n / 5.5));
export function roleCounts(n, set) {
  const cap = Math.floor((n - 1) / 2);
  const uc = Math.max(1, Math.min(set.uc || autoUc(n), cap));
  const blanks = Math.max(0, Math.min(set.blanks || 0, cap - uc, n >= 5 ? 4 : 0));
  return { uc, blanks };
}

export function start(B, set, ids, now, rng) {
  B.mem = B.mem || {};
  const used = (B.mem.uc = B.mem.uc || []);
  const packs = set.packs.length ? set.packs : defaults().packs;
  let pool = PAIRS.filter((p) => packs.includes(p.pack) && !used.includes(p.id));
  if (!pool.length) { used.length = 0; pool = PAIRS.filter((p) => packs.includes(p.pack)); }
  let civ;
  let uw;
  if (set.custom) {
    civ = { zh: set.custom.civ, en: set.custom.civ };
    uw = { zh: set.custom.uw, en: set.custom.uw };
  } else {
    const pair = pick(pool, rng);
    used.push(pair.id);
    if (used.length > 400) used.shift();
    const flip = rng() < 0.5;
    civ = { zh: pair.zh[flip ? 1 : 0], en: pair.en[flip ? 1 : 0] };
    uw = { zh: pair.zh[flip ? 0 : 1], en: pair.en[flip ? 0 : 1] };
  }
  const { uc, blanks } = roleCounts(ids.length, set);
  const prev = B.mem.lastOdd || [];
  let deck = shuffle([...ids], rng);
  for (let k = 0; k < 12 && ids.length > uc + blanks + prev.length && deck.slice(0, uc + blanks).some((x) => prev.includes(x)); k++) deck = shuffle([...ids], rng);
  B.mem.lastOdd = deck.slice(0, uc + blanks);
  const roles = {};
  deck.forEach((pid, i) => { roles[pid] = i < uc ? 'uc' : i < uc + blanks ? 'blank' : 'civ'; });
  return {
    set,
    ids: [...ids],
    phase: 'deal',
    deadline: now + DEAL_MS,
    ready: [],
    roles,
    civ,
    uw,
    nUc: uc,
    nBlank: blanks,
    alive: shuffle([...ids], rng),
    round: 0,
    turns: null,
    clues: [],
    vote: null,
    pk: null,
    last: null,
    out: [],
    guessers: [],
    guessed: {},
    over: null,
    botAt: {},
  };
}

const odd = (g, pid) => g.roles[pid] !== 'civ';
const isAlive = (g, pid) => g.alive.includes(pid);

const PKFREE_MS = 60000;

function startRound(g, now, rng) {
  g.round++;
  if (g.set.style === 'free') {
    g.phase = 'discuss';
    g.pk = null;
    g.vote = null;
    g.last = null;
    g.turns = null;
    g.readyVote = [];
    g.deadline = now + g.set.discussMin * 60000;
    g.botAt = {};
    return;
  }
  const k = (g.round - 1) % g.alive.length;
  let order = [...g.alive.slice(k), ...g.alive.slice(0, k)];
  if (g.round === 1 && g.roles[order[0]] === 'blank') {
    const j = order.findIndex((x) => g.roles[x] !== 'blank');
    if (j > 0) order = [...order.slice(j), ...order.slice(0, j)];
  }
  g.phase = 'speak';
  g.pk = null;
  g.vote = null;
  g.last = null;
  g.clues.push({});
  g.turns = makeTurns(order, speakFor(g), now);
  g.botAt = {};
}

function toVote(B, g, now) {
  g.turns = null;
  if (B.mode === 'offline' && g.set.pointVote) {
    g.phase = 'point';
    g.deadline = 0;
    g.vote = null;
    return;
  }
  const cands = g.pk ? g.pk.ids : g.alive;
  const voters = g.pk ? g.alive.filter((x) => !g.pk.ids.includes(x)) : g.alive;
  if (!voters.length) { finishVote(B, g, { out: [], pk: [], counts: {} }, now); return; }
  g.phase = 'vote';
  g.vote = makeVote({ voters, cands, secs: g.set.voteSecs, now });
  g.deadline = g.set.voteSecs ? g.vote.deadline : 0;
  g.botAt = {};
}

const slotsFor = (g) => (g.set.multi && g.alive.length >= 16 ? Math.ceil(g.alive.length / 12) : 1);
const speakFor = (g) => (g.set.multi ? Math.min(g.set.speakSecs, g.alive.length > 24 ? 12 : g.alive.length > 16 ? 15 : g.set.speakSecs) : g.set.speakSecs);

function resolveVote(B, g, now) {
  const slots = g.pk ? g.pk.slots : slotsFor(g);
  const r = tally(g.vote, slots);
  const votes = { ...g.vote.votes };
  if (r.pk.length && !g.pk) {
    g.last = { votes, counts: r.counts, out: r.out, pk: r.pk, pkRound: false };
    for (const x of r.out) eliminate(g, x);
    g.preOut = [...r.out];
    if (r.out.length && checkEnd(g, now, true)) { finishVote(B, g, { out: [], pk: [], counts: r.counts, votes }, now); return; }
    g.phase = 'pkintro';
    g.deadline = now + REVEAL_MS;
    g.pk = { ids: r.pk, slots: r.slots };
    g.vote = null;
    return;
  }
  finishVote(B, g, { ...r, votes }, now);
}

function eliminate(g, x) {
  if (!isAlive(g, x)) return;
  g.alive = g.alive.filter((y) => y !== x);
  g.out.push({ id: x, round: g.round, role: g.roles[x] });
}

function finishVote(B, g, r, now) {
  const tied = g.pk && r.pk.length ? r.pk : [];
  const pre = g.preOut || [];
  g.preOut = null;
  for (const x of r.out) eliminate(g, x);
  const out = [...pre, ...r.out.filter((x) => !pre.includes(x))];
  g.last = { votes: r.votes || {}, counts: r.counts, out, pk: tied, pkRound: !!g.pk, none: !out.length };
  g.vote = null;
  g.phase = 'reveal';
  g.deadline = now + REVEAL_MS;
  g.botAt = {};
}

function afterReveal(B, g, now, rng) {
  const fresh = g.last ? g.last.out.filter((x) => g.roles[x] === 'blank') : [];
  if (g.set.guess && g.set.reveal && fresh.length && !checkEnd(g, now, true)) {
    g.phase = 'guess';
    g.guessers = fresh;
    g.guessed = {};
    g.deadline = now + GUESS_SECS * 1000;
    g.botAt = {};
    return;
  }
  if (!checkEnd(g, now)) startRound(g, now, rng);
}

function checkEnd(g, now, dry = false) {
  const nOdd = g.alive.filter((x) => odd(g, x)).length;
  const nCiv = g.alive.length - nOdd;
  let win = null;
  if (nOdd === 0) win = 'civ';
  else if (nOdd >= nCiv || g.alive.length <= 3 || g.round > g.ids.length + 3) win = 'odd';
  if (!win) return false;
  if (!dry) finish(g, win, null);
  return true;
}

function finish(g, win, thief) {
  const pts = {};
  const winners = [];
  const losers = [];
  for (const pid of g.ids) {
    const mine = odd(g, pid) ? 'odd' : 'civ';
    if (mine === win) {
      winners.push(pid);
      pts[pid] = mine === 'civ' ? (isAlive(g, pid) ? 3 : 2) : 5;
    } else {
      losers.push(pid);
      pts[pid] = 0;
    }
  }
  if (thief) pts[thief] = (pts[thief] || 0) + 3;
  g.phase = 'over';
  g.deadline = 0;
  g.over = { win, thief, winners, losers, pts, civ: g.civ, uw: g.uw, roles: { ...g.roles } };
}

export function act(B, g, pid, m, now, rng) {
  switch (m.a) {
    case 'ready':
      if (g.phase !== 'deal') return 'not-now';
      if (!g.ready.includes(pid)) g.ready.push(pid);
      if (g.ids.every((x) => g.ready.includes(x) || !B.players.find((p) => p.id === x)?.on)) startRound(g, now, rng);
      return null;
    case 'clue': {
      if (g.phase !== 'speak' && g.phase !== 'pk') return 'not-now';
      if (speaker(g.turns) !== pid) return 'not-your-turn';
      const t = cleanText(m.text, 40);
      if (t) {
        const w = g.roles[pid] === 'civ' ? g.civ : g.roles[pid] === 'uc' ? g.uw : null;
        if (w && [w.zh, w.en].some((x) => norm(x) && norm(t).includes(norm(x)))) return 'says-word';
        g.clues[g.clues.length - 1][pid] = t;
      }
      return advance(B, g, now);
    }
    case 'done':
      if (g.phase !== 'speak' && g.phase !== 'pk') return 'not-now';
      if (speaker(g.turns) !== pid && !(m.host && pid === B.hostId)) return 'not-your-turn';
      return advance(B, g, now);
    case 'vote':
      if (g.phase !== 'vote') return 'not-now';
      {
        const err = cast(g.vote, pid, m.target);
        if (err) return err;
        if (votedAll(B, g)) resolveVote(B, g, now);
      }
      return null;
    case 'point': {
      if (g.phase !== 'point' || pid !== B.hostId) return 'not-now';
      const ids = (Array.isArray(m.ids) ? m.ids : []).filter((x) => isAlive(g, x)).slice(0, slotsFor(g));
      finishVote(B, g, { out: ids, pk: [], counts: Object.fromEntries(ids.map((x) => [x, 1])), votes: {} }, now);
      return null;
    }
    case 'guess': {
      if (g.phase !== 'guess' || !g.guessers.includes(pid) || g.guessed[pid]) return 'not-now';
      const t = cleanText(m.text, 30);
      if (!t) return 'empty';
      const ok = [g.civ.zh, g.civ.en].some((x) => norm(x) === norm(t));
      g.guessed[pid] = { text: t, ok };
      if (ok) { finish(g, 'odd', pid); return null; }
      if (g.guessers.every((x) => g.guessed[x])) { g.deadline = now; }
      return null;
    }
    case 'readyvote': {
      if (g.phase !== 'discuss' && g.phase !== 'pkfree') return 'not-now';
      if (!isAlive(g, pid)) return 'out';
      if (g.readyVote.includes(pid)) g.readyVote = g.readyVote.filter((x) => x !== pid);
      else g.readyVote.push(pid);
      const live = g.alive.filter((x) => B.players.find((p) => p.id === x && (p.on || p.bot)));
      if (g.readyVote.filter((x) => live.includes(x)).length * 2 > live.length) toVote(B, g, now);
      return null;
    }
    case 'extend':
      if (pid !== B.hostId || (g.phase !== 'discuss' && g.phase !== 'pkfree')) return 'not-now';
      g.deadline = Math.max(g.deadline, now) + 60000;
      return null;
    case 'next':
      if (pid !== B.hostId) return 'not-now';
      if (g.phase === 'discuss' || g.phase === 'pkfree') { toVote(B, g, now); return null; }
      if (g.phase === 'reveal' || g.phase === 'pkintro' || g.phase === 'deal') { g.deadline = now; return null; }
      if (g.phase === 'vote') { resolveVote(B, g, now); return null; }
      return 'not-now';
    default:
      return 'unknown';
  }
}

const votedAll = (B, g) => g.vote.voters.every((x) => g.vote.votes[x] || !B.players.find((p) => p.id === x && (p.on || p.bot)));

function advance(B, g, now) {
  if (nextSpeaker(g.turns, now)) toVote(B, g, now);
  return null;
}

export const hurryKey = (B, g) => (g.phase === 'vote' && !g.deadline && g.vote ? `vote:${g.clues.length}:${g.vote.cands.join(',')}` : null);
export function hurry(B, g, now, ms) {
  if (!hurryKey(B, g)) return 'not-now';
  g.vote.hurried = true;
  g.deadline = now + ms;
  return null;
}

export function tick(B, g, now, rng) {
  if (g.phase === 'vote' && !g.deadline && g.vote && votedAll(B, g)) { resolveVote(B, g, now); return true; }
  if (g.phase === 'speak' || g.phase === 'pk') {
    if (!g.turns || speaker(g.turns) == null) { toVote(B, g, now); return true; }
    if (g.turns.deadline && now >= g.turns.deadline) { advance(B, g, now); return true; }
    const sp = speaker(g.turns);
    if (sp && !B.players.find((p) => p.id === sp)?.on && !B.players.find((p) => p.id === sp)?.bot && now >= g.turns.deadline - (g.turns.secs - 4) * 1000) { advance(B, g, now); return true; }
    return false;
  }
  if (!g.deadline || now < g.deadline) return false;
  if (g.phase === 'deal') { startRound(g, now, rng); return true; }
  if (g.phase === 'discuss' || g.phase === 'pkfree') { toVote(B, g, now); return true; }
  if (g.phase === 'vote' && (g.set.voteSecs || g.vote.hurried)) { resolveVote(B, g, now); return true; }
  if (g.phase === 'vote' && votedAll(B, g)) { resolveVote(B, g, now); return true; }
  if (g.phase === 'pkintro') {
    g.pk.ids = g.pk.ids.filter((x) => isAlive(g, x));
    if (!g.pk.ids.length) { finishVote(B, g, { out: [], pk: [], counts: {}, votes: {} }, now); return true; }
    if (g.set.style === 'free') {
      g.phase = 'pkfree';
      g.readyVote = [];
      g.deadline = now + PKFREE_MS;
      g.botAt = {};
      return true;
    }
    g.phase = 'pk';
    g.clues.push({ pk: true });
    g.turns = makeTurns(g.pk.ids, g.set.speakSecs, now);
    g.deadline = 0;
    g.botAt = {};
    return true;
  }
  if (g.phase === 'reveal') { afterReveal(B, g, now, rng); return true; }
  if (g.phase === 'guess') { if (!checkEnd(g, now)) startRound(g, now, rng); return true; }
  return false;
}

const BOT_LINES = [
  { zh: '这个东西很常见', en: 'You see it all the time' },
  { zh: '我小时候常常接触', en: 'I grew up with it' },
  { zh: '大马人应该都知道', en: 'Every Malaysian knows it' },
  { zh: '有时候会想起它', en: 'It crosses my mind sometimes' },
  { zh: '跟朋友一起更好', en: 'Better with friends' },
  { zh: '颜色挺特别的', en: 'The colour is quite special' },
  { zh: '我昨天才见过', en: 'I saw one just yesterday' },
  { zh: '价钱不算贵', en: 'Not that expensive' },
];

export function bot(B, g, now, rng) {
  let changed = false;
  const isBot = (x) => B.players.find((p) => p.id === x)?.bot;
  const due = (key, x, lo, hi) => {
    const k = `${key}:${g.round}:${x}`;
    if (!g.botAt[k]) g.botAt[k] = now + lo + rng() * (hi - lo);
    return now >= g.botAt[k];
  };
  if (g.phase === 'deal') {
    for (const x of g.ids) if (isBot(x) && !g.ready.includes(x) && due('rd', x, 600, 2500)) { act(B, g, x, { a: 'ready' }, now, rng); changed = true; if (g.phase !== 'deal') break; }
  } else if (g.phase === 'discuss' || g.phase === 'pkfree') {
    for (const x of g.alive) if (isBot(x) && !g.readyVote.includes(x) && due('rv' + g.phase, x, 4000, 15000)) { act(B, g, x, { a: 'readyvote' }, now, rng); changed = true; if (g.phase !== 'discuss' && g.phase !== 'pkfree') break; }
  } else if (g.phase === 'speak' || g.phase === 'pk') {
    const sp = speaker(g.turns);
    if (sp && isBot(sp) && due('sp' + g.turns.i + g.phase, sp, 1500, 3500)) {
      const line = pick(BOT_LINES, rng);
      act(B, g, sp, { a: 'clue', text: B.lang === 'en' ? line.en : line.zh }, now, rng);
      changed = true;
    }
  } else if (g.phase === 'vote') {
    for (const x of g.vote.voters) {
      if (!isBot(x) || g.vote.votes[x] || !due('v' + (g.pk ? 'p' : ''), x, 1200, 6000)) continue;
      const pool = g.vote.cands.filter((c) => c !== x);
      if (!pool.length) continue;
      const heat = (c) => rng() + (g.roles[x] === 'civ' && odd(g, c) && isBot(c) ? 0.2 : 0) + Object.values(g.vote.votes).filter((t) => t === c).length * 0.25;
      const t = pool.map((c) => [c, heat(c)]).sort((a, b) => b[1] - a[1])[0][0];
      act(B, g, x, { a: 'vote', target: t }, now, rng);
      changed = true;
      if (g.phase !== 'vote') break;
    }
  } else if (g.phase === 'guess') {
    for (const x of g.guessers) {
      if (!isBot(x) || g.guessed[x] || !due('g', x, 2000, 5000)) continue;
      const t = rng() < 0.25 ? g.civ.zh : g.uw.zh;
      act(B, g, x, { a: 'guess', text: t }, now, rng);
      changed = true;
      if (g.phase !== 'guess') break;
    }
  }
  return changed;
}

export function leave(B, g, pid, now) {
  g.ids = g.ids.filter((x) => x !== pid);
  if (!isAlive(g, pid) || g.phase === 'over') return;
  g.alive = g.alive.filter((x) => x !== pid);
  g.out.push({ id: pid, round: g.round, role: g.roles[pid], left: true });
  if (g.turns && dropFromTurns(g.turns, pid, now) && speaker(g.turns) == null) toVote(B, g, now);
  if (g.vote) {
    dropVoter(g.vote, pid);
    if (g.vote.cands.length < 1 || (g.vote.voters.length && allVoted(g.vote))) resolveVote(B, g, now);
  }
  if (g.pk) g.pk.ids = g.pk.ids.filter((x) => x !== pid);
  if (g.phase === 'guess') { g.guessers = g.guessers.filter((x) => x !== pid); if (g.guessers.every((x) => g.guessed[x])) g.deadline = now; }
  if (g.phase !== 'deal') checkEnd(g, now);
}

export function pub(B, g) {
  const over = g.phase === 'over';
  const showRole = (o) => (over || g.set.reveal ? o.role : null);
  return {
    phase: g.phase,
    set: g.set,
    deadline: g.turns ? g.turns.deadline : g.deadline,
    round: g.round,
    alive: g.alive,
    ready: g.phase === 'deal' ? g.ready : undefined,
    readyVote: g.phase === 'discuss' || g.phase === 'pkfree' ? g.readyVote : undefined,
    nUc: g.nUc,
    nBlank: g.nBlank,
    turn: g.turns ? { order: g.turns.order, i: g.turns.i, secs: g.turns.secs } : null,
    clues: g.clues.slice(-4),
    vote: g.vote ? { voters: g.vote.voters, cands: g.vote.cands, voted: Object.keys(g.vote.votes), secs: g.vote.secs } : null,
    pk: g.pk,
    last: g.phase === 'reveal' || g.phase === 'pkintro' || g.phase === 'guess' || over ? g.last : null,
    out: g.out.map((o) => ({ id: o.id, round: o.round, left: !!o.left, role: showRole(o) })),
    guessers: g.phase === 'guess' ? g.guessers : [],
    guessed: over ? g.guessed : g.phase === 'guess' ? Object.fromEntries(Object.entries(g.guessed).map(([k, v]) => [k, { ok: v.ok }])) : {},
    slots: slotsFor(g),
  };
}

export function priv(B, g, pid) {
  const r = g.roles[pid];
  if (!r) return { playing: false };
  const word = r === 'civ' ? g.civ : r === 'uc' ? g.uw : null;
  return { playing: true, word, blank: r === 'blank', ready: g.ready.includes(pid), vote: g.vote ? g.vote.votes[pid] || null : null };
}
