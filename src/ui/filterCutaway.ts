import { assetUrl } from '../assets/GLBAssets';
import { THAI_FONT } from '../world/Props';

/**
 * ภาพตัดขวางถังกรอง (ภาพสีน้ำจาก Nano Banana 3, 4:3) + ป้ายชื่อแต่ละชั้นภาษาไทย
 * ภาพไม่มีตัวอักษร (ตาม Art Bible) ป้ายวาดด้วย Canvas ฟอนต์ของเกม จึงแก้คำได้ในโค้ด
 * ใช้ทั้งป้ายนิทรรศการในฉาก Zone C (texture) และหน้าต่างความรู้ (รูปภาพ)
 */
export const FILTER_CUTAWAY_ART = 'assets/ui/minigames/filter_cutaway.webp';

/** ชั้นในภาพ: y = จุดที่เส้นชี้แตะ (% ของความสูงภาพ), x = % ของความกว้าง, ly = ตำแหน่งป้ายฝั่งขวา */
export const FILTER_LAYERS = [
  { name: 'น้ำจากถังตกตะกอน', desc: 'ยังมีอนุภาคเล็ก ๆ ปนอยู่', x: 47, y: 25, ly: 14.5, color: '#5fa8d3' },
  { name: 'แอนทราไซต์', desc: 'เม็ดใหญ่ น้ำหนักเบา ดักอนุภาคใหญ่', x: 50, y: 43, ly: 29.5, color: '#37474f' },
  { name: 'ทรายกรอง', desc: 'เม็ดเล็ก หนักกว่า ดักอนุภาคละเอียด', x: 50, y: 57.5, ly: 44.5, color: '#d9a85b' },
  { name: 'กรวดรองรับ', desc: 'รองรับทราย ไม่ให้หลุดลงท่อ', x: 50, y: 70, ly: 59.5, color: '#8d8d8d' },
  { name: 'ท่อรวบรวมน้ำ (Underdrain)', desc: 'รวบรวมน้ำที่กรองแล้วออกไป', x: 47, y: 84, ly: 74, color: '#2f6fb5' },
] as const;

let artPromise: Promise<HTMLImageElement | null> | null = null;
function loadArt() {
  artPromise ??= new Promise((res) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = assetUrl(FILTER_CUTAWAY_ART);
  });
  return artPromise;
}

