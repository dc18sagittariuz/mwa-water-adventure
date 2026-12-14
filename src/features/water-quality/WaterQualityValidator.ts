import { isParameterId, paramDef } from './WaterQualityParameters';
import type {
  DataMode, Qualifier, TestStatus, WaterQualityDataset, WaterQualityResult, WaterQualitySample, WaterQualityStation,
} from './WaterQualityTypes';

/**
 * ตรวจสอบชุดข้อมูลก่อนแสดงผล (ข้อมูลจากภายนอกถือว่าไม่น่าเชื่อถือจนกว่าจะผ่านการตรวจ)
 * - ชุดข้อมูลต้องมี schemaVersion 1 และ dataMode ตรงกับโหมดที่ขอ (ข้อมูลจำลองเข้าโหมดข้อมูลจริงไม่ได้)
 * - ผลที่หน่วยไม่ตรงทะเบียน / parameterId ไม่รู้จัก / ค่าไม่ใช่ตัวเลข → testStatus = 'invalid' (ไม่แก้ค่าเอง)
 * - ข้อความทั้งหมดถูกทำความสะอาด (ตัดแท็ก ตัวอักษรควบคุม จำกัดความยาว) และ UI ยัง escape อีกชั้น
 * - ไม่มีการคำนวณ ประมาณ หรือเติมค่าที่ขาด ค่าที่ไม่มีเป็น null
 */
export interface ValidationReport { ok: boolean; dataset: WaterQualityDataset | null; errors: string[]; warnings: string[] }

const TEST_STATUS: TestStatus[] = ['completed', 'pending', 'not_tested', 'missing', 'invalid'];
const QUALIFIERS: Exclude<Qualifier, null>[] = ['<LOD', '<LOQ', 'detected', 'not_detected', '<', '>'];
const MAX_STATIONS = 5000;

export function sanitizeText(v: unknown, max = 160): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** ISO 8601 ที่มีวันที่จริง (ต้องระบุเขตเวลา หรือเป็นวันที่ล้วน) */
export function isoOrNull(v: unknown): string | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') return undefined;
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2}))?$/.test(v)) return undefined;
  return Number.isNaN(Date.parse(v)) ? undefined : v;
}

function validateResult(raw: unknown, where: string, warnings: string[]): WaterQualityResult | null {
  if (!isObj(raw)) { warnings.push(`${where}: ผลไม่ใช่ object`); return null; }
  const pid = raw.parameterId;
  if (!isParameterId(pid)) { warnings.push(`${where}: ไม่รู้จัก parameterId "${String(pid).slice(0, 40)}"`); return null; }
  const def = paramDef(pid)!;
  const unit = raw.unit === null || raw.unit === undefined ? null : sanitizeText(raw.unit, 20) ?? '';
  const qualifier = (QUALIFIERS as unknown[]).includes(raw.qualifier) ? (raw.qualifier as Qualifier) : null;
  if (raw.qualifier !== null && raw.qualifier !== undefined && !qualifier) warnings.push(`${where}/${pid}: qualifier ไม่รู้จัก`);
  let testStatus: TestStatus = (TEST_STATUS as unknown[]).includes(raw.testStatus) ? (raw.testStatus as TestStatus) : 'invalid';
  if (testStatus === 'invalid' && raw.testStatus !== 'invalid') warnings.push(`${where}/${pid}: testStatus ไม่ถูกต้อง`);
  let value: number | null = null;
  if (raw.value !== null && raw.value !== undefined) {
    if (typeof raw.value === 'number' && Number.isFinite(raw.value)) value = raw.value;
    else { warnings.push(`${where}/${pid}: value ต้องเป็นตัวเลขหรือ null`); testStatus = 'invalid'; }
  }
  if (testStatus === 'completed') {
    const unitOk = def.units.includes(unit ?? '') || (def.units.includes('') && unit === null);
    if (!unitOk) { warnings.push(`${where}/${pid}: หน่วย "${unit}" ไม่ตรงกับหน่วยที่กำหนด (${def.units.join(', ') || 'ไม่มีหน่วย'})`); testStatus = 'invalid'; }
    else if (value === null && qualifier !== 'detected' && qualifier !== 'not_detected' && qualifier !== '<LOD' && qualifier !== '<LOQ') {
      warnings.push(`${where}/${pid}: ผลตรวจเสร็จแต่ไม่มีค่า`); testStatus = 'missing';
    } else if (pid === 'ph' && value !== null && (value < 0 || value > 14)) { warnings.push(`${where}/ph: ค่าอยู่นอกช่วง 0–14`); testStatus = 'invalid'; }
    else if (value !== null && value < 0) { warnings.push(`${where}/${pid}: ค่าติดลบ`); testStatus = 'invalid'; }
  }
  return {
    parameterId: pid, value: testStatus === 'completed' || testStatus === 'invalid' ? value : null, unit, qualifier, testStatus,
    assessment: null, criteriaId: sanitizeText(raw.criteriaId, 60), method: sanitizeText(raw.method, 40),
  };
}

