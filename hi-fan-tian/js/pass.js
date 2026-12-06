import * as X from './box.js';
import { t, addStrings, word, pickLang } from './i18n.js';
import { esc } from './ui.js';
import { sfx, buzz, unlockAudio } from './fx.js';
import { keepAwake } from './pwa.js';
import { resultHero as ucHero } from './v-undercover.js';

const COLORS = ['#ff3d7f', '#ffb020', '#3ddc84', '#22d3ee', '#9b6bff', '#ff7a45', '#f4d03f', '#2ec4b6'];
const EMO = ['🦊', '🐼', '🐸', '🦁', '🐙', '🦄', '🐯', '🐧', '🐨', '🐵', '🦉', '🐳'];
const GAMES = [['undercover', '🕵️'], ['bomb', '💣'], ['truth', '🎡']];

export function startPass({ el, me, exit, toast }) {
  const S = {
    names: (() => { try { return JSON.parse(localStorage.getItem('hft-pass-names') || 'null'); } catch { return null; } })() || [me.name || 'A', '', ''],
    game: 'undercover',
    B: null,
    view: 'setup',
    peekIdx: 0,
    peekShown: false,
    handed: false,
    entry: '',
    sel: [],
    iv: 0,
  };

  const P = (id) => S.B?.players.find((p) => p.id === id);
  const nm = (id) => P(id)?.name || '?';
  const W = (w) => word(w, 'auto');
  const g = () => S.B?.g;

  function stop() {
    clearInterval(S.iv);
    S.iv = 0;
    keepAwake(false);
  }

  function start() {
    const names = S.names.map((n) => n.trim()).filter(Boolean);
    const G = X.GAMES[S.game];
    if (names.length < G.min) { toast(t('need', { n: G.min }), 'bad'); return; }
    try { localStorage.setItem('hft-pass-names', JSON.stringify(names)); } catch { /* storage unavailable */ }
    const B = X.newBox('p0');
    B.mode = 'offline';
    names.forEach((n, i) => X.addPlayer(B, { id: 'p' + i, name: n, emoji: EMO[i % EMO.length], color: COLORS[i % COLORS.length] }));
    B.pickedGame = S.game;
    B.gset.undercover.pointVote = true;
    B.gset.undercover.typed = false;
    B.gset.truth.picker = 'wheel';
    const err = X.startGame(B, Date.now());
    if (err) { toast(err, 'bad'); return; }
    S.B = B;
    S.peekIdx = 0;
    S.peekShown = false;
    S.handed = false;
    S.sel = [];
    S.entry = '';
    if (S.game === 'undercover') B.g.deadline = Number.MAX_SAFE_INTEGER;
    S.view = 'play';
    keepAwake(true);
    clearInterval(S.iv);
    S.iv = setInterval(() => { if (X.tick(S.B, Date.now())) render(); else tickTimer(); }, 250);
    render();
  }

  function act(pid, m) {
    const err = X.act(S.B, pid, m, Date.now());
    if (err) toast(t('err_' + err) !== 'err_' + err ? t('err_' + err) : t('err_not-now'), 'bad');
    render();
    return !err;
  }

  function tickTimer() {
    const b = el.querySelector('#passTimer');
    const gg = g();
    if (!b || !gg) return;
    const dl = gg.turns ? gg.turns.deadline : gg.deadline;
    const left = Math.max(0, Math.ceil(((gg.phase === 'speak' || gg.phase === 'pk') && gg.turns ? gg.turns.deadline : dl) - Date.now()) / 1000);
    if (gg.phase === 'discuss' || gg.phase === 'pkfree') { const L = Math.ceil(left); b.textContent = `${Math.floor(L / 60)}:${String(L % 60).padStart(2, '0')}`; return; }
    b.textContent = left > 99999 ? '' : `⏱ ${Math.ceil(left)}`;
  }

  function setupHtml() {
    return `<div class="passbox">
      <div class="home-top"><button class="btn small ghost" data-p="exit">◀</button><b>${t('pp_title')}</b><span></span></div>
      <div class="panel"><p class="hint" style="text-align:left">${t('pp_intro')}</p>
        <div class="seg" style="margin:10px 0">${GAMES.map(([id, ic]) => `<button data-p="game:${id}" class="${S.game === id ? 'on' : ''}">${ic} ${esc(t({ undercover: 'uc_name', bomb: 'bo_name', truth: 'td_name' }[id]))}</button>`).join('')}</div>
        <div class="lbl">${t('pp_names')}</div>
        <div class="passlist">${S.names.map((n, i) => `<div><input data-name="${i}" value="${esc(n)}" maxlength="14" placeholder="${esc(t('pp_player', { n: i + 1 }))}"><button class="btn small ghost" data-p="del:${i}">✕</button></div>`).join('')}</div>
        <div class="actions" style="margin-top:8px"><button class="btn ghost" data-p="add">＋ ${t('pp_add')}</button></div>
      </div>
      <button class="btn big hot" data-p="start">${t('start')}</button>
    </div>`;
  }

  function handoff(id, next) {
    return `<div class="handoff panel"><div class="hi">📱</div><div class="ht">${t('pp_give', { name: esc(nm(id)) })}</div><p class="hint">${t('pp_giveSub')}</p><button class="btn big hot" data-p="${next}">${t('pp_iam', { name: esc(nm(id)) })}</button></div>`;
  }

  function ucHtml() {
    const gg = g();
    const B = S.B;
    if (gg.phase === 'deal') {
      const id = gg.ids[S.peekIdx];
      if (!S.handed) return handoff(id, 'handed');
      const r = gg.roles[id];
      const w = r === 'civ' ? W(gg.civ) : r === 'uc' ? W(gg.uw) : t('uc_blankWord');
      return `<div class="panel center"><div class="big-msg">${esc(nm(id))}</div><div style="height:10px"></div><div class="wordcard ${S.peekShown ? '' : 'hide'}" data-p="peek"><span class="wl">${S.peekShown ? t('uc_yourWord') : t('uc_tapPeek')}</span><span class="wv">${S.peekShown ? esc(w) : '••••'}</span></div><div style="height:12px"></div><button class="btn big ${S.peekShown ? 'hot' : 'ghost'}" data-p="seen" ${S.peekShown ? '' : 'disabled'}>${t('pp_seen')}</button><p class="hint">${S.peekIdx + 1}/${gg.ids.length}</p></div>`;
    }
    if (gg.phase === 'discuss' || gg.phase === 'pkfree') {
      return `<div class="panel center"><div class="hint">${gg.phase === 'pkfree' ? t('uc_tPkFree') : t('uc_tcDiscuss', { r: gg.round })}</div><div class="big-timer" id="passTimer"></div><p class="hint">${t('uc_nowDiscussRoom').split('，')[0]}</p><div class="actions"><button class="btn big hot" data-p="next">${t('pp_toVote')}</button><button class="btn ghost" data-p="extend">+1 ${t('uc_min')}</button></div></div>${aliveList()}`;
    }
    if (gg.phase === 'speak' || gg.phase === 'pk') {
      const cur = gg.turns.order[gg.turns.i];
      return `<div class="panel center"><div class="hint">${gg.phase === 'pk' ? t('uc_tPk') : t('uc_roundN', { n: gg.round })}</div><div class="ci" style="font-size:54px">${esc(P(cur)?.emoji)}</div><div class="big-msg">${t('pp_speak', { name: esc(nm(cur)) })}</div><div class="hint" id="passTimer"></div><div style="height:10px"></div><button class="btn big hot" data-p="done">${t('pp_next')}</button></div>${aliveList()}`;
    }
    if (gg.phase === 'point') {
      const slots = gg.set.multi && gg.alive.length >= 16 ? Math.ceil(gg.alive.length / 12) : 1;
      return `<div class="panel center"><div class="big-msg">${t('uc_pointMsg')}</div><p class="hint">${t('uc_pointHost', { n: slots })}</p><div class="seats" style="margin:10px 0">${gg.alive.map((id) => `<div class="seat pickable ${S.sel.includes(id) ? 'chosen' : ''}" data-p="sel:${id}"><span class="av" style="--c:${P(id).color}">${esc(P(id).emoji)}</span><span class="nm">${esc(nm(id))}</span></div>`).join('')}</div><div class="actions"><button class="btn ghost" data-p="none">${t('uc_nobody')}</button><button class="btn hot" data-p="out" ${S.sel.length ? '' : 'disabled'}>${t('uc_confirmOut')}</button></div></div>`;
    }
    if (gg.phase === 'pkintro') return `<div class="panel center"><div class="big-msg">${t('uc_tieMsg', { names: esc(gg.pk.ids.map(nm).join('、')) })}</div><p class="hint">${t('uc_tieHint')}</p><button class="btn big hot" data-p="next">${t('next')}</button></div>`;
    if (gg.phase === 'reveal') {
      const L = gg.last;
      const outs = L.out.map((id) => `${esc(nm(id))}${gg.set.reveal ? ' · ' + t({ civ: 'uc_civ', uc: 'uc_ucName', blank: 'uc_blank' }[gg.roles[id]]) : ''}`).join('、');
      return `<div class="panel center"><div class="big-msg">${L.out.length ? t('uc_outMsg', { names: outs }) : t('uc_stillTie')}</div><div style="height:10px"></div><button class="btn big hot" data-p="next">${t('next')}</button></div>`;
    }
    if (gg.phase === 'guess') {
      const id = gg.guessers.find((x) => !gg.guessed[x]);
      if (!id) return `<div class="panel center"><button class="btn big hot" data-p="skipguess">${t('next')}</button></div>`;
      return `<div class="panel center"><div class="big-msg">${t('uc_guessMsg', { names: esc(nm(id)) })}</div><p class="hint">${t('uc_guessHint')}</p><div class="inputrow"><input id="pGuess" maxlength="30" placeholder="${esc(t('uc_guessPh'))}"><button class="btn hot" data-p="guess:${id}">${t('uc_send')}</button></div><div class="actions" style="margin-top:8px"><button class="btn ghost" data-p="skipguess">${t('pp_noGuess')}</button></div></div>`;
    }
    void B;
    return '';
  }

  function aliveList() {
    const gg = g();
    return `<div class="seats" style="margin-top:12px">${gg.ids.map((id) => `<div class="seat ${gg.alive.includes(id) ? '' : 'dead'} ${gg.turns && gg.turns.order[gg.turns.i] === id ? 'spot' : ''}"><span class="av" style="--c:${P(id).color}">${esc(P(id).emoji)}</span><span class="nm">${esc(nm(id))}</span></div>`).join('')}</div>`;
  }

  function bombHtml() {
    const gg = g();
    if (gg.phase === 'boom') return `<div class="panel center"><div class="bomb-ico">💥</div><div class="big-msg">${t('bo_boomMsg', { name: esc(nm(gg.boom.id)), n: gg.bomb })}</div><div style="height:10px"></div><button class="btn big hot" data-p="next">${t('next')}</button></div>`;
    const cards = gg.cards[gg.cur];
    return `<div class="panel center"><div class="hint">${t('bo_sub2', { n: gg.outList.length, m: Math.min(gg.set.endAfter || gg.ids.length - 1, gg.ids.length - 1) })}</div><div class="bomb-range">${gg.lo + 1}<small>~</small>${gg.hi - 1}</div><div class="big-msg">${t('pp_turn', { name: esc(nm(gg.cur)) })}</div><div class="hint" id="passTimer"></div>
      <div class="keypad" style="margin-top:10px"><div class="disp">${esc(S.entry || '—')}</div>${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((k) => `<button data-p="k:${k}" class="${k === 'ok' ? 'ok' : ''}">${k === 'del' ? '⌫' : k === 'ok' ? '💣' : k}</button>`).join('')}</div>
      ${gg.set.cards ? `<div class="cardrow" style="margin-top:10px"><button class="btn small ${cards.skip ? 'cool' : 'ghost'}" data-p="skip" ${cards.skip ? '' : 'disabled'}>⏭️ ${t('bo_skip')}</button><button class="btn small ${cards.rev ? 'cool' : 'ghost'}" data-p="rev" ${cards.rev ? '' : 'disabled'}>🔄 ${t('bo_rev')}</button></div>` : ''}
    </div>`;
  }

  function truthHtml() {
    const gg = g();
    if (gg.phase === 'spin') return `<div class="panel center"><div class="ci" style="font-size:64px">🎡</div><div class="big-msg">${t('td_tSpin', { name: esc(nm(gg.spinner)) })}</div><div style="height:10px"></div><button class="btn big gold" data-p="spin">${t('td_spin')}</button></div>`;
    if (gg.phase === 'spinning') return `<div class="panel center"><div class="ci" style="font-size:64px">🎡</div><div class="big-msg">${t('td_tSpinning')}</div></div>`;
    if (gg.phase === 'choose') return `<div class="panel center"><div class="big-msg">${t('td_tChoose', { name: esc(nm(gg.target)) })}</div><div style="height:10px"></div><div class="choose2"><button class="btn cool" data-p="truth"><span>💬</span>${t('td_truthK')}</button><button class="btn hot" data-p="dare"><span>🔥</span>${t('td_dareK')}</button></div></div>`;
    if (gg.phase === 'ask') return `<div class="panel center"><div class="big-msg">${gg.kind === 'truth' ? t('td_askT', { name: esc(nm(gg.target)) }) : t('td_askD', { name: esc(nm(gg.target)) })}</div><p class="hint">${t('td_askRoom')}</p>${gg.card ? `<div class="tdcard ${gg.card.kind}"><div class="tt">${esc(pickLang(gg.card))}</div></div>` : ''}<div class="actions" style="margin-top:10px"><button class="btn big hot" data-p="asked">${t('td_asked')}</button><button class="btn ghost" data-p="inspire">💡 ${gg.card ? t('td_inspire2') : t('td_inspire')}</button></div></div>`;
    if (gg.phase === 'perform') return `<div class="panel center"><div class="big-msg">${esc(nm(gg.target))}</div><div style="height:10px"></div><div class="tdcard ${gg.card.kind}"><div class="tk">${gg.card.kind === 'truth' ? t('td_truthK') : t('td_dareK')}</div><div class="tt">${gg.card.custom ? t('td_customCard') : esc(pickLang(gg.card))}</div></div><div style="height:10px"></div><div class="actions"><button class="btn big good" data-p="tddone">${t('td_done')}</button>${gg.swapsLeft[gg.target] && !gg.card.custom ? `<button class="btn ghost" data-p="swap">🔁 ${t('td_swap', { n: gg.swapsLeft[gg.target] })}</button>` : ''}</div></div>`;
    if (gg.phase === 'judge') return `<div class="panel center"><div class="big-msg">${t('td_judgeQ', { name: esc(nm(gg.target)) })}</div><div style="height:10px"></div><div class="choose2"><button class="btn good" data-p="pass1"><span>👍</span>${t('td_yes')}</button><button class="btn bad" data-p="pass0"><span>👎</span>${t('td_no')}</button></div></div>`;
    if (gg.phase === 'verdict') return `<div class="panel center"><div class="big-msg">${gg.verdict.pass ? t('td_passMsg', { name: esc(nm(gg.target)) }) : t('td_failMsg', { name: esc(nm(gg.target)) })}</div><div style="height:10px"></div><button class="btn big hot" data-p="next">${t('next')}</button></div>`;
    return '';
  }

  function doneHtml() {
    const r = S.B.result;
    let head = '';
    if (r.game === 'undercover') head = `${ucHero({ W, name: nm, P }, r)}<div class="rs">🕵️ ${esc(Object.entries(r.roles).filter(([, v]) => v !== 'civ').map(([id]) => nm(id)).join('、'))}</div>`;
    else if (r.game === 'bomb') head = `💣 ${t('bo_loser', { names: esc(r.losers.map(nm).join('、')) })}`;
    else head = `🎡 ${t('td_over')}`;
    return `<div class="result-hero">${r.game === 'undercover' ? head : `<div class="rh">${head}</div>`}</div><div class="actions" style="margin-top:12px"><button class="btn big hot" data-p="again">${t('again')}</button><button class="btn big ghost" data-p="setup">${t('nextGame')}</button></div>`;
  }

  function render() {
    let body = '';
    if (S.view === 'setup') body = setupHtml();
    else if (S.B.phase === 'done') { stop(); body = `<div class="passbox">${doneHtml()}</div>`; }
    else {
      const inner = S.game === 'undercover' ? ucHtml() : S.game === 'bomb' ? bombHtml() : truthHtml();
      body = `<div class="passbox"><div class="home-top"><button class="btn small ghost" data-p="setup">◀</button><b>${GAMES.find((x) => x[0] === S.game)[1]} ${esc(t({ undercover: 'uc_name', bomb: 'bo_name', truth: 'td_name' }[S.game]))}</b><span></span></div>${inner}</div>`;
    }
    if (el._h !== body) { el._h = body; el.innerHTML = body; }
    tickTimer();
  }

  el.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b || b.disabled) return;
    unlockAudio();
    const [k, v] = b.dataset.p.split(':');
    const gg = g();
    switch (k) {
      case 'exit': stop(); el.onclick = null; el.oninput = null; exit(); return;
      case 'game': S.game = v; break;
      case 'add': if (S.names.length < 40) S.names.push(''); break;
      case 'del': S.names.splice(Number(v), 1); if (!S.names.length) S.names.push(''); break;
      case 'start': start(); return;
      case 'setup': stop(); S.view = 'setup'; break;
      case 'again': start(); return;
      case 'handed': S.handed = true; S.peekShown = false; break;
      case 'peek': S.peekShown = !S.peekShown; sfx('tap'); break;
      case 'seen': {
        const id = gg.ids[S.peekIdx];
        S.peekIdx++;
        S.handed = false;
        S.peekShown = false;
        act(id, { a: 'ready' });
        return;
      }
      case 'done': act(gg.turns.order[gg.turns.i], { a: 'done' }); sfx('turn'); return;
      case 'sel': {
        const slots = gg.set.multi && gg.alive.length >= 16 ? Math.ceil(gg.alive.length / 12) : 1;
        S.sel = S.sel.includes(v) ? S.sel.filter((x) => x !== v) : [...S.sel, v].slice(-slots);
        break;
      }
      case 'none': act('p0', { a: 'point', ids: [] }); S.sel = []; return;
      case 'out': act('p0', { a: 'point', ids: S.sel }); S.sel = []; sfx('reveal'); return;
      case 'next': act('p0', { a: 'next' }); return;
      case 'extend': act('p0', { a: 'extend' }); return;
      case 'guess': { const txt = el.querySelector('#pGuess')?.value || ''; if (txt.trim()) act(v, { a: 'guess', text: txt }); return; }
      case 'skipguess': gg.deadline = Date.now(); X.tick(S.B, Date.now()); break;
      case 'k': {
        if (v === 'del') S.entry = S.entry.slice(0, -1);
        else if (v === 'ok') {
          const n = Number(S.entry);
          S.entry = '';
          if (n > gg.lo && n < gg.hi) {
            act(gg.cur, { a: 'guess', n });
            if (S.B.g?.phase === 'boom' || S.B.phase === 'done') { sfx('boom'); buzz([80, 40, 160]); } else sfx('turn');
            return;
          }
          toast(t('err_out-of-range'), 'bad');
        } else if (S.entry.length < String(gg.set.max).length) S.entry = (S.entry + v).replace(/^0+/, '');
        sfx('tap');
        break;
      }
      case 'skip': case 'rev': act(gg.cur, { a: k }); return;
      case 'spin': act(gg.spinner, { a: 'spin' }); sfx('spin'); return;
      case 'truth': case 'dare': act(gg.target, { a: 'choose', kind: k }); return;
      case 'tddone': act(gg.target, { a: 'done' }); return;
      case 'asked': act(gg.target, { a: 'asked' }); return;
      case 'inspire': act(gg.target, { a: 'inspire' }); return;
      case 'swap': act(gg.target, { a: 'swap' }); return;
      case 'pass1': case 'pass0': {
        const yes = k === 'pass1';
        for (const id of gg.ids) if (id !== gg.target && S.B.g.phase === 'judge') X.act(S.B, id, { a: 'judge', v: yes }, Date.now());
        sfx(yes ? 'good' : 'bad');
        break;
      }
      default: break;
    }
    render();
  };
  el.oninput = (e) => {
    const i = e.target.dataset.name;
    if (i !== undefined) { S.names[Number(i)] = e.target.value; el._h = null; }
  };
  render();
}

