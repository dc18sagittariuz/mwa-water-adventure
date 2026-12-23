import { TIME_ZONE } from './WaterQualityConfig';
import { assess, findCriteria, type ParameterCriteria } from './WaterQualityCriteria';
import { paramDef } from './WaterQualityParameters';
import type { Assessment, DataMode, ParameterId, WaterQualityResult, WaterQualitySample, WaterQualityStation } from './WaterQualityTypes';
import { dateLocale } from '../../localization/runtime';

/** แสดงวันที่/เวลาในเขตเวลา Asia/Bangkok (ข้อมูลเก็บเป็น ISO 8601) */
export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  return new Intl.DateTimeFormat(dateLocale(), {
    timeZone: dateOnly ? 'UTC' : TIME_ZONE, year: 'numeric', month: 'short', day: 'numeric',
    ...(withTime && !dateOnly ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(d);
}
/** วันที่ (YYYY-MM-DD) ตามเวลา Asia/Bangkok ใช้กรองตามวัน */
export function dayKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** ข้อความค่าผล (ไม่ปัด ไม่แก้ค่า แสดงตามทศนิยมที่ได้รับ) */
export function fmtResult(r: WaterQualityResult | undefined): string {
  if (!r) return 'ไม่มีข้อมูล';
  switch (r.testStatus) {
    case 'pending': return 'รอผลตรวจ';
    case 'not_tested': return 'ยังไม่ได้ตรวจ';
    case 'missing': return 'ไม่มีข้อมูล';
    case 'invalid': return 'ผลไม่ถูกต้อง';
  }
  if (r.qualifier === 'detected') return r.value !== null ? `พบ (${r.value})` : 'พบ';
  if (r.qualifier === 'not_detected') return 'ไม่พบ';
  if (r.value === null) {
    if (r.qualifier === '<LOD') return 'ต่ำกว่าขีดจำกัดการตรวจพบ';
    if (r.qualifier === '<LOQ') return 'ต่ำกว่าขีดจำกัดการวัดปริมาณ';
    return 'ไม่มีข้อมูล';
  }
  const v = String(r.value);
  if (r.qualifier === '<LOD') return `< ${v} (LOD)`;
  if (r.qualifier === '<LOQ') return `< ${v} (LOQ)`;
  if (r.qualifier === '<' || r.qualifier === '>') return `${r.qualifier} ${v}`;
  return v;
}
export const unitOf = (r: WaterQualityResult | undefined, pid: ParameterId) => (r?.unit ?? paramDef(pid)?.units[0] ?? '');

export interface StationView {
  station: WaterQualityStation;
  sample: WaterQualitySample | null;
  result: WaterQualityResult | undefined;
  criteria: ParameterCriteria | null;
  assessment: Assessment;
}

/** เลือกตัวอย่างตามตัวกรองวันที่ ('latest' = ล่าสุด) แล้วประเมินผลของพารามิเตอร์ที่เลือก */
export function viewStation(st: WaterQualityStation, mode: DataMode, pid: ParameterId, day: string | 'latest'): StationView {
  const withParam = st.samples.filter((s) => s.results.some((r) => r.parameterId === pid));
  const pool = day === 'latest' ? withParam : withParam.filter((s) => dayKey(s.sampledAt) === day);
  const sample = [...pool].sort((a, b) => (b.sampledAt ?? '').localeCompare(a.sampledAt ?? ''))[0] ?? null;
  const result = sample?.results.find((r) => r.parameterId === pid);
  const criteria = result ? findCriteria(mode, pid, sample?.sampleType ?? st.sampleType, result.criteriaId) : null;
  return { station: st, sample, result, criteria, assessment: assess(result, criteria) };
}
