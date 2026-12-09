import { t, addStrings } from './i18n.js';
import { esc, patch, slots, seat, onAct, onPick, votesHtml, revealVotes, pop, avatar, ring } from './ui.js';
import { lineup as wolfLineup, sideAllowed } from './g-wolf.js';

export const icon = '🐺';
export const color = '#5b8cff';
export const name = () => t('ww_name');
export const blurb = () => t('ww_blurb');

export const presets = () => [
  { id: 'six', icon: '🐣', name: t('wwp_six'), desc: t('wwpd_six'), patch: { wolves: 2, witch: true, hunter: true, guard: false, idiot: false, sheriff: false, win: 'all' } },
  { id: 'nine', icon: '🌙', name: t('wwp_nine'), desc: t('wwpd_nine'), patch: { wolves: 3, witch: true, hunter: true, guard: false, idiot: false, sheriff: false, win: 'side' } },
  { id: 'twelve', icon: '🏆', name: t('wwp_twelve'), desc: t('wwpd_twelve'), patch: { wolves: 4, witch: true, hunter: true, guard: false, idiot: true, sheriff: true, win: 'side' } },
  { id: 'auto', icon: '🎪', name: t('wwp_big'), desc: t('wwpd_big'), patch: { wolves: 0, witch: true, hunter: true, guard: true, idiot: true, sheriff: false, win: 'side' } },
];
export const extras = (s) => [{ k: 'judge', label: `👨‍⚖️ ${t('ww_judgeMode')}`, val: s.judge }];

const RI = { wolf: '🐺', vill: '👨‍🌾', seer: '🔮', witch: '🧪', hunter: '🏹', guard: '🛡️', idiot: '🤪' };
const RC = { wolf: ['#7a1430', '#2a0610'], vill: ['#3a5a2a', '#141f0e'], seer: ['#4b2a8a', '#170c33'], witch: ['#1f6b5c', '#082520'], hunter: ['#8a5a1a', '#2a1a06'], guard: ['#2a4f8a', '#0b1a33'], idiot: ['#8a7a1a', '#2a2406'] };
export const roleName = (r) => t('ww_r_' + r);

let showRole = false;
let witchMode = null;
let decoy = null;
let sel = null;
let pointSel = [];
let cur = null;

export function settingsUI(s) {
  return [
    { k: 'wolves', type: 'step', label: t('ww_wolves'), sub: t('ww_wolvesSub'), min: 0, max: 14, val: s.wolves, fmt: (v) => (v ? v : t('uc_auto')) },
    { k: 'witch', type: 'tog', label: `🧪 ${roleName('witch')}`, sub: t('ww_from', { n: 7 }), val: s.witch },
    { k: 'hunter', type: 'tog', label: `🏹 ${roleName('hunter')}`, sub: t('ww_from', { n: 8 }), val: s.hunter },
    { k: 'guard', type: 'tog', label: `🛡️ ${roleName('guard')}`, sub: t('ww_from', { n: 14 }), val: s.guard },
    { k: 'idiot', type: 'tog', label: `🤪 ${roleName('idiot')}`, sub: t('ww_from', { n: 12 }), val: s.idiot },
    { k: 'sheriff', type: 'tog', label: t('ww_sheriff'), sub: t('ww_sheriffSub'), val: s.sheriff },
    { k: 'win', type: 'seg', label: t('ww_win'), opts: [['side', t('ww_side')], ['all', t('ww_all')]], val: s.win },
    { k: 'speakSecs', type: 'step', label: t('uc_speak'), min: 15, max: 180, step: 15, val: s.speakSecs, fmt: (v) => t('secs', { n: v }) },
    { k: 'voteSecs', type: 'step', label: t('uc_vote'), sub: t('ww_voteSub'), list: [0, 20, 30, 45, 60, 90], val: s.voteSecs, fmt: (v) => (v ? t('secs', { n: v }) : t('uc_noTimer')) },
    { k: 'phoneVote', type: 'tog', label: t('ww_phoneVote'), sub: t('ww_phoneVoteSub'), val: s.phoneVote },
    { k: 'nightSecs', type: 'step', label: t('ww_night'), min: 10, max: 60, step: 5, val: s.nightSecs, fmt: (v) => t('secs', { n: v }) },
  ];
}

export function lineup(s, n) {
  if (n < 6) return `<div class="hint">${t('need', { n: 6 })}</div>`;
  const counts = wolfLineup(n, s).reduce((a, r) => { a[r] = (a[r] || 0) + 1; return a; }, {});
  return `<div class="lineup">${Object.entries(counts).map(([r, k]) => `<span>${RI[r]} ${roleName(r)} × ${k}</span>`).join('')}</div>${s.win === 'side' && !sideAllowed(n) ? `<div class="hint" style="text-align:left;margin-top:6px">${t('ww_forceAll')}</div>` : ''}`;
}

export function rules() { return t('ww_rules'); }

const spk = (g) => (g.turn ? g.turn.order[g.turn.i] : null);
const firstNight = (g) => ['guard', 'wolf', 'witch', 'seer'].find((r) => g.present.includes(r));

export function title(c) {
  const g = c.g;
  const sub = t('ww_sub', { d: g.day, n: g.alive.length });
  const ph = g.phase;
  if (ph === 'deal') return { title: t('ww_tDeal'), sub: '' };
  if (ph.startsWith('n-')) return { title: t('ww_tNight', { d: g.day }), sub: t('ww_nStep_' + (g.phys && !g.judge ? 'all' : ph.slice(2))) };
  if (ph === 'dawn') return { title: t('ww_tDawn', { d: g.day }), sub };
  if (ph === 'enlist') return { title: t('ww_tEnlist'), sub };
  if (['speak', 'pk', 'last', 's-speak', 's-pk'].includes(ph)) return { title: t('ww_tSpeak_' + ph, { name: c.name(spk(g)) }), sub };
  if (ph === 'vote') return { title: g.pk ? t('ww_tPkVote') : t('ww_tVote'), sub };
  if (ph === 's-vote') return { title: t('ww_tSVote'), sub };
  if (ph === 'point') return { title: g.point?.pk ? t('ww_tPkVote') : t('ww_tPoint'), sub };
  if (ph === 's-point') return { title: t('ww_tSPoint'), sub };
  if (ph === 'verdict') return { title: t('ww_tVerdict'), sub };
  if (ph === 'shoot') return { title: t('ww_tShoot', { name: c.name(g.shooter) }), sub };
  if (ph === 'badge') return { title: t('ww_tBadge', { name: c.name(g.badgeFrom) }), sub };
  if (ph === 'boom') return { title: t('ww_tBoom'), sub };
  return { title: name(), sub };
}

export const phaseKey = (c) => `${c.g.day}:${c.g.turn ? c.g.turn.i : ''}:${c.g.pk ? 1 : 0}`;

export function turnOf(c) {
  const g = c.g;
  if (g.turn) return { id: g.turn.order[g.turn.i], next: g.turn.order[g.turn.i + 1] || null, what: t('ww_what_' + g.phase), key: `${g.day}:${g.phase}:${g.turn.i}` };
  if (g.phase === 'shoot') return { id: g.shooter, next: null, what: t('ww_shootQ'), key: `${g.day}:shoot` };
  if (g.phase === 'badge') return { id: g.badgeFrom, next: null, what: t('ww_badgeQ'), key: `${g.day}:badge` };
  return null;
}

const STEPS = ['guard', 'wolf', 'witch', 'seer'];
const no = (g, id) => `n${g.seats.indexOf(id) + 1}`;

