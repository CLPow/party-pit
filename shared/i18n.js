const KEY = 'pp-lang';
const dict = { zh: {}, en: {} };
const listeners = [];

function initial() {
  try {
    const v = localStorage.getItem(KEY) || localStorage.getItem('hft-lang');
    if (v === 'zh' || v === 'en') return v;
  } catch { /* storage unavailable */ }
  const nav = (navigator.languages || [navigator.language || '']).join(',').toLowerCase();
  if (/(^|,)en/.test(nav) && !/(^|,)zh/.test(nav)) return 'en';
  return 'zh';
}

let lang = initial();
if (typeof document !== 'undefined') document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en';

export const getLang = () => lang;
export function setLang(l) {
  if ((l !== 'zh' && l !== 'en') || l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* storage unavailable */ }
  document.documentElement.lang = l === 'zh' ? 'zh-Hans' : 'en';
  listeners.forEach((f) => f(l));
}
export const toggleLang = () => setLang(lang === 'zh' ? 'en' : 'zh');
export const onLang = (f) => listeners.push(f);

export function addStrings(s) {
  Object.assign(dict.zh, s.zh || {});
  Object.assign(dict.en, s.en || {});
}

export function t(key, vars) {
  let s = dict[lang][key] ?? dict.zh[key] ?? dict.en[key] ?? key;
  if (typeof s === 'function') return s(vars || {});
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}

export const L = (o) => (!o ? '' : typeof o === 'string' ? o : lang === 'en' ? o.en ?? o.zh : o.zh ?? o.en);

export function applyI18n(root = document) {
  root.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  root.querySelectorAll('[data-t-ph]').forEach((el) => { el.placeholder = t(el.dataset.tPh); });
  root.querySelectorAll('[data-t-title]').forEach((el) => { el.title = t(el.dataset.tTitle); });
}
