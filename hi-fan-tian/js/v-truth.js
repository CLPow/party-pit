import { t, addStrings } from './i18n.js';
import { esc, patch, slots, seat, onAct, pop, avatar } from './ui.js';
import { MINI_ICON, miniName, miniTitle, miniNarration, renderMini, miniAct, miniSeat } from './v-mini.js';

export const icon = '🎡';
export const color = '#9b6bff';
export const name = () => t('td_name');
export const blurb = () => t('td_blurb');

export const presets = () => [
  { id: 'mini', icon: '🎮', name: t('tdp_mini'), desc: t('tdpd_mini'), patch: { picker: 'mini', source: 'players', level: 'mild' } },
  { id: 'wheel', icon: '🎡', name: t('tdp_wheel'), desc: t('tdpd_wheel'), patch: { picker: 'wheel', source: 'players', level: 'mild' } },
  { id: 'cards', icon: '🃏', name: t('tdp_cards'), desc: t('tdpd_cards'), patch: { picker: 'mini', source: 'deck', level: 'mild' } },
  { id: 'spicy', icon: '🌶️', name: t('tdp_spicy'), desc: t('tdpd_spicy'), patch: { picker: 'mini', source: 'deck', level: 'spicy' } },
];

let spunKey = '';

export function settingsUI(s) {
  return [
    { k: 'picker', type: 'seg', label: t('td_picker'), opts: [['mini', t('td_pickMini')], ['wheel', t('td_pickWheel')]], val: s.picker },
    ...(s.picker === 'mini' ? [{ k: 'minis', type: 'chips', label: t('td_minis'), opts: Object.keys(MINI_ICON).map((k) => [k, `${MINI_ICON[k]} ${miniName(k)}`]), val: s.minis }] : []),
    { k: 'source', type: 'seg', label: t('td_source'), sub: t('td_sourceSub'), opts: [['players', t('td_srcPlayers')], ['deck', t('td_srcDeck')]], val: s.source },
    { k: 'rounds', type: 'step', label: t('td_rounds'), min: 1, max: 40, val: s.rounds, fmt: (v) => t('rounds', { n: v }) },
    { k: 'level', type: 'seg', label: t('td_level'), opts: [['mild', '🙂 ' + t('td_lvMild')], ['spicy', '🌶️ ' + t('td_lvSpicy')]], val: s.level },
    ...(s.source === 'deck' ? [{ k: 'swaps', type: 'step', label: t('td_swaps'), sub: t('td_swapsSub'), min: 0, max: 3, val: s.swaps, fmt: (v) => (v ? v : t('off')) }] : []),
    { k: 'judgeSecs', type: 'step', label: t('td_judge'), min: 8, max: 40, val: s.judgeSecs, fmt: (v) => t('secs', { n: v }) },
  ];
}

export function rules() { return t('td_rules'); }

export function title(c) {
  const g = c.g;
  const sub = g.penalty ? t('td_penaltySub', { r: g.round, n: g.rounds }) : t('td_sub', { r: g.round, n: g.rounds });
  const tn = g.target ? c.name(g.target) : '';
  switch (g.phase) {
    case 'mini': return { title: miniTitle(c), sub };
    case 'ask': return { title: g.kind === 'truth' ? t('td_tAskT', { name: tn }) : t('td_tAskD', { name: tn }), sub };
    case 'spin': return { title: g.penalty ? t('td_tPenalty') : t('td_tSpin', { name: c.name(g.spinner) }), sub };
    case 'spinning': return { title: t('td_tSpinning'), sub };
    case 'choose': return { title: t('td_tChoose', { name: tn }), sub };
    case 'perform': return { title: g.kind === 'truth' ? t('td_tTruth', { name: tn }) : t('td_tDare', { name: tn }), sub };
    case 'judge': return { title: t('td_tJudge'), sub };
    case 'verdict': return { title: g.verdict?.pass ? t('td_tPass') : t('td_tFail'), sub };
    default: return { title: name(), sub };
  }
}

export const phaseKey = (c) => `${c.g.round}:${c.g.card?.id || ''}:${c.g.mini ? c.g.mini.phase + c.g.mini.round : ''}`;

