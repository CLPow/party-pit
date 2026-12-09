import { RS, tileSet, shuffle, counts, complete, isBonus, sortTiles, ANIMAL, FLOWER, SEASON } from './hand.js';
import { score, settle, BITE } from './scoring.js';

export { RS };
export const RANK = { win: 3, kong: 2, pung: 2, chow: 1, pass: 0 };
const GAP_MS = 700;
export const AFK = 2;
const AFK_MS = 4000;

export function effRs(rs, n) {
  if (rs === 'my4' && n === 3) return 'my3';
  if (rs === 'my3' && n === 4) return 'my4';
  return rs;
}

export function newTable(id, rs, seats, o) {
  const n = seats.length;
  return {
    id, rs: effRs(rs, n), n, seats: seats.slice(),
    minFan: o.minFan, cap: o.cap, claimMs: o.claimMs, turnMs: o.turnMs, rounds: o.rounds || 1, maxHands: o.maxHands || (o.rounds || 1) * n * 3,
    pts: new Array(n).fill(0), dealer: 0, wind: 0, handNo: 0, streak: 0, done: false,
    stage: 'idle', turn: 0, wall: [], hands: [], melds: [], flowers: [], ponds: [],
    drawn: null, src: null, last: null, claim: null, pendingKong: null, result: null, deadline: 0,
    discards: 0, disc: [], claimed: false, paid: [], auto: new Array(n).fill(null), idle: new Array(n).fill(0), log: [], ln: 0, endAt: 0,
  };
}

const ev = (T, e) => { T.log.push({ n: ++T.ln, ...e }); if (T.log.length > 30) T.log.shift(); };
const left = (T) => T.wall.length - RS[T.rs].reserve;
const turnMs = (T, s) => (!T.turnMs ? 0 : T.idle && T.idle[s] >= AFK ? Math.min(T.turnMs, AFK_MS) : T.turnMs);
function startTurn(T, s, now) { T.turn = s; T.stage = 'discard'; T.turnDur = turnMs(T, s); T.deadline = T.turnDur ? now + T.turnDur : 0; T.turnAt = now; }
export function hurry(T, now, ms) {
  if (T.stage !== 'discard' || T.deadline) return 'not-now';
  T.turnDur = ms; T.deadline = now + ms;
  return null;
}
export const seatWind = (T, s) => (s - T.dealer + T.n) % T.n;

function bonusPay(T, s) {
  if (T.rs !== 'my4' && T.rs !== 'my3') return;
  const f = T.flowers[s];
  const paid = T.paid[s];
  const give = (k, each) => {
    if (paid.includes(k)) return;
    paid.push(k);
    for (let p = 0; p < T.n; p++) if (p !== s) { T.pts[p] -= each; T.pts[s] += each; }
    ev(T, { k: 'bite', s, what: k, v: each * (T.n - 1) });
  };
  if (f.includes(ANIMAL) && f.includes(ANIMAL + 1)) give('catMouse', BITE);
  if (f.includes(ANIMAL + 2) && f.includes(ANIMAL + 3)) give('roosterCent', BITE);
  if ([0, 1, 2, 3].every((i) => f.includes(ANIMAL + i))) give('allAnimals', BITE);
  if ([0, 1, 2, 3].every((i) => f.includes(FLOWER + i))) give('flowerSet', BITE);
  if ([0, 1, 2, 3].every((i) => f.includes(SEASON + i))) give('seasonSet', BITE);
}

function kongPay(T, s, kind, from) {
  if (T.rs !== 'my4' && T.rs !== 'my3') return;
  if (kind === 'claimed') { T.pts[from] -= T.n - 1; T.pts[s] += T.n - 1; return; }
  const each = kind === 'concealed' ? 2 : 1;
  for (let p = 0; p < T.n; p++) if (p !== s) { T.pts[p] -= each; T.pts[s] += each; }
}

