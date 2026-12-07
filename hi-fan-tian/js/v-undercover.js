import { t, addStrings, pickLang } from './i18n.js';
import { esc, patch, slots, onPick, onAct, votesHtml, revealVotes, pop, avatar, ring, seatNo } from './ui.js';
import { UC_PACKS } from './content-undercover.js';
import { roleCounts } from './g-undercover.js';

export const icon = '🕵️';
export const color = '#ff3d7f';
export const name = () => t('uc_name');
export const blurb = () => t('uc_blurb');

export const presets = () => [
  { id: 'free', icon: '🗣️', name: t('ucp_free'), desc: t('ucpd_free'), patch: { style: 'free', discussMin: 4, blanks: 0, multi: true } },
  { id: 'turns', icon: '🎤', name: t('ucp_turns'), desc: t('ucpd_turns'), patch: { style: 'turns', speakSecs: 20, blanks: 0, multi: true } },
  { id: 'blank', icon: '⬜', name: t('ucp_blank'), desc: t('ucpd_blank'), patch: { style: 'free', discussMin: 4, blanks: 1, guess: true, multi: true } },
  { id: 'quick', icon: '⚡', name: t('ucp_quick'), desc: t('ucpd_quick'), patch: { style: 'free', discussMin: 2, blanks: 0, multi: true } },
];

let peek = false;
let pointSel = [];

export function settingsUI(s, n, mode) {
  const rows = [
    { k: 'style', type: 'seg', label: t('uc_style'), opts: [['free', t('ucp_free')], ['turns', t('ucp_turns')]], val: s.style },
    ...(s.style === 'free' ? [{ k: 'discussMin', type: 'step', label: t('uc_discussMin'), min: 1, max: 15, val: s.discussMin, fmt: (v) => t('mins', { n: v }) }] : []),
    { k: 'custom', type: 'pair', label: t('uc_custom'), sub: t('uc_customSub'), val: s.custom },
    { k: 'speakSecs', type: 'step', label: t('uc_speak'), min: 8, max: 90, step: 4, val: s.speakSecs, fmt: (v) => t('secs', { n: v }) },
    { k: 'voteSecs', type: 'step', label: t('uc_vote'), sub: t('uc_voteSub'), list: [0, 20, 30, 45, 60, 90], val: s.voteSecs, fmt: (v) => (v ? t('secs', { n: v }) : t('uc_noTimer')) },
    { k: 'uc', type: 'step', label: t('uc_count'), sub: t('uc_countSub'), min: 0, max: 12, val: s.uc, fmt: (v) => (v ? v : t('uc_auto')) },
    { k: 'blanks', type: 'step', label: t('uc_blanks'), sub: t('uc_blanksSub'), min: 0, max: 4, val: s.blanks, fmt: (v) => (v ? v : t('off')) },
    { k: 'reveal', type: 'tog', label: t('uc_reveal'), sub: t('uc_revealSub'), val: s.reveal },
    { k: 'guess', type: 'tog', label: t('uc_guessSet'), sub: t('uc_guessSub'), val: s.guess },
    { k: 'multi', type: 'tog', label: t('uc_multi'), sub: t('uc_multiSub'), val: s.multi },
  ];
  if (mode !== 'offline') rows.push({ k: 'typed', type: 'tog', label: t('uc_typed'), sub: t('uc_typedSub'), val: s.typed });
  if (mode === 'offline') rows.push({ k: 'pointVote', type: 'tog', label: t('uc_point'), sub: t('uc_pointSub'), val: s.pointVote });
  rows.push({ k: 'packs', type: 'chips', label: t('uc_packs'), opts: UC_PACKS.map((p) => [p.id, pickLang(p)]), val: s.packs });
  return rows;
}

export function lineup(s, n) {
  if (n < 3) return '';
  const { uc, blanks } = roleCounts(n, s);
  return `<div class="lineup"><span>👥 ${t('uc_civ')} × ${n - uc - blanks}</span><span>🕵️ ${t('uc_ucName')} × ${uc}</span>${blanks ? `<span>⬜ ${t('uc_blank')} × ${blanks}</span>` : ''}</div>`;
}

export function rules() { return t('uc_rules'); }

const sp = (g) => (g.turn ? g.turn.order[g.turn.i] : null);

export function title(c) {
  const g = c.g;
  const sub = t('uc_sub', { r: g.round || 1, n: g.alive.length, uc: g.nUc });
  switch (g.phase) {
    case 'deal': return { title: t('uc_tDeal'), sub: t('uc_subDeal', { uc: g.nUc, b: g.nBlank }) };
    case 'discuss': return { title: t('uc_tDiscuss'), sub };
    case 'pkfree': return { title: t('uc_tPkFree'), sub };
    case 'speak': return { title: t('uc_tSpeak', { name: c.name(sp(g)) }), sub };
    case 'pk': return { title: t('uc_tPk'), sub };
    case 'vote': return { title: g.pk ? t('uc_tPkVote') : t('uc_tVote'), sub };
    case 'point': return { title: t('uc_tPoint'), sub };
    case 'pkintro': return { title: t('uc_tTie'), sub };
    case 'reveal': return { title: t('uc_tReveal'), sub };
    case 'guess': return { title: t('uc_tGuess'), sub };
    default: return { title: name(), sub };
  }
}

export const phaseKey = (c) => `${c.g.round}:${c.g.turn ? c.g.turn.i : ''}`;