export function narration(c) {
  const g = c.g;
  const ph = g.phase;
  if (g.judge && !g.phys) return '';
  if (ph === 'n-all') return { seq: ['dark', 'all_open'], sub: t('ww_nDark') + t('ww_nAllOpen') };
  if (ph === 'n-witch' && g.phys && !g.judge) return { seq: ['witch_wave'], sub: t('ww_nWitchWave') };
  if (ph === 'point') return { seq: ['point'], sub: t('ww_pointQ') };
  if (ph === 's-point') return { seq: ['s_point'], sub: t('ww_sPointQ') };
  if (ph === 'deal') return { seq: ['deal'], sub: t('ww_nDeal') };
  if (ph.startsWith('n-')) {
    const r = ph.slice(2);
    const present = STEPS.filter((x) => g.present.includes(x));
    const k = present.indexOf(r);
    const pre = k <= 0 ? ['dark'] : [`${present[k - 1]}_close`];
    return { seq: [...pre, `${r}_open`], sub: (k <= 0 ? t('ww_nDark') : '') + t('ww_nOpen_' + r) };
  }
  if (ph === 'dawn') {
    const dead = g.lastDeaths;
    return dead.length ? { seq: ['dawn', 'lastnight', ...dead.map((x) => no(g, x)), 'died'], sub: t('ww_nDawn') + t('ww_nDead', { names: dead.map((x) => `${g.seats.indexOf(x) + 1}号`).join('、') }) } : { seq: ['dawn', 'peace'], sub: t('ww_nDawn') + t('ww_nPeace') };
  }
  if (ph === 'enlist') return { seq: ['enlist'], sub: t('ww_nEnlist') };
  if (['speak', 'pk', 's-speak', 's-pk'].includes(ph)) return { seq: [no(g, spk(g)), 'speak'], sub: t('ww_nSpeak', { name: `${g.seats.indexOf(spk(g)) + 1}号` }) };
  if (ph === 'last') return { seq: [no(g, spk(g)), 'lastwords'], sub: `${g.seats.indexOf(spk(g)) + 1}号 ${t('ww_what_last')}` };
  if (ph === 'vote' || ph === 's-vote') return { seq: ['vote'], sub: t('ww_nVote') };
  if (ph === 'shoot') return { seq: ['hunter'], sub: t('ww_nShoot') };
  if (ph === 'badge') return { seq: ['badge'], sub: t('ww_badgeQ') };
  if (ph === 'boom' && g.exploded) return { seq: [no(g, g.exploded), 'explode'], sub: t('ww_nExplode', { n: g.seats.indexOf(g.exploded) + 1 }) };
  if (ph === 'verdict' && g.lastVote) {
    const L = g.lastVote;
    if (L.sheriff) return L.out[0] ? { seq: [no(g, L.out[0]), 'sheriff'], sub: t('ww_lSheriff', { name: `${g.seats.indexOf(L.out[0]) + 1}号` }) } : { seq: ['nosheriff'], sub: t('ww_lNoSheriff') };
    if (L.idiot) return { seq: [no(g, L.idiot), 'idiot'], sub: t('ww_nIdiot', { name: `${g.seats.indexOf(L.idiot) + 1}号` }) };
    return L.out[0] ? { seq: [no(g, L.out[0]), 'banished'], sub: t('ww_nOut', { name: `${g.seats.indexOf(L.out[0]) + 1}号` }) } : { seq: ['noout'], sub: t('ww_nNoOut') };
  }
  return '';
}

export function card(c) {
  const g = c.g;
  const ph = g.phase;
  if (ph === 'deal') return { icon: '🐺', title: t('ww_name'), sub: t('ww_nDeal') };
  const first = STEPS.find((x) => g.present.includes(x));
  if (ph === 'n-' + first || ph === 'n-all') return { icon: '🌙', title: t('ww_tNight', { d: g.day }).replace('🌙 ', ''), sub: t('ww_closeEyes'), tone: 'night' };
  if (ph === 'dawn') return { icon: '☀️', title: t('ww_tDawn', { d: g.day }).replace('☀️ ', ''), sub: g.lastDeaths.length ? t('ww_deadMsg', { names: g.lastDeaths.map((x) => `${g.seats.indexOf(x) + 1}号`).join('、') }) : t('ww_peace') };
  if (ph === 'vote') return { icon: '🗳️', title: g.pk ? t('ww_tPkVote') : t('ww_tVote'), sub: t('ww_voteQ') };
  if (ph === 'boom') return { icon: '💥', title: t('ww_tBoom'), sub: t('ww_nExplode', { n: g.seats.indexOf(g.exploded) + 1 }), tone: 'danger' };
  return null;
}

export function onPhase(c) {
  const g = c.g;
  witchMode = null;
  decoy = null;
  sel = null;
  pointSel = [];
  if (g.phase === 'deal') showRole = false;
  if (g.phase.startsWith('n-')) {
    c.sfx('night');
    const r = g.phase.slice(2);
    if (c.mode === 'online' && c.priv.role === r && c.priv.alive) c.buzz(120);
    if (g.phys && !g.judge && c.priv.playing && c.priv.alive) c.buzz(90);
  }
  if (g.phase === 'dawn') c.sfx('day');
  if (g.turn && spk(g) === c.me) { c.sfx('turn'); c.buzz(60); }
  if (g.phase === 'verdict') c.sfx('reveal');
}

function roleCard(c, mini) {
  const pv = c.priv;
  if (!pv.playing) return c.display ? '' : `<div class="hint">${t('spectating')}</div>`;
  const r = pv.role;
  if (c.g.phys) {
    const on = showRole;
    if (mini) return `<div class="center"><span class="rolemini ${on ? '' : 'hid'}" data-hold role="button">${on ? `${RI[r]} ${roleName(r)}` : t('ww_holdRole')}</span>${on && pv.pack ? ` <span class="hint">🐺 ${esc(pv.pack.filter((x) => x !== c.me).map(c.name).join('、'))}</span>` : ''}</div>`;
    const [c1, c2] = RC[r];
    return `<div class="rolecard ${on ? '' : 'hide'}" data-hold ${on ? `style="--rc1:${c1};--rc2:${c2}"` : ''}><div class="ri">${on ? RI[r] : '✋'}</div><div class="rn">${on ? roleName(r) : t('ww_holdRole')}</div><div class="rd">${on ? t('ww_d_' + r) : t('ww_secret')}</div>${on && pv.pack ? `<div class="rd">🐺 ${t('ww_pack')}: ${esc(pv.pack.filter((x) => x !== c.me).map(c.name).join('、') || '—')}</div>` : ''}</div>`;
  }
  if (mini) return `<div class="center"><span class="rolemini ${showRole ? '' : 'hid'}" data-a="role" role="button">${showRole ? `${RI[r]} ${roleName(r)}` : t('ww_tapRole')}</span>${showRole && pv.pack ? ` <span class="hint">🐺 ${esc(pv.pack.filter((x) => x !== c.me).map(c.name).join('、'))}</span>` : ''}</div>`;
  const [c1, c2] = RC[r];
  return `<div class="rolecard ${showRole ? '' : 'hide'}" data-a="role" ${showRole ? `style="--rc1:${c1};--rc2:${c2}"` : ''}><div class="ri">${showRole ? RI[r] : '❓'}</div><div class="rn">${showRole ? roleName(r) : t('ww_tapRole')}</div><div class="rd">${showRole ? t('ww_d_' + r) : t('ww_secret')}</div>${showRole && pv.pack ? `<div class="rd">🐺 ${t('ww_pack')}: ${esc(pv.pack.filter((x) => x !== c.me).map(c.name).join('、') || '—')}</div>` : ''}</div>`;
}

function deathTag(c, id) {
  const d = c.g.deaths.find((x) => x.id === id);
  if (!d) return '';
  return d.how === 'vote' ? '🗳️' : d.how === 'shot' ? '🏹' : d.how === 'left' ? '🚪' : '🌙';
}

function seatsHtml(c, opts = {}) {
  const g = c.g;
  const pv = c.priv;
  const showVotes = opts.votes && g.lastVote;
  const night = g.phase.startsWith('n-');
  const center = opts.center ?? `<div class="ctr-sub">${night ? '🌙' : '☀️'} ${t('ww_dayN', { d: g.day })}</div><div class="ctr-sub">${t('ww_aliveN', { n: g.alive.length })}</div>`;
  return ring(c, g.seats, {
    center,
    seatOpts: (id) => {
      const alive = g.alive.includes(id);
      let tagr = '';
      if (g.sheriff === id) tagr += '🎖️';
      if (g.idiot === id) tagr += '🤪';
      if (pv.pack && pv.pack.includes(id) && id !== c.me) tagr += '🐺';
      if (pv.checks && pv.checks[id]) tagr += pv.checks[id] === 'wolf' ? '🔴' : '🟢';
      const roles = g.roles || (pv.judge ? pv.roles : null);
      if (roles) tagr = RI[roles[id]] + tagr;
      const cls = [
        alive ? '' : 'dead',
        spk(g) === id && g.turn ? 'spot' : '',
        opts.voted && opts.voted.includes(id) ? 'voted' : '',
        opts.chosen === id ? 'chosen' : '',
        showVotes && g.lastVote.out.includes(id) ? 'out-now' : '',
      ].join(' ');
      return { cls, sub: alive ? '' : deathTag(c, id), tagr, pick: opts.pick ? opts.pick(id) : false, extra: showVotes ? votesHtml(c, g.lastVote, id) : '' };
    },
  });
}

