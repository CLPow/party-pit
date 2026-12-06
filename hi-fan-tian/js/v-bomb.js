import { t, addStrings } from './i18n.js';
import { esc, patch, slots, onPick, onAct, pop, ring } from './ui.js';

export const icon = '💣';
export const color = '#ff7a45';
export const name = () => t('bo_name');
export const blurb = () => t('bo_blurb');

export const presets = (n) => [
  { id: 'one', icon: '💥', name: t('bop_one'), desc: t('bopd_one'), patch: { lives: 1, endAfter: 1, max: 100 } },
  { id: 'three', icon: '💣', name: t('bop_three'), desc: t('bopd_three'), patch: { lives: 1, endAfter: 3, max: 100 } },
  { id: 'lives', icon: '❤️', name: t('bop_lives'), desc: t('bopd_lives'), patch: { lives: 3, endAfter: 0, max: 100 } },
  { id: 'big', icon: '🔢', name: t('bop_big'), desc: t('bopd_big'), patch: { lives: 1, endAfter: 3, max: 1000 } },
];

let entry = '';
let picking = false;
let lastBoom = '';

export function settingsUI(s) {
  return [
    { k: 'max', type: 'seg', num: true, label: t('bo_max'), opts: [50, 100, 200, 500, 1000].map((v) => [v, '1–' + v]), val: s.max },
    { k: 'rounds', type: 'step', label: t('bo_rounds'), min: 1, max: 10, val: s.rounds, fmt: (v) => t('rounds', { n: v }) },
    { k: 'turnSecs', type: 'step', label: t('bo_turn'), min: 5, max: 30, val: s.turnSecs, fmt: (v) => t('secs', { n: v }) },
    { k: 'speedup', type: 'tog', label: t('bo_speed'), sub: t('bo_speedSub'), val: s.speedup },
    { k: 'cards', type: 'tog', label: t('bo_cards'), sub: t('bo_cardsSub'), val: s.cards },
  ];
}

export function rules() { return t('bo_rules'); }

export function title(c) {
  const g = c.g;
  const sub = t('bo_sub2', { n: g.outList.length, m: g.goal });
  if (g.phase === 'boom') return { title: t('bo_tBoom', { name: c.name(g.boom.id) }), sub };
  return { title: g.cur === c.me ? t('bo_tYou') : t('bo_tTurn', { name: c.name(g.cur) }), sub };
}

export const phaseKey = (c) => `${c.g.round}:${c.g.log.length}:${c.g.cur}`;

export function turnOf(c) {
  const g = c.g;
  if (g.phase !== 'turn') return null;
  const k = g.order.indexOf(g.cur);
  const n = g.order.length;
  return { id: g.cur, next: g.order[(((k + g.dir) % n) + n) % n], what: t('bo_yourTurn'), key: `${g.round}:${g.log.length}` };
}

export function narration(c) {
  const g = c.g;
  if (g.phase === 'boom') return { seq: ['bo_boom'], sub: t('bo_nBoom', { name: c.rawName(g.boom.id), n: g.bomb }) };
  if (g.phase === 'turn' && c.mode !== 'online') return t('bo_nTurn', { name: c.rawName(g.cur), lo: g.lo + 1, hi: g.hi - 1 });
  return '';
}

export function onPhase(c) {
  const g = c.g;
  if (g.phase === 'turn') {
    entry = '';
    picking = false;
    if (g.cur === c.me) { c.sfx('turn'); c.buzz(50); } else c.sfx('tap');
  }
  if (g.phase === 'boom') {
    const k = `${g.round}:${g.boom.id}`;
    if (lastBoom !== k) {
      lastBoom = k;
      c.sfx('boom');
      c.buzz([80, 40, 160]);
      explode();
    }
  }
}

