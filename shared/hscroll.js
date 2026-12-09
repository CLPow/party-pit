const CSS = `
.pp-hscroll { display: flex; flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x proximity; overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; touch-action: pan-x pan-y; min-width: 0; max-width: 100%; }
.pp-hscroll::-webkit-scrollbar { display: none; }
.pp-hscroll::before, .pp-hscroll::after { content: ""; flex: 1 0 0; min-width: 8px; }
.pp-hscroll > * { flex: 0 0 auto; scroll-snap-align: center; }
.pp-hscroll.fade-l { -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 26px); mask-image: linear-gradient(90deg, transparent 0, #000 26px); }
.pp-hscroll.fade-r { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 26px), transparent 100%); mask-image: linear-gradient(90deg, #000 calc(100% - 26px), transparent 100%); }
.pp-hscroll.fade-l.fade-r { -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 26px, #000 calc(100% - 26px), transparent 100%); mask-image: linear-gradient(90deg, transparent 0, #000 26px, #000 calc(100% - 26px), transparent 100%); }
`;
let styled = false;

export function initHScroll(el) {
  if (!el || el.dataset.hscroll) return el && el._hs;
  if (!styled) {
    styled = true;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  el.dataset.hscroll = '1';
  el.classList.add('pp-hscroll');
  let raf = 0;
  const update = () => {
    raf = 0;
    const max = el.scrollWidth - el.clientWidth;
    el.classList.toggle('fade-l', max > 2 && el.scrollLeft > 2);
    el.classList.toggle('fade-r', max > 2 && el.scrollLeft < max - 2);
  };
  const sched = () => { if (!raf) raf = requestAnimationFrame(update); };
  el.addEventListener('scroll', sched, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(sched).observe(el);
  el.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });
  el._hs = { update: sched, reveal: (child) => reveal(el, child) };
  sched();
  return el._hs;
}

export function reveal(el, child) {
  if (!el || !child) return;
  const r = child.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (r.left < b.left + 24) el.scrollBy({ left: r.left - b.left - 30, behavior: 'smooth' });
  else if (r.right > b.right - 24) el.scrollBy({ left: r.right - b.right + 30, behavior: 'smooth' });
}
