import * as Room from '../js/room.js';
import * as R from '../js/rules.js';
import { RS, tileSet, shuffle, counts, complete, decomps, isSeven, isOrphans, waits, shanten } from '../js/hand.js';
import { rushCount } from '../js/rush.js';

const HANDS = Number(process.argv[2] || 2400);
let seed = 20261207;
const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let fails = 0;
const fail = (...a) => { if (fails < 25) console.log('FAIL', ...a); fails++; };

function checkTable(T, label) {
  const want = tileSet(T.rs).length;
  const got = R.tableCount(T);
  if (got !== want) fail(label, 'tile count', got, want, T.stage);
  const sz = RS[T.rs].hand;
  if (T.stage !== 'done') for (let s = 0; s < T.n; s++) {
    const n = T.hands[s].length + T.melds[s].length * 3;
    const ok = n === sz || n === sz + 1 || (T.pendingKong && T.pendingKong.s === s && n === sz);
    if (!ok) fail(label, 'hand size', s, n, T.stage);
  }
  const sum = T.pts.reduce((a, b) => a + b, 0);
  if (sum !== 0) fail(label, 'score sum', sum);
}

function hiddenCheck(T, now, label) {
  if (T.stage === 'done' || T.stage === 'over') return;
  const a = JSON.stringify(R.publicTable(T, now));
  const pool = [];
  for (let s = 0; s < T.n; s++) pool.push(...T.hands[s]);
  pool.push(...T.wall);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const saved = { hands: T.hands, wall: T.wall, drawn: T.drawn };
  let k = 0;
  T.hands = T.hands.map((h) => h.map(() => pool[k++]));
  T.wall = T.wall.map(() => pool[k++]);
  const b = JSON.stringify(R.publicTable(T, now));
  T.hands = saved.hands; T.wall = saved.wall; T.drawn = saved.drawn;
  if (a !== b) fail(label, 'public view depends on hidden tiles');
}

const stats = {};
function runClassic(rs, nPlayers, handsWanted) {
  const st = stats[rs + ':' + nPlayers] = { hands: 0, wins: 0, draws: 0, self: 0, fan: 0, steps: 0, maxSteps: 0, items: {} };
  let now = 1e9;
  while (st.hands < handsWanted) {
    const S = Room.newRoom('h');
    for (let i = 0; i < nPlayers; i++) Room.addPlayer(S, { id: 'b' + i, name: 'B' + i, bot: true });
    Object.assign(S.settings, { rs, minFan: RS[rs].minFan, cap: RS[rs].cap, rounds: 1 });
    if (Room.startGame(S, rng, now)) { fail(rs, 'start failed'); return; }
    const seen = new Map();
    let steps = 0;
    let handSteps = new Map();
    while (S.phase === 'play' && steps++ < 200000) {
      now += 2500;
      Room.step(S, now, rng, true);
      for (const T of S.tables) {
        const label = `${rs}/${nPlayers}/t${T.id}/h${T.handNo}`;
        checkTable(T, label);
        if (steps % 7 === 0) hiddenCheck(T, now, label);
        const hs = (handSteps.get(T.id) || 0) + 1;
        handSteps.set(T.id, hs);
        if (hs > 2000) { fail(label, 'stalled', T.stage); T.stage = 'done'; }
        if (T.stage === 'over' && seen.get(T.id) !== T.handNo) {
          seen.set(T.id, T.handNo);
          handSteps.set(T.id, 0);
          st.hands++;
          st.maxSteps = Math.max(st.maxSteps, hs);
          const r = T.result;
          if (r.kind === 'win') {
            st.wins++;
            if (r.self) st.self++;
            st.fan += r.total;
            if (r.total < T.minFan) fail(label, 'win under minimum', r.total);
            const d = r.deltas.reduce((a, b) => a + b, 0);
            if (d !== 0) fail(label, 'deltas not zero-sum', d);
            for (const [k] of r.items) st.items[k] = (st.items[k] || 0) + 1;
          } else st.draws++;
        }
      }
      const pub = JSON.stringify(Room.publicView(S, now));
      if (/"hands"|"wall"/.test(pub)) fail(rs, 'room view leaks');
    }
    if (S.phase !== 'over') fail(rs, nPlayers, 'game stalled');
    const tot = Object.values(Room.totals(S)).reduce((a, b) => a + b, 0);
    if (tot !== 0) fail(rs, 'room totals not zero-sum', tot);
  }
}

function runMulti(n) {
  let now = 5e9;
  const S = Room.newRoom('h');
  for (let i = 0; i < n; i++) Room.addPlayer(S, { id: 'p' + i, name: 'P' + i, bot: true });
  Object.assign(S.settings, { rs: 'my4', rounds: 1 });
  Room.startGame(S, rng, now);
  const sizes = S.tables.map((T) => T.n);
  const fillers = S.players.filter((p) => p.fill).length;
  const seatedIds = new Set(S.tables.flatMap((T) => T.seats));
  for (let i = 0; i < n; i++) if (!seatedIds.has('p' + i)) fail('multi', n, 'player sitting out', i);
  for (const T of S.tables) if (T.seats.filter((id) => !S.players.find((p) => p.id === id).fill).length >= 3 && T.seats.some((id) => S.players.find((p) => p.id === id).fill)) fail('multi', n, 'bot filled a 3+ table');
  let steps = 0;
  while (S.phase === 'play' && steps++ < 100000) { now += 2500; Room.step(S, now, rng, true); for (const T of S.tables) checkTable(T, `multi${n}/t${T.id}`); }
  if (S.phase !== 'over') fail('multi', n, 'stalled');
  const tot = Object.values(Room.totals(S)).reduce((a, b) => a + b, 0);
  if (tot !== 0) fail('multi', n, 'totals', tot);
  console.log(`multi n=${n}: tables ${sizes.join('+')} (bots ${fillers}), rs ${S.tables.map((T) => T.rs).join(',')}, steps ${steps}`);
}

