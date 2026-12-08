import { RELAY_BASE } from './relay.js';
import { addStrings, t, onLang } from './i18n.js';

addStrings({
  zh: { fb_tab: '反馈', fb_aria: '发送反馈', fb_h: '💬 反馈', fb_p: '遇到 bug、有新点子，或者很喜欢什么？跟我们说。', fb_star: '{n} 星', fb_text: '你的反馈', fb_text_ph: '发生了什么，或者怎样会更好玩？', fb_name: '名字（可不填）', fb_contact: '怎么联系你？（可不填）', fb_contact_ph: '邮箱、WhatsApp 都可以', fb_cancel: '取消', fb_send: '发送', fb_sending: '发送中…', fb_retry: '再试一次', fb_fail: '发送失败，检查一下网络。', fb_thanks: '谢谢你！', fb_sent: '反馈已经送出。', fb_close: '关闭' },
  en: { fb_tab: 'Feedback', fb_aria: 'Send feedback', fb_h: '💬 Feedback', fb_p: 'Found a bug, have an idea, or loved something? Tell us.', fb_star: '{n} stars', fb_text: 'Your feedback', fb_text_ph: 'What happened, or what would make the game better?', fb_name: 'Name (optional)', fb_contact: 'How can we reach you? (optional)', fb_contact_ph: 'Email, WhatsApp, anything', fb_cancel: 'Cancel', fb_send: 'Send', fb_sending: 'Sending…', fb_retry: 'Try again', fb_fail: 'Could not send. Check your connection.', fb_thanks: 'Thanks!', fb_sent: 'Your feedback was sent.', fb_close: 'Close' },
});

const CSS = `
.fb-tab { position: fixed; right: 0; top: 50%; z-index: 45; transform: translateY(-50%); writing-mode: vertical-rl; padding: 14px 7px; border: 2px solid var(--ink, #2b2a4c); border-right: 0; border-radius: 12px 0 0 12px; background: var(--yellow, #ffd166); color: var(--ink, #2b2a4c); font: 800 13px/1 var(--display, "Baloo 2", system-ui, sans-serif); letter-spacing: .06em; cursor: pointer; box-shadow: -3px 4px 0 rgba(43,42,76,.28); }
.fb-tab:hover { padding-right: 10px; }
.fb-back { position: fixed; inset: 0; z-index: 90; background: rgba(43,42,76,.45); display: grid; place-items: center; padding: 16px; }
.fb-card { width: min(440px, 100%); max-height: calc(100% - 16px); overflow-y: auto; background: var(--paper-2, #fffdf6); color: var(--ink, #2b2a4c); border: 2px solid var(--ink, #2b2a4c); border-radius: 18px; padding: 18px; box-shadow: 5px 7px 0 rgba(43,42,76,.28); font: 15px/1.45 var(--body, Nunito, system-ui, sans-serif); -webkit-user-select: none; user-select: none; }
.fb-card h3 { margin: 0 0 4px; font: 800 1.3rem/1.2 var(--display, "Baloo 2", system-ui, sans-serif); }
.fb-card p { margin: 0 0 12px; color: var(--ink-soft, #5e5b86); font-size: .9rem; }
.fb-stars { display: flex; gap: 6px; margin-bottom: 12px; }
.fb-stars button { width: 44px; height: 44px; border-radius: 12px; border: 2px solid var(--ink, #2b2a4c); background: var(--paper, #f4ead8); font-size: 1.3rem; cursor: pointer; filter: grayscale(1) opacity(.55); }
.fb-stars button.on { filter: none; background: var(--yellow, #ffd166); }
.fb-card label { display: block; font-size: .82rem; color: var(--ink-soft, #5e5b86); margin: 0 0 4px; font-weight: 700; }
.fb-card textarea, .fb-card input { width: 100%; box-sizing: border-box; background: #fff; color: var(--ink, #2b2a4c); border: 2px solid var(--ink, #2b2a4c); border-radius: 12px; padding: 10px 12px; font: inherit; margin-bottom: 12px; -webkit-user-select: text; user-select: text; }
.fb-card textarea { min-height: 120px; resize: vertical; }
.fb-row { display: flex; justify-content: flex-end; align-items: center; gap: 8px; flex-wrap: wrap; }
.fb-row span { margin-right: auto; color: var(--ink-mute, #8d89ad); font-size: .8rem; }
.fb-btn { min-height: 44px; border: 2px solid var(--ink, #2b2a4c); border-radius: 14px; padding: 9px 18px; font: 800 15px var(--display, "Baloo 2", system-ui, sans-serif); cursor: pointer; background: var(--paper-2, #fffdf6); color: var(--ink, #2b2a4c); box-shadow: 3px 4px 0 rgba(43,42,76,.28); }
.fb-btn:active { transform: translate(2px, 3px); box-shadow: 1px 1px 0 rgba(43,42,76,.28); }
.fb-btn.go { background: var(--yellow, #ffd166); }
.fb-btn:disabled { opacity: .5; cursor: default; }
.fb-ok { text-align: center; padding: 10px 0; }
.fb-ok b { display: block; font-size: 2.4rem; }
@media (max-width: 520px) and (orientation: portrait), (orientation: landscape) and (max-height: 560px) { .fb-tab { top: auto; bottom: 22%; transform: none; padding: 9px 4px 9px 5px; opacity: .92; } .fb-tab .fb-l { display: none; } .fb-tab::before { content: "💬"; font-size: 15px; writing-mode: horizontal-tb; } .fb-tab::after { content: ""; position: absolute; inset: -6px 0 -6px -12px; } }
@media (orientation: landscape) and (max-height: 560px) { .fb-tab { bottom: calc(10px + env(safe-area-inset-bottom)); } }
`;