export function startHand(T, rng, now) {
  const r = RS[T.rs];
  T.wall = shuffle(tileSet(T.rs), rng);
  T.hands = []; T.melds = []; T.flowers = []; T.ponds = []; T.paid = []; T.disc = [];
  for (let s = 0; s < T.n; s++) { T.hands.push([]); T.melds.push([]); T.flowers.push([]); T.ponds.push([]); T.paid.push([]); T.disc.push(0); }
  for (let k = 0; k < r.hand; k++) for (let i = 0; i < T.n; i++) T.hands[(T.dealer + i) % T.n].push(T.wall.shift());
  T.hands[T.dealer].push(T.wall.shift());
  for (let i = 0; i < T.n; i++) {
    const s = (T.dealer + i) % T.n;
    let guard = 0;
    while (T.hands[s].some(isBonus) && guard++ < 40) {
      const h = T.hands[s];
      for (let k = h.length - 1; k >= 0; k--) if (isBonus(h[k])) { T.flowers[s].push(h[k]); h.splice(k, 1); h.push(T.wall.pop()); }
    }
    bonusPay(T, s);
  }
  T.handNo++;
  T.discards = 0; T.claimed = false; T.claim = null; T.pendingKong = null; T.result = null; T.src = null; T.last = null;
  startTurn(T, T.dealer, now);
  T.drawn = T.hands[T.dealer][T.hands[T.dealer].length - 1];
  ev(T, { k: 'hand', no: T.handNo, dealer: T.dealer, wind: T.wind });
}

function drawFor(T, s, now, src, back = false) {
  let guard = 0;
  while (guard++ < 20) {
    if (left(T) <= 0) { exhaust(T, now); return false; }
    const c = back ? T.wall.pop() : T.wall.shift();
    if (isBonus(c)) {
      T.flowers[s].push(c);
      ev(T, { k: 'flower', s, c });
      bonusPay(T, s);
      back = true;
      if (!src) src = 'flower';
      continue;
    }
    T.hands[s].push(c);
    T.drawn = c;
    T.src = src;
    startTurn(T, s, now);
    return true;
  }
  exhaust(T, now);
  return false;
}

function winCtx(T, s, hand, win, self, src) {
  const sw = seatWind(T, s);
  const first = !T.claimed && T.disc[s] === 0 && T.discards < T.n;
  return {
    hand, win, self, src, melds: T.melds[s], flowers: T.flowers[s], seatWind: sw, wind: T.wind,
    last: left(T) <= 0, isDealer: s === T.dealer, streak: T.streak,
    heaven: self && first && s === T.dealer && T.discards === 0,
    earth: self && first && s !== T.dealer,
    human: !self && first && s !== T.dealer && src !== 'rob',
  };
}

export function evalWin(T, s, win, self, src) {
  const hand = self ? T.hands[s].slice() : [...T.hands[s], win];
  if (!complete(counts(hand), T.rs, T.melds[s].length)) return null;
  const res = score(T.rs, winCtx(T, s, hand, win, self, src), T.cap);
  if (!res || res.total < T.minFan) return null;
  return res;
}

export function chowOpts(T, s, c) {
  if (c >= 27) return [];
  const h = counts(T.hands[s]);
  const r = c % 9;
  const out = [];
  for (const st of [c - 2, c - 1, c]) {
    if (st < 0 || Math.floor(st / 9) !== Math.floor(c / 9) || (st % 9) > 6) continue;
    if (r - (st % 9) > 2 || r < st % 9) continue;
    const need = [st, st + 1, st + 2].filter((x) => x !== c);
    if (need.length === 2 && h[need[0]] && h[need[1]]) out.push(st);
  }
  return out;
}

