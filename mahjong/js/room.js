import { RS } from './hand.js';
import * as R from './rules.js';
import { botDiscardTurn, botClaim } from './bots.js';
import { newRush, addRushPlayer, rushTick, rushBot, rushPublic, rushPrivate, rushTake, rushPass, rushDiscard, rushWin } from './rush.js';
import { HURRY_MS } from '../../shared/hurry.js';

export const MAX_PLAYERS = 40;
export const DEFAULTS = { mode: 'classic', rs: 'my4', minFan: 3, cap: 10, claimSecs: 4, turnSecs: 0, length: 'rounds', rounds: 1, minutes: 30, fill3: 'three', play: 'online', beatSecs: 6, rushRounds: 5 };
export const CAPS = [0, 5, 8, 10, 13];

export function newRoom(hostId) {
  return { phase: 'lobby', hostId, players: [], settings: { ...DEFAULTS }, tables: [], rush: null, endsAt: 0, startedAt: 0, game: 0, prefs: {}, botAt: {}, winners: [] };
}

export const seated = (S) => S.players.filter((p) => !p.spectator && !p.fill);

export function addPlayer(S, p) {
  let ex = S.players.find((x) => x.id === p.id);
  if (ex) { Object.assign(ex, { name: p.name, emoji: p.emoji, color: p.color, on: true }); if (p.where) ex.where = p.where; return ex; }
  const spectator = S.phase !== 'lobby' || seated(S).length >= MAX_PLAYERS;
  ex = { id: p.id, name: p.name, emoji: p.emoji, color: p.color, bot: !!p.bot, fill: !!p.fill, on: true, spectator, where: p.where || 'here' };
  S.players.push(ex);
  if (spectator && S.phase !== 'lobby' && S.mode === 'rush' && S.rush && !p.fill) {
    ex.spectator = false;
    addRushPlayer(S.rush, p.id);
  }
  return ex;
}

export function removePlayer(S, id) {
  const i = S.players.findIndex((x) => x.id === id);
  if (i < 0) return;
  if (S.phase === 'lobby') S.players.splice(i, 1);
  else S.players[i].on = false;
}

export function setConnected(S, id, on) {
  const p = S.players.find((x) => x.id === id);
  if (p) p.on = on;
}

export function planTables(n, fill3) {
  if (n <= 0) return [];
  if (n <= 4) return [n];
  if (fill3 === 'bot') {
    const out = [];
    let left = n;
    while (left > 0) { out.push(Math.min(4, left)); left -= 4; }
    return out;
  }
  if (n === 5) return [3, 2];
  const k3 = (4 - (n % 4)) % 4;
  const k4 = (n - 3 * k3) / 4;
  return [...Array(k4).fill(4), ...Array(k3).fill(3)];
}

export function tableSizes(n, fill3) {
  return planTables(n, fill3).map((k) => (k < 3 || (fill3 === 'bot' && k < 4) ? 4 : k));
}

const BOT_EMOJI = ['🤖', '👾', '🦾', '🛰️', '🧠', '⚙️'];
const BOT_COLORS = ['#ffb020', '#39d98a', '#4cc9ff', '#ff5ea8', '#b18cff', '#ff7a45'];
export function makeBot(S, fill, rng = Math.random) {
  const n = S.players.filter((p) => p.bot).length + 1;
  return addPlayer(S, { id: 'bot' + Math.floor(rng() * 1e9).toString(36), name: 'Bot ' + n, emoji: BOT_EMOJI[n % BOT_EMOJI.length], color: BOT_COLORS[n % BOT_COLORS.length], bot: true, fill });
}

