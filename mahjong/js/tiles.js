const INK = '#2b2a4c';
const RED = '#d62839';
const GRN = '#18885a';
const BLU = '#1f5fae';
const CJK = "'Noto Serif SC','Songti SC','STSong','SimSun','Noto Sans SC','PingFang SC','Microsoft YaHei',serif";
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

const txt = (x, y, s, size, fill, extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="${CJK}" font-weight="900" font-size="${size}" fill="${fill}" ${extra}>${s}</text>`;
const idx = (n, fill) => `<text x="7" y="10" font-family="'Baloo 2',Nunito,sans-serif" font-weight="800" font-size="11" fill="${fill}" opacity=".85">${n}</text>`;

function dot(x, y, r, c) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="#fffdf6"/><circle cx="${x}" cy="${y}" r="${r * 0.34}" fill="${c}"/>`;
}

const DOTS = {
  1: () => `<circle cx="30" cy="42" r="21" fill="${GRN}" stroke="${INK}" stroke-width="1.5"/><circle cx="30" cy="42" r="16" fill="#fffdf6"/><circle cx="30" cy="42" r="12.5" fill="${BLU}"/><circle cx="30" cy="42" r="8" fill="#fffdf6"/><circle cx="30" cy="42" r="5" fill="${RED}"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i * Math.PI / 4; return `<circle cx="${(30 + Math.cos(a) * 14.2).toFixed(1)}" cy="${(42 + Math.sin(a) * 14.2).toFixed(1)}" r="1.6" fill="${RED}"/>`; }).join('')}`,
  2: () => dot(30, 26, 10, GRN) + dot(30, 58, 10, BLU),
  3: () => dot(16, 20, 8.5, BLU) + dot(30, 41, 8.5, RED) + dot(44, 62, 8.5, GRN),
  4: () => dot(18, 26, 9, BLU) + dot(42, 26, 9, GRN) + dot(18, 58, 9, GRN) + dot(42, 58, 9, BLU),
  5: () => dot(17, 22, 8, BLU) + dot(43, 22, 8, GRN) + dot(30, 42, 8, RED) + dot(17, 62, 8, GRN) + dot(43, 62, 8, BLU),
  6: () => dot(19, 20, 8, GRN) + dot(41, 20, 8, GRN) + [46, 66].map((y) => dot(19, y, 8, RED) + dot(41, y, 8, RED)).join(''),
  7: () => dot(14, 14, 6.5, GRN) + dot(30, 22, 6.5, GRN) + dot(46, 30, 6.5, GRN) + dot(19, 50, 7, RED) + dot(41, 50, 7, RED) + dot(19, 67, 7, RED) + dot(41, 67, 7, RED),
  8: () => [15, 32, 49, 66].map((y) => dot(19, y, 7, BLU) + dot(41, y, 7, BLU)).join(''),
  9: () => [18, 41, 64].map((y, i) => [12, 30, 48].map((x) => dot(x, y, 7, [BLU, RED, GRN][i])).join('')).join(''),
};

function stick(x, y, c = GRN, h = 20) {
  return `<rect x="${x - 3.6}" y="${y - h / 2}" width="7.2" height="${h}" rx="3.4" fill="${c}" stroke="${INK}" stroke-width="1.2"/><path d="M${x - 3.6} ${y}H${x + 3.6}" stroke="${INK}" stroke-width="1.2"/><path d="M${x} ${y - h / 2 + 2.5}V${y - 2}M${x} ${y + 2}V${y + h / 2 - 2.5}" stroke="#fffdf6" stroke-width="1.3" opacity=".75"/>`;
}

