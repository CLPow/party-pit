import { CARDS, placed, key } from './rules.js';

export const CELL = 72;
const MIN_TILE = 40;
const svgCache = new Map();
const SEG = { 1: [50, 0], 2: [100, 50], 4: [50, 100], 8: [0, 50] };
const INK = '#2b1d12';
const CHALK = '#f4ead8';

(function defs() {
  if (document.getElementById('ttDefs')) return;
  const d = document.createElement('div');
  d.innerHTML = `<svg id="ttDefs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <pattern id="ttGrain" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="${INK}" opacity=".16"/><circle cx="5.5" cy="5" r=".6" fill="#fff" opacity=".18"/></pattern>
    <linearGradient id="ttFoil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset=".28" stop-color="#e9a93a"/><stop offset=".5" stop-color="#ffe28e"/><stop offset=".75" stop-color="#b9781c"/><stop offset="1" stop-color="#ffd36b"/></linearGradient>
    <linearGradient id="ttGemP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1e3ff"/><stop offset=".5" stop-color="#a87bff"/><stop offset="1" stop-color="#5b2fb0"/></linearGradient>
  </defs></svg>`;
  document.body.prepend(d.firstChild);
})();

function rng(seed) {
  let h = seed;
  return () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
}

function paper(seed, fill = '#c9a46e') {
  const r = rng(seed);
  const j = () => (r() * 2.4 - 1.2).toFixed(1);
  const pts = [[4, 4], [50, 3], [96, 4], [97, 50], [96, 96], [50, 97], [4, 96], [3, 50]].map(([x, y]) => `${x + +j()},${y + +j()}`).join(' ');
  return `<polygon points="${pts}" fill="#000" opacity=".38" transform="translate(2.2 3)"/><polygon points="${pts}" fill="${fill}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><polygon points="${pts}" fill="url(#ttGrain)"/>`;
}

function stub(b, len) {
  const [ex, ey] = SEG[b];
  return { ex, ey, x2: ex + (50 - ex) * (len / 50), y2: ey + (50 - ey) * (len / 50) };
}

function tunnel(segs, hub) {
  const ln = (s, w, c, cls = '', extra = '') => `<line ${cls ? `class="${cls}" ` : ''}x1="${s.ex}" y1="${s.ey}" x2="${s.x2}" y2="${s.y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="butt"${extra}/>`;
  let o = '';
  for (const s of segs) o += ln(s, 37, CHALK, 'co');
  if (hub) o += `<circle class="co" cx="50" cy="50" r="18.5" fill="${CHALK}"/>`;
  for (const s of segs) o += ln(s, 31, '#3a2a1d', 'cv');
  if (hub) o += '<circle class="cv" cx="50" cy="50" r="15.5" fill="#3a2a1d"/>';
  for (const s of segs) o += ln(s, 2.6, CHALK, 'ch', ' stroke-dasharray="6 5" opacity=".85"');
  return o;
}

