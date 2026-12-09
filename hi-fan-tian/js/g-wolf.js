import { shuffle, pick, clampInt, secsOrOff, makeTurns, speaker, nextSpeaker, dropFromTurns, makeVote, cast, allVoted, dropVoter, tally, MAX_PLAYERS } from './core.js';

export const id = 'wolf';
export const min = 6;
export const max = MAX_PLAYERS;
const DEAL_MS = 15000;
const DAWN_MS = 7000;
export const ROLES = ['wolf', 'vill', 'seer', 'witch', 'hunter', 'guard', 'idiot'];
export const GODS = ['seer', 'witch', 'hunter', 'guard', 'idiot'];

export function defaults() {
  return { judge: false, wolves: 0, witch: true, hunter: true, guard: true, idiot: true, sheriff: false, win: 'side', speakSecs: 45, voteSecs: 0, nightSecs: 15, phoneVote: false };
}

export function settle(s) {
  return {
    judge: !!s.judge,
    wolves: clampInt(s.wolves, 0, 14, 0),
    witch: !!s.witch,
    hunter: !!s.hunter,
    guard: !!s.guard,
    idiot: !!s.idiot,
    sheriff: !!s.sheriff,
    win: s.win === 'all' ? 'all' : 'side',
    speakSecs: clampInt(s.speakSecs, 15, 180, 45),
    voteSecs: secsOrOff(s.voteSecs, 15, 90, 0),
    nightSecs: clampInt(s.nightSecs, 10, 60, 15),
    phoneVote: !!s.phoneVote,
  };
}

export const hostJudge = (set) => !!set.judge;
export const autoWolves = (n) => (n <= 7 ? 2 : n <= 11 ? 3 : n <= 15 ? 4 : Math.round(n * 0.3));
export const sideAllowed = (n) => n >= 9 && n <= 18;
export function lineup(n, set) {
  const wolves = Math.max(1, Math.min(set.wolves || autoWolves(n), Math.floor((n - 1) / 2)));
  const gods = ['seer'];
  if (set.witch && n >= 7) gods.push('witch');
  if (set.hunter && n >= 8) gods.push('hunter');
  if (set.idiot && n >= 12) gods.push('idiot');
  if (set.guard && n >= 14) gods.push('guard');
  while (wolves + gods.length >= n) gods.pop();
  const roles = [...Array(wolves).fill('wolf'), ...gods];
  while (roles.length < n) roles.push('vill');
  return roles;
}

export function start(B, set, ids, now, rng) {
  const deck = shuffle(lineup(ids.length, set), rng);
  const roles = {};
  shuffle([...ids], rng).forEach((pid, i) => { roles[pid] = deck[i]; });
  const present = [...new Set(deck)];
  return {
    set,
    ids: [...ids],
    seats: [...ids],
    n0: ids.length,
    judge: set.judge ? B.hostId : null,
    phys: B.mode === 'offline',
    point: null,
    roles,
    present,
    alive: [...ids],
    phase: 'deal',
    deadline: now + DEAL_MS,
    ready: [],
    day: 0,
    night: null,
    potions: { save: true, poison: true },
    guardLast: null,
    checks: {},
    idiotShown: false,
    sheriff: null,
    deaths: [],
    lastDeaths: [],
    queue: [],
    turns: null,
    vote: null,
    pk: null,
    lastVote: null,
    shooter: null,
    badgeFrom: null,
    enlist: null,
    log: [],
    over: null,
    botAt: {},
  };
}

const isAlive = (g, x) => g.alive.includes(x);
const roleOf = (g, x) => g.roles[x];
const aliveRole = (g, r) => g.alive.filter((x) => g.roles[x] === r);
const isBot = (B, x) => B.players.find((p) => p.id === x)?.bot;
const isOn = (B, x) => { const p = B.players.find((q) => q.id === x); return !!(p && (p.on || p.bot)); };
const kills = (g) => (g.alive.length >= 36 ? 3 : g.alive.length >= 24 ? 2 : 1);
const FREE = 86400;
const sec = (g, v) => (g.phys ? FREE : v);
const speakFor = (g) => sec(g, Math.min(g.set.speakSecs, g.alive.length > 24 ? 25 : g.alive.length > 16 ? 35 : g.set.speakSecs));
const waves = (g) => g.phys && !g.judge;
const pointVote = (g) => g.phys && !g.set.phoneVote;
const NIGHT_STEPS = ['guard', 'wolf', 'witch', 'seer'];

function log(g, e) {
  g.log.push(e);
  if (g.log.length > 80) g.log.shift();
}