function nightUi(c) {
  const g = c.g;
  const pv = c.priv;
  const r = g.phase.slice(2);
  const me = c.me;
  const acting = pv.role === r && pv.alive;
  if (!acting) {
    const dec = c.mode !== 'online' && pv.playing;
    return {
      top: `<div class="nightbox"><div class="moon">🌙</div><div class="nt">${t('ww_closeEyes')}</div><div class="ns">${t('ww_nStep_' + r)}</div></div>${dec ? `<div class="hint">${t('ww_decoy')}</div>` : ''}`,
      mid: '',
      seats: dec ? seatsHtml(c, { pick: (id) => id !== me, chosen: decoy }) : '',
    };
  }
  if ((r === 'guard' || r === 'witch') && pv.done) {
    return { top: `<div class="nightbox"><div class="moon">✅</div><div class="nt">${t('ww_doneNight')}</div><div class="ns">${t('ww_nStep_' + r)}</div></div>`, mid: '', seats: '' };
  }
  if (r === 'guard') {
    return {
      top: `<div class="nightbox"><div class="moon">🛡️</div><div class="nt">${t('ww_guardQ')}</div><div class="ns">${pv.guardLast ? t('ww_guardLast', { name: esc(c.name(pv.guardLast)) }) : ''}</div></div>`,
      mid: `<div class="actions ctl"><button class="btn ghost" data-a="noguard">${t('ww_noGuard')}</button></div>`,
      seats: seatsHtml(c, { pick: (id) => g.alive.includes(id) && id !== pv.guardLast }),
    };
  }
  if (r === 'wolf') {
    const picks = pv.picks || {};
    const rows = Object.entries(picks).map(([w, tg]) => `<span>${esc(c.name(w))} → ${tg ? esc(c.name(tg)) : t('ww_noKill')}</span>`).join('');
    return {
      top: `<div class="nightbox"><div class="moon">🐺</div><div class="nt">${t('ww_wolfQ', { n: g.kills })}</div><div class="ns">${t('ww_wolfHint')}</div></div><div class="wolfpicks">${rows}</div>`,
      mid: `<div class="actions ctl">${picks[me] ? `<button class="btn hot" data-a="lock">${t('ww_lock')}</button>` : ''}<button class="btn ghost" data-a="nokill">${t('ww_noKill')}</button></div>`,
      seats: seatsHtml(c, { pick: (id) => g.alive.includes(id), chosen: picks[me] }),
    };
  }
  if (r === 'witch') {
    const v = pv.victims || [];
    const pot = pv.potions || {};
    const vt = v.length ? t('ww_victim', { names: esc(v.map(c.name).join('、')) }) : pot.save ? t('ww_noVictim') : t('ww_usedSave');
    return {
      top: `<div class="nightbox"><div class="moon">🧪</div><div class="nt">${vt}</div><div class="ns">${t('ww_potions', { s: pot.save ? '✅' : '❌', p: pot.poison ? '✅' : '❌' })}</div></div>`,
      mid: `<div class="actions ctl">${pot.save ? v.filter((x) => x !== me).map((x) => `<button class="btn good" data-a="save:${esc(x)}">${t('ww_save', { name: esc(c.name(x)) })}</button>`).join('') : ''}${pot.poison ? `<button class="btn ${witchMode === 'poison' ? 'bad' : 'ghost'}" data-a="poisonmode">☠️ ${witchMode === 'poison' ? t('ww_poisonPick') : t('ww_poison')}</button>` : ''}<button class="btn ghost" data-a="pass">${t('ww_pass')}</button></div>`,
      seats: seatsHtml(c, { pick: witchMode === 'poison' ? (id) => g.alive.includes(id) && id !== me : null }),
    };
  }
  if (r === 'seer') {
    const lc = pv.lastCheck;
    return {
      top: `<div class="nightbox"><div class="moon">🔮</div><div class="nt">${lc ? t('ww_checkRes', { name: esc(c.name(lc.id)), res: lc.res === 'wolf' ? t('ww_bad') : t('ww_good') }) : t('ww_seerQ')}</div></div>`,
      mid: '',
      seats: seatsHtml(c, { pick: lc ? null : (id) => g.alive.includes(id) && id !== me }),
    };
  }
  return { top: '', mid: '', seats: '' };
}

function judgeRender(c) {
  const g = c.g;
  const pv = c.priv;
  cur = c;
  const s = slots(c.stage, 'wwj', ['script', 'info', 'mid', 'seats']);
  onAct(c.stage, (a) => { if (a === 'next') c.send({ a: 'next', host: true }); else judgeAct(c, a); });
  onPick(c.stage, (id) => judgePick(c, id));
  document.body.classList.toggle('night', g.phase.startsWith('n-'));
  c.timer(g.deadline, 0);
  const ph = g.phase;
  const line = scriptLine(c);
  patch(s.script, `<div class="judge-box"><div class="jb-l">👨‍⚖️ ${t('ww_judgeRead')}</div><div class="jb-t">${esc(line || '…')}</div><button class="btn big hot" data-a="next">${t('ww_judgeNext')} ▶</button></div>`);
  const n = pv.night || {};
  const name = (id) => (id ? `${g.seats.indexOf(id) + 1}号 ${c.rawName(id)}` : '—');
  const rows = [];
  if (ph.startsWith('n-')) {
    if (g.present.includes('guard')) rows.push(`🛡️ ${t('ww_r_guard')}: ${esc(name(n.guard))}`);
    rows.push(`🐺 ${t('ww_r_wolf')}: ${esc(Object.entries(n.picks || {}).map(([w, tg]) => `${g.seats.indexOf(w) + 1}→${tg ? g.seats.indexOf(tg) + 1 : '∅'}`).join('  ') || '—')} ⇒ ${esc((n.victims || []).map(name).join('、') || '—')}`);
    if (g.present.includes('witch')) rows.push(`🧪 ${t('ww_r_witch')}: ${n.save ? '💊 ' + esc(name(n.save)) : ''} ${n.poison ? '☠️ ' + esc(name(n.poison)) : ''} (${pv.potions?.save ? '💊' : '—'} ${pv.potions?.poison ? '☠️' : '—'})`);
    if (g.present.includes('seer')) rows.push(`🔮 ${t('ww_r_seer')}: ${esc(name(n.seer))}${n.seer ? (pv.checks[n.seer] === 'wolf' ? ' 🔴' : ' 🟢') : ''}`);
  }
  let mid = '';
  let pickFn = null;
  let chosen = null;
  if (g.phys && ph.startsWith('n-')) {
    const r = ph.slice(2);
    const actors = g.seats.filter((x) => pv.roles[x] === r);
    const live = actors.filter((x) => g.alive.includes(x));
    rows.unshift(`<b>${RI[r]} ${roleName(r)}: ${esc(actors.map(name).join('、') || '—')}</b> ${live.length ? `· ${t('ww_jTap')}` : `· ${t('ww_jDead')}`}`);
    if (live.length) {
      if (r === 'wolf') { pickFn = (id) => g.alive.includes(id); chosen = n.victims?.[0]; }
      if (r === 'seer' && !n.seer) pickFn = (id) => g.alive.includes(id) && !live.includes(id);
      if (r === 'seer' && n.seer) mid = `<div class="big-msg">${pv.checks[n.seer] === 'wolf' ? '👎 ' + t('ww_bad') : '👍 ' + t('ww_good')}</div><div class="hint">${t('ww_jSeerTell')}</div>`;
      if (r === 'guard') { pickFn = (id) => g.alive.includes(id) && id !== pv.guardLast; chosen = n.guard; }
      if (r === 'witch' && !n.save && !n.poison) {
        const v = (n.victims || []).filter((x) => !live.includes(x));
        mid = `<div class="actions ctl">${pv.potions?.save ? v.map((x) => `<button class="btn good" data-a="jsave:${esc(x)}">💊 ${esc(name(x))}</button>`).join('') : ''}${pv.potions?.poison ? `<button class="btn ${witchMode === 'poison' ? 'bad' : 'ghost'}" data-a="poisonmode">☠️ ${t('ww_poison')}</button>` : ''}</div>`;
        if (witchMode === 'poison') pickFn = (id) => g.alive.includes(id) && !live.includes(id);
      }
    }
  }
  if (ph === 'point' || ph === 's-point') { const u = pointUi(c); mid = u.mid; pickFn = u.pick; }
  patch(s.info, rows.length ? `<div class="card judge-info">${rows.map((r) => `<div>${r}</div>`).join('')}</div>` : logHtml(c));
  patch(s.mid, mid);
  patch(s.seats, seatsHtml(c, { votes: ['verdict', 'pk'].includes(ph), voted: ph === 'point' || ph === 's-point' ? pointSel : g.vote ? g.vote.voted : null, pick: pickFn, chosen }));
}

function judgeAct(c, a) {
  if (a.startsWith('jsave:')) { c.send({ a: 'witch', as: 'witch', use: 'save', target: a.slice(6), host: true }); return; }
  if (a === 'poisonmode') { witchMode = witchMode === 'poison' ? null : 'poison'; judgeRender(c); return; }
  pointAct(c, a);
}

function judgePick(c, id) {
  const g = c.g;
  const ph = g.phase;
  c.sfx('tap');
  if (ph === 'point' || ph === 's-point') { togglePoint(c, id); judgeRender(c); return; }
  const r = ph.slice(2);
  if (r === 'wolf') c.send({ a: 'kill', as: 'wolf', target: id, host: true });
  else if (r === 'seer') c.send({ a: 'check', as: 'seer', target: id, host: true });
  else if (r === 'guard') c.send({ a: 'guard', as: 'guard', target: id, host: true });
  else if (r === 'witch' && witchMode === 'poison') { c.send({ a: 'witch', as: 'witch', use: 'poison', target: id, host: true }); witchMode = null; }
}

function togglePoint(c, id) {
  pointSel = pointSel.includes(id) ? pointSel.filter((x) => x !== id) : [...pointSel, id];
  if (c.g.point?.pk) pointSel = pointSel.slice(-1);
}