const BAM = {
  1: () => `<path d="M14 54Q20 30 38 30Q50 30 50 42Q50 56 34 60Z" fill="${GRN}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M24 50Q30 38 42 40" fill="none" stroke="#fffdf6" stroke-width="2" stroke-linecap="round"/>
    <circle cx="44" cy="25" r="8" fill="${RED}" stroke="${INK}" stroke-width="1.6"/><circle cx="46" cy="23.5" r="1.8" fill="${INK}"/>
    <path d="M51 25L57 27L51 29Z" fill="#ffd166" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M14 54L6 66M18 57L12 70M23 59L20 72" stroke="${RED}" stroke-width="3" stroke-linecap="round"/>
    <path d="M32 60V70M38 59V70" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
  2: () => stick(30, 25, GRN, 24) + stick(30, 59, BLU, 24),
  3: () => stick(30, 24, BLU, 24) + stick(19, 59, GRN, 24) + stick(41, 59, GRN, 24),
  4: () => stick(19, 25, GRN, 24) + stick(41, 25, BLU, 24) + stick(19, 59, BLU, 24) + stick(41, 59, GRN, 24),
  5: () => stick(16, 25, GRN, 24) + stick(44, 25, BLU, 24) + stick(30, 42, RED, 24) + stick(16, 59, BLU, 24) + stick(44, 59, GRN, 24),
  6: () => [14, 30, 46].map((x) => stick(x, 25, GRN, 24) + stick(x, 59, BLU, 24)).join(''),
  7: () => stick(30, 16, RED, 18) + [14, 30, 46].map((x) => stick(x, 41, GRN, 18) + stick(x, 64, GRN, 18)).join(''),
  8: () => `${stick(12, 25, GRN, 24)}${stick(48, 25, GRN, 24)}${stick(12, 59, GRN, 24)}${stick(48, 59, GRN, 24)}<g transform="rotate(32 24 25)">${stick(24, 25, BLU, 22)}</g><g transform="rotate(-32 36 25)">${stick(36, 25, BLU, 22)}</g><g transform="rotate(-32 24 59)">${stick(24, 59, BLU, 22)}</g><g transform="rotate(32 36 59)">${stick(36, 59, BLU, 22)}</g>`,
  9: () => [17, 41, 65].map((y) => [14, 30, 46].map((x, i) => stick(x, y, i === 1 ? RED : GRN, 20)).join('')).join(''),
};

const WIND = ['東', '南', '西', '北'];
const DRAGON = [['中', RED], ['發', GRN]];
const FLOWERS = ['梅', '蘭', '菊', '竹'];
const SEASONS = ['春', '夏', '秋', '冬'];
const ANIMALS = ['貓', '鼠', '雞', '蜈'];

function blossom(x, y, c) {
  return `${[0, 1, 2, 3, 4].map((i) => { const a = i * Math.PI * 2 / 5 - Math.PI / 2; return `<circle cx="${(x + Math.cos(a) * 5).toFixed(1)}" cy="${(y + Math.sin(a) * 5).toFixed(1)}" r="4" fill="${c}" stroke="${INK}" stroke-width="1"/>`; }).join('')}<circle cx="${x}" cy="${y}" r="2.6" fill="#ffd166" stroke="${INK}" stroke-width="1"/>`;
}

const ANIMAL_ART = [
  () => `<path d="M17 56L19 44L25 50Q30 48 35 50L41 44L43 56Q44 66 30 67Q16 66 17 56Z" fill="#ff8c42" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/><circle cx="25" cy="57" r="1.8" fill="${INK}"/><circle cx="35" cy="57" r="1.8" fill="${INK}"/><path d="M28 61Q30 63 32 61" stroke="${INK}" stroke-width="1.3" fill="none"/><path d="M18 60H11M18 63H12M42 60H49M42 63H48" stroke="${INK}" stroke-width="1.1"/>`,
  () => `<circle cx="21" cy="48" r="6.5" fill="#c9c3d9" stroke="${INK}" stroke-width="1.4"/><circle cx="39" cy="48" r="6.5" fill="#c9c3d9" stroke="${INK}" stroke-width="1.4"/><ellipse cx="30" cy="58" rx="11" ry="9" fill="#b7b0cc" stroke="${INK}" stroke-width="1.5"/><circle cx="26" cy="57" r="1.6" fill="${INK}"/><circle cx="34" cy="57" r="1.6" fill="${INK}"/><circle cx="30" cy="62" r="2" fill="#ff5c8a"/><path d="M41 63Q50 66 50 72" stroke="${INK}" stroke-width="1.4" fill="none"/>`,
  () => `<path d="M24 46Q26 40 30 44Q32 38 36 43Q40 40 38 48" fill="${RED}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><ellipse cx="31" cy="57" rx="11" ry="10" fill="#ffd166" stroke="${INK}" stroke-width="1.5"/><circle cx="34" cy="53" r="1.6" fill="${INK}"/><path d="M41 55L47 57L41 59Z" fill="#ff8c42" stroke="${INK}" stroke-width="1.1"/><path d="M21 60Q14 54 16 66Q20 68 23 64" fill="${GRN}" stroke="${INK}" stroke-width="1.3"/>`,
  () => `<path d="M12 62Q20 50 30 58Q40 66 48 52" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M12 62Q20 50 30 58Q40 66 48 52" fill="none" stroke="#8e6cff" stroke-width="4.4" stroke-linecap="round"/>${[[16, 57], [22, 54], [28, 57], [34, 61], [40, 60], [45, 55]].map(([x, y]) => `<path d="M${x} ${y - 4}L${x - 2} ${y - 9}M${x} ${y + 4}L${x - 2} ${y + 9}" stroke="${INK}" stroke-width="1.2"/>`).join('')}<circle cx="49" cy="51" r="2" fill="${RED}"/>`,
];

