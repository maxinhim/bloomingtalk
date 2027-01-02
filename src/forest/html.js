import { Color } from 'three';
import { coin as coinUrl } from './files.js';

// ── 화면 조각 ──
export const svg = (p, w = 22, s = 2.4) =>
  `<svg viewBox="0 0 24 24" width="${w}" fill="none" stroke="currentColor" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
export const PENCIL = '<path d="M15 5l4 4L8.500 19.500l-5 1 1-5z"/>';
export const HEART = '<path d="M12 20C6 15.500 3.500 12.500 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 3.500-2.500 6.500-8.500 11z"/>';
export const FIND = '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L20 20"/>';
export const NEXTI = '<path d="M9.500 5.500l6.500 6.500-6.500 6.500"/>';
export const coin = `<img src="${coinUrl}" alt="달란트">`;
export const CROSS = '<path d="M6 6l12 12M18 6L6 18"/>';
export const X = `<button class="x" data-a="close" aria-label="닫기">${svg(CROSS, 22, 2.6)}</button>`;
export const btn = (t, a, v = '', c = '', n) => `<button class="btn ${c}" data-a="${a}" data-v="${v}">${t}${n ? ` ${coin}${n}` : ''}</button>`;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 말은 낱말씩 나타난다. 글은 처음부터 다 들어 있어서 기다리지 않아도 단추를 누를 수 있다
export const words = (t) => t.split(' ').map((w, i) => `<span style="--n:${i}">${w}</span>`).join(' ');
export const soft = (c, k) => '#' + new Color(c).lerp(new Color('#ffffff'), k).getHexString();
export const hearts = (n) =>
  `<span class="hearts" role="img" aria-label="마음 ${n}/5">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
export const BACK = '<path d="M15 5l-7 7 7 7"/>';
