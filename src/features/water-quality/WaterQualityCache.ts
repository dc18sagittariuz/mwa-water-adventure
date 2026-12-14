import type { WaterQualityDataset } from './WaterQualityTypes';

/**
 * แคชชุดข้อมูลจริงที่ผ่านการตรวจแล้ว (Last Known Valid Dataset)
 * - เก็บเฉพาะข้อมูลโหมด real ที่ผ่าน validateDataset แล้ว ไม่เก็บข้อมูลจำลองหรือข้อมูลผู้เล่น
 * - แยก key จากเซฟเกม เพื่อไม่ให้ข้อมูลจริงปนกับผลตรวจของผู้เล่น
 * - ไม่มีความลับหรือข้อมูลส่วนบุคคล (เป็นข้อมูลสาธารณะที่ดาวน์โหลดมาแล้ว)
 */
export interface CacheEntry { dataset: WaterQualityDataset; fetchedAt: number; key: string }

export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

const PREFIX = 'mwa_wq_real_cache_v1:';

function defaultStore(): KeyValueStore | null {
  try { const s = globalThis.localStorage; const t = '__mwa_wq__'; s.setItem(t, '1'); s.removeItem(t); return s; } catch { return null; }
}

export class WaterQualityCache {
  private mem = new Map<string, CacheEntry>();
  constructor(private store: KeyValueStore | null = defaultStore(), private now: () => number = () => Date.now()) {}

  get(key: string): CacheEntry | null {
    const m = this.mem.get(key);
    if (m) return m;
    if (!this.store) return null;
    try {
      const raw = this.store.getItem(PREFIX + key);
      if (!raw) return null;
      const e = JSON.parse(raw) as CacheEntry;
      if (!e?.dataset || e.dataset.dataMode !== 'real' || typeof e.fetchedAt !== 'number') return null;
      this.mem.set(key, e);
      return e;
    } catch { return null; }
  }

  set(key: string, dataset: WaterQualityDataset) {
    if (dataset.dataMode !== 'real') throw new Error('แคชนี้รับเฉพาะข้อมูลจริงที่ผ่านการตรวจแล้ว');
    const e: CacheEntry = { dataset, fetchedAt: this.now(), key };
    this.mem.set(key, e);
    try { this.store?.setItem(PREFIX + key, JSON.stringify(e)); } catch { /* พื้นที่เต็ม: ใช้แคชในหน่วยความจำ */ }
    return e;
  }

  isFresh(e: CacheEntry, ttlMinutes: number) { return this.now() - e.fetchedAt < ttlMinutes * 60_000; }
  clear(key: string) { this.mem.delete(key); try { this.store?.removeItem(PREFIX + key); } catch { /* ignore */ } }
}
