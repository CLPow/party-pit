import { addStrings, t } from './i18n.js';

addStrings({
  zh: { hurry: '催一下', hurry_t: '给 {name} 20 秒决定', hurry_sent: '已催促 {name}：20 秒内决定', hurry_you: '房主催你了：20 秒内决定' },
  en: { hurry: 'Hurry', hurry_t: 'Give {name} 20 seconds to decide', hurry_sent: '{name} has 20 seconds to decide', hurry_you: 'The host hurried you: 20 seconds to decide' },
});

export const HURRY_IDLE_MS = 30000;
export const HURRY_MS = 20000;

const CSS = `
.pp-hurry { display: inline-flex; align-items: center; gap: 4px; min-height: 32px; padding: 3px 10px; border: 2px solid var(--ink, #2b2a4c); border-radius: 8px; background: var(--orange, #ff9f43); color: var(--ink, #2b2a4c); font: 800 13px var(--display, "Baloo 2", system-ui, sans-serif); box-shadow: 2px 2px 0 rgba(43,42,76,.25); cursor: pointer; white-space: nowrap; animation: ppHurryIn .25s ease-out both; }
.pp-hurry[hidden] { display: none; }
.pp-hurry:active { transform: translate(1px, 2px); box-shadow: 0 0 0 rgba(0,0,0,0); }
@keyframes ppHurryIn { from { transform: scale(.6); opacity: 0; } }
@media (max-width: 440px) { .pp-hurry { min-height: 30px; padding: 2px 8px; font-size: 12px; } }
`;
let styled = false;

export function hurryDeadline(now) {
  return now + HURRY_MS;
}

export function initHurry({ mount, before = null, onHurry }) {
  if (!styled && typeof document !== 'undefined') {
    styled = true;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pp-hurry';
  btn.hidden = true;
  btn.textContent = '⏱ ' + t('hurry');
  if (before && before.parentNode === mount) mount.insertBefore(btn, before);
  else mount.appendChild(btn);
  let key = null;
  let since = 0;
  let name = '';
  let used = null;
  let timer = 0;
  const refresh = () => {
    clearTimeout(timer);
    if (key == null || used === key) { btn.hidden = true; return; }
    const wait = since + HURRY_IDLE_MS - Date.now();
    if (wait > 0) { btn.hidden = true; timer = setTimeout(refresh, wait + 30); return; }
    btn.hidden = false;
    btn.title = name ? t('hurry_t', { name }) : t('hurry');
    btn.textContent = '⏱ ' + t('hurry');
  };
  btn.addEventListener('click', () => {
    if (key == null) return;
    used = key;
    btn.hidden = true;
    onHurry?.();
  });
  return {
    update(nextKey, who = '') {
      if (nextKey !== key) { key = nextKey; since = Date.now(); }
      name = who;
      refresh();
    },
    el: btn,
  };
}