export function startGame(S, rng, now) {
  const people = seated(S);
  if (S.settings.mode === 'rush' ? people.length < 2 : people.length < 1) return 'need-more';
  const st = S.settings;
  S.mode = st.mode;
  S.game++;
  S.phase = 'play';
  S.startedAt = now;
  S.winners = [];
  S.tables = [];
  S.rush = null;
  S.endsAt = st.mode === 'classic' && st.length === 'timer' ? now + st.minutes * 60000 : 0;
  if (st.mode === 'rush') {
    S.rush = newRush(people.map((p) => p.id), { rounds: st.rushRounds, beatMs: st.beatSecs * 1000 }, rng, now);
    return null;
  }
  const order = people.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const sizes = planTables(order.length, st.fill3);
  let at = 0;
  sizes.forEach((k, ti) => {
    const seats = order.slice(at, at + k);
    at += k;
    const want = k < 3 || (st.fill3 === 'bot' && k < 4) ? 4 : k;
    while (seats.length < want) seats.push(makeBot(S, true, rng).id);
    const T = R.newTable(ti, st.rs, seats, { minFan: st.minFan, cap: st.cap, claimMs: st.claimSecs * 1000, turnMs: st.turnSecs * 1000, rounds: st.length === 'rounds' ? st.rounds : 99, maxHands: st.length === 'rounds' ? st.rounds * want * 3 : 400 });
    T.endAt = S.endsAt;
    seats.forEach((pid, s) => { T.auto[s] = S.prefs[pid] || null; });
    R.startHand(T, rng, now);
    S.tables.push(T);
  });
  return null;
}

export function backToLobby(S) {
  S.phase = 'lobby';
  S.tables = [];
  S.rush = null;
  S.players = S.players.filter((p) => !p.fill && (p.on || p.bot));
  for (const p of S.players) p.spectator = false;
  const people = S.players;
  if (people.length > MAX_PLAYERS) people.slice(MAX_PLAYERS).forEach((p) => { p.spectator = true; });
}

export const hurry = (T, now) => R.hurry(T, now, HURRY_MS);

export function tableOf(S, pid) {
  for (const T of S.tables) { const s = T.seats.indexOf(pid); if (s >= 0) return [T, s]; }
  return [null, -1];
}

const P = (S, id) => S.players.find((p) => p.id === id);
const isAuto = (S, id) => { const p = P(S, id); return !p || p.bot || !p.on; };

function autoTurn(S, rng, now) {
  return (T, s, forced) => {
    if (!forced) return botDiscardTurn(T, s, now, rng);
    const b = botDiscardTurn(T, s, now, rng);
    if (!b && T.stage === 'discard' && T.turn === s) R.discard(T, s, T.hands[s][T.hands[s].length - 1], now);
    return true;
  };
}

export function step(S, now, rng, fast = false) {
  if (S.phase !== 'play') return false;
  let changed = false;
  if (S.mode === 'rush') {
    const Rr = S.rush;
    if (rushTick(Rr, rng, now, () => finish(S))) changed = true;
    for (const pid of Rr.pids) if (isAuto(S, pid) && rushBot(Rr, pid, rng, fast ? now + 1e5 : now)) changed = true;
    return changed;
  }
  const auto = autoTurn(S, rng, now);
  for (const T of S.tables) {
    if (T.stage === 'done') continue;
    const key = 't' + T.id;
    if (T.stage === 'discard' && T.auto[T.turn]?.win && T.drawn != null && !isAuto(S, T.seats[T.turn]) && !R.selfWin(T, T.turn, now)) { changed = true; continue; }
    if (T.stage === 'discard' && isAuto(S, T.seats[T.turn])) {
      if (fast || now >= (S.botAt[key] || 0)) {
        if (!fast && !S.botAt[key]) S.botAt[key] = now + 500 + Math.floor(rng() * 600);
        if (fast || now >= S.botAt[key]) { S.botAt[key] = 0; auto(T, T.turn, true); changed = true; }
      }
    } else if (T.stage === 'claim' && T.claim) {
      const wait = fast ? 0 : 450;
      if (now - (T.claim.deadline - (T.claim.any ? T.claimMs : 700)) >= wait) {
        for (const s in T.claim.opts) {
          if (T.stage !== 'claim' || !T.claim) break;
          if (!T.claim.resp[s] && isAuto(S, T.seats[s])) { botClaim(T, Number(s), now); changed = true; }
        }
      }
    } else S.botAt[key] = 0;
    if (R.tick(T, now, rng, auto)) changed = true;
  }
  if (S.tables.length && S.tables.every((T) => T.stage === 'done')) { finish(S); changed = true; }
  return changed;
}