const pips = (art) => `<g transform="translate(4.5 9) scale(.85)">${art}</g>`;

export function face(c) {
  if (c < 9) return `${txt(30, 25, NUM[c], 24, INK)}${txt(30, 58, '萬', 25, RED)}`;
  if (c < 18) return idx(c - 8, BLU) + pips(DOTS[c - 8]());
  if (c < 27) return idx(c - 17, GRN) + pips(BAM[c - 17]());
  if (c < 31) return txt(30, 42, WIND[c - 27], 36, INK);
  if (c < 33) return txt(30, 42, DRAGON[c - 31][0], 38, DRAGON[c - 31][1]);
  if (c === 33) return `<rect x="13" y="16" width="34" height="50" rx="3" fill="none" stroke="${BLU}" stroke-width="3.4"/><rect x="18.5" y="21.5" width="23" height="39" rx="2" fill="none" stroke="${BLU}" stroke-width="1.6"/>`;
  if (c < 38) return `${idx(c - 33, RED)}${txt(32, 30, FLOWERS[c - 34], 25, RED)}${blossom(30, 60, '#ff8fab')}`;
  if (c < 42) return `${idx(c - 37, BLU)}${txt(32, 30, SEASONS[c - 38], 25, BLU)}${blossom(30, 60, '#7fc8f8')}`;
  return `${txt(30, 24, ANIMALS[c - 42], 21, GRN)}${ANIMAL_ART[c - 42]()}`;
}

let mounted = false;
export function mountSprite() {
  if (mounted || typeof document === 'undefined') return;
  mounted = true;
  const syms = [];
  for (let c = 0; c < 46; c++) syms.push(`<symbol id="mj${c}" viewBox="0 0 60 84">${face(c)}</symbol>`);
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  box.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg">${syms.join('')}</svg>`;
  document.body.prepend(box);
}

export function tile(c, cls = '', attrs = '') {
  if (c == null || c < 0) return `<i class="mt back ${cls}" ${attrs}></i>`;
  return `<i class="mt ${cls}" data-c="${c}" ${attrs}><svg viewBox="0 0 60 84" aria-hidden="true"><use href="#mj${c}"/></svg></i>`;
}

export function setTiles(m, extra = '') {
  if (m.t === 'chow') return [m.tile, m.tile + 1, m.tile + 2].map((c) => tile(c, c === m.got ? `got ${extra}` : extra)).join('');
  if (m.t === 'kong' && m.concealed) return tile(-1, extra) + tile(m.tile, extra) + tile(m.tile, extra) + tile(-1, extra);
  const n = m.t === 'kong' ? 4 : 3;
  return Array.from({ length: n }, (_, i) => tile(m.tile, i === 1 && m.from != null ? `got ${extra}` : extra)).join('');
}