/** วาดภาพตัดขวาง + ป้ายลงบน canvas (ขนาด 4:3) คืน false ถ้าโหลดภาพไม่ได้ */
export async function drawFilterCutaway(cv: HTMLCanvasElement, opts: { title?: string } = {}): Promise<boolean> {
  const img = await loadArt();
  if (!img) return false;
  try { await document.fonts?.load(`700 40px ${THAI_FONT}`, 'ทรายกรอง'); } catch { /* ใช้ฟอนต์สำรอง */ }
  const W = cv.width, H = cv.height;
  const g = cv.getContext('2d')!;
  g.drawImage(img, 0, 0, W, H);
  const u = W / 1600;
  if (opts.title) {
    g.font = `700 ${52 * u}px ${THAI_FONT}`; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#1b2747'; g.fillText(opts.title, W * 0.965, H * 0.085);
    g.font = `500 ${28 * u}px ${THAI_FONT}`; g.fillStyle = '#5d4a36';
    g.fillText('น้ำไหลจากบนลงล่าง ผ่านชั้นกรองทีละชั้น', W * 0.965, H * 0.085 + 40 * u);
  }
  const bx = W * 0.625, bw = W * 0.345, bh = 104 * u;
  FILTER_LAYERS.forEach((L, i) => {
    const px = (L.x / 100) * W, py = (L.y / 100) * H;
    const by = (L.ly / 100) * H, cy = by + bh / 2;
    // เส้นชี้จากชั้นไปที่ป้าย
    g.strokeStyle = '#1b2747'; g.lineWidth = 3.2 * u; g.lineCap = 'round';
    g.beginPath(); g.moveTo(px, py); g.lineTo(W * 0.575, py); g.lineTo(bx - 6 * u, cy); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, 11 * u, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#1b2747'; g.beginPath(); g.arc(px, py, 4.5 * u, 0, Math.PI * 2); g.fill();
    // กล่องป้าย
    g.save();
    g.shadowColor = 'rgba(60,40,20,.22)'; g.shadowBlur = 10 * u; g.shadowOffsetY = 3 * u;
    g.fillStyle = 'rgba(255,252,243,.97)';
    g.beginPath(); g.roundRect(bx, by, bw, bh, 18 * u); g.fill();
    g.restore();
    g.fillStyle = L.color; g.beginPath(); g.roundRect(bx, by, 16 * u, bh, [18 * u, 0, 0, 18 * u]); g.fill();
    g.strokeStyle = 'rgba(122,90,58,.35)'; g.lineWidth = 2 * u; g.beginPath(); g.roundRect(bx, by, bw, bh, 18 * u); g.stroke();
    // หมายเลขชั้น
    const nx = bx + 52 * u;
    g.fillStyle = L.color; g.beginPath(); g.arc(nx, cy, 24 * u, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = `700 ${28 * u}px ${THAI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), nx, cy + 1 * u);
    g.textAlign = 'left';
    g.fillStyle = '#1b2747'; g.font = `700 ${34 * u}px ${THAI_FONT}`;
    g.fillText(L.name, bx + 88 * u, by + 36 * u, bw - 100 * u);
    g.fillStyle = '#5d4a36'; g.font = `500 ${24 * u}px ${THAI_FONT}`;
    g.fillText(L.desc, bx + 88 * u, by + 74 * u, bw - 100 * u);
  });
  // น้ำที่กรองแล้วไหลออกทางท่อขวาล่าง
  const tx = W * 0.79, ty = H * 0.955;
  g.font = `700 ${28 * u}px ${THAI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tw = g.measureText('น้ำที่กรองแล้ว ➜ ฆ่าเชื้อ').width + 36 * u;
  g.fillStyle = '#2f6fb5'; g.beginPath(); g.roundRect(tx - tw / 2, ty - 24 * u, tw, 48 * u, 24 * u); g.fill();
  g.fillStyle = '#fff'; g.fillText('น้ำที่กรองแล้ว ➜ ฆ่าเชื้อ', tx, ty + 1 * u);
  return true;
}

let urlPromise: Promise<string | null> | null = null;
let readyUrl: string | null = null;
/** ภาพตัดขวางพร้อมป้าย เป็น data URL (สร้างครั้งเดียว) */
export function filterCutawayUrl(): Promise<string | null> {
  urlPromise ??= (async () => {
    const cv = document.createElement('canvas');
    cv.width = 1600; cv.height = 1200;
    readyUrl = (await drawFilterCutaway(cv)) ? cv.toDataURL('image/webp', 0.86) : null;
    return readyUrl;
  })();
  return urlPromise;
}

/** HTML ของภาพสำหรับหน้าต่างความรู้: ใช้ภาพพร้อมป้ายถ้าพร้อมแล้ว ไม่งั้นแสดงภาพก่อนแล้วแทนที่เมื่อเสร็จ */
export function filterCutawayFigure(caption = 'ภาพตัดขวางถังกรอง: น้ำไหลจากบนลงล่างผ่านชั้นกรองทีละชั้น (ภาพประกอบ)'): string {
  const id = `fc-${Math.random().toString(36).slice(2, 8)}`;
  if (!readyUrl) void filterCutawayUrl().then((u) => { const im = document.getElementById(id) as HTMLImageElement | null; if (u && im) im.src = u; });
  return `<figure class="fc-fig"><img id="${id}" src="${readyUrl ?? assetUrl(FILTER_CUTAWAY_ART)}" alt="ภาพตัดขวางถังกรอง ชั้นบนเป็นน้ำ ถัดลงมาเป็นแอนทราไซต์ ทรายกรอง กรวดรองรับ และท่อรวบรวมน้ำที่ก้นถัง"><figcaption>${caption}</figcaption></figure>`;
}