export function claimOpts(T, s, c, from, kind) {
  const out = [];
  const w = evalWin(T, s, c, false, kind === 'rob' ? 'rob' : null);
  if (w) out.push({ a: 'win', fan: w.total });
  if (kind === 'rob') return out;
  const k = T.hands[s].filter((x) => x === c).length;
  if (k >= 3 && left(T) > 0) out.push({ a: 'kong' });
  if (k >= 2) out.push({ a: 'pung' });
  if (s === (from + 1) % T.n) for (const st of chowOpts(T, s, c)) out.push({ a: 'chow', st });
  return out;
}

export function selfOpts(T, s) {
  if (T.stage !== 'discard' || T.turn !== s) return null;
  const out = { win: null, kongs: [] };
  if (T.drawn != null) {
    const w = evalWin(T, s, T.drawn, true, T.src);
    if (w) out.win = w.total;
  }
  if (left(T) > 0) {
    const h = counts(T.hands[s]);
    for (let c = 0; c < 34; c++) if (h[c] === 4) out.kongs.push(c);
    for (const m of T.melds[s]) if (m.t === 'pung' && h[m.tile]) out.kongs.push(m.tile);
  }
  return out;
}

function openClaims(T, from, c, kind, now) {
  const opts = {};
  let any = false;
  for (let i = 1; i < T.n; i++) {
    const s = (from + i) % T.n;
    const o = claimOpts(T, s, c, from, kind);
    if (o.length) { opts[s] = o; any = true; }
  }
  T.claim = { c, from, kind, opts, resp: {}, deadline: now + (any ? T.claimMs : GAP_MS), any };
  T.stage = 'claim';
  T.deadline = T.claim.deadline;
  for (const s in opts) {
    const a = T.auto[s];
    if (!a) continue;
    if (a.win && opts[s].some((o) => o.a === 'win')) T.claim.resp[s] = { a: 'win' };
    else if (a.pass && !opts[s].some((o) => o.a === 'win')) T.claim.resp[s] = { a: 'pass' };
  }
  if (any) resolve(T, now, false);
}

export function discard(T, s, c, now) {
  if (T.stage !== 'discard' || T.turn !== s) return 'not-now';
  const h = T.hands[s];
  const i = h.lastIndexOf(c);
  if (i < 0 || isBonus(c)) return 'bad-tile';
  h.splice(i, 1);
  T.ponds[s].push(c);
  T.last = { s, c };
  T.drawn = null;
  T.src = null;
  T.discards++;
  T.disc[s]++;
  ev(T, { k: 'discard', s, c });
  openClaims(T, s, c, 'discard', now);
  return null;
}

export function selfWin(T, s, now) {
  if (T.stage !== 'discard' || T.turn !== s || T.drawn == null) return 'not-now';
  const res = evalWin(T, s, T.drawn, true, T.src);
  if (!res) return 'no-win';
  finishWin(T, s, null, T.drawn, res, now);
  return null;
}

export function kong(T, s, c, now) {
  if (T.stage !== 'discard' || T.turn !== s) return 'not-now';
  if (left(T) <= 0) return 'no-tiles';
  const h = T.hands[s];
  const k = h.filter((x) => x === c).length;
  if (k === 4) {
    for (let i = 0; i < 4; i++) h.splice(h.indexOf(c), 1);
    T.melds[s].push({ t: 'kong', tile: c, concealed: true });
    kongPay(T, s, 'concealed');
    ev(T, { k: 'kong', s, c, how: 'concealed' });
    T.claimed = true;
    drawFor(T, s, now, 'kong', true);
    return null;
  }
  const m = T.melds[s].find((x) => x.t === 'pung' && x.tile === c);
  if (m && k >= 1) {
    h.splice(h.indexOf(c), 1);
    T.pendingKong = { s, c };
    T.drawn = null;
    ev(T, { k: 'addkong', s, c });
    openClaims(T, s, c, 'rob', now);
    return null;
  }
  return 'bad-kong';
}

