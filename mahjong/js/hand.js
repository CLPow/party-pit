export const RS = {
  my4: { key: 'my4', seats: 4, hand: 13, suits: [0, 1, 2], flowers: true, animals: true, reserve: 0, seven: true, orphans: true, minFan: 3, cap: 10, unit: 'fan' },
  my3: { key: 'my3', seats: 3, hand: 13, suits: [1, 2], flowers: true, animals: true, reserve: 0, seven: true, orphans: false, minFan: 3, cap: 10, unit: 'fan' },
  hk: { key: 'hk', seats: 4, hand: 13, suits: [0, 1, 2], flowers: true, animals: false, reserve: 0, seven: true, orphans: true, minFan: 3, cap: 10, unit: 'fan' },
  tw: { key: 'tw', seats: 4, hand: 16, suits: [0, 1, 2], flowers: true, animals: false, reserve: 16, seven: false, orphans: false, minFan: 0, cap: 0, unit: 'tai' },
};

export const EAST = 27;
export const RED = 31;
export const GREEN = 32;
export const WHITE = 33;
export const FLOWER = 34;
export const SEASON = 38;
export const ANIMAL = 42;
export const isBonus = (c) => c >= 34;
export const suitOf = (c) => (c < 27 ? Math.floor(c / 9) : 3);
export const rankOf = (c) => (c % 9) + 1;
export const isHonor = (c) => c >= 27 && c < 34;
export const isTerm = (c) => c < 27 && (c % 9 === 0 || c % 9 === 8);
export const isTermOrHonor = (c) => isHonor(c) || isTerm(c);
export const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

export function tileSet(rs) {
  const r = RS[rs];
  const out = [];
  for (const s of r.suits) for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) out.push(s * 9 + i);
  for (let c = 27; c < 34; c++) for (let k = 0; k < 4; k++) out.push(c);
  if (r.flowers) for (let c = 34; c < 42; c++) out.push(c);
  if (r.animals) for (let c = 42; c < 46; c++) out.push(c);
  return out;
}

export function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function counts(tiles) {
  const a = new Array(34).fill(0);
  for (const c of tiles) if (c < 34) a[c]++;
  return a;
}

export const sortTiles = (tiles) => tiles.slice().sort((a, b) => a - b);

const memo = new Map();

function dfs(a, i, m, t, p, honor, out) {
  while (i < a.length && a[i] === 0) i++;
  if (i >= a.length) { out.push([m, t, p]); return; }
  if (a[i] >= 3) { a[i] -= 3; dfs(a, i, m + 1, t, p, honor, out); a[i] += 3; }
  if (!honor && i <= 6 && a[i + 1] && a[i + 2]) { a[i]--; a[i + 1]--; a[i + 2]--; dfs(a, i, m + 1, t, p, honor, out); a[i]++; a[i + 1]++; a[i + 2]++; }
  if (a[i] >= 2) {
    a[i] -= 2;
    if (!p) dfs(a, i, m, t, 1, honor, out);
    dfs(a, i, m, t + 1, p, honor, out);
    a[i] += 2;
  }
  if (!honor && i <= 7 && a[i + 1]) { a[i]--; a[i + 1]--; dfs(a, i, m, t + 1, p, honor, out); a[i]++; a[i + 1]++; }
  if (!honor && i <= 6 && a[i + 2]) { a[i]--; a[i + 2]--; dfs(a, i, m, t + 1, p, honor, out); a[i]++; a[i + 2]++; }
  a[i]--; dfs(a, i, m, t, p, honor, out); a[i]++;
}

function pareto(list) {
  const out = [];
  for (const x of list) {
    if (out.some((y) => y[0] >= x[0] && y[1] >= x[1] && y[2] >= x[2])) continue;
    for (let k = out.length - 1; k >= 0; k--) if (x[0] >= out[k][0] && x[1] >= out[k][1] && x[2] >= out[k][2]) out.splice(k, 1);
    out.push(x);
  }
  return out;
}