function startNight(g, now) {
  g.day++;
  g.night = { guard: null, picks: {}, victims: [], save: null, poison: null, seer: null };
  g.turns = null;
  g.vote = null;
  g.pk = null;
  g.lastVote = null;
  g.step = -1;
  nextStep(g, now);
}

function nextStep(g, now) {
  if (waves(g)) {
    g.step++;
    g.botAt = {};
    if (g.step === 0) { g.phase = 'n-all'; g.night.done = []; g.night.t0 = now; g.deadline = now + g.set.nightSecs * 2000; return; }
    if (g.step === 1 && g.present.includes('witch')) { computeVictims(g); g.phase = 'n-witch'; g.night.done = []; g.night.t0 = now; g.deadline = now + g.set.nightSecs * 1000; return; }
    resolveNight(g, now);
    return;
  }
  while (++g.step < NIGHT_STEPS.length) {
    const r = NIGHT_STEPS[g.step];
    if (!g.present.includes(r)) continue;
    g.phase = 'n-' + r;
    const actors = aliveRole(g, r);
    if (r === 'witch' && actors.length) computeVictims(g);
    g.deadline = g.phys && g.judge ? 0 : now + g.set.nightSecs * 1000;
    g.botAt = {};
    return;
  }
  resolveNight(g, now);
}

function computeVictims(g) {
  const count = {};
  for (const t of Object.values(g.night.picks)) if (t && isAlive(g, t)) count[t] = (count[t] || 0) + 1;
  const ranked = Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  g.night.victims = ranked.slice(0, kills(g)).map((r) => r[0]);
}

function resolveNight(g, now) {
  if (!g.night.victims.length) computeVictims(g);
  const dead = new Set();
  for (const v of g.night.victims) {
    const guarded = g.night.guard === v;
    const saved = g.night.save === v;
    if (guarded !== saved) continue;
    if (guarded && saved) dead.add(v);
    else if (!guarded && !saved) dead.add(v);
  }
  if (g.night.poison) dead.add(g.night.poison);
  g.guardLast = g.night.guard;
  const list = [...dead].filter((x) => isAlive(g, x)).sort((a, b) => g.seats.indexOf(a) - g.seats.indexOf(b));
  g.lastDeaths = list.map((x) => ({ id: x, how: x === g.night.poison && !g.night.victims.includes(x) ? 'poison' : 'night' }));
  if (g.set.sheriff && g.day === 1) {
    g.pendingDawn = list;
    startSheriff(g, now);
    return;
  }
  dawn(g, list, now);
}

function dawn(g, list, now) {
  for (const x of list) kill(g, x, 'night');
  log(g, { k: 'dawn', day: g.day, dead: list });
  g.phase = 'dawn';
  g.deadline = now + DAWN_MS;
  g.queue = [];
  const poisoned = g.night?.poison;
  for (const x of list) {
    if (roleOf(g, x) === 'hunter' && x !== poisoned) g.queue.push({ k: 'shoot', id: x });
    if (g.sheriff === x) g.queue.push({ k: 'badge', id: x });
  }
  if (g.day === 1 && list.length) g.queue.push({ k: 'last', ids: list });
  g.queue.push({ k: 'speak' });
}

function kill(g, x, how) {
  if (!isAlive(g, x)) return;
  g.alive = g.alive.filter((y) => y !== x);
  g.deaths.push({ id: x, day: g.day, how });
}

function startSheriff(g, now) {
  g.phase = 'enlist';
  g.enlist = { cands: [], quit: [] };
  g.deadline = now + 15000;
  g.botAt = {};
}

function winCheck(g) {
  const w = aliveRole(g, 'wolf').length;
  const good = g.alive.length - w;
  const vill = aliveRole(g, 'vill').length;
  const gods = g.alive.filter((x) => GODS.includes(roleOf(g, x))).length;
  const hadGods = g.ids.some((x) => GODS.includes(roleOf(g, x)));
  const hadVill = g.ids.some((x) => roleOf(g, x) === 'vill');
  if (w === 0) return 'good';
  if (good === 0 || w >= good) return 'wolf';
  if (g.set.win === 'side' && sideAllowed(g.n0) && ((hadVill && vill === 0) || (hadGods && gods === 0))) return 'wolf';
  return null;
}

function finish(g, win) {
  const winners = g.ids.filter((x) => (roleOf(g, x) === 'wolf') === (win === 'wolf'));
  const losers = g.ids.filter((x) => !winners.includes(x));
  const pts = {};
  for (const x of g.ids) pts[x] = winners.includes(x) ? (isAlive(g, x) ? 5 : 4) : 0;
  g.phase = 'over';
  g.deadline = 0;
  g.turns = null;
  g.vote = null;
  g.over = { win, winners, losers, pts, roles: { ...g.roles }, deaths: g.deaths };
}

