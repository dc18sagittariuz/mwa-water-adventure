import code from '../../docs/analytics/apps-script/Code.gs?raw';
import type { Stats } from './types';

type Row = [number, string, string, string, string, string, number | '', string, string];
/** ใช้ aggregate_ ตัวเดียวกับ Apps Script (โหลดจากไฟล์ .gs) เพื่อให้ข้อมูลตัวอย่างตรงกับของจริง */
export function loadAggregator(): (rows: Row[], now: number, days: number) => Stats {
  // eslint-disable-next-line no-new-func
  return new Function(`${code}\nreturn aggregate_;`)();
}
export type { Row };