function finish(S) {
  S.phase = 'over';
  const tot = totals(S);
  S.winners = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 1).map((x) => x[0]);
}

export function totals(S) {
  const t = {};
  if (S.mode === 'rush' && S.rush) { for (const [p, v] of Object.entries(S.rush.pts)) t[p] = v; return t; }
  for (const T of S.tables) T.seats.forEach((pid, s) => { t[pid] = (t[pid] || 0) + T.pts[s]; });
  return t;
}

export function act(S, pid, m, now) {
  if (m.a === 'prefs') {
    const pr = { win: !!m.win, pass: !!m.pass };
    S.prefs[pid] = pr;
    const [T, s] = tableOf(S, pid);
    if (T) T.auto[s] = pr;
    return null;
  }
  if (S.phase !== 'play') return 'not-now';
  if (S.mode === 'rush') {
    const Rr = S.rush;
    switch (m.a) {
      case 'take': return rushTake(Rr, pid);
      case 'pass': return rushPass(Rr, pid);
      case 'swap': return rushDiscard(Rr, pid, Number(m.c));
      case 'win': return rushWin(Rr, pid, now);
      default: return 'unknown';
    }
  }
  const [T, s] = tableOf(S, pid);
  if (!T) return 'no-table';
  if (T.idle) T.idle[s] = 0;
  if (m.hn != null && m.hn !== T.handNo) return 'stale';
  switch (m.a) {
    case 'discard': return R.discard(T, s, Number(m.c), now);
    case 'win': return T.stage === 'claim' ? R.respond(T, s, { a: 'win' }, now) : R.selfWin(T, s, now);
    case 'kong': return T.stage === 'claim' ? R.respond(T, s, { a: 'kong' }, now) : R.kong(T, s, Number(m.c), now);
    case 'pung': return R.respond(T, s, { a: 'pung' }, now);
    case 'chow': return R.respond(T, s, { a: 'chow', st: Number(m.st) }, now);
    case 'pass': return R.respond(T, s, { a: 'pass' }, now);
    default: return 'unknown';
  }
}

export function publicView(S, now) {
  const tot = totals(S);
  return {
    phase: S.phase, mode: S.mode || S.settings.mode, hostId: S.hostId, settings: S.settings, game: S.game,
    players: S.players.map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, color: p.color, bot: p.bot, fill: p.fill, on: p.on, spectator: p.spectator, where: p.where })),
    tables: S.tables.map((T) => ({ id: T.id, rs: T.rs, n: T.n, seats: T.seats, pts: T.pts, handNo: T.handNo, wind: T.wind, dealer: T.dealer, done: T.stage === 'done' })),
    totals: tot, endsIn: S.endsAt ? Math.max(0, S.endsAt - now) : 0, winners: S.winners,
    rush: S.rush ? rushPublic(S.rush, now) : null,
  };
}

export function tableView(S, tid, now) {
  const T = S.tables[tid];
  return T ? R.publicTable(T, now) : null;
}

export function privateView(S, pid, now) {
  if (S.phase === 'lobby') return { prefs: S.prefs[pid] || null };
  if (S.mode === 'rush') return { rush: S.rush ? rushPrivate(S.rush, pid) : null, prefs: S.prefs[pid] || null };
  const [T, s] = tableOf(S, pid);
  if (!T) return { prefs: S.prefs[pid] || null };
  return { ...R.privateTable(T, s, now), prefs: S.prefs[pid] || null };
}

export { RS };