function runQueue(g, now) {
  const win = winCheck(g);
  if (win) { finish(g, win); return; }
  const q = g.queue.shift();
  g.botAt = {};
  if (!q) { startNight(g, now); return; }
  if (q.k === 'shoot') {
    g.phase = 'shoot';
    g.shooter = q.id;
    g.deadline = now + 20000;
    return;
  }
  if (q.k === 'badge') {
    if (g.sheriff !== q.id) { runQueue(g, now); return; }
    g.phase = 'badge';
    g.badgeFrom = q.id;
    g.deadline = now + 15000;
    return;
  }
  if (q.k === 'last') {
    const ids = q.ids.filter((x) => g.ids.includes(x));
    if (!ids.length) { runQueue(g, now); return; }
    g.phase = 'last';
    g.turns = makeTurns(ids, sec(g, Math.min(60, g.set.speakSecs)), now);
    return;
  }
  if (q.k === 'speak') {
    const seats = g.seats.filter((x) => isAlive(g, x));
    const startAt = g.sheriff && isAlive(g, g.sheriff) ? (seats.indexOf(g.sheriff) + 1) % seats.length : (g.day - 1) % seats.length;
    let order = [...seats.slice(startAt), ...seats.slice(0, startAt)];
    if (g.sheriff && isAlive(g, g.sheriff)) order = [...order.filter((x) => x !== g.sheriff), g.sheriff];
    g.phase = 'speak';
    g.turns = makeTurns(order, speakFor(g), now);
    return;
  }
  if (q.k === 'vote') { startVote(g, now, null); return; }
}

function voterList(g, cands) {
  return g.alive.filter((x) => !(g.idiotShown && roleOf(g, x) === 'idiot') && !(cands && cands.includes(x)));
}

function startVote(g, now, pkIds) {
  g.turns = null;
  const cands = pkIds || g.alive;
  const voters = voterList(g, pkIds);
  const weight = g.sheriff && isAlive(g, g.sheriff) ? { [g.sheriff]: 1.5 } : {};
  if (pointVote(g)) { g.phase = 'point'; g.vote = null; g.point = { cands, pk: !!pkIds }; g.deadline = 0; return; }
  g.phase = 'vote';
  g.vote = makeVote({ voters, cands, secs: g.set.voteSecs, now, weight });
  g.deadline = g.vote.deadline;
  if (!voters.length) resolveVote(g, now);
}

function resolveVote(g, now, r0) {
  const r = r0 || tally(g.vote, 1);
  const votes = r0 ? {} : { ...g.vote.votes };
  g.point = null;
  g.lastVote = { votes, counts: r.counts, out: r.out, pk: r.pk, pkRound: !!g.pk };
  g.vote = null;
  if (r.pk.length && !g.pk) {
    g.pk = r.pk;
    g.phase = 'pk';
    g.turns = makeTurns(r.pk, sec(g, Math.min(60, g.set.speakSecs)), now);
    return;
  }
  g.pk = null;
  const out = r.out[0];
  g.phase = 'verdict';
  g.deadline = now + 6000;
  g.queue = [];
  if (!out) { log(g, { k: 'novote', day: g.day }); return; }
  if (roleOf(g, out) === 'idiot' && !g.idiotShown) {
    g.idiotShown = true;
    g.lastVote.idiot = out;
    if (g.sheriff === out) g.sheriff = null;
    log(g, { k: 'idiot', id: out });
    return;
  }
  kill(g, out, 'vote');
  log(g, { k: 'voted', id: out, day: g.day });
  if (roleOf(g, out) === 'hunter') g.queue.push({ k: 'shoot', id: out });
  if (g.sheriff === out) g.queue.push({ k: 'badge', id: out });
  g.queue.push({ k: 'last', ids: [out] });
}

function endSpeak(g, now) {
  if (g.phase === 'last') { g.turns = null; runQueue(g, now); return; }
  if (g.phase === 'speak') { startVote(g, now, null); return; }
  if (g.phase === 'pk') { startVote(g, now, g.pk); return; }
  if (g.phase === 's-speak') { sheriffVote(g, now); return; }
  if (g.phase === 's-pk') { sheriffVote(g, now); }
}

function sheriffVote(g, now) {
  g.turns = null;
  const cands = (g.enlist.pk || g.enlist.cands).filter((x) => !g.enlist.quit.includes(x));
  if (!cands.length) { closeSheriff(g, null, now); return; }
  if (cands.length === 1) { closeSheriff(g, cands[0], now); return; }
  const voters = g.alive.filter((x) => !g.enlist.cands.includes(x));
  if (!voters.length) { closeSheriff(g, null, now); return; }
  if (pointVote(g)) { g.phase = 's-point'; g.vote = null; g.point = { cands, sheriff: true }; g.deadline = 0; return; }
  g.phase = 's-vote';
  g.vote = makeVote({ voters, cands, secs: g.set.voteSecs, now });
  g.deadline = g.vote.deadline;
}

