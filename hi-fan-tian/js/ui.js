import { t, addStrings } from './i18n.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function patch(el, html) {
  if (!el || el._h === html) return false;
  el._h = html;
  el.innerHTML = html;
  return true;
}

export function slots(stage, key, names) {
  if (stage._key !== key) {
    stage._key = key;
    stage.innerHTML = names.map((n) => `<div data-slot="${n}" class="slot slot-${n}"></div>`).join('');
    stage._slots = Object.fromEntries(names.map((n) => [n, stage.querySelector(`[data-slot="${n}"]`)]));
    stage._fresh = true;
  } else stage._fresh = false;
  return stage._slots;
}

export const avatar = (p, cls = '') => `<span class="av ${cls}" style="--c:${esc(p?.color || '#555')}">${esc(p?.emoji || '🙂')}</span>`;

export function seat(ctx, id, { cls = '', sub = '', tagl = '', tagr = '', extra = '', pick = false } = {}) {
  const p = ctx.P(id);
  if (!p) return '';
  const c = [
    'seat',
    cls,
    id === ctx.me ? 'me' : '',
    p.on || p.bot ? '' : 'off',
    pick ? 'pickable' : '',
  ].join(' ');
  const where = ctx.mode === 'hybrid' ? `<span class="tagl">${p.where === 'here' ? '📍' : '🌐'}</span>` : '';
  return `<div class="${c}" data-pid="${esc(id)}" ${pick ? 'role="button" tabindex="0"' : ''}>${tagl || where}${tagr ? `<span class="tagr">${tagr}</span>` : ''}${avatar(p)}<span class="nm">${esc(id === ctx.me ? t('you') : p.name)}</span>${p.badge ? `<span class="badge-tag">${esc(ctx.L(p.badge))}</span>` : ''}${sub ? `<span class="sub">${sub}</span>` : ''}${extra}</div>`;
}

export function onPick(el, fn) {
  el._pickFn = fn;
  if (el._pick) return;
  el._pick = true;
  el.addEventListener('click', (e) => {
    const s = e.target.closest('.pickable[data-pid]');
    if (s && el.contains(s)) el._pickFn(s.dataset.pid, s);
  });
}

export function onAct(el, fn) {
  el._actFn = fn;
  if (el._act) return;
  el._act = true;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (b && el.contains(b) && !b.disabled) el._actFn(b.dataset.a, b);
  });
}

export function votesHtml(ctx, last, id) {
  if (!last || !last.votes) return '';
  const from = Object.entries(last.votes).filter(([, tg]) => tg === id).map(([v]) => v);
  if (!from.length) return '';
  const n = last.counts?.[id] ?? from.length;
  return `<span class="vcount">${Number.isInteger(n) ? n : n.toFixed(1)}</span><span class="vchips">${from.slice(0, from.length > 6 ? 5 : 6).map((v) => `<i style="--c:${esc(ctx.P(v)?.color || '#555')}" title="${esc(ctx.P(v)?.name || '')}">${esc(ctx.P(v)?.emoji || '?')}</i>`).join('')}${from.length > 6 ? `<i style="--c:#3a2d6b">+${from.length - 5}</i>` : ''}</span>`;
}

export function revealVotes(container) {
  const gsap = window.gsap;
  if (!gsap || !container || document.body.classList.contains('q-low')) return;
  const chips = container.querySelectorAll('.vchips i');
  if (chips.length) gsap.from(chips, { scale: 0, opacity: 0, duration: 0.3, stagger: { each: 0.04, from: 'random' }, ease: 'back.out(2)' });
  const counts = container.querySelectorAll('.vcount');
  if (counts.length) gsap.from(counts, { scale: 0, duration: 0.35, delay: 0.25, stagger: 0.05, ease: 'back.out(3)' });
}

export function pop(el, opts = {}) {
  const gsap = window.gsap;
  if (!gsap || !el) return;
  gsap.fromTo(el, { y: 14, opacity: 0, scale: 0.98 }, { y: 0, opacity: 1, scale: 1, duration: 0.35, ease: 'power2.out', ...opts });
}