const chalkRock = (x, y, r) => `<path d="M${x - r} ${y + r * 0.4} Q${x - r * 0.9} ${y - r * 0.7} ${x - r * 0.1} ${y - r * 0.85} Q${x + r} ${y - r * 0.6} ${x + r * 0.95} ${y + r * 0.3} Q${x + r * 0.4} ${y + r * 0.9} ${x - r * 0.4} ${y + r * 0.8}Z" fill="#7b746b" stroke="${CHALK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${x - r * 0.4} ${y - r * 0.3} q${r * 0.3} ${-r * 0.25} ${r * 0.6} 0" stroke="${CHALK}" stroke-width="1.2" fill="none" opacity=".7"/>`;
const gem = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><polygon points="0,-13 10,-3 6,12 -6,12 -10,-3" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><polygon points="0,-13 10,-3 6,12 -6,12 -10,-3" fill="url(#ttGemP)" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><polygon points="0,-13 3,-3 0,12 -3,-3" fill="#fff" opacity=".4"/></g>`;
const star = (x, y, r) => { let p = ''; for (let k = 0; k < 10; k++) { const rr = k % 2 ? r * 0.45 : r; p += `${(x + Math.sin(k * Math.PI / 5) * rr).toFixed(1)},${(y - Math.cos(k * Math.PI / 5) * rr).toFixed(1)} `; } return p; };

function frame(inner) {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;
}

export function tileSvg(k, r = 0) {
  const id = k + ':' + r;
  if (svgCache.has(id)) return svgCache.get(id);
  const seed = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 233280;
  let out = '';
  if (k === 'start') {
    out = frame(paper(seed, '#d9b98a') + tunnel([1, 2, 4, 8].map((b) => stub(b, 50)), true)
      + '<circle cx="50" cy="50" r="27" fill="#fff"/><circle cx="50" cy="50" r="23" fill="#ff8c42" stroke="' + INK + '" stroke-width="2.2"/>'
      + `<path d="M38 64 V46 Q50 30 62 46 V64" fill="#3a2a1d" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M38 46 Q50 30 62 46" fill="none" stroke="#ffd166" stroke-width="3"/><rect x="34" y="62" width="32" height="5" rx="2" fill="${INK}"/><circle cx="50" cy="54" r="3.4" fill="#ffd166"/>`);
  } else if (k === 'back') {
    out = frame(paper(seed, '#6b5038') + `<rect x="13" y="13" width="74" height="74" rx="5" fill="none" stroke="${CHALK}" stroke-width="2" stroke-dasharray="5 4" opacity=".8"/>`
      + `<circle cx="50" cy="50" r="22" fill="none" stroke="#ff8c42" stroke-width="3.4" stroke-dasharray="2 3"/><text x="50" y="62" text-anchor="middle" font-size="34" font-weight="800" fill="${CHALK}" font-family="Baloo 2, Nunito, sans-serif">?</text>`);
  } else if (k === 'gold' || k === 'rockL' || k === 'rockR') {
    const mask = k === 'gold' ? 15 : k === 'rockL' ? 9 : 12;
    const m = r ? ((mask << 2) | (mask >> 2)) & 15 : mask;
    const segs = [1, 2, 4, 8].filter((b) => m & b).map((b) => stub(b, 50));
    if (k === 'gold') {
      out = frame(paper(seed, '#d9b98a') + tunnel(segs, true) + '<circle cx="50" cy="50" r="36" fill="#fff"/><circle cx="50" cy="50" r="32" fill="url(#ttFoil)" stroke="' + INK + '" stroke-width="2.2"/>'
        + `<polygon points="${star(50, 50, 20)}" fill="#fff3b8" stroke="#8a5a05" stroke-width="2" stroke-linejoin="round"/><polygon points="${star(50, 50, 9)}" fill="#e9a93a"/><path d="M28 36 l4 -4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`);
    } else {
      out = frame(paper(seed, '#a99b89') + tunnel(segs, true) + chalkRock(46, 52, 15) + chalkRock(62, 42, 9) + chalkRock(58, 62, 7));
    }
  } else {
    const c = CARDS[k];
    const { mask, groups } = placed(k, r);
    let inner = paper(seed);
    if (c.bridge) {
      inner += tunnel([1, 2, 4, 8].filter((x) => groups[0] & x).map((x) => stub(x, 50)), false);
      inner += `<rect x="2" y="32" width="96" height="36" fill="${CHALK}"/><rect x="2" y="35" width="96" height="30" fill="#b98a55" stroke="${INK}" stroke-width="2"/>`;
      for (let x = 10; x < 96; x += 12) inner += `<line x1="${x}" y1="35" x2="${x}" y2="65" stroke="${INK}" stroke-width="1.4" opacity=".7"/>`;
    } else if (c.dead) {
      inner += tunnel([1, 2, 4, 8].filter((b) => mask & b).map((b) => stub(b, 30)), false);
      inner += chalkRock(50, 50, 14) + `<path d="M36 36 L64 64 M64 36 L36 64" stroke="#ef476f" stroke-width="5" stroke-linecap="round" opacity=".9"/>`;
    } else {
      inner += tunnel([1, 2, 4, 8].filter((b) => mask & b).map((b) => stub(b, 50)), true);
    }
    if (c.crystal) inner += gem(r ? 80 : 20, r ? 80 : 20, 0.9);
    if (c.door) {
      const col = c.door === 'a' ? '#ff9f1c' : '#2e86de';
      inner += `<rect x="33" y="24" width="34" height="52" rx="6" fill="#fff"/><rect x="37" y="28" width="26" height="44" rx="4" fill="${col}" stroke="${INK}" stroke-width="2.2"/><circle cx="57" cy="51" r="2.6" fill="#fff" stroke="${INK}" stroke-width="1"/><rect x="30" y="20" width="40" height="9" fill="#ffd166" opacity=".85" transform="rotate(-6 50 24)"/>`;
    }
    if (c.ladder) {
      inner += `<g stroke="${CHALK}" stroke-width="4" stroke-linecap="round"><line x1="40" y1="22" x2="40" y2="78"/><line x1="60" y1="22" x2="60" y2="78"/>${[30, 42, 54, 66].map((y) => `<line x1="40" y1="${y}" x2="60" y2="${y}"/>`).join('')}</g>`;
    }
    out = frame(inner);
  }
  svgCache.set(id, out);
  return out;
}