export function turnOf(c) {
  const g = c.g;
  if ((g.phase !== 'speak' && g.phase !== 'pk') || !g.turn) return null;
  return { id: g.turn.order[g.turn.i], next: g.turn.order[g.turn.i + 1] || null, what: g.phase === 'pk' ? t('uc_pkSay') : t('uc_turnWhat'), key: `${g.round}:${g.phase}:${g.turn.i}` };
}

export function card(c) {
  const g = c.g;
  if (g.phase === 'deal') return { icon: '🕵️', title: t('uc_name'), sub: t('uc_subDeal', { uc: g.nUc, b: g.nBlank }) };
  if (g.phase === 'discuss') return { icon: '🗣️', title: t('uc_tcDiscuss', { r: g.round }), sub: t('uc_tcDiscussSub', { m: g.set.discussMin }) };
  if (g.phase === 'speak' && g.turn && g.turn.i === 0) return { icon: '🎤', title: t('uc_tcTurns', { r: g.round }), sub: t('uc_tcTurnsSub') };
  if (g.phase === 'vote') return { icon: '🗳️', title: g.pk ? t('uc_tPkVote') : t('uc_tVote'), sub: t('uc_tcVoteSub') };
  if (g.phase === 'pkintro') return { icon: '⚖️', title: t('uc_tTie'), sub: t('uc_tieHint'), tone: 'danger' };
  return null;
}

export function narration(c) {
  const g = c.g;
  if (g.phase === 'deal') return { seq: ['uc_deal'], sub: t('uc_nDeal') };
  if (g.phase === 'discuss') return { seq: ['uc_discuss'], sub: t('uc_tcDiscussSub', { m: g.set.discussMin }) };
  if (g.phase === 'speak' && g.turn) return g.turn.i === 0 ? { seq: ['uc_turns', `n${seatNo(g, sp(g))}`, 'speak'], sub: t('uc_nTurn', { name: c.rawName(sp(g)) }) } : { seq: [`n${seatNo(g, sp(g))}`, 'speak'], sub: t('uc_nTurn', { name: c.rawName(sp(g)) }) };
  if (g.phase === 'pk' && g.turn) return { seq: [`n${seatNo(g, sp(g))}`, 'speak'], sub: t('uc_nTurn', { name: c.rawName(sp(g)) }) };
  if (g.phase === 'vote') return { seq: ['uc_vote'], sub: t('uc_nVote') };
  if (g.phase === 'pkintro') return { seq: ['tie'], sub: t('uc_nTie') };
  if (g.phase === 'guess') return { seq: ['uc_guess'], sub: t('uc_guessHint') };
  return '';
}

let revealStage = '';
export function onPhase(c) {
  const g = c.g;
  if (g.phase === 'deal') { peek = false; pointSel = []; }
  if ((g.phase === 'speak' || g.phase === 'pk') && sp(g) === c.me) { c.sfx('turn'); c.buzz(60); }
  if (g.phase === 'vote') { c.sfx('vote'); pointSel = []; }
  if (g.phase === 'pkintro') c.sfx('bad');
  if (g.phase === 'reveal') {
    revealStage = 'votes';
    setTimeout(() => {
      revealStage = 'flip';
      const L = c.g.last;
      c.sfx(L && L.out.length ? 'bad' : 'good');
      if (L) c.narrate(L.out.length ? { seq: [...L.out.map((x) => `n${seatNo(c.g, x)}`), 'uc_out'], sub: t('uc_nOut', { names: L.out.map(c.rawName).join('、') }) } : { seq: ['uc_none'], sub: t('uc_nNone') });
      c.rerender();
    }, 1600);
  }
}

function wordChip(c) {
  const pv = c.priv;
  if (!pv.playing) return '';
  const val = pv.blank ? t('uc_blankWord') : esc(c.W(pv.word));
  return `<div class="wordchip ${peek ? '' : 'hide'}" data-a="peek"><span class="wl">${peek ? t('uc_yourWord') : t('uc_tapPeek')}</span><span class="wv">${peek ? val : '••••'}</span></div>`;
}

function bigWord(c) {
  const pv = c.priv;
  if (!pv.playing) return c.display ? '' : `<div class="hint">${t('spectating')}</div>`;
  const val = pv.blank ? t('uc_blankWord') : esc(c.W(pv.word));
  return `<div class="wordcard ${pv.blank && peek ? 'blank' : ''} ${peek ? 'flip' : 'hide'}" data-a="peek"><span class="wl">${peek ? t('uc_yourWord') : t('uc_tapPeek')}</span><span class="wv">${peek ? val : '••••'}</span></div>`;
}

function clueLog(c) {
  const g = c.g;
  const rows = [];
  g.clues.forEach((r, i) => {
    const ents = Object.entries(r).filter(([k]) => k !== 'pk');
    if (!ents.length) return;
    rows.push(`<div class="r">${r.pk ? t('uc_pkClues') : t('uc_roundN', { n: g.round - (g.clues.length - 1 - i) })}</div>`);
    for (const [id, text] of ents) rows.push(`<div><b>${seatNo(g, id)}号 ${esc(c.name(id))}</b><span>${esc(text)}</span></div>`);
  });
  return rows.length ? `<div class="card"><h3>${t('uc_clues')}</h3><div class="cluelog">${rows.reverse().join('')}</div></div>` : '';
}

function roleName(r) { return r === 'civ' ? t('uc_civ') : r === 'uc' ? t('uc_ucName') : r === 'blank' ? t('uc_blank') : t('uc_outHidden'); }