export function turnOf(c) {
  const g = c.g;
  if (g.phase === 'spin') return { id: g.spinner, next: null, what: t('td_spin'), key: `${g.round}:spin` };
  if (g.phase === 'choose' || (g.phase === 'perform' && !g.card?.custom)) return { id: g.target, next: null, what: g.phase === 'choose' ? t('td_youChoose') : g.kind === 'truth' ? t('td_youTruth') : t('td_youDare'), key: `${g.round}:${g.phase}` };
  return null;
}

export function narration(c) {
  const g = c.g;
  if (g.phase === 'mini') return miniNarration(c);
  if (g.phase === 'choose') return t('td_nChoose', { name: c.rawName(g.target) });
  if (g.phase === 'ask') return g.kind === 'truth' ? t('td_nAskT', { name: c.rawName(g.target) }) : t('td_nAskD', { name: c.rawName(g.target) });
  if (g.phase === 'perform' && g.card) return c.L(g.card);
  return '';
}

export function onPhase(c) {
  const g = c.g;
  if (g.phase === 'spinning') c.sfx('spin');
  if (g.phase === 'choose' && g.target === c.me) { c.sfx('turn'); c.buzz(80); }
  if (g.phase === 'verdict') c.sfx(g.verdict?.pass ? 'good' : 'bad');
}

const WHEEL_COLORS = ['#ff3d7f', '#ffb020', '#3ddc84', '#22d3ee', '#9b6bff', '#ff7a45', '#f4d03f', '#2ec4b6', '#e05cff', '#5b8cff'];

