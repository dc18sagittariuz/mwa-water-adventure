import { WQ_CONFIG, type WaterQualityRuntimeConfig } from './WaterQualityConfig';
import { WaterQualityCache } from './WaterQualityCache';
import { validateDataset } from './WaterQualityValidator';
import { trData } from '../../localization/runtime';
import { SimulationProvider } from './providers/SimulationProvider';
import { StaticJsonProvider } from './providers/StaticJsonProvider';
import { ApiProvider } from './providers/ApiProvider';
import type { WaterQualitySave } from './WaterQualityScenario';
import type { DataMode, DatasetState, WaterQualityProvider } from './WaterQualityTypes';

export const REAL_UNAVAILABLE_MSG = 'ยังไม่สามารถเรียกดูข้อมูลคุณภาพน้ำจริงได้ในขณะนี้';
export const REAL_DISABLED_MSG = 'ยังไม่ได้เปิดใช้ข้อมูลคุณภาพน้ำจริง ต้องรอแหล่งข้อมูลที่ได้รับอนุญาตให้เผยแพร่จากหน่วยงาน';

/**
 * บริการข้อมูลคุณภาพน้ำ: เลือก Provider ตามโหมด ตรวจ schema แคช และจัดการกรณีออฟไลน์
 * - Data Store ของสองโหมดแยกกันเด็ดขาด: ไม่มีทางที่ข้อมูลจำลองจะถูกแสดงในโหมดข้อมูลจริง
 * - โหมดข้อมูลจริงโหลดเมื่อผู้เล่นเปิดแท็บข้อมูลจริง / แคชหมดอายุ / กด Refresh เท่านั้น (ไม่โหลดตอนเริ่มเกม)
 * - ระบบข้อมูลจริงล้มเหลวได้โดยไม่กระทบเกม ภารกิจ และมินิเกม
 */
export class WaterQualityService {
  private states: Record<DataMode, DatasetState> = {
    simulation: { mode: 'simulation', status: 'loading', dataset: null, fetchedAt: null, warnings: [] },
    real: { mode: 'real', status: 'disabled', dataset: null, fetchedAt: null, warnings: [], message: REAL_DISABLED_MSG },
  };
  private listeners = new Set<(s: DatasetState) => void>();
  private inflight: Partial<Record<DataMode, Promise<DatasetState>>> = {};
  private sim: WaterQualityProvider;
  private real: WaterQualityProvider | null = null;
  private realError: string | null = null;

  constructor(progress: () => WaterQualitySave | undefined, private cfg: WaterQualityRuntimeConfig = WQ_CONFIG, private cache = new WaterQualityCache(), realProvider?: WaterQualityProvider | null) {
    this.sim = new SimulationProvider(progress);
    if (realProvider !== undefined) this.real = realProvider;
    else if (cfg.REAL_DATA_ENABLED && cfg.WATER_QUALITY_DATA_URL) {
      try {
        this.real = cfg.PROVIDER === 'api'
          ? new ApiProvider(cfg.WATER_QUALITY_DATA_URL, { timeoutMs: cfg.REQUEST_TIMEOUT_MS, maxRetries: cfg.MAX_RETRIES })
          : new StaticJsonProvider(cfg.WATER_QUALITY_DATA_URL, 'real', cfg.REQUEST_TIMEOUT_MS);
      } catch (e) { this.realError = (e as Error).message; }
    }
  }

  get realEnabled() { return this.cfg.REAL_DATA_ENABLED && !!this.real; }
  state(mode: DataMode) { return this.states[mode]; }
  onChange(f: (s: DatasetState) => void) { this.listeners.add(f); return () => this.listeners.delete(f); }
  private set(s: DatasetState) { this.states[s.mode] = s; this.listeners.forEach((f) => f(s)); return s; }
  private cacheKey() { return `${this.real?.id ?? 'none'}|${this.cfg.WATER_QUALITY_DATA_URL ?? ''}`; }

  /** โหลดข้อมูลของโหมดนั้น (force = ผู้เล่นกด Refresh) */
  load(mode: DataMode, force = false): Promise<DatasetState> {
    const cur = this.inflight[mode];
    if (cur) return cur;
    const p = (mode === 'simulation' ? this.loadSim() : this.loadReal(force)).finally(() => { delete this.inflight[mode]; });
    this.inflight[mode] = p;
    return p;
  }

  private async loadSim(): Promise<DatasetState> {
    const rep = validateDataset(await this.sim.load(), 'simulation');
    if (!rep.ok) return this.set({ mode: 'simulation', status: 'unavailable', dataset: null, fetchedAt: null, warnings: rep.errors, message: 'ชุดข้อมูลจำลองไม่ถูกต้อง' });
    return this.set({ mode: 'simulation', status: 'ok', dataset: rep.dataset, fetchedAt: Date.now(), warnings: rep.warnings });
  }

  private async loadReal(force: boolean): Promise<DatasetState> {
    if (!this.cfg.REAL_DATA_ENABLED || !this.real) {
      return this.set({ mode: 'real', status: 'disabled', dataset: null, fetchedAt: null, warnings: this.realError ? [this.realError] : [], message: REAL_DISABLED_MSG });
    }
    const key = this.cacheKey();
    const cached = this.cache.get(key);
    if (cached && !force && this.cache.isFresh(cached, this.cfg.WATER_QUALITY_REFRESH_INTERVAL)) {
      return this.set({ mode: 'real', status: 'ok', dataset: trData(cached.dataset), fetchedAt: cached.fetchedAt, warnings: [] });
    }
    this.set({ ...this.states.real, status: 'loading' });
    try {
      const rep = validateDataset(await this.real.load(), 'real');
      if (!rep.ok || !rep.dataset) throw new Error(`ข้อมูลไม่ผ่านการตรวจสอบ: ${rep.errors.join('; ')}`);
      const e = this.cache.set(key, rep.dataset);
      return this.set({ mode: 'real', status: 'ok', dataset: trData(rep.dataset), fetchedAt: e.fetchedAt, warnings: rep.warnings });
    } catch (err) {
      const why = (err as Error)?.message ?? String(err);
      console.warn('[water-quality] โหลดข้อมูลจริงไม่สำเร็จ', why);
      // ใช้ชุดข้อมูลล่าสุดที่ถูกต้อง (ถ้ามี) และแจ้งว่าเป็นข้อมูลเก่า — ไม่ใช้ข้อมูลจำลองแทนเด็ดขาด
      if (cached) return this.set({ mode: 'real', status: 'stale', dataset: trData(cached.dataset), fetchedAt: cached.fetchedAt, warnings: [why], message: 'แสดงข้อมูลชุดล่าสุดที่ดึงได้ (อาจไม่เป็นปัจจุบัน) ลองกดรีเฟรชอีกครั้ง' });
      return this.set({ mode: 'real', status: 'unavailable', dataset: null, fetchedAt: null, warnings: [why], message: REAL_UNAVAILABLE_MSG });
    }
  }
}

let shared: WaterQualityService | null = null;
/** บริการกลางของเกม (สร้างครั้งแรกเมื่อสร้าง Zone F หรือเปิดแผนที่) */
export function waterQualityService(progress?: () => WaterQualitySave | undefined) {
  if (!shared) shared = new WaterQualityService(progress ?? (() => undefined));
  return shared;
}
