const CSS = `
.pp-peek-back { position: fixed; inset: 0; z-index: 95; display: grid; place-items: center; padding: 16px; background: rgba(28, 26, 52, .62); animation: ppPeekFade .16s ease-out both; touch-action: none; }
.pp-peek-box { position: relative; transform-origin: center; animation: ppPeekIn .2s cubic-bezier(.2,.9,.3,1.2) both; pointer-events: none; }
.pp-peek-box > * { margin: 0 !important; transform: none !important; rotate: none !important; translate: none !important; position: static !important; opacity: 1 !important; filter: none !important; }
.pp-peek-strip { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; max-width: 92vw; }
.pp-peek-cap { position: absolute; left: 0; right: 0; bottom: calc(14px + env(safe-area-inset-bottom)); text-align: center; color: #fff; font: 800 13px var(--display, "Baloo 2", system-ui, sans-serif); opacity: .85; pointer-events: none; }
@keyframes ppPeekFade { from { opacity: 0; } }
@keyframes ppPeekIn { from { opacity: 0; scale: .7; } }
`;
let styled = false;
let open = null;

function style() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
}

export function closePeek() {
  if (!open) return;
  open.remove();
  open = null;
}

export const peekOpen = () => !!open;

export function openPeek(src, { width = Math.min(320, innerWidth * 0.8), maxH = innerHeight * 0.86, cls = '', caption = '', natural = false, vars = [], unit = 0 } = {}) {
  style();
  closePeek();
  const nodes = Array.isArray(src) ? src : [src];
  if (!nodes.length || !nodes[0]) return;
  const rect = nodes[0].getBoundingClientRect();
  const w = nodes[0].offsetWidth || rect.width;
  const h = nodes[0].offsetHeight || rect.height;
  if ((!w || !h) && !natural) return;
  const back = document.createElement('div');
  back.className = 'pp-peek-back ' + cls;
  const box = document.createElement('div');
  box.className = 'pp-peek-box';
  if (nodes.length > 1) {
    const strip = document.createElement('div');
    strip.className = 'pp-peek-strip';
    nodes.forEach((n) => strip.appendChild(clone(n, n.offsetWidth, n.offsetHeight, natural, vars)));
    const want = unit && w ? Math.max(1, unit / w) : 2.6;
    if (unit && w) strip.style.maxWidth = (innerWidth * 0.92) / want + 'px';
    box.appendChild(strip);
    back.appendChild(box);
    document.body.appendChild(back);
    const sw = strip.scrollWidth || 1;
    const sh = strip.scrollHeight || 1;
    const s = Math.max(1, Math.min((innerWidth * 0.92) / sw, maxH / sh, want));
    box.style.scale = String(s);
  } else {
    const c = clone(nodes[0], w, h, natural, vars);
    box.appendChild(c);
    back.appendChild(box);
    document.body.appendChild(back);
    const cw = c.offsetWidth || w;
    const ch = c.offsetHeight || h;
    box.style.scale = String(Math.max(1, Math.min(width / cw, maxH / ch)));
  }
  if (caption) {
    const c = document.createElement('div');
    c.className = 'pp-peek-cap';
    c.textContent = caption;
    back.appendChild(c);
  }
  let armed = false;
  back.addEventListener('pointerdown', () => { armed = true; });
  back.addEventListener('pointerup', (e) => { e.preventDefault(); e.stopPropagation(); if (armed) closePeek(); });
  back.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
  back.addEventListener('contextmenu', (e) => e.preventDefault());
  open = back;
}

function clone(n, w, h, natural = false, vars = []) {
  const c = n.cloneNode(true);
  if (vars.length) {
    const cs = getComputedStyle(n);
    vars.forEach((v) => { const x = cs.getPropertyValue(v); if (x) c.style.setProperty(v, x.trim()); });
  }
  c.removeAttribute('id');
  c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  if (!natural) {
    c.style.width = w + 'px';
    c.style.height = h + 'px';
  }
  c.style.flex = '0 0 auto';
  c.style.animation = 'none';
  c.style.transition = 'none';
  return c;
}

export function bindPeek(root, selector, { delay = 420, pick = (el) => el, opts = () => ({}) } = {}) {
  let timer = 0;
  let start = null;
  let fired = false;
  const cancel = () => { clearTimeout(timer); timer = 0; start = null; };
  root.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const el = e.target.closest(selector);
    if (!el || !root.contains(el)) return;
    fired = false;
    start = { x: e.clientX, y: e.clientY };
    clearTimeout(timer);
    timer = setTimeout(() => {
      const src = pick(el);
      if (!src) return;
      fired = true;
      if (navigator.vibrate) try { navigator.vibrate(12); } catch { /* ignore */ }
      openPeek(src, opts(el));
    }, delay);
  });
  root.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 9 || Math.abs(e.clientY - start.y) > 9) cancel();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => root.addEventListener(ev, cancel));
  root.addEventListener('scroll', cancel, true);
  root.addEventListener('click', (e) => {
    if (!fired) return;
    fired = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  root.addEventListener('contextmenu', (e) => { if (e.target.closest(selector)) e.preventDefault(); });
  return () => fired;
}