function outInfo(c, id) {
  const o = c.g.out.find((x) => x.id === id);
  if (!o) return '';
  return roleName(o.role);
}

function nowLine(c) {
  const g = c.g;
  const me = c.me;
  const alive = g.alive.includes(me);
  if (c.display) return '';
  if (!c.priv.playing) return `<div class="now-line idle">${t('spectating')}</div>`;
  if (!alive && g.phase !== 'deal') return `<div class="now-line idle">${t('uc_nowDead')}</div>`;
  const map = {
    deal: c.priv.ready ? t('uc_nowWaitReady') : t('uc_nowDeal'),
    discuss: c.mode === 'online' ? t('uc_nowDiscussOnline') : t('uc_nowDiscussRoom'),
    pkfree: g.pk && g.pk.ids.includes(me) ? t('uc_nowPkMe') : t('uc_nowPkOther'),
    speak: sp(g) === me ? t('uc_yourTurn') : t('uc_nowListen', { name: c.name(sp(g)) }),
    pk: sp(g) === me ? t('uc_pkSay') : t('uc_nowListen', { name: c.name(sp(g)) }),
    vote: g.vote && g.vote.voters.includes(me) ? (c.priv.vote ? t('uc_nowVoted') : t('uc_nowVote')) : t('uc_pkNoVote'),
    point: c.host ? t('uc_pointHost', { n: g.slots }) : t('uc_pointWait'),
    pkintro: t('uc_tieHint'),
    reveal: t('uc_nowReveal'),
    guess: g.guessers.includes(me) && !g.guessed[me] ? t('uc_nowGuess') : t('uc_nowWaitGuess'),
  };
  const mine = (g.phase === 'speak' || g.phase === 'pk') && sp(g) === me || g.phase === 'vote' && !c.priv.vote && g.vote?.voters.includes(me) || g.phase === 'deal' && !c.priv.ready;
  return `<div class="now-line ${mine ? '' : 'idle'}">${map[g.phase] || ''}</div>`;
}

function centerHtml(c) {
  const g = c.g;
  const me = c.me;
  const left = Math.max(0, Math.ceil((g.deadline - c.now()) / 1000));
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  switch (g.phase) {
    case 'deal': return `<div class="ctr-title">${t('uc_tDeal')}</div><div class="ctr-sub">${t('everyoneIn', { n: g.ready.length, m: g.ids.length })}</div>`;
    case 'discuss': case 'pkfree': {
      const rv = g.readyVote || [];
      const mine = rv.includes(me);
      return `<div class="ctr-sub">${g.phase === 'pkfree' ? t('uc_tPkFree') : t('uc_tDiscuss')}</div><div class="big-timer ${left <= 15 ? 'warn' : ''}" id="ucClock">${mmss}</div><div class="ctr-sub">${t('uc_readyN', { n: rv.length, m: g.alive.length })}</div>${g.alive.includes(me) ? `<button class="btn small ${mine ? 'good' : 'gold'} ctl" data-a="readyvote">${mine ? '✓ ' + t('uc_readyVoteOn') : t('uc_readyVote')}</button>` : ''}${c.host ? `<div class="row ctl"><button class="btn small ghost" data-a="extend">+1 ${t('uc_min')}</button><button class="btn small ghost" data-a="next">${t('uc_voteNow')}</button></div>` : ''}`;
    }
    case 'speak': case 'pk': {
      const cur = sp(g);
      const p = c.P(cur);
      return `${avatar(p, 'spk')}<div class="ctr-title">${seatNo(g, cur)}号 ${esc(c.name(cur))}</div><div class="ctr-sub">${cur === me ? t('uc_yourTurn') : g.phase === 'pk' ? t('uc_pkSay') : c.mode === 'offline' || c.where(cur) === 'here' ? t('uc_saysAloud') : t('uc_saysVoice')}</div>`;
    }
    case 'vote': return `<div class="ctr-title">🗳️ ${g.pk ? t('uc_tPkVote') : t('uc_tVote')}</div><div class="ctr-sub">${t('everyoneIn', { n: g.vote.voted.length, m: g.vote.voters.length })}</div>`;
    case 'point': return `<div class="ctr-title">${t('uc_pointMsg')}</div>`;
    case 'pkintro': return `<div class="ctr-title">⚖️ ${t('uc_tTie')}</div><div class="ctr-sub">${esc(g.pk.ids.map((x) => `${seatNo(g, x)}号`).join(' vs '))}</div>`;
    case 'reveal': {
      const L = g.last;
      if (revealStage !== 'flip') return `<div class="ctr-title">🗳️ ${t('uc_tReveal')}</div><div class="ctr-sub">…</div>`;
      if (!L.out.length) return `<div class="ctr-title">${L.pkRound ? t('uc_stillTie') : t('uc_noneOut')}</div>`;
      return L.out.map((id) => {
        const o = g.out.find((x) => x.id === id);
        return `<div class="out-card flip ${o && o.role ? o.role : ''}"><div class="ctr-sub">${seatNo(g, id)}号 ${esc(c.name(id))} ${t('uc_outShort')}</div><div class="oc-role">${o && o.role ? (o.role === 'civ' ? '👥 ' : o.role === 'uc' ? '🕵️ ' : '⬜ ') + roleName(o.role) : '❓ ' + t('uc_outHidden')}</div></div>`;
      }).join('');
    }
    case 'guess': return `<div class="ctr-title">🎯 ${t('uc_tGuess')}</div><div class="ctr-sub">${esc(g.guessers.map(c.name).join('、'))}</div>`;
    default: return '';
  }
}

