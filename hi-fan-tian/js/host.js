import { createHost } from './net.js';
import * as X from './box.js';

const SAVE_KEY = 'hft-host';
const BOT_EMOJI = ['🤖', '👾', '🦾', '🛰️', '🧠', '⚙️'];
const BOT_COLORS = ['#ffb020', '#39d98a', '#4cc9ff', '#ff5ea8', '#b18cff', '#ff7a45'];

function ticker(fn) {
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 250);'], { type: 'text/javascript' })));
    w.onmessage = fn;
    return () => w.terminate();
  } catch {
    const id = setInterval(fn, 250);
    return () => clearInterval(id);
  }
}

export function savedHost() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && Date.now() - raw.at < 4 * 3600 * 1000) return raw;
  } catch { /* storage unavailable */ }
  return null;
}

export function clearSavedHost() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ }
}

const cleanEmoji = (e) => (typeof e === 'string' && e.length <= 8 && e.trim() ? e : '🙂');

export function startHost({ code, me, resume, onUpdate, onReady, onError, onToast, onFx, onInk }) {
  const B = resume ? resume.B : X.newBox(me.key);
  const pidOf = new Map();
  const cidOf = new Map();
  const displays = new Set();
  const lastPriv = new Map();
  const lastFx = new Map();
  const kicked = new Set(resume?.kicked || []);
  let seq = 0;
  let queued = false;
  let saveAt = 0;
  let destroyed = false;

  B.hostId = me.key;
  X.addPlayer(B, { id: me.key, name: me.name, emoji: me.emoji, color: me.color });
  if (resume) for (const p of B.players) if (p.id !== me.key && !p.bot) X.setConnected(B, p.id, false);

  const addBot = () => {
    const n = B.players.filter((p) => p.bot).length + 1;
    X.addPlayer(B, { id: 'bot' + Math.random().toString(36).slice(2, 8), name: 'Bot ' + n, emoji: BOT_EMOJI[n % BOT_EMOJI.length], color: BOT_COLORS[n % BOT_COLORS.length], bot: true });
  };

  const pub = () => ({ code, now: Date.now(), displays: displays.size, ...X.publicView(B) });

  let saveLater = 0;
  function save(force) {
    const now = Date.now();
    if (destroyed) return;
    if (!force && now - saveAt < 2000) {
      if (!saveLater) saveLater = setTimeout(() => { saveLater = 0; save(); }, 2000 - (now - saveAt));
      return;
    }
    saveAt = now;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ code, B, kicked: [...kicked], at: now, me }, (k, v) => (k === 'ink' ? [] : v))); } catch { /* quota */ }
  }

  function flush() {
    if (destroyed) return;
    syncTicker();
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      if (destroyed) return;
      seq++;
      const p = pub();
      net.broadcast({ t: 'state', seq, pub: p });
      for (const [pid, cid] of cidOf) {
        const v = X.privateView(B, pid);
        const h = JSON.stringify(v);
        if (lastPriv.get(pid) !== h) {
          lastPriv.set(pid, h);
          net.send(cid, { t: 'priv', ...v });
        }
      }
      onUpdate(p, X.privateView(B, me.key));
      save();
    }, 60);
  }

  function sendFull(cid, pid) {
    net.send(cid, { t: 'state', seq, pub: pub() });
    if (pid) {
      const v = X.privateView(B, pid);
      lastPriv.set(pid, JSON.stringify(v));
      net.send(cid, { t: 'priv', ...v });
    }
    if (B.game === 'draw' && B.g && B.g.ink) {
      const ink = B.g.ink;
      let part = [];
      let pts = 0;
      let first = true;
      const out = (last) => { net.send(cid, { t: 'inkfull', q: B.g.inkSeq, ink: part, more: first ? 0 : 1, last: last ? 1 : 0 }); first = false; part = []; pts = 0; };
      for (const seg of ink) {
        part.push(seg);
        pts += seg.p.length;
        if (pts > 8000) out(false);
      }
      out(true);
    }
  }

  const lastType = new Map();
  function typing(pid, m) {
    const now = Date.now();
    if (now - (lastType.get(pid) || 0) < 80) return;
    if (B.phase !== 'play' || !B.g || B.g.cur !== pid) return;
    const v = String(m.v ?? '').replace(/[^0-9]/g, '').slice(0, 5);
    lastType.set(pid, now);
    const out = { t: 'fx', k: 'typing', from: pid, v };
    net.broadcast(out);
    onFx(out);
  }

  function fx(pid, m) {
    const now = Date.now();
    if (now - (lastFx.get(pid) || 0) < 350) return;
    lastFx.set(pid, now);
    let out = null;
    if (m.t === 'react' && typeof m.e === 'string' && m.e.length <= 8) out = { t: 'fx', k: 'react', from: pid, e: m.e };
    if (!out) return;
    net.broadcast(out);
    onFx(out);
  }

  let inkWin = 0;
  let inkCount = 0;
  let clears = { q: -1, n: 0 };
  function inkIn(pid, d) {
    if (B.phase !== 'play' || B.game !== 'draw' || !B.g) return;
    const now = Date.now();
    if (now - inkWin > 1000) { inkWin = now; inkCount = 0; }
    if (++inkCount > 40) return;
    if (d && d.op === 'clear') {
      if (clears.q !== B.g.inkSeq) clears = { q: B.g.inkSeq, n: 0 };
      if (++clears.n > 30) return;
    }
    const seg = X.GAMES.draw.ink(B, B.g, pid, d);
    if (!seg) return;
    net.broadcast({ t: 'ink', d: seg });
    onInk(seg);
  }

  function act(pid, m) {
    const err = X.act(B, pid, m, Date.now());
    if (!err) flush();
    return err;
  }

  function hostAct(m) {
    const now = Date.now();
    switch (m.a) {
      case 'settings':
        if (B.phase === 'play') return 'not-now';
        X.setSettings(B, m.patch);
        break;
      case 'start': {
        const err = X.startGame(B, now);
        if (err) { onToast(err, 'bad'); return err; }
        break;
      }
      case 'penalty': {
        const err = X.startPenalty(B, now);
        if (err) return err;
        break;
      }
      case 'again':
        X.backToLobby(B);
        {
          const err = X.startGame(B, now);
          if (err) onToast(err, 'bad');
        }
        break;
      case 'lobby':
        X.backToLobby(B);
        break;
      case 'hurry': {
        const err = X.hurry(B, now);
        if (err) return err;
        break;
      }
      case 'abort':
        if (B.phase !== 'play') return 'not-now';
        X.backToLobby(B);
        break;
      case 'reset':
        if (B.phase === 'play') return 'not-now';
        X.resetScores(B);
        break;
      case 'kick': {
        if (m.pid === me.key) return 'bad';
        const cid = cidOf.get(m.pid);
        kicked.add(m.pid);
        if (cid) net.send(cid, { t: 'kicked' });
        X.removePlayer(B, m.pid, now);
        cidOf.delete(m.pid);
        break;
      }
      case 'bot':
        if (B.phase === 'lobby' && X.seated(B).length < X.MAX_PLAYERS) addBot();
        break;
      case 'where':
        X.setWhere(B, m.pid || me.key, m.where);
        break;
      case 'mic':
        X.setRoomMic(B, m.pid || me.key, !!m.on);
        break;
      default:
        return act(me.key, { ...m, host: true });
    }
    flush();
    return null;
  }

  const net = createHost(code, {
    onReady() { onReady(code); flush(); },
    onError(e) { onError(e); },
    onClose(cid) {
      if (displays.delete(cid)) { flush(); return; }
      const pid = pidOf.get(cid);
      pidOf.delete(cid);
      if (!pid || cidOf.get(pid) !== cid) return;
      cidOf.delete(pid);
      if (B.phase === 'lobby') X.removePlayer(B, pid);
      else X.setConnected(B, pid, false);
      flush();
    },
    onData(cid, m) {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'join') {
        if (m.display) {
          displays.add(cid);
          net.send(cid, { t: 'welcome', display: true, code });
          sendFull(cid, null);
          flush();
          return;
        }
        const key = String(m.key || '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
        if (!key || key === me.key) return;
        if (kicked.has(key)) { net.send(cid, { t: 'kicked' }); return; }
        const old = cidOf.get(key);
        if (old && old !== cid) pidOf.delete(old);
        pidOf.set(cid, key);
        cidOf.set(key, cid);
        const p = X.addPlayer(B, { id: key, name: X.cleanName(m.name), emoji: cleanEmoji(m.emoji), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ffb020' });
        if (m.where === 'here' || m.where === 'away') p.where = m.where;
        net.send(cid, { t: 'welcome', id: key, code, spectator: p.spectator });
        sendFull(cid, key);
        flush();
        return;
      }
      if (displays.has(cid)) return;
      const pid = pidOf.get(cid);
      if (!pid) { net.send(cid, { t: 'rejoin' }); return; }
      if (m.t === 'ink') { inkIn(pid, m.d); return; }
      if (m.t === 'act') {
        const err = act(pid, m.m || {});
        if (err) net.send(cid, { t: 'err', a: m.m?.a, err });
        return;
      }
      if (m.t === 'where') { if (!X.setWhere(B, pid, m.where)) flush(); return; }
      if (m.t === 'mic') { if (!X.setRoomMic(B, pid, !!m.on)) flush(); return; }
      if (m.t === 'react') { fx(pid, m); return; }
      if (m.t === 'typing') { typing(pid, m); return; }
      if (m.t === 'leave') {
        cidOf.delete(pid);
        pidOf.delete(cid);
        X.removePlayer(B, pid);
        flush();
      }
    },
  });

  let stopTick = null;
  const onTick = () => {
    const now = Date.now();
    let changed = X.tick(B, now);
    if (B.phase === 'play' && B.game === 'draw') {
      const seg = X.GAMES.draw.botInk(B, B.g, now, Math.random);
      if (seg) { net.broadcast({ t: 'ink', d: seg }); onInk(seg); }
    }
    if (changed) flush();
  };
  function syncTicker() {
    const want = B.phase === 'play';
    if (want && !stopTick) stopTick = ticker(onTick);
    else if (!want && stopTick) { stopTick(); stopTick = null; }
  }
  syncTicker();
  if (resume) flush();
  const onHide = () => save(true);
  addEventListener('pagehide', onHide);

  return {
    box: B,
    act: (m) => hostAct(m),
    play: (m) => act(me.key, m),
    ink: (d) => inkIn(me.key, d),
    react: (m) => fx(me.key, m),
    typing: (v) => typing(me.key, { v }),
    where: (w) => { X.setWhere(B, me.key, w); flush(); },
    mic: (on) => { X.setRoomMic(B, me.key, on); flush(); },
    debug: () => net.debug(),
    destroy() {
      destroyed = true;
      clearTimeout(saveLater);
      removeEventListener('pagehide', onHide);
      if (stopTick) stopTick();
      net.destroy();
      clearSavedHost();
    },
  };
}
