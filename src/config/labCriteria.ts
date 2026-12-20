/**
 * เกณฑ์คุณภาพน้ำและตัวอย่างน้ำสำหรับห้องปฏิบัติการ (Phase 3)
 *
 * เกณฑ์ (LAB_CRITERIA, POLLUTION_SIM.guide) ใช้ตาม "เกณฑ์กำหนดคุณภาพน้ำประปา การประปานครหลวง ประกาศ ณ วันที่ 11 ตุลาคม 2565"
 * ส่วนค่าผลตรวจของตัวอย่างน้ำทุกขวดยังเป็น "ข้อมูลจำลองเพื่อการเรียนรู้" ไม่ใช่ผลตรวจจริง
 * ถ้า กปน. ประกาศเกณฑ์ใหม่ แก้ตัวเลขที่ไฟล์นี้ไฟล์เดียว เกมจะคำนวณผล "ผ่าน/ไม่ผ่าน" ใหม่เอง
 * (เกณฑ์ชุดเดียวกันสำหรับข้อมูลจริงบนแผนที่อยู่ที่ src/features/water-quality/data/real-criteria.json)
 */
export const LAB_CRITERIA_IS_SIMULATED = false;
export const CRITERIA_SOURCE = 'เกณฑ์กำหนดคุณภาพน้ำประปา กปน. (ประกาศ 11 ต.ค. 2565)';

export type LabParamId = 'turbidity' | 'color' | 'ph' | 'conductivity' | 'tds' | 'chlorine' | 'coliform' | 'ecoli';
export type LabRoom = 'physical' | 'chemical' | 'micro';

export interface LabCriterion {
  id: LabParamId;
  name: string;
  short: string;
  unit: string;
  room: LabRoom;
  /** ค่าต่ำสุดที่ยอมรับ (ถ้ามี) */
  min?: number;
  /** ค่าสูงสุดที่ยอมรับ (ถ้ามี) */
  max?: number;
  /** ข้อความเกณฑ์ที่แสดงให้ผู้เล่นเห็น */
  label: string;
  /** ทำไมต้องตรวจค่านี้ (ภาษาง่าย ๆ) */
  why: string;
}

/** เกณฑ์ กปน. 2565 — ไม่มี min/max = ไม่มีเกณฑ์กำหนด (ตรวจเพื่อเฝ้าระวังเท่านั้น ไม่ตัดสินผ่าน/ไม่ผ่าน) */
export const LAB_CRITERIA: LabCriterion[] = [
  { id: 'turbidity', name: 'ความขุ่น', short: 'ขุ่น', unit: 'NTU', room: 'physical', max: 1, label: 'ไม่เกิน 1 NTU', why: 'น้ำขุ่นอาจมีอนุภาคที่ช่วยให้เชื้อโรคหลบจากคลอรีนได้' },
  { id: 'color', name: 'สี', short: 'สี', unit: 'Pt-Co', room: 'physical', max: 15, label: 'ไม่เกิน 15 หน่วย Pt-Co', why: 'สีบอกถึงสารอินทรีย์หรือสนิมเหล็กที่ละลายในน้ำ ทำให้ผู้ใช้ไม่มั่นใจ' },
  { id: 'ph', name: 'ความเป็นกรด-ด่าง (pH)', short: 'pH', unit: '', room: 'chemical', min: 6.5, max: 8.5, label: '6.5 – 8.5', why: 'น้ำที่เป็นกรดมากจะกัดกร่อนท่อ น้ำที่เป็นด่างมากทำให้คลอรีนฆ่าเชื้อได้ไม่ดี' },
  { id: 'conductivity', name: 'การนำไฟฟ้า (Conductivity)', short: 'EC', unit: 'µS/cm', room: 'chemical', label: 'ไม่มีเกณฑ์กำหนด (ใช้เฝ้าระวัง)', why: 'ช่วยเฝ้าระวังเกลือแร่และน้ำเค็มรุกล้ำ (เกณฑ์ กปน. ไม่ได้กำหนดค่านี้ไว้)' },
  { id: 'tds', name: 'ของแข็งละลายน้ำ (TDS)', short: 'TDS', unit: 'mg/L', room: 'chemical', max: 1000, label: 'ไม่เกิน 1,000 mg/L', why: 'สารละลายที่มองไม่เห็น การกรองทั่วไปลดค่านี้ได้น้อย' },
  { id: 'chlorine', name: 'คลอรีนอิสระคงเหลือ', short: 'คลอรีน', unit: 'mg/L', room: 'chemical', min: 0.2, max: 2, label: '0.2 – 2.0 mg/L', why: 'ต้องเหลือคลอรีนไว้ป้องกันเชื้อโรคระหว่างน้ำเดินทางในท่อ' },
  { id: 'coliform', name: 'โคลิฟอร์มแบคทีเรียทั้งหมด (Total Coliform)', short: 'โคลิฟอร์ม', unit: 'CFU/100 mL', room: 'micro', max: 0, label: 'ต้องไม่พบใน 100 mL', why: 'ถ้าพบแปลว่าการฆ่าเชื้อหรือระบบอาจมีปัญหา' },
  { id: 'ecoli', name: 'อี. โคไล (E. coli)', short: 'E. coli', unit: 'CFU/100 mL', room: 'micro', max: 0, label: 'ต้องไม่พบใน 100 mL', why: 'บ่งบอกการปนเปื้อนจากสิ่งขับถ่าย เป็นสัญญาณอันตราย' },
];

export interface LabSample {
  id: string;
  code: string;
  name: string;
  source: string;
  /** สีของขวดตัวอย่างในฉาก/มินิเกม */
  tint: string;
  values: Record<LabParamId, number>;
  /** ความรู้ที่ได้จากตัวอย่างนี้ */
  lesson: string;
}