function pointUi(c) {
  const g = c.g;
  const P = g.point || { cands: [] };
  const n = pointSel.length;
  const solo = P.pk;
  const label = n === 0 ? (P.sheriff ? t('ww_pNoSheriff') : t('ww_pNone')) : n === 1 ? (P.sheriff ? t('ww_pSheriff', { name: esc(c.name(pointSel[0])) }) : t('ww_pOut', { name: esc(c.name(pointSel[0])) })) : t('ww_pPk', { n });
  const ok = !(solo && n > 1);
  return {
    top: `<div class="big-msg">☝️ ${P.sheriff ? t('ww_sPointQ') : t('ww_pointQ')}</div><div class="hint">${solo ? t('ww_pointHintPk') : t('ww_pointHint')}</div>`,
    mid: `<div class="actions ctl"><button class="btn big ${n === 1 ? 'bad' : 'hot'}" data-a="pointgo" ${ok ? '' : 'disabled'}>${label}</button>${n ? `<button class="btn ghost" data-a="pointclr">${t('ww_pClear')}</button>` : ''}</div>`,
    pick: (id) => P.cands.includes(id),
  };
}

function pointAct(c, a) {
  if (a === 'pointgo') { c.send({ a: 'point', ids: pointSel, host: true }); pointSel = []; return true; }
  if (a === 'pointclr') { pointSel = []; (c.priv.judge ? judgeRender : render)(c); return true; }
  return false;
}

function waveUi(c) {
  const g = c.g;
  const pv = c.priv;
  const me = c.me;
  if (!pv.playing || !pv.alive) return { top: `<div class="nightbox"><div class="moon">🌙</div><div class="nt">${pv.playing ? t('ww_outQuiet') : t('ww_closeEyes')}</div></div>`, mid: '', seats: '' };
  const real = g.phase === 'n-all' ? ['wolf', 'seer', 'guard'].includes(pv.role) && pv.role : g.phase === 'n-witch' && pv.role === 'witch' && 'witch';
  if (pv.ndone) {
    const lc = pv.lastCheck;
    return { top: `<div class="nightbox"><div class="moon">🌙</div><div class="nt">${real === 'seer' && lc ? t('ww_checkRes', { name: esc(c.name(lc.id)), res: lc.res === 'wolf' ? t('ww_bad') : t('ww_good') }) : t('ww_nightDone')}</div><div class="ns">${real === 'seer' && lc ? t('ww_nightDone') : ''}</div></div>`, mid: '', seats: '' };
  }
  const box = (q, sub) => `<div class="nightbox"><div class="moon">🌙</div><div class="nt">${q}</div><div class="ns">${sub || ''}</div></div>`;
  const go = (label) => `<div class="actions ctl"><button class="btn big hot" data-a="wgo" ${sel ? '' : 'disabled'}>${label || t('ww_confirm')}</button>`;
  if (real === 'witch') {
    const v = pv.victims || [];
    const pot = pv.potions || {};
    const vt = v.length ? t('ww_victim', { names: esc(v.map(c.name).join('、')) }) : pot.save ? t('ww_noVictim') : t('ww_usedSave');
    return {
      top: box(vt, t('ww_potions', { s: pot.save ? '✅' : '❌', p: pot.poison ? '✅' : '❌' })),
      mid: `<div class="actions ctl">${pot.save ? v.filter((x) => x !== me).map((x) => `<button class="btn good" data-a="save:${esc(x)}">${t('ww_save', { name: esc(c.name(x)) })}</button>`).join('') : ''}${pot.poison ? `<button class="btn ${witchMode === 'poison' ? 'bad' : 'ghost'}" data-a="poisonmode">☠️ ${witchMode === 'poison' ? t('ww_poisonPick') : t('ww_poison')}</button>` : ''}<button class="btn ghost" data-a="pass">${t('ww_pass')}</button></div>`,
      seats: seatsHtml(c, { pick: witchMode === 'poison' ? (id) => g.alive.includes(id) && id !== me : null }),
    };
  }
  if (real === 'wolf') {
    const picks = pv.picks || {};
    const rows = Object.entries(picks).filter(([w]) => w !== me).map(([w, tg]) => `${esc(c.name(w))} → ${tg ? esc(c.name(tg)) : t('ww_noKill')}`).join(' · ');
    return { top: box(t('ww_wolfQ', { n: g.kills }), rows || t('ww_wolfHint')), mid: `${go(t('ww_wolfConfirm'))}<button class="btn ghost" data-a="nokill">${t('ww_noKill')}</button></div>`, seats: seatsHtml(c, { pick: (id) => g.alive.includes(id), chosen: sel }) };
  }
  if (real === 'seer') return { top: box(t('ww_seerQ')), mid: `${go()}</div>`, seats: seatsHtml(c, { pick: (id) => g.alive.includes(id) && id !== me, chosen: sel }) };
  if (real === 'guard') return { top: box(t('ww_guardQ'), pv.guardLast ? t('ww_guardLast', { name: esc(c.name(pv.guardLast)) }) : ''), mid: `${go()}<button class="btn ghost" data-a="noguard">${t('ww_noGuard')}</button></div>`, seats: seatsHtml(c, { pick: (id) => g.alive.includes(id) && id !== pv.guardLast, chosen: sel }) };
  return { top: box(t('ww_decoyQ'), t('ww_decoySub')), mid: `${go()}</div>`, seats: seatsHtml(c, { pick: (id) => g.alive.includes(id) && id !== me, chosen: sel }) };
}

function phoneDown(c) {
  const g = c.g;
  const pv = c.priv;
  const me = c.me;
  const ph = g.phase;
  const myRole = roleCard(c, true);
  const card = (ic, tt, sub) => `<div class="phonedown"><div class="pd-ic">${ic}</div><div class="pd-t">${tt}</div>${sub ? `<div class="pd-s">${sub}</div>` : ''}</div>`;
  const boom = pv.role === 'wolf' && pv.alive ? `<button class="btn small bad" data-a="explode">💥 ${t('ww_explode')}</button>` : '';
  if (g.turn && spk(g) === me) return { top: card('🎤', t('ww_yourSpeak'), t('ww_what_' + ph)) + myRole, mid: `<div class="actions ctl"><button class="btn big hot" data-a="done">${t('uc_done')}</button>${boom}</div>` };
  if (ph === 'shoot' && g.shooter === me) return null;
  if (ph === 'badge' && g.badgeFrom === me) return null;
  if (ph === 'vote' || ph === 's-vote') return null;
  let sub = '';
  if (g.turn) sub = t('ww_speaking', { name: esc(c.name(spk(g))), i: g.turn.i + 1, n: g.turn.order.length });
  else if (ph === 'dawn') sub = g.lastDeaths.length ? t('ww_deadMsg', { names: esc(g.lastDeaths.map(c.name).join('、')) }) : t('ww_peace');
  else if (ph === 'point' || ph === 's-point') return { top: card('☝️', ph === 'point' ? t('ww_pointQ') : t('ww_sPointQ'), '') + myRole, mid: boom ? `<div class="actions ctl">${boom}</div>` : '' };
  else if (ph === 'verdict' && g.lastVote) { const L = g.lastVote; sub = L.idiot ? t('ww_idiotMsg', { name: esc(c.name(L.idiot)) }) : L.out[0] ? t('ww_outMsg', { name: esc(c.name(L.out[0])) }) : t('ww_noOut'); }
  else if (ph === 'shoot') sub = t('ww_shooting', { name: esc(c.name(g.shooter)) });
  else if (ph === 'badge') sub = t('ww_badging', { name: esc(c.name(g.badgeFrom)) });
  else if (ph === 'boom') sub = t('ww_tBoom');
  let mid = '';
  if (ph === 'enlist' && pv.playing) { const on = g.enlist.cands.includes(me); mid = `<div class="actions ctl"><button class="btn ${on ? 'ghost' : 'gold'}" data-a="enlist">${on ? t('ww_unenlist') : t('ww_enlist')}</button></div>`; sub = t('ww_enlistQ'); }
  const quit = (ph === 's-speak' || ph === 's-pk') && g.enlist?.cands.includes(me) && !g.enlist.quit.includes(me);
  if (quit) mid = `<div class="actions ctl"><button class="btn ghost" data-a="quit">${t('ww_quit')}</button></div>`;
  if (boom && !mid) mid = `<div class="actions ctl">${boom}</div>`;
  return { top: card('📱', pv.playing && !pv.alive ? t('ww_outQuiet') : t('ww_phoneDown'), sub) + myRole, mid };
}

function scriptLine(c) {
  const g = c.g;
  const saved = g.judge;
  g.judge = null;
  const line = narration(c);
  g.judge = saved;
  return typeof line === 'string' ? line : line.sub || '';
}