function resolveSheriff(g, now, r0) {
  const r = r0 || tally(g.vote, 1);
  g.lastVote = { votes: r0 ? {} : { ...g.vote.votes }, counts: r.counts, out: r.out, pk: r.pk, sheriff: true };
  g.point = null;
  g.vote = null;
  if (r.pk.length && !g.enlist.pk) {
    g.enlist.pk = r.pk;
    g.phase = 's-pk';
    g.turns = makeTurns(r.pk, sec(g, Math.min(60, g.set.speakSecs)), now);
    return;
  }
  closeSheriff(g, r.out[0] || null, now);
}

function closeSheriff(g, who, now) {
  g.sheriff = who;
  log(g, { k: 'sheriff', id: who });
  g.enlist = null;
  const list = g.pendingDawn || [];
  g.pendingDawn = null;
  dawn(g, list, now);
}

export function act(B, g, pid, m, now, rng) {
  const a = m.a;
  if (a === 'next' && pid === B.hostId) {
    if (['deal', 'dawn', 'verdict'].includes(g.phase)) { g.deadline = now; return null; }
    if (g.judge && g.phase.startsWith('n-')) { if (g.phase === 'n-wolf') computeVictims(g); nextStep(g, now); return null; }
    if (g.judge && ['enlist', 'vote', 's-vote', 'shoot', 'badge'].includes(g.phase)) { g.deadline = now; return null; }
    if (g.turns) { if (nextSpeaker(g.turns, now)) endSpeak(g, now); return null; }
    return 'not-now';
  }
  if (a === 'point') {
    if (pid !== B.hostId || (g.phase !== 'point' && g.phase !== 's-point')) return 'not-now';
    const ids = [...new Set(Array.isArray(m.ids) ? m.ids : [])].filter((x) => g.point.cands.includes(x));
    const r = { counts: {}, out: ids.length === 1 ? [ids[0]] : [], pk: ids.length > 1 ? ids : [] };
    if (g.phase === 'point') resolveVote(g, now, r); else resolveSheriff(g, now, r);
    return null;
  }
  if (a === 'ready') {
    if (g.phase !== 'deal') return 'not-now';
    if (!g.ready.includes(pid)) g.ready.push(pid);
    if (g.ids.every((x) => g.ready.includes(x) || !isOn(B, x))) startNight(g, now);
    return null;
  }
  if (a === 'explode') {
    const day = ['speak', 'pk', 'vote', 'point', 'enlist', 's-speak', 's-pk', 's-vote', 's-point', 'last'].includes(g.phase);
    if (!day || roleOf(g, pid) !== 'wolf' || !isAlive(g, pid)) return 'not-now';
    kill(g, pid, 'explode');
    log(g, { k: 'explode', id: pid, day: g.day });
    if (g.sheriff === pid) g.sheriff = null;
    if (g.enlist) { g.enlist = null; g.pendingDawn && dawn(g, g.pendingDawn, now); g.pendingDawn = null; }
    g.turns = null;
    g.vote = null;
    g.point = null;
    g.pk = null;
    g.queue = [];
    const win = winCheck(g);
    if (win) { finish(g, win); return null; }
    g.phase = 'boom';
    g.lastVote = null;
    g.exploded = pid;
    g.deadline = now + 5000;
    return null;
  }
  if (a === 'done') {
    if (!g.turns || speaker(g.turns) !== pid) return 'not-your-turn';
    if (nextSpeaker(g.turns, now)) endSpeak(g, now);
    return null;
  }
  if (a === 'vote') {
    if (g.phase !== 'vote' && g.phase !== 's-vote') return 'not-now';
    const err = cast(g.vote, pid, m.target);
    if (err) return err;
    if (allVoted(g.vote)) (g.phase === 'vote' ? resolveVote : resolveSheriff)(g, now);
    return null;
  }
  if (a === 'enlist') {
    if (g.phase !== 'enlist' || !isAlive(g, pid) && !(g.pendingDawn || []).includes(pid)) return 'not-now';
    if (m.on) { if (!g.enlist.cands.includes(pid)) g.enlist.cands.push(pid); }
    else g.enlist.cands = g.enlist.cands.filter((x) => x !== pid);
    return null;
  }
  if (a === 'quit') {
    if (!['s-speak', 's-pk'].includes(g.phase) || !g.enlist.cands.includes(pid)) return 'not-now';
    if (!g.enlist.quit.includes(pid)) g.enlist.quit.push(pid);
    return null;
  }
  if (a === 'shoot') {
    if (g.phase !== 'shoot' || pid !== g.shooter) return 'not-now';
    const t = m.target;
    if (t && (!isAlive(g, t) || t === pid)) return 'bad-target';
    g.shot = t || null;
    if (t) { kill(g, t, 'shot'); log(g, { k: 'shot', by: pid, id: t }); if (g.sheriff === t) g.queue.unshift({ k: 'badge', id: t }); }
    else log(g, { k: 'noshot', by: pid });
    g.shooter = null;
    runQueue(g, now);
    return null;
  }
  if (a === 'badge') {
    if (g.phase !== 'badge' || pid !== g.badgeFrom) return 'not-now';
    const t = m.target;
    if (t && (!isAlive(g, t) || t === pid)) return 'bad-target';
    g.sheriff = t || null;
    log(g, { k: 'badge', from: pid, id: g.sheriff });
    g.badgeFrom = null;
    runQueue(g, now);
    return null;
  }
  if (!g.phase.startsWith('n-')) return 'unknown';
  const r = g.phase.slice(2);
  const byJudge = g.phys && g.judge && pid === g.judge && m.as;
  if (g.phys && g.judge && !byJudge) return 'not-now';
  const role = byJudge ? m.as : roleOf(g, pid);
  if (!byJudge && !isAlive(g, pid)) return 'not-now';
  const wave = waves(g);
  const done = () => { if (wave) markDone(B, g, pid, now, rng); return null; };
  if (a === 'decoy') { if (!wave || g.night.done.includes(pid)) return 'not-now'; return done(); }
  if (!(r === 'all' ? ['wolf', 'seer', 'guard'] : [r]).includes(role)) return 'not-now';
  if (wave && g.night.done.includes(pid)) return 'not-now';
  const t = m.target || null;
  if (t && !isAlive(g, t)) return 'bad-target';
  if (role === 'guard' && a === 'guard') {
    if (t && t === g.guardLast) return 'same-guard';
    if (g.night.guardDone && !byJudge) return 'not-now';
    g.night.guard = t;
    g.night.guardDone = true;
    return done();
  }
  if (role === 'wolf' && a === 'kill') {
    if (byJudge) { g.night.picks = t ? { judge: t } : {}; computeVictims(g); return null; }
    g.night.picks[pid] = t;
    if (wave) { if (m.lock) return done(); return null; }
    const wolves = aliveRole(g, 'wolf');
    if (wolves.every((x) => x in g.night.picks || !isOn(B, x))) {
      const ts = wolves.map((x) => g.night.picks[x]).filter(Boolean);
      if (m.lock || new Set(ts).size <= kills(g)) { computeVictims(g); nextStep(g, now); }
    }
    return null;
  }
  if (role === 'witch' && a === 'witch') {
    if (g.night.witchDone && !byJudge) return 'not-now';
    const self = byJudge ? aliveRole(g, 'witch')[0] : pid;
    if (m.use === 'save') {
      if (!g.potions.save || !g.night.victims.includes(t) || t === self) return 'bad';
      g.potions.save = false;
      g.night.save = t;
    } else if (m.use === 'poison') {
      if (!g.potions.poison || !t || t === self) return 'bad';
      g.potions.poison = false;
      g.night.poison = t;
    }
    g.night.witchDone = m.use || 'none';
    return done();
  }
  if (role === 'seer' && a === 'check') {
    const self = byJudge ? aliveRole(g, 'seer')[0] : pid;
    if (!t || t === self || g.night.seer) return 'bad';
    g.night.seer = t;
    g.checks[t] = roleOf(g, t) === 'wolf' ? 'wolf' : 'good';
    return done();
  }
  return 'unknown';
}

