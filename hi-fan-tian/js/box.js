import { cleanText, clampInt, whereOf, applyFx, MAX_PLAYERS } from './core.js';
import { HURRY_MS } from '../../shared/hurry.js';
import * as undercover from './g-undercover.js';
import * as bomb from './g-bomb.js';
import * as truth from './g-truth.js';
import * as draw from './g-draw.js';
import * as meld from './g-meld.js';
import * as wolf from './g-wolf.js';

export { MAX_PLAYERS };
export const GAMES = { undercover, draw, bomb, truth, meld, wolf };
export const GAME_ORDER = ['undercover', 'draw', 'bomb', 'truth', 'meld', 'wolf'];
export const MODES = ['online', 'offline', 'hybrid'];

export function newBox(hostId) {
  const gset = {};
  for (const id of GAME_ORDER) gset[id] = GAMES[id].defaults();
  return {
    hostId,
    phase: 'lobby',
    mode: 'online',
    lang: 'auto',
    players: [],
    roomMic: null,
    pickedGame: 'undercover',
    gset,
    penalty: true,
    game: null,
    g: null,
    penaltyRun: false,
    result: null,
    played: 0,
    history: [],
    fx: {},
    seq: 0,
  };
}

export const P = (B, id) => B.players.find((p) => p.id === id);
export const seated = (B) => B.players.filter((p) => !p.spectator);

export function addPlayer(B, { id, name, emoji, color, bot }) {
  let p = P(B, id);
  if (p) {
    p.on = true;
    if (name) p.name = name;
    if (emoji) p.emoji = emoji;
    if (color) p.color = color;
    return p;
  }
  const spectator = B.phase !== 'lobby' || seated(B).length >= MAX_PLAYERS;
  let nm = name || 'Player';
  let k = 2;
  while (B.players.some((x) => x.name === nm)) nm = `${name} ${k++}`;
  p = { id, name: nm, emoji: emoji || '🙂', color: color || '#ff4f8b', bot: !!bot, on: true, spectator, score: 0, where: B.mode === 'offline' ? 'here' : 'away' };
  B.players.push(p);
  return p;
}

export function removePlayer(B, id, now = Date.now()) {
  const was = P(B, id);
  if (!was) return;
  B.players = B.players.filter((p) => p.id !== id);
  if (B.roomMic === id) B.roomMic = null;
  delete B.fx[id];
  if (B.phase === 'play' && B.g && B.g.ids.includes(id)) {
    GAMES[B.game].leave(B, B.g, id, now);
    settle(B, now);
  }
}

export function setConnected(B, id, on) {
  const p = P(B, id);
  if (p) p.on = on;
}

export function shown(B, id) {
  const p = P(B, id);
  if (!p) return null;
  const f = B.fx[id];
  return { name: f?.name || p.name, emoji: f?.emoji || p.emoji, badge: f?.badge || null };
}

export function setSettings(B, patch) {
  if (!patch || typeof patch !== 'object') return 'bad';
  if (MODES.includes(patch.mode)) {
    B.mode = patch.mode;
    if (B.mode !== 'hybrid') B.roomMic = null;
  }
  if (['auto', 'zh', 'en', 'both'].includes(patch.lang)) B.lang = patch.lang;
  if (GAMES[patch.pickedGame]) B.pickedGame = patch.pickedGame;
  if ('penalty' in patch) B.penalty = !!patch.penalty;
  if (patch.game && GAMES[patch.game] && patch.set && typeof patch.set === 'object') {
    B.gset[patch.game] = GAMES[patch.game].settle({ ...B.gset[patch.game], ...patch.set });
  }
  return null;
}

export function setWhere(B, id, where) {
  const p = P(B, id);
  if (!p || !['here', 'away'].includes(where)) return 'bad';
  p.where = where;
  if (where === 'away' && B.roomMic === id) B.roomMic = null;
  return null;
}

export function setRoomMic(B, id, on) {
  if (B.mode !== 'hybrid') return 'not-now';
  if (on) {
    const p = P(B, id);
    if (!p) return 'bad';
    p.where = 'here';
    B.roomMic = id;
  } else if (B.roomMic === id) B.roomMic = null;
  return null;
}

function expireFx(B) {
  for (const [id, f] of Object.entries(B.fx)) if (f.until <= B.played) delete B.fx[id];
}

export function startGame(B, now = Date.now(), rng = Math.random, opts = {}) {
  const id = opts.game || B.pickedGame;
  const G = GAMES[id];
  if (!G) return 'bad-game';
  B.players.forEach((p) => { if (p.on || p.bot) p.spectator = false; });
  let ids = opts.ids || seated(B).filter((p) => p.on || p.bot).map((p) => p.id);
  if (ids.length > MAX_PLAYERS) ids = ids.slice(0, MAX_PLAYERS);
  if (ids.length < G.min) return 'need-' + G.min;
  B.players.forEach((p) => { if (!ids.includes(p.id) && !opts.penalty) p.spectator = true; });
  const set0 = { ...B.gset[id], ...(opts.set || {}) };
  if (G.hostJudge && G.hostJudge(set0)) { ids = ids.filter((x) => x !== B.hostId); if (ids.length < G.min) return 'need-' + (G.min + 1); B.players.forEach((p) => { if (p.id === B.hostId) p.spectator = true; }); }
  const g = G.start(B, set0, ids, now, rng);
  if (typeof g === 'string') return g;
  g.ids = g.ids || ids;
  B.game = id;
  B.g = g;
  B.penaltyRun = !!opts.penalty;
  B.result = null;
  B.phase = 'play';
  return null;
}

