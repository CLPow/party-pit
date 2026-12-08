import { RS, counts, decomps, isSeven, isOrphans, suitOf, isHonor, isTermOrHonor, waits, EAST, RED, FLOWER, SEASON, ANIMAL } from './hand.js';

export const HALF = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384];
export const half = (f) => HALF[Math.max(0, Math.min(13, f))];
export const unitMY = (f) => Math.max(1, Math.ceil(half(f) / 4));
export const TW_BASE = 2;
export const BITE = 2;

function features(ctx, d) {
  const sets = [];
  for (const m of ctx.melds) sets.push({ t: m.t === 'chow' ? 'c' : 'p', tile: m.tile, kong: m.t === 'kong', concealed: !!m.concealed });
  let winPlaced = !!ctx.self;
  if (d) {
    const winInOther = d.pair === ctx.win || d.sets.some(([k, x]) => k === 'c' && ctx.win >= x && ctx.win <= x + 2);
    for (const [k, x] of d.sets) {
      let concealed = true;
      if (k === 'p' && !ctx.self && x === ctx.win && !winInOther && !winPlaced) { concealed = false; winPlaced = true; }
      sets.push({ t: k, tile: x, kong: false, concealed });
    }
  }
  const all = [...ctx.hand];
  for (const m of ctx.melds) {
    if (m.t === 'chow') all.push(m.tile, m.tile + 1, m.tile + 2);
    else for (let k = 0; k < (m.t === 'kong' ? 4 : 3); k++) all.push(m.tile);
  }
  const suits = new Set(all.filter((c) => c < 27).map(suitOf));
  const honors = all.some(isHonor);
  const pungs = sets.filter((s) => s.t === 'p');
  const pungOf = (c) => pungs.some((s) => s.tile === c);
  const dragonP = [31, 32, 33].filter(pungOf).length;
  const windP = [27, 28, 29, 30].filter(pungOf).length;
  const pair = d ? d.pair : -1;
  const exposed = ctx.melds.filter((m) => !m.concealed).length;
  return {
    sets, all, suits, honors, pungs, pungOf, dragonP, windP, pair,
    allChow: !!d && sets.every((s) => s.t === 'c'),
    allPung: !!d && sets.every((s) => s.t === 'p'),
    concealedP: pungs.filter((s) => s.concealed).length,
    kongs: sets.filter((s) => s.kong).length,
    concealed: exposed === 0,
    pure: suits.size === 1 && !honors,
    mixed: suits.size === 1 && honors,
    allHonor: suits.size === 0,
    termHonor: all.every(isTermOrHonor),
    allTerm: all.every((c) => isTermOrHonor(c) && !isHonor(c)),
  };
}

function nineGates(ctx) {
  if (ctx.melds.length) return false;
  const c = counts(ctx.hand);
  for (let s = 0; s < 3; s++) {
    const b = s * 9;
    const need = [3, 1, 1, 1, 1, 1, 1, 1, 3];
    let ok = true;
    let total = 0;
    for (let i = 0; i < 9; i++) { if (c[b + i] < need[i]) ok = false; total += c[b + i]; }
    if (ok && total === 14) return true;
  }
  return false;
}

function bonusInfo(ctx) {
  const f = ctx.flowers || [];
  const own = ctx.seatWind;
  const has = (c) => f.includes(c);
  const flowerSet = [0, 1, 2, 3].every((i) => has(FLOWER + i));
  const seasonSet = [0, 1, 2, 3].every((i) => has(SEASON + i));
  const animals = f.filter((c) => c >= ANIMAL).length;
  return { none: f.length === 0, ownF: has(FLOWER + own), ownS: has(SEASON + own), flowerSet, seasonSet, animals, all8: flowerSet && seasonSet };
}

