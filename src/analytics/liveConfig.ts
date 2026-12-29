/**
 * ค่าเกมที่แก้ได้จากหน้าหลังบ้าน (admin.html) โดยไม่ต้องแก้โค้ด
 * เก็บใน Apps Script (Script Properties) เกมโหลดตอนเปิด และจำค่าล่าสุดไว้ในเครื่อง
 * ต้องตรงกับ normalizeConfig_ ใน docs/analytics/apps-script/Code.gs
 */
export type AnnouncementStyle = 'info' | 'event' | 'warn';

export interface LiveConfig {
  announcement: { enabled: boolean; text: string; style: AnnouncementStyle };
  /** Aqua พูดข้อความนี้ตอนเริ่มเล่น (ว่าง = ไม่พูด) */
  welcomeMessage: string;
  /** กิจกรรมพิเศษ: คูณ XP / เหรียญจากภารกิจ ในช่วงวันที่กำหนด (เวลาไทย) */
  event: { enabled: boolean; name: string; xpMultiplier: number; coinMultiplier: number; start: string; end: string };
  /** แบบให้คะแนนความพึงพอใจตอนจบเกม */
  feedback: { enabled: boolean; question: string };
  /** ช่องโรงเรียน/หน่วยงานก่อนพิมพ์ใบประกาศ */
  orgField: { enabled: boolean; label: string };
  /** ปิดปรับปรุง: หน้าแรกแสดงข้อความและซ่อนปุ่มเล่น */
  maintenance: { enabled: boolean; text: string };
  /** ลงทะเบียนลุ้นรางวัลเมื่อทำครบทุกภารกิจ (วันที่เป็นเวลาไทย consent ว่าง = ข้อความมาตรฐาน) */
  prize: { enabled: boolean; name: string; start: string; end: string; consent: string };
  updatedAt: number;
}

export const DEFAULT_LIVE_CONFIG: LiveConfig = {
  announcement: { enabled: false, text: '', style: 'info' },
  welcomeMessage: '',
  event: { enabled: false, name: '', xpMultiplier: 1, coinMultiplier: 1, start: '', end: '' },
  feedback: { enabled: true, question: 'ชอบเกมนี้แค่ไหน?' },
  orgField: { enabled: true, label: 'โรงเรียน / หน่วยงาน' },
  maintenance: { enabled: false, text: '' },
  prize: { enabled: false, name: '', start: '', end: '', consent: '' },
  updatedAt: 0,
};

const MAX_TEXT = 200;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
// eslint-disable-next-line no-control-regex
const str = (v: unknown, d: string, n = MAX_TEXT) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : d);
const mult = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.max(1, Math.min(5, Math.round(n * 10) / 10)) : 1; };
const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

export function normalizeLiveConfig(raw: unknown): LiveConfig {
  const D = DEFAULT_LIVE_CONFIG;
  const r = obj(raw);
  const a = obj(r.announcement), ev = obj(r.event), fb = obj(r.feedback), org = obj(r.orgField), mt = obj(r.maintenance), pz = obj(r.prize);
  const style = a.style === 'event' || a.style === 'warn' ? a.style : 'info';
  return {
    announcement: { enabled: bool(a.enabled, false), text: str(a.text, ''), style },
    welcomeMessage: str(r.welcomeMessage, ''),
    event: { enabled: bool(ev.enabled, false), name: str(ev.name, '', 60), xpMultiplier: mult(ev.xpMultiplier), coinMultiplier: mult(ev.coinMultiplier), start: date(ev.start), end: date(ev.end) },
    feedback: { enabled: bool(fb.enabled, true), question: str(fb.question, D.feedback.question, 80) || D.feedback.question },
    orgField: { enabled: bool(org.enabled, true), label: str(org.label, D.orgField.label, 60) || D.orgField.label },
    maintenance: { enabled: bool(mt.enabled, false), text: str(mt.text, '') },
    prize: { enabled: bool(pz.enabled, false), name: str(pz.name, '', 80), start: date(pz.start), end: date(pz.end), consent: str(pz.consent, '', 300) },
    updatedAt: Number(r.updatedAt) || 0,
  };
}

/** วันที่วันนี้ตามเวลาไทย yyyy-mm-dd */
export function thaiDay(ms = Date.now()) { return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10); }

/** กิจกรรมเปิดอยู่ตอนนี้หรือไม่ (วันเริ่ม/วันสิ้นสุดว่าง = ไม่จำกัด) */
export function activeEvent(c: LiveConfig, now = Date.now()) {
  const e = c.event;
  if (!e.enabled || (e.xpMultiplier <= 1 && e.coinMultiplier <= 1)) return null;
  const d = thaiDay(now);
  if ((e.start && d < e.start) || (e.end && d > e.end)) return null;
  return e;
}

/** เปิดรับลงทะเบียนลุ้นรางวัลอยู่หรือไม่ (ต้องตรงกับ prizeOpen_ ใน Code.gs) */
export function prizeOpen(c: LiveConfig, now = Date.now()) {
  const d = thaiDay(now);
  return c.prize.enabled && !(c.prize.start && d < c.prize.start) && !(c.prize.end && d > c.prize.end);
}