function markDone(B, g, pid, now, rng) {
  if (!g.night.done.includes(pid)) g.night.done.push(pid);
  const live = g.alive.filter((x) => x === B.hostId || isOn(B, x));
  if (live.every((x) => g.night.done.includes(x))) g.deadline = Math.min(g.deadline, Math.max(now, g.night.t0 + 8000) + 2000 + Math.floor((rng ? rng() : Math.random()) * 2500));
}

const voteKey = (g) => (g.phase === 'vote' || g.phase === 's-vote') && g.vote && !g.deadline;
export const hurryKey = (B, g) => (voteKey(g) ? `${g.phase}:${g.day || 0}:${g.vote.cands.join(',')}` : null);
export function hurry(B, g, now, ms) {
  if (!hurryKey(B, g)) return 'not-now';
  g.deadline = g.vote.deadline = now + ms;
  return null;
}

export function tick(B, g, now, rng) {
  if (voteKey(g) && g.vote.voters.length && g.vote.voters.every((x) => g.vote.votes[x] || !isOn(B, x))) { (g.phase === 'vote' ? resolveVote : resolveSheriff)(g, now); return true; }
  if (g.turns && g.turns.deadline && now >= g.turns.deadline) {
    if (nextSpeaker(g.turns, now)) endSpeak(g, now);
    return true;
  }
  if (g.turns) {
    const sp = speaker(g.turns);
    if (!g.phys && sp && !isOn(B, sp) && now >= g.turns.deadline - (g.turns.secs - 4) * 1000) { if (nextSpeaker(g.turns, now)) endSpeak(g, now); return true; }
    return false;
  }
  if (!g.deadline || now < g.deadline) return false;
  switch (g.phase) {
    case 'deal': startNight(g, now); return true;
    case 'n-guard': case 'n-witch': case 'n-seer': nextStep(g, now); return true;
    case 'n-wolf': case 'n-all': computeVictims(g); nextStep(g, now); return true;
    case 'enlist': {
      g.enlist.cands = g.enlist.cands.filter((x) => isAlive(g, x) || (g.pendingDawn || []).includes(x));
      if (!g.enlist.cands.length) { closeSheriff(g, null, now); return true; }
      g.phase = 's-speak';
      g.turns = makeTurns(g.enlist.cands, sec(g, Math.min(60, g.set.speakSecs)), now);
      return true;
    }
    case 's-vote': resolveSheriff(g, now); return true;
    case 'dawn': runQueue(g, now); return true;
    case 'vote': resolveVote(g, now); return true;
    case 'verdict': runQueue(g, now); return true;
    case 'boom': g.exploded = null; startNight(g, now); return true;
    case 'shoot': g.shooter = null; log(g, { k: 'noshot' }); runQueue(g, now); return true;
    case 'badge': g.sheriff = null; g.badgeFrom = null; log(g, { k: 'badge', id: null }); runQueue(g, now); return true;
    default: return false;
  }
}