function seatOpts(c, id) {
  const g = c.g;
  const hiding = g.phase === 'reveal' && revealStage !== 'flip' && g.last && g.last.out.includes(id);
  const alive = g.alive.includes(id) || hiding;
  const spk = sp(g);
  const voting = g.phase === 'vote' && g.vote;
  const canVote = voting && g.vote.voters.includes(c.me);
  const showVotes = (g.phase === 'reveal' || g.phase === 'pkintro' || g.phase === 'guess') && g.last;
  const cls = [
    alive ? '' : 'dead',
    (g.phase === 'speak' || g.phase === 'pk') && id === spk ? 'spot' : '',
    voting && g.vote.voted.includes(id) ? 'voted' : '',
    (g.phase === 'discuss' || g.phase === 'pkfree') && (g.readyVote || []).includes(id) ? 'voted' : '',
    voting && c.priv.vote === id ? 'chosen' : '',
    g.phase === 'point' && pointSel.includes(id) ? 'chosen' : '',
    showVotes && g.last.out.includes(id) && (g.phase !== 'reveal' || revealStage === 'flip') ? 'out-now' : '',
    g.phase === 'deal' && g.ready?.includes(id) ? 'voted' : '',
    g.pk && g.pk.ids.includes(id) && (g.phase === 'pk' || g.phase === 'vote' || g.phase === 'pkfree') ? 'pk-cand' : '',
  ].join(' ');
  const pick = (canVote && g.vote.cands.includes(id) && id !== c.me) || (g.phase === 'point' && c.host && alive);
  const lastClue = g.set.style !== 'free' && g.clues.length ? g.clues[g.clues.length - 1][id] : '';
  const sub = !alive ? outInfo(c, id) : lastClue ? `“${lastClue}”` : '';
  return { cls, sub: esc(sub), pick, extra: showVotes ? votesHtml(c, g.last, id) : '' };
}

let cur = null;
export function render(c) {
  cur = c;
  const g = c.g;
  const s = slots(c.stage, 'uc:' + g.phase, ['now', 'word', 'table', 'ctl', 'log']);
  onAct(c.stage, (a) => act(c, a));
  onPick(c.stage, (id) => pickSeat(c, id));
  c.timer(g.phase === 'discuss' || g.phase === 'pkfree' ? 0 : g.deadline, g.phase === 'speak' || g.phase === 'pk' ? g.turn?.secs * 1000 : g.phase === 'vote' ? g.set.voteSecs * 1000 : 0);
  const me = c.me;
  const typed = g.set.typed && g.set.style === 'turns' && c.mode !== 'offline' && c.where(me) === 'away';
  patch(s.now, nowLine(c));
  patch(s.word, g.phase === 'deal' ? bigWord(c) : wordChip(c));
  const changed = patch(s.table, ring(c, g.ids, { seatOpts: (id) => seatOpts(c, id), center: centerHtml(c) }));
  if (changed && g.phase === 'reveal' && revealStage === 'votes' && !s.table._rv) { s.table._rv = true; revealVotes(s.table); }
  if (g.phase !== 'reveal') s.table._rv = false;
  let ctl = '';
  if (g.phase === 'deal' && c.priv.playing) ctl = `<div class="actions ctl"><button class="btn big ${c.priv.ready ? 'ghost' : 'hot'}" data-a="ready" ${c.priv.ready ? 'disabled' : ''}>${c.priv.ready ? t('uc_readyDone') : t('uc_ready')}</button></div>`;
  else if ((g.phase === 'speak' || g.phase === 'pk') && sp(g) === me) ctl = typed ? `<div class="inputrow ctl"><input id="clueIn" maxlength="40" placeholder="${esc(t('uc_cluePh'))}" autocomplete="off"><button class="btn hot" data-a="clue">${t('uc_send')}</button></div><div class="actions ctl"><button class="btn ghost" data-a="done">${t('uc_doneVoice')}</button></div>` : `<div class="actions ctl"><button class="btn big hot" data-a="done">${t('uc_done')}</button></div>`;
  else if ((g.phase === 'speak' || g.phase === 'pk') && c.host) ctl = `<div class="actions ctl"><button class="btn small ghost" data-a="skip">${t('hostSkip')}</button></div>`;
  else if (g.phase === 'vote' && g.vote.voters.includes(me)) ctl = `<div class="actions ctl"><button class="btn ghost ${c.priv.vote === 'x' ? 'gold' : ''}" data-a="abstain">${t('uc_abstain')}</button>${c.host && !g.set.voteSecs ? `<button class="btn small ghost" data-a="next">${t('uc_closeVote')}</button>` : ''}</div>`;
  else if (g.phase === 'vote' && c.host && !g.set.voteSecs) ctl = `<div class="actions ctl"><button class="btn small ghost" data-a="next">${t('uc_closeVote')}</button></div>`;
  else if (g.phase === 'point' && c.host) ctl = `<div class="actions ctl"><button class="btn ghost" data-a="pnone">${t('uc_nobody')}</button><button class="btn hot" data-a="pok" ${pointSel.length ? '' : 'disabled'}>${t('uc_confirmOut')}</button></div>`;
  else if ((g.phase === 'reveal' || g.phase === 'pkintro') && c.host) ctl = `<div class="actions ctl"><button class="btn small ghost" data-a="next">${t('next')}</button></div>`;
  else if (g.phase === 'guess' && g.guessers.includes(me) && !g.guessed[me]) ctl = `<div class="inputrow ctl"><input id="guessIn" maxlength="30" placeholder="${esc(t('uc_guessPh'))}" autocomplete="off"><button class="btn hot" data-a="guess">${t('uc_send')}</button></div>`;
  const ck = `${g.phase}:${g.round}:${g.turn ? g.turn.i : ''}:${c.priv.ready}:${c.priv.vote}:${pointSel.join()}:${g.guessed && g.guessed[me] ? 1 : 0}:${c.host}`;
  if (s.ctl._k !== ck) { s.ctl._k = ck; patch(s.ctl, ctl); if (ctl.includes('clueIn')) setTimeout(() => document.getElementById('clueIn')?.focus(), 60); }
  patch(s.log, g.set.style === 'turns' ? clueLog(c) : '');
  if (c.stage._fresh) pop(s.table);
  if ((g.phase === 'discuss' || g.phase === 'pkfree') && !s.table._clk) {
    s.table._clk = setInterval(() => {
      const el = document.getElementById('ucClock');
      if (!el) { clearInterval(s.table._clk); s.table._clk = 0; return; }
      const left = Math.max(0, Math.ceil((cur.g.deadline - cur.now()) / 1000));
      el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      el.classList.toggle('warn', left <= 15);
    }, 1000);
  }
}