function validateSample(raw: Record<string, unknown>, where: string, warnings: string[]): WaterQualitySample | null {
  const sampledAt = isoOrNull(raw.sampledAt);
  if (sampledAt === undefined) warnings.push(`${where}: sampledAt ไม่ใช่ ISO 8601`);
  const analyzedAt = isoOrNull(raw.analyzedAt);
  const results = Array.isArray(raw.results) ? raw.results.map((r, i) => validateResult(r, `${where}#${i}`, warnings)).filter((r): r is WaterQualityResult => !!r) : [];
  if (!Array.isArray(raw.results)) warnings.push(`${where}: ไม่มี results`);
  return {
    sampleId: sanitizeText(raw.sampleId, 60) ?? `${where}`, sampledAt: sampledAt ?? null, analyzedAt: analyzedAt ?? null,
    sampleType: sanitizeText(raw.sampleType, 40), results,
  };
}

function validateStation(raw: unknown, mode: DataMode, i: number, warnings: string[]): WaterQualityStation | null {
  if (!isObj(raw)) { warnings.push(`stations[${i}]: ไม่ใช่ object`); return null; }
  const stationId = sanitizeText(raw.stationId, 60);
  const stationName = sanitizeText(raw.stationName, 120);
  if (!stationId || !stationName) { warnings.push(`stations[${i}]: ไม่มี stationId หรือ stationName`); return null; }
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  let latitude = num(raw.latitude), longitude = num(raw.longitude);
  if (latitude !== null && (latitude < -90 || latitude > 90)) { warnings.push(`${stationId}: latitude ผิดช่วง`); latitude = null; }
  if (longitude !== null && (longitude < -180 || longitude > 180)) { warnings.push(`${stationId}: longitude ผิดช่วง`); longitude = null; }
  if ((latitude === null) !== (longitude === null)) { latitude = null; longitude = null; }
  let game: WaterQualityStation['game'] = null;
  if (mode === 'simulation' && isObj(raw.game) && typeof raw.game.x === 'number' && typeof raw.game.z === 'number') {
    game = { zone: sanitizeText(raw.game.zone, 4) ?? '', x: raw.game.x, z: raw.game.z };
  }
  if (mode === 'real' && raw.game) warnings.push(`${stationId}: ข้อมูลจริงห้ามใช้พิกัดโลกเกม (ข้ามฟิลด์ game)`);
  const sampleType = sanitizeText(raw.sampleType, 40);
  // รองรับทั้ง samples[] และแบบย่อ (sampledAt + results ที่ระดับสถานี)
  let samples: WaterQualitySample[] = [];
  if (Array.isArray(raw.samples)) {
    samples = raw.samples.map((s, k) => (isObj(s) ? validateSample(s, `${stationId}/samples[${k}]`, warnings) : null)).filter((s): s is WaterQualitySample => !!s);
  } else if (Array.isArray(raw.results)) {
    const s = validateSample({ sampleId: `${stationId}-1`, sampledAt: raw.sampledAt, analyzedAt: raw.analyzedAt, results: raw.results, sampleType }, stationId, warnings);
    if (s) samples = [s];
  }
  for (const s of samples) s.sampleType ??= sampleType;
  return {
    stationId, stationName, province: sanitizeText(raw.province, 80), district: sanitizeText(raw.district, 80),
    latitude, longitude, game, sampleType, samples,
  };
}

export function validateDataset(raw: unknown, expectedMode: DataMode): ValidationReport {
  const errors: string[] = [], warnings: string[] = [];
  if (!isObj(raw)) return { ok: false, dataset: null, errors: ['ข้อมูลไม่ใช่ JSON object'], warnings };
  if (raw.schemaVersion !== 1) errors.push(`schemaVersion ต้องเป็น 1 (ได้ ${String(raw.schemaVersion).slice(0, 10)})`);
  if (raw.dataMode !== expectedMode) errors.push(`dataMode ต้องเป็น "${expectedMode}" (ได้ "${String(raw.dataMode).slice(0, 20)}")`);
  const source = sanitizeText(raw.source, 200);
  if (!source) errors.push('ต้องระบุ source (แหล่งที่มาของข้อมูล)');
  const publishedAt = isoOrNull(raw.publishedAt), dataAsOf = isoOrNull(raw.dataAsOf);
  if (publishedAt === undefined) errors.push('publishedAt ต้องเป็น ISO 8601 หรือ null');
  if (dataAsOf === undefined) errors.push('dataAsOf ต้องเป็น ISO 8601 หรือ null');
  if (expectedMode === 'real' && !publishedAt) errors.push('ข้อมูลจริงต้องมี publishedAt (วันที่เผยแพร่)');
  if (!Array.isArray(raw.stations)) errors.push('ต้องมี stations เป็น array');
  if (errors.length) return { ok: false, dataset: null, errors, warnings };
  const list = (raw.stations as unknown[]).slice(0, MAX_STATIONS);
  if ((raw.stations as unknown[]).length > MAX_STATIONS) warnings.push(`ตัดจุดตรวจที่เกิน ${MAX_STATIONS} จุด`);
  const stations = list.map((s, i) => validateStation(s, expectedMode, i, warnings)).filter((s): s is WaterQualityStation => !!s);
  const ids = new Set<string>();
  const unique = stations.filter((s) => { if (ids.has(s.stationId)) { warnings.push(`stationId ซ้ำ: ${s.stationId}`); return false; } ids.add(s.stationId); return true; });
  return {
    ok: true, errors, warnings,
    dataset: {
      schemaVersion: 1, dataMode: expectedMode, source: source!, datasetVersion: sanitizeText(raw.datasetVersion, 40),
      publishedAt: publishedAt ?? null, dataAsOf: dataAsOf ?? null, criteriaVersion: sanitizeText(raw.criteriaVersion, 40), stations: unique,
    },
  };
}
