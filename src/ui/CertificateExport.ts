/**
 * สร้างไฟล์ PDF ของใบประกาศในเครื่องผู้เล่น (ไม่ใช้หน้าต่างพิมพ์ของเบราว์เซอร์)
 *
 * ทำไมต้องมี: iPhone/iPad ที่เปิดเกมจากไอคอนบนหน้าโฮม (Add to Home Screen) กด window.print() แล้วไม่มีอะไรเกิดขึ้น
 * จึงวาดใบประกาศลง canvas ตามตำแหน่งจริงบนจอ แปลงเป็น JPEG แล้วห่อเป็น PDF หน้าเดียวขนาด A4 แนวนอน
 * แล้วเปิดเมนูแชร์ (บันทึกลงไฟล์ / พิมพ์ / ส่ง LINE ได้) หรือดาวน์โหลดบนคอมพิวเตอร์
 *
 * ทุกขั้นตอนทำงานแบบ synchronous เพื่อให้เรียก navigator.share ได้ทันทีในจังหวะที่ผู้เล่นแตะปุ่ม (iOS บังคับ)
 * ฟอนต์ต้องโหลดไว้ก่อนด้วย preloadCertificateFonts()
 */

const PAGE_W = 1123, PAGE_H = 794; // ขนาดใบประกาศบนจอ (px) = A4 แนวนอนที่ 96 dpi
const A4_W = 841.89, A4_H = 595.28; // หน่วย pt ของ PDF

/** โหลดฟอนต์ที่ใบประกาศใช้ไว้ก่อน เพื่อให้วาดลง canvas ได้ทันทีตอนกดปุ่ม */
export function preloadCertificateFonts() {
  const fonts = ['400 17px "Noto Sans Thai"', '500 17px "Noto Sans Thai"', '700 17px "Noto Sans Thai"', '800 44px "Noto Serif Thai"'];
  return Promise.all(fonts.map((f) => document.fonts?.load(f, 'ใบประกาศ MWA 0'))).catch(() => undefined);
}

const transparent = (c: string) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** วาดข้อความ 1 บรรทัดให้ตรงกับตำแหน่งใน DOM (กึ่งกลางแนวตั้งของกล่องตามแบบ CSS) */
function drawText(ctx: CanvasRenderingContext2D, text: string, cs: CSSStyleDeclaration, box: { x: number; y: number; w: number; h: number }, padBottom = 0) {
  if (!text.trim()) return;
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle = cs.color;
  const m = ctx.measureText(text);
  const asc = m.fontBoundingBoxAscent ?? parseFloat(cs.fontSize) * 0.9;
  const desc = m.fontBoundingBoxDescent ?? parseFloat(cs.fontSize) * 0.3;
  const h = box.h - padBottom;
  const baseline = box.y + (h - (asc + desc)) / 2 + asc;
  const align = cs.textAlign;
  ctx.textBaseline = 'alphabetic';
  if (align === 'left' || align === 'start') { ctx.textAlign = 'left'; ctx.fillText(text, box.x, baseline); }
  else if (align === 'right' || align === 'end') { ctx.textAlign = 'right'; ctx.fillText(text, box.x + box.w, baseline); }
  else { ctx.textAlign = 'center'; ctx.fillText(text, box.x + box.w / 2, baseline); }
}

/** แยกข้อความเป็นบรรทัดตามที่เบราว์เซอร์ตัดจริงบนจอ (เช่น ชื่อตำแหน่งภาษาอังกฤษที่ยาว) */
function textLines(e: Element): { text: string; top: number; height: number }[] {
  const node = e.firstChild;
  if (!(node instanceof Text)) return [];
  const lines: { text: string; top: number; height: number }[] = [];
  const range = document.createRange();
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i); range.setEnd(node, i + 1);
    const r = range.getBoundingClientRect();
    const last = lines.at(-1);
    if (!r.height || (last && Math.abs(r.top - last.top) < r.height / 2)) { if (last) last.text += node.data[i]; continue; }
    lines.push({ text: node.data[i], top: r.top, height: r.height });
  }
  return lines.map((l) => ({ ...l, text: l.text.trim() }));
}

