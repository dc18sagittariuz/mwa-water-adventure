import { isAllowedUrl } from './StaticJsonProvider';
import type { WaterQualityProvider } from '../WaterQualityTypes';

/**
 * Adapter สำหรับ API ทางการในอนาคต (ยังไม่มี endpoint จริง — ผู้ดูแลระบบต้องเป็นผู้กำหนด)
 * - HTTPS เท่านั้น, ไม่ส่ง cookie/credential, ไม่มี API key ในหน้าเว็บ (ถ้าต้องใช้ความลับ ให้ผ่าน Backend Proxy)
 * - Timeout ต่อคำขอ, ลองใหม่แบบ exponential backoff ที่มีเพดาน, รองรับหลายหน้า (nextPage)
 * - คืน JSON ดิบ ให้ Service ตรวจ schema ก่อนใช้ทุกครั้ง
 *
 * รูปแบบที่รองรับ:
 *   1) ชุดข้อมูลเต็ม (WaterQualityDataset) ในคำขอเดียว
 *   2) แบ่งหน้า: { ...ส่วนหัวของชุดข้อมูล, stations: [...], nextPage: "https://…?page=2" | null }
 */
export interface ApiOptions { timeoutMs?: number; maxRetries?: number; baseDelayMs?: number; maxDelayMs?: number; maxPages?: number; fetcher?: typeof fetch; sleep?: (ms: number) => Promise<void> }

export class ApiProvider implements WaterQualityProvider {
  readonly id = 'api';
  readonly mode = 'real' as const;
  private o: Required<ApiOptions>;
  constructor(private url: string, opts: ApiOptions = {}) {
    if (!/^https:\/\//i.test(url) || !isAllowedUrl(url)) throw new Error('API endpoint ต้องเป็น HTTPS');
    this.o = {
      timeoutMs: 10000, maxRetries: 3, baseDelayMs: 500, maxDelayMs: 8000, maxPages: 50,
      fetcher: (...a) => fetch(...a), sleep: (ms) => new Promise((r) => setTimeout(r, ms)), ...opts,
    };
  }

  /** ดึงหนึ่งหน้า พร้อม timeout และลองใหม่ (ไม่ลองใหม่เมื่อเป็นข้อผิดพลาดฝั่งผู้ขอ 4xx ยกเว้น 408/429) */
  async fetchPage(url: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    let last: unknown;
    for (let attempt = 0; attempt <= this.o.maxRetries; attempt++) {
      if (signal?.aborted) throw signal.reason ?? new Error('aborted');
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(new Error('timeout')), this.o.timeoutMs);
      const onAbort = () => ac.abort(signal?.reason);
      signal?.addEventListener('abort', onAbort);
      try {
        const res = await this.o.fetcher(url, { signal: ac.signal, credentials: 'omit', headers: { Accept: 'application/json' } });
        if (!res.ok) {
          const retryable = res.status >= 500 || res.status === 408 || res.status === 429;
          last = new Error(`HTTP ${res.status}`);
          if (!retryable) throw last;
        } else {
          const j = await res.json();
          if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('รูปแบบข้อมูลไม่ถูกต้อง');
          return j as Record<string, unknown>;
        }
      } catch (e) {
        last = e;
        if (e instanceof Error && /^HTTP 4/.test(e.message) && !/^HTTP 4(08|29)/.test(e.message)) throw e;
        if (signal?.aborted) throw e;
      } finally {
        clearTimeout(t);
        signal?.removeEventListener('abort', onAbort);
      }
      if (attempt < this.o.maxRetries) await this.o.sleep(Math.min(this.o.maxDelayMs, this.o.baseDelayMs * 2 ** attempt));
    }
    throw last instanceof Error ? last : new Error('ดึงข้อมูลไม่สำเร็จ');
  }

  async load(signal?: AbortSignal): Promise<unknown> {
    const first = await this.fetchPage(this.url, signal);
    const stations = Array.isArray(first.stations) ? [...first.stations] : [];
    let next = typeof first.nextPage === 'string' ? first.nextPage : null;
    const seen = new Set([this.url]);
    for (let p = 1; next && p < this.o.maxPages; p++) {
      if (!/^https:\/\//i.test(next) || seen.has(next)) break;
      seen.add(next);
      const page = await this.fetchPage(next, signal);
      if (Array.isArray(page.stations)) stations.push(...page.stations);
      next = typeof page.nextPage === 'string' ? page.nextPage : null;
    }
    const { nextPage: _n, ...head } = first;
    void _n;
    return { ...head, stations };
  }
}
