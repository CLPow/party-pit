import { tileSet, shuffle, counts, complete, shantenStd, shantenSeven, waits, decomps, isSeven, suitOf, isHonor, sortTiles } from './hand.js';

export const RUSH = { first: 5, other: 3, ready: 1, maxBeats: 24, revealMs: 6000, betweenMs: 2500 };

const sh = (c34) => Math.min(shantenStd(c34, 4), shantenSeven(c34));

export function rushBonus(hand) {
  const c34 = counts(hand);
  const items = [];
  const suits = new Set(hand.filter((c) => c < 27).map(suitOf));
  const hon = hand.some(isHonor);
  if (suits.size === 1 && !hon) items.push(['qingYiSe', 3]);
  else if (suits.size <= 1 && hon) items.push(['hunYiSe', 1]);
  if (isSeven(c34)) items.push(['sevenPairs', 2]);
  else if (decomps(c34, 4).some((d) => d.sets.every(([k]) => k === 'p'))) items.push(['pengPeng', 2]);
  return items;
}

function deal(rng, n) {
  const tries = n >= 16 ? 1 : n >= 8 ? 2 : 6;
  const set = shuffle(tileSet('hk').filter((c) => c < 34), rng);
  let best = null;
  for (let k = 0; k < tries; k++) {
    const h = set.slice(k * 13, k * 13 + 13);
    const s = sh(counts(h));
    if (!best || s < best.s) best = { h, s };
    if (s <= 2) break;
  }
  return sortTiles(best.h);
}

export function newRush(pids, o, rng, now) {
  const R = { pids: pids.slice(), round: 0, rounds: o.rounds, beatMs: o.beatMs, pts: {}, wins: {}, hands: {}, took: {}, acted: {}, beat: 0, flip: null, stage: 'between', deadline: now + 1500, wall: [], winners: [], last: null, ln: 0 };
  for (const p of pids) { R.pts[p] = 0; R.wins[p] = 0; }
  return R;
}

export function addRushPlayer(R, pid) {
  if (R.pids.includes(pid)) return;
  R.pids.push(pid);
  R.pts[pid] = 0;
  R.wins[pid] = 0;
}

function startRound(R, rng, now) {
  R.round++;
  R.beat = 0;
  R.wall = shuffle(tileSet('hk').filter((c) => c < 34), rng);
  for (const p of R.pids) R.hands[p] = deal(rng, R.pids.length);
  R.winners = [];
  R.last = null;
  flip(R, now);
}

function flip(R, now) {
  R.beat++;
  R.flip = R.wall.pop();
  R.took = {};
  R.acted = {};
  R.stage = 'beat';
  R.deadline = now + R.beatMs;
  R.beatAt = now;
}

export function rushTake(R, pid) {
  if (R.stage !== 'beat' || !R.hands[pid] || R.acted[pid]) return 'not-now';
  R.took[pid] = R.flip;
  R.acted[pid] = 'take';
  return null;
}

export function rushPass(R, pid) {
  if (R.stage !== 'beat' || !R.hands[pid] || (R.acted[pid] && R.acted[pid] !== 'take')) return 'not-now';
  delete R.took[pid];
  R.acted[pid] = 'pass';
  return null;
}

export function rushDiscard(R, pid, c) {
  if (R.stage !== 'beat' || R.took[pid] == null) return 'not-now';
  const h = [...R.hands[pid], R.took[pid]];
  const i = h.indexOf(c);
  if (i < 0) return 'bad-tile';
  h.splice(i, 1);
  R.hands[pid] = sortTiles(h);
  delete R.took[pid];
  R.acted[pid] = 'swap';
  return null;
}

export const rushCanWin = (R, pid) => R.stage === 'beat' && R.hands[pid] && R.acted[pid] !== 'win' && R.acted[pid] !== 'swap' && R.acted[pid] !== 'pass' && complete(counts([...R.hands[pid], R.flip]), 'hk', 0);

