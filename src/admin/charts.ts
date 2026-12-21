/** กราฟ SVG แบบไม่ใช้ไลบรารี: เส้น คอลัมน์ แท่งแนวนอน และ heatmap พร้อม tooltip */
const NS = 'http://www.w3.org/2000/svg';
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const fmt = (n: number) => n.toLocaleString('th-TH');

function svg(tag: string, attrs: Record<string, string | number> = {}, parent?: Element) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

/* ---------- tooltip ---------- */
let tip: HTMLDivElement | null = null;
export function showTip(html: string, x: number, y: number) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.innerHTML = html;
  tip.style.display = 'block';
  const w = tip.offsetWidth, h = tip.offsetHeight;
  const left = Math.min(window.innerWidth - w - 8, Math.max(8, x + 14));
  const top = y - h - 12 < 8 ? y + 16 : y - h - 12;
  tip.style.left = `${left + window.scrollX}px`;
  tip.style.top = `${top + window.scrollY}px`;
}
export function hideTip() { if (tip) tip.style.display = 'none'; }

/** ค่าสูงสุดบนแกนแบบตัวเลขกลม ๆ */
export function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
const shortDate = (d: string) => { const [, m, dd] = d.split('-'); return `${Number(dd)}/${Number(m)}`; };
export const thaiDate = (d: string) => new Date(`${d}T00:00:00+07:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Asia/Bangkok' });

/** ใช้ความกว้างจริงของกล่อง ตัวหนังสือในกราฟจึงขนาดเท่ากันทุกหน้าจอ */
const widthOf = (host: HTMLElement) => Math.max(320, Math.round(host.clientWidth || 760));

export interface Series { name: string; color: string; values: number[] }

/** กราฟเส้นรายวัน หลายชุดข้อมูล (แกนเดียว) + เส้นกำกับแนวตั้งและ tooltip */
export function lineChart(host: HTMLElement, dates: string[], series: Series[], unit = 'คน') {
  host.innerHTML = '';
  const W = widthOf(host), H = 260, L = 44, R = 70, T = 14, B = 30;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const n = dates.length;
  const x = (i: number) => L + (n <= 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img', 'aria-label': series.map((s) => s.name).join(' และ ') + 'รายวัน' });
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: k ? 'grid' : 'axis' }, root);
    svg('text', { x: L - 8, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' }, root).textContent = fmt(Math.round(v));
  }
  const step = Math.max(1, Math.ceil(n / Math.max(3, Math.floor((W - L - R) / 70))));
  dates.forEach((d, i) => { if ((i % step === 0 && n - 1 - i >= step) || i === n - 1) svg('text', { x: x(i), y: H - 8, class: 'tick', 'text-anchor': 'middle' }, root).textContent = shortDate(d); });
  const ends: { y: number; s: Series }[] = [];
  for (const s of series) {
    const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    svg('polyline', { points: pts, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, root);
    if (n <= 1) svg('circle', { cx: x(0), cy: y(s.values[0] ?? 0), r: 4, fill: s.color }, root);
    ends.push({ y: y(s.values[n - 1] ?? 0), s });
  }
  // ป้ายชื่อท้ายเส้น (เลื่อนไม่ให้ทับกัน)
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  for (const e of ends) svg('text', { x: W - R + 8, y: e.y + 4, class: 'end-label' }, root).textContent = e.s.name;
  const cross = svg('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' }, root);
  const dots = series.map((s) => svg('circle', { r: 4.5, fill: s.color, class: 'dot', visibility: 'hidden' }, root));
  const hit = svg('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' }, root);
  const move = (ev: PointerEvent) => {
    const box = root.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))));
    cross.setAttribute('x1', String(x(i))); cross.setAttribute('x2', String(x(i))); cross.setAttribute('visibility', 'visible');
    series.forEach((s, k) => { dots[k].setAttribute('cx', String(x(i))); dots[k].setAttribute('cy', String(y(s.values[i] ?? 0))); dots[k].setAttribute('visibility', 'visible'); });
    showTip(`<b>${esc(thaiDate(dates[i]))}</b>${series.map((s) => `<div><i style="background:${s.color}"></i>${esc(s.name)} <b>${fmt(s.values[i] ?? 0)}</b> ${unit}</div>`).join('')}`, ev.clientX, ev.clientY);
  };
  hit.addEventListener('pointermove', move as EventListener);
  hit.addEventListener('pointerdown', move as EventListener);
  hit.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); hideTip(); });
  host.appendChild(root);
}

/** กราฟคอลัมน์ชุดเดียว (เช่น นาทีที่เล่นต่อวัน หรือรายชั่วโมง) */
export function columnChart(host: HTMLElement, labels: string[], values: number[], color: string, tipFor: (i: number) => string, opts: { labelEvery?: number } = {}) {
  host.innerHTML = '';
  const W = widthOf(host), H = 220, L = 44, R = 12, T = 12, B = 28;
  const max = niceMax(Math.max(1, ...values));
  const n = values.length;
  const bw = (W - L - R) / n;
  const gap = Math.min(2 + bw * 0.18, 8);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img' });
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: k ? 'grid' : 'axis' }, root);
    svg('text', { x: L - 8, y: y(v) + 4, class: 'tick', 'text-anchor': 'end' }, root).textContent = fmt(Math.round(v));
  }
  const every = opts.labelEvery ?? Math.max(1, Math.ceil(n / Math.max(3, Math.floor((W - L - R) / 48))));
  values.forEach((v, i) => {
    const x0 = L + i * bw + gap / 2, w = Math.max(1, bw - gap), top = y(v), h = H - B - top;
    if (v > 0) {
      const r = Math.min(4, w / 2, h);
      svg('path', { d: `M${x0},${H - B}V${top + r}q0,-${r} ${r},-${r}h${w - 2 * r}q${r},0 ${r},${r}V${H - B}Z`, fill: color, class: 'bar' }, root);
    }
    if ((i % every === 0 && n - 1 - i >= every) || i === n - 1) svg('text', { x: x0 + w / 2, y: H - 8, class: 'tick', 'text-anchor': 'middle' }, root).textContent = labels[i];
    const hit = svg('rect', { x: L + i * bw, y: T, width: bw, height: H - T - B, fill: 'transparent' }, root);
    hit.addEventListener('pointermove', ((ev: PointerEvent) => showTip(tipFor(i), ev.clientX, ev.clientY)) as EventListener);
    hit.addEventListener('pointerleave', hideTip);
  });
  host.appendChild(root);
}

export interface BarRow { label: string; value: number; note?: string; tip?: string; sub?: boolean }
/** แท่งแนวนอนแบบรายการ (HTML) ป้ายชื่อซ้าย ค่าขวา */
export function barList(host: HTMLElement, rows: BarRow[], color: string, opts: { max?: number; unit?: string } = {}) {
  const max = opts.max ?? Math.max(1, ...rows.map((r) => r.value));
  host.innerHTML = '';
  const list = document.createElement('div');
  list.className = 'barlist';
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = `bl-row${r.sub ? ' sub' : ''}`;
    const pct = max ? (r.value / max) * 100 : 0;
    row.innerHTML = `<span class="bl-label">${esc(r.label)}</span><span class="bl-track"><i style="width:${pct.toFixed(1)}%;background:${color}"></i></span><span class="bl-val"><b>${fmt(r.value)}</b>${opts.unit ? ` ${opts.unit}` : ''}${r.note ? ` <small>${esc(r.note)}</small>` : ''}</span>`;
    if (r.tip) {
      row.addEventListener('pointermove', (ev) => showTip(r.tip!, ev.clientX, ev.clientY));
      row.addEventListener('pointerleave', hideTip);
    }
    list.appendChild(row);
  }
  host.appendChild(list);
}

export const WEEKDAYS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
const WEEKDAYS_FULL = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];
/** heatmap วันในสัปดาห์ x ชั่วโมง (สีฟ้าเข้ม = มาก) */
export function heatmap(host: HTMLElement, m: number[][], ramp: string[]) {
  host.innerHTML = '';
  const max = Math.max(1, ...m.flat());
  const W = widthOf(host), L = 36, T = 6, cw = (W - L - 4) / 24, ch = Math.min(30, Math.max(18, cw * 0.8)), H = T + ch * 7 + 24;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img', 'aria-label': 'จำนวนรอบการเล่นตามวันและชั่วโมง' });
  m.forEach((row, d) => {
    svg('text', { x: L - 6, y: T + d * ch + ch / 2 + 4, class: 'tick', 'text-anchor': 'end' }, root).textContent = WEEKDAYS[d];
    row.forEach((v, h) => {
      const k = v ? Math.min(ramp.length - 1, 1 + Math.floor((v / max) * (ramp.length - 1) - 1e-9)) : 0;
      const c = svg('rect', { x: L + h * cw + 1, y: T + d * ch + 1, width: cw - 2, height: ch - 2, rx: 3, fill: v ? ramp[k] : 'var(--cell-empty)' }, root);
      c.addEventListener('pointermove', ((ev: PointerEvent) => showTip(`<b>วัน${WEEKDAYS_FULL[d]} ${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59</b><div>เริ่มเล่น <b>${fmt(v)}</b> รอบ</div>`, ev.clientX, ev.clientY)) as EventListener);
      c.addEventListener('pointerleave', hideTip);
    });
  });
  for (let h = 0; h < 24; h += 3) svg('text', { x: L + h * cw + cw / 2, y: H - 6, class: 'tick', 'text-anchor': 'middle' }, root).textContent = `${String(h).padStart(2, '0')}:00`;
  host.appendChild(root);
  const lg = document.createElement('div');
  lg.className = 'viz-ramp';
  lg.innerHTML = `<span>น้อย</span>${ramp.slice(1).map((c) => `<i style="background:${c}"></i>`).join('')}<span>มาก (${fmt(max)} รอบ)</span>`;
  host.appendChild(lg);
}