addStrings({
  zh: {
    you: '你',
    back: '◀ Party Pit',
    tagline: '一个房间，玩一整晚。线上、线下、混合都能玩。',
    yourName: '你的名字',
    namePh: '例如：阿明',
    create: '🎉 创建房间',
    orJoin: '或加入朋友的房间',
    join: '加入',
    passPlay: '📱 一机传着玩',
    bigScreen: '📺 大屏模式',
    resumeTxt: '你刚才在主持房间',
    resume: '继续主持',
    forget: '不要了',
    install: '📲 安装到手机',
    howTo: '怎么玩', nowPlaying: '这一局玩',
    credits: '鸣谢与隐私',
    roomCode: '房间号',
    copyLink: '🔗 复制邀请链接',
    share: '📤 分享',
    players: '玩家',
    addBot: '🤖 加机器人',
    waitHost: '等房主开始…',
    board: '派对积分',
    leave: '离开',
    start: '开始',
    startGame: '开始 {game}',
    needName: '先输入你的名字。',
    opening: '正在开房间…',
    open: '房间开好了，快分享房间号！',
    netBad: '网络有点问题，正在重试…',
    cantReach: '连不上游戏服务器，请检查网络。',
    joining: '正在加入房间 {code}…',
    joined: '进来了！🎉',
    spectate: '游戏进行中，你先观战，下一局加入。',
    notFound: '找不到房间 {code}，请检查号码。',
    cantConnect: '连接失败，请检查网络。',
    hiccup: '网络抖了一下，正在重连…',
    kicked: '房主把你移出了房间。',
    copied: '邀请链接已复制！',
    mode: '玩法场景',
    m_online: '🌐 线上',
    m_offline: '🏠 线下',
    m_hybrid: '🔀 混合',
    md_online: '大家各自在家，用语音通话，轮到谁谁说话。',
    md_offline: '大家在同一个地方，面对面说话，手机只管发词、计时和投票。可以用大屏模式投到电视。',
    md_hybrid: '有人在现场，有人在线上。现场的人请把一台设备设成“房间麦”，其他现场手机会自动静音，避免回音。',
    whereTitle: '你在哪里？',
    here: '📍 在现场',
    away: '🌐 在线上',
    roomMic: '🎤 设为房间麦',
    roomMicOn: '🎤 这台是房间麦',
    roomMicTip: '房间麦负责把现场的声音传给线上的朋友，也把他们的声音放出来。放在大家中间，开扬声器。',
    noMic: '还没有房间麦，线上的朋友听不到现场。',
    micIs: '房间麦：{name}',
    pickGame: '选游戏',
    settings: '设置',
    contentLang: '词语语言',
    cl_auto: '跟随各自',
    cl_zh: '中文',
    cl_en: 'English',
    cl_both: '双语',
    penaltyOn: '输了要接受惩罚',
    penaltySub: '每局结束后，输家转盘抽真心话大冒险',
    playersRange: '{min}–{max}人',
    menu: '菜单',
    abort: '结束这局，回大厅',
    rulesOf: '{game} 规则',
    close: '关闭',
    leaveRoom: '离开房间',
    confirmLeave: '确定离开房间吗？',
    yes: '确定',
    no: '取消',
    resetScores: '积分清零',
    noScores: '还没有积分，开始玩吧！',
    nightBoard: '今晚积分榜',
    played: '已玩 {n} 局',
    resultTitle: '本局结束',
    nextGame: '换个游戏',
    again: '再来一局',
    doPenalty: '😈 惩罚时间！',
    penaltyFor: '惩罚对象：{names}',
    pointsGained: '本局得分',
    podTie: '{n} 人并列',
    toLobby: '回大厅',
    waitNext: '等房主选下一个游戏…',
    need: '至少要 {n} 个人才能玩。',
    displayJoin: '大屏模式',
    displayCode: '输入要显示的房间号',
    displayOn: '📺 大屏已连接',
    displays: '📺 {n} 个大屏',
    'err_not-now': '现在不能这样做。',
    'err_not-your-turn': '还没轮到你。',
    err_self: '不能投自己。',
    'err_says-word': '不能直接说出词语！',
    'err_out-of-range': '数字不在范围里。',
    'err_no-card': '这张卡已经用完了。',
    'err_same-guard': '不能连续两晚守同一个人。',
    'err_bad-target': '不能选这个人。',
    err_empty: '先输入内容。',
    'err_no-swaps': '换卡次数用完了。',
    'err_no-chain': '上一个人刚用了卡，你必须猜数字。',
    secs: '{n}秒',
    mins: '{n} 分钟',
    rounds: '{n}轮',
    off: '关',
    bot: '机器人',
    host: '房主',
    offline: '掉线',
    quality: '画质',
    q_auto: '自动',
    q_low: '省电',
    q_med: '标准',
    q_high: '高',
    narrate: '狼人杀法官语音',
    sound: '音效',
    credits_body: '<p>嗨翻天是 Party Pit 的原创派对游戏合集。所有词库与卡牌为原创内容。</p><p>狼人杀法官语音由 Fun-CosyVoice 3（Apache 2.0）生成。</p><p>我们只记录匿名的游玩次数，用来改进游戏，不收集个人资料。语音只在房间内实时传送，不会录音保存。</p>',
    react: '表情',
    skipTurn: '跳过此人',
    hostSkip: '房主：跳过',
    next: '下一步 ▶',
    waiting: '等待中…',
    everyoneIn: '{n}/{m} 已完成',
    spectating: '你在观战，下一局加入。',
    emptySeat: '空位',
    penOn: '输了要惩罚',
    penOff: '不惩罚',
    customize: '自定义',
    customSub: '调时间、人数等',
    customOn: '你已自定义设置',
    needMore: '再来 {n} 人就能开始',
    readyGo: '{n} 人已就位，随时开始！',
    invite: '邀请朋友',
    inviteMsg: '来嗨翻天一起玩！点链接加入：',
    cld_auto: '每个人看自己选的语言',
    cld_zh: '所有人都看中文',
    cld_en: '所有人都看英文',
    cld_both: '中英文一起显示',
    done: '完成',
    tvJoin: '用手机扫码，或输入房间号加入',
    ht1: '创建房间',
    hs1: '输入名字，点「创建房间」，把链接发到 WhatsApp 群。',
    ht2: '朋友用手机加入',
    hs2: '不用下载、不用注册。线上就开语音，聚会就面对面。',
    ht3: '挑一个游戏',
    hs3: '谁是卧底、你画我猜、狼人杀…每个游戏都有现成的玩法，选了就能开。',
    ht4: '输家接受惩罚',
    hs4: '每局结束看排名，输的人转去真心话大冒险 😈',
    turnYou: '轮到你了！',
    turnOf: '轮到 {name}',
    turnNext: '下一个：{name}',
    turnNextYou: '下一个就是你，准备！',
    turnShow: '把手机举起来，让大家知道轮到你 ✋',
  },
  en: {
    you: 'You',
    back: '◀ Party Pit',
    tagline: 'One room, a whole night of games. Online, in person, or both.',
    yourName: 'Your name',
    namePh: 'e.g. Ming',
    create: '🎉 Create a room',
    orJoin: 'or join a friend',
    join: 'Join',
    passPlay: '📱 Pass & play',
    bigScreen: '📺 Big screen',
    resumeTxt: 'You were hosting room',
    resume: 'Resume',
    forget: 'Forget it',
    install: '📲 Install the app',
    howTo: 'How to play', nowPlaying: 'Up next',
    credits: 'Credits & privacy',
    roomCode: 'Room code',
    copyLink: '🔗 Copy invite link',
    share: '📤 Share',
    players: 'Players',
    addBot: '🤖 Add a bot',
    waitHost: 'Waiting for the host to start…',
    board: 'Party points',
    leave: 'Leave',
    start: 'Start',
    startGame: 'Start {game}',
    needName: 'Type your name first.',
    opening: 'Opening the room…',
    open: 'Room is open. Share the code!',
    netBad: 'Network trouble. Retrying…',
    cantReach: 'Could not reach the game servers. Check your connection.',
    joining: 'Joining room {code}…',
    joined: 'You are in! 🎉',
    spectate: 'A game is running, so you are watching. You will join the next one.',
    notFound: 'Room {code} was not found. Check the code.',
    cantConnect: 'Could not connect. Check your connection.',
    hiccup: 'Connection hiccup, reconnecting…',
    kicked: 'The host removed you from the room.',
    copied: 'Invite link copied!',
    mode: 'Where are you playing?',
    m_online: '🌐 Online',
    m_offline: '🏠 In person',
    m_hybrid: '🔀 Mixed',
    md_online: 'Everyone is at home on the voice call. Players take turns to speak.',
    md_offline: 'Everyone is in the same place and talks face to face. Phones only deal words, keep time and collect votes. Add a big screen to show it on a TV.',
    md_hybrid: 'Some people are together, some are online. Set one device in the room as the Room Mic. Other phones in the room mute themselves to stop echo.',
    whereTitle: 'Where are you?',
    here: '📍 In the room',
    away: '🌐 Online',
    roomMic: '🎤 Make this the Room Mic',
    roomMicOn: '🎤 This is the Room Mic',
    roomMicTip: 'The Room Mic carries the room to your online friends and plays their voices out loud. Put it in the middle with the speaker on.',
    noMic: 'No Room Mic yet, so online friends cannot hear the room.',
    micIs: 'Room Mic: {name}',
    pickGame: 'Pick a game',
    settings: 'Settings',
    contentLang: 'Word language',
    cl_auto: 'Each player',
    cl_zh: '中文',
    cl_en: 'English',
    cl_both: 'Both',
    penaltyOn: 'Losers take a penalty',
    penaltySub: 'After each game the losers spin for Truth or Dare',
    playersRange: '{min}–{max} players',
    menu: 'Menu',
    abort: 'End this game, back to lobby',
    rulesOf: 'How to play {game}',
    close: 'Close',
    leaveRoom: 'Leave room',
    confirmLeave: 'Leave this room?',
    yes: 'Yes',
    no: 'Cancel',
    resetScores: 'Reset points',
    noScores: 'No points yet. Go play!',
    nightBoard: 'Tonight’s leaderboard',
    played: '{n} games played',
    resultTitle: 'Game over',
    nextGame: 'Pick another game',
    again: 'Play again',
    doPenalty: '😈 Penalty time!',
    penaltyFor: 'Penalty for: {names}',
    pointsGained: 'Points this game',
    podTie: '{n}-way tie',
    toLobby: 'Back to lobby',
    waitNext: 'Waiting for the host to pick the next game…',
    need: 'You need at least {n} players.',
    displayJoin: 'Big screen',
    displayCode: 'Room code to show',
    displayOn: '📺 Big screen connected',
    displays: '📺 {n} screens',
    'err_not-now': 'You can’t do that right now.',
    'err_not-your-turn': 'It’s not your turn.',
    err_self: 'You can’t vote for yourself.',
    'err_says-word': 'You can’t say the word itself!',
    'err_out-of-range': 'That number is out of range.',
    'err_no-card': 'That card is used up.',
    'err_same-guard': 'You can’t guard the same person two nights in a row.',
    'err_bad-target': 'You can’t pick that player.',
    err_empty: 'Type something first.',
    'err_no-swaps': 'No card swaps left.',
    'err_no-chain': 'The last player used a card, so you must guess.',
    secs: '{n}s',
    mins: '{n} min',
    rounds: '{n} rounds',
    off: 'Off',
    bot: 'Bot',
    host: 'Host',
    offline: 'Offline',
    quality: 'Graphics',
    q_auto: 'Auto',
    q_low: 'Battery saver',
    q_med: 'Standard',
    q_high: 'High',
    narrate: 'Werewolf judge voice',
    sound: 'Sound effects',
    credits_body: '<p>Hi Fan Tian is an original party game box from Party Pit. All word lists and cards are original.</p><p>The Werewolf judge voice is generated with Fun-CosyVoice 3 (Apache 2.0).</p><p>We only count anonymous plays to improve the games and collect no personal data. Voice is relayed live inside the room and never recorded.</p>',
    react: 'React',
    skipTurn: 'Skip this player',
    hostSkip: 'Host: skip',
    next: 'Next ▶',
    waiting: 'Waiting…',
    everyoneIn: '{n}/{m} done',
    spectating: 'You are watching. You will join the next game.',
    emptySeat: 'Open seat',
    penOn: 'Loser penalty',
    penOff: 'No penalty',
    customize: 'Customize',
    customSub: 'Timers, counts and more',
    customOn: 'Custom settings in use',
    needMore: '{n} more to start',
    readyGo: '{n} players in. Ready when you are!',
    invite: 'Invite',
    inviteMsg: 'Come play Hi Fan Tian with us! Join here:',
    cld_auto: 'Everyone sees their own language',
    cld_zh: 'Everyone sees Chinese',
    cld_en: 'Everyone sees English',
    cld_both: 'Show Chinese and English together',
    done: 'Done',
    tvJoin: 'Scan with your phone or enter the room code',
    ht1: 'Create a room',
    hs1: 'Type a name, tap Create a room, and share the link to your WhatsApp group.',
    ht2: 'Friends join by phone',
    hs2: 'No download, no sign-up. Online? Hop on a call. Together? Just talk.',
    ht3: 'Pick a game',
    hs3: 'Undercover, Draw & Guess, Werewolf… every game has ready-made presets.',
    ht4: 'Losers pay up',
    hs4: 'See the ranking after each game. The loser spins Truth or Dare 😈',
    turnYou: 'Your turn!',
    turnOf: '{name}’s turn',
    turnNext: 'Next: {name}',
    turnNextYou: 'You’re next, get ready!',
    turnShow: 'Hold your phone up so everyone knows it’s you ✋',
  },
});

export function ring(ctx, ids, { seatOpts, center = '', numbered = true, max = 12 } = {}) {
  const n = ids.length;
  const seatHtml = (id, i) => seat(ctx, id, { ...seatOpts(id, i), tagl: numbered ? `<span class="sno">${i + 1}</span>` : '' });
  if (n > max) return `<div class="ring-flat"><div class="ring-center flat">${center}</div><div class="seats ${n > 16 ? 'dense' : ''}">${ids.map(seatHtml).join('')}</div></div>`;
  const r = 41;
  return `<div class="ring" style="--n:${n}"><div class="ring-table"></div><div class="ring-center">${center}</div>${ids.map((id, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const x = 50 + r * Math.cos(a);
    const y = 50 + r * Math.sin(a);
    return `<div class="ring-slot" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%">${seatHtml(id, i)}</div>`;
  }).join('')}</div>`;
}

export function seatNo(g, id) {
  const i = g.ids.indexOf(id);
  return i < 0 ? '' : i + 1;
}
