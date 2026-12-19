import { assetUrl } from '../assets/GLBAssets';

/**
 * ภาพหน้าตัวละครสีน้ำ (Nano Banana 3) สำหรับกล่องบทสนทนา
 * แต่ละคนมี 3 อารมณ์: n = ปกติ, h = ดีใจ, q = สงสัย/ประหลาดใจ
 * ไฟล์อยู่ที่ public/assets/ui/portraits/<id>_<mood>.webp ถ้าไม่มีไฟล์จะใช้อีโมจิเดิม
 */
export type Mood = 'n' | 'h' | 'q';

const PORTRAIT_IDS = new Set([
  'chief', 'tara', 'boonmee', 'somchai', 'nathee', 'fon', 'phu',
  'scientist', 'kamon', 'kaew', 'pim', 'ton', 'mali',
  'distribution', 'nok', 'somsri', 'kru_dao', 'nurse_jan', 'lung_sak', 'pa_noi', 'nong_mew',
]);

export const hasPortrait = (npcId: string) => PORTRAIT_IDS.has(npcId);

export const portraitUrl = (npcId: string, mood: Mood = 'n') => assetUrl(`assets/ui/portraits/${npcId}_${mood}.webp`);

const HAPPY = /[!！🎉]|ยินดี|เก่งมาก|เยี่ยม|ขอบคุณ|ดีใจ|สุดยอด|เก่ง|เย้/;
const CURIOUS = /[?？]|รู้ไหม|ทำไม|อย่างไร|ยังไง|อะไร|หรือเปล่า/;

/** เลือกอารมณ์ของภาพจากข้อความบรรทัดนั้น (คำถาม → สงสัย, อุทาน/ชม → ดีใจ) */
export function moodFor(line: string): Mood {
  if (CURIOUS.test(line)) return 'q';
  if (HAPPY.test(line)) return 'h';
  return 'n';
}

const warmed = new Set<string>();
/** โหลดภาพทั้ง 3 อารมณ์ล่วงหน้า เพื่อไม่ให้ภาพกระพริบตอนเปลี่ยนบรรทัด */
export function preloadPortraits(npcId: string) {
  if (!hasPortrait(npcId) || warmed.has(npcId)) return;
  warmed.add(npcId);
  for (const m of ['n', 'h', 'q'] as Mood[]) { const img = new Image(); img.src = portraitUrl(npcId, m); }
}
