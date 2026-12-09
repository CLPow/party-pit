const coarse = typeof matchMedia !== 'undefined' ? matchMedia('(pointer: coarse)') : null;
const listeners = [];
let current = null;

export function formFactor() {
  if (typeof window === 'undefined') return 'desk';
  const w = innerWidth;
  const h = innerHeight;
  const touch = !!coarse?.matches;
  if (w <= 760) return 'phone';
  if (touch && (Math.min(w, h) <= 540 || w <= 1024)) return 'phone';
  if (h <= 460) return 'phone';
  return 'desk';
}

export const deskZoom = () => (isPhone() ? 1 : innerWidth >= 2400 && innerHeight >= 1300 ? 1.5 : innerWidth >= 1800 && innerHeight >= 980 ? 1.2 : 1);
export const isPhone = () => (current ?? formFactor()) === 'phone';
export const isDesk = () => !isPhone();
export const onFormFactor = (f) => listeners.push(f);

function apply() {
  const ff = formFactor();
  const land = innerWidth > innerHeight;
  const de = document.documentElement;
  de.classList.toggle('ff-phone', ff === 'phone');
  de.classList.toggle('ff-desk', ff === 'desk');
  de.classList.toggle('ff-land', ff === 'phone' && land);
  const z = ff === 'desk' ? (innerWidth >= 2400 && innerHeight >= 1300 ? 1.5 : innerWidth >= 1800 && innerHeight >= 980 ? 1.2 : 1) : 1;
  de.style.setProperty('--z', String(z));
  if (ff !== current) {
    const was = current;
    current = ff;
    if (was) listeners.forEach((f) => { try { f(ff); } catch { /* listener failed */ } });
  }
}

if (typeof document !== 'undefined') {
  apply();
  addEventListener('resize', apply, { passive: true });
  addEventListener('orientationchange', () => setTimeout(apply, 120));
  coarse?.addEventListener?.('change', apply);
}
