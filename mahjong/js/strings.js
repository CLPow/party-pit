import { addStrings, t, getLang } from '../../shared/i18n.js';

const FAN = {
  zh: {
    noFlower: '无花', ownFlower: '正花', ownSeason: '正季', flowerSet: '齐花（梅兰菊竹）', seasonSet: '齐季（春夏秋冬）', animal: '动物', allAnimals: '四动物齐',
    dragon: '三元刻', seatWind: '门风刻', roundWind: '圈风刻', pingHu: '平胡', pengPeng: '碰碰胡', sevenPairs: '七对子', qingYiSe: '清一色', hunYiSe: '混一色',
    xiaoSanYuan: '小三元', daSanYuan: '大三元', xiaoSiXi: '小四喜', daSiXi: '大四喜', ziYiSe: '字一色', shiSanYao: '十三幺', jiuLian: '九莲宝灯', siAnKe: '四暗刻',
    shiBaLuoHan: '十八罗汉', tianHu: '天胡', diHu: '地胡', renHu: '人胡', ziMo: '自摸', menQing: '门清', menQingZiMo: '门清自摸', kongBloom: '杠上开花', flowerBloom: '花上开花',
    robKong: '抢杠', haiDi: '海底捞月', heDi: '河底捞鱼', qingYaoJiu: '清幺九', hunYaoJiu: '混幺九', dealer: '庄家', streak: '连庄', baXian: '八仙过海', flowerKong: '花杠',
    ownFlowerTw: '正花', duTing: '独听', pingHuTw: '平胡', quanQiu: '全求人', wuAnKe: '五暗刻', siAnKeTw: '四暗刻', sanAnKe: '三暗刻', rushFirst: '第一个胡', rushOther: '同张也胡',
  },
  en: {
    noFlower: 'No Flowers', ownFlower: 'Own Flower', ownSeason: 'Own Season', flowerSet: 'All Four Flowers', seasonSet: 'All Four Seasons', animal: 'Animals', allAnimals: 'All Four Animals',
    dragon: 'Dragon Pung', seatWind: 'Seat Wind Pung', roundWind: 'Round Wind Pung', pingHu: 'All Chows', pengPeng: 'All Pungs', sevenPairs: 'Seven Pairs', qingYiSe: 'Pure One Suit', hunYiSe: 'Mixed One Suit',
    xiaoSanYuan: 'Little Three Dragons', daSanYuan: 'Big Three Dragons', xiaoSiXi: 'Little Four Winds', daSiXi: 'Big Four Winds', ziYiSe: 'All Honours', shiSanYao: 'Thirteen Orphans', jiuLian: 'Nine Gates', siAnKe: 'Four Concealed Pungs',
    shiBaLuoHan: 'Four Kongs', tianHu: 'Heavenly Hand', diHu: 'Earthly Hand', renHu: 'Human Hand', ziMo: 'Self-Drawn', menQing: 'Fully Concealed', menQingZiMo: 'Concealed Self-Draw', kongBloom: 'Win on a Kong', flowerBloom: 'Win on a Flower',
    robKong: 'Robbing the Kong', haiDi: 'Last Tile Draw', heDi: 'Last Tile Discard', qingYaoJiu: 'All Terminals', hunYaoJiu: 'Mixed Terminals', dealer: 'Dealer', streak: 'Dealer Streak', baXian: 'All Eight Flowers', flowerKong: 'Flower Set',
    ownFlowerTw: 'Own Flowers', duTing: 'Single Wait', pingHuTw: 'Plain Hand', quanQiu: 'All From Others', wuAnKe: 'Five Concealed Pungs', siAnKeTw: 'Four Concealed Pungs', sanAnKe: 'Three Concealed Pungs', rushFirst: 'First to Win', rushOther: 'Same-Tile Win',
  },
};

export const fanName = (k) => (getLang() === 'en' ? FAN.en : FAN.zh)[k] || k;