export function bot(B, g, now, rng) {
  const due = (k, lo, hi) => {
    const key = `${g.phase}:${g.day}:${k}`;
    if (!g.botAt[key]) g.botAt[key] = now + lo + rng() * (hi - lo);
    return now >= g.botAt[key];
  };
  const others = (x, pool = g.alive) => pool.filter((y) => y !== x);
  let changed = false;
  const run = (x, m) => { if (!act(B, g, x, m, now, rng)) changed = true; };
  if (g.phase === 'deal') {
    for (const x of g.ids) if (isBot(B, x) && !g.ready.includes(x) && due(x, 800, 3000)) { run(x, { a: 'ready' }); if (g.phase !== 'deal') break; }
    return changed;
  }
  if (g.turns) {
    const sp = speaker(g.turns);
    if (sp && isBot(B, sp) && due('sp' + g.turns.i, 1500, 3500)) run(sp, { a: 'done' });
    return changed;
  }
  if (waves(g) && g.phase.startsWith('n-')) {
    const prey = g.alive.filter((y) => roleOf(g, y) !== 'wolf');
    for (const x of g.alive) {
      if (!isBot(B, x) || g.night.done.includes(x) || !due(x, 1500, 6000)) continue;
      const r = roleOf(g, x);
      if (g.phase === 'n-all' && r === 'wolf') { const lead = aliveRole(g, 'wolf').map((w) => g.night.picks[w]).find(Boolean); run(x, { a: 'kill', target: lead && rng() < 0.85 ? lead : pick(prey, rng), lock: true }); }
      else if (g.phase === 'n-all' && r === 'seer') { const fresh = others(x).filter((y) => !g.checks[y]); run(x, { a: 'check', target: pick(fresh.length ? fresh : others(x), rng) }); }
      else if (g.phase === 'n-all' && r === 'guard') run(x, { a: 'guard', target: pick(others(null).filter((y) => y !== g.guardLast), rng) || null });
      else if (g.phase === 'n-witch' && r === 'witch') {
        const v = g.night.victims.find((y) => y !== x);
        if (g.potions.save && v && rng() < (g.day === 1 ? 0.8 : 0.4)) run(x, { a: 'witch', use: 'save', target: v });
        else if (g.potions.poison && g.day > 1 && rng() < 0.25) run(x, { a: 'witch', use: 'poison', target: pick(others(x), rng) });
        else run(x, { a: 'witch', use: 'none' });
      } else run(x, { a: 'decoy' });
    }
    return changed;
  }
  switch (g.phase) {
    case 'point': case 's-point': if (isBot(B, B.hostId) && due('pt', 1500, 4000)) { const c = g.point.cands; const roll = rng(); run(B.hostId, { a: 'point', ids: roll < 0.12 ? [] : roll < 0.22 && c.length > 1 && !g.point.pk ? [c[0], c[1]] : [pick(c, rng)] }); } break;
    case 'n-guard': for (const x of aliveRole(g, 'guard')) if (isBot(B, x) && due(x, 1500, 4000)) run(x, { a: 'guard', target: pick(others(null).filter((y) => y !== g.guardLast), rng) || null }); break;
    case 'n-wolf': {
      const wolves = aliveRole(g, 'wolf');
      const prey = g.alive.filter((y) => roleOf(g, y) !== 'wolf');
      const lead = wolves.map((w) => g.night.picks[w]).find(Boolean);
      for (const x of wolves) if (isBot(B, x) && !(x in g.night.picks) && due(x, 1500, 5000)) { run(x, { a: 'kill', target: lead && rng() < 0.85 ? lead : pick(prey, rng), lock: true }); if (g.phase !== 'n-wolf') break; }
      break;
    }
    case 'n-witch': for (const x of aliveRole(g, 'witch')) {
      if (!isBot(B, x) || !due(x, 1500, 4000)) continue;
      const v = g.night.victims.find((y) => y !== x);
      if (g.potions.save && v && rng() < (g.day === 1 ? 0.8 : 0.4)) run(x, { a: 'witch', use: 'save', target: v });
      else if (g.potions.poison && g.day > 1 && rng() < 0.25) run(x, { a: 'witch', use: 'poison', target: pick(others(x), rng) });
      else run(x, { a: 'witch', use: 'none' });
    } break;
    case 'n-seer': for (const x of aliveRole(g, 'seer')) if (isBot(B, x) && !g.night.seer && due(x, 1500, 4000)) {
      const fresh = others(x).filter((y) => !g.checks[y]);
      run(x, { a: 'check', target: pick(fresh.length ? fresh : others(x), rng) });
    } break;
    case 'enlist': for (const x of g.alive) if (isBot(B, x) && due(x, 1000, 9000) && !g.botAt['e' + x]) { g.botAt['e' + x] = 1; if (rng() < 0.25) run(x, { a: 'enlist', on: true }); } break;
    case 'vote': case 's-vote': for (const x of g.vote.voters) {
      if (!g.vote) break;
      if (!isBot(B, x) || g.vote.votes[x] || !due(x, 1200, 7000)) continue;
      let pool = g.vote.cands.filter((y) => y !== x);
      if (roleOf(g, x) === 'wolf') pool = pool.filter((y) => roleOf(g, y) !== 'wolf').concat(pool.length ? [] : g.vote.cands);
      else if (roleOf(g, x) === 'seer') { const known = pool.filter((y) => g.checks[y] === 'wolf'); if (known.length) pool = known; }
      if (!pool.length) { run(x, { a: 'vote', target: 'x' }); continue; }
      const tally = (y) => Object.values(g.vote.votes).filter((v) => v === y).length;
      const good = roleOf(g, x) !== 'wolf';
      const heat = (y) => rng() + (good && isBot(B, y) && roleOf(g, y) === 'wolf' ? 0.2 : 0) + tally(y) * 0.15;
      run(x, { a: 'vote', target: pool.map((y) => [y, heat(y)]).sort((a, b) => b[1] - a[1])[0][0] });
      if (g.phase !== 'vote' && g.phase !== 's-vote') break;
    } break;
    case 'shoot': if (isBot(B, g.shooter) && due('sh', 1500, 4000)) run(g.shooter, { a: 'shoot', target: rng() < 0.7 ? pick(others(g.shooter), rng) : null }); break;
    case 'badge': if (isBot(B, g.badgeFrom) && due('bd', 1500, 4000)) run(g.badgeFrom, { a: 'badge', target: rng() < 0.7 ? pick(others(g.badgeFrom), rng) : null }); break;
    default: break;
  }
  return changed;
}

