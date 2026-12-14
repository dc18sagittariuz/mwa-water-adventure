import type { DataMode, WaterQualityProvider } from '../WaterQualityTypes';

/**
 * อ่านไฟล์ JSON ที่ export ไว้แล้ว (เช่น จาก Google Sheets ที่อนุมัติแล้ว หรือ Static Hosting)
 * ต้องเป็น HTTPS หรือไฟล์ในเว็บเดียวกัน ไม่ส่ง credential ใด ๆ
 */
export class StaticJsonProvider implements WaterQualityProvider {
  readonly id = 'static-json';
  constructor(private url: string, readonly mode: DataMode = 'real', private timeoutMs = 10000, private fetcher: typeof fetch = (...a) => fetch(...a)) {
    if (!isAllowedUrl(url)) throw new Error('URL ต้องเป็น HTTPS หรือไฟล์ในเว็บเดียวกัน');
  }
  async load(signal?: AbortSignal): Promise<unknown> {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(new Error('timeout')), this.timeoutMs);
    signal?.addEventListener('abort', () => ac.abort(signal.reason));
    try {
      const res = await this.fetcher(this.url, { signal: ac.signal, credentials: 'omit', cache: 'no-cache', headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally { clearTimeout(t); }
  }
}

export function isAllowedUrl(url: string) {
  if (/^https:\/\//i.test(url)) return true;
  // ไฟล์ในเว็บเดียวกัน (path แบบ relative เช่น assets/data/x.json)
  return !/^[a-z][a-z0-9+.-]*:/i.test(url) && !url.startsWith('//');
}
