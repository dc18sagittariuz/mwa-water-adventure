import { assetUrl } from '../assets/GLBAssets';
import { thaiDate } from './Certificate';
import { formatTime } from './CompletionScreen';
import { JP_FONTS } from '../world/Props';

export type ShareFormat = 'post' | 'story';
/** post = 4:5 (ฟีด Facebook/Instagram), story = 9:16 (สตอรี่/Reels/TikTok) */
export const SHARE_FORMATS: Record<ShareFormat, { label: string; w: number; h: number }> = {
  post: { label: '🖼️ โพสต์', w: 1080, h: 1350 },
  story: { label: '📱 สตอรี่', w: 1080, h: 1920 },
};

export interface ShareStats { quests: number; questTotal: number; score: number; badges: number; badgeTotal: number; playTime: number }
export interface ShareArt { background: HTMLImageElement | null; badge: HTMLImageElement | null; hero: HTMLCanvasElement | null }

export function loadImage(path: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = () => done(null);
    i.src = assetUrl(path);
  });
}

const FONT = `"Kanit", "Noto Sans Thai", ${JP_FONTS}, system-ui, sans-serif`;
const NAVY = '#0d3a6e';

/** ข้อความกึ่งกลาง ย่อขนาดอัตโนมัติถ้ายาวเกิน maxW และมีขอบขาวให้อ่านชัดบนภาพวาด */
function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, o: { weight?: number; color?: string; maxW?: number; halo?: number } = {}) {
  const { weight = 700, color = NAVY, maxW = 960, halo = 0 } = o;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `${weight} ${size}px ${FONT}`;
  const w = c.measureText(s).width;
  if (w > maxW) c.font = `${weight} ${Math.floor((size * maxW) / w)}px ${FONT}`;
  if (halo) { c.lineJoin = 'round'; c.lineWidth = halo; c.strokeStyle = 'rgba(255,255,255,.92)'; c.strokeText(s, x, y); }
  c.fillStyle = color;
  c.fillText(s, x, y);
}

/** วาดภาพแชร์ลง canvas (ชื่อผู้เล่นว่างได้) */
export function drawShareCard(cv: HTMLCanvasElement, format: ShareFormat, name: string, stats: ShareStats, art: ShareArt, date = new Date()) {
  const { w, h } = SHARE_FORMATS[format];
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  const story = format === 'story';

  if (art.background) {
    const b = art.background, k = Math.max(w / b.width, h / b.height) * (story ? 1.25 : 1);
    // ยึดขอบล่าง (ท่าน้ำที่ตัวละครยืน) ส่วนที่เกินตัดจากท้องฟ้า สตอรี่ขยายเพิ่มให้ท่าน้ำสูงถึงเท้าตัวละคร
    c.drawImage(b, (w - b.width * k) / 2, h - b.height * k, b.width * k, b.height * k);
  } else {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fd3f7'); g.addColorStop(0.6, '#fff1cf'); g.addColorStop(1, '#5bb7e8');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }
  const glow = c.createLinearGradient(0, 0, 0, h * 0.42);
  glow.addColorStop(0, 'rgba(255,255,255,.62)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = glow; c.fillRect(0, 0, w, h * 0.42);

  // หัวเรื่อง (สตอรี่เว้นขอบบน/ล่างไว้ให้ปุ่มของแอป)
  let y = story ? 250 : 92;
  text(c, 'MWA Water Adventure • ภารกิจพิทักษ์สายน้ำ', w / 2, y, 38, { weight: 500, halo: 8 });
  y += story ? 132 : 118;
  text(c, 'พิชิตครบทุกภารกิจ!', w / 2, y, 112, { color: '#0b5fa5', halo: 18 });
  y += 80;
  const label = name.trim();
  if (label) { y += 34; text(c, label, w / 2, y, 66, { color: '#a8480b', halo: 14, maxW: 900 }); y += 60; }
  text(c, 'ผู้พิทักษ์สายน้ำ (Water Guardian)', w / 2, y, 46, { weight: 500, halo: 10 });

  // แผงสถิติ
  const panelH = 178, panelY = h - (story ? 250 : 74) - panelH, px = 50, pw = w - px * 2;
  // ตัวละคร: เท้าอยู่เหนือแผงเล็กน้อย
  if (art.hero) {
    const top = y + 24, room = panelY - top - 6, k = Math.min(1, room / art.hero.height);
    c.drawImage(art.hero, (w - art.hero.width * k) / 2, panelY - 6 - art.hero.height * k, art.hero.width * k, art.hero.height * k);
  }
  if (art.badge) c.drawImage(art.badge, w - 236, panelY - 196, 190, 190);

  c.save();
  c.shadowColor = 'rgba(10,40,80,.35)'; c.shadowBlur = 26; c.shadowOffsetY = 8;
  c.fillStyle = 'rgba(255,255,255,.95)';
  c.beginPath(); c.roundRect(px, panelY, pw, panelH, 34); c.fill();
  c.restore();
  const cells: [string, string][] = [
    [`${stats.quests}/${stats.questTotal}`, 'ภารกิจ'],
    [stats.score.toLocaleString('en-US'), 'คะแนน'],
    [`${stats.badges}/${stats.badgeTotal}`, 'เหรียญรางวัล'],
    [formatTime(stats.playTime), 'เวลาเล่น'],
  ];
  const cw = pw / cells.length;
  cells.forEach(([v, l], i) => {
    const x = px + cw * (i + 0.5);
    text(c, v, x, panelY + 92, 54, { color: '#0b5fa5', maxW: cw - 26 });
    text(c, l, x, panelY + 142, 32, { weight: 500, color: '#46627e', maxW: cw - 20 });
    if (i) { c.fillStyle = '#d3e6f5'; c.fillRect(px + cw * i - 1, panelY + 36, 2, panelH - 72); }
  });
  text(c, thaiDate(date), w / 2, panelY + panelH + 48, 30, { weight: 500, halo: 8 });
}