export function render(c) {
  const g = c.g;
  const pv = c.priv;
  const me = c.me;
  if (pv.judge) { judgeRender(c); return; }
  cur = c;
  holdSetup(c);
  const night = g.phase.startsWith('n-') || g.phase === 'deal';
  document.body.classList.toggle('night', night);
  const s = slots(c.stage, 'ww:' + g.phase, ['top', 'mid', 'seats', 'log']);
  onAct(c.stage, (a) => act(c, a));
  onPick(c.stage, (id) => pick(c, id));
  if (g.phys && (g.turn || g.phase === 'point' || g.phase === 's-point')) c.timer(0, 0);
  const tot = g.turn ? g.turn.secs * 1000 : g.phase.startsWith('n-') ? g.set.nightSecs * 1000 : g.phase === 'vote' || g.phase === 's-vote' ? g.set.voteSecs * 1000 : 0;
  if (!(g.phys && (g.turn || g.phase === 'point' || g.phase === 's-point'))) c.timer(g.deadline, tot);
  const ph = g.phase;
  let top = '';
  let mid = '';
  let seats = '';
  if (ph === 'deal') {
    top = `${roleCard(c, false)}<div class="hint">${t('ww_dealHint')}</div>`;
    mid = pv.playing ? `<div class="actions ctl"><button class="btn big ${pv.ready ? 'ghost' : 'hot'}" data-a="ready" ${pv.ready ? 'disabled' : ''}>${pv.ready ? t('uc_readyDone') : t('uc_ready')}</button></div><div class="hint">${t('everyoneIn', { n: g.ready.length, m: g.ids.length })}</div>` : '';
    seats = `${lineup(g.set, g.seats.length)}`;
  } else if (ph.startsWith('n-') && g.phys && !c.display) {
    const u = g.judge ? { top: `<div class="nightbox"><div class="moon">🌙</div><div class="nt">${t('ww_eyesClosed')}</div></div>`, mid: '', seats: '' } : waveUi(c);
    top = u.top; mid = u.mid; seats = u.seats;
  } else if (ph.startsWith('n-')) {
    const u = nightUi(c);
    top = u.top; mid = u.mid; seats = u.seats;
  } else if (g.phys && !c.host && !c.display && phoneDown(c)) {
    const u = phoneDown(c);
    top = u.top; mid = u.mid;
  } else if (ph === 'point' || ph === 's-point') {
    const u = pointUi(c);
    top = u.top + roleCard(c, true);
    mid = c.host ? u.mid : '';
    seats = seatsHtml(c, { voted: pointSel, pick: c.host ? u.pick : null });
  } else {
    const myRole = roleCard(c, true);
    if (ph === 'dawn') {
      top = `<div class="nightbox"><div class="moon">☀️</div><div class="nt">${g.lastDeaths.length ? t('ww_deadMsg', { names: esc(g.lastDeaths.map(c.name).join('、')) }) : t('ww_peace')}</div></div>${myRole}`;
      seats = seatsHtml(c);
    } else if (ph === 'enlist') {
      const on = g.enlist.cands.includes(me);
      top = `<div class="big-msg">${t('ww_enlistQ')}</div><div class="hint">${t('ww_cands')}: ${esc(g.enlist.cands.map(c.name).join('、') || '—')}</div>${myRole}`;
      mid = pv.playing ? `<div class="actions ctl"><button class="btn ${on ? 'ghost' : 'gold'}" data-a="enlist">${on ? t('ww_unenlist') : t('ww_enlist')}</button></div>` : '';
      seats = seatsHtml(c, { voted: g.enlist.cands });
    } else if (g.turn) {
      const cur = spk(g);
      const mine = cur === me;
      top = `<div class="spot-card">${avatar(c.P(cur))}<div class="grow"><div class="who">${esc(c.name(cur))}</div><div class="what">${t('ww_what_' + ph)}${mine ? ' · ' + t('ww_yourTurn') : ''}</div></div><div class="hint">${g.turn.i + 1}/${g.turn.order.length}</div></div>${myRole}`;
      const quit = (ph === 's-speak' || ph === 's-pk') && g.enlist?.cands.includes(me) && !g.enlist.quit.includes(me);
      mid = `<div class="actions ctl">${mine ? `<button class="btn big hot" data-a="done">${t('uc_done')}</button>` : ''}${pv.role === 'wolf' && pv.alive ? `<button class="btn small bad" data-a="explode">💥 ${t('ww_explode')}</button>` : ''}${quit ? `<button class="btn ghost" data-a="quit">${t('ww_quit')}</button>` : ''}${c.host && !mine ? (g.phys ? `<button class="btn big gold" data-a="next">${t('ww_nextSpk')}</button>` : `<button class="btn small ghost" data-a="next">${t('hostSkip')}</button>`) : ''}</div>`;
      seats = seatsHtml(c, { votes: ph === 'pk' || ph === 's-pk' });
    } else if (ph === 'vote' || ph === 's-vote') {
      const canVote = g.vote.voters.includes(me);
      top = `<div class="big-msg">${ph === 's-vote' ? t('ww_sVoteQ') : g.pk ? t('uc_pkVoteMsg') : t('ww_voteQ')}</div><div class="hint">${c.display ? '' : (canVote ? t('uc_voteHint') : t('ww_noVote')) + ' · '}${t('everyoneIn', { n: g.vote.voted.length, m: g.vote.voters.length })}${g.sheriff ? ' · ' + t('ww_sheriffW') : ''}</div>${myRole}`;
      mid = canVote ? `<div class="actions ctl"><button class="btn ghost ${pv.vote === 'x' ? 'gold' : ''}" data-a="abstain">${t('uc_abstain')}</button></div>` : '';
      seats = seatsHtml(c, { voted: g.vote.voted, chosen: pv.vote, pick: canVote ? (id) => g.vote.cands.includes(id) && id !== me : null });
    } else if (ph === 'verdict') {
      const L = g.lastVote;
      top = `<div class="big-msg">${L.idiot ? t('ww_idiotMsg', { name: esc(c.name(L.idiot)) }) : L.out[0] ? t('ww_outMsg', { name: esc(c.name(L.out[0])) }) : t('ww_noOut')}</div>${myRole}`;
      mid = c.host ? `<div class="actions"><button class="btn ghost" data-a="next">${t('next')}</button></div>` : '';
      seats = seatsHtml(c, { votes: true });
    } else if (ph === 'shoot') {
      const mine = g.shooter === me;
      top = `<div class="big-msg">🏹 ${mine ? t('ww_shootQ') : t('ww_shooting', { name: esc(c.name(g.shooter)) })}</div>${myRole}`;
      mid = mine ? `<div class="actions ctl"><button class="btn ghost" data-a="noshoot">${t('ww_noShoot')}</button></div>` : '';
      seats = seatsHtml(c, { pick: mine ? (id) => g.alive.includes(id) && id !== me : null });
    } else if (ph === 'badge') {
      const mine = g.badgeFrom === me;
      top = `<div class="big-msg">🎖️ ${mine ? t('ww_badgeQ') : t('ww_badging', { name: esc(c.name(g.badgeFrom)) })}</div>${myRole}`;
      mid = mine ? `<div class="actions ctl"><button class="btn ghost" data-a="tear">${t('ww_tear')}</button></div>` : '';
      seats = seatsHtml(c, { pick: mine ? (id) => g.alive.includes(id) && id !== me : null });
    }
  }
  patch(s.top, top);
  patch(s.mid, mid);
  const changed = patch(s.seats, seats);
  if (changed && ph === 'verdict' && !s.seats._rv) { s.seats._rv = true; revealVotes(s.seats); }
  patch(s.log, night ? '' : logHtml(c));
  if (c.stage._fresh) pop(s.top);
}

function logHtml(c) {
  const g = c.g;
  const rows = g.log.slice(-10).reverse().map((e) => {
    if (e.k === 'dawn') return t('ww_lDawn', { d: e.day, names: e.dead.length ? e.dead.map(c.name).join('、') : t('ww_peaceShort') });
    if (e.k === 'voted') return t('ww_lVoted', { d: e.day, name: c.name(e.id) });
    if (e.k === 'novote') return t('ww_lNoVote', { d: e.day });
    if (e.k === 'idiot') return t('ww_lIdiot', { name: c.name(e.id) });
    if (e.k === 'shot') return t('ww_lShot', { by: c.name(e.by), name: c.name(e.id) });
    if (e.k === 'sheriff') return e.id ? t('ww_lSheriff', { name: c.name(e.id) }) : t('ww_lNoSheriff');
    if (e.k === 'badge') return e.id ? t('ww_lBadge', { name: c.name(e.id) }) : t('ww_lTorn');
    return '';
  }).filter(Boolean);
  return rows.length ? `<div class="card"><div class="loglist">${rows.map((r) => `<div>${esc(r)}</div>`).join('')}</div></div>` : '';
}

function holdSetup(c) {
  const st = c.stage;
  if (st._wwHold) return;
  st._wwHold = true;
  st.addEventListener('pointerdown', (e) => { if (e.target.closest('[data-hold]') && cur && !showRole) { showRole = true; render(cur); } });
  st.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
  const off = () => { if (showRole && cur && cur.g.phys) { showRole = false; render(cur); } };
  addEventListener('pointerup', off);
  addEventListener('pointercancel', off);
}

