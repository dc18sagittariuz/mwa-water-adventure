/**
 * ระบบภาษาของเกม: ไทย / English / 日本語
 *
 * ข้อความไทยในโค้ดคือกุญแจของคำแปล ปลั๊กอิน scripts/i18n/thai-strings.mjs เปลี่ยน 'ข้อความไทย'
 * เป็น tr('ข้อความไทย') ให้เองตอน build จึงเขียนเกมเป็นภาษาไทยตามเดิมได้
 * คำแปลอยู่ใน locales/en.json และ locales/ja.json ข้อความที่ยังไม่มีคำแปลแสดงเป็นภาษาไทย
 *
 * ค่าคงที่หลายไฟล์ถูกสร้างตั้งแต่ตอน import จึงต้องเรียก loadLanguage() ให้เสร็จก่อน import ตัวเกม (ดู main.ts)
 * และการเปลี่ยนภาษาระหว่างเล่นใช้วิธีโหลดหน้าใหม่
 */
export type Language = 'th' | 'en' | 'ja';
/** ชื่อภาษาบนปุ่มเลือกภาษา (เขียนด้วยภาษานั้นเองเสมอ) */
export const LANGUAGES: { id: Language; label: string; short: string }[] = [
  { id: 'th', label: 'ไทย', short: 'ไทย' },
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'ja', label: '日本語', short: '日本語' },
];
export const isLanguage = (v: unknown): v is Language => LANGUAGES.some((l) => l.id === v);

const SETTINGS_KEY = 'mwa_water_adventure_settings_v1';
let lang: Language = 'th';
let dict: Record<string, string> = {};

export const getLanguage = () => lang;

/** ใส่ค่าลงในช่อง {0} {1} ... ส่วน {0?coin:coins} เลือกคำแรกเมื่อค่าเท่ากับ 1 (เอกพจน์/พหูพจน์ภาษาอังกฤษ) */
export function fill(text: string, args: unknown[]): string {
  return text.replace(/\{(\d+)(?:\?([^:{}]*):([^{}]*))?\}/g, (_, n: string, one?: string, many?: string) => {
    const v = args[Number(n)];
    return one === undefined ? String(v) : (Number(v) === 1 ? one : many!);
  });
}

/** แปลข้อความไทยเป็นภาษาที่เลือก */
export function tr(th: string, ...args: unknown[]): string {
  const s = dict[th] ?? th;
  return args.length ? fill(s, args) : s;
}

/** แปลทุกข้อความในข้อมูล JSON (คืนสำเนาใหม่ ภาษาไทยคืนข้อมูลเดิม) */
export function trData<T>(v: T): T {
  if (lang === 'th') return v;
  if (typeof v === 'string') return tr(v) as T;
  if (Array.isArray(v)) return v.map(trData) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trData(x)])) as T;
  return v;
}

/** ชื่อภารกิจ/เลเวล: ไทยใช้ชื่ออังกฤษคู่กับชื่อไทย ภาษาอื่นใช้ชื่อเดียวในภาษานั้น */
export const mainTitle = (q: { title: string; titleTh: string }) => (lang === 'ja' ? q.titleTh : q.title);
export const subTitle = (q: { titleTh: string }) => (lang === 'th' ? q.titleTh : '');
export const joinTitle = (q: { title: string; titleTh: string }, sep: string) => [mainTitle(q), subTitle(q)].filter(Boolean).join(sep);

/** locale สำหรับวันที่และตัวเลข */
export const dateLocale = () => ({ th: 'th-TH', en: 'en-GB', ja: 'ja-JP' })[lang];

function storedLanguage(): Language {
  try {
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')?.language;
    return isLanguage(v) ? v : 'th';
  } catch { return 'th'; }
}

/** ลิงก์แบบ ?lang=ja เปิดเกมเป็นภาษานั้นและจำไว้ แล้วลบออกจากที่อยู่ เพื่อให้เปลี่ยนภาษาในเกมได้ */
function urlLanguage(): Language | null {
  const url = new URL(location.href);
  const v = url.searchParams.get('lang');
  if (!isLanguage(v)) return null;
  url.searchParams.delete('lang');
  history.replaceState(null, '', url);
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...s, language: v }));
  } catch { /* โหมดส่วนตัว: ใช้ภาษานี้เฉพาะครั้งนี้ */ }
  return v;
}

const LOCALES: Record<Exclude<Language, 'th'>, () => Promise<{ default: unknown }>> = {
  en: () => import('./locales/en.json'),
  ja: () => import('./locales/ja.json'),
};

/** ใช้ภาษาพร้อมคำแปลที่ให้มา (เรียกจาก loadLanguage และเทสต์) */
export function useLanguage(l: Language, words: Record<string, string> = {}) { lang = l; dict = words; }

/** อ่านภาษาที่เลือกไว้และโหลดคำแปล ต้องเสร็จก่อน import ตัวเกม ถ้าโหลดคำแปลไม่ได้จะใช้ภาษาไทย */
export async function loadLanguage() {
  const l = urlLanguage() ?? storedLanguage();
  if (l !== 'th') {
    try { useLanguage(l, (await LOCALES[l]()).default as Record<string, string>); } catch (e) { console.warn('[i18n] โหลดคำแปลไม่ได้ ใช้ภาษาไทยแทน:', e); }
  }
  document.documentElement.lang = lang;
}