const L = 'L';
export const FAN_TABLE = {
  my4: [['noFlower', 1], ['ownFlower', 1], ['ownSeason', 1], ['flowerSet', 1], ['seasonSet', 1], ['animal', 1], ['allAnimals', 1], ['dragon', 1], ['seatWind', 1], ['roundWind', 1], ['pingHu', 1], ['ziMo', 1], ['menQing', 1], ['kongBloom', 1], ['flowerBloom', 1], ['robKong', 1], ['haiDi', 1], ['pengPeng', 2], ['hunYiSe', 2], ['sevenPairs', 2], ['xiaoSanYuan', 3], ['qingYiSe', 4], ['daSanYuan', L], ['xiaoSiXi', L], ['daSiXi', L], ['ziYiSe', L], ['shiSanYao', L], ['jiuLian', L], ['siAnKe', L], ['shiBaLuoHan', L], ['tianHu', L], ['diHu', L]],
  hk: [['pingHu', 1], ['ziMo', 1], ['menQing', 1], ['noFlower', 1], ['ownFlower', 1], ['ownSeason', 1], ['dragon', 1], ['seatWind', 1], ['roundWind', 1], ['robKong', 1], ['haiDi', 1], ['hunYaoJiu', 1], ['flowerSet', 2], ['seasonSet', 2], ['kongBloom', 2], ['pengPeng', 3], ['hunYiSe', 3], ['sevenPairs', 4], ['xiaoSanYuan', 5], ['xiaoSiXi', 6], ['qingYiSe', 7], ['daSanYuan', 8], ['ziYiSe', 10], ['qingYaoJiu', 10], ['jiuLian', 10], ['siAnKe', 10], ['daSiXi', 13], ['shiBaLuoHan', 13], ['shiSanYao', 13], ['tianHu', 13], ['diHu', 13]],
  tw: [['dealer', 1], ['streak', '2N'], ['menQing', 1], ['ziMo', 1], ['menQingZiMo', 3], ['seatWind', 1], ['roundWind', 1], ['dragon', 1], ['ownFlowerTw', 1], ['duTing', 1], ['kongBloom', 1], ['haiDi', 1], ['heDi', 1], ['robKong', 1], ['pingHuTw', 2], ['quanQiu', 2], ['flowerKong', 2], ['sanAnKe', 2], ['pengPeng', 4], ['xiaoSanYuan', 4], ['hunYiSe', 4], ['siAnKeTw', 5], ['wuAnKe', 8], ['daSanYuan', 8], ['xiaoSiXi', 8], ['qingYiSe', 8], ['baXian', 8], ['ziYiSe', 16], ['tianHu', 16], ['diHu', 16], ['renHu', 16], ['daSiXi', 16]],
};
FAN_TABLE.my3 = FAN_TABLE.my4;

const TILE = {
  zh: { suit: ['万', '筒', '索'], num: ['一', '二', '三', '四', '五', '六', '七', '八', '九'], hon: ['东风', '南风', '西风', '北风', '红中', '发财', '白板'], bonus: ['梅', '兰', '菊', '竹', '春', '夏', '秋', '冬', '猫', '老鼠', '公鸡', '蜈蚣'] },
  en: { suit: ['Characters', 'Dots', 'Bamboo'], hon: ['East', 'South', 'West', 'North', 'Red Dragon', 'Green Dragon', 'White Dragon'], bonus: ['Plum', 'Orchid', 'Chrysanthemum', 'Bamboo', 'Spring', 'Summer', 'Autumn', 'Winter', 'Cat', 'Mouse', 'Rooster', 'Centipede'] },
};

export function tileName(c) {
  const en = getLang() === 'en';
  const T = en ? TILE.en : TILE.zh;
  if (c < 27) return en ? `${(c % 9) + 1} ${T.suit[Math.floor(c / 9)]}` : `${T.num[c % 9]}${T.suit[Math.floor(c / 9)]}`;
  if (c < 34) return T.hon[c - 27];
  return T.bonus[c - 34];
}

export const rsName = (rs) => t('rs_' + (rs === 'my3' ? 'my3' : rs));