function act(c, a) {
  if (a === 'peek') { peek = !peek; c.sfx('tap'); c.rerender(); return; }
  if (a === 'ready') { peek = false; c.send({ a: 'ready' }); return; }
  if (a === 'readyvote') { c.sfx('tap'); c.send({ a: 'readyvote' }); return; }
  if (a === 'extend') { c.send({ a: 'extend', host: true }); return; }
  if (a === 'done') { c.send({ a: 'done' }); return; }
  if (a === 'skip') { c.send({ a: 'done', host: true }); return; }
  if (a === 'clue') {
    const v = document.getElementById('clueIn')?.value || '';
    if (!v.trim()) { c.send({ a: 'done' }); return; }
    c.send({ a: 'clue', text: v });
    return;
  }
  if (a === 'abstain') { c.send({ a: 'vote', target: 'x' }); return; }
  if (a === 'next') { c.send({ a: 'next', host: true }); return; }
  if (a === 'pnone') { c.send({ a: 'point', ids: [], host: true }); return; }
  if (a === 'pok') { c.send({ a: 'point', ids: pointSel, host: true }); pointSel = []; return; }
  if (a === 'guess') {
    const v = document.getElementById('guessIn')?.value || '';
    if (v.trim()) c.send({ a: 'guess', text: v });
  }
}

function pickSeat(c, id) {
  const g = c.g;
  if (g.phase === 'vote') { c.sfx('vote'); c.send({ a: 'vote', target: id }); return; }
  if (g.phase === 'point' && c.host) {
    if (pointSel.includes(id)) pointSel = pointSel.filter((x) => x !== id);
    else pointSel = [...pointSel, id].slice(-g.slots);
    c.sfx('tap');
    c.rerender();
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'clueIn') document.querySelector('[data-a="clue"]')?.click();
  if (e.target.id === 'guessIn') document.querySelector('[data-a="guess"]')?.click();
});

export function resultHero(c, r) {
  const civ = esc(c.W(r.civ));
  const uw = esc(c.W(r.uw));
  const head = r.thief ? t('uc_thief', { name: esc(c.name(r.thief)) }) : r.win === 'civ' ? t('uc_civWin') : t('uc_ucWin');
  return `<div class="rh">${head}</div><div class="rs">${t('uc_words', { civ, uw })}</div>`;
}

export function resultDetail(c, r) {
  const by = { civ: [], uc: [], blank: [] };
  for (const [id, role] of Object.entries(r.roles)) if (c.P(id)) by[role].push(id);
  const sec = (k, label) => (by[k].length ? `<div><h3>${label}</h3><div class="ptlist">${by[k].map((id) => `<div>${avatar(c.P(id))}<span class="nm">${esc(c.name(id))}</span></div>`).join('')}</div></div>` : '');
  return `<div class="card">${sec('uc', '🕵️ ' + t('uc_ucName'))}${sec('blank', '⬜ ' + t('uc_blank'))}${sec('civ', '👥 ' + t('uc_civ'))}</div>`;
}

