import scenarioJson from './data/community-explorer-scenario.json';
import type { LabSample } from '../../config/labCriteria';
import { paramDef } from './WaterQualityParameters';
import type { ParameterId, WaterQualityResult, WaterQualitySample } from './WaterQualityTypes';
import { trData } from '../../localization/runtime';

/**
 * ภารกิจ "นักสำรวจคุณภาพน้ำชุมชน": ข้อมูลฉาก (scenario) + ความคืบหน้าที่บันทึกในเซฟ
 * ค่าผลตรวจกำหนดคงที่ในไฟล์ JSON (ไม่สุ่ม) เซฟเก็บเพียงสถานะและเวลา จึงได้ผลเดิมเสมอหลังโหลดเซฟ
 */
export interface ScenarioLocation {
  locationId: string;
  stationId: string;
  name: string;
  owner: string;
  code: string;
  tint: string;
  tap: { x: number; z: number };
  results: Record<ParameterId, number>;
  lesson: string;
}
export const SCENARIO = trData(scenarioJson) as { scenarioId: string; note: string; sampleType: string; locations: ScenarioLocation[] };
/** หัวข้อความรู้บนป้ายแผนที่ที่ต้องอ่านให้ครบ (ตรงกับ LEARN_TOPICS ในหน้าแผนที่) */
export const LEARN_TOPIC_IDS = ['sampling', 'turbidity', 'ph', 'chlorine', 'micro', 'clear'] as const;
export const QUEST_ID = 'community_water_quality_explorer';

/** พารามิเตอร์ที่ตรวจภาคสนามด้วย Water Scanner (เครื่องมือสมมติ) */
export const FIELD_PARAMS: ParameterId[] = ['turbidity', 'ph', 'free_residual_chlorine', 'conductivity', 'tds'];
export const LAB_ROOMS = {
  physical: ['turbidity', 'color'] as ParameterId[],
  chemical: ['ph', 'conductivity', 'tds', 'free_residual_chlorine'] as ParameterId[],
  micro: ['total_coliform', 'e_coli'] as ParameterId[],
};
export type LabRoomId = keyof typeof LAB_ROOMS;

/** สถานะสถานะการตรวจจุลชีววิทยา */
export type MicroStatus = 'not_tested' | 'pending' | 'detected' | 'not_detected';

export interface SampleRecord {
  sampleId: string;
  locationId: string;
  /** ISO 8601 (เวลาจริงตอนเก็บในเกม) */
  collectedAt: string;
  sampleType: string;
  status: 'collected' | 'field_tested' | 'delivered' | 'lab_done';
  fieldTestedAt?: string;
  deliveredAt?: string;
  lab?: Partial<Record<LabRoomId, string>>;
}

/** ส่วนที่บันทึกในเซฟ (SaveData.waterQuality) — เป็นข้อมูลจำลองของผู้เล่นเท่านั้น */
export interface WaterQualitySave {
  samples: Record<string, SampleRecord>;
  /** หัวข้อความรู้ที่อ่านแล้วบนป้ายแผนที่ */
  learned: string[];
  mapUpdatedAt?: string;
  completedAt?: string;
}
export const emptyWQSave = (): WaterQualitySave => ({ samples: {}, learned: [] });

export const sampleIdFor = (loc: ScenarioLocation) => `WQX-${loc.code}-${loc.locationId.toUpperCase()}-01`;
export const locationById = (id: string) => SCENARIO.locations.find((l) => l.locationId === id);

export function microStatus(rec: SampleRecord | undefined, loc: ScenarioLocation): MicroStatus {
  if (!rec || (rec.status !== 'delivered' && rec.status !== 'lab_done')) return 'not_tested';
  if (!rec.lab?.micro) return 'pending';
  return loc.results.total_coliform > 0 || loc.results.e_coli > 0 ? 'detected' : 'not_detected';
}

/** ผลตรวจในรูปแบบ schema กลาง (เฉพาะพารามิเตอร์ที่ตรวจแล้ว ส่วนที่ยังไม่ตรวจเป็น not_tested / pending ไม่ใช้ 0) */
export function resultsFor(loc: ScenarioLocation, rec: SampleRecord | undefined): WaterQualityResult[] {
  const out: WaterQualityResult[] = [];
  const all: ParameterId[] = [...LAB_ROOMS.physical, ...LAB_ROOMS.chemical, ...LAB_ROOMS.micro];
  for (const pid of all) {
    const def = paramDef(pid)!;
    const room = (Object.keys(LAB_ROOMS) as LabRoomId[]).find((r) => LAB_ROOMS[r].includes(pid))!;
    const labDone = !!rec?.lab?.[room];
    const field = FIELD_PARAMS.includes(pid) && !!rec?.fieldTestedAt;
    const delivered = rec?.status === 'delivered' || rec?.status === 'lab_done';
    const base = { parameterId: pid, unit: def.units[0], criteriaId: null } as const;
    if (labDone || field) {
      const v = loc.results[pid];
      if (def.kind === 'detection') out.push({ ...base, value: null, qualifier: v > 0 ? 'detected' : 'not_detected', testStatus: 'completed', method: 'laboratory' });
      else out.push({ ...base, value: v, qualifier: null, testStatus: 'completed', method: labDone ? 'laboratory' : 'field' });
    } else {
      out.push({ ...base, value: null, qualifier: null, testStatus: delivered ? 'pending' : 'not_tested', method: null });
    }
  }
  return out;
}

export function sampleFor(loc: ScenarioLocation, rec: SampleRecord): WaterQualitySample {
  const times = Object.values(rec.lab ?? {}).sort();
  return { sampleId: rec.sampleId, sampledAt: rec.collectedAt, analyzedAt: times[times.length - 1] ?? null, sampleType: rec.sampleType, results: resultsFor(loc, rec) };
}

/** ตัวอย่างสำหรับมินิเกมห้องปฏิบัติการเดิม (LabRooms) */
export function labSamples(): LabSample[] {
  return SCENARIO.locations.map((l) => ({
    id: l.locationId, code: l.code, name: `ตัวอย่างน้ำ${l.name}`, source: `ก๊อกหน้า${l.name}`, tint: l.tint,
    values: {
      turbidity: l.results.turbidity, color: l.results.color, ph: l.results.ph, conductivity: l.results.conductivity, tds: l.results.tds,
      chlorine: l.results.free_residual_chlorine, coliform: l.results.total_coliform, ecoli: l.results.e_coli,
    },
    lesson: l.lesson,
  }));
}

/**
 * สรุปผลภารกิจจากค่าในฉาก + เกณฑ์ กปน. 2565 (ใช้สร้างบทสนทนาตอนรายงานผล ให้ตรงกับผลจริงของภารกิจเสมอ)
 * คืนรายการพารามิเตอร์ที่ไม่อยู่ในเกณฑ์ของแต่ละบ้าน
 */
export function scenarioOutcome(assessFn: (loc: ScenarioLocation, pid: ParameterId) => 'within' | 'outside' | string) {
  return SCENARIO.locations.map((loc) => ({
    loc,
    outside: ([...LAB_ROOMS.physical, ...LAB_ROOMS.chemical, ...LAB_ROOMS.micro] as ParameterId[]).filter((pid) => assessFn(loc, pid) === 'outside'),
  }));
}
