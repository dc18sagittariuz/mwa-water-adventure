import { CRITERIA_SOURCE, LAB_CRITERIA } from '../../config/labCriteria';
import type { Assessment, DataMode, ParameterId, WaterQualityResult } from './WaterQualityTypes';
import REAL_CRITERIA_FILE from './data/real-criteria.json';
import { isParameterId } from './WaterQualityParameters';
import { trData } from '../../localization/runtime';

/**
 * เกณฑ์เปรียบเทียบผล (แยกจากข้อมูลและ UI)
 * - เกณฑ์ผูกกับ "ประเภทตัวอย่าง" และ "ขั้นตอนการผลิต/จ่าย" ห้ามใช้เกณฑ์น้ำประปากับน้ำดิบ
 * - ข้อมูลจริงประเมินได้เฉพาะกับเกณฑ์ที่ verified = true และ appliesTo มี 'real' เท่านั้น
 *   ถ้าไม่มีเกณฑ์ที่ยืนยันแล้ว ผลจะเป็น not_assessed (เกมไม่ตัดสินผลเอง)
 * - เกมไม่สรุปความปลอดภัยของน้ำจากพารามิเตอร์เดียว ผลประเมินเป็นรายพารามิเตอร์เท่านั้น
 */
export type SampleType = 'raw_water' | 'in_process' | 'treated_water' | 'distribution' | 'tap_water';
export type CriteriaRule =
  | { kind: 'max'; max: number }
  | { kind: 'min'; min: number }
  | { kind: 'range'; min: number; max: number }
  | { kind: 'not_detected' };

export interface ParameterCriteria {
  criteriaId: string;
  parameterId: ParameterId;
  sampleTypes: SampleType[];
  treatmentStage: string | null;
  rule: CriteriaRule;
  unit: string;
  /** ข้อความเกณฑ์ที่แสดงผู้เล่น */
  label: string;
  reference: string;
  criteriaVersion: string;
  effectiveDate: string | null;
  /** ผ่านการยืนยันจากผู้มีอำนาจ (ใช้กับข้อมูลจริงได้) */
  verified: boolean;
  appliesTo: DataMode[];
}

const LAB_TO_PARAM: Record<string, ParameterId> = {
  turbidity: 'turbidity', color: 'color', ph: 'ph', conductivity: 'conductivity', tds: 'tds',
  chlorine: 'free_residual_chlorine', coliform: 'total_coliform', ecoli: 'e_coli',
};

/**
 * เกณฑ์สำหรับข้อมูลจำลองในเกม: ใช้ค่าเดียวกับห้องปฏิบัติการ Zone D (src/config/labCriteria.ts = เกณฑ์ กปน. 2565)
 * พารามิเตอร์ที่ไม่มีเกณฑ์กำหนด (เช่น การนำไฟฟ้า) จะไม่มีเกณฑ์ → ผลเป็น "ยังไม่ได้ประเมิน"
 */
export const SIMULATION_CRITERIA: ParameterCriteria[] = LAB_CRITERIA.filter((c) => c.room === 'micro' || c.min !== undefined || c.max !== undefined).map((c) => {
  const parameterId = LAB_TO_PARAM[c.id];
  const rule: CriteriaRule = c.room === 'micro' ? { kind: 'not_detected' }
    : c.min !== undefined && c.max !== undefined ? { kind: 'range', min: c.min, max: c.max }
      : c.min !== undefined ? { kind: 'min', min: c.min } : { kind: 'max', max: c.max ?? Infinity };
  return {
    criteriaId: `GAME_TAP_${parameterId.toUpperCase()}`, parameterId, sampleTypes: ['tap_water', 'distribution', 'treated_water'] as SampleType[],
    treatmentStage: 'after_treatment', rule, unit: c.unit, label: c.label,
    reference: CRITERIA_SOURCE,
    criteriaVersion: 'game-example-1', effectiveDate: null, verified: false, appliesTo: ['simulation'] as DataMode[],
  };
});

/**
 * เกณฑ์สำหรับข้อมูลจริง: ว่างไว้จนกว่าผู้ดูแลระบบจะใส่เกณฑ์ที่ยืนยันแล้ว
 * (โหลดเพิ่มได้จากไฟล์ JSON/ชีต ParameterCriteria ผ่าน registerCriteria)
 */