const ACT_ART = {
  'brk-d': ['⛏️', 'break'], 'brk-l': ['🔦', 'break'], 'brk-c': ['🛒', 'break'],
  'fix-d': ['⛏️', 'fix'], 'fix-l': ['🔦', 'fix'], 'fix-c': ['🛒', 'fix'], 'fix-dl': ['⛏️🔦', 'fix'], 'fix-lc': ['🔦🛒', 'fix'], 'fix-dc': ['⛏️🛒', 'fix'],
  cave: ['🪨', 'cave'], survey: ['🔍', 'peek'], pick: ['🫳', 'trick'], handsoff: ['🙅', 'trick'], shack: ['⛓️', 'trick'], free: ['✂️', 'trick'],
  interro: ['🕵️', 'trick'], badge: ['🎭', 'trick'], hswap: ['🔄', 'trick'], flood: ['🌊', 'hazard'], pump: ['🚰', 'hazard'], bats: ['🦇', 'hazard'], dyn: ['🧨', 'hazard'],
};

export function actionArt(k) {
  const [icon, tone] = ACT_ART[k] || ['❔', 'trick'];
  return { icon, tone };
}

const calm = () => document.body.classList.contains('q-low') || matchMedia('(prefers-reduced-motion: reduce)').matches;

function replay(el, cls, ms) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  clearTimeout(el['_t' + cls]);
  el['_t' + cls] = setTimeout(() => el.classList.remove(cls), ms);
}

export class Board {
  constructor(el, { onCell, onGoal, onHover }) {
    this.el = el;
    this.plane = document.createElement('div');
    this.plane.className = 'plane';
    this.world = document.createElement('div');
    this.world.className = 'world';
    this.bg = document.createElement('div');
    this.bg.className = 'world-bg';
    this.world.append(this.bg);
    this.hlLayer = document.createElement('div');
    this.hlLayer.className = 'hl-layer';
    this.ghost = document.createElement('div');
    this.ghost.className = 'tile preview';
    this.ghost.hidden = true;
    this.probe = document.createElement('div');
    this.probe.className = 'probe';
    this.world.append(this.hlLayer, this.ghost, this.probe);
    this.plane.append(this.world);
    el.append(this.plane);
    this.tiles = new Map();
    this.goalEls = [];
    this.floods = new Map();
    this.view = { x: 0, y: 0, s: 1 };
    this.onCell = onCell;
    this.onGoal = onGoal;
    this.onHover = onHover;
    this.bounds = null;
    this.lastUser = 0;
    this.pointers = new Map();
    this.bind();
    if (window.ResizeObserver) {
      let last = '';
      new ResizeObserver(([e]) => {
        const k = Math.round(e.contentRect.width) + 'x' + Math.round(e.contentRect.height);
        if (k === last || !e.contentRect.width) return;
        last = k;
        if (this.bounds && Date.now() - this.lastUser > 3000) this.fit(false, this.tiles.size > 1 ? null : [[0, 0], ...(this.goalPts || [])]);
      }).observe(el);
    }
  }

  px(x) { return (x - this.bounds.x0) * CELL; }
  py(y) { return (y - this.bounds.y0) * CELL; }