function groupOpts(c34, start, len, honor) {
  let key = honor ? 2000000 : 0;
  for (let i = 0; i < len; i++) key += c34[start + i] * 5 ** i;
  let r = memo.get(key);
  if (r) return r;
  const a = c34.slice(start, start + len);
  const out = [];
  dfs(a, 0, 0, 0, 0, honor, out);
  r = pareto(out);
  if (memo.size > 200000) memo.clear();
  memo.set(key, r);
  return r;
}

export function shantenStd(c34, need) {
  let acc = [[0, 0, 0]];
  const groups = [groupOpts(c34, 0, 9, false), groupOpts(c34, 9, 9, false), groupOpts(c34, 18, 9, false), groupOpts(c34, 27, 7, true)];
  for (const g of groups) {
    const next = [];
    for (const x of acc) for (const y of g) { const p = x[2] + y[2]; if (p <= 1) next.push([x[0] + y[0], x[1] + y[1], p]); }
    acc = pareto(next);
  }
  let best = -1;
  for (const [m0, t0, p] of acc) {
    const m = Math.min(m0, need);
    const t = Math.min(t0, need - m);
    best = Math.max(best, 2 * m + t + p);
  }
  return 2 * need - best;
}

export function shantenSeven(c34) {
  let pairs = 0;
  let kinds = 0;
  for (let i = 0; i < 34; i++) if (c34[i]) { kinds++; if (c34[i] >= 2) pairs++; }
  return 6 - pairs + Math.max(0, 7 - kinds);
}

export function shantenOrphans(c34) {
  let kinds = 0;
  let pair = 0;
  for (const i of ORPHANS) if (c34[i]) { kinds++; if (c34[i] >= 2) pair = 1; }
  return 13 - kinds - pair;
}

export function shanten(c34, rs, melds) {
  const r = RS[rs];
  const need = (r.hand === 16 ? 5 : 4) - melds;
  let s = shantenStd(c34, need);
  if (melds === 0 && r.seven) s = Math.min(s, shantenSeven(c34));
  if (melds === 0 && r.orphans) s = Math.min(s, shantenOrphans(c34));
  return s;
}

export function decomps(c34, need) {
  const out = [];
  const a = c34.slice();
  const sets = [];
  const rec = (i, pair) => {
    while (i < 34 && a[i] === 0) i++;
    if (i >= 34) { if (pair >= 0 && sets.length === need) out.push({ pair, sets: sets.slice() }); return; }
    if (sets.length > need) return;
    if (pair < 0 && a[i] >= 2) { a[i] -= 2; rec(i, i); a[i] += 2; }
    if (a[i] >= 3) { a[i] -= 3; sets.push(['p', i]); rec(i, pair); sets.pop(); a[i] += 3; }
    if (i < 27 && i % 9 <= 6 && a[i + 1] && a[i + 2]) { a[i]--; a[i + 1]--; a[i + 2]--; sets.push(['c', i]); rec(i, pair); sets.pop(); a[i]++; a[i + 1]++; a[i + 2]++; }
  };
  rec(0, -1);
  return out;
}

export function isSeven(c34) {
  let pairs = 0;
  for (let i = 0; i < 34; i++) { if (c34[i] === 2) pairs++; else if (c34[i]) return false; }
  return pairs === 7;
}

export function isOrphans(c34) {
  let pair = false;
  for (let i = 0; i < 34; i++) {
    if (!c34[i]) continue;
    if (!ORPHANS.includes(i)) return false;
    if (c34[i] === 2) { if (pair) return false; pair = true; } else if (c34[i] > 2) return false;
  }
  return pair && ORPHANS.every((i) => c34[i]);
}

export function complete(c34, rs, melds) {
  const r = RS[rs];
  const need = (r.hand === 16 ? 5 : 4) - melds;
  if (shantenStd(c34, need) === -1) return true;
  if (melds === 0 && r.seven && isSeven(c34)) return true;
  if (melds === 0 && r.orphans && isOrphans(c34)) return true;
  return false;
}

export function waits(c34, rs, melds) {
  const out = [];
  const r = RS[rs];
  for (let t = 0; t < 34; t++) {
    if (c34[t] >= 4) continue;
    if (t < 27 && !r.suits.includes(suitOf(t))) continue;
    c34[t]++;
    if (complete(c34, rs, melds)) out.push(t);
    c34[t]--;
  }
  return out;
}