function scoreMY(ctx, F, cap) {
  const it = [];
  const lim = [];
  const b = bonusInfo(ctx);
  if (F.dragonP === 3) lim.push('daSanYuan');
  if (F.windP === 4) lim.push('daSiXi');
  else if (F.windP === 3 && F.pair >= 27 && F.pair <= 30) lim.push('xiaoSiXi');
  if (F.allHonor) lim.push('ziYiSe');
  if (F.orphans) lim.push('shiSanYao');
  if (F.nine) lim.push('jiuLian');
  if (F.concealedP === 4 && ctx.self) lim.push('siAnKe');
  if (F.kongs === 4) lim.push('shiBaLuoHan');
  if (ctx.heaven) lim.push('tianHu');
  if (ctx.earth) lim.push('diHu');
  if (lim.length) return { items: lim.map((k) => [k, cap]), total: cap, limit: true };
  if (b.none) it.push(['noFlower', 1]);
  if (b.ownF) it.push(['ownFlower', 1]);
  if (b.ownS) it.push(['ownSeason', 1]);
  if (b.flowerSet) it.push(['flowerSet', 1]);
  if (b.seasonSet) it.push(['seasonSet', 1]);
  if (b.animals) it.push(['animal', b.animals]);
  if (b.animals === 4) it.push(['allAnimals', 1]);
  if (F.dragonP) it.push(['dragon', F.dragonP]);
  if (F.pungOf(EAST + ctx.seatWind)) it.push(['seatWind', 1]);
  if (F.pungOf(EAST + ctx.wind)) it.push(['roundWind', 1]);
  const valuePair = F.pair >= 31 || F.pair === EAST + ctx.seatWind || F.pair === EAST + ctx.wind;
  if (F.allChow && !valuePair) it.push(['pingHu', 1]);
  if (F.allPung) it.push(['pengPeng', 2]);
  if (F.seven) it.push(['sevenPairs', 2]);
  if (F.pure) it.push(['qingYiSe', 4]);
  else if (F.mixed) it.push(['hunYiSe', 2]);
  if (F.dragonP === 2 && F.pair >= RED) it.push(['xiaoSanYuan', 3]);
  if (ctx.self) it.push(['ziMo', 1]);
  else if (F.concealed) it.push(['menQing', 1]);
  if (ctx.src === 'kong') it.push(['kongBloom', 1]);
  if (ctx.src === 'flower') it.push(['flowerBloom', 1]);
  if (ctx.src === 'rob') it.push(['robKong', 1]);
  if (ctx.last && ctx.self) it.push(['haiDi', 1]);
  const sum = it.reduce((a, x) => a + x[1], 0);
  return { items: it, total: cap ? Math.min(cap, sum) : sum, limit: cap > 0 && sum >= cap };
}

function scoreHK(ctx, F, cap) {
  const it = [];
  const b = bonusInfo(ctx);
  const lim = [];
  if (F.orphans) lim.push(['shiSanYao', 13]);
  if (F.windP === 4) lim.push(['daSiXi', 13]);
  if (F.kongs === 4) lim.push(['shiBaLuoHan', 13]);
  if (ctx.heaven) lim.push(['tianHu', 13]);
  if (ctx.earth) lim.push(['diHu', 13]);
  if (F.allHonor) lim.push(['ziYiSe', 10]);
  if (F.allTerm) lim.push(['qingYaoJiu', 10]);
  if (F.nine) lim.push(['jiuLian', 10]);
  if (F.concealedP === 4 && F.concealed) lim.push(['siAnKe', 10]);
  if (lim.length) {
    const v = Math.max(...lim.map((x) => x[1]));
    const total = cap ? Math.min(cap, v) : v;
    return { items: lim.map(([k, x]) => [k, cap ? Math.min(cap, x) : x]), total, limit: true };
  }
  if (F.allChow) it.push(['pingHu', 1]);
  if (F.allPung) it.push(['pengPeng', 3]);
  if (F.seven) it.push(['sevenPairs', 4]);
  if (F.pure) it.push(['qingYiSe', 7]);
  else if (F.mixed) it.push(['hunYiSe', 3]);
  if (F.termHonor && !F.allHonor) it.push(['hunYaoJiu', 1]);
  if (F.dragonP === 3) it.push(['daSanYuan', 8]);
  else if (F.dragonP === 2 && F.pair >= RED) it.push(['xiaoSanYuan', 5]);
  else if (F.dragonP) it.push(['dragon', F.dragonP]);
  if (F.windP === 3 && F.pair >= 27 && F.pair <= 30) it.push(['xiaoSiXi', 6]);
  else {
    if (F.pungOf(EAST + ctx.seatWind)) it.push(['seatWind', 1]);
    if (F.pungOf(EAST + ctx.wind)) it.push(['roundWind', 1]);
  }
  if (b.none) it.push(['noFlower', 1]);
  if (b.flowerSet) it.push(['flowerSet', 2]);
  else if (b.ownF) it.push(['ownFlower', 1]);
  if (b.seasonSet) it.push(['seasonSet', 2]);
  else if (b.ownS) it.push(['ownSeason', 1]);
  if (ctx.self) it.push(['ziMo', 1]);
  if (F.concealed) it.push(['menQing', 1]);
  if (ctx.src === 'rob') it.push(['robKong', 1]);
  if (ctx.last) it.push(['haiDi', 1]);
  if (ctx.src === 'kong') it.push(['kongBloom', 2]);
  const sum = it.reduce((a, x) => a + x[1], 0);
  return { items: it, total: cap ? Math.min(cap, sum) : sum, limit: cap > 0 && sum >= cap };
}