function runRush(n, games) {
  let wins = 0; let rounds = 0; let beats = 0; let noWin = 0;
  for (let g = 0; g < games; g++) {
    let now = 7e9;
    const S = Room.newRoom('h');
    for (let i = 0; i < n; i++) Room.addPlayer(S, { id: 'r' + i, name: 'R' + i, bot: true });
    Object.assign(S.settings, { mode: 'rush', rushRounds: 5, beatSecs: 6 });
    if (Room.startGame(S, rng, now)) { fail('rush', n, 'start'); continue; }
    let steps = 0;
    let lastRound = 0;
    while (S.phase === 'play' && steps++ < 20000) {
      now += 250;
      Room.step(S, now, rng, false);
      const Rr = S.rush;
      for (const p of Rr.pids) if (Rr.hands[p] && Rr.hands[p].length !== 13) fail('rush', n, 'hand size', Rr.hands[p].length);
      if (Rr.round && rushCount(Rr) + Rr.beat - (Rr.stage === 'beat' ? 1 : 0) !== 136 - 0 && Rr.stage === 'beat') {
        if (Rr.wall.length + Rr.beat !== 136) fail('rush', n, 'wall count', Rr.wall.length, Rr.beat);
      }
      if (Rr.stage === 'reveal' && Rr.round !== lastRound) {
        lastRound = Rr.round;
        rounds++;
        beats += Rr.beat;
        if (Rr.last.winners.length) wins += Rr.last.winners.length; else noWin++;
      }
      const pub = JSON.stringify(Room.publicView(S, now));
      if (/"hands"|"wall"|"took"/.test(pub)) fail('rush', n, 'public leak');
    }
    if (S.phase !== 'over') fail('rush', n, 'stalled', S.rush.stage, S.rush.round);
  }
  console.log(`rush n=${n}: ${rounds} rounds, avg ${(beats / Math.max(1, rounds)).toFixed(1)} flips (${((beats / Math.max(1, rounds)) * 6 / 60).toFixed(1)} min), winners/round ${(wins / Math.max(1, rounds)).toFixed(2)}, no-winner rounds ${noWin}`);
}

function handCheck(n) {
  let wins = 0;
  for (let i = 0; i < n; i++) {
    const rs = ['my4', 'hk', 'tw'][i % 3];
    const size = RS[rs].hand + 1;
    const melds = i % 5 === 0 ? 0 : Math.floor(rng() * 3);
    const w = shuffle(tileSet(rs).filter((c) => c < 34), rng);
    let h = w.slice(0, size - melds * 3);
    if (i % 4 === 0) {
      const base = Math.floor(rng() * 7) * 9 % 27;
      h = [];
      for (let k = 0; k * 3 + 2 <= size - melds * 3; k++) { const st = base + Math.floor(rng() * 7); if (k * 3 + 2 === size - melds * 3) h.push(st, st); else h.push(st, st + 1, st + 2); }
      h = h.slice(0, size - melds * 3);
    }
    const c = counts(h);
    if (c.some((x) => x > 4)) continue;
    const need = (RS[rs].hand === 16 ? 5 : 4) - melds;
    const truth = decomps(c, need).length > 0 || (!melds && RS[rs].seven && isSeven(c)) || (!melds && RS[rs].orphans && isOrphans(c));
    if (complete(c, rs, melds) !== truth) fail('hand check', rs, h.join(','), melds);
    if ((shanten(c, rs, melds) === -1) !== truth) fail('shanten check', rs, h.join(','), melds);
    if (truth) {
      wins++;
      const rest = h.slice(1);
      const ws = waits(counts(rest), rs, melds);
      if (!ws.includes(h[0])) fail('waits miss', rs, rest.join(','), h[0]);
      for (const t of ws) { const cc = counts([...rest, t]); if (!(decomps(cc, need).length || (!melds && RS[rs].seven && isSeven(cc)) || (!melds && RS[rs].orphans && isOrphans(cc)))) fail('waits wrong', rs, rest.join(','), t); }
    }
  }
  console.log(`hand checks: ${n} hands, ${wins} complete, all consistent with decomposition`);
}

const t0 = Date.now();
const h0 = Date.now();
handCheck(2500);
console.log(`  (${((Date.now() - h0) / 1000).toFixed(1)}s)`);
for (const [rs, n] of [['my4', 4], ['my4', 3], ['hk', 4], ['tw', 4], ['hk', 3], ['tw', 3]]) {
  const want = n === 3 ? Math.ceil(HANDS / 3) : HANDS;
  runClassic(rs, n, want);
  const st = stats[rs + ':' + n];
  const top = Object.entries(st.items).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(', ');
  console.log(`${rs} ${n}p: ${st.hands} hands, win ${(100 * st.wins / st.hands).toFixed(0)}% (self ${(100 * st.self / Math.max(1, st.wins)).toFixed(0)}%), draw ${(100 * st.draws / st.hands).toFixed(0)}%, avg ${(st.fan / Math.max(1, st.wins)).toFixed(1)} ${RS[rs].unit}, max steps/hand ${st.maxSteps}; top: ${top}`);
}
for (const n of [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 22, 40]) runMulti(n);
for (const n of [2, 3, 4, 8, 13, 24, 40]) runRush(n, n > 20 ? 2 : 4);
console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s, fails ${fails}`);
process.exit(fails ? 1 : 0);
