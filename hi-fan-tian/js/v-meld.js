import { t, addStrings } from './i18n.js';
import { esc, patch, slots, seat, onAct, pop, avatar } from './ui.js';

export const icon = '🧠';
export const color = '#22d3ee';
export const name = () => t('md_name');
export const blurb = () => t('md_blurb');

export const presets = () => [
  { id: 'std', icon: '🧠', name: t('mdp_std'), desc: t('mdpd_std'), patch: { rounds: 8, answerSecs: 0 } },
  { id: 'quick', icon: '⚡', name: t('mdp_quick'), desc: t('mdpd_quick'), patch: { rounds: 5, answerSecs: 20 } },
  { id: 'long', icon: '🏃', name: t('mdp_long'), desc: t('mdpd_long'), patch: { rounds: 12, answerSecs: 0 } },
];

let sel = null;

export function settingsUI(s) {
  return [
    { k: 'rounds', type: 'step', label: t('md_rounds'), min: 3, max: 20, val: s.rounds, fmt: (v) => t('rounds', { n: v }) },
    { k: 'answerSecs', type: 'step', label: t('md_ans'), list: [0, 20, 30, 45, 60, 90], val: s.answerSecs, fmt: (v) => (v ? t('secs', { n: v }) : t('uc_noTimer')) },
    { k: 'mergeSecs', type: 'step', label: t('md_merge'), sub: t('md_mergeSub'), min: 5, max: 60, step: 5, val: s.mergeSecs, fmt: (v) => t('secs', { n: v }) },
  ];
}

export function rules() { return t('md_rules'); }

export function title(c) {
  const g = c.g;
  const sub = t('md_sub', { r: g.round, n: g.rounds });
  if (g.phase === 'answer') return { title: t('md_tAnswer'), sub };
  if (g.phase === 'groups') return { title: t('md_tGroups'), sub };
  return { title: t('md_tScore'), sub };
}

export const phaseKey = (c) => String(c.g.round);
export function card(c) { return c.g.phase === 'answer' && c.g.round === 1 ? { icon: '🧠', title: t('md_name'), sub: t('md_hint') } : null; }
export function onPhase(c) {
  sel = null;
  if (c.g.phase === 'groups') c.sfx('reveal');
  if (c.g.phase === 'score') c.sfx('good');
  if (c.g.phase === 'answer') c.sfx('turn');
}

function groupsHtml(c) {
  const g = c.g;
  const asc = [...g.groups].sort((x, y) => x.ids.length - y.ids.length);
  return `<div class="groups herdview">${asc.map((gr, i) => {
    const herd = g.herd && gr.key === g.herd;
    const pts = g.gained ? g.gained[gr.ids[0]] : null;
    const cow = gr.ids.length === 1 && g.cow === gr.ids[0] && g.phase === 'score';
    return `<div class="grp ${herd ? 'top herd' : ''} ${sel === gr.key ? 'sel' : ''} ${cow ? 'cow' : ''}" style="--d:${i * 0.35}s" ${c.host && g.phase === 'groups' ? `data-a="g:${esc(gr.key)}" role="button"` : ''}><div class="gh"><span>${esc(gr.label)}</span><i>${gr.ids.length}</i></div><div class="gm">${gr.ids.map((id) => `<span ${c.host && g.phase === 'groups' && gr.ids.length > 1 ? `data-a="s:${esc(id)}"` : ''}>${esc(c.P(id)?.emoji || '')} ${esc(c.name(id))}</span>`).join('')}</div>${herd ? `<div class="gp">🐑 ${t('md_herd')} +1</div>` : pts === 0 && g.phase === 'score' ? `<div class="gp z">${cow ? '🐄 ' + t('md_cowGet') : '+0'}</div>` : ''}</div>`;
  }).join('')}</div>`;
}