export function leave(B, g, pid, now) {
  g.ids = g.ids.filter((x) => x !== pid);
  if (g.phase === 'over') return;
  if (isAlive(g, pid)) kill(g, pid, 'left');
  if (g.sheriff === pid) g.sheriff = null;
  if (g.pk) g.pk = g.pk.filter((x) => x !== pid);
  if (g.point) g.point.cands = g.point.cands.filter((x) => x !== pid);
  if (g.enlist) { g.enlist.cands = g.enlist.cands.filter((x) => x !== pid); if (g.enlist.pk) g.enlist.pk = g.enlist.pk.filter((x) => x !== pid); }
  if (g.pendingDawn) g.pendingDawn = g.pendingDawn.filter((x) => x !== pid);
  g.queue = g.queue.filter((q) => q.id !== pid).map((q) => (q.ids ? { ...q, ids: q.ids.filter((x) => x !== pid) } : q));
  if (g.turns && dropFromTurns(g.turns, pid, now) && speaker(g.turns) == null) endSpeak(g, now);
  if (g.vote) { dropVoter(g.vote, pid); if (g.vote.voters.length && allVoted(g.vote)) (g.phase === 'vote' ? resolveVote : resolveSheriff)(g, now); }
  if (g.shooter === pid) { g.shooter = null; runQueue(g, now); }
  if (g.badgeFrom === pid) { g.badgeFrom = null; runQueue(g, now); }
  const win = winCheck(g);
  if (win && g.phase !== 'deal') finish(g, win);
}

