import { pick, shuffle } from './core.js';

export const MINIS = ['react', 'taps', 'rps', 'dice'];
const INTRO_MS = 3000;
const RESULT_MS = 4500;
const THROWS = ['r', 'p', 's'];
const BEATS = { r: 's', p: 'r', s: 'p' };

export function startMini(type, ids, now, rng) {
  const m = { type, ids: [...ids], alive: [...ids], round: 1, phase: 'intro', deadline: now + INTRO_MS, sub: {}, hist: [], loser: null, botAt: {} };
  return m;
}

function begin(m, now, rng) {
  m.sub = {};
  m.botAt = {};
  m.phase = 'play';
  if (m.type === 'react') {
    m.goAt = now + 1500 + Math.floor(rng() * 3500);
    m.deadline = m.goAt + 5000;
  } else if (m.type === 'taps') {
    m.goAt = now + 3000;
    m.endAt = m.goAt + 5000;
    m.deadline = m.endAt + 2500;
  } else {
    m.deadline = now + 12000;
  }
}

export function miniAct(m, pid, a, now, rng) {
  if (m.phase !== 'play' || !m.alive.includes(pid) || pid in m.sub) return 'not-now';
  if (m.type === 'react') {
    if (a.a !== 'react') return 'bad';
    const ms = Math.round(+a.ms);
    m.sub[pid] = ms < 0 || now < m.goAt - 300 ? -1 : Math.max(80, Math.min(5000, Number.isFinite(ms) ? ms : 5000));
  } else if (m.type === 'taps') {
    if (a.a !== 'taps') return 'bad';
    m.sub[pid] = Math.max(0, Math.min(90, Math.round(+a.n) || 0));
  } else if (m.type === 'rps') {
    if (a.a !== 'throw' || !THROWS.includes(a.v)) return 'bad';
    m.sub[pid] = a.v;
  } else if (m.type === 'dice') {
    if (a.a !== 'roll') return 'bad';
    m.sub[pid] = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
  }
  if (m.alive.every((x) => x in m.sub)) resolve(m, now, rng);
  return null;
}

function fill(m, rng) {
  for (const x of m.alive) {
    if (x in m.sub) continue;
    if (m.type === 'react') m.sub[x] = 5000;
    else if (m.type === 'taps') m.sub[x] = 0;
    else if (m.type === 'rps') m.sub[x] = pick(THROWS, rng);
    else m.sub[x] = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
  }
}

function finish(m, loser, now) {
  m.loser = loser;
  m.phase = 'result';
  m.deadline = now + RESULT_MS;
}

function resolve(m, now, rng) {
  fill(m, rng);
  const sub = { ...m.sub };
  m.hist.push({ round: m.round, alive: [...m.alive], sub });
  if (m.type === 'react') {
    const score = (x) => (sub[x] < 0 ? 1e9 + rng() : sub[x]);
    const worst = [...m.alive].sort((a, b) => score(b) - score(a))[0];
    finish(m, worst, now);
    return;
  }
  if (m.type === 'taps') {
    const low = Math.min(...m.alive.map((x) => sub[x]));
    const tied = m.alive.filter((x) => sub[x] === low);
    finish(m, pick(tied, rng), now);
    return;
  }
  if (m.type === 'dice') {
    const tot = (x) => sub[x][0] + sub[x][1];
    const low = Math.min(...m.alive.map(tot));
    const tied = m.alive.filter((x) => tot(x) === low);
    if (tied.length === 1 || m.round >= 6) { finish(m, pick(tied, rng), now); return; }
    m.alive = tied;
    m.round++;
    m.phase = 'reveal';
    m.deadline = now + 3000;
    return;
  }
  const kinds = new Set(m.alive.map((x) => sub[x]));
  if (kinds.size === 2) {
    const [a, b] = [...kinds];
    const lose = BEATS[a] === b ? b : a;
    m.alive = m.alive.filter((x) => sub[x] === lose);
  }
  if (m.alive.length === 1) { finish(m, m.alive[0], now); return; }
  if (m.round >= 12) { finish(m, pick(m.alive, rng), now); return; }
  m.round++;
  m.phase = 'reveal';
  m.deadline = now + 3000;
}

export function miniTick(m, now, rng) {
  if (!m.deadline || now < m.deadline) return false;
  if (m.phase === 'intro' || m.phase === 'reveal') { begin(m, now, rng); return true; }
  if (m.phase === 'play') { resolve(m, now, rng); return true; }
  if (m.phase === 'result') { m.phase = 'done'; return true; }
  return false;
}

export function miniLeave(m, pid, now, rng) {
  m.ids = m.ids.filter((x) => x !== pid);
  m.alive = m.alive.filter((x) => x !== pid);
  delete m.sub[pid];
  if (m.phase === 'done' || m.phase === 'result') { if (m.loser === pid) m.loser = m.ids[0] || null; return; }
  if (m.alive.length === 1 && m.type !== 'react' && m.type !== 'taps') { finish(m, m.alive[0], now); return; }
  if (!m.alive.length) { finish(m, m.ids[0] || null, now); return; }
  if (m.phase === 'play' && m.alive.every((x) => x in m.sub)) resolve(m, now, rng);
}

export function miniBot(m, isBot, now, rng) {
  if (m.phase !== 'play') return [];
  const out = [];
  for (const x of m.alive) {
    if (!isBot(x) || x in m.sub) continue;
    if (m.type === 'react') {
      if (now < m.goAt) continue;
      if (!m.botAt[x]) m.botAt[x] = m.goAt + 220 + rng() * 450;
      if (now >= m.botAt[x]) out.push([x, { a: 'react', ms: Math.round(m.botAt[x] - m.goAt) }]);
    } else if (m.type === 'taps') {
      if (now >= m.endAt) out.push([x, { a: 'taps', n: 18 + Math.floor(rng() * 22) }]);
    } else {
      if (!m.botAt[x]) m.botAt[x] = now + 800 + rng() * 3000;
      if (now >= m.botAt[x]) out.push([x, m.type === 'rps' ? { a: 'throw', v: pick(THROWS, rng) } : { a: 'roll' }]);
    }
  }
  return out;
}

export function miniPub(m) {
  const open = m.phase !== 'play';
  return {
    type: m.type,
    phase: m.phase,
    round: m.round,
    ids: m.ids,
    alive: m.alive,
    deadline: m.deadline,
    goAt: m.goAt || 0,
    endAt: m.endAt || 0,
    done: Object.keys(m.sub),
    sub: open || m.type === 'dice' ? m.sub : null,
    last: m.hist.length ? m.hist[m.hist.length - 1] : null,
    loser: m.phase === 'result' || m.phase === 'done' ? m.loser : null,
  };
}

export const pickMini = (enabled, last, rng) => {
  const pool = enabled.filter((t) => MINIS.includes(t));
  const list = pool.length ? pool : MINIS;
  const opts = list.length > 1 ? list.filter((t) => t !== last) : list;
  return pick(shuffle([...opts], rng), rng);
};
