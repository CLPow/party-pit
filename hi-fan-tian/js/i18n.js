const dict = { zh: {}, en: {} };
let lang = (() => {
  try {
    const v = localStorage.getItem('hft-lang');
    if (v === 'zh' || v === 'en') return v;
  } catch { /* storage unavailable */ }
  return 'zh';
})();
const listeners = [];

export function addStrings(s) {
  Object.assign(dict.zh, s.zh || {});
  Object.assign(dict.en, s.en || {});
}

export const uiLang = () => lang;
export function setLang(l) {
  if (l !== 'zh' && l !== 'en') return;
  lang = l;
  try { localStorage.setItem('hft-lang', l); } catch { /* storage unavailable */ }
  document.documentElement.lang = l === 'zh' ? 'zh-Hans' : 'en';
  listeners.forEach((f) => f(l));
}
export const onLang = (f) => listeners.push(f);

export function t(key, vars) {
  let s = dict[lang][key] ?? dict.zh[key] ?? key;
  if (typeof s === 'function') return s(vars || {});
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}

export function word(w, contentLang) {
  if (!w) return '';
  if (typeof w === 'string') return w;
  const cl = !contentLang || contentLang === 'auto' ? lang : contentLang;
  if (cl === 'en') return w.en;
  if (cl === 'both') return w.zh === w.en ? w.zh : `${w.zh} · ${w.en}`;
  return w.zh;
}

export function pickLang(o) {
  if (!o) return '';
  return lang === 'en' ? o.en || o.zh : o.zh || o.en;
}

export const hasKey = (k) => k in dict.zh && k in dict.en;
export const allKeys = () => ({ zh: Object.keys(dict.zh), en: Object.keys(dict.en) });