/** ตัวอย่างน้ำ 3 ขวดในภารกิจ Water Quality Scientist (ค่าจำลองทั้งหมด) */
export const LAB_SAMPLES: LabSample[] = [
  {
    id: 's1', code: 'A', name: 'น้ำประปาจากถังเก็บน้ำใส', source: 'ก๊อกเก็บตัวอย่าง ถังเก็บน้ำใส', tint: '#e8f7ff',
    values: { turbidity: 0.3, color: 5, ph: 7.1, conductivity: 268, tds: 172, chlorine: 0.8, coliform: 0, ecoli: 0 },
    lesson: 'ผ่านการผลิตครบทุกขั้นและมีคลอรีนอิสระคงเหลือพอดี',
  },
  {
    id: 's2', code: 'B', name: 'น้ำหลังกรอง (ยังไม่ฆ่าเชื้อ)', source: 'รางน้ำออกจากถังกรอง', tint: '#e3f4fb',
    values: { turbidity: 0.4, color: 5, ph: 6.9, conductivity: 264, tds: 169, chlorine: 0, coliform: 8, ecoli: 2 },
    lesson: 'ใสมาก แต่ยังพบเชื้อ เพราะยังไม่ได้ฆ่าเชื้อ — น้ำใสไม่ได้แปลว่าปลอดภัย',
  },
  {
    id: 's3', code: 'C', name: 'น้ำจากก๊อกปลายท่อเก่า (จำลอง)', source: 'บ้านปลายท่อที่ท่อเก่ามาก', tint: '#f2e6c8',
    values: { turbidity: 2.6, color: 20, ph: 7.0, conductivity: 271, tds: 175, chlorine: 0.1, coliform: 0, ecoli: 0 },
    lesson: 'ยังไม่พบเชื้อ แต่ขุ่น มีสีจากสนิม และคลอรีนเหลือน้อย ต้องตรวจซ่อมท่อและล้างท่อ (เรื่องนี้จะได้ทำในภารกิจฮีโร่ท่อประปา)',
  },
];

/** คืนรายชื่อพารามิเตอร์ที่ไม่ผ่านเกณฑ์ (คำนวณจากเกณฑ์ในไฟล์นี้ ไม่ได้ฝังคำตอบไว้) */
export function failedParams(s: LabSample): LabParamId[] {
  return LAB_CRITERIA.filter((c) => !meets(c, s.values[c.id])).map((c) => c.id);
}
export function meets(c: LabCriterion, v: number) {
  if (c.min !== undefined && v < c.min) return false;
  if (c.max !== undefined && v > c.max) return false;
  return true;
}
export const criterion = (id: LabParamId) => LAB_CRITERIA.find((c) => c.id === id)!;

/** แสดงค่าแบบอ่านง่าย */
export function fmtValue(id: LabParamId, v: number) {
  if (id === 'coliform' || id === 'ecoli') return v === 0 ? 'ไม่พบ' : `${v}`;
  if (id === 'conductivity' || id === 'tds' || id === 'color') return `${Math.round(v)}`;
  if (id === 'ph') return v.toFixed(1);
  return String(Number(v.toFixed(2)));
}

/** มาตรฐานสีที่ใช้เทียบในห้องกายภาพ (หน่วย Pt-Co) */
export const COLOR_STANDARDS = [0, 5, 10, 15, 20, 30];

/** ค่าจำลองในภารกิจ Clear Water Ready (Quest 10) */
export const CLEAR_TANK_SIM = {
  simulated: true,
  levelPct: 78,
  inflow: 'ปกติ',
  /** ค่าที่วัดได้ครั้งแรกที่ท่อน้ำออก (คลอรีนต่ำกว่าเกณฑ์ เพื่อให้ผู้เล่นฝึกตัดสินใจ) */
  first: { turbidity: 0.3, ph: 7.1, chlorine: 0.15 },
  /** ค่าหลังปรับการเติมคลอรีนและตรวจซ้ำ */
  after: { turbidity: 0.3, ph: 7.1, chlorine: 0.7 },
};

/**
 * Quest 12: ตรวจน้ำจากก๊อกบ้าน (จำลอง)
 * stagnant = น้ำที่ค้างในท่อบ้านข้ามคืน (ถ้าตรวจโดยไม่ปล่อยน้ำทิ้งก่อน), flushed = หลังปล่อยน้ำทิ้งสักครู่
 */
export const TAP_SIM = {
  simulated: true,
  stagnant: { turbidity: 0.9, ph: 7.2, chlorine: 0.1 },
  flushed: { turbidity: 0.4, ph: 7.2, chlorine: 0.4 },
};

/**
 * ภารกิจย่อย Pollution Detective: ผลตรวจสารปนเปื้อนจากจุดเฝ้าระวัง (ค่าผลตรวจจำลองเพื่อการเรียนรู้)
 * ค่า guide = เกณฑ์น้ำประปา กปน. 2565 (สารหนู/ตะกั่ว 0.01, ปรอทอนินทรีย์ 0.006 mg/L)
 */
export const POLLUTION_SIM = {
  simulated: true,
  results: [
    { id: 'arsenic', name: 'สารหนู (Arsenic)', value: 0.018, guide: 0.01, unit: 'mg/L' },
    { id: 'lead', name: 'ตะกั่ว (Lead)', value: 0.004, guide: 0.01, unit: 'mg/L' },
    { id: 'mercury', name: 'ปรอท (Mercury)', value: 0.0002, guide: 0.006, unit: 'mg/L' },
  ],
};