const ruleZh = ({ rs, rsName: name, mode }) => mode === 'rush' ? `
<h3>⚡ 全场同摸</h3>
<ul>
<li>每人各拿一副 13 张的手牌（各用各的牌，不会撞牌）。</li>
<li>每隔几秒全场翻开同一张牌。你可以 <b>拿</b>（再打出一张），或者 <b>过</b>。</li>
<li>手牌凑成四组加一对（或七对）就能喊 <b>胡</b>。第一个胡的 +5，同一张也胡的 +3。</li>
<li>额外加分：清一色 +3、碰碰胡 +2、七对子 +2、混一色 +1。</li>
<li>一回合最多翻 24 张；没人胡的话，已经听牌的人各 +1。</li>
</ul>` : `
<h3>🀄 经典麻将 · ${name}</h3>
<ul>
<li>房间人多就自动分桌：先开 4 人桌，剩下的开 3 人桌，没有人坐着干等。人数不够时机器人补位。</li>
<li>凑成四组（顺子、刻子或杠）加一对将就胡${rs === 'tw' ? '，台湾十六张要五组加一对' : ''}。${rs === 'tw' ? '' : '七对子也算胡。'}</li>
<li>抢牌顺序：<b>胡</b> 最大，其次 <b>杠 / 碰</b>，最后 <b>吃</b>（只能吃上家）。几个人同时胡同一张，离打牌的人最近的那位胡。</li>
<li>摸到花牌${rs === 'my4' || rs === 'my3' ? '、动物牌' : ''}就亮出来，从牌尾补一张。杠完也从牌尾补。</li>
${rs === 'my4' || rs === 'my3' ? '<li><b>咬到</b>：同时拿到猫和老鼠、或公鸡和蜈蚣，马上每家给你 2 分；四只动物齐了再加一次。齐花、齐季也马上收钱。</li><li>暗杠每家给 2 分，加杠每家 1 分，明杠由放杠的人给。</li>' : ''}
<li>番数（台数）不够起胡就不能胡。${rs === 'tw' ? '台湾牌每家付「底 2 + 台数」，庄家另计庄和连庄台。' : rs === 'hk' ? '港式按「半辣」表算钱：放炮的人全付，自摸三家各付一半。' : '马来西亚算法：放炮的人付双倍、其他人付一份；自摸每家付双倍。'}</li>
<li>庄家胡了或流局就连庄，不然换下一家做庄；四家都做过庄就换圈风。</li>
</ul>
<h3>📱 操作</h3>
<ul>
<li>点一张牌把它抬起来，再点一次（或往上滑）就打出去。不会误打。</li>
<li>可以吃碰杠胡的时候，下面只会出现你能用的按钮，还有组合预览。</li>
<li>「听牌」提示会告诉你在等哪几张、还剩几张。</li>
</ul>`;

const ruleEn = ({ rs, rsName: name, mode }) => mode === 'rush' ? `
<h3>⚡ Room Rush</h3>
<ul>
<li>Everyone gets their own 13-tile hand from their own set, so nobody blocks anybody.</li>
<li>Every few seconds one tile is flipped for the whole room. <b>Take</b> it (and throw one of yours) or <b>pass</b>.</li>
<li>Four sets and a pair (or seven pairs) wins: call <b>Mahjong</b>. First winner +5, anyone else on the same tile +3.</li>
<li>Bonus: Pure One Suit +3, All Pungs +2, Seven Pairs +2, Mixed One Suit +1.</li>
<li>Up to 24 flips a round. If nobody wins, everyone who is ready gets +1.</li>
</ul>` : `
<h3>🀄 Classic · ${name}</h3>
<ul>
<li>Big rooms split into tables automatically: tables of 4 first, leftovers at tables of 3, nobody sits out. Bots fill a table only when it is short.</li>
<li>Win with four sets (chows, pungs or kongs) and a pair${rs === 'tw' ? '; Taiwan 16-tile needs five sets and a pair' : ''}.${rs === 'tw' ? '' : ' Seven pairs also wins.'}</li>
<li>Claims: <b>Mahjong</b> beats <b>Kong / Pung</b>, which beats <b>Chow</b> (chow only from the player on your left). If two players win on one tile, the one closest after the discarder takes it.</li>
<li>Flowers${rs === 'my4' || rs === 'my3' ? ' and animals' : ''} are shown at once and replaced from the back of the wall. Kongs draw from the back too.</li>
${rs === 'my4' || rs === 'my3' ? '<li><b>Bite</b>: holding the cat and mouse, or the rooster and centipede, pays you 2 from every player straight away; all four animals pay again. A full flower or season set pays too.</li><li>A concealed kong collects 2 from everyone, an added kong 1, and an exposed kong is paid by the discarder.</li>' : ''}
<li>A hand needs the minimum fan (tai) to win. ${rs === 'tw' ? 'Taiwan pays "base 2 + tai" per payer, with extra tai for the dealer and dealer streaks.' : rs === 'hk' ? 'Hong Kong pays from the half-spicy table: the discarder pays it all, a self-draw is split between everyone.' : 'Malaysian payout: the discarder pays double and the others single; on a self-draw everyone pays double.'}</li>
<li>The dealer stays after winning or a drawn hand; otherwise the deal moves on. When every seat has dealt, the round wind changes.</li>
</ul>
<h3>📱 Controls</h3>
<ul>
<li>Tap a tile to lift it, tap again (or swipe up) to throw it. No accidental discards.</li>
<li>When you can claim, only your valid moves appear, each with a preview of the set.</li>
<li>The ready hint shows which tiles you are waiting for and how many are left.</li>
</ul>`;