function scoreTW(ctx, F, cap) {
  const it = [];
  const b = bonusInfo(ctx);
  if (ctx.isDealer) {
    it.push(['dealer', 1]);
    if (ctx.streak) it.push(['streak', 2 * ctx.streak]);
  }
  if (ctx.heaven) it.push(['tianHu', 16]);
  if (ctx.earth) it.push(['diHu', 16]);
  if (ctx.human) it.push(['renHu', 16]);
  if (F.concealed && ctx.self) it.push(['menQingZiMo', 3]);
  else if (F.concealed) it.push(['menQing', 1]);
  else if (ctx.self) it.push(['ziMo', 1]);
  if (F.windP === 4) it.push(['daSiXi', 16]);
  else if (F.windP === 3 && F.pair >= 27 && F.pair <= 30) it.push(['xiaoSiXi', 8]);
  else {
    if (F.pungOf(EAST + ctx.seatWind)) it.push(['seatWind', 1]);
    if (F.pungOf(EAST + ctx.wind)) it.push(['roundWind', 1]);
  }
  if (F.dragonP === 3) it.push(['daSanYuan', 8]);
  else if (F.dragonP === 2 && F.pair >= RED) it.push(['xiaoSanYuan', 4]);
  else if (F.dragonP) it.push(['dragon', F.dragonP]);
  if (b.all8) it.push(['baXian', 8]);
  else {
    if (b.flowerSet) it.push(['flowerKong', 2]);
    if (b.seasonSet) it.push(['flowerKong', 2]);
  }
  const ownN = (b.ownF ? 1 : 0) + (b.ownS ? 1 : 0);
  if (ownN && !b.all8) it.push(['ownFlowerTw', ownN]);
  if (F.single) it.push(['duTing', 1]);
  if (ctx.src === 'kong' || ctx.src === 'flower') it.push(['kongBloom', 1]);
  if (ctx.last && ctx.self) it.push(['haiDi', 1]);
  if (ctx.last && !ctx.self) it.push(['heDi', 1]);
  if (ctx.src === 'rob') it.push(['robKong', 1]);
  if (F.allChow && !F.honors && b.none && !ctx.self && !F.single) it.push(['pingHuTw', 2]);
  if (ctx.melds.length === 5 && ctx.melds.every((m) => !m.concealed) && !ctx.self) it.push(['quanQiu', 2]);
  if (F.concealedP >= 5) it.push(['wuAnKe', 8]);
  else if (F.concealedP === 4) it.push(['siAnKeTw', 5]);
  else if (F.concealedP === 3) it.push(['sanAnKe', 2]);
  if (F.allPung) it.push(['pengPeng', 4]);
  if (F.allHonor) it.push(['ziYiSe', 16]);
  else if (F.pure) it.push(['qingYiSe', 8]);
  else if (F.mixed) it.push(['hunYiSe', 4]);
  const sum = it.reduce((a, x) => a + x[1], 0);
  return { items: it, total: cap ? Math.min(cap, sum) : sum, limit: cap > 0 && sum >= cap };
}

const SCORERS = { my4: scoreMY, my3: scoreMY, hk: scoreHK, tw: scoreTW };

export function score(rs, ctx, cap) {
  const r = RS[rs];
  const c34 = counts(ctx.hand);
  const need = (r.hand === 16 ? 5 : 4) - ctx.melds.length;
  const ds = decomps(c34, need);
  const cands = [];
  for (const d of ds) cands.push(features(ctx, d));
  if (!ctx.melds.length && r.seven && isSeven(c34)) cands.push({ ...features(ctx, null), seven: true });
  if (!ctx.melds.length && r.orphans && isOrphans(c34)) cands.push({ ...features(ctx, null), orphans: true });
  if (!cands.length) return null;
  const nine = nineGates(ctx);
  let single = false;
  if (rs === 'tw') {
    const rest = ctx.hand.slice();
    rest.splice(rest.indexOf(ctx.win), 1);
    single = waits(counts(rest), rs, ctx.melds.length).length === 1;
  }
  let best = null;
  for (const F of cands) {
    F.nine = nine;
    F.single = single;
    const res = SCORERS[rs](ctx, F, cap);
    if (!best || res.total > best.total) best = res;
  }
  return best;
}

export function settle(rs, n, winner, from, total, dealer, streak) {
  const d = new Array(n).fill(0);
  const pay = (p, v) => { d[p] -= v; d[winner] += v; };
  if (rs === 'my4' || rs === 'my3') {
    const u = unitMY(total);
    for (let p = 0; p < n; p++) if (p !== winner) pay(p, from == null || p === from ? 2 * u : u);
  } else if (rs === 'hk') {
    const T = half(total);
    if (from == null) for (let p = 0; p < n; p++) { if (p !== winner) pay(p, Math.ceil(T / 2)); }
    else pay(from, T);
  } else {
    const extra = winner === dealer ? 0 : 1 + 2 * streak;
    const amt = (p) => TW_BASE + total + (p === dealer ? extra : 0);
    if (from == null) for (let p = 0; p < n; p++) { if (p !== winner) pay(p, amt(p)); }
    else pay(from, amt(from));
  }
  return d;
}