function explode() {
  const gsap = window.gsap;
  const low = document.body.classList.contains('q-low');
  const wrap = document.createElement('div');
  wrap.className = 'boom';
  wrap.innerHTML = '<div class="bx">💥</div>';
  document.body.appendChild(wrap);
  let fl = null;
  if (!low) { fl = document.createElement('div'); fl.className = 'flash'; document.body.appendChild(fl); }
  if (!gsap) { setTimeout(() => { wrap.remove(); fl?.remove(); }, 1200); return; }
  gsap.fromTo(wrap.firstChild, { scale: 0.2, opacity: 1 }, { scale: 1.6, opacity: 0, duration: 1.1, ease: 'power2.out', onComplete: () => wrap.remove() });
  if (fl) gsap.fromTo(fl, { opacity: 1 }, { opacity: 0, duration: 0.7, onComplete: () => fl.remove() });
  if (!low) gsap.fromTo('#stage', { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
}

function trail(g) {
  const nums = g.log.filter((e) => e.k === 'n').slice(-8).map((e) => e.n);
  return nums.length ? `<div class="trail">${nums.map((n) => `<span>${n}</span>`).join('<i>→</i>')}${g.phase === 'boom' ? '<i>💥</i>' : ''}</div>` : '';
}

function hearts(g, id) {
  const h = g.hearts?.[id] ?? 0;
  const max = g.set.lives;
  if (!g.order.includes(id)) return '💀';
  return max > 1 ? '❤️'.repeat(h) + '🖤'.repeat(Math.max(0, max - h)) : '';
}

function centerHtml(c) {
  const g = c.g;
  const span = g.hi - g.lo - 1;
  const idx = g.ids.indexOf(g.phase === 'boom' ? g.boom.id : g.cur);
  const ang = (idx / g.ids.length) * 360;
  const arrow = g.ids.length <= 12 ? `<div class="bomb-arrow" style="--a:${ang}deg"></div>` : '';
  if (g.phase === 'boom') return `${arrow}<div class="bomb-core boom">💥<b>${g.bomb}</b></div><div class="ctr-title">${esc(c.name(g.boom.id))}</div>`;
  return `${arrow}<div class="bomb-core ${span <= 5 ? 'hot' : ''}"><span class="fuse"></span><b>${g.lo + 1}<small>~</small>${g.hi - 1}</b></div><div class="ctr-sub">${t('bo_left', { n: span })}</div>${trail(g)}`;
}

function keypad(g) {
  const n = Number(entry);
  const ok = entry && n > g.lo && n < g.hi;
  const bad = entry && !ok && entry.length >= String(g.hi - 1).length;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
  return `<div class="keypad ctl"><div class="disp ${bad ? 'bad' : ok ? 'ok' : ''}">${esc(entry || '—')}<small>${g.lo + 1} ~ ${g.hi - 1}</small></div>${keys.map((k) => `<button data-a="k${k}" class="${k === 'ok' ? 'ok' : ''}" ${k === 'ok' && !ok ? 'disabled' : ''}>${k === 'del' ? '⌫' : k === 'ok' ? '💣' : k}</button>`).join('')}</div>`;
}

function cardsHtml(g, me) {
  const c = g.cards[me];
  if (!c || !g.set.cards) return '';
  if (g.chain) return `<div class="hint">${t('bo_noChain')}</div>`;
  return `<div class="cardrow ctl"><button class="btn small ${c.skip ? 'cool' : 'ghost'}" data-a="skip" ${c.skip ? '' : 'disabled'}>⏭️ ${t('bo_skip')}</button><button class="btn small ${c.rev ? 'cool' : 'ghost'}" data-a="rev" ${c.rev ? '' : 'disabled'}>🔄 ${t('bo_rev')}</button><button class="btn small ${picking ? 'gold' : c.pick ? 'cool' : 'ghost'}" data-a="pick" ${c.pick ? '' : 'disabled'}>👉 ${t('bo_pick')}</button></div>`;
}

let liveTyped = { id: null, v: '' };
export function onFx(m) {
  if (m.k !== 'typing') return;
  liveTyped = { id: m.from, v: m.v };
  const el = document.querySelector(`[data-typ="${CSS.escape(m.from)}"]`);
  if (el) { el.textContent = m.v || '…'; el.classList.toggle('on', !!m.v); }
}

export function render(c) {
  const g = c.g;
  const s = slots(c.stage, 'bomb', ['now', 'table', 'ctl']);
  onAct(c.stage, (a) => act(c, a));
  onPick(c.stage, (id) => { if (picking) { picking = false; c.send({ a: 'pick', target: id }); } });
  c.timer(g.phase === 'turn' ? g.deadline : 0, g.secs * 1000);
  const mine = g.phase === 'turn' && g.cur === c.me;
  const out = !g.order.includes(c.me) && g.ids.includes(c.me);
  patch(s.now, c.display ? '' : `<div class="now-line ${mine ? '' : 'idle'}">${g.phase === 'boom' ? t('bo_boomMsg', { name: esc(c.name(g.boom.id)), n: g.bomb }) : mine ? (picking ? t('bo_pickWho') : t('bo_yourTurn')) : out ? t('bo_out') : t('bo_waitTurn', { name: esc(c.name(g.cur)), goal: g.goal, n: g.outList.length })}</div>`);
  const typing = liveTyped.id === g.cur ? liveTyped.v : '';
  patch(s.table, ring(c, g.ids, {
    seatOpts: (id) => ({
      cls: [id === g.cur && g.phase === 'turn' ? 'spot' : '', g.phase === 'boom' && g.boom.id === id ? 'out-now' : '', !g.order.includes(id) ? 'dead' : ''].join(' '),
      sub: id === g.cur && g.phase === 'turn' ? `<span class="typ ${typing ? 'on' : ''}" data-typ="${esc(id)}">${esc(typing || '…')}</span>` : hearts(g, id),
      pick: picking && mine && id !== c.me && g.order.includes(id),
    }),
    center: centerHtml(c),
  }));
  const key = `${mine}:${g.round}:${g.log.length}:${picking}:${entry}:${g.chain}:${JSON.stringify(g.cards[c.me] || {})}:${g.phase}`;
  if (s.ctl._k !== key) {
    s.ctl._k = key;
    patch(s.ctl, mine ? `${picking ? '' : keypad(g)}${cardsHtml(g, c.me)}` : c.host && g.phase === 'boom' ? `<div class="actions"><button class="btn small ghost" data-a="next">${t('next')}</button></div>` : '');
  }
  if (c.stage._fresh) pop(s.table);
}

function sendTyping(c) {
  clearTimeout(sendTyping.t);
  sendTyping.t = setTimeout(() => c.typing(entry), 60);
}

function act(c, a) {
  const g = c.g;
  if (a === 'next') { c.send({ a: 'next', host: true }); return; }
  if (g.phase !== 'turn' || g.cur !== c.me) return;
  if (a.startsWith('k')) {
    const k = a.slice(1);
    if (k === 'del') entry = entry.slice(0, -1);
    else if (k === 'ok') {
      const n = Number(entry);
      if (!entry || n <= g.lo || n >= g.hi) { c.sfx('bad'); return; }
      c.send({ a: 'guess', n });
      entry = '';
      c.typing('');
      return;
    } else if (entry.length < String(g.hi - 1).length) entry = (entry + k).replace(/^0+/, '');
    c.sfx('tap');
    sendTyping(c);
    c.rerender();
    return;
  }
  if (a === 'skip' || a === 'rev') { c.send({ a }); return; }
  if (a === 'pick') { picking = !picking; c.rerender(); }
}

export function resultHero(c, r) {
  const losers = r.losers.map((id) => esc(c.name(id))).join('、');
  return `<div class="rh">💣 ${losers ? t('bo_loser', { names: losers }) : t('bo_noLoser')}</div><div class="rs">${r.booms.map((b) => `${esc(c.name(b.id))} 💥 ${b.n}`).join(' · ')}</div>`;
}

addStrings({
  zh: {
    bo_name: '数字炸弹',
    bop_one: '一炸定输赢',
    bopd_one: '谁先踩中炸弹谁输，一局一分钟',
    bop_three: '炸三个',
    bopd_three: '炸到第三个人才结束',
    bop_lives: '三条命',
    bopd_lives: '每人 3 颗心，活到最后的赢',
    bop_big: '1 到 1000',
    bopd_big: '数字更大，更紧张',
    bo_blurb: '轮流猜数字，范围越缩越小，踩中炸弹就输',
    bo_max: '数字范围',
    bo_rounds: '局数',
    bo_turn: '每人思考时间',
    bo_speed: '越来越快',
    bo_speedSub: '范围很小的时候思考时间减半',
    bo_cards: '功能卡',
    bo_cardsSub: '每人每局各一张：跳过、反转、指定',
    bo_sub: '第 {r}/{n} 局',
    bo_tBoom: '💥 {name} 踩中炸弹！',
    bo_tYou: '轮到你！',
    bo_tTurn: '轮到 {name}',
    bo_nBoom: '砰！{name}踩中了炸弹，数字是{n}。',
    bo_boomMsg: '{name} 踩中了炸弹！炸弹是 <b>{n}</b>',
    bo_left: '还剩 {n} 个数字',
    bo_yourTurn: '选一个数字，或者用功能卡',
    bo_pickWho: '点一个人，让他接下一棒',
    bo_thinking: '正在选数字… 😰',
    bo_skip: '跳过',
    bo_sub2: '已炸 {n}/{m} 人',
    bo_out: '你被炸出局了，看大家继续 💀',
    bo_waitTurn: '轮到 {name}，炸到 {goal} 人结束（已炸 {n}）',
    bo_nTurn: '{name}，{lo}到{hi}。',
    bo_noChain: '上一个人刚用了功能卡，你必须猜数字！',
    bo_rev: '反转',
    bo_pick: '指定',
    bo_loser: '{names} 被炸最多次！',
    bo_noLoser: '没人被炸？太神了',
    bo_rules: `<h3>玩法</h3><p>大家围成一圈，炸弹里藏着一个数字。箭头指到谁，谁就猜一个范围内的数字：猜大了上限变小，猜小了下限变大，范围越来越小。<b>刚好猜中炸弹的人被炸！</b></p><h3>命和结束</h3><p>每人有几颗心（看玩法），被炸一次少一颗，没心就出局。炸到设定的人数（例如 3 人）游戏就结束，被炸的人接受惩罚。</p><h3>功能卡</h3><ul><li>⏭️ <b>跳过</b>：不猜，传给下一个。</li><li>🔄 <b>反转</b>：改变方向。</li><li>👉 <b>指定</b>：点名谁接下一棒。</li></ul><p>每人每轮各一张。上一个人刚用了卡，下一个人就必须猜。</p><h3>看得见的紧张</h3><p>轮到的人输入数字时，大家都能看到他正在打什么 😱</p>`,
  },
  en: {
    bo_name: 'Number Bomb',
    bop_one: 'Sudden death',
    bopd_one: 'First to hit the bomb loses. About a minute',
    bop_three: 'Three blasts',
    bopd_three: 'Ends when three players have blown up',
    bop_lives: 'Three lives',
    bopd_lives: 'Everyone gets 3 hearts. Last one standing wins',
    bop_big: '1 to 1000',
    bopd_big: 'Bigger range, more tension',
    bo_blurb: 'Guess in turns as the range shrinks. Hit the bomb and you lose',
    bo_max: 'Number range',
    bo_rounds: 'Rounds',
    bo_turn: 'Thinking time',
    bo_speed: 'Speed up',
    bo_speedSub: 'Thinking time halves when the range gets small',
    bo_cards: 'Power cards',
    bo_cardsSub: 'One each per round: Skip, Reverse, Pick',
    bo_sub: 'Round {r}/{n}',
    bo_tBoom: '💥 {name} hit the bomb!',
    bo_tYou: 'Your turn!',
    bo_tTurn: '{name}’s turn',
    bo_nBoom: 'Boom! {name} hit the bomb. It was {n}.',
    bo_boomMsg: '{name} hit the bomb! It was <b>{n}</b>',
    bo_left: '{n} numbers left',
    bo_yourTurn: 'Pick a number, or play a card',
    bo_pickWho: 'Tap who goes next',
    bo_thinking: 'Picking a number… 😰',
    bo_skip: 'Skip',
    bo_sub2: '{n}/{m} blown up',
    bo_out: 'You blew up. Watch the rest 💀',
    bo_waitTurn: '{name}’s turn. Ends after {goal} blasts ({n} so far)',
    bo_nTurn: '{name}, {lo} to {hi}.',
    bo_noChain: 'The last player used a card, so you must guess!',
    bo_rev: 'Reverse',
    bo_pick: 'Pick',
    bo_loser: '{names} got blown up the most!',
    bo_noLoser: 'Nobody exploded? Legendary',
    bo_rules: `<h3>How to play</h3><p>Everyone sits around a bomb hiding a secret number. Whoever the arrow points at guesses a number in range: too high and the top drops, too low and the bottom rises. <b>Hit the bomb exactly and you blow up!</b></p><h3>Lives and the end</h3><p>Each player has some hearts (depends on the preset). A blast costs one; no hearts means you are out. The game ends after the set number of blasts (e.g. 3), and those players take the penalty.</p><h3>Power cards</h3><ul><li>⏭️ <b>Skip</b>: pass without guessing.</li><li>🔄 <b>Reverse</b>: flip the direction.</li><li>👉 <b>Pick</b>: choose who goes next.</li></ul><p>One of each per round. After a card, the next player must guess.</p><h3>Visible tension</h3><p>Everyone sees the active player’s number as they type it 😱</p>`,
  },
});