export function render(c) {
  const g = c.g;
  const s = slots(c.stage, 'md:' + g.phase, ['now', 'top', 'mid', 'seats']);
  onAct(c.stage, (a) => act(c, a));
  c.timer(g.deadline, (g.phase === 'answer' ? g.set.answerSecs : g.phase === 'groups' ? g.set.mergeSecs : 6) * 1000);
  patch(s.now, c.display ? '' : `<div class="now-line ${g.phase === 'answer' && !c.priv.answer ? '' : 'idle'}">${g.phase === 'answer' ? (c.priv.answer ? t('md_wait') : t('md_hint')) : g.phase === 'groups' ? (c.host ? t('md_hostMerge') : t('md_nowGroups')) : g.herd ? t('md_nowHerd') : (g.groups?.[0]?.ids.length || 0) < 2 ? t('md_nowNone') : t('md_nowTie')}</div>`);
  patch(s.top, `<div class="prompt">${esc(c.L(g.prompt))}</div>`);
  if (g.phase === 'answer') {
    const mine = c.priv.answer;
    const key = `${g.round}:${!!mine}`;
    if (s.mid._k !== key) {
      s.mid._k = key;
      patch(s.mid, c.priv.playing ? (mine ? `<div class="big-msg">✓ ${esc(mine)}</div>` : `<div class="inputrow ctl"><input id="meldIn" maxlength="24" placeholder="${esc(t('md_ph'))}" autocomplete="off"><button class="btn hot" data-a="send">${t('md_send')}</button></div>`) : '');
      if (!mine) setTimeout(() => document.getElementById('meldIn')?.focus({ preventScroll: true }), 60);
    }
    patch(s.seats, `<div class="hint">${t('everyoneIn', { n: g.answered.length, m: g.ids.length })}</div><div class="seats ${g.ids.length > 16 ? 'dense' : ''}">${g.ids.map((id) => seat(c, id, { cls: g.answered.includes(id) ? 'voted' : '', sub: String(g.total[id] || 0), tagr: g.cow === id ? '🐄' : '' })).join('')}</div>`);
  } else {
    const changed = patch(s.mid, `${groupsHtml(c)}${c.host ? `<div class="actions"><button class="btn ghost" data-a="next">${t('next')}</button></div>` : ''}`);
    if (changed && g.phase === 'score' && g.cowMoved && g.cow) c.toast(t('md_cowMoved', { name: c.rawName(g.cow) }));
    const ranked = [...g.ids].sort((a, b) => g.total[b] - g.total[a]).slice(0, 10);
    patch(s.seats, `<div class="card"><h3>${t('md_top')}</h3><div class="board">${ranked.map((id) => `<div class="br"><span class="rk">${g.ids.filter((x) => g.total[x] > g.total[id]).length + 1}</span>${avatar(c.P(id))}<span class="nm">${esc(c.name(id))}${g.cow === id ? ' 🐄' : ''}</span><span class="sc">${g.total[id]}</span></div>`).join('')}</div></div>`);
  }
  if (c.stage._fresh) pop(s.top);
}

function act(c, a) {
  const g = c.g;
  if (a === 'send') {
    const v = document.getElementById('meldIn')?.value || '';
    if (v.trim()) c.send({ a: 'answer', text: v });
    return;
  }
  if (a === 'next') { c.send({ a: 'next', host: true }); return; }
  if (a.startsWith('s:')) { c.send({ a: 'split', who: a.slice(2), host: true }); return; }
  if (a.startsWith('g:')) {
    const k = a.slice(2);
    if (!sel) { sel = k; render(c); return; }
    if (sel === k) { sel = null; render(c); return; }
    c.send({ a: 'merge', from: sel, into: k, host: true });
    sel = null;
  }
  void g;
}

document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'meldIn') document.querySelector('[data-a="send"]')?.click(); });

export function resultHero(c, r) {
  const names = (r.winners || []).map((x) => c.name(x)).join(t('md_and'));
  return `<div class="rh">🧠 ${names ? t((r.winners || []).length > 1 ? 'md_winMany' : 'md_win', { name: esc(names) }) : ''}</div><div class="rs">${t('md_winSub')}</div>`;
}

