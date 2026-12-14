/**
 * Water Quality Explorer: โครงสร้างข้อมูลกลาง (schemaVersion 1)
 * ใช้ร่วมกันทั้งข้อมูลจำลองในเกม (simulation) และข้อมูลจริงที่ได้รับอนุญาตให้เผยแพร่ (real)
 * รายละเอียดอยู่ใน docs/water-quality/WATER_QUALITY_DATA_SCHEMA.md
 */

export type DataMode = 'simulation' | 'real';

export type ParameterId =
  | 'free_residual_chlorine' | 'turbidity' | 'ph' | 'tds' | 'conductivity' | 'color' | 'total_coliform' | 'e_coli';

/** สถานะการตรวจของผลแต่ละค่า */
export type TestStatus = 'completed' | 'pending' | 'not_tested' | 'missing' | 'invalid';

/**
 * ตัวขยายค่าผล (qualifier)
 * - '<LOD' ต่ำกว่าขีดจำกัดการตรวจพบ, '<LOQ' ต่ำกว่าขีดจำกัดการวัดปริมาณ (value = ค่าขีดจำกัด ถ้ามี)
 * - 'detected' / 'not_detected' สำหรับผลแบบพบ/ไม่พบ (value = null)
 * - '<' / '>' น้อยกว่า/มากกว่าค่าที่ระบุ
 */
export type Qualifier = '<LOD' | '<LOQ' | 'detected' | 'not_detected' | '<' | '>' | null;

/** ผลการประเมินเทียบเกณฑ์ (คำนวณในเกม ไม่ใช่ค่าจากแหล่งข้อมูล) */
export type Assessment = 'within' | 'outside' | 'not_assessed' | 'pending' | 'no_data';

export interface WaterQualityResult {
  parameterId: ParameterId;
  value: number | null;
  unit: string | null;
  qualifier: Qualifier;
  testStatus: TestStatus;
  /** ค่าจากแหล่งข้อมูล (ถ้ามี) — เกมใช้ผลประเมินของตัวเองจากเกณฑ์ที่ยืนยันแล้วเท่านั้น */
  assessment?: Assessment | null;
  criteriaId: string | null;
  /** วิธีตรวจ เช่น field / laboratory */
  method?: string | null;
}

export interface WaterQualitySample {
  sampleId: string;
  /** ISO 8601 */
  sampledAt: string | null;
  analyzedAt?: string | null;
  sampleType?: string | null;
  results: WaterQualityResult[];
}

export interface WaterQualityStation {
  stationId: string;
  stationName: string;
  province: string | null;
  district: string | null;
  /** WGS84 (EPSG:4326) — ข้อมูลจริงเท่านั้น ห้ามใช้พิกัดโลกเกมแทน */
  latitude: number | null;
  longitude: number | null;
  /** พิกัดในโลกเกม (พิกัดแผนที่เดิมของโซน) — ข้อมูลจำลองเท่านั้น */
  game?: { zone: string; x: number; z: number } | null;
  sampleType?: string | null;
  samples: WaterQualitySample[];
}

export interface WaterQualityDataset {
  schemaVersion: 1;
  dataMode: DataMode;
  source: string;
  datasetVersion?: string | null;
  publishedAt: string | null;
  dataAsOf: string | null;
  criteriaVersion: string | null;
  stations: WaterQualityStation[];
}

/** สถานะของชุดข้อมูลที่ Service ส่งให้ UI */
export interface DatasetState {
  mode: DataMode;
  status: 'ok' | 'stale' | 'disabled' | 'unavailable' | 'loading';
  dataset: WaterQualityDataset | null;
  /** เวลาที่เกมดึงข้อมูลสำเร็จครั้งล่าสุด (ms) */
  fetchedAt: number | null;
  message?: string;
  warnings: string[];
}

/** แหล่งข้อมูล: UI และ Map Renderer เรียกผ่าน interface นี้เท่านั้น */
export interface WaterQualityProvider {
  readonly id: string;
  readonly mode: DataMode;
  /** คืน JSON ดิบ — Service ตรวจด้วย validateDataset ก่อนใช้เสมอ */
  load(signal?: AbortSignal): Promise<unknown>;
}
