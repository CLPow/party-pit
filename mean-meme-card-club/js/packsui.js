import { presetPacks } from './cards.js';
import { sfx } from './fx.js';
import { t } from './i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const packName = (n) => String(n || '').replace(/^CAH:?\s*/i, '');
const GROUP_ICONS = { 'Club originals': '😈', '中文原创': '🀄', 'Anime, manga & manhwa': '🍥', 'Base sets': '📦', 'Official expansions': '🧩', 'Official themed packs': '🎭', 'Promos, holidays & events': '🎉', 'Community packs': '🌍' };
const PK = ['zh', 'anime', 'base', 'official', 'all'];

export function renderPacksSheet(card, { cat, selected, offline, onSave, onCancel }) {
  const sel = new Set(selected);
  const open = new Set(cat.groups.filter((g) => cat.packs.some((p) => p.group === g && sel.has(p.id))));
  let q = '';
  card.innerHTML = `<div class="sh-head"><h2 style="margin:0">${t('packsTitle')}</h2><span class="sh-count" id="pkSel"></span></div>
    <div class="mm-pk-tools"><input id="pkQ" class="pp-input" placeholder="${esc(t('packsSearch', { n: cat.packs.length }))}" autocomplete="off">
      <div class="sh-seg">${PK.map((k) => `<button data-pre="${k}">${t('pk_' + k)}</button>`).join('')}</div></div>
    ${offline ? `<p class="mm-warn">${t('packsOffline')}</p>` : ''}
    <div class="mm-pk-body" id="pkBody"></div>
    <div class="mm-pk-foot"><div class="tot" id="pkTotal"></div><button class="pp-btn ghost" data-x="cancel">${t('cancel')}</button><button class="pp-btn primary" data-x="save">${t('useThese')}</button></div>`;
  const body = card.querySelector('#pkBody');
  const totals = () => {
    let w = 0;
    let b = 0;
    for (const p of cat.packs) if (sel.has(p.id)) { w += p.white; b += p.black; }
    card.querySelector('#pkSel').textContent = t('packsOn', { n: sel.size });
    card.querySelector('#pkTotal').textContent = `${t('nPrompts', { n: b.toLocaleString() })} · ${t('nAnswers', { n: w.toLocaleString() })}`;
    card.querySelector('[data-x=save]').disabled = !sel.size;
  };
  const renderBody = () => {
    const ql = q.toLowerCase();
    body.innerHTML = cat.groups.map((g) => {
      const all = cat.packs.filter((p) => p.group === g);
      const packs = all.filter((p) => !ql || p.name.toLowerCase().includes(ql));
      if (!packs.length) return '';
      const on = all.filter((p) => sel.has(p.id)).length;
      const allOn = packs.every((p) => sel.has(p.id));
      const isOpen = ql || open.has(g);
      return `<section class="mm-pkg ${isOpen ? 'open' : ''}" data-g="${esc(g)}">
        <header data-tog="${esc(g)}"><span>${GROUP_ICONS[g] || '🃏'}</span><span>${esc(t(g))}</span><span class="gc ${on ? 'some' : ''}">${on} / ${all.length}</span><span class="grow"></span>
          <button class="mm-mini-btn" data-grp="${esc(g)}">${allOn ? t('clear') : t('selectAll')}</button><span class="chev">▾</span></header>
        ${isOpen ? `<div class="mm-pk-list">${packs.map((p) => `<button class="mm-pk ${sel.has(p.id) ? 'on' : ''}" data-pk="${p.id}" aria-pressed="${sel.has(p.id)}"><span class="ck"></span><span><span class="pn">${esc(packName(p.name))}${p.lang === 'zh' ? ` <span class="lt">${t('zhTag')}</span>` : ''}</span><span class="pc">${t('nPrompts', { n: p.black })} · ${t('nAnswers', { n: p.white })}</span></span></button>`).join('')}</div>` : ''}
      </section>`;
    }).join('') || `<p class="muted">${t('noMatch')}</p>`;
    totals();
  };
  card.querySelector('#pkQ').addEventListener('input', (e) => { q = e.target.value; renderBody(); });
  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-grp],[data-pre],[data-x],[data-pk],[data-tog]');
    if (!b) return;
    if (b.dataset.pk) {
      if (sel.has(b.dataset.pk)) sel.delete(b.dataset.pk);
      else sel.add(b.dataset.pk);
      const on = sel.has(b.dataset.pk);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
      sfx[on ? 'select' : 'deselect']();
      const grp = b.closest('.mm-pkg');
      const all = cat.packs.filter((p) => p.group === grp.dataset.g);
      const n = all.filter((p) => sel.has(p.id)).length;
      const gc = grp.querySelector('.gc');
      gc.textContent = `${n} / ${all.length}`;
      gc.classList.toggle('some', n > 0);
      totals();
    } else if (b.dataset.grp) {
      e.stopPropagation();
      const packs = cat.packs.filter((p) => p.group === b.dataset.grp && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
      const allOn = packs.every((p) => sel.has(p.id));
      packs.forEach((p) => (allOn ? sel.delete(p.id) : sel.add(p.id)));
      if (!allOn) open.add(b.dataset.grp);
      renderBody();
    } else if (b.dataset.tog) {
      if (open.has(b.dataset.tog)) open.delete(b.dataset.tog);
      else open.add(b.dataset.tog);
      renderBody();
    } else if (b.dataset.pre) {
      sel.clear();
      presetPacks(cat, b.dataset.pre).forEach((id) => sel.add(id));
      cat.groups.forEach((g) => { if (cat.packs.some((p) => p.group === g && sel.has(p.id))) open.add(g); });
      sfx.pop();
      renderBody();
    } else if (b.dataset.x === 'save') onSave(cat.packs.filter((p) => sel.has(p.id)).map((p) => p.id));
    else if (b.dataset.x === 'cancel') onCancel();
  });
  renderBody();
}
