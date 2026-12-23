import { th, type I18nKey } from './th';

export { getLanguage, LANGUAGES, type Language } from './runtime';

/** ข้อความของปุ่มและเมนู (ค่าใน th.ts ถูกแปลตามภาษาที่เลือกตั้งแต่ตอนโหลดเกมแล้ว) */
export const t = (key: I18nKey): string => th[key];