  apply(animate = false) {
    const { x, y, s } = this.view;
    const w = this.world;
    if (animate && !calm()) {
      w.classList.add('anim');
      clearTimeout(this._at);
      this._at = setTimeout(() => w.classList.remove('anim'), 520);
    } else w.classList.remove('anim');
    w.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(4)})`;
  }

  bind() {
    const el = this.el;
    let drag = null;
    let pinch = null;
    el.addEventListener('pointerdown', (e) => {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) drag = { x: e.clientX, y: e.clientY, vx: this.view.x, vy: this.view.y, moved: 0, target: e.target, type: e.pointerType };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.view.s, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, vx: this.view.x, vy: this.view.y };
        drag = null;
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse' && this.onHover) {
          const hl = e.target.closest?.('.hl');
          this.onHover(hl && !hl.dataset.goal ? [Number(hl.dataset.x), Number(hl.dataset.y)] : null);
        }
        return;
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const r = this.plane.getBoundingClientRect();
        const ns = Math.max(0.25, Math.min(2.5, pinch.s * d / pinch.d));
        const cx = pinch.cx - r.left, cy = pinch.cy - r.top;
        this.view.s = ns;
        this.view.x = cx - (cx - pinch.vx) * (ns / pinch.s) + ((a.x + b.x) / 2 - pinch.cx);
        this.view.y = cy - (cy - pinch.vy) * (ns / pinch.s) + ((a.y + b.y) / 2 - pinch.cy);
        this.lastUser = Date.now();
        this.apply();
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      if (drag.moved > 8) {
        if (!el.classList.contains('dragging')) el.setPointerCapture?.(e.pointerId);
        this.view.x = drag.vx + dx;
        this.view.y = drag.vy + dy;
        this.lastUser = Date.now();
        this.apply();
        el.classList.add('dragging');
      }
    });
    const up = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) pinch = null;
      el.classList.remove('dragging');
      if (drag && drag.moved <= 8 && this.pointers.size === 0 && e.type === 'pointerup') {
        const hl = drag.target.closest?.('.hl');
        if (hl) {
          if (hl.dataset.goal) this.onGoal?.(Number(hl.dataset.goal));
          else this.onCell?.(Number(hl.dataset.x), Number(hl.dataset.y), drag.type);
        }
      }
      if (this.pointers.size === 0) drag = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.onHover?.(null); });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.plane.getBoundingClientRect();
      const cx = e.clientX - r.left, cy = e.clientY - r.top;
      const ns = Math.max(0.25, Math.min(2.5, this.view.s * Math.exp(-e.deltaY * 0.0015)));
      this.view.x = cx - (cx - this.view.x) * (ns / this.view.s);
      this.view.y = cy - (cy - this.view.y) * (ns / this.view.s);
      this.view.s = ns;
      this.lastUser = Date.now();
      this.apply();
    }, { passive: false });
  }

  zoom(f) {
    const r = this.plane.getBoundingClientRect();
    const cx = r.width / 2, cy = r.height / 2;
    const ns = Math.max(0.25, Math.min(2.5, this.view.s * f));
    this.view.x = cx - (cx - this.view.x) * (ns / this.view.s);
    this.view.y = cy - (cy - this.view.y) * (ns / this.view.s);
    this.view.s = ns;
    this.lastUser = Date.now();
    this.apply(true);
  }

  fit(animate = true, pts = null) {
    if (!this.bounds) return;
    const all = pts || [...this.tiles.keys()].map((k) => k.split(',').map(Number)).concat(this.goalPts || []);
    if (!all.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of all) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const pad = window.matchMedia('(max-width: 820px), (orientation: landscape) and (max-height: 560px)').matches ? 0.45 : 0.7;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    const r = this.plane.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const w = (x1 - x0 + 1) * CELL, h = (y1 - y0 + 1) * CELL;
    const dz = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1;
    const fitS = Math.min(1.5 * dz, Math.min(r.width / w, (r.height * 0.94) / h));
    const s = Math.max(MIN_TILE / CELL, fitS);
    this.view.s = s;
    this.view.x = (r.width - w * s) / 2 - this.px(x0) * s;
    this.view.y = (r.height - h * s) / 2 - this.py(y0) * s;
    if (s > fitS + 1e-3) {
      let fx = 0, fy = 0;
      for (const k of this.tiles.keys()) {
        const [x, y] = k.split(',').map(Number);
        if (x > fx || (x === fx && Math.abs(y) < Math.abs(fy))) { fx = x; fy = y; }
      }
      const m = CELL * s * 0.6;
      const sx = this.view.x + this.px(fx) * s, sy = this.view.y + this.py(fy) * s, cs = CELL * s;
      if (sx < m) this.view.x += m - sx;
      else if (sx + cs > r.width - m) this.view.x -= sx + cs - (r.width - m);
      if (sy < m) this.view.y += m - sy;
      else if (sy + cs > r.height - m) this.view.y -= sy + cs - (r.height - m);
    }
    this.apply(animate);
  }

  ensureVisible(x, y) {
    if (Date.now() - this.lastUser < 8000) return;
    const c = this.screenOf(x, y);
    const r = this.el.getBoundingClientRect();
    const pad = c.size;
    if (c.x > r.left + pad && c.x < r.right - pad && c.y > r.top + pad && c.y < r.bottom - pad) return;
    this.fit(true);
  }

  screenOf(x, y) {
    if (!this.bounds) return null;
    this.probe.style.left = this.px(x) + 'px';
    this.probe.style.top = this.py(y) + 'px';
    const r = this.probe.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
  }

  reset(bounds) {
    this.bounds = bounds;
    for (const el of this.tiles.values()) el.remove();
    for (const el of this.goalEls) el.remove();
    for (const el of this.floods.values()) el.remove();
    this.tiles.clear();
    this.floods.clear();
    this.goalEls = [];
    this.goalPts = [];
    this.world.style.width = (bounds.x1 - bounds.x0 + 1) * CELL + 'px';
    this.world.style.height = (bounds.y1 - bounds.y0 + 1) * CELL + 'px';
    this.world.style.setProperty('--sx', this.px(0) + CELL / 2 + 'px');
    this.world.style.setProperty('--sy', this.py(0) + CELL / 2 + 'px');
  }

  tileEl(k, r, x, y, cls = '') {
    const d = document.createElement('div');
    d.className = 'tile ' + cls;
    d.style.left = this.px(x) + 'px';
    d.style.top = this.py(y) + 'px';
    d.innerHTML = tileSvg(k, r);
    return d;
  }

  tear(el) {
    if (calm()) { el.remove(); return; }
    const a = el.cloneNode(true);
    const b = el.cloneNode(true);
    a.className = 'tile tear l';
    b.className = 'tile tear r';
    a.style.left = b.style.left = el.style.left;
    a.style.top = b.style.top = el.style.top;
    el.replaceWith(a);
    this.world.insertBefore(b, this.hlLayer);
    setTimeout(() => { a.remove(); b.remove(); }, 640);
  }

  render(pub, priv, { animate = true, lit = null, claims = [] } = {}) {
    if (!pub.bounds) return [];
    const b = pub.bounds;
    if (!this.bounds || this.roundId !== pub.roundId || this.bounds.y0 !== b.y0) {
      this.roundId = pub.roundId;
      this.reset(b);
      animate = false;
      this.needFit = true;
    }
    const seen = new Set();
    const added = [];
    for (const [kk, k, r] of pub.board) {
      seen.add(kk);
      const old = this.tiles.get(kk);
      if (old && old.dataset.k === k + r) continue;
      if (old) old.remove();
      const [x, y] = kk.split(',').map(Number);
      const el = this.tileEl(k, r, x, y, k === 'start' ? 'start lit' : '');
      el.dataset.k = k + r;
      this.world.insertBefore(el, this.hlLayer);
      this.tiles.set(kk, el);
      if (animate) added.push([el, x, y]);
    }
    for (const [kk, el] of this.tiles) {
      if (seen.has(kk)) continue;
      this.tiles.delete(kk);
      if (animate) this.tear(el);
      else el.remove();
    }
    if (lit) for (const [kk, el] of this.tiles) el.classList.toggle('lit', lit.has(kk) || kk === '0,0');
    this.goalPts = pub.goals.map((g) => [g.x, g.y]);
    pub.goals.forEach((g, i) => {
      let el = this.goalEls[i];
      const peek = priv?.peeks?.[i];
      if (!el) {
        el = document.createElement('div');
        el.className = 'tile goal';
        el.style.left = this.px(g.x) + 'px';
        el.style.top = this.py(g.y) + 'px';
        this.world.insertBefore(el, this.hlLayer);
        this.goalEls[i] = el;
      }
      const mine = claims.filter((c) => c.goal === i && c.says);
      const cg = mine.filter((c) => c.says === 'gold').length, cr = mine.length - cg, lies = mine.filter((c) => c.lie).length;
      const sig = (g.open ? `${g.kind}:${g.mask}` : 'back') + ':' + peek + ':' + cg + ':' + cr + ':' + lies;
      if (el.dataset.s === sig) return;
      const prev = el.dataset.s || '';
      const wasBack = prev.startsWith('back');
      const peekedNow = !g.open && peek !== undefined && prev && prev.split(':')[1] === 'undefined';
      el.dataset.s = sig;
      const base = g.kind === 'gold' ? 15 : g.kind === 'rockL' ? 9 : 12;
      const art = g.open ? tileSvg(g.kind, g.mask === base ? 0 : 1) : tileSvg('back');
      const tally = mine.length ? `<span class="claims">${cg ? `<b class="cg">💰${cg}</b>` : ''}${cr ? `<b class="cr">🪨${cr}</b>` : ''}${lies ? `<b class="cl">🤥${lies}</b>` : ''}</span>` : '';
      el.innerHTML = `<div class="gface">${art}</div>` + (!g.open && peek !== undefined ? `<span class="peek ${peek ? 'yes' : 'no'}">${peek ? '💰' : '🪨'}</span>` : '') + `<span class="gnum">${i + 1}</span>` + tally;
      el.classList.toggle('gold', g.open && g.kind === 'gold');
      el.classList.toggle('open', !!g.open);
      if (g.open && wasBack && animate) replay(el, 'flip', 700);
      if (peekedNow && animate) replay(el, 'lift', 1100);
    });
    const fl = new Set(pub.flood);
    for (const f of fl) {
      if (this.floods.has(f)) continue;
      const [x, y] = f.split(',').map(Number);
      const d = document.createElement('div');
      d.className = 'flood' + (animate ? ' in' : '');
      d.style.left = this.px(x) + 'px';
      d.style.top = this.py(y) + 'px';
      d.innerHTML = '<span>🌊</span>';
      this.world.insertBefore(d, this.hlLayer);
      this.floods.set(f, d);
    }
    for (const [f, d] of this.floods) {
      if (fl.has(f)) continue;
      this.floods.delete(f);
      d.remove();
    }
    if (this.needFit) {
      const r = this.el.getBoundingClientRect();
      if (r.width) { this.needFit = false; this.fit(false, [[0, 0], ...this.goalPts]); }
    }
    return added;
  }

  dropIn(el) {
    if (calm()) return;
    replay(el, 'drop', 900);
  }

  preview(k, r, x, y, ok = true) {
    if (k == null) { this.ghost.hidden = true; this.ghost.dataset.at = ''; return; }
    const at = `${k}:${r}:${x},${y}`;
    if (this.ghost.dataset.at === at && !this.ghost.hidden) return;
    const fresh = this.ghost.hidden || this.ghost.dataset.k !== k + r;
    this.ghost.dataset.at = at;
    this.ghost.dataset.k = k + r;
    if (fresh) this.ghost.innerHTML = tileSvg(k, r);
    this.ghost.classList.toggle('bad', !ok);
    this.ghost.style.left = this.px(x) + 'px';
    this.ghost.style.top = this.py(y) + 'px';
    this.ghost.hidden = false;
  }

  highlight(cells, kind = 'place', goals = []) {
    this.hlLayer.innerHTML = '';
    if (!this.bounds) return;
    const frag = document.createDocumentFragment();
    for (const [x, y] of cells) {
      const d = document.createElement('div');
      d.className = 'hl ' + kind;
      d.dataset.x = x;
      d.dataset.y = y;
      d.style.left = this.px(x) + 'px';
      d.style.top = this.py(y) + 'px';
      frag.append(d);
    }
    for (const gi of goals) {
      const g = this.goalPts[gi];
      if (!g) continue;
      const d = document.createElement('div');
      d.className = 'hl peek';
      d.dataset.goal = gi;
      d.style.left = this.px(g[0]) + 'px';
      d.style.top = this.py(g[1]) + 'px';
      frag.append(d);
    }
    this.hlLayer.append(frag);
  }

  tileAt(x, y) { return this.tiles.get(key(x, y)); }
}
