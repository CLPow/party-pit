export const MAX_PLAYERS = 40;

export const shuffle = (a, rng = Math.random) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const pick = (a, rng = Math.random) => a[Math.floor(rng() * a.length)];
export const secsOrOff = (v, lo, hi, d) => { const n = clampInt(v, 0, hi, d); return n && n < lo ? lo : n; };
export const dueAt = (now, secs) => (secs ? now + secs * 1000 : 0);
export const clampInt = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d);
export const norm = (t) => String(t || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
export const cleanText = (t, n) => String(t || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function makeTurns(order, secs, now) {
  return { order: [...order], i: 0, secs, deadline: order.length ? now + secs * 1000 : 0, said: {} };
}
export const speaker = (t) => (t && t.i < t.order.length ? t.order[t.i] : null);
export function nextSpeaker(t, now, skip = () => false) {
  t.i++;
  while (t.i < t.order.length && skip(t.order[t.i])) t.i++;
  t.deadline = t.i < t.order.length ? now + t.secs * 1000 : 0;
  return t.i >= t.order.length;
}
export function dropFromTurns(t, id, now) {
  const k = t.order.indexOf(id);
  if (k < 0) return false;
  t.order.splice(k, 1);
  if (k < t.i) t.i--;
  else if (k === t.i) {
    t.deadline = t.i < t.order.length ? now + t.secs * 1000 : 0;
    return true;
  }
  return false;
}

export function makeVote({ voters, cands, secs, now, weight = {}, pk = null }) {
  return { voters: [...voters], cands: [...cands], votes: {}, weight, pk, deadline: secs ? now + secs * 1000 : 0, secs };
}
export function cast(v, voter, target) {
  if (!v.voters.includes(voter)) return 'cannot-vote';
  if (target === 'x') { v.votes[voter] = 'x'; return null; }
  if (target === voter) return 'self';
  if (!v.cands.includes(target)) return 'bad-target';
  v.votes[voter] = target;
  return null;
}
export const allVoted = (v) => v.voters.every((x) => v.votes[x]);
export function dropVoter(v, id) {
  v.voters = v.voters.filter((x) => x !== id);
  v.cands = v.cands.filter((x) => x !== id);
  delete v.votes[id];
  for (const [k, t] of Object.entries(v.votes)) if (t === id) delete v.votes[k];
}

export function tally(v, slots = 1) {
  const counts = {};
  for (const [voter, t] of Object.entries(v.votes)) {
    if (t === 'x' || !v.cands.includes(t)) continue;
    counts[t] = (counts[t] || 0) + (v.weight[voter] || 1);
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return { out: [], pk: [], slots, counts };
  if (ranked.length <= slots) return { out: ranked.map((r) => r[0]), pk: [], slots, counts };
  const cut = ranked[slots - 1][1];
  const above = ranked.filter((r) => r[1] > cut).map((r) => r[0]);
  const atCut = ranked.filter((r) => r[1] === cut).map((r) => r[0]);
  if (above.length + atCut.length <= slots) return { out: [...above, ...atCut], pk: [], slots, counts };
  return { out: above, pk: atCut, slots: slots - above.length, counts };
}

export const whereOf = (B, id) => (B.mode === 'online' ? 'away' : B.mode === 'offline' ? 'here' : B.players.find((p) => p.id === id)?.where || 'away');
export function applyFx(B, id, f) {
  B.fx[id] = { ...(B.fx[id] || {}), ...f, until: B.played + 1 };
}