export function pub(B, g) {
  const over = g.phase === 'over';
  return {
    phase: g.phase,
    set: g.set,
    deadline: g.turns ? g.turns.deadline : g.deadline,
    day: g.day,
    seats: g.seats,
    alive: g.alive,
    ready: g.phase === 'deal' ? g.ready : undefined,
    lineup: lineup(g.n0, g.set).reduce((a, r) => { a[r] = (a[r] || 0) + 1; return a; }, {}),
    present: g.present,
    sideOk: sideAllowed(g.n0),
    sheriff: g.sheriff,
    idiot: g.idiotShown ? g.ids.find((x) => g.roles[x] === 'idiot') : null,
    turn: g.turns ? { order: g.turns.order, i: g.turns.i, secs: g.turns.secs } : null,
    vote: g.vote ? { voters: g.vote.voters, cands: g.vote.cands, voted: Object.keys(g.vote.votes), weight: g.vote.weight } : null,
    lastVote: ['verdict', 'pk', 'shoot', 'badge', 'last', 's-pk', 'dawn', 'speak'].includes(g.phase) || over ? g.lastVote : null,
    lastDeaths: g.phase === 'dawn' || g.phase === 'shoot' || g.phase === 'last' || g.phase === 'badge' ? g.deaths.filter((d) => d.day === g.day && d.how === 'night').map((d) => d.id) : [],
    deaths: g.deaths.map((d) => ({ id: d.id, day: d.day, how: d.how === 'poison' ? 'night' : d.how })),
    shooter: g.phase === 'shoot' ? g.shooter : null,
    badgeFrom: g.phase === 'badge' ? g.badgeFrom : null,
    enlist: g.enlist ? { cands: g.enlist.cands, quit: g.enlist.quit, pk: g.enlist.pk || null } : null,
    pk: g.pk,
    log: g.log.slice(-20),
    roles: over ? g.roles : null,
    judge: g.judge,
    phys: !!g.phys,
    point: g.point,
    ndone: g.night && g.night.done && g.phase.startsWith('n-') ? g.night.done.length : null,
    exploded: g.phase === 'boom' ? g.exploded : null,
    kills: kills(g),
  };
}

export function judgeView(B, g) {
  return {
    judge: true,
    roles: g.roles,
    night: g.night ? { guard: g.night.guard, picks: g.night.picks, victims: g.night.victims, save: g.night.save, poison: g.night.poison, seer: g.night.seer } : null,
    potions: g.potions,
    checks: g.checks,
    guardLast: g.guardLast,
  };
}

export function priv(B, g, pid) {
  const r = g.roles[pid];
  if (!r) return { playing: false };
  const out = { playing: true, role: r, alive: isAlive(g, pid), ready: g.ready.includes(pid) };
  if (r === 'wolf') {
    out.pack = g.ids.filter((x) => g.roles[x] === 'wolf');
    if (g.phase === 'n-wolf' || g.phase === 'n-all') out.picks = g.night.picks;
  }
  if (r === 'seer') out.checks = g.checks;
  if (r === 'witch') {
    out.potions = g.potions;
    if (g.phase === 'n-witch' && isAlive(g, pid)) out.victims = g.potions.save ? g.night.victims : [];
  }
  if (r === 'guard') { out.guardLast = g.guardLast; if (g.phase === 'n-guard' || g.phase === 'n-all') out.done = !!g.night.guardDone; }
  if (r === 'witch' && g.phase === 'n-witch') out.done = g.night.witchDone || null;
  if (g.vote) out.vote = g.vote.votes[pid] || null;
  if (g.night && g.night.done && g.phase.startsWith('n-')) out.ndone = g.night.done.includes(pid);
  if ((g.phase === 'n-seer' || g.phase === 'n-all') && r === 'seer' && g.night.seer) out.lastCheck = { id: g.night.seer, res: g.checks[g.night.seer] };
  return out;
}