function strokeSide(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, width: number, style: string, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (style === 'dotted') { ctx.setLineDash([width, width * 1.6]); ctx.lineCap = 'round'; }
  else if (style === 'dashed') ctx.setLineDash([width * 3, width * 2]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/** พื้นหลัง กรอบ และเส้นของกล่องหนึ่งกล่อง */
function drawBox(ctx: CanvasRenderingContext2D, cs: CSSStyleDeclaration, b: { x: number; y: number; w: number; h: number }) {
  const radius = parseFloat(cs.borderTopLeftRadius) || 0;
  if (!transparent(cs.backgroundColor)) {
    ctx.fillStyle = cs.backgroundColor;
    roundRect(ctx, b.x, b.y, b.w, b.h, radius);
    ctx.fill();
  }
  const side = (s: 'Top' | 'Right' | 'Bottom' | 'Left') => ({
    w: parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) || 0,
    style: cs.getPropertyValue(`border-${s.toLowerCase()}-style`),
    color: cs.getPropertyValue(`border-${s.toLowerCase()}-color`),
  });
  const t = side('Top'), r = side('Right'), bo = side('Bottom'), l = side('Left');
  const on = (s: { w: number; style: string }) => s.w > 0 && s.style !== 'none' && s.style !== 'hidden';
  if (on(t) && on(r) && on(bo) && on(l) && t.w === bo.w && radius > 0) {
    // กรอบรอบด้าน (กรอบใบประกาศ)
    ctx.save();
    ctx.strokeStyle = t.color;
    ctx.lineWidth = t.w;
    roundRect(ctx, b.x + t.w / 2, b.y + t.w / 2, b.w - t.w, b.h - t.w, Math.max(0, radius - t.w / 2));
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (on(t)) strokeSide(ctx, b.x, b.y + t.w / 2, b.x + b.w, b.y + t.w / 2, t.w, t.style, t.color);
  if (on(bo)) strokeSide(ctx, b.x, b.y + b.h - bo.w / 2, b.x + b.w, b.y + b.h - bo.w / 2, bo.w, bo.style, bo.color);
}

function drawImageFit(ctx: CanvasRenderingContext2D, img: HTMLImageElement, b: { x: number; y: number; w: number; h: number }, mode: 'contain' | 'cover') {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (!iw || !ih) return;
  const s = mode === 'contain' ? Math.min(b.w / iw, b.h / ih) : Math.max(b.w / iw, b.h / ih);
  const w = iw * s, h = ih * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.drawImage(img, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h);
  ctx.restore();
}

/**
 * วาดใบประกาศที่แสดงอยู่บนจอ (element .cert-page) ลง canvas
 * อ่านตำแหน่งและสไตล์จาก DOM จริง จึงตรงกับที่เห็นและรองรับการแก้ certificate.json โดยไม่ต้องแก้โค้ดนี้
 */
export function renderCertificateCanvas(page: HTMLElement, bgImage?: HTMLImageElement | null, scale = 2) {
  const cv = document.createElement('canvas');
  cv.width = PAGE_W * scale;
  cv.height = PAGE_H * scale;
  const ctx = cv.getContext('2d')!;
  ctx.scale(scale, scale);
  const pr = page.getBoundingClientRect();
  const k = pr.width / PAGE_W || 1; // ใบประกาศบนจอถูกย่อด้วย transform
  const boxOf = (e: Element) => {
    const r = e.getBoundingClientRect();
    return { x: (r.left - pr.left) / k, y: (r.top - pr.top) / k, w: r.width / k, h: r.height / k };
  };

  // พื้นหลัง
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  if (bgImage) drawImageFit(ctx, bgImage, { x: 0, y: 0, w: PAGE_W, h: PAGE_H }, 'cover');
  const waves = page.querySelector('svg.cert-waves');
  if (waves) {
    for (const p of waves.querySelectorAll('path')) {
      ctx.globalAlpha = parseFloat(p.getAttribute('opacity') ?? '1');
      ctx.fillStyle = p.getAttribute('fill') ?? '#000';
      ctx.fill(new Path2D(p.getAttribute('d') ?? ''));
    }
    ctx.globalAlpha = 1;
  }
  // กรอบนอก + เส้นทองด้านใน (::after)
  const frame = page.querySelector('.cert-frame');
  if (frame) {
    const fb = boxOf(frame);
    drawBox(ctx, getComputedStyle(frame), fb);
    const af = getComputedStyle(frame, '::after');
    if (af.content && af.content !== 'none') {
      const inset = parseFloat(af.top) || 0;
      const bw = parseFloat(getComputedStyle(frame).borderTopWidth) || 0;
      drawBox(ctx, af, { x: fb.x + bw + inset, y: fb.y + bw + inset, w: fb.w - 2 * (bw + inset), h: fb.h - 2 * (bw + inset) });
    }
  }

  // เนื้อหา: กล่อง เส้น รูป และข้อความ ตามลำดับใน DOM
  const content = page.querySelector('.cert-content');
  if (content) {
    for (const e of content.querySelectorAll<HTMLElement>('*')) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const b = boxOf(e);
      drawBox(ctx, cs, b);
      if (e instanceof HTMLImageElement) { drawImageFit(ctx, e, b, 'contain'); continue; }
      if (e instanceof HTMLInputElement) {
        drawText(ctx, e.value.trim(), cs, { x: b.x, y: b.y, w: b.w, h: b.h }, parseFloat(cs.paddingBottom) || 0);
        continue;
      }
      const leaf = e.children.length === 0;
      if (!leaf) continue;
      const lines = textLines(e);
      if (lines.length < 2) drawText(ctx, e.textContent ?? '', cs, b, parseFloat(cs.paddingBottom) - parseFloat(cs.paddingTop) || 0);
      else for (const l of lines) drawText(ctx, l.text, cs, { x: b.x, y: (l.top - pr.top) / k, w: b.w, h: l.height / k });
    }
  }
  return cv;
}

const enc = new TextEncoder();

/** ห่อภาพ JPEG เป็น PDF 1 หน้า A4 แนวนอน (ภาพเต็มหน้า) */
export function jpegToPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (p: Uint8Array | string) => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
  const obj = (n: number, body: () => void) => { offsets[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  const content = `q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`;
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push('\nendstream');
  });
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** สร้างไฟล์ PDF ของใบประกาศจากที่แสดงบนจอ (synchronous) */
export function certificatePdfFile(page: HTMLElement, bgImage?: HTMLImageElement | null) {
  const cv = renderCertificateCanvas(page, bgImage);
  // toDataURL ทำงานทันที (toBlob รอช่วงว่างก่อน ทำให้หลุดจังหวะแตะปุ่มที่ iOS ต้องใช้ในการเปิดเมนูแชร์)
  const jpeg = Uint8Array.from(atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), (c) => c.charCodeAt(0));
  const pdf = jpegToPdf(jpeg, cv.width, cv.height);
  return new File([pdf], 'MWA-Water-Guardian-Certificate.pdf', { type: 'application/pdf' });
}

/** เปิดจากไอคอนบนหน้าโฮม (หน้าต่างพิมพ์ใช้ไม่ได้บน iOS) */
export const isStandaloneApp = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;

const isTouchDevice = () => matchMedia('(pointer: coarse)').matches;
const canShareFile = (f: File) => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };

/**
 * บันทึกใบประกาศเป็น PDF: มือถือ/แท็บเล็ตเปิดเมนูแชร์ (เลือก "บันทึกไปยังไฟล์" หรือพิมพ์ได้)
 * คอมพิวเตอร์ดาวน์โหลดไฟล์ทันที คืนข้อความบอกผลให้ผู้เล่น
 */
export async function saveCertificatePdf(page: HTMLElement, bgImage?: HTMLImageElement | null): Promise<string> {
  const file = certificatePdfFile(page, bgImage);
  if (isTouchDevice() && canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title: 'ใบประกาศ Water Guardian' });
      return '';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return '';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return '✅ ดาวน์โหลดไฟล์ PDF แล้ว';
}