export function startPenalty(B, now = Date.now(), rng = Math.random) {
  if (!B.penalty || B.phase !== 'done' || !B.result || !B.result.losers.length) return 'not-now';
  const live = B.result.losers.filter((id) => { const p = P(B, id); return p && (p.on || p.bot); });
  if (!live.length) return 'not-now';
  const targets = [...live].sort(() => rng() - 0.5).slice(0, 3);
  const ids = seated(B).filter((p) => p.on || p.bot).map((p) => p.id);
  const keep = B.result;
  const err = startGame(B, now, rng, { game: 'truth', penalty: true, ids, set: { targets, rounds: targets.length } });
  if (err) return err;
  B.prevResult = keep;
  return null;
}

export function settle(B, now = Date.now()) {
  if (B.phase !== 'play' || !B.g || !B.g.over) return false;
  const o = B.g.over;
  if (!B.penaltyRun) {
    for (const [id, pts] of Object.entries(o.pts || {})) {
      const p = P(B, id);
      if (p) p.score += pts;
    }
    B.played++;
    expireFx(B);
    B.history.push({ game: B.game, at: now, winners: o.winners || [], losers: o.losers || [], pts: o.pts || {} });
    if (B.history.length > 40) B.history.shift();
  }
  B.result = { game: B.game, penalty: B.penaltyRun, ...o };
  B.phase = 'done';
  return true;
}

export function backToLobby(B) {
  B.phase = 'lobby';
  B.game = null;
  B.g = null;
  B.result = null;
  B.penaltyRun = false;
  B.players.forEach((p) => { p.spectator = false; });
  B.players = B.players.filter((p) => p.on || p.bot);
}

export function resetScores(B) {
  B.players.forEach((p) => { p.score = 0; });
  B.history = [];
  B.played = 0;
  B.fx = {};
}

export function act(B, pid, m, now = Date.now(), rng = Math.random) {
  if (B.phase !== 'play' || !B.g) return 'not-now';
  if (!B.g.ids.includes(pid) && !(m && m.host && pid === B.hostId)) return 'not-playing';
  const err = GAMES[B.game].act(B, B.g, pid, m || {}, now, rng);
  if (!err) settle(B, now);
  return err;
}

export function hurry(B, now = Date.now()) {
  if (B.phase !== 'play' || !B.g) return 'not-now';
  const G = GAMES[B.game];
  if (!G.hurry) return 'not-now';
  const err = G.hurry(B, B.g, now, HURRY_MS);
  if (!err) settle(B, now);
  return err;
}

export function tick(B, now = Date.now(), rng = Math.random) {
  if (B.phase !== 'play' || !B.g) return false;
  const G = GAMES[B.game];
  let changed = G.tick(B, B.g, now, rng);
  if (G.bot(B, B.g, now, rng)) changed = true;
  if (settle(B, now)) changed = true;
  return changed;
}

export function publicView(B) {
  const G = B.game ? GAMES[B.game] : null;
  return {
    phase: B.phase,
    hostId: B.hostId,
    mode: B.mode,
    lang: B.lang,
    roomMic: B.roomMic,
    pickedGame: B.pickedGame,
    gset: B.phase === 'play' ? null : B.gset,
    penalty: B.penalty,
    players: B.players.map((p) => {
      const f = B.fx[p.id];
      return { id: p.id, name: f?.name || p.name, emoji: f?.emoji || p.emoji, badge: f?.badge || null, color: p.color, bot: p.bot, on: p.on, spectator: p.spectator, score: p.score, where: whereOf(B, p.id) };
    }),
    game: B.game,
    penaltyRun: B.penaltyRun,
    g: G && B.g ? { ids: B.g.ids, ...G.pub(B, B.g), hurryKey: G.hurryKey ? G.hurryKey(B, B.g) : null } : null,
    result: B.result,
    prevResult: B.penaltyRun ? B.prevResult || null : null,
    played: B.played,
    history: B.history.slice(-12).map((h) => ({ game: h.game })),
  };
}

export function privateView(B, pid) {
  if (B.phase !== 'play' || !B.g) return {};
  const G = GAMES[B.game];
  if (G.judgeView && B.g.judge && B.g.judge === pid) return G.judgeView(B, B.g);
  if (!B.g.ids.includes(pid)) return {};
  return G.priv(B, B.g, pid) || {};
}

export function cleanName(n) {
  return cleanText(n, 20) || 'Player';
}

export { clampInt, whereOf, applyFx };