const SCREENS = ['home', 'lobby'];
const shown = (el) => el && !el.hidden && getComputedStyle(el).display !== 'none';

export function initFeedback({ game, always = false }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const tab = document.createElement('button');
  tab.className = 'fb-tab';
  tab.type = 'button';
  const label = () => { tab.innerHTML = `<span class="fb-l">${t('fb_tab')}</span>`; tab.setAttribute('aria-label', t('fb_aria')); };
  label();
  onLang(label);
  document.body.appendChild(tab);
  tab.addEventListener('click', () => open(game));
  const sync = () => {
    const on = (always || SCREENS.some((id) => shown(document.getElementById(id)))) && !document.querySelector('.pp-sheet-back, .fb-back');
    if (tab.hidden === on) tab.hidden = !on;
  };
  sync();
  setInterval(sync, 1000);
}

function open(game) {
  const back = document.createElement('div');
  back.className = 'fb-back';
  const nameIn = document.getElementById('nameIn');
  const name = (nameIn && nameIn.value.trim()) || '';
  back.innerHTML = `<div class="fb-card" role="dialog" aria-label="${t('fb_aria')}">
    <h3>${t('fb_h')}</h3>
    <p>${t('fb_p')}</p>
    <div class="fb-stars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-r="${n}" aria-label="${t('fb_star', { n })}">⭐</button>`).join('')}</div>
    <label for="fbText">${t('fb_text')}</label>
    <textarea id="fbText" maxlength="1000" placeholder="${t('fb_text_ph')}"></textarea>
    <label for="fbName">${t('fb_name')}</label>
    <input id="fbName" maxlength="24" value="${name.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">
    <label for="fbContact">${t('fb_contact')}</label>
    <input id="fbContact" maxlength="80" placeholder="${t('fb_contact_ph')}">
    <div class="fb-row"><span id="fbCount">0 / 1000</span><button type="button" class="fb-btn" data-x>${t('fb_cancel')}</button><button type="button" class="fb-btn go" id="fbGo" disabled>${t('fb_send')}</button></div>
  </div>`;
  document.body.appendChild(back);
  const $ = (s) => back.querySelector(s);
  let rating = 0;
  const opener = document.activeElement;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true }); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', (e) => { if (e.target === back || e.target.matches('[data-x]')) close(); });
  back.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
    rating = Number(b.dataset.r) === rating ? 0 : Number(b.dataset.r);
    back.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('on', Number(x.dataset.r) <= rating));
  }));
  $('#fbText').addEventListener('input', () => {
    const n = $('#fbText').value.trim().length;
    $('#fbCount').textContent = `${$('#fbText').value.length} / 1000`;
    $('#fbGo').disabled = n < 3;
  });
  $('#fbGo').addEventListener('click', async () => {
    $('#fbGo').disabled = true;
    $('#fbGo').textContent = t('fb_sending');
    let ok = false;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 10000);
    try {
      const res = await fetch(RELAY_BASE + '/feedback', {
        method: 'POST',
        mode: 'cors',
        signal: ac.signal,
        body: JSON.stringify({ game, rating, text: $('#fbText').value.trim(), name: $('#fbName').value.trim(), contact: $('#fbContact').value.trim(), wd: navigator.webdriver ? 1 : 0 }),
      });
      ok = res.ok;
    } catch { /* offline */ }
    clearTimeout(timer);
    if (!back.isConnected) return;
    if (!ok) {
      $('#fbGo').disabled = false;
      $('#fbGo').textContent = t('fb_retry');
      $('#fbCount').textContent = t('fb_fail');
      return;
    }
    back.querySelector('.fb-card').innerHTML = `<div class="fb-ok"><b>🙏</b><h3>${t('fb_thanks')}</h3><p>${t('fb_sent')}</p><button type="button" class="fb-btn go" data-x>${t('fb_close')}</button></div>`;
    back.querySelector('[data-x]').focus();
  });
  setTimeout(() => $('#fbText').focus(), 50);
}