addStrings({
  zh: {
    pp_title: '📱 一机传着玩',
    pp_intro: '只有一部手机？大家坐在一起，把手机传来传去就能玩。适合谁是卧底、数字炸弹、真心话大冒险。',
    pp_names: '玩家名字',
    pp_player: '玩家 {n}',
    pp_add: '加一个人',
    pp_give: '把手机交给 {name}',
    pp_giveSub: '其他人不要偷看哦 🙈',
    pp_iam: '我是 {name}',
    pp_seen: '记住了，传给下一个人',
    pp_speak: '请 {name} 描述',
    pp_next: '说完了，下一位 ▶',
    pp_turn: '轮到 {name}',
    pp_noGuess: '不猜了',
    pp_toVote: '讨论完了，开始指认',
  },
  en: {
    pp_title: '📱 Pass & play',
    pp_intro: 'Only one phone? Sit together and pass it around. Works for Undercover, Number Bomb and Truth or Dare.',
    pp_names: 'Player names',
    pp_player: 'Player {n}',
    pp_add: 'Add a player',
    pp_give: 'Pass the phone to {name}',
    pp_giveSub: 'Everyone else, no peeking 🙈',
    pp_iam: 'I am {name}',
    pp_seen: 'Got it, pass it on',
    pp_speak: '{name}, describe your word',
    pp_next: 'Done, next ▶',
    pp_turn: '{name}’s turn',
    pp_noGuess: 'Skip guess',
    pp_toVote: 'Done talking, point now',
  },
});