addStrings({
  zh: {
    uc_name: '谁是卧底',
    uc_tDiscuss: '自由讨论',
    uc_tPkFree: '平票 PK 讨论',
    uc_tcDiscuss: '第 {r} 轮 · 自由讨论',
    uc_tcDiscussSub: '{m} 分钟内聊聊你的词，别说太明显',
    uc_tcTurns: '第 {r} 轮 · 轮流描述',
    uc_tcTurnsSub: '一人一句，按顺序来',
    uc_tcVoteSub: '点头像投出你怀疑的人',
    uc_nowDead: '你已出局，可以继续看，但别透露哦 🤐',
    uc_nowWaitReady: '等其他人看完词…',
    uc_nowDeal: '👇 点卡片偷看你的词，记住后点「记住了」',
    uc_nowDiscussOnline: '在语音里聊你的词，觉得可以投票了就点「准备投票」',
    uc_nowDiscussRoom: '当面聊你的词，觉得可以投票了就点「准备投票」',
    uc_nowPkMe: '你在 PK！在语音或当面为自己辩护',
    uc_nowPkOther: '听平票的人辩护，准备好就点「准备投票」',
    uc_nowListen: '听 {name} 描述',
    uc_nowVoted: '已投票，可以改票，等其他人…',
    uc_nowVote: '👇 点你怀疑的人投票',
    uc_nowReveal: '看看投票结果…',
    uc_nowGuess: '你可以猜一次平民的词！',
    uc_nowWaitGuess: '等白板猜词…',
    uc_readyN: '{n}/{m} 人准备投票',
    uc_readyVote: '准备投票',
    uc_readyVoteOn: '已准备',
    uc_min: '分钟',
    uc_voteNow: '直接投票',
    uc_outShort: '出局',
    ucp_free: '自由讨论',
    ucpd_free: '大家一起聊 4 分钟再投票，最自然',
    ucp_turns: '经典轮流',
    ucpd_turns: '一人一句轮流描述，电视节目玩法',
    ucp_blank: '白板乱斗',
    ucpd_blank: '加一个没有词的白板，出局还能猜词翻盘',
    ucp_quick: '快速局',
    ucpd_quick: '只讨论 2 分钟，节奏快',
    uc_style: '玩法',
    uc_discussMin: '讨论时间',
    uc_custom: '自己出词',
    uc_customSub: '平民词 / 卧底词，留空就用词库',
    uc_civPh: '平民词',
    uc_ucPh: '卧底词',
    uc_blurb: '大家聊自己的词，找出拿到不同词的卧底',
    uc_speak: '每人发言时间',
    uc_vote: '投票时间',
    uc_voteSub: '不限时：等所有人投完，房主可以提早结束',
    uc_noTimer: '不限时',
    uc_closeVote: '房主：结束投票',
    uc_count: '卧底人数',
    uc_countSub: '自动：约每 6 人 1 个',
    uc_auto: '自动',
    uc_blanks: '白板人数',
    uc_blanksSub: '白板没有词，和卧底同一阵营',
    uc_reveal: '出局公布身份',
    uc_revealSub: '关掉更刺激：到最后才揭晓',
    uc_guessSet: '猜词翻盘',
    uc_guessSub: '出局的白板猜中平民的词，卧底阵营就赢',
    uc_voteMsgTv: '谁是卧底？大家投票中（本轮出局 {n} 人）',
    uc_multi: '大局加速',
    uc_multiSub: '16 人以上每轮淘汰多人，发言时间自动缩短',
    uc_typed: '线上可打字描述',
    uc_typedSub: '轮到你时可以打一句描述，留在记录里',
    uc_point: '现场指认',
    uc_pointSub: '大家数 3-2-1 一起指，房主在手机上点出局的人',
    uc_packs: '词库',
    uc_civ: '平民',
    uc_ucName: '卧底',
    uc_blank: '白板',
    uc_sub: '第{r}轮 · 剩{n}人 · {uc}个卧底',
    uc_tDeal: '看你的词',
    uc_subDeal: '本局 {uc} 个卧底 · {b} 个白板',
    uc_tSpeak: '{name} 发言中',
    uc_tPk: '平票 PK 发言',
    uc_tVote: '投票时间',
    uc_tPkVote: 'PK 投票',
    uc_tPoint: '现场指认',
    uc_tTie: '平票！',
    uc_tReveal: '投票结果',
    uc_tGuess: '猜词翻盘',
    uc_nDeal: '请大家查看自己的词，不要让别人看到。',
    uc_nTurn: '请{name}发言。',
    uc_nVote: '描述结束，请投票。',
    uc_nTie: '平票！进入PK。',
    uc_nOut: '{names}出局。',
    uc_nNone: '本轮无人出局。',
    uc_tapPeek: '点一下查看你的词（别让人看到）',
    uc_yourWord: '你的词',
    uc_blankWord: '你是白板（没有词）',
    uc_dealHint: '记住你的词。你不知道自己是平民还是卧底！',
    uc_ready: '记住了 ✓',
    uc_readyDone: '等其他人…',
    uc_yourTurn: '轮到你了！用一句话描述你的词，别太明显。',
    uc_turnWhat: '用一句话描述你的词，别太明显',
    uc_pkSay: 'PK：再说一句为自己辩护',
    uc_saysAloud: '正在大声描述 🗣️',
    uc_saysVoice: '正在语音描述 🎙️',
    uc_cluePh: '一句描述（可选），不能说出词',
    uc_send: '发送',
    uc_doneVoice: '我用语音说完了 ✓',
    uc_done: '我说完了 ✓',
    uc_clues: '描述记录',
    uc_roundN: '第 {n} 轮',
    uc_pkClues: 'PK 发言',
    uc_voteMsg: '你觉得谁是卧底？（本轮出局 {n} 人）',
    uc_pkVoteMsg: 'PK 投票：只能投给平票的人',
    uc_voteHint: '点一个头像投票，可以改票',
    uc_pkNoVote: 'PK 中的人不能投票',
    uc_deadNoVote: '你已出局，看大家投票',
    uc_abstain: '弃票',
    uc_pointMsg: '3、2、1，大家一起指！',
    uc_pointHost: '点选票数最多的人（最多 {n} 个），然后确认',
    uc_pointWait: '房主会点出被指最多的人',
    uc_nobody: '平票，没人出局',
    uc_confirmOut: '确认出局',
    uc_tieMsg: '{names} 平票！',
    uc_tieHint: '他们再各说一句，其他人重新投票。',
    uc_outMsg: '{names} 出局',
    uc_stillTie: '还是平票，本轮无人出局',
    uc_noneOut: '没有人投票，本轮无人出局',
    uc_outHidden: '身份保密',
    uc_tGuessTitle: '猜词翻盘',
    uc_guessMsg: '{names} 可以猜平民的词！',
    uc_guessHint: '猜中了，卧底阵营直接获胜。',
    uc_guessPh: '平民的词是…',
    uc_thief: '🎯 {name} 猜中了词，卧底阵营翻盘！',
    uc_civWin: '👥 平民胜利！卧底全部被找出',
    uc_ucWin: '🕵️ 卧底胜利！成功潜伏到最后',
    uc_words: '平民的词：<b>{civ}</b> · 卧底的词：<b>{uw}</b>',
    uc_rules: `<h3>目标</h3><p>大部分人是<b>平民</b>，拿到同一个词；少数人是<b>卧底</b>，拿到一个相似但不同的词。<b>你不知道自己是哪一边</b>，要从别人的描述里猜。</p>
<h3>流程</h3><ul><li><b>看词</b>：偷偷看自己的词。</li><li><b>轮流发言</b>：按顺序每人用一句话描述自己的词，不能直接说出来，也不要太明显（卧底会听出来）。</li><li><b>投票</b>：所有人同时投票，结果一起公布，看得到谁投了谁。得票最多的出局。</li><li><b>平票 PK</b>：平票的人各再说一句，其他人只能在他们之间重新投票；还平票就没人出局。</li></ul>
<h3>胜负</h3><ul><li>卧底（和白板）全部出局：平民赢。</li><li>卧底撑到只剩 3 人，或卧底人数不少于平民：卧底赢。</li><li><b>猜词翻盘</b>（可选，需要白板）：白板出局时能猜一次平民的词，猜中就翻盘。</li></ul>
<h3>白板</h3><p>白板没有词，要靠听别人描述来混过去，跟卧底同一阵营。</p>
<h3>线下 / 混合</h3><p>线下大家面对面说话，手机只负责发词、轮流计时和投票，也可以开“现场指认”。混合模式下，线上的人用语音，现场的人对着房间麦说。</p>`,
  },
  en: {
    uc_name: 'Undercover',
    uc_tDiscuss: 'Free talk',
    uc_tPkFree: 'Tie-break talk',
    uc_tcDiscuss: 'Round {r} · Free talk',
    uc_tcDiscussSub: '{m} minutes to talk about your word, without giving it away',
    uc_tcTurns: 'Round {r} · Take turns',
    uc_tcTurnsSub: 'One line each, in order',
    uc_tcVoteSub: 'Tap the player you suspect',
    uc_nowDead: 'You are out. Keep watching, but no spoilers 🤐',
    uc_nowWaitReady: 'Waiting for others to check their word…',
    uc_nowDeal: '👇 Tap the card to peek, then tap Got it',
    uc_nowDiscussOnline: 'Talk about your word on voice. Tap Ready to vote when you are',
    uc_nowDiscussRoom: 'Talk about your word face to face. Tap Ready to vote when you are',
    uc_nowPkMe: 'You are in the tie-break! Defend yourself',
    uc_nowPkOther: 'Hear the tied players out, then tap Ready to vote',
    uc_nowListen: 'Listen to {name}',
    uc_nowVoted: 'Voted. You can change it while others finish…',
    uc_nowVote: '👇 Tap who you suspect',
    uc_nowReveal: 'Here come the votes…',
    uc_nowGuess: 'You get one guess at the civilian word!',
    uc_nowWaitGuess: 'Waiting for the Blank to guess…',
    uc_readyN: '{n}/{m} ready to vote',
    uc_readyVote: 'Ready to vote',
    uc_readyVoteOn: 'Ready',
    uc_min: 'min',
    uc_voteNow: 'Vote now',
    uc_outShort: 'is out',
    ucp_free: 'Free talk',
    ucpd_free: 'Everyone chats for 4 minutes, then votes. Most natural',
    ucp_turns: 'Classic turns',
    ucpd_turns: 'One line each, in turn. The TV-show way',
    ucp_blank: 'Blank chaos',
    ucpd_blank: 'Add a wordless Blank who can steal the win',
    ucp_quick: 'Quick round',
    ucpd_quick: 'Just 2 minutes of talk. Fast and fun',
    uc_style: 'Style',
    uc_discussMin: 'Discussion time',
    uc_custom: 'Your own words',
    uc_customSub: 'Civilian word / undercover word. Leave empty to use the packs',
    uc_civPh: 'Civilian word',
    uc_ucPh: 'Undercover word',
    uc_blurb: 'Talk about your word and find who got a different one',
    uc_speak: 'Speaking time each',
    uc_vote: 'Voting time',
    uc_voteSub: 'No limit: wait for everyone; the host can close the vote',
    uc_noTimer: 'No limit',
    uc_closeVote: 'Host: close the vote',
    uc_count: 'Undercovers',
    uc_countSub: 'Auto: about 1 per 6 players',
    uc_auto: 'Auto',
    uc_blanks: 'Blanks',
    uc_blanksSub: 'Blanks get no word and side with the undercovers',
    uc_reveal: 'Reveal roles when out',
    uc_revealSub: 'Turn off for more tension: all revealed at the end',
    uc_guessSet: 'Word-guess comeback',
    uc_guessSub: 'An eliminated blank who guesses the civilian word wins it for the undercover side',
    uc_voteMsgTv: 'Who is the undercover? Voting now ({n} out this round)',
    uc_multi: 'Big-table speed-up',
    uc_multiSub: 'From 16 players, more are voted out each round and speaking time shrinks',
    uc_typed: 'Typed clues online',
    uc_typedSub: 'On your turn you can type a line, kept in the clue log',
    uc_point: 'Point in person',
    uc_pointSub: 'Count 3-2-1 and point together. The host taps who is out',
    uc_packs: 'Word packs',
    uc_civ: 'Civilian',
    uc_ucName: 'Undercover',
    uc_blank: 'Blank',
    uc_sub: 'Round {r} · {n} left · {uc} undercover',
    uc_tDeal: 'Check your word',
    uc_subDeal: '{uc} undercover · {b} blank this game',
    uc_tSpeak: '{name} is speaking',
    uc_tPk: 'Tie-break speeches',
    uc_tVote: 'Vote',
    uc_tPkVote: 'Tie-break vote',
    uc_tPoint: 'Point together',
    uc_tTie: 'It’s a tie!',
    uc_tReveal: 'Vote result',
    uc_tGuess: 'Comeback guess',
    uc_nDeal: 'Everyone, check your word. Keep it secret.',
    uc_nTurn: '{name}, your turn to speak.',
    uc_nVote: 'Time to vote.',
    uc_nTie: 'It is a tie. Tie-break round.',
    uc_nOut: '{names} is out.',
    uc_nNone: 'Nobody is out this round.',
    uc_tapPeek: 'Tap to see your word (keep it hidden)',
    uc_yourWord: 'Your word',
    uc_blankWord: 'You are Blank (no word)',
    uc_dealHint: 'Remember your word. You don’t know if you are a civilian or the undercover!',
    uc_ready: 'Got it ✓',
    uc_readyDone: 'Waiting for others…',
    uc_yourTurn: 'Your turn! Describe your word in one line, without giving it away.',
    uc_turnWhat: 'Describe your word in one line, without giving it away',
    uc_pkSay: 'Tie-break: one more line to defend yourself',
    uc_saysAloud: 'Speaking out loud 🗣️',
    uc_saysVoice: 'Speaking on voice 🎙️',
    uc_cluePh: 'One-line clue (optional), not the word',
    uc_send: 'Send',
    uc_doneVoice: 'I said it on voice ✓',
    uc_done: 'I’m done ✓',
    uc_clues: 'Clue log',
    uc_roundN: 'Round {n}',
    uc_pkClues: 'Tie-break',
    uc_voteMsg: 'Who is the undercover? ({n} out this round)',
    uc_pkVoteMsg: 'Tie-break vote: only the tied players',
    uc_voteHint: 'Tap a player to vote. You can change it',
    uc_pkNoVote: 'Tied players can’t vote',
    uc_deadNoVote: 'You are out. Watch the vote',
    uc_abstain: 'Abstain',
    uc_pointMsg: '3, 2, 1, point!',
    uc_pointHost: 'Tap who got the most fingers (up to {n}), then confirm',
    uc_pointWait: 'The host taps who got pointed at most',
    uc_nobody: 'Tie, nobody out',
    uc_confirmOut: 'Confirm',
    uc_tieMsg: '{names} are tied!',
    uc_tieHint: 'They each say one more line, then everyone else re-votes.',
    uc_outMsg: '{names} is out',
    uc_stillTie: 'Still tied. Nobody is out this round',
    uc_noneOut: 'No votes. Nobody is out this round',
    uc_outHidden: 'Role hidden',
    uc_guessMsg: '{names} may guess the civilian word!',
    uc_guessHint: 'A correct guess wins it for the undercover side.',
    uc_guessPh: 'The civilian word is…',
    uc_thief: '🎯 {name} guessed the word. Undercover comeback!',
    uc_civWin: '👥 Civilians win! Every undercover was caught',
    uc_ucWin: '🕵️ Undercovers win! They blended in to the end',
    uc_words: 'Civilian word: <b>{civ}</b> · Undercover word: <b>{uw}</b>',
    uc_rules: `<h3>Goal</h3><p>Most players are <b>civilians</b> and share one word. A few are <b>undercovers</b> with a similar but different word. <b>You don’t know which side you are on</b>: work it out from what others say.</p>
<h3>How it goes</h3><ul><li><b>Check your word</b> in secret.</li><li><b>Take turns</b>: one at a time, describe your word in a single line. Don’t say it, and don’t make it too obvious, or the undercover will catch on.</li><li><b>Vote</b>: everyone votes at once and the result is revealed together, showing who voted for whom. The most votes is out.</li><li><b>Tie-break</b>: tied players speak once more and the others re-vote between them only. Still tied means nobody is out.</li></ul>
<h3>Winning</h3><ul><li>All undercovers (and blanks) out: civilians win.</li><li>An undercover survives to the last 3, or undercovers match the civilians: undercovers win.</li><li><b>Comeback</b> (optional, needs blanks): an eliminated blank gets one guess at the civilian word to steal the win.</li></ul>
<h3>Blank</h3><p>A blank gets no word and must bluff from what others say. Blanks are on the undercover side.</p>
<h3>In person / mixed</h3><p>In person, everyone talks face to face and the phones handle words, turns and votes. Optionally the room points together and the host taps the result. In mixed mode, online players use voice and the room speaks to the Room Mic.</p>`,
  },
});
