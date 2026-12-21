import { DEFAULT_LIVE_CONFIG, normalizeLiveConfig, type LiveConfig } from './liveConfig';

/**
 * เก็บสถิติการเล่นแบบไม่ระบุตัวตน ส่งไป Google Apps Script (ดู docs/analytics/ANALYTICS_SETUP.md)
 * - ไม่มี URL ใน public/analytics/config.json = ไม่ส่งอะไรเลย
 * - pid = รหัสสุ่มของเบราว์เซอร์ (localStorage) sid = รหัสรอบการเล่น
 * - ไม่ส่งชื่อผู้เล่น ชื่อบนใบประกาศ หรือข้อมูลส่วนบุคคล
 * - ปิดได้ด้วย ?noanalytics (จำไว้ในเครื่อง) เปิดกลับด้วย ?analytics
 */
export type AnalyticsEvent = 'visit' | 'start' | 'ping' | 'end' | 'accept' | 'step' | 'quest' | 'zone' | 'complete' | 'answer' | 'cert' | 'rate';
interface Queued { e: AnalyticsEvent; d?: string; s?: number; x?: string }

const PID_KEY = 'mwa_analytics_pid';
const OFF_KEY = 'mwa_analytics_off';
const CONFIG_CACHE = 'mwa_live_config';
const PING_EVERY_SEC = 180;
const VERSION = '1';

export function randomId(len = 16) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

/** รหัสสั้นของข้อความคำถาม (เปลี่ยนข้อความ = คำถามใหม่ในสถิติ) */
export function textHash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36).padStart(6, '0').slice(-6);
}

export function detectDevice(): 'desktop' | 'phone' | 'tablet' {
  const touch = matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  if (!touch) return 'desktop';
  return Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
}

const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* โหมดส่วนตัว */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ข้าม */ } },
};

export class Analytics {
  endpoint = '';
  config: LiveConfig = DEFAULT_LIVE_CONFIG;
  private pid = '';
  private sid = randomId();
  private device = 'desktop';
  private queue: Queued[] = [];
  private started = false;
  private sessions = 0;
  private playSec = 0;
  private lastPingAt = 0;
  private sentOnce = new Set<string>();
  private timer = 0;

  get enabled() { return !!this.endpoint; }

  /** โหลด URL ปลายทางและค่าเกมจากหลังบ้าน แล้วนับการเข้าชม 1 ครั้ง */
  async init(): Promise<LiveConfig> {
    const q = new URLSearchParams(location.search);
    if (q.has('noanalytics')) store.set(OFF_KEY, '1');
    if (q.has('analytics')) store.del(OFF_KEY);
    const cached = store.get(CONFIG_CACHE);
    if (cached) { try { this.config = normalizeLiveConfig(JSON.parse(cached)); } catch { /* ข้าม */ } }
    const url = await this.loadEndpoint();
    if (!url) return this.config;
    this.endpoint = url;
    await this.refreshConfig();
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname) && !q.has('analytics');
    if (store.get(OFF_KEY) || local) return this.config; // ยังใช้ค่าเกมได้ แต่ไม่ส่งสถิติ
    this.pid = store.get(PID_KEY) ?? '';
    if (!/^[a-z0-9]{8,32}$/.test(this.pid)) { this.pid = randomId(); store.set(PID_KEY, this.pid); }
    this.device = detectDevice();
    this.track('visit');
    this.flush();
    addEventListener('pagehide', () => this.leave());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.leave(); });
    this.timer = window.setInterval(() => this.flush(), 20_000);
    return this.config;
  }

  private async loadEndpoint() {
    const env = (import.meta.env.VITE_ANALYTICS_URL as string | undefined)?.trim();
    if (env) return env;
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}analytics/config.json`, { cache: 'no-cache' });
      if (!r.ok) return '';
      const j = await r.json() as { endpoint?: unknown };
      const u = typeof j.endpoint === 'string' ? j.endpoint.trim() : '';
      return /^https:\/\//.test(u) ? u : '';
    } catch { return ''; }
  }

  private async refreshConfig() {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(`${this.endpoint}?action=config`, { signal: ctl.signal, credentials: 'omit' });
      clearTimeout(t);
      const j = await r.json() as { ok?: boolean; config?: unknown };
      if (j.ok && j.config) {
        this.config = normalizeLiveConfig(j.config);
        store.set(CONFIG_CACHE, JSON.stringify(this.config));
      }
    } catch { /* ใช้ค่าที่จำไว้ */ }
  }

  private get tracking() { return !!this.pid; }

  track(e: AnalyticsEvent, d?: string, s?: number, x?: string) {
    if (!this.tracking) return;
    const ev: Queued = { e };
    if (d) ev.d = d.replace(/[^\w:]/g, '_').slice(0, 40);
    if (s !== undefined) ev.s = Math.max(0, Math.round(s));
    if (x) ev.x = x.slice(0, 200);
    this.queue.push(ev);
    if (this.queue.length >= 40) this.flush();
  }

  /** ส่งครั้งเดียวต่อรอบการเล่น (เช่น ขั้นตอนภารกิจ) */
  trackOnce(e: AnalyticsEvent, d: string, x?: string) {
    const k = `${e}|${d}`;
    if (this.sentOnce.has(k)) return;
    this.sentOnce.add(k);
    this.track(e, d, undefined, x);
  }

  /** เริ่มเล่น (เกมใหม่ / เล่นต่อ) */
  startSession(kind: 'new' | 'continue') {
    if (!this.tracking) return;
    if (this.sessions++ > 0) { this.leave(); this.sid = randomId(); this.sentOnce.clear(); }
    this.started = true;
    this.playSec = 0;
    this.lastPingAt = performance.now();
    this.track('start', kind);
    this.flush();
  }

  /** เรียกทุกเฟรมขณะเล่น (dt วินาที) */
  tick(dt: number) {
    if (!this.started || document.visibilityState !== 'visible') return;
    this.playSec += Math.min(dt, 1);
    const now = performance.now();
    if (now - this.lastPingAt >= PING_EVERY_SEC * 1000) {
      this.lastPingAt = now;
      this.track('ping', undefined, this.playSec);
      this.flush();
    }
  }

  /** ออกจากหน้า / สลับแอป: ส่งเวลาเล่นล่าสุดทันที */
  private leave() {
    if (this.started) this.track('end', undefined, this.playSec);
    this.flush(true);
  }

  flush(beacon = false) {
    if (!this.endpoint || !this.queue.length || !this.tracking) return;
    const body = JSON.stringify({ v: 1, pid: this.pid, sid: this.sid, device: this.device, ver: VERSION, events: this.queue.splice(0, 50) });
    // text/plain = ไม่มี CORS preflight จึงส่งข้ามโดเมนไป Apps Script ได้
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
    let ok = false;
    try { ok = navigator.sendBeacon?.(this.endpoint, blob) ?? false; } catch { ok = false; }
    if (!ok && !beacon) {
      void fetch(this.endpoint, { method: 'POST', mode: 'no-cors', body, keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).catch(() => undefined);
    }
    if (this.queue.length) this.flush(beacon);
  }

  dispose() { clearInterval(this.timer); }
}

export const analytics = new Analytics();