export function rushWin(R, pid, now) {
  if (!rushCanWin(R, pid)) return 'no-win';
  const hand = sortTiles([...R.hands[pid], R.flip]);
  const rank = R.winners.length;
  const items = [[rank === 0 ? 'rushFirst' : 'rushOther', rank === 0 ? RUSH.first : RUSH.other], ...rushBonus(hand)];
  const pts = items.reduce((a, x) => a + x[1], 0);
  R.winners.push({ pid, rank, items, pts, hand, ms: now - R.beatAt });
  R.pts[pid] += pts;
  R.wins[pid]++;
  R.acted[pid] = 'win';
  delete R.took[pid];
  return null;
}

export function rushTick(R, rng, now, done) {
  if (R.stage === 'over' || now < R.deadline) return false;
  if (R.stage === 'between') {
    if (R.round >= R.rounds) { R.stage = 'over'; done(); return true; }
    startRound(R, rng, now);
    return true;
  }
  if (R.stage === 'beat') {
    for (const p of Object.keys(R.took)) { delete R.took[p]; R.acted[p] = 'pass'; }
    if (R.winners.length || R.beat >= RUSH.maxBeats || !R.wall.length) {
      const ready = [];
      if (!R.winners.length) for (const p of R.pids) if (waits(counts(R.hands[p]), 'hk', 0).length) { R.pts[p] += RUSH.ready; ready.push(p); }
      R.last = { round: R.round, winners: R.winners, ready, tile: R.flip };
      R.stage = 'reveal';
      R.deadline = now + RUSH.revealMs;
      return true;
    }
    flip(R, now);
    return true;
  }
  if (R.stage === 'reveal') {
    R.stage = 'between';
    R.deadline = now + RUSH.betweenMs;
    if (R.round >= R.rounds) R.deadline = now;
    return true;
  }
  return false;
}

export function rushBot(R, pid, rng, now) {
  if (R.stage !== 'beat' || !R.hands[pid]) return false;
  const a = R.acted[pid];
  if (a && a !== 'take') return false;
  const since = now - R.beatAt;
  const pace = 700 + (pid.charCodeAt(pid.length - 1) % 7) * 260;
  if (since < pace) return false;
  if (rushCanWin(R, pid)) return !rushWin(R, pid, now);
  const h = R.hands[pid];
  const cur = sh(counts(h));
  const with14 = counts([...h, R.flip]);
  let best = null;
  for (const c of new Set([...h, R.flip])) {
    with14[c]--;
    const s = sh(with14);
    with14[c]++;
    if (!best || s < best.s || (s === best.s && isHonor(c) && rng() < 0.5)) best = { c, s };
  }
  if (best && best.s < cur && best.c !== R.flip) {
    rushTake(R, pid);
    return !rushDiscard(R, pid, best.c);
  }
  return !rushPass(R, pid);
}

export function rushPublic(R, now) {
  return {
    round: R.round, rounds: R.rounds, beat: R.beat, maxBeats: RUSH.maxBeats, flip: R.stage === 'beat' || R.stage === 'reveal' ? R.flip : null,
    stage: R.stage, dl: Math.max(0, R.deadline - now), dur: R.stage === 'beat' ? R.beatMs : R.stage === 'reveal' ? RUSH.revealMs : RUSH.betweenMs,
    pts: R.pts, wins: R.wins, acted: R.acted, winners: R.winners.map((w) => ({ pid: w.pid, rank: w.rank, pts: w.pts, items: w.items, hand: w.hand, ms: w.ms })),
    last: R.stage === 'reveal' || R.stage === 'between' || R.stage === 'over' ? R.last : null,
  };
}

export function rushPrivate(R, pid) {
  if (!R.hands[pid]) return null;
  return { hand: R.hands[pid].slice(), took: R.took[pid] ?? null, canWin: rushCanWin(R, pid), acted: R.acted[pid] || null };
}

export function rushCount(R) {
  return R.wall.length + (R.stage === 'beat' && R.flip != null ? 1 : 0);
}