function finishKong(T, now) {
  const { s, c } = T.pendingKong;
  T.pendingKong = null;
  const m = T.melds[s].find((x) => x.t === 'pung' && x.tile === c);
  m.t = 'kong';
  m.added = true;
  kongPay(T, s, 'added');
  T.claim = null;
  T.claimed = true;
  drawFor(T, s, now, 'kong', true);
}

export function respond(T, s, r, now) {
  if (T.stage !== 'claim' || !T.claim) return 'not-now';
  const o = T.claim.opts[s];
  if (!o || T.claim.resp[s]) return 'not-now';
  if (r.a !== 'pass' && !o.some((x) => x.a === r.a && (r.a !== 'chow' || x.st === r.st))) return 'bad-claim';
  T.claim.resp[s] = r.a === 'chow' ? { a: 'chow', st: r.st } : { a: r.a };
  resolve(T, now, false);
  return null;
}

function maxRank(o) { return Math.max(0, ...o.map((x) => RANK[x.a])); }

function resolve(T, now, force) {
  const C = T.claim;
  const order = [];
  for (let i = 1; i < T.n; i++) order.push((C.from + i) % T.n);
  let best = null;
  for (const s of order) {
    const r = C.resp[s];
    if (r && RANK[r.a] > (best ? RANK[best.r.a] : 0)) best = { s, r };
  }
  if (!force) {
    const bestRank = best ? RANK[best.r.a] : 0;
    for (const s of order) {
      if (C.resp[s] || !C.opts[s]) continue;
      const m = maxRank(C.opts[s]);
      if (m > bestRank) return;
      if (m === bestRank && m > 0 && best && order.indexOf(s) < order.indexOf(best.s)) return;
    }
    if (!best && order.some((s) => C.opts[s] && !C.resp[s])) return;
  }
  apply(T, best, now);
}

function apply(T, best, now) {
  const C = T.claim;
  if (!best || best.r.a === 'pass') {
    T.claim = null;
    if (C.kind === 'rob') { finishKong(T, now); return; }
    drawFor(T, (C.from + 1) % T.n, now, null);
    return;
  }
  const { s, r } = best;
  const c = C.c;
  if (r.a === 'win') {
    const res = evalWin(T, s, c, false, C.kind === 'rob' ? 'rob' : null);
    T.hands[s].push(c);
    if (C.kind === 'discard') T.ponds[C.from].pop();
    T.pendingKong = null;
    T.claim = null;
    finishWin(T, s, C.from, c, res, now);
    return;
  }
  T.ponds[C.from].pop();
  T.claimed = true;
  T.claim = null;
  const h = T.hands[s];
  const take = (x) => h.splice(h.indexOf(x), 1);
  if (r.a === 'kong') {
    for (let i = 0; i < 3; i++) take(c);
    T.melds[s].push({ t: 'kong', tile: c, from: C.from });
    kongPay(T, s, 'claimed', C.from);
    ev(T, { k: 'kong', s, c, from: C.from });
    drawFor(T, s, now, 'kong', true);
    return;
  }
  if (r.a === 'pung') {
    take(c); take(c);
    T.melds[s].push({ t: 'pung', tile: c, from: C.from });
    ev(T, { k: 'pung', s, c, from: C.from });
  } else {
    for (const x of [r.st, r.st + 1, r.st + 2]) if (x !== c) take(x);
    T.melds[s].push({ t: 'chow', tile: r.st, from: C.from, got: c });
    ev(T, { k: 'chow', s, c, st: r.st, from: C.from });
  }
  startTurn(T, s, now);
  T.drawn = null;
  T.src = null;
}

function finishWin(T, s, from, tile, res, now) {
  const d = settle(T.rs, T.n, s, from, res.total, T.dealer, T.streak);
  for (let p = 0; p < T.n; p++) T.pts[p] += d[p];
  T.result = { kind: 'win', s, from, tile, self: from == null, items: res.items, total: res.total, limit: res.limit, deltas: d, hand: sortTiles(T.hands[s]), melds: T.melds[s].map((m) => ({ ...m })), flowers: T.flowers[s].slice(), unit: RS[T.rs].unit };
  ev(T, { k: 'win', s, from, total: res.total });
  endHand(T, s === T.dealer, now, 9500);
}