addStrings({
  zh: {
    md_name: '心有灵犀',
    md_and: '、',
    md_herd: '大多数',
    md_cowGet: '粉红牛！',
    md_cowMoved: '🐄 粉红牛跑到 {name} 那里了！拿着它不能赢',
    md_nowGroups: '看看大家写了什么…房主可以合并意思一样的答案',
    md_nowHerd: '和最多人一样的 +1 分！',
    md_nowTie: '最多人的答案平手，这题没人得分',
    md_nowNone: '没有人写到一样的答案，这题没人得分',
    mdp_std: '标准',
    mdpd_std: '8 题，每题 30 秒',
    mdp_quick: '快速',
    mdpd_quick: '5 题，每题 20 秒',
    mdp_long: '马拉松',
    mdpd_long: '12 题，看谁最懂大家',
    md_blurb: '同一个题目，大家写答案，和最多人一样就得分',
    md_rounds: '题数',
    md_ans: '作答时间',
    md_merge: '归类时间',
    md_mergeSub: '房主可以把意思一样的答案合并',
    md_sub: '第 {r}/{n} 题',
    md_tAnswer: '写下你的答案',
    md_tGroups: '大家的答案',
    md_tScore: '得分',
    md_ph: '一个词就好',
    md_send: '提交',
    md_hint: '猜大部分人会写什么！',
    md_wait: '等其他人…',
    md_hostMerge: '房主：先点一组再点另一组可以合并；点名字可以拆出来。',
    md_top: '目前排名',
    md_win: '{name} 和大家最心有灵犀！',
    md_winMany: '{name} 并列和大家最心有灵犀！',
    md_winSub: '跟最多人想到一块去的人赢',
    md_rules: `<h3>玩法</h3><p>每题大家同时写一个答案（例如「说一种早餐」），揭晓时从最少人的答案开始，<b>最后亮出人数最多的那一组</b>。和最多人一样的每人 <b>+1 分</b>；如果最多人的两组一样多，这题没人得分。</p><h3>🐄 粉红牛</h3><p>如果只有一个人写了跟所有人都不一样的答案，他就拿到粉红牛。拿着粉红牛的人<b>不能赢</b>，直到另一个人接手。</p><h3>归类</h3><p>「nasi lemak」和「椰浆饭」算一样吗？房主可以把意思相同的答案合并。</p>`,
  },
  en: {
    md_name: 'Mind Meld',
    md_and: ' & ',
    md_herd: 'The herd',
    md_cowGet: 'Pink Cow!',
    md_cowMoved: '🐄 The Pink Cow moves to {name}! You can’t win holding it',
    md_nowGroups: 'See what everyone wrote… the host can merge matching answers',
    md_nowHerd: 'Matching the biggest group scores +1!',
    md_nowTie: 'Tie for the biggest group, so nobody scores',
    md_nowNone: 'Nobody matched anyone, so nobody scores',
    mdp_std: 'Standard',
    mdpd_std: '8 prompts, 30 s each',
    mdp_quick: 'Quick',
    mdpd_quick: '5 prompts, 20 s each',
    mdp_long: 'Marathon',
    mdpd_long: '12 prompts. Who knows the crowd best?',
    md_blurb: 'Everyone answers the same prompt. Match the most people to score',
    md_rounds: 'Prompts',
    md_ans: 'Answer time',
    md_merge: 'Grouping time',
    md_mergeSub: 'The host can merge answers that mean the same thing',
    md_sub: 'Prompt {r}/{n}',
    md_tAnswer: 'Write your answer',
    md_tGroups: 'Everyone’s answers',
    md_tScore: 'Scores',
    md_ph: 'One word is enough',
    md_send: 'Submit',
    md_hint: 'Guess what most people will write!',
    md_wait: 'Waiting for others…',
    md_hostMerge: 'Host: tap one group, then another, to merge them. Tap a name to split it out.',
    md_top: 'Standings',
    md_win: '{name} is most in sync with the group!',
    md_winMany: '{name} are tied as most in sync with the group!',
    md_winSub: 'Whoever thinks like the crowd wins',
    md_rules: `<h3>How to play</h3><p>Everyone answers the same prompt at once (e.g. “Name a breakfast food”). Answers are revealed from the smallest group up, <b>ending with the biggest herd</b>. Everyone in the single biggest group scores <b>+1</b>; if two groups tie for biggest, nobody scores.</p><h3>🐄 Pink Cow</h3><p>If exactly one person’s answer matches nobody, they get the Pink Cow. Whoever holds it <b>can’t win</b> until someone else takes it.</p><h3>Grouping</h3><p>Is “nasi lemak” the same as “椰浆饭”? The host can merge answers that mean the same thing.</p>`,
  },
});