const realCriteria: ParameterCriteria[] = [];
const SAMPLE_TYPES: SampleType[] = ['raw_water', 'in_process', 'treated_water', 'distribution', 'tap_water'];
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
/** ตรวจรูปแบบเกณฑ์ก่อนใช้ (เกณฑ์ที่ไม่สมบูรณ์จะถูกข้าม ไม่เดาค่าแทน) */
export function isValidCriteria(c: unknown): c is ParameterCriteria {
  if (!c || typeof c !== 'object') return false;
  const x = c as Record<string, unknown>;
  const r = x.rule as Record<string, unknown> | undefined;
  const ruleOk = !!r && ((r.kind === 'max' && num(r.max)) || (r.kind === 'min' && num(r.min))
    || (r.kind === 'range' && num(r.min) && num(r.max) && (r.min as number) <= (r.max as number)) || r.kind === 'not_detected');
  return typeof x.criteriaId === 'string' && !!x.criteriaId && isParameterId(x.parameterId) && ruleOk
    && Array.isArray(x.sampleTypes) && x.sampleTypes.length > 0 && x.sampleTypes.every((t) => SAMPLE_TYPES.includes(t as SampleType))
    && typeof x.unit === 'string' && typeof x.label === 'string' && typeof x.reference === 'string' && !!x.reference
    && typeof x.criteriaVersion === 'string' && !!x.criteriaVersion && Array.isArray(x.appliesTo) && typeof x.verified === 'boolean';
}
/** รับเฉพาะเกณฑ์ที่ยืนยันแล้ว (verified) และระบุว่าใช้กับข้อมูลจริง คืนจำนวนที่รับ */
export function registerCriteria(list: unknown): number {
  if (!Array.isArray(list)) return 0;
  let n = 0;
  for (const c of list) {
    if (!isValidCriteria(c) || !c.verified || !c.appliesTo.includes('real')) continue;
    if (realCriteria.some((x) => x.criteriaId === c.criteriaId)) continue;
    realCriteria.push(c); n++;
  }
  return n;
}
/** เกณฑ์จริงจากไฟล์ data/real-criteria.json (ค่าเริ่มต้นว่าง จนกว่าจะได้เกณฑ์ที่ยืนยันจากหน่วยงาน) */
registerCriteria(trData(REAL_CRITERIA_FILE));
export const criteriaFor = (mode: DataMode) => (mode === 'simulation' ? SIMULATION_CRITERIA : realCriteria);

export function findCriteria(mode: DataMode, parameterId: ParameterId, sampleType: string | null | undefined, criteriaId?: string | null) {
  const list = criteriaFor(mode);
  if (criteriaId) { const c = list.find((x) => x.criteriaId === criteriaId); if (c && c.parameterId === parameterId) return c; }
  if (!sampleType) return null;
  return list.find((c) => c.parameterId === parameterId && c.sampleTypes.includes(sampleType as SampleType)) ?? null;
}

/** ประเมินผลรายพารามิเตอร์ */
export function assess(r: WaterQualityResult | undefined, c: ParameterCriteria | null): Assessment {
  if (!r || r.testStatus === 'missing' || r.testStatus === 'not_tested' || r.testStatus === 'invalid') return 'no_data';
  if (r.testStatus === 'pending') return 'pending';
  if (!c) return 'not_assessed';
  if (r.unit !== c.unit && !(c.unit === '' && (r.unit === null || r.unit === ''))) return 'not_assessed';
  if (c.rule.kind === 'not_detected') {
    if (r.qualifier === 'not_detected') return 'within';
    if (r.qualifier === 'detected') return 'outside';
    if (r.value === null) return 'not_assessed';
    return r.value > 0 ? 'outside' : 'within';
  }
  if (r.value === null) return 'not_assessed';
  // ต่ำกว่าขีดจำกัดการตรวจพบ/วัดปริมาณ: ผ่านเกณฑ์สูงสุดได้ ถ้าขีดจำกัดไม่เกินเกณฑ์ แต่ไม่ผ่านเกณฑ์ต่ำสุด
  const below = r.qualifier === '<LOD' || r.qualifier === '<LOQ' || r.qualifier === '<';
  const above = r.qualifier === '>';
  const v = r.value;
  const rule = c.rule;
  if (rule.kind === 'max') { if (above) return v >= rule.max ? 'outside' : 'not_assessed'; return v <= rule.max ? 'within' : below ? 'not_assessed' : 'outside'; }
  if (rule.kind === 'min') { if (below) return v <= rule.min ? 'outside' : 'not_assessed'; return v >= rule.min ? 'within' : 'outside'; }
  if (below || above) return 'not_assessed';
  return v >= rule.min && v <= rule.max ? 'within' : 'outside';
}

export const ASSESSMENT_UI: Record<Assessment, { label: string; icon: string; color: string; cls: string }> = {
  within: { label: 'อยู่ในเกณฑ์ที่กำหนดสำหรับพารามิเตอร์นี้', icon: '✔', color: '#2e7d32', cls: 'within' },
  outside: { label: 'ไม่อยู่ในเกณฑ์ที่กำหนด', icon: '✖', color: '#c62828', cls: 'outside' },
  not_assessed: { label: 'ยังไม่ได้ประเมิน (ไม่มีเกณฑ์ที่ยืนยัน)', icon: '–', color: '#78909c', cls: 'na' },
  pending: { label: 'รอผลตรวจ', icon: '⏳', color: '#f9a825', cls: 'pending' },
  no_data: { label: 'ไม่มีข้อมูล', icon: '?', color: '#9e9e9e', cls: 'nodata' },
};