function act(c, a) {
  const g = c.g;
  if (pointAct(c, a)) return;
  if (a === 'wgo') {
    if (!sel) return;
    const r = c.priv.role;
    if (g.phase === 'n-all' && r === 'wolf') c.send({ a: 'kill', target: sel, lock: true });
    else if (g.phase === 'n-all' && r === 'seer') c.send({ a: 'check', target: sel });
    else if (g.phase === 'n-all' && r === 'guard') c.send({ a: 'guard', target: sel });
    else c.send({ a: 'decoy' });
    c.sfx('tap');
    return;
  }
  if (a === 'role') { showRole = !showRole; c.sfx('tap'); render(c); return; }
  if (a === 'ready') { showRole = false; c.send({ a: 'ready' }); return; }
  if (a === 'done') { c.send({ a: 'done' }); return; }
  if (a === 'next') { c.send({ a: 'next', host: true }); return; }
  if (a === 'abstain') { c.send({ a: 'vote', target: 'x' }); return; }
  if (a === 'enlist') { c.send({ a: 'enlist', on: !g.enlist.cands.includes(c.me) }); return; }
  if (a === 'quit') { c.send({ a: 'quit' }); return; }
  if (a === 'noguard') { c.send({ a: 'guard', target: null }); return; }
  if (a === 'nokill') { c.send({ a: 'kill', target: null, lock: true }); return; }
  if (a === 'lock') { c.send({ a: 'kill', target: c.priv.picks?.[c.me], lock: true }); return; }
  if (a.startsWith('save:')) { c.send({ a: 'witch', use: 'save', target: a.slice(5) }); return; }
  if (a === 'poisonmode') { witchMode = witchMode === 'poison' ? null : 'poison'; render(c); return; }
  if (a === 'pass') { c.send({ a: 'witch', use: 'none' }); return; }
  if (a === 'noshoot') { c.send({ a: 'shoot', target: null }); return; }
  if (a === 'tear') { c.send({ a: 'badge', target: null }); return; }
  if (a === 'explode') { if (c.g._boomArm && Date.now() < c.g._boomArm) { c.send({ a: 'explode' }); } else { c.g._boomArm = Date.now() + 2500; c.toast(t('ww_explodeConfirm'), 'bad'); } }
}

function pick(c, id) {
  const g = c.g;
  const pv = c.priv;
  const ph = g.phase;
  c.sfx('tap');
  if (ph === 'point' || ph === 's-point') { if (c.host) { togglePoint(c, id); render(c); } return; }
  if (g.phys && !g.judge && ph.startsWith('n-')) {
    if (ph === 'n-witch' && pv.role === 'witch' && witchMode === 'poison') { c.send({ a: 'witch', use: 'poison', target: id }); witchMode = null; return; }
    sel = id;
    if (ph === 'n-all' && pv.role === 'wolf') c.send({ a: 'kill', target: id });
    render(c);
    return;
  }
  if (ph.startsWith('n-')) {
    const r = ph.slice(2);
    if (pv.role !== r || !pv.alive) { decoy = id; render(c); return; }
    if (r === 'guard') c.send({ a: 'guard', target: id });
    else if (r === 'wolf') c.send({ a: 'kill', target: id });
    else if (r === 'witch' && witchMode === 'poison') { c.send({ a: 'witch', use: 'poison', target: id }); witchMode = null; }
    else if (r === 'seer') c.send({ a: 'check', target: id });
    return;
  }
  if (ph === 'vote' || ph === 's-vote') { c.send({ a: 'vote', target: id }); return; }
  if (ph === 'shoot') { c.send({ a: 'shoot', target: id }); return; }
  if (ph === 'badge') c.send({ a: 'badge', target: id });
}

export function resultHero(c, r) {
  return `<div class="rh">${r.win === 'wolf' ? t('ww_wolfWin') : t('ww_goodWin')}</div>`;
}

export function resultDetail(c, r) {
  const by = {};
  for (const [id, role] of Object.entries(r.roles)) if (c.P(id)) (by[role] = by[role] || []).push(id);
  return `<div class="card"><div class="ptlist">${Object.entries(by).flatMap(([role, ids]) => ids.map((id) => `<div class="${r.winners.includes(id) ? 'win' : ''}">${avatar(c.P(id))}<span class="nm">${esc(c.name(id))}</span><span>${RI[role]} ${roleName(role)}</span></div>`)).join('')}</div></div>`;
}