function exhaust(T, now) {
  T.result = { kind: 'draw', deltas: new Array(T.n).fill(0) };
  ev(T, { k: 'draw' });
  endHand(T, true, now, 5000);
}

function endHand(T, keepDealer, now, ms) {
  T.stage = 'over';
  T.claim = null;
  T.drawn = null;
  T.deadline = now + ms;
  if (keepDealer) T.streak++;
  else {
    T.streak = 0;
    T.dealer = (T.dealer + 1) % T.n;
    if (T.dealer === 0) T.wind++;
  }
  if (T.wind >= T.rounds || T.handNo >= T.maxHands || (T.endAt && now >= T.endAt)) T.done = true;
}

export function nextHand(T, rng, now) {
  if (T.stage !== 'over') return false;
  if (T.done || (T.endAt && now >= T.endAt)) { T.done = true; T.stage = 'done'; return true; }
  startHand(T, rng, now);
  return true;
}

export function tick(T, now, rng, auto) {
  if (T.stage === 'claim' && now >= T.deadline) { resolve(T, now, true); return true; }
  if (T.stage === 'discard' && T.deadline && now >= T.deadline) { if (T.idle && T.turnMs) T.idle[T.turn]++; auto(T, T.turn, true); return true; }
  if (T.stage === 'over' && now >= T.deadline) return nextHand(T, rng, now);
  return false;
}

export function tableCount(T) {
  let n = T.wall.length;
  for (let s = 0; s < T.n; s++) {
    n += T.hands[s].length + T.flowers[s].length + T.ponds[s].length;
    for (const m of T.melds[s]) n += m.t === 'kong' ? 4 : 3;
  }
  if (T.pendingKong) n += 1;
  return n;
}

export function publicTable(T, now) {
  const C = T.claim;
  return {
    id: T.id, rs: T.rs, n: T.n, seats: T.seats, pts: T.pts, dealer: T.dealer, wind: T.wind, handNo: T.handNo, streak: T.streak,
    rounds: T.rounds, minFan: T.minFan, cap: T.cap, done: T.done,
    stage: T.stage === 'claim' ? 'claim' : T.stage, turn: T.turn, left: Math.max(0, left(T)),
    hc: T.hands.map((h) => h.length), idle: T.idle && T.turnMs ? T.idle.map((x) => x >= AFK) : [], hurry: T.stage === 'discard' && !T.deadline ? T.turnAt || 0 : 0, drew: T.stage === 'discard' && T.drawn != null,
    melds: T.melds, flowers: T.flowers, ponds: T.ponds, last: T.last,
    claimOn: C ? { from: C.from, c: C.c, kind: C.kind } : null,
    pk: T.pendingKong,
    dl: T.stage === 'discard' || T.stage === 'over' ? Math.max(0, T.deadline - now) : 0,
    dur: T.stage === 'discard' ? T.turnDur || T.turnMs : T.stage === 'over' ? (T.result?.kind === 'win' ? 9500 : 5000) : 0,
    result: T.stage === 'over' || T.stage === 'done' ? T.result : null,
    log: T.log.slice(-8),
  };
}

export function privateTable(T, s, now) {
  const C = T.claim;
  const so = selfOpts(T, s);
  const opts = C && C.opts[s] && !C.resp[s] ? C.opts[s] : null;
  return {
    tid: T.id, seat: s, hand: T.hands[s] ? T.hands[s].slice() : [], drawn: T.stage === 'discard' && T.turn === s ? T.drawn : null,
    self: so, opts, cdl: opts ? Math.max(0, C.deadline - now) : 0, cdur: T.claimMs, auto: T.auto[s],
  };
}
