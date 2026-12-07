import { counts, shanten, isHonor, suitOf, EAST } from './hand.js';
import { selfOpts, discard, selfWin, kong, respond, seatWind } from './rules.js';

export function visible(T) {
  const v = new Array(34).fill(0);
  for (let s = 0; s < T.n; s++) {
    for (const c of T.ponds[s]) v[c]++;
    for (const m of T.melds[s]) {
      if (m.t === 'chow') { v[m.tile]++; v[m.tile + 1]++; v[m.tile + 2]++; } else v[m.tile] += m.t === 'kong' ? 4 : 3;
    }
  }
  return v;
}

function plan(T, s, c34) {
  const sc = [0, 0, 0];
  let hon = 0;
  for (let c = 0; c < 34; c++) { if (c < 27) sc[suitOf(c)] += c34[c]; else hon += c34[c]; }
  for (const m of T.melds[s]) { if (m.tile < 27) sc[suitOf(m.tile)] += 3; else hon += 3; }
  const main = sc.indexOf(Math.max(...sc));
  const total = sc[0] + sc[1] + sc[2] + hon;
  const flush = sc[main] + hon >= total - 3 && T.minFan >= 2 ? main : -1;
  return { main, flush };
}

function value(T, s, c) {
  if (c >= 31) return 2;
  if (c === EAST + seatWind(T, s) || c === EAST + T.wind) return 2;
  return 0;
}

export function bestDiscard(T, s, hand, rng) {
  const c34 = counts(hand);
  const melds = T.melds[s].length;
  const vis = visible(T);
  const pl = plan(T, s, c34);
  let best = null;
  const seen = new Set();
  for (const c of hand) {
    if (seen.has(c)) continue;
    seen.add(c);
    c34[c]--;
    const sh = shanten(c34, T.rs, melds);
    let uk = 0;
    if (sh <= 3) {
      for (let t = 0; t < 34; t++) {
        const rem = 4 - c34[t] - vis[t];
        if (rem <= 0) continue;
        c34[t]++;
        if (shanten(c34, T.rs, melds) < sh) uk += rem;
        c34[t]--;
      }
    }
    c34[c]++;
    let sc = -sh * 1000 + uk * 6;
    if (isHonor(c)) sc += c34[c] === 1 ? (value(T, s, c) ? 4 : 14) : -value(T, s, c) * 20;
    else {
      const r = c % 9;
      if (c34[c] === 1 && (r === 0 || r === 8)) sc += 6;
      if (pl.flush >= 0 && suitOf(c) !== pl.flush) sc += 40;
      if (pl.flush >= 0 && suitOf(c) === pl.flush) sc -= 30;
    }
    sc += rng() * 2;
    if (!best || sc > best.sc) best = { c, sc, sh };
  }
  return best;
}

export function botDiscardTurn(T, s, now, rng) {
  const so = selfOpts(T, s);
  if (so && so.win != null) { if (!selfWin(T, s, now)) return true; }
  if (so && so.kongs.length) {
    const c = so.kongs[0];
    const c34 = counts(T.hands[s]);
    const before = shanten(c34, T.rs, T.melds[s].length);
    const k = c34[c] === 4 ? 4 : 1;
    c34[c] -= k;
    const after = shanten(c34, T.rs, T.melds[s].length + (k === 4 ? 1 : 0));
    if (after <= before && !kong(T, s, c, now)) return true;
  }
  const b = bestDiscard(T, s, T.hands[s], rng);
  if (!b) return false;
  return !discard(T, s, b.c, now);
}

function afterClaim(T, s, take, melds) {
  const h = T.hands[s].slice();
  for (const x of take) h.splice(h.indexOf(x), 1);
  const c34 = counts(h);
  let best = 99;
  for (let c = 0; c < 34; c++) {
    if (!c34[c]) continue;
    c34[c]--;
    best = Math.min(best, shanten(c34, T.rs, melds));
    c34[c]++;
  }
  return best;
}

export function botClaim(T, s, now) {
  const C = T.claim;
  const o = C.opts[s];
  if (!o || C.resp[s]) return false;
  const pick = (r) => !respond(T, s, r, now);
  if (o.some((x) => x.a === 'win')) return pick({ a: 'win' });
  const c = C.c;
  const melds = T.melds[s].length;
  const cur = shanten(counts(T.hands[s]), T.rs, melds);
  const pl = plan(T, s, counts(T.hands[s]));
  const offPlan = c < 27 && pl.flush >= 0 && suitOf(c) !== pl.flush;
  if (o.some((x) => x.a === 'kong') && !offPlan) {
    const after = shanten(counts(T.hands[s].filter((x) => x !== c)), T.rs, melds + 1);
    if (after <= cur) return pick({ a: 'kong' });
  }
  if (o.some((x) => x.a === 'pung') && !offPlan) {
    const after = afterClaim(T, s, [c, c], melds + 1);
    if (value(T, s, c) || after < cur) return pick({ a: 'pung' });
  }
  const chows = o.filter((x) => x.a === 'chow');
  if (chows.length && !offPlan && T.minFan <= 3) {
    let best = null;
    for (const ch of chows) {
      const take = [ch.st, ch.st + 1, ch.st + 2].filter((x) => x !== c);
      const after = afterClaim(T, s, take, melds + 1);
      if (after < cur && (!best || after < best.after)) best = { ch, after };
    }
    if (best && (best.after <= 1 || melds >= 1)) return pick({ a: 'chow', st: best.ch.st });
  }
  return pick({ a: 'pass' });
}