function wheel(g, c) {
  const ids = g.ids;
  const n = ids.length || 1;
  const seg = 360 / n;
  const stops = ids.map((id, i) => `${c.P(id)?.color || WHEEL_COLORS[i % WHEEL_COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',');
  const labels = n <= 16 ? ids.map((id, i) => {
    const a = ((i + 0.5) * seg * Math.PI) / 180;
    const x = 50 + 36 * Math.sin(a);
    const y = 50 - 36 * Math.cos(a);
    return `<span style="position:absolute;left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;transform:translate(-50%,-50%) rotate(${((i + 0.5) * seg).toFixed(1)}deg);font-size:${n > 10 ? 18 : 26}px;line-height:1">${esc(c.P(id)?.emoji || '?')}</span>`;
  }).join('') : '';
  return `<div class="wheel-wrap"><div class="wheel-ptr"></div><div class="wheel" id="wheel" style="background:conic-gradient(${stops});position:relative">${labels}</div><div class="wheel-hub">🎯</div></div>`;
}

function spinTo(g) {
  const el = document.getElementById('wheel');
  if (!el || !g.target) return;
  const n = g.ids.length;
  const seg = 360 / n;
  const k = g.ids.indexOf(g.target);
  const jitter = (((g.spinSeed || 0) % 1000) / 1000 - 0.5) * seg * 0.6;
  const final = 360 * (5 + ((g.spinSeed || 0) % 3)) + (360 - (k + 0.5) * seg) + jitter;
  const key = `${g.round}:${g.target}`;
  if (el.dataset.spun === key) return;
  el.dataset.spun = key;
  if (spunKey === key) { el.style.transition = 'none'; el.style.transform = `rotate(${final}deg)`; return; }
  spunKey = key;
  el.style.transition = 'none';
  el.style.transform = 'rotate(0deg)';
  void el.offsetWidth;
  el.style.transition = 'transform 3.8s cubic-bezier(.12,.75,.16,1)';
  el.style.transform = `rotate(${final}deg)`;
}

function cardHtml(c) {
  const g = c.g;
  if (!g.card) return '';
  const fx = g.card.fx;
  let fxl = '';
  if (fx?.badge) fxl = `🏷️ ${esc(c.L(fx.badge))}`;
  if (fx?.emoji) fxl = `${esc(fx.emoji)} ${t('td_fxEmoji')}`;
  if (fx?.rename) fxl = `✏️ ${t('td_fxRename')}`;
  if (g.card.custom) return `<div class="tdcard ${g.card.kind}"><div class="tk">${g.card.kind === 'truth' ? t('td_truthK') : t('td_dareK')}</div><div class="tt">${t('td_customCard')}</div></div>`;
  return `<div class="tdcard ${g.card.kind}"><div class="tk">${g.card.kind === 'truth' ? t('td_truthK') : t('td_dareK')} · ${g.card.lvl === 'spicy' ? '🌶️' : '🙂'}</div><div class="tt">${esc(c.L(g.card))}</div>${fxl ? `<div class="tf">${fxl} · ${t('td_fxNote')}</div>` : ''}</div>`;
}

export function render(c) {
  const g = c.g;
  const s = slots(c.stage, 'td:' + g.phase + (g.mini ? ':' + g.mini.type + g.mini.phase + g.mini.round : ''), ['top', 'mid', 'seats']);
  onAct(c.stage, (a) => act(c, a));
  const me = c.me;
  const isT = g.target === me;
  c.timer(['choose', 'perform', 'judge'].includes(g.phase) ? g.deadline : 0, g.phase === 'perform' ? (g.card?.secs || 60) * 1000 : g.phase === 'judge' ? g.set.judgeSecs * 1000 : g.set.chooseSecs * 1000);
  if (g.phase === 'mini' && g.mini) {
    renderMini(c, s);
  } else if (g.phase === 'ask') {
    const p = c.P(g.target);
    patch(s.top, `<div class="spot-card">${avatar(p)}<div class="grow"><div class="who">${esc(c.name(g.target))}</div><div class="what">${g.kind === 'truth' ? t('td_truthK') : t('td_dareK')}</div></div></div><div class="big-msg">${isT ? (g.kind === 'truth' ? t('td_askYouT') : t('td_askYouD')) : (g.kind === 'truth' ? t('td_askT', { name: esc(c.name(g.target)) }) : t('td_askD', { name: esc(c.name(g.target)) }))}</div><div class="hint">${c.mode === 'online' ? t('td_askVoice') : t('td_askRoom')}</div>${g.card ? cardHtml(c) : ''}`);
    patch(s.mid, `<div class="actions ctl"><button class="btn big hot" data-a="asked">${t('td_asked')}</button><button class="btn ghost" data-a="inspire">💡 ${g.card ? t('td_inspire2') : t('td_inspire')}</button></div>`);
  } else if (g.phase === 'spin' || g.phase === 'spinning') {
    const canSpin = g.phase === 'spin' && (g.spinner === me || c.host);
    patch(s.top, wheel(g, c));
    patch(s.mid, g.phase === 'spin' ? (canSpin ? `<div class="actions ctl"><button class="btn big gold" data-a="spin">🎡 ${t('td_spin')}</button></div>` : `<div class="hint">${t('td_waitSpin', { name: esc(c.name(g.spinner)) })}</div>`) : `<div class="big-msg" id="spinRes"></div>`);
    if (g.phase === 'spinning') {
      spinTo(g);
      const res = document.getElementById('spinRes');
      if (res && !res._set) {
        res._set = true;
        setTimeout(() => { if (res.isConnected) { res.innerHTML = `🎯 ${esc(c.name(g.target))}`; pop(res); } }, 3700);
      }
    }
  } else if (g.phase === 'choose') {
    const p = c.P(g.target);
    patch(s.top, `<div class="spot-card">${avatar(p)}<div class="grow"><div class="who">${esc(c.name(g.target))}</div><div class="what">${isT ? t('td_youChoose') : t('td_choosing')}</div></div></div>`);
    patch(s.mid, isT ? `<div class="choose2 ctl"><button class="btn cool" data-a="truth"><span>💬</span>${t('td_truthK')}</button><button class="btn hot" data-a="dare"><span>🔥</span>${t('td_dareK')}</button></div>` : '');
  } else if (g.phase === 'perform') {
    const renaming = g.card?.fx?.rename && !isT;
    patch(s.top, `${cardHtml(c)}<div class="hint">${isT ? (g.kind === 'truth' ? t('td_youTruth') : t('td_youDare')) : t('td_watch', { name: esc(c.name(g.target)) })}</div>`);
    const key = `${isT}:${g.card?.id}:${g.swapsLeft[me]}:${!!g.nick}:${renaming}`;
    if (s.mid._k !== key) {
      s.mid._k = key;
      let html = '';
      if (isT) html = `<div class="actions ctl"><button class="btn big good" data-a="done">${t('td_done')}</button>${g.swapsLeft[me] ? `<button class="btn ghost" data-a="swap">🔁 ${t('td_swap', { n: g.swapsLeft[me] })}</button>` : ''}</div>`;
      else if (renaming && !g.nick) html = `<div class="inputrow ctl"><input id="nickIn" maxlength="14" placeholder="${esc(t('td_nickPh'))}" autocomplete="off"><button class="btn hot" data-a="nick">${t('td_nickGo')}</button></div>`;
      else if (renaming && g.nick) html = `<div class="hint">✏️ ${esc(g.nick)}</div>`;
      if (c.host && !isT) html += `<div class="actions"><button class="btn small ghost" data-a="done">${t('td_hostDone')}</button></div>`;
      patch(s.mid, html);
    }
  } else if (g.phase === 'judge') {
    const mine = c.priv.judge;
    patch(s.top, `${cardHtml(c)}<div class="big-msg">${isT ? t('td_waitJudge') : t('td_judgeQ', { name: esc(c.name(g.target)) })}</div><div class="hint">${t('everyoneIn', { n: g.judged.length, m: g.ids.length - 1 })}</div>`);
    patch(s.mid, !isT && g.ids.includes(me) ? `<div class="choose2 ctl"><button class="btn ${mine === 1 ? 'good' : 'ghost'}" data-a="yes"><span>👍</span>${t('td_yes')}</button><button class="btn ${mine === 0 ? 'bad' : 'ghost'}" data-a="no"><span>👎</span>${t('td_no')}</button></div>` : '');
  } else if (g.phase === 'verdict') {
    const v = g.verdict;
    patch(s.top, `${cardHtml(c)}<div class="big-msg">${v.pass ? t('td_passMsg', { name: esc(c.name(g.target)) }) : t('td_failMsg', { name: esc(c.name(g.target)) })}</div><div class="hint">👍 ${v.yes} · 👎 ${v.no}</div>`);
    patch(s.mid, c.host ? `<div class="actions"><button class="btn ghost" data-a="next">${t('next')}</button></div>` : '');
  }
  const ids = g.ids;
  patch(s.seats, `<div class="seats ${ids.length > 16 ? 'dense' : ''}">${ids.map((id) => seat(c, id, {
    cls: g.phase === 'mini' && g.mini ? miniSeat(g.mini, id) : id === g.target && g.phase !== 'spin' ? 'spot' : g.phase === 'judge' && g.judged.includes(id) ? 'voted' : '',
    sub: g.penalty ? '' : (g.tally[id] ? (g.tally[id] > 0 ? '+' : '') + g.tally[id] : ''),
  })).join('')}</div>`);
  if (c.stage._fresh) pop(s.top);
}

function act(c, a) {
  if (a.startsWith('mi:')) { miniAct(c, a); return; }
  switch (a) {
    case 'asked': c.send({ a: 'asked' }); break;
    case 'inspire': c.sfx('tap'); c.send({ a: 'inspire' }); break;
    case 'spin': c.send({ a: 'spin' }); break;
    case 'truth': c.send({ a: 'choose', kind: 'truth' }); break;
    case 'dare': c.send({ a: 'choose', kind: 'dare' }); break;
    case 'done': c.send({ a: 'done', host: c.g.target !== c.me }); break;
    case 'swap': c.send({ a: 'swap' }); break;
    case 'yes': c.sfx('tap'); c.send({ a: 'judge', v: 1 }); break;
    case 'no': c.sfx('tap'); c.send({ a: 'judge', v: 0 }); break;
    case 'next': c.send({ a: 'next', host: true }); break;
    case 'nick': {
      const v = document.getElementById('nickIn')?.value || '';
      if (v.trim()) c.send({ a: 'nick', text: v });
      break;
    }
    default: break;
  }
}

export function resultHero(c, r) {
  if (r.penalty) return `<div class="rh">😈 ${t('td_penDone')}</div>`;
  const best = Object.entries(r.pts).sort((a, b) => b[1] - a[1])[0];
  return `<div class="rh">🎡 ${best && best[1] > 0 ? t('td_best', { name: esc(c.name(best[0])) }) : t('td_over')}</div>${r.losers.length ? `<div class="rs">${t('td_chicken', { names: r.losers.map((id) => esc(c.name(id))).join('、') })}</div>` : ''}`;
}

addStrings({
  zh: {
    td_name: '真心话大冒险',
    tdp_mini: '小游戏定生死',
    tdpd_mini: '玩小游戏，输的人接受挑战，题目大家出',
    tdp_wheel: '转盘随机',
    tdpd_wheel: '转盘决定谁，题目大家出',
    tdp_cards: 'App 出题',
    tdpd_cards: '小游戏决定谁，App 抽卡出题',
    td_level: '尺度',
    td_lvMild: '温和',
    td_lvSpicy: '刺激',
    tdp_spicy: '刺激版',
    tdpd_spicy: '更大胆的卡牌，适合熟朋友',
    td_tAskT: '大家给 {name} 出真心话',
    td_tAskD: '大家给 {name} 出大冒险',
    td_nAskT: '大家想一个真心话问{name}。',
    td_nAskD: '大家想一个大冒险给{name}。',
    td_askYouT: '大家正在商量要问你什么… 😬',
    td_askYouD: '大家正在商量要你做什么… 😬',
    td_askT: '一起想一个真心话问 {name}！',
    td_askD: '一起想一个大冒险给 {name}！',
    td_askVoice: '在语音里商量，想好了就点下面的按钮。不限时。',
    td_askRoom: '当面商量，想好了就点下面的按钮。不限时。',
    td_asked: '想好了，开始！',
    td_inspire: '没灵感？抽一张卡',
    td_inspire2: '换一张',
    td_customCard: '大家出的题 🗣️',
    td_blurb: '转盘点名，真心话还是大冒险？也可以当输家惩罚',
    td_rounds: '转几次',
    td_spicy: '刺激模式 🌶️',
    td_spicySub: '加入更大胆的问题和挑战（不低俗）',
    td_swaps: '换卡次数',
    td_swapsSub: '每人可以换掉不想做的卡',
    td_judge: '评判时间',
    td_sub: '第 {r}/{n} 局',
    td_penaltySub: '惩罚 {r}/{n}',
    td_tPenalty: '😈 惩罚时间',
    td_tSpin: '{name} 转盘',
    td_tSpinning: '转啊转…',
    td_tChoose: '{name} 选择中',
    td_tTruth: '{name} 的真心话',
    td_tDare: '{name} 的大冒险',
    td_tJudge: '大家来评判',
    td_tPass: '过关！',
    td_tFail: '不过关！',
    td_nChoose: '{name}，真心话还是大冒险？',
    td_spin: '转！',
    td_waitSpin: '等 {name} 转盘…',
    td_youChoose: '你被选中了！真心话还是大冒险？',
    td_choosing: '正在选择… 🤔',
    td_truthK: '真心话',
    td_dareK: '大冒险',
    td_fxEmoji: '头像变身',
    td_fxRename: '大家给你起外号',
    td_fxNote: '过关后生效，到下一局结束',
    td_youTruth: '老实回答！大家都在听 👂',
    td_youDare: '开始挑战！做完按“完成了”',
    td_watch: '看 {name} 表演 🍿',
    td_done: '完成了 ✓',
    td_hostDone: '房主：结束表演',
    td_swap: '换一张（剩 {n}）',
    td_nickPh: '给他起个外号',
    td_nickGo: '就叫这个',
    td_waitJudge: '等大家评判…',
    td_judgeQ: '{name} 过关了吗？',
    td_yes: '过关',
    td_no: '不算',
    td_passMsg: '🎉 {name} 过关 +2',
    td_failMsg: '😝 {name} 不过关 -1',
    td_penDone: '惩罚完成！下次别输了',
    td_best: '{name} 是今晚最勇敢的人！',
    td_over: '真心话大冒险结束',
    td_chicken: '最怂的人：{names}',
    td_rules: `<h3>玩法</h3><p>每轮先玩一个<b>小游戏</b>（反应王、手速王、石头剪刀布、摇骰子），输的人选择<b>真心话</b>或<b>大冒险</b>。题目由大家在语音里或当面一起商量决定，不限时；没灵感也可以让 App 抽一张卡。完成后其他人投票是否过关：过关 +2，不过关 -1。</p>
<h3>卡牌会看场景</h3><p>线下会抽需要面对面的挑战；线上抽语音能完成的挑战；混合模式按被选中的人在哪里来抽。有些挑战由 App 执行，例如帮你改外号、换头像、挂上“只能说方言”的标签。</p>
<h3>当惩罚用</h3><p>在大厅打开“输了要接受惩罚”，每个游戏结束后，房主可以让输家转盘接受惩罚。</p>
<h3>尊重</h3><p>任何人都可以用“换一张”。玩得开心最重要，别勉强别人。</p>`,
  },
  en: {
    td_name: 'Truth or Dare',
    tdp_mini: 'Mini-game showdown',
    tdpd_mini: 'Lose a mini-game, take the challenge. The group decides it',
    tdp_wheel: 'Spin the wheel',
    tdpd_wheel: 'The wheel picks who. The group decides it',
    tdp_cards: 'App cards',
    tdpd_cards: 'A mini-game picks who, a card sets the challenge',
    td_level: 'Intensity',
    td_lvMild: 'Mild',
    td_lvSpicy: 'Spicy',
    tdp_spicy: 'Spicy',
    tdpd_spicy: 'Bolder cards, for close friends',
    td_tAskT: 'Pick a truth for {name}',
    td_tAskD: 'Pick a dare for {name}',
    td_nAskT: 'Everyone, think of a truth question for {name}.',
    td_nAskD: 'Everyone, think of a dare for {name}.',
    td_askYouT: 'Everyone is deciding what to ask you… 😬',
    td_askYouD: 'Everyone is deciding what you must do… 😬',
    td_askT: 'Decide together on a truth for {name}!',
    td_askD: 'Decide together on a dare for {name}!',
    td_askVoice: 'Talk it over on voice, then tap the button. No timer.',
    td_askRoom: 'Talk it over face to face, then tap the button. No timer.',
    td_asked: 'Decided, go!',
    td_inspire: 'Need ideas? Draw a card',
    td_inspire2: 'Another card',
    td_customCard: 'The group’s challenge 🗣️',
    td_blurb: 'Spin the wheel: truth or dare? Also works as the losers’ penalty',
    td_rounds: 'Spins',
    td_spicy: 'Spicy mode 🌶️',
    td_spicySub: 'Adds bolder questions and dares (never crude)',
    td_swaps: 'Card swaps',
    td_swapsSub: 'Each player can swap away a card they don’t want',
    td_judge: 'Judging time',
    td_sub: 'Round {r}/{n}',
    td_penaltySub: 'Penalty {r}/{n}',
    td_tPenalty: '😈 Penalty time',
    td_tSpin: '{name} spins',
    td_tSpinning: 'Spinning…',
    td_tChoose: '{name} is choosing',
    td_tTruth: '{name}’s truth',
    td_tDare: '{name}’s dare',
    td_tJudge: 'Judge it',
    td_tPass: 'Passed!',
    td_tFail: 'Failed!',
    td_nChoose: '{name}, truth or dare?',
    td_spin: 'Spin!',
    td_waitSpin: 'Waiting for {name} to spin…',
    td_youChoose: 'It’s you! Truth or dare?',
    td_choosing: 'Choosing… 🤔',
    td_truthK: 'Truth',
    td_dareK: 'Dare',
    td_fxEmoji: 'avatar makeover',
    td_fxRename: 'the group picks your nickname',
    td_fxNote: 'Applies if passed, until the next game ends',
    td_youTruth: 'Answer honestly! Everyone is listening 👂',
    td_youDare: 'Go! Tap “Done” when finished',
    td_watch: 'Watch {name} 🍿',
    td_done: 'Done ✓',
    td_hostDone: 'Host: end the turn',
    td_swap: 'Swap card ({n} left)',
    td_nickPh: 'Give them a nickname',
    td_nickGo: 'Use this',
    td_waitJudge: 'Waiting for the verdict…',
    td_judgeQ: 'Did {name} pass?',
    td_yes: 'Pass',
    td_no: 'Nope',
    td_passMsg: '🎉 {name} passed +2',
    td_failMsg: '😝 {name} failed −1',
    td_penDone: 'Penalty served! Don’t lose next time',
    td_best: '{name} is the bravest tonight!',
    td_over: 'Truth or Dare is over',
    td_chicken: 'Biggest chicken: {names}',
    td_rules: `<h3>How to play</h3><p>Each round starts with a quick <b>mini-game</b> (Reaction King, Tap Frenzy, Rock Paper Scissors or Dice Roll). The loser picks <b>Truth</b> or <b>Dare</b>. Everyone decides the question or challenge together on voice or face to face, with no timer, or draws an app card for ideas. Then the others vote: pass +2, fail −1.</p>
<h3>Cards fit the setting</h3><p>In person you get face-to-face dares; online you get dares you can do over voice; in mixed mode it depends on where the chosen player is. Some dares are enforced by the app: a nickname, a new avatar, or a “dialect only” badge.</p>
<h3>As a penalty</h3><p>Turn on “Losers take a penalty” in the lobby. After each game the host can send the losers to the wheel.</p>
<h3>Be kind</h3><p>Anyone can swap a card. Fun comes first: never pressure anyone.</p>`,
  },
});
