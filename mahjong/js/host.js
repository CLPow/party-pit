import { createHost } from './net.js';
import * as Room from './room.js';

const SAVE_KEY = 'mj-host';

function ticker(fn) {
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 150);'], { type: 'text/javascript' })));
    w.onmessage = fn;
    return () => w.terminate();
  } catch {
    const id = setInterval(fn, 150);
    return () => clearInterval(id);
  }
}

export function savedHost() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && Date.now() - raw.at < 3 * 3600 * 1000) return raw;
  } catch { /* storage unavailable */ }
  return null;
}

export function clearSavedHost() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ }
}

const cleanEmoji = (e) => (typeof e === 'string' && e.length <= 8 && e.trim() ? e : '🙂');
const strip = (o, keys) => JSON.stringify(o, (k, v) => (keys.includes(k) ? 0 : v));

export function startHost({ code, me, resume, onUpdate, onReady, onError, onToast, onFx }) {
  const S = resume ? resume.s : Room.newRoom(me.key);
  const pidOf = new Map();
  const cidOf = new Map();
  const watch = new Map();
  const displays = new Map();
  const lastPriv = new Map();
  const lastTbl = new Map();
  const lastFx = new Map();
  const kicked = new Set(resume?.kicked || []);
  let lastRoom = '';
  let seq = 0;
  let queued = false;
  let saveAt = 0;
  let destroyed = false;
  let hostWatch = 0;

  S.hostId = me.key;
  Room.addPlayer(S, { id: me.key, name: me.name, emoji: me.emoji, color: me.color, where: me.where });
  if (resume) for (const p of S.players) if (p.id !== me.key && !p.bot) Room.setConnected(S, p.id, false);

  const pub = (now) => ({ code, displays: displays.size, now: Date.now(), ...Room.publicView(S, now) });
  const tidFor = (pid) => {
    const [T] = Room.tableOf(S, pid);
    if (T) return T.id;
    return Math.min(S.tables.length - 1, Math.max(0, watch.get(pid) ?? 0));
  };

  function save() {
    const now = Date.now();
    if (now - saveAt < 2000) return;
    saveAt = now;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ code, s: S, kicked: [...kicked], at: now, me })); } catch { /* quota */ }
  }

  function flush(force = false) {
    if (queued || destroyed) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (destroyed) return;
      const now = Date.now();
      const p = pub(now);
      const roomKey = strip(p, ['now', 'endsIn', 'dl']);
      if (force || roomKey !== lastRoom || S.mode === 'rush') {
        lastRoom = roomKey;
        seq++;
        net.broadcast({ t: 'state', seq, pub: p });
      }
      const views = new Map();
      const tview = (tid) => {
        if (!views.has(tid)) { const v = Room.tableView(S, tid, now); views.set(tid, [v, v ? strip(v, ['dl']) : '']); }
        return views.get(tid);
      };
      const sendTbl = (key, cid, tid) => {
        if (S.phase === 'lobby' || S.mode === 'rush' || !S.tables.length) return;
        const [v, h] = tview(tid);
        if (!v) return;
        if (!force && lastTbl.get(key) === h) return;
        lastTbl.set(key, h);
        seq++;
        net.send(cid, { t: 'tbl', seq, tbl: v });
      };
      for (const [pid, cid] of cidOf) {
        sendTbl(pid, cid, tidFor(pid));
        const v = Room.privateView(S, pid, now);
        const h = strip(v, ['cdl']);
        if (force || lastPriv.get(pid) !== h) {
          lastPriv.set(pid, h);
          net.send(cid, { t: 'hand', ...v });
        }
      }
      for (const [cid, tid] of displays) sendTbl('d:' + cid, cid, Math.min(S.tables.length - 1, tid));
      const myTid = tidFor(me.key);
      onUpdate(p, S.tables.length && S.mode !== 'rush' ? Room.tableView(S, Room.tableOf(S, me.key)[0] ? myTid : Math.min(S.tables.length - 1, hostWatch), now) : null, Room.privateView(S, me.key, now));
      save();
    });
  }

  function sendFull(cid, pid) {
    lastPriv.delete(pid);
    lastTbl.delete(pid);
    lastRoom = '';
    flush(true);
  }

  function fx(pid, m) {
    const now = Date.now();
    if (now - (lastFx.get(pid) || 0) < 350) return;
    lastFx.set(pid, now);
    let out = null;
    if (m.t === 'react' && typeof m.e === 'string' && m.e.length <= 8) out = { t: 'fx', k: 'react', from: pid, e: m.e };
    if (m.t === 'chat' && typeof m.text === 'string' && m.text.trim()) out = { t: 'fx', k: 'chat', from: pid, text: m.text.trim().slice(0, 140) };
    if (!out) return;
    net.broadcast(out);
    onFx(out);
  }

  function act(pid, m) {
    if (m.a === 'watch') {
      const tid = Math.max(0, Math.min(S.tables.length - 1, Number(m.tid) || 0));
      if (pid === me.key) hostWatch = tid;
      else watch.set(pid, tid);
      lastTbl.delete(pid);
      flush();
      return null;
    }
    const err = Room.act(S, pid, m, Date.now());
    if (!err) flush();
    return err;
  }

  function hostAct(m) {
    const now = Date.now();
    switch (m.a) {
      case 'settings': {
        if (S.phase !== 'lobby') return 'not-now';
        const st = S.settings;
        const p = m.patch || {};
        const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d);
        if (p.mode === 'classic' || p.mode === 'rush') st.mode = p.mode;
        if (['my4', 'hk', 'tw'].includes(p.rs)) st.rs = p.rs;
        if ('minFan' in p) st.minFan = num(p.minFan, 0, 8, st.minFan);
        if ('cap' in p) st.cap = Room.CAPS.includes(+p.cap) ? +p.cap : st.cap;
        if ('claimSecs' in p) st.claimSecs = num(p.claimSecs, 2, 10, st.claimSecs);
        if ('turnSecs' in p) { const v = num(p.turnSecs, 0, 60, st.turnSecs); st.turnSecs = v && v < 8 ? 8 : v; }
        if (p.length === 'rounds' || p.length === 'timer') st.length = p.length;
        if ('rounds' in p) st.rounds = [1, 2, 4].includes(+p.rounds) ? +p.rounds : st.rounds;
        if ('minutes' in p) st.minutes = num(p.minutes, 10, 120, st.minutes);
        if (p.fill3 === 'three' || p.fill3 === 'bot') st.fill3 = p.fill3;
        if (['online', 'physical', 'hybrid'].includes(p.play)) st.play = p.play;
        if ('beatSecs' in p) st.beatSecs = num(p.beatSecs, 3, 12, st.beatSecs);
        if ('rushRounds' in p) st.rushRounds = num(p.rushRounds, 1, 12, st.rushRounds);
        break;
      }
      case 'start': {
        const err = Room.startGame(S, Math.random, now);
        if (err) onToast(err);
        flush(true);
        return err;
      }
      case 'kick': {
        const cid = cidOf.get(m.pid);
        kicked.add(m.pid);
        if (cid) net.send(cid, { t: 'kicked' });
        Room.removePlayer(S, m.pid);
        cidOf.delete(m.pid);
        break;
      }
      case 'bot':
        if (S.phase === 'lobby' && Room.seated(S).length < Room.MAX_PLAYERS) Room.makeBot(S, false);
        break;
      case 'where': {
        const p = S.players.find((x) => x.id === me.key);
        if (p && (m.where === 'here' || m.where === 'away')) p.where = m.where;
        break;
      }
      case 'lobby':
        Room.backToLobby(S);
        break;
      case 'hurry': {
        const T = S.phase === 'play' ? S.tables[Number(m.tid)] : null;
        const err = T ? Room.hurry(T, now) : 'not-now';
        if (err) return err;
        break;
      }
      case 'again':
        Room.backToLobby(S);
        Room.startGame(S, Math.random, now);
        flush(true);
        return null;
      default:
        return act(me.key, m);
    }
    flush();
    return null;
  }

  const net = createHost(code, {
    onReady() { onReady(code); flush(true); },
    onError(e) { onError(e); },
    onClose(cid) {
      if (displays.delete(cid)) { flush(); return; }
      const pid = pidOf.get(cid);
      pidOf.delete(cid);
      if (!pid || cidOf.get(pid) !== cid) return;
      cidOf.delete(pid);
      if (S.phase === 'lobby') Room.removePlayer(S, pid);
      else Room.setConnected(S, pid, false);
      flush();
    },
    onData(cid, m) {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'join') {
        if (m.display) {
          displays.set(cid, 0);
          net.send(cid, { t: 'welcome', display: true, code });
          lastTbl.delete('d:' + cid);
          lastRoom = '';
          flush(true);
          return;
        }
        const key = String(m.key || '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
        if (!key || key === me.key) return;
        if (kicked.has(key)) { net.send(cid, { t: 'kicked' }); return; }
        const old = cidOf.get(key);
        if (old && old !== cid) pidOf.delete(old);
        pidOf.set(cid, key);
        cidOf.set(key, cid);
        const p = Room.addPlayer(S, { id: key, name: String(m.name || '').trim().slice(0, 20) || 'Player', emoji: cleanEmoji(m.emoji), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffb020', where: m.where === 'away' ? 'away' : 'here' });
        net.send(cid, { t: 'welcome', id: key, code, spectator: p.spectator });
        sendFull(cid, key);
        return;
      }
      if (displays.has(cid)) {
        if (m.t === 'act' && m.a === 'watch') { displays.set(cid, Math.max(0, Number(m.tid) || 0)); lastTbl.delete('d:' + cid); flush(); }
        return;
      }
      const pid = pidOf.get(cid);
      if (!pid) { net.send(cid, { t: 'rejoin' }); return; }
      if (m.t === 'act') {
        if (m.a === 'where') {
          const p = S.players.find((x) => x.id === pid);
          if (p && (m.where === 'here' || m.where === 'away')) { p.where = m.where; flush(); }
          return;
        }
        const err = act(pid, m);
        if (err && !m.retry) net.send(cid, { t: 'err', a: m.a, err });
        return;
      }
      if (m.t === 'react' || m.t === 'chat') { fx(pid, m); return; }
      if (m.t === 'leave') {
        cidOf.delete(pid);
        pidOf.delete(cid);
        Room.removePlayer(S, pid);
        flush();
      }
    },
  });

  let lastBeat = 0;
  const stopTick = ticker(() => {
    const now = Date.now();
    let changed = Room.step(S, now, Math.random);
    if (S.phase === 'play' && S.mode === 'rush' && now - lastBeat > 1000) { lastBeat = now; changed = true; }
    if (changed) flush();
  });

  return {
    state: S,
    act: (m) => hostAct(m),
    react: (m) => fx(me.key, m),
    debug: () => net.debug(),
    destroy() {
      destroyed = true;
      stopTick();
      net.destroy();
      clearSavedHost();
    },
  };
}
