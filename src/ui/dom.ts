export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
export function button(label: string, cls: string, onClick: () => void) {
  const b = el('button', `btn ${cls}`, label);
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return b;
}
export const uiRoot = () => document.getElementById('ui')!;
/** จอสัมผัสขนาดเล็ก (มือถือแนวนอน/แนวตั้ง) ใช้ย่อป้ายชื่อในฉาก 3D ให้ไม่บังวิว */
export const isCompactTouch = () => document.body.classList.contains('touch') && (window.innerHeight <= 520 || window.innerWidth <= 760);
export function escapeHtml(s: string) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!)); }

export const LOGO_SVG = `<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#81d4fa"/><stop offset="1" stop-color="#1565c0"/></linearGradient></defs><path d="M32 3C21 20 10 32 10 43a22 22 0 0 0 44 0C54 32 43 20 32 3z" fill="url(#lg)"/><path d="M14 46c6-4 12 4 18 0s12-4 18 0" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="24" cy="30" r="5" fill="#e1f5fe" opacity=".8"/><path d="M20 55l6-8 5 5 6-9 7 12" fill="#43a047"/></svg>`;