addStrings({
  zh: {
    ww_nStep_all: '所有人行动中',
    ww_nAllOpen: '所有人请拿起手机，按提示操作。完成后放下手机，闭上眼睛。',
    ww_nWitchWave: '请所有人再拿起一次手机，按提示操作，完成后放下手机。',
    ww_decoyQ: '选一个你最怀疑的人',
    ww_decoySub: '每个人都要操作，这样没人看得出谁有技能',
    ww_confirm: '确认',
    ww_wolfConfirm: '确认袭击',
    ww_nightDone: '完成！放下手机，闭上眼睛',
    ww_outQuiet: '你已出局，请保持安静',
    ww_phoneDown: '放下手机，抬头聊天',
    ww_eyesClosed: '天黑请闭眼，手机放下',
    ww_holdRole: '按住查看身份',
    ww_yourSpeak: '轮到你发言！',
    ww_speaking: '{name} 发言中 · {i}/{n}',
    ww_nextSpk: '下一位 ▶',
    ww_tPoint: '现场指认',
    ww_tSPoint: '指认警长',
    ww_pointQ: '3、2、1，大家同时指向要放逐的人',
    ww_sPointQ: '3、2、1，大家同时指向支持的警长',
    ww_pointHint: '房主点选被指最多的人；平票就全部点上，进入 PK',
    ww_pointHintPk: 'PK 后再指一次：点选被指最多的人，仍平票就选“无人出局”',
    ww_pOut: '放逐 {name}',
    ww_pPk: '{n} 人平票 → PK',
    ww_pNone: '无人出局',
    ww_pSheriff: '{name} 当选警长',
    ww_pNoSheriff: '没有警长',
    ww_pClear: '重选',
    ww_phoneVote: '实体局用手机投票',
    ww_phoneVoteSub: '默认是大家现场指认、房主记录结果',
    ww_jTap: '看他们指谁，点那个人',
    ww_jDead: '已出局，停几秒再按下一步',
    ww_jSeerTell: '用手势告诉预言家：👍 好人，👎 狼人',
    ww_name: '狼人杀',
    ww_dayN: '第 {d} 天',
    ww_aliveN: '存活 {n} 人',
    ww_judgeRead: '法官请念',
    ww_judgeNext: '下一步',
    ww_explode: '自爆',
    ww_explodeConfirm: '再按一次确认自爆（你会出局，直接进入黑夜）',
    ww_nExplode: '{n}号狼人自爆！直接进入黑夜。',
    ww_tBoom: '狼人自爆！',
    wwp_six: '新手 6 人局',
    wwpd_six: '2 狼 + 预言家女巫猎人，规则最简单',
    wwp_nine: '预女猎 9 人局',
    wwpd_nine: '3 狼，经典入门板子',
    wwp_twelve: '预女猎白 12 人',
    wwpd_twelve: '4 狼 4 神 4 民，标准竞技局，含警长',
    wwp_big: '按人数自动',
    wwpd_big: '任何人数都能开，自动配狼和神（大局推荐）',
    ww_judgeMode: '真人法官（房主当法官不参加）',
    ww_blurb: 'App 当法官：天黑请闭眼，狼人请睁眼',
    ww_wolves: '狼人数量',
    ww_wolvesSub: '自动：约三分之一',
    ww_from: '满 {n} 人才有',
    ww_sheriff: '警长竞选',
    ww_sheriffSub: '第一天竞选警长，警长投票算 1.5 票',
    ww_win: '胜利条件',
    ww_forceAll: '9 人以下或 18 人以上自动改用屠城，避免一边倒。',
    ww_doneNight: '已完成，闭眼等天亮',
    ww_side: '屠边（杀光神或民）',
    ww_all: '屠城（杀光所有好人）',
    ww_night: '夜晚每步时间',
    ww_voteSub: '默认不限时，全部投完就结束；房主可以催一下（20 秒）。',
    ww_r_wolf: '狼人', ww_r_vill: '村民', ww_r_seer: '预言家', ww_r_witch: '女巫', ww_r_hunter: '猎人', ww_r_guard: '守卫', ww_r_idiot: '白痴',
    ww_d_wolf: '每晚和狼队友一起选一个人袭击。白天装成好人。',
    ww_d_vill: '没有技能，靠推理和投票找出狼人。',
    ww_d_seer: '每晚查验一个人是好人还是狼人。',
    ww_d_witch: '一瓶解药救人，一瓶毒药杀人，各用一次，同一晚只能用一瓶，不能自救。',
    ww_d_hunter: '死亡时可以开枪带走一个人（被毒死不能开枪）。',
    ww_d_guard: '每晚守护一个人不被狼袭击，不能连续两晚守同一个人。',
    ww_d_idiot: '被投票出局时翻牌免死，但之后不能再投票。',
    ww_sub: '第 {d} 天 · 存活 {n} 人',
    ww_tDeal: '查看身份',
    ww_tNight: '🌙 第 {d} 夜',
    ww_nStep_guard: '守卫行动中', ww_nStep_wolf: '狼人行动中', ww_nStep_witch: '女巫行动中', ww_nStep_seer: '预言家行动中',
    ww_tDawn: '☀️ 第 {d} 天',
    ww_tEnlist: '警长竞选',
    ww_tSpeak_speak: '{name} 发言', ww_tSpeak_pk: 'PK：{name} 发言', ww_tSpeak_last: '{name} 遗言', 'ww_tSpeak_s-speak': '竞选：{name} 发言', 'ww_tSpeak_s-pk': '竞选 PK：{name}',
    ww_tVote: '放逐投票', ww_tPkVote: 'PK 投票', ww_tSVote: '警长投票', ww_tVerdict: '投票结果', ww_tShoot: '{name} 开枪', ww_tBadge: '{name} 移交警徽',
    ww_nDeal: '请查看自己的身份，不要让别人看到。',
    ww_nDark: '天黑请闭眼。',
    ww_nOpen_guard: '守卫请睁眼，选择今晚要守护的人。',
    ww_nOpen_wolf: '狼人请睁眼，请选择今晚要袭击的人。',
    ww_nOpen_witch: '女巫请睁眼，今晚他倒下了，你要救他吗？你要用毒药吗？',
    ww_nOpen_seer: '预言家请睁眼，你要查验谁？',
    ww_nDawn: '天亮了。',
    ww_nDead: '昨晚{names}死亡。',
    ww_nPeace: '昨晚是平安夜。',
    ww_nEnlist: '要竞选警长的请举手。',
    ww_nSpeak: '请{name}发言。',
    ww_nVote: '发言结束，请投票。',
    ww_nShoot: '猎人请发动技能。',
    ww_nIdiot: '{name}翻牌，是白痴，免于出局。',
    ww_nOut: '{name}被放逐。',
    ww_nNoOut: '平票，无人出局。',
    ww_tapRole: '点一下查看身份',
    ww_secret: '别让人看到！',
    ww_pack: '狼队友',
    ww_dealHint: '记住你的身份，然后点“记住了”。',
    ww_closeEyes: '天黑请闭眼',
    ww_decoy: '为了不暴露身份，随便点一个人假装操作。',
    ww_guardQ: '今晚守护谁？',
    ww_guardLast: '昨晚守了 {name}',
    ww_noGuard: '空守',
    ww_wolfQ: '今晚袭击谁？（{n} 人）',
    ww_wolfHint: '点头像选择，狼队友会看到你的选择',
    ww_noKill: '空刀',
    ww_lock: '确定袭击',
    ww_victim: '今晚倒下的是：{names}',
    ww_noVictim: '今晚没人倒下',
    ww_usedSave: '解药已用，看不到倒下的人',
    ww_potions: '解药 {s} · 毒药 {p}',
    ww_save: '救 {name}',
    ww_poison: '用毒药',
    ww_poisonPick: '点一个人毒杀',
    ww_pass: '什么都不做',
    ww_seerQ: '查验谁？',
    ww_checkRes: '{name} 是 {res}',
    ww_good: '好人 🟢',
    ww_bad: '狼人 🔴',
    ww_deadMsg: '昨晚 {names} 死亡',
    ww_peace: '昨晚是平安夜 🕊️',
    ww_peaceShort: '平安夜',
    ww_enlistQ: '要竞选警长吗？',
    ww_cands: '候选人',
    ww_enlist: '🙋 上警',
    ww_unenlist: '不上了',
    ww_quit: '退水',
    ww_what_speak: '发言中', ww_what_pk: 'PK 发言', ww_what_last: '遗言', 'ww_what_s-speak': '竞选发言', 'ww_what_s-pk': '竞选 PK',
    ww_yourTurn: '轮到你了！',
    ww_voteQ: '你要放逐谁？',
    ww_sVoteQ: '投给谁当警长？',
    ww_noVote: '你不能投票',
    ww_sheriffW: '警长 1.5 票',
    ww_idiotMsg: '{name} 翻牌：白痴！免于出局，但失去投票权',
    ww_outMsg: '{name} 被放逐',
    ww_noOut: '平票，无人出局',
    ww_shootQ: '你可以开枪带走一个人',
    ww_shooting: '{name} 正在决定开枪…',
    ww_noShoot: '不开枪',
    ww_badgeQ: '把警徽交给谁？',
    ww_badging: '{name} 正在移交警徽…',
    ww_tear: '撕掉警徽',
    ww_lDawn: '第{d}天：{names}',
    ww_lVoted: '第{d}天：{name} 被放逐',
    ww_lNoVote: '第{d}天：平票无人出局',
    ww_lIdiot: '{name} 是白痴，免死',
    ww_lShot: '{by} 开枪带走了 {name}',
    ww_lSheriff: '{name} 当选警长',
    ww_lNoSheriff: '没有警长',
    ww_lBadge: '警徽交给 {name}',
    ww_lTorn: '警徽被撕掉',
    ww_wolfWin: '🐺 狼人胜利！',
    ww_goodWin: '🌞 好人胜利！',
    ww_rules: `<h3>阵营</h3><p><b>狼人</b>每晚袭击一个人；<b>好人</b>（村民和神职）白天发言推理，投票放逐狼人。</p>
<h3>神职</h3><ul><li>🔮 预言家：每晚查验一个人是好是坏。</li><li>🧪 女巫：一瓶解药、一瓶毒药，各用一次，同一晚只能用一瓶，不能自救。</li><li>🏹 猎人：死亡时可以开枪带走一人（被毒不能开枪）。</li><li>🛡️ 守卫（14 人以上）：每晚守护一人，不能连续守同一人；同一晚又守又救的人会死。</li><li>🤪 白痴：被投票出局时翻牌免死，之后不能投票。</li></ul>
<h3>流程</h3><p>App 当法官，会念出“天黑请闭眼”等台词。夜晚有身份的人在手机上行动，其他人也会看到一个假装操作的画面，不会暴露身份。白天公布死讯，第一晚死的人有遗言，然后按顺序发言、投票。平票的人 PK 再说一次，再平票就无人出局。</p>
<h3>胜负</h3><ul><li><b>屠边</b>（默认）：狼人杀光所有村民或所有神职就赢。</li><li><b>屠城</b>：狼人要杀光所有好人。</li><li>狼人全部出局，好人赢。</li></ul>
<h3>大局</h3><p>24 人以上每晚狼人可以袭击 2 人，36 人以上 3 人，发言时间也会自动缩短。</p>
<h3>线下</h3><p>大家围坐，旁白只从房主手机或大屏播放。夜晚请真的闭眼，轮到你时睁眼看手机。</p>`,
  },
  en: {
    ww_nStep_all: 'Everyone acts',
    ww_nAllOpen: "Everyone, pick up your phone and follow the prompt. When you're done, put it down and close your eyes.",
    ww_nWitchWave: 'Everyone, pick up your phone once more and follow the prompt, then put it down.',
    ww_decoyQ: 'Pick the player you suspect most',
    ww_decoySub: 'Everyone taps, so nobody can tell who has a power',
    ww_confirm: 'Confirm',
    ww_wolfConfirm: 'Confirm attack',
    ww_nightDone: 'Done! Put your phone down and close your eyes',
    ww_outQuiet: "You're out. Please stay quiet",
    ww_phoneDown: 'Phones down, eyes up',
    ww_eyesClosed: 'Night: close your eyes, phone down',
    ww_holdRole: 'Hold to see your role',
    ww_yourSpeak: 'Your turn to speak!',
    ww_speaking: '{name} is speaking · {i}/{n}',
    ww_nextSpk: 'Next speaker ▶',
    ww_tPoint: 'Point to vote',
    ww_tSPoint: 'Point for sheriff',
    ww_pointQ: '3, 2, 1: everyone point at who to banish',
    ww_sPointQ: '3, 2, 1: everyone point at your sheriff pick',
    ww_pointHint: 'Host: tap whoever got the most fingers. A tie? Tap them all for a tie-break.',
    ww_pointHintPk: 'Point again after the tie-break. Still tied? Choose "Nobody".',
    ww_pOut: 'Banish {name}',
    ww_pPk: '{n}-way tie → tie-break',
    ww_pNone: 'Nobody',
    ww_pSheriff: '{name} becomes sheriff',
    ww_pNoSheriff: 'No sheriff',
    ww_pClear: 'Clear',
    ww_phoneVote: 'Phone voting in person',
    ww_phoneVoteSub: 'Default: everyone points, the host taps the result',
    ww_jTap: 'Watch who they point at and tap that player',
    ww_jDead: 'Out of the game: wait a few seconds, then Next',
    ww_jSeerTell: 'Signal the seer: 👍 good, 👎 werewolf',
    ww_name: 'Werewolf',
    ww_dayN: 'Day {d}',
    ww_aliveN: '{n} alive',
    ww_judgeRead: 'Judge, read aloud',
    ww_judgeNext: 'Next step',
    ww_explode: 'Self-destruct',
    ww_explodeConfirm: 'Tap again to self-destruct (you die and night falls at once)',
    ww_nExplode: 'Werewolf number {n} self-destructs! Night falls at once.',
    ww_tBoom: 'A werewolf self-destructs!',
    wwp_six: 'Beginner 6',
    wwpd_six: '2 wolves + Seer, Witch, Hunter. Simplest rules',
    wwp_nine: 'Classic 9',
    wwpd_nine: '3 wolves. The classic starter board',
    wwp_twelve: 'Standard 12',
    wwpd_twelve: '4 wolves, 4 gods, 4 villagers, with sheriff',
    wwp_big: 'Auto by player count',
    wwpd_big: 'Works for any group size, wolves and gods set automatically (best for big games)',
    ww_judgeMode: 'Human judge (host moderates, doesn’t play)',
    ww_blurb: 'The app is the moderator. Night falls, wolves open your eyes',
    ww_wolves: 'Werewolves',
    ww_wolvesSub: 'Auto: about a third',
    ww_from: 'Added from {n} players',
    ww_sheriff: 'Sheriff election',
    ww_sheriffSub: 'Elect a sheriff on day 1. The sheriff’s vote counts 1.5',
    ww_win: 'Win rule',
    ww_forceAll: 'Below 9 or above 18 players, Everyone mode is used automatically to keep it balanced.',
    ww_doneNight: 'Done. Close your eyes until morning',
    ww_side: 'Kill all gods or all villagers',
    ww_all: 'Kill the whole village',
    ww_night: 'Night step time',
    ww_voteSub: 'No limit by default: ends when everyone has voted. The host can hurry (20 s).',
    ww_r_wolf: 'Werewolf', ww_r_vill: 'Villager', ww_r_seer: 'Seer', ww_r_witch: 'Witch', ww_r_hunter: 'Hunter', ww_r_guard: 'Guard', ww_r_idiot: 'Fool',
    ww_d_wolf: 'Each night, choose someone to attack with your pack. Act innocent by day.',
    ww_d_vill: 'No power. Reason, argue and vote out the wolves.',
    ww_d_seer: 'Each night, check whether one player is good or a wolf.',
    ww_d_witch: 'One heal and one poison, once each. Only one per night, and you can’t heal yourself.',
    ww_d_hunter: 'When you die, shoot one player (not if poisoned).',
    ww_d_guard: 'Protect one player each night. Not the same player two nights running.',
    ww_d_idiot: 'If voted out, reveal yourself and survive, but you lose your vote.',
    ww_sub: 'Day {d} · {n} alive',
    ww_tDeal: 'Your role',
    ww_tNight: '🌙 Night {d}',
    ww_nStep_guard: 'The guard is acting', ww_nStep_wolf: 'The wolves are hunting', ww_nStep_witch: 'The witch is acting', ww_nStep_seer: 'The seer is looking',
    ww_tDawn: '☀️ Day {d}',
    ww_tEnlist: 'Sheriff election',
    ww_tSpeak_speak: '{name} speaks', ww_tSpeak_pk: 'Tie-break: {name}', ww_tSpeak_last: '{name}’s last words', 'ww_tSpeak_s-speak': 'Campaign: {name}', 'ww_tSpeak_s-pk': 'Campaign tie-break: {name}',
    ww_tVote: 'Banish vote', ww_tPkVote: 'Tie-break vote', ww_tSVote: 'Sheriff vote', ww_tVerdict: 'Vote result', ww_tShoot: '{name} shoots', ww_tBadge: '{name} passes the badge',
    ww_nDeal: 'Check your role. Keep it secret.',
    ww_nDark: 'Night falls, everyone close your eyes. ',
    ww_nOpen_guard: 'Guard, open your eyes. Who will you protect?',
    ww_nOpen_wolf: 'Werewolves, open your eyes. Choose who to attack.',
    ww_nOpen_witch: 'Witch, open your eyes. Will you save tonight’s victim? Will you use your poison?',
    ww_nOpen_seer: 'Seer, open your eyes. Who will you check?',
    ww_nDawn: 'Morning comes. ',
    ww_nDead: '{names} died last night.',
    ww_nPeace: 'Nobody died last night.',
    ww_nEnlist: 'Who wants to run for sheriff?',
    ww_nSpeak: '{name}, please speak.',
    ww_nVote: 'Time to vote.',
    ww_nShoot: 'The hunter may shoot.',
    ww_nIdiot: '{name} reveals the Fool and survives.',
    ww_nOut: '{name} is banished.',
    ww_nNoOut: 'A tie. Nobody is banished.',
    ww_tapRole: 'Tap to see your role',
    ww_secret: 'Keep it hidden!',
    ww_pack: 'Your pack',
    ww_dealHint: 'Remember your role, then tap “Got it”.',
    ww_closeEyes: 'Close your eyes',
    ww_decoy: 'Tap anyone to look busy, so nobody can tell your role.',
    ww_guardQ: 'Who do you protect tonight?',
    ww_guardLast: 'Last night: {name}',
    ww_noGuard: 'Protect nobody',
    ww_wolfQ: 'Who do you attack? ({n})',
    ww_wolfHint: 'Tap a player. Your pack sees your pick',
    ww_noKill: 'No attack',
    ww_lock: 'Confirm attack',
    ww_victim: 'Tonight’s victim: {names}',
    ww_noVictim: 'Nobody was attacked',
    ww_usedSave: 'Heal used: you can’t see the victim',
    ww_potions: 'Heal {s} · Poison {p}',
    ww_save: 'Save {name}',
    ww_poison: 'Use poison',
    ww_poisonPick: 'Tap someone to poison',
    ww_pass: 'Do nothing',
    ww_seerQ: 'Who do you check?',
    ww_checkRes: '{name} is {res}',
    ww_good: 'good 🟢',
    ww_bad: 'a wolf 🔴',
    ww_deadMsg: '{names} died last night',
    ww_peace: 'A peaceful night 🕊️',
    ww_peaceShort: 'peaceful',
    ww_enlistQ: 'Run for sheriff?',
    ww_cands: 'Candidates',
    ww_enlist: '🙋 Run',
    ww_unenlist: 'Withdraw',
    ww_quit: 'Drop out',
    ww_what_speak: 'Speaking', ww_what_pk: 'Tie-break speech', ww_what_last: 'Last words', 'ww_what_s-speak': 'Campaign speech', 'ww_what_s-pk': 'Campaign tie-break',
    ww_yourTurn: 'Your turn!',
    ww_voteQ: 'Who do you banish?',
    ww_sVoteQ: 'Who should be sheriff?',
    ww_noVote: 'You can’t vote',
    ww_sheriffW: 'Sheriff counts 1.5',
    ww_idiotMsg: '{name} reveals the Fool! Survives, but loses their vote',
    ww_outMsg: '{name} is banished',
    ww_noOut: 'A tie. Nobody is banished',
    ww_shootQ: 'You may shoot one player',
    ww_shooting: '{name} is deciding whether to shoot…',
    ww_noShoot: 'Don’t shoot',
    ww_badgeQ: 'Who gets the badge?',
    ww_badging: '{name} is passing the badge…',
    ww_tear: 'Tear up the badge',
    ww_lDawn: 'Day {d}: {names}',
    ww_lVoted: 'Day {d}: {name} banished',
    ww_lNoVote: 'Day {d}: tie, nobody banished',
    ww_lIdiot: '{name} is the Fool and survives',
    ww_lShot: '{by} shot {name}',
    ww_lSheriff: '{name} is sheriff',
    ww_lNoSheriff: 'No sheriff',
    ww_lBadge: 'Badge passed to {name}',
    ww_lTorn: 'The badge was torn up',
    ww_wolfWin: '🐺 The werewolves win!',
    ww_goodWin: '🌞 The village wins!',
    ww_rules: `<h3>Sides</h3><p>The <b>werewolves</b> attack someone each night. The <b>village</b> (villagers and special roles) argues by day and votes to banish the wolves.</p>
<h3>Special roles</h3><ul><li>🔮 Seer: checks one player each night.</li><li>🧪 Witch: one heal and one poison, once each, one per night, no self-heal.</li><li>🏹 Hunter: shoots one player when killed (not if poisoned).</li><li>🛡️ Guard: protects one player per night, never the same twice in a row. A player both guarded and healed dies.</li><li>🤪 Fool: survives being voted out once, then loses their vote.</li></ul>
<h3>Flow</h3><p>The app moderates and reads out the lines. At night, players with roles act on their phones while everyone else sees a decoy screen, so nobody gives anything away. In the morning deaths are announced, first-night victims give last words, then everyone speaks in turn and votes. Tied players speak again; a second tie means nobody is banished.</p>
<h3>Winning</h3><ul><li><b>One side</b> (default): wolves win by killing every villager or every special role.</li><li><b>Everyone</b>: wolves must kill the whole village.</li><li>All wolves banished: the village wins.</li></ul>
<h3>Big games</h3><p>With 24+ alive, wolves attack 2 a night (3 from 36), and speaking time shrinks automatically.</p>
<h3>In person</h3><p>Sit together. Narration plays only from the host’s phone or the big screen. Really close your eyes at night and open them when it’s your turn.</p>`,
  },
});
