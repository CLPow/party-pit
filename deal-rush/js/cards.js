import { t, getLang } from '../../shared/i18n.js';
import { G, cardInfo } from './rules.js';
import { gName, cityName, actName, actText } from './strings.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const NOTE = { 1: '#cdeec0', 2: '#cbe6f6', 3: '#f8dfbd', 4: '#e2d5f6', 5: '#f6d0db', 10: '#ffe08a' };
export const noteColor = (v) => NOTE[v] || '#cdeec0';
const ACT_IC = { payday: '💸', house: '🎁', debt: '🧾', swipe: '🫳', swap: '🔁', takeover: '🏴', veto: '✋', double: '✖️', sky: '🏢', term: '🛫' };
export const actIcon = (k) => ACT_IC[k] || '⭐';

const SKY = '<svg class="c-sky" viewBox="0 0 64 30" aria-hidden="true"><path d="M2 30V16h7V9h6v7h4V4h8v26M27 30V12h9v18M36 30V7l5-4 5 4v23M46 30V15h7v-4h5v19" fill="var(--g)" stroke="#2b2a4c" stroke-width="2" stroke-linejoin="round"/><path d="M12 13h1M22 9h2M22 14h2M22 19h2M41 10h1M41 15h1M41 20h1M30 16h3M30 21h3" stroke="#fffdf6" stroke-width="2"/></svg>';

export function cardName(k) {
  const i = cardInfo(k);
  if (i.type === 'money') return `${i.v}M`;
  if (i.type === 'prop') return cityName(i.g, Number(k.split(':')[2]));
  if (i.type === 'wild') return i.any ? t('wildAny') : `${gName(i.gs[0])} / ${gName(i.gs[1])}`;
  if (i.type === 'rent') return i.any ? t('rentAny') : t('rentTwo');
  return actName(k);
}

export function bankNote(v, cls = '') {
  return `<span class="note ${cls}" style="--n:${noteColor(v)}"><b>${v}</b><i>M</i></span>`;
}

export function cardBack(cls = '') {
  return `<div class="card back ${cls}"><span class="cb-mark">${esc(t('gameName'))}</span></div>`;
}

const longName = (s) => String(s).length > (getLang() === 'zh' ? 5 : 10);

export function cardHtml(k, { id = null, cls = '', mini = false } = {}) {
  const i = cardInfo(k);
  const nm0 = i.type === 'money' ? '' : i.type === 'wild' ? t(i.any ? 'wildAny' : 'wildTwo') : cardName(k);
  if (longName(nm0)) cls += ' ln';
  if (String(nm0).length > (getLang() === 'zh' ? 8 : 14)) cls += ' ln2';
  const attrs = `${id != null ? `data-cid="${id}"` : ''} data-k="${esc(k)}"`;
  const val = i.v ? `<span class="c-val">${i.v}M</span>` : '';
  const type = (tk) => (mini ? '' : `<span class="c-type">${esc(t(tk))}</span>`);
  if (i.type === 'money') {
    return `<div class="card t-money ${mini ? 'mini' : ''} ${cls}" ${attrs} style="--n:${noteColor(i.v)}"><span class="m-c tl">${i.v}</span><span class="m-c br">${i.v}</span><div class="m-oval"><b>${i.v}</b><i>M</i></div>${mini ? '' : `<small class="c-rule">${esc(t('moneyd'))}</small>`}${type('t_money')}</div>`;
  }
  if (i.type === 'prop') {
    const g = G[i.g];
    const ladder = mini ? '' : `<div class="c-ladder">${g.rent.map((r, n) => `<span class="${n === g.rent.length - 1 ? 'full' : ''}"><em>${n === g.rent.length - 1 ? '★' : '🏠'}${n + 1}</em><b>${r}M</b></span>`).join('')}</div>`;
    return `<div class="card t-city ${g.rent.length > 3 ? 'l4' : ''} ${mini ? 'mini' : ''} ${cls}" ${attrs} style="--g:${g.color}"><div class="c-band">${esc(gName(i.g))}</div>${mini ? '' : SKY}<b class="c-nm">${esc(cardName(k))}</b>${ladder}${val}${type('t_city')}</div>`;
  }
  if (i.type === 'wild') {
    if (i.any) return `<div class="card t-wild any ${mini ? 'mini' : ''} ${cls}" ${attrs}><div class="c-band rainbow">${esc(t('t_wild'))}</div><span class="c-ic">🌍</span><b class="c-nm">${esc(t('wildAny'))}</b>${mini ? '' : `<small class="c-rule">${esc(t('wildAnyd'))}</small>`}${type('t_wild')}</div>`;
    const [a, b] = i.gs.map((x) => G[x]);
    return `<div class="card t-wild ${mini ? 'mini' : ''} ${cls}" ${attrs} style="--a:${a.color};--b:${b.color};--g:${a.color}"><div class="c-band split"><span>${esc(gName(a.id))}</span><span>${esc(gName(b.id))}</span></div><span class="c-ic">🔀</span><b class="c-nm">${esc(t('wildTwo'))}</b>${mini ? '' : `<small class="c-rule">${esc(t('wildTwod'))}</small>`}${val}${type('t_wild')}</div>`;
  }
  if (i.type === 'rent') {
    const discs = i.any ? '<span class="r-disc rainbow"></span>' : i.gs.map((x) => `<span class="r-disc" style="--g:${G[x].color}"></span>`).join('');
    const sub = i.any ? '' : `<small class="c-sub">${esc(gName(i.gs[0]))} · ${esc(gName(i.gs[1]))}</small>`;
    return `<div class="card t-rent ${i.any ? 'any' : ''} ${mini ? 'mini' : ''} ${cls}" ${attrs}><div class="c-band">${esc(t('t_rent'))}</div><span class="c-ic">💰${discs}</span><b class="c-nm">${esc(cardName(k))}</b>${mini ? '' : sub}${mini ? '' : `<small class="c-rule">${esc(t(i.any ? 'rentAnyd' : 'rentTwod'))}</small>`}${val}${type('t_rent')}</div>`;
  }
  return `<div class="card t-action act-${k} ${mini ? 'mini' : ''} ${cls}" ${attrs}><div class="c-band">${esc(t('t_action'))}</div><span class="c-ic">${actIcon(k)}</span><b class="c-nm">${esc(actName(k))}</b>${mini ? '' : `<small class="c-rule">${esc(actText(k))}</small>`}${val}${type('t_action')}</div>`;
}