export const RULES = { zh: ruleZh, en: ruleEn };

addStrings({
  zh: {
    gameName: '麻将', docTitle: '麻将 · Party Pit', tagline: '马来西亚、港式、台湾十六张。一桌也行，十桌也行。', back: '← Party Pit',
    yourName: '你的名字', namePh: '输入名字', randName: '随机名字', avatar: '换头像', pickToken: '选个头像', pickColor: '选个颜色',
    create: '开个房间', join: '加入', codePh: '房间码', resumeTxt: '继续你的房间', resume: '继续', forget: '算了', install: '📲 安装到手机', rules: '规则', credits: '鸣谢', tvLink: '📺 电视当桌面',
    howTitle: '怎么玩', how1: '开房，叫朋友', how1d: '一个房间最多 40 人，自动分桌。', how2: '摸一张，打一张', how2d: '点一下抬起，再点一下打出。', how3: '吃碰杠', how3d: '能用的牌会弹出按钮，4 秒内决定。', how4: '胡！', how4d: '番数一个一个盖章，看谁赢最多。',
    players: '玩家', presets: '玩法', addBot: '+ 加机器人', invite: '邀请', start: '开始', waitHost: '等房主开始…', emptySeat: '空位', remove: '移除',
    p_my: '马来西亚', p_myd: '13 张 · 花 + 动物 · 3 番起', p_hk: '港式', p_hkd: '广东牌 · 3 番起 · 10 番封顶', p_tw: '台湾 16 张', p_twd: '五组一对 · 算台 · 无起胡', p_rush: '全场同摸', p_rushd: '5–40 人一起抢同一张牌',
    custom: '自定义', customSub: '所有设置', customOn: '你改过的设置', customTitle: '自定义设置', done: '好了',
    s_mode: '模式', s_moded: '经典是一桌四人打；全场同摸是全部人一起玩。', s_play: '在哪玩', s_playd_online: '各在各家，开语音。', s_playd_physical: '大家坐一起，手机当牌架，桌面在房主手机或电视上。', s_playd_hybrid: '有人在场有人远程，远程的人开语音。',
    s_rs: '规则', s_rsd_my4: '13 张，花牌加动物牌，咬到马上收钱。剩 3 人的桌自动用三人版（没有万子）。', s_rsd_hk: '广东牌，半辣算钱，放炮全包。', s_rsd_tw: '16 张，五组加一对，按台算钱。',
    s_min: '起胡', s_mind: '最少要几番（台）才能胡。', s_cap: '封顶', s_capd: '最多算到几番。', s_len: '打多久', s_lend: '按圈数，或者定时间让每桌一起结束。', s_rounds: '圈数', s_roundsd: '一圈 = 每家做一次庄。', s_minutes: '时间', s_minutesd: '时间到了打完这一局就结束。',
    s_turn: '出牌时间', s_turnd: '默认不限时，慢慢想。房主可以催一下：20 秒后自动打一张。', timerOff: '不限时', s_claim: '吃碰时间', s_claimd: '有人打牌后可以抢的秒数。', s_fill: '剩下的人', s_filld: '凑不满 4 人时开 3 人桌，还是用机器人补满。',
    s_beat: '翻牌节拍', s_beatd: '每隔几秒翻一张。', s_rushRounds: '回合数', s_rushRoundsd: '打几回合定输赢。', s_info: '桌位',
    modeClassic: '经典', modeRush: '全场同摸', play_online: '线上', play_physical: '面对面', play_hybrid: '混合', rs_my4: '马来西亚', rs_my3: '马来西亚三人', rs_hk: '港式', rs_tw: '台湾 16 张',
    fill_three: '3 人桌', fill_bot: '机器人补满', lenByRounds: '按圈', lenByTimer: '按时间', lenRounds1: '东风圈', lenRounds2: '东南两圈', lenRounds4: '全庄四圈', lenTimer: '{m} 分钟', minsN: '{n} 分钟', secs: '{n} 秒', roundsN: '{n} 回合', beatN: '每 {s} 秒翻牌',
    minFan: '{n} 番起', minTai: '{n} 台起', noMin: '不限番', capN: '{n} 番封顶', noCap: '不封顶', fanN: '{n} 番', taiN: '{n} 台',
    planOne: '一桌 {s} 人', planTables: '{k} 桌：{s}', planBots: '（机器人补 {n} 位）', planRush: '全部 {n} 人一起抢牌', whereQ: '你在哪？', whereHere: '在场', whereAway: '远程',
    needMore: '再来 {n} 人就能开始', needMore1: '人数不够，加个机器人或叫朋友。', readyGo: '{n} 人就位 · {s}', readyRush: '{n} 人一起玩', tvLobby: '电视已连上，等房主开始。', tvCount: '{n} 台电视',
    inviteMsg: '来打麻将！房间码', copyLink: '复制链接', share: '分享', close: '关闭', copied: '链接已复制', tvHint: '电视或电脑打开这个链接就能当桌面：', copyTv: '复制电视链接',
    opening: '房间开好了！', cantReach: '连不上服务器，检查一下网络。', joining: '正在加入 {code}…', joined: '进来了！', spectate: '游戏已经开始，你先观战。', hiccup: '网络卡了一下，正在重连…',
    notFound: '找不到房间 {code}', cantConnect: '连不上，检查一下网络再试。', kicked: '你被房主请出房间了。', needName: '先输入名字吧', codeLen: '房间码是 5 个字母',
    tvTitle: '电视当桌面', tvBody: '在电视或电脑上输入房间码，这台设备只显示牌桌，不用拿牌。', tvOn: '电视已连上牌桌', tvWatching: '正在显示 {n} 号桌',
    you: '你', botName: '机器人 {n}', dealerTag: '庄', handCount: '手牌数', wind0: '东', wind1: '南', wind2: '西', wind3: '北',
    roundLine: '{w}风圈 第 {n} 局', tilesLeft: '剩 {n} 张', turnOfShort: '{name} 出牌', claimWait: '等人吃碰…', drawShort: '流局', lastBy: '{name} 刚打的', physNote: '牌桌在房主手机或电视上，这里是你的牌架。',
    tableN: '{n} 号桌', endsIn: '还剩 {m} 分钟', gameOver: '打完啦', finalLine: '全场结束，看看谁是大赢家！', modeRushTitle: '全场同摸',
    stripMine: '轮到你出牌！', stripTurn: '{name} 出牌中', stripNext: '下家：{name}',
    nowDiscard: '点一张抬起，再点一次打出', nowAfk: '连续两次超时：现在只有 4 秒，出一张牌就恢复正常时间', afkTag: '挂机', nowSelfWin: '可以自摸！按「自摸」', nowClaim: '可以抢这张牌！', nowClaimWait: '等其他人决定…', nowWait: '等 {name} 出牌', nowWin: '{name} 胡了！', nowDraw: '流局，牌摸完了', tableDone: '这桌打完了，看看其他桌吧', watching: '观战中', watchingTable: '正在看 {n} 号桌',
    tingNow: '听：', tingIf: '打 {t} 就听：', tingDots: '亮点的牌打出去就能听', autoWin: '自动胡', autoPass: '自动过', autoWind: '能胡就马上胡。', autoPassd: '不胡的牌一律不吃不碰。', hintToggle: '听牌提示', hintToggled: '显示在等哪几张、还剩几张。',
    cl_win: '胡', cl_zimo: '自摸', cl_kong: '杠', cl_pung: '碰', cl_chow: '吃', cl_pass: '过', chowN: '{n} 种吃法', claimQ: '{name} 打的这张', selfWinQ: '自摸了！要胡吗？', selfKongQ: '可以杠', biteStamp: '咬到！',
    bite_catMouse: '咬到！{name} 有猫有老鼠，收 {v} 分', bite_roosterCent: '咬到！{name} 有公鸡有蜈蚣，收 {v} 分', bite_allAnimals: '{name} 四只动物齐了！再收 {v} 分', bite_flowerSet: '{name} 齐花！收 {v} 分', bite_seasonSet: '{name} 齐季！收 {v} 分',
    gotFlower: '补花：{t}', dealerIs: '{name} 做庄', tcStart: '开打！', tcTables: '{s} 同时开桌',
    youWin: '你胡了！', someoneWins: '{name} 胡了！', winSelf: '自摸', winFrom: '{name} 放炮', stampZimo: '自摸', stampHu: '胡', totalN: '共 {v}', limitHit: '满贯', nextIn: '下一局', drawTitle: '流局', drawSub: '牌摸完了，没人胡。庄家连庄。',
    turnYou: '轮到你！', leaderboard: '排行榜', seeAll: '看全部 {n} 人', roomBoard: '全场积分', tables: '各桌', watch: '看这桌', tableDoneShort: '已结束',
    youTop: '你是全场最大赢家！', topIs: '{name} 是全场最大赢家！', topPts: '赢了 {n} 分', again: '再来一场', toLobby: '回大厅', waitNext: '等房主开下一场…',
    rushTitle: '全场同摸 {r}/{n}', rushSub: '第 {b}/{m} 张', rushGo: '每隔几秒翻一张，拿还是过？', rrTake: '拿', rrPass: '过', rrFlipNo: '第 {b}/{m} 张',
    rushCanWin: '这张能胡！快按「胡」！', rushPickOut: '选一张打出去（点两下）', rushWaitBeat: '等下一张…', rushDecide: '要拿这张吗？', rushRevealWin: '{name} 胡了！', rushRevealNone: '这回合没人胡', rushNext: '下一回合准备…', rushFirst: '马上开始…',
    rushNoWin: '这回合没人胡', rushReady: '听牌 +1：{names}', rushNobodyReady: '没人听牌，下回合加油！', rushTakeFirst: '先按「拿」才能换牌', notYourTurn: '还没轮到你',
    menu: '菜单', lang: '语言', sound: '音效', music: '音乐', musicNone: '这个游戏没有背景音乐', quality: '画质', q_auto: '自动', q_low: '低', q_med: '中', q_high: '高',
    hostTools: '房主工具', backLobby: '回大厅', offline: '离线', nobodyElse: '没有其他人', leave: '离开', leaveQ: '确定离开吗？', yes: '离开', no: '取消', ok: '知道了', react: '表情',
    chatPh: '说点什么…', send: '发送', board: '积分', fanTable: '{rs} 番种表', limitV: '满',
    creditsBody: '牌面全是原创纸艺 SVG。规则参考 Sloperama、维基百科（港式、新马、三人麻将）和台湾台数表。只用虚拟积分，不涉及真钱。',
    err_not_now: '现在不能这样做', 'err_not-now': '现在不能这样做', 'err_bad-tile': '这张牌不能打', 'err_no-win': '还不能胡', 'err_bad-claim': '这个不能抢', 'err_no-tiles': '牌墙没牌了', 'err_bad-kong': '不能杠', 'err_no-table': '你不在牌桌上', 'err_need-more': '人数不够',
  },
  en: {
    gameName: 'Mahjong', docTitle: 'Mahjong · Party Pit', tagline: 'Malaysian, Hong Kong and Taiwan 16-tile. One table or ten.', back: '← Party Pit',
    yourName: 'Your name', namePh: 'Type your name', randName: 'Random name', avatar: 'Change avatar', pickToken: 'Pick an avatar', pickColor: 'Pick a colour',
    create: 'Create room', join: 'Join', codePh: 'Room code', resumeTxt: 'Resume your room', resume: 'Resume', forget: 'Forget it', install: '📲 Install on your phone', rules: 'Rules', credits: 'Credits', tvLink: '📺 Use a TV as the table',
    howTitle: 'How to play', how1: 'Open a room', how1d: 'Up to 40 friends; tables are set up for you.', how2: 'Draw one, throw one', how2d: 'Tap to lift a tile, tap again to throw it.', how3: 'Chow, pung, kong', how3d: 'Usable discards pop up buttons. Decide in 4 s.', how4: 'Mahjong!', how4d: 'Each fan gets stamped in. Biggest winner takes the room.',
    players: 'Players', presets: 'Game', addBot: '+ Add bot', invite: 'Invite', start: 'Start', waitHost: 'Waiting for the host…', emptySeat: 'Empty', remove: 'Remove',
    p_my: 'Malaysian', p_myd: '13 tiles · flowers + animals · 3 fan min', p_hk: 'Hong Kong', p_hkd: 'Cantonese · 3 fan min · 10 cap', p_tw: 'Taiwan 16', p_twd: '5 sets + pair · tai · no minimum', p_rush: 'Room Rush', p_rushd: '5–40 players race for one tile',
    custom: 'Custom', customSub: 'Every setting', customOn: 'Your own settings', customTitle: 'Custom settings', done: 'Done',
    s_mode: 'Mode', s_moded: 'Classic seats tables of four; Room Rush puts everyone in one game.', s_play: 'Where', s_playd_online: 'Everyone at home, with voice.', s_playd_physical: 'Together in one room: phones are racks, the table is on the host or a TV.', s_playd_hybrid: 'Some in the room, some remote; remote players get voice.',
    s_rs: 'Rules', s_rsd_my4: '13 tiles with flowers and animals; bites pay at once. Tables of 3 switch to the 3-player set (no characters).', s_rsd_hk: 'Cantonese, half-spicy payout, discarder pays all.', s_rsd_tw: '16 tiles, five sets and a pair, scored in tai.',
    s_min: 'Minimum', s_mind: 'Fan (tai) needed to win.', s_cap: 'Cap', s_capd: 'The most fan a hand can score.', s_len: 'Length', s_lend: 'By rounds, or by a clock so all tables finish together.', s_rounds: 'Rounds', s_roundsd: 'One round = every seat deals once.', s_minutes: 'Time', s_minutesd: 'When time is up the current hand is the last.',
    s_turn: 'Turn time', s_turnd: 'No limit by default. The host can hurry a slow player: 20 s, then a tile is thrown for them.', timerOff: 'No limit', s_claim: 'Claim time', s_claimd: 'Seconds to grab a discard.', s_fill: 'Leftover players', s_filld: 'Open 3-player tables, or fill short tables with bots.',
    s_beat: 'Flip beat', s_beatd: 'Seconds between flips.', s_rushRounds: 'Rounds', s_rushRoundsd: 'Rounds in a game.', s_info: 'Tables',
    modeClassic: 'Classic', modeRush: 'Room Rush', play_online: 'Online', play_physical: 'In person', play_hybrid: 'Hybrid', rs_my4: 'Malaysian', rs_my3: 'Malaysian 3P', rs_hk: 'Hong Kong', rs_tw: 'Taiwan 16',
    fill_three: '3-player tables', fill_bot: 'Fill with bots', lenByRounds: 'Rounds', lenByTimer: 'Timer', lenRounds1: 'East round', lenRounds2: 'East + South', lenRounds4: 'Full game', lenTimer: '{m} min', minsN: '{n} min', secs: '{n} s', roundsN: '{n} rounds', beatN: 'Flip every {s} s',
    minFan: '{n} fan min', minTai: '{n} tai min', noMin: 'No minimum', capN: '{n} fan cap', noCap: 'No cap', fanN: '{n} fan', taiN: '{n} tai',
    planOne: 'One table of {s}', planTables: '{k} tables: {s}', planBots: ' ({n} bot seats)', planRush: 'All {n} players in one race', whereQ: 'Where are you?', whereHere: 'In the room', whereAway: 'Remote',
    needMore: '{n} more to start', needMore1: 'Not enough players. Add a bot or invite a friend.', readyGo: '{n} ready · {s}', readyRush: '{n} players ready', tvLobby: 'TV connected. Waiting for the host.', tvCount: '{n} TV',
    inviteMsg: 'Come play mahjong! Room code', copyLink: 'Copy link', share: 'Share', close: 'Close', copied: 'Link copied', tvHint: 'Open this on a TV or laptop to show the table:', copyTv: 'Copy TV link',
    opening: 'Your room is open!', cantReach: 'Can’t reach the server. Check your connection.', joining: 'Joining {code}…', joined: 'You’re in!', spectate: 'The game already started, so you’re watching.', hiccup: 'Connection hiccup, reconnecting…',
    notFound: 'Room {code} not found', cantConnect: 'Couldn’t connect. Check your network and try again.', kicked: 'The host removed you from the room.', needName: 'Type a name first', codeLen: 'Room codes have 5 letters',
    tvTitle: 'TV as the table', tvBody: 'Type the room code on a TV or laptop. It shows the table only, no hand.', tvOn: 'TV connected to the table', tvWatching: 'Showing table {n}',
    you: 'You', botName: 'Bot {n}', dealerTag: 'Dealer', handCount: 'Tiles in hand', wind0: 'East', wind1: 'South', wind2: 'West', wind3: 'North',
    roundLine: '{w} round · hand {n}', tilesLeft: '{n} tiles left', turnOfShort: '{name} to play', claimWait: 'Claims open…', drawShort: 'Draw', lastBy: 'Just thrown by {name}', physNote: 'The table is on the host’s phone or the TV. This is your rack.',
    tableN: 'Table {n}', endsIn: '{m} min left', gameOver: 'Game over', finalLine: 'All tables are done. Who won the room?', modeRushTitle: 'Room Rush',
    stripMine: 'Your turn to throw!', stripTurn: '{name} is playing', stripNext: 'Next: {name}',
    nowDiscard: 'Tap a tile to lift it, tap again to throw', nowAfk: 'Two turns timed out: you now get 4 s. Throw a tile to get your full time back', afkTag: 'Away', nowSelfWin: 'Self-drawn win! Tap “Self-Draw”', nowClaim: 'You can grab this tile!', nowClaimWait: 'Waiting for the others…', nowWait: 'Waiting for {name}', nowWin: '{name} wins!', nowDraw: 'Drawn hand: the wall is empty', tableDone: 'This table is done. Peek at the others.', watching: 'Watching', watchingTable: 'Watching table {n}',
    tingNow: 'Ready on:', tingIf: 'Throw {t} to be ready on:', tingDots: 'Throwing a dotted tile makes you ready', autoWin: 'Auto-win', autoPass: 'Auto-pass', autoWind: 'Win as soon as you can.', autoPassd: 'Skip every chow, pung and kong.', hintToggle: 'Ready hint', hintToggled: 'Show the tiles you wait for and how many are left.',
    cl_win: 'Mahjong', cl_zimo: 'Self-Draw', cl_kong: 'Kong', cl_pung: 'Pung', cl_chow: 'Chow', cl_pass: 'Pass', chowN: '{n} ways', claimQ: '{name} threw this', selfWinQ: 'Self-drawn win! Take it?', selfKongQ: 'You can kong', biteStamp: 'Bite!',
    bite_catMouse: 'Bite! {name} has the cat and the mouse: +{v}', bite_roosterCent: 'Bite! {name} has the rooster and the centipede: +{v}', bite_allAnimals: '{name} has all four animals: +{v} more', bite_flowerSet: '{name} has all four flowers: +{v}', bite_seasonSet: '{name} has all four seasons: +{v}',
    gotFlower: 'Flower: {t}', dealerIs: '{name} deals', tcStart: 'Let’s play!', tcTables: '{s} tables at once',
    youWin: 'You win!', someoneWins: '{name} wins!', winSelf: 'Self-drawn', winFrom: '{name} threw it', stampZimo: 'Self', stampHu: 'Win', totalN: 'Total {v}', limitHit: 'Limit', nextIn: 'Next hand', drawTitle: 'Drawn hand', drawSub: 'The wall ran out with no winner. The dealer stays.',
    turnYou: 'Your turn!', leaderboard: 'Leaderboard', seeAll: 'See all {n} players', roomBoard: 'Room scores', tables: 'Tables', watch: 'Watch', tableDoneShort: 'finished',
    youTop: 'You’re the room’s big winner!', topIs: '{name} is the room’s big winner!', topPts: 'Won {n} points', again: 'Play again', toLobby: 'Back to lobby', waitNext: 'Waiting for the host to start again…',
    rushTitle: 'Room Rush {r}/{n}', rushSub: 'Flip {b}/{m}', rushGo: 'A tile flips every few seconds. Take it or pass?', rrTake: 'Take', rrPass: 'Pass', rrFlipNo: 'Flip {b}/{m}',
    rushCanWin: 'This tile wins! Hit “Mahjong”!', rushPickOut: 'Pick a tile to throw (tap twice)', rushWaitBeat: 'Waiting for the next flip…', rushDecide: 'Take this tile?', rushRevealWin: '{name} wins!', rushRevealNone: 'Nobody won this round', rushNext: 'Next round coming…', rushFirst: 'Starting…',
    rushNoWin: 'Nobody won this round', rushReady: 'Ready +1: {names}', rushNobodyReady: 'Nobody was ready. Next round!', rushTakeFirst: 'Tap “Take” first to swap a tile', notYourTurn: 'Not your turn yet',
    menu: 'Menu', lang: 'Language', sound: 'Sound', music: 'Music', musicNone: 'This game has no music', quality: 'Graphics', q_auto: 'Auto', q_low: 'Low', q_med: 'Medium', q_high: 'High',
    hostTools: 'Host tools', backLobby: 'Back to lobby', offline: 'offline', nobodyElse: 'Nobody else here', leave: 'Leave', leaveQ: 'Leave the room?', yes: 'Leave', no: 'Stay', ok: 'Got it', react: 'React',
    chatPh: 'Say something…', send: 'Send', board: 'Scores', fanTable: '{rs} fan table', limitV: 'Max',
    creditsBody: 'All tile art is original paper-style SVG. Rules follow Sloperama, Wikipedia (Hong Kong, Singapore/Malaysia and three-player mahjong) and a Taiwan tai table. Virtual points only, never real money.',
    'err_not-now': 'You can’t do that right now', 'err_bad-tile': 'You can’t throw that tile', 'err_no-win': 'That hand can’t win yet', 'err_bad-claim': 'You can’t claim that', 'err_no-tiles': 'The wall is empty', 'err_bad-kong': 'You can’t kong that', 'err_no-table': 'You’re not at a table', 'err_need-more': 'Not enough players',
  },
});

export { FAN };
