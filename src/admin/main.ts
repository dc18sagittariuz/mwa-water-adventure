import './admin.css';
import { QUESTS } from '../config/quests';
import { ZONE_DEFS } from '../world/config/zoneDefinitions';
import { DEFAULT_LIVE_CONFIG, normalizeLiveConfig, type LiveConfig } from '../analytics/liveConfig';
import type { Stats } from './types';
import { barList, columnChart, esc, fmt, heatmap, hideTip, lineChart, thaiDate, WEEKDAYS } from './charts';
import { buildXlsx, type Cell, type SheetData } from './xlsx';
import { demoPrizeCall, renderPrize, type PrizeCall, type PrizeReply } from './prize';
import { DEFAULT_CONSENT } from '../prize/consent';

/* ================================================================== สถานะ */
const LS_ENDPOINT = 'mwa_admin_endpoint';
const LS_KEY = 'mwa_admin_key';
const app = document.getElementById('admin')!;
const demo = new URLSearchParams(location.search).has('demo');
let endpoint = '';
let key = '';
let days = 30;
let stats: Stats | null = null;
let live: LiveConfig = DEFAULT_LIVE_CONFIG;
/** Code.gs ที่ติดตั้งไว้รองรับลุ้นรางวัลแล้วหรือยัง (เวอร์ชันเก่าไม่มีช่อง prize ในค่าเกม) */
let prizeReady = true;
const hasPrize = (cfg: unknown) => !!cfg && typeof cfg === 'object' && 'prize' in cfg;
let demoPrize: PrizeCall | null = null;

const store = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k) ?? ''; } catch { return ''; } },
  set: (k: string, v: string, remember: boolean) => { try { (remember ? localStorage : sessionStorage).setItem(k, v); (remember ? sessionStorage : localStorage).removeItem(k); } catch { /* ข้าม */ } },
  clear: (k: string) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* ข้าม */ } },
};

const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const colors = () => ({
  s1: css('--series-1'), s2: css('--series-2'),
  ramp: [css('--cell-empty'), ...[1, 2, 3, 4, 5, 6].map((i) => css(`--seq-${i}`))],
});

const questName = (id: string) => {
  const q = QUESTS.find((x) => x.id === id);
  if (!q) return id;
  return q.kind === 'main' ? `${String(q.number).padStart(2, '0')} ${q.titleTh}` : `ย่อย: ${q.titleTh}`;
};
const minutes = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${fmt(h)} ชม. ${m} นาที` : `${m} นาที`;
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const DEVICE_TH: Record<string, string> = { desktop: 'คอมพิวเตอร์', phone: 'มือถือ', tablet: 'แท็บเล็ต' };

/* ================================================================== เรียก API */
async function loadEndpointDefault() {
  try {
    const r = await fetch('./analytics/config.json', { cache: 'no-cache' });
    const j = await r.json() as { endpoint?: string };
    return typeof j.endpoint === 'string' ? j.endpoint.trim() : '';
  } catch { return ''; }
}

const TIMEOUT_MS = 45_000;
const ENDPOINT_RE = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/;

class OldScriptError extends Error {}

/**
 * เรียกแบบ JSONP (แท็ก <script>) ใช้เป็นวิธีหลักเพราะ Safari บางเครื่องค้างเมื่อใช้ fetch ข้ามโดเมนไป script.google.com
 * (คำขอไม่ถึง Apps Script เลย) แต่การโหลดสคริปต์แบบปกติไม่ติดปัญหานี้
 * Code.gs เวอร์ชันเก่าไม่รองรับ callback หรือโหลดไม่ได้ จะโยน OldScriptError เพื่อกลับไปใช้ fetch
 */
function jsonp<T>(url: string, timeoutMs = TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const name = `__mwaCb${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const w = window as unknown as Record<string, unknown>;
    const el = document.createElement('script');
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      delete w[name];
      el.remove();
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error(`Apps Script ไม่ตอบภายใน ${timeoutMs / 1000} วินาที ลองกดเข้าสู่ระบบอีกครั้ง หรือเปิดด้วย Chrome`))), timeoutMs);
    w[name] = (data: T) => finish(() => resolve(data));
    el.async = true;
    el.referrerPolicy = 'no-referrer';
    el.src = `${url}${url.includes('?') ? '&' : '?'}callback=${name}`;
    // โหลดเสร็จแต่ไม่เรียก callback = โค้ดใน Apps Script ยังเป็นเวอร์ชันเก่า
    el.onload = () => setTimeout(() => finish(() => reject(new OldScriptError('old'))), 50);
    // โหลดไม่ได้ (โค้ดเก่าตอบเป็น JSON ซึ่งเบราว์เซอร์ไม่ยอมรันเป็นสคริปต์ หรือเชื่อมต่อไม่ได้) ให้ลอง fetch ต่อ ซึ่งบอกสาเหตุได้ละเอียดกว่า
    el.onerror = () => finish(() => reject(new OldScriptError('load_error')));
    document.head.appendChild(el);
  });
}

let scriptIsOld = false;
/** เรียก Apps Script: JSONP ก่อน ถ้าโค้ดใน Apps Script ยังเก่าจึงใช้ fetch */
async function api<T>(url: string): Promise<T> {
  checkEndpoint();
  if (!scriptIsOld) {
    try { return await jsonp<T>(url); } catch (err) {
      if (!(err instanceof OldScriptError)) throw err;
      scriptIsOld = true;
    }
  }
  return callApi<T>(url);
}

function checkEndpoint() {
  if (!ENDPOINT_RE.test(endpoint)) {
    throw new Error(/\/dev$/.test(endpoint)
      ? 'URL นี้เป็นแบบทดสอบ (/dev) ใช้ได้เฉพาะเจ้าของ ให้ใช้ URL ที่ลงท้ายด้วย /exec จาก "การทำให้ใช้งานได้ > จัดการการทำให้ใช้งานได้"'
      : 'URL ไม่ถูกรูปแบบ ต้องเป็น https://script.google.com/macros/s/.../exec');
  }
}

/** เรียก Apps Script ด้วย fetch แบบมีเวลาจำกัด และแปลข้อผิดพลาดเป็นภาษาไทยพร้อมวิธีแก้ */
async function callApi<T>(url: string, init: RequestInit = {}): Promise<T> {
  checkEndpoint();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let r: Response;
  try {
    r = await fetch(url, { credentials: 'omit', ...init, signal: ctl.signal });
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error)?.name === 'AbortError') throw new Error(`Apps Script ไม่ตอบภายใน ${TIMEOUT_MS / 1000} วินาที ลองกดเข้าสู่ระบบอีกครั้ง ถ้ายังไม่ได้ให้เปิด Apps Script > การดำเนินการ (Executions) ดูว่ามีข้อผิดพลาดหรือไม่`);
    throw new Error('เชื่อมต่อ Apps Script ไม่ได้ หรือสคริปต์ทำงานผิดพลาด ตรวจ 3 อย่าง: (1) "ผู้ที่มีสิทธิ์เข้าถึง" ของเว็บแอปเป็น "ทุกคน" (2) สคริปต์สร้างจากใน Google Sheet (ส่วนขยาย > Apps Script) ไม่ใช่โปรเจกต์แยก (3) กดเรียกใช้ setup และอนุญาตสิทธิ์แล้ว ดูข้อผิดพลาดได้ที่ Apps Script > การดำเนินการ');
  }
  const text = await r.text().finally(() => clearTimeout(timer));
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Apps Script ตอบกลับไม่ใช่ข้อมูล อาจยังไม่ได้กดเรียกใช้ setup เพื่ออนุญาตสิทธิ์ หรือโค้ดในสคริปต์มีข้อผิดพลาด (ดูที่ Apps Script > การดำเนินการ)');
  }
}

async function fetchStats(fresh = false): Promise<void> {
  if (demo) {
    const { demoStats } = await import('./demo');
    stats = demoStats(days);
    return;
  }
  const u = `${endpoint}?action=stats&days=${days}&key=${encodeURIComponent(key)}${fresh ? '&fresh=1' : ''}`;
  const j = await api<{ ok: boolean; error?: string; stats?: Stats; config?: unknown }>(u);
  if (!j.ok) throw new Error(j.error === 'bad_key' ? 'รหัสผู้ดูแลไม่ถูกต้อง (ตัวพิมพ์เล็ก/ใหญ่และช่องว่างมีผล)' : j.error === 'admin_key_not_set' ? 'ยังไม่ได้ตั้ง ADMIN_KEY ใน Apps Script (การตั้งค่าโปรเจกต์ > คุณสมบัติของสคริปต์)' : j.error === 'unknown_action' ? 'โค้ดใน Apps Script ไม่ใช่เวอร์ชันล่าสุด ให้วาง Code.gs ใหม่แล้วทำให้ใช้งานได้เป็นเวอร์ชันใหม่' : `เรียกข้อมูลไม่สำเร็จ (${j.error ?? 'ไม่ทราบสาเหตุ'})`);
  if (!j.stats) throw new Error('Apps Script ไม่ได้ส่งสถิติกลับมา ให้วาง Code.gs เวอร์ชันล่าสุดแล้วทำให้ใช้งานได้เป็นเวอร์ชันใหม่');
  stats = j.stats!;
  live = normalizeLiveConfig(j.config);
  prizeReady = hasPrize(j.config);
}

async function saveConfig(cfg: LiveConfig): Promise<LiveConfig> {
  if (demo) return { ...cfg, updatedAt: Date.now() };
  checkEndpoint();
  const j = scriptIsOld
    ? await callApi<{ ok: boolean; error?: string; config?: unknown }>(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ type: 'config', key, config: cfg }) })
    : await jsonp<{ ok: boolean; error?: string; config?: unknown }>(`${endpoint}?action=saveConfig&key=${encodeURIComponent(key)}&config=${encodeURIComponent(JSON.stringify(cfg))}`);
  if (!j.ok) throw new Error(j.error === 'bad_key' ? 'รหัสผู้ดูแลไม่ถูกต้อง' : `บันทึกไม่สำเร็จ (${j.error})`);
  prizeReady = hasPrize(j.config);
  return normalizeLiveConfig(j.config);
}

/** รายชื่อลุ้นรางวัล: ใช้ JSONP ครั้งเดียว ไม่ลองซ้ำเอง เพราะเรียกสุ่มซ้ำ = ได้ผู้โชคดีเพิ่ม */
const prizeCall: PrizeCall = async (params) => {
  if (demo) return (demoPrize ??= demoPrizeCall())(params);
  checkEndpoint();
  if (scriptIsOld || !prizeReady) return { ok: false, error: 'unknown_action' };
  try {
    return await jsonp<PrizeReply>(`${endpoint}?${new URLSearchParams({ ...params, key })}`);
  } catch (err) {
    if (err instanceof OldScriptError) throw new Error('เชื่อมต่อ Apps Script ไม่ได้ ลองรีเฟรชหน้า');
    throw err;
  }
};

/* ================================================================== หน้าเข้าสู่ระบบ */
async function showLogin(error = '') {
  const saved = store.get(LS_ENDPOINT) || await loadEndpointDefault();
  app.innerHTML = `
    <main class="login">
      <form class="login-card">
        <div class="brand">💧 <b>MWA Water Adventure</b><span>ระบบหลังบ้าน</span></div>
        <h1>เข้าสู่ระบบผู้ดูแล</h1>
        ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}
        <label>URL ของ Apps Script (ลงท้าย /exec)<input name="endpoint" type="url" required placeholder="https://script.google.com/macros/s/.../exec" value="${esc(saved)}"></label>
        <label>รหัสผู้ดูแล (ADMIN_KEY)<input name="key" type="password" required autocomplete="current-password"></label>
        <label class="check"><input name="remember" type="checkbox"> จำไว้ในเครื่องนี้</label>
        <button class="btn primary" type="submit">เข้าสู่ระบบ</button>
        <p class="wait muted hidden" role="status">กำลังเชื่อมต่อ Apps Script ครั้งแรกอาจใช้เวลา 5–20 วินาที</p>
        <p class="muted small">ตรวจการเชื่อมต่อ: <a href="#" id="health">เปิด URL ทดสอบ</a> ถ้าขึ้น <code>{"ok":true}</code> แปลว่าเว็บแอปใช้งานได้</p>
        <p class="muted">ยังไม่ได้ติดตั้ง? ดูคู่มือ <code>docs/analytics/ANALYTICS_SETUP.md</code> • <a href="?demo">ดูตัวอย่างด้วยข้อมูลจำลอง</a></p>
      </form>
    </main>`;
  const f = app.querySelector('form')!;
  app.querySelector('#health')!.addEventListener('click', (e) => {
    e.preventDefault();
    const u = String(new FormData(f).get('endpoint') ?? '').trim();
    if (u) window.open(`${u}?action=health`, '_blank', 'noopener');
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    endpoint = String(fd.get('endpoint')).trim();
    key = String(fd.get('key'));
    const remember = fd.get('remember') === 'on';
    const btn = f.querySelector('button')!;
    btn.disabled = true; btn.textContent = 'กำลังตรวจสอบ...';
    const wait = f.querySelector('.wait')!;
    const slow = setTimeout(() => wait.classList.remove('hidden'), 4000);
    try {
      await fetchStats(true);
      store.set(LS_ENDPOINT, endpoint, true);
      store.set(LS_KEY, key, remember);
      renderDashboard();
    } catch (err) {
      void showLogin(err instanceof Error ? err.message : String(err));
    } finally {
      clearTimeout(slow);
    }
  });
}

/* ================================================================== แดชบอร์ด */
function renderDashboard() {
  if (!stats) return;
  const s = stats;
  const t = s.totals;
  app.innerHTML = `
    <header class="top">
      <div class="brand">💧 <b>MWA Water Adventure</b><span>ระบบหลังบ้าน</span>${demo ? '<em class="demo-badge">ข้อมูลจำลอง (ตัวอย่าง)</em>' : ''}</div>
      <nav class="tabs" aria-label="หมวด">
        <a href="#overview">ภาพรวม</a><a href="#time">เวลาเล่น</a><a href="#quests">ภารกิจ</a><a href="#quiz">แบบทดสอบ</a><a href="#certs">ใบประกาศ</a><a href="#rating">ความพึงพอใจ</a><a href="#prize">ลุ้นรางวัล</a><a href="#settings">ตั้งค่าเกม</a>
      </nav>
      <div class="filters">
        <label>ช่วงเวลา <select id="days">${[[1, 'วันนี้'], [7, '7 วัน'], [30, '30 วัน'], [90, '90 วัน'], [365, '1 ปี']].map(([v, l]) => `<option value="${v}"${v === days ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <button class="btn" id="refresh" title="ดึงข้อมูลล่าสุด">↻ รีเฟรช</button>
        <button class="btn" id="xlsx">⬇ Excel</button>
        <button class="btn" id="pdf">🖨 PDF</button>
        ${demo ? '<a class="btn ghost" href="./admin.html">ออกจากตัวอย่าง</a>' : '<button class="btn ghost" id="logout">ออกจากระบบ</button>'}
      </div>
    </header>
    ${scriptIsOld && !demo ? '<p class="range warn-line">⚠️ โค้ดใน Apps Script เป็นเวอร์ชันเก่า Safari อาจเข้าหน้านี้ไม่ได้ ให้วาง Code.gs เวอร์ชันล่าสุดแล้วทำให้ใช้งานได้เป็นเวอร์ชันใหม่ (ดูคู่มือ ANALYTICS_SETUP.md)</p>' : ''}
    <p class="range">ข้อมูลวันที่ ${esc(thaiDate(s.from))} ถึง ${esc(thaiDate(s.to))} • อัปเดต ${new Date(s.generatedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })} น. (เวลาไทย)</p>

    <section id="overview">
      <h2>ภาพรวม</h2>
      <div class="kpis">
        ${kpi('ผู้เข้าชม', fmt(t.visitors), `ใหม่ ${fmt(t.newVisitors)} คน`)}
        ${kpi('ผู้เล่น', fmt(t.players), `${pct(t.players, t.visitors)}% ของผู้เข้าชมกดเล่น`)}
        ${kpi('ผู้เล่นใหม่', fmt(t.newPlayers), `กลับมาเล่นซ้ำ ${fmt(t.returningPlayers)} คน`)}
        ${kpi('ออนไลน์ตอนนี้', fmt(t.onlineNow), `กำลังเล่น ${fmt(t.playingNow)} คน`, 'live')}
        ${kpi('เวลาเล่นรวม', minutes(t.playSeconds), `${fmt(t.sessions)} รอบการเล่น`)}
        ${kpi('เวลาเล่นเฉลี่ย / คน', minutes(t.avgPlayerSeconds), `เฉลี่ย ${minutes(t.avgSessionSeconds)} ต่อรอบ`)}
        ${kpi('เล่นจบเกม', fmt(t.completed), `${pct(t.completed, t.players)}% ของผู้เล่น`)}
        ${kpi('ใบประกาศที่พิมพ์', fmt(t.certificates), `${s.certificates.filter((c) => c.org).length} โรงเรียน/หน่วยงาน`)}
        ${kpi('ความพึงพอใจ', t.ratings ? `${t.avgRating.toFixed(1)} / 5` : '–', `${fmt(t.ratings)} คนให้คะแนน`)}
      </div>
      <div class="card"><h3>ผู้เข้าชมและผู้เล่นรายวัน</h3><div id="c-daily"></div>
        <details><summary>ดูเป็นตาราง</summary><div class="table-wrap">${dailyTable(s)}</div></details></div>
      <div class="grid2">
        <div class="card"><h3>อุปกรณ์ที่ใช้เล่น</h3><div id="c-devices"></div></div>
        <div class="card"><h3>โซนที่ผู้เล่นไปถึง</h3><div id="c-zones"></div></div>
      </div>
    </section>

    <section id="time">
      <h2>ช่วงเวลาที่เล่น</h2>
      <div class="card"><h3>รอบการเล่นตามวันในสัปดาห์และชั่วโมง <small>(เวลาไทย)</small></h3><div id="c-heat"></div></div>
      <div class="grid2">
        <div class="card"><h3>เริ่มเล่นรายชั่วโมง</h3><div id="c-hours"></div></div>
        <div class="card"><h3>นาทีที่เล่นรวมต่อวัน</h3><div id="c-minutes"></div></div>
      </div>
    </section>

    <section id="quests">
      <h2>ภารกิจ และจุดที่ผู้เล่นเลิกเล่น</h2>
      <p class="note">"เลิกเล่นที่นี่" = ผู้เล่นที่ไม่กลับมาเกิน ${s.inactiveDays} วัน และค้างอยู่ที่ภารกิจนั้น (ยังไม่จบเกม) กดแถวเพื่อดูว่าค้างขั้นตอนไหน</p>
      <div class="callouts" id="drop-callouts"></div>
      <div class="card"><h3>ภารกิจหลัก</h3><div id="t-main"></div></div>
      <div class="card"><h3>ภารกิจย่อย</h3><div id="t-side"></div></div>
    </section>

    <section id="quiz">
      <h2>แบบทดสอบ: ข้อที่ตอบผิดบ่อย</h2>
      <p class="note">เรียงตาม % ผู้เล่นที่ตอบผิดในครั้งแรก (ในเกมตอบใหม่ได้จนถูก) พร้อมตัวเลือกผิดที่ถูกเลือกบ่อยที่สุด</p>
      <div class="card" id="t-quiz"></div>
    </section>

    <section id="certs">
      <h2>ใบประกาศ Water Guardian ที่ออก</h2>
      <p class="note">นับเมื่อผู้เล่นกดพิมพ์ / บันทึก PDF ใบประกาศ (1 คนนับ 1 ครั้งต่อหน่วยงาน) ชื่อหน่วยงานผู้เล่นพิมพ์เอง</p>
      <div class="card" id="t-certs"></div>
    </section>

    <section id="rating">
      <h2>ความพึงพอใจ</h2>
      <div class="grid2">
        <div class="card"><h3>คะแนน</h3><div class="hero-num">${t.ratings ? t.avgRating.toFixed(2) : '–'}<small> / 5 จาก ${fmt(t.ratings)} คน</small></div><div id="c-rating"></div></div>
        <div class="card"><h3>ความคิดเห็นล่าสุด <select id="cfilter" aria-label="กรองตามคะแนน"><option value="0">ทุกคะแนน</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${n} คะแนน</option>`).join('')}</select></h3><div id="comments" class="comments"></div></div>
      </div>
    </section>

    <section id="prize" class="no-print">
      <h2>ลุ้นรางวัล: ผู้ที่ทำครบทุกภารกิจ</h2>
      <p class="note">ผู้เล่นกรอกเองหลังทำภารกิจหลักและย่อยครบ แสดงทุกรายการไม่ขึ้นกับช่วงเวลาด้านบน • เป็นข้อมูลส่วนบุคคล และควรตรวจตัวตนก่อนมอบรางวัล ${live.prize.enabled || demo ? '' : '• <b>ตอนนี้ยังไม่เปิดรับลงทะเบียน</b> เปิดได้ที่ <a href="#settings">ตั้งค่าเกม</a>'}</p>
      <div class="card" id="prize-box"></div>
    </section>

    <section id="settings" class="no-print">
      <h2>ตั้งค่าเกม (มีผลทันทีโดยไม่ต้องแก้โค้ด)</h2>
      <div class="card" id="settings-form"></div>
    </section>
    <footer class="foot">สถิติเก็บแบบไม่ระบุตัวตน: ไม่มีชื่อ อีเมล หรือ IP ของผู้เล่น (รายชื่อลุ้นรางวัลเก็บแยกและไม่เชื่อมกับสถิติ) • ผู้เล่นปิดการเก็บสถิติได้ด้วย <code>?noanalytics</code></footer>`;

  drawCharts();
  renderQuests();
  renderQuiz();
  renderCerts();
  renderComments();
  renderSettings();
  void renderPrize(app.querySelector<HTMLElement>('#prize-box')!, prizeCall, downloadXlsx);

  app.querySelector<HTMLSelectElement>('#days')!.addEventListener('change', async (e) => { days = Number((e.target as HTMLSelectElement).value); await reload(false); });
  app.querySelector('#refresh')!.addEventListener('click', () => reload(true));
  app.querySelector('#xlsx')!.addEventListener('click', exportXlsx);
  app.querySelector('#pdf')!.addEventListener('click', () => { document.querySelectorAll('details').forEach((d) => d.setAttribute('open', '')); window.print(); });
  app.querySelector('#logout')?.addEventListener('click', () => { store.clear(LS_KEY); key = ''; stats = null; void showLogin(); });
  app.querySelector<HTMLSelectElement>('#cfilter')!.addEventListener('change', renderComments);
}

function kpi(label: string, value: string, sub: string, cls = '') {
  return `<div class="kpi ${cls}"><span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(sub)}</small></div>`;
}

function dailyTable(s: Stats) {
  return `<table><thead><tr><th>วันที่</th><th>ผู้เข้าชม</th><th>ผู้เล่น</th><th>ผู้เล่นใหม่</th><th>รอบการเล่น</th><th>นาทีที่เล่น</th></tr></thead><tbody>${[...s.daily].reverse().map((d) => `<tr><td>${esc(thaiDate(d.date))}</td><td>${fmt(d.visitors)}</td><td>${fmt(d.players)}</td><td>${fmt(d.newPlayers)}</td><td>${fmt(d.sessions)}</td><td>${fmt(d.playMinutes)}</td></tr>`).join('')}</tbody></table>`;
}

function drawCharts() {
  const s = stats!;
  const c = colors();
  const dates = s.daily.map((d) => d.date);
  lineChart(app.querySelector('#c-daily')!, dates, [
    { name: 'ผู้เข้าชม', color: c.s1, values: s.daily.map((d) => d.visitors) },
    { name: 'ผู้เล่น', color: c.s2, values: s.daily.map((d) => d.players) },
  ]);
  const dev = s.devices;
  const devTotal = dev.desktop + dev.phone + dev.tablet;
  barList(app.querySelector('#c-devices')!, (['desktop', 'phone', 'tablet'] as const).map((k) => ({ label: DEVICE_TH[k], value: dev[k], note: `${pct(dev[k], devTotal)}%` })), c.s1, { unit: 'คน' });
  barList(app.querySelector('#c-zones')!, ZONE_DEFS.map((z) => ({ label: `Zone ${z.id} ${z.shortTh}`, value: s.zones[z.id] ?? 0, note: `${pct(s.zones[z.id] ?? 0, s.totals.players)}%` })), c.s1, { max: Math.max(1, s.totals.players), unit: 'คน' });
  heatmap(app.querySelector('#c-heat')!, s.heatmap, c.ramp);
  const hours = s.startHours.map((_, h) => `${String(h).padStart(2, '0')}`);
  columnChart(app.querySelector('#c-hours')!, hours, s.startHours, c.s1, (i) => `<b>${hours[i]}:00–${hours[i]}:59 น.</b><div>เริ่มเล่น <b>${fmt(s.startHours[i])}</b> รอบ</div>`, { labelEvery: 3 });
  columnChart(app.querySelector('#c-minutes')!, s.daily.map((d) => { const [, m, dd] = d.date.split('-'); return `${Number(dd)}/${Number(m)}`; }), s.daily.map((d) => d.playMinutes), c.s1, (i) => `<b>${esc(thaiDate(s.daily[i].date))}</b><div>เล่นรวม <b>${fmt(s.daily[i].playMinutes)}</b> นาที</div><div>${fmt(s.daily[i].sessions)} รอบการเล่น</div>`);
  const dist = s.rating.distribution;
  barList(app.querySelector('#c-rating')!, [5, 4, 3, 2, 1].map((n) => ({ label: `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`, value: dist[n - 1] ?? 0, note: `${pct(dist[n - 1] ?? 0, s.totals.ratings)}%` })), c.s1, { unit: 'คน' });
}

function renderQuests() {
  const s = stats!;
  const q = s.quests;
  const c = colors();
  const main = QUESTS.filter((x) => x.kind === 'main').sort((a, b) => a.number - b.number);
  const side = QUESTS.filter((x) => x.kind === 'side');
  const players = Math.max(1, s.totals.players);
  const dropRows = Object.entries(q.dropped).filter(([k]) => k !== '_between').sort((a, b) => b[1] - a[1]);
  const top = dropRows[0];
  app.querySelector('#drop-callouts')!.innerHTML = [
    top ? `<div class="callout warn"><b>${fmt(top[1])} คน</b> เลิกเล่นที่ <b>${esc(questName(top[0]))}</b> มากที่สุด</div>` : '',
    `<div class="callout"><b>${fmt(q.droppedBeforeFirst)} คน</b> เลิกเล่นก่อนรับภารกิจแรก</div>`,
    `<div class="callout"><b>${fmt(q.inactivePlayers)} คน</b> ไม่ได้กลับมาเล่นเกิน ${s.inactiveDays} วัน (ยังไม่จบเกม)</div>`,
  ].join('');
  const table = (list: typeof QUESTS, host: string) => {
    const el = app.querySelector(host)!;
    el.innerHTML = `<div class="table-wrap"><table class="quest-table"><thead><tr><th>ภารกิจ</th><th>สำเร็จ / ผู้เล่น</th><th>รับ</th><th>สำเร็จ</th><th>สำเร็จจากที่รับ</th><th>เลิกเล่นที่นี่</th><th>เวลาที่ใช้ (มัธยฐาน)</th></tr></thead><tbody></tbody></table></div>`;
    const body = el.querySelector('tbody')!;
    for (const def of list) {
      const acc = q.accepted[def.id] ?? 0, done = q.completed[def.id] ?? 0, drop = q.dropped[def.id] ?? 0;
      const tr = document.createElement('tr');
      tr.className = 'qrow';
      tr.tabIndex = 0;
      tr.innerHTML = `<td><span class="caret">▸</span> ${esc(questName(def.id))}</td><td class="bar-cell"><span class="bl-track"><i style="width:${pct(done, players)}%;background:${c.s1}"></i></span></td><td>${fmt(acc)}</td><td>${fmt(done)}</td><td>${acc ? `${pct(done, acc)}%` : '–'}</td><td>${drop ? `<span class="drop">${fmt(drop)}</span>` : '0'}</td><td>${q.medianMinutes[def.id] !== undefined ? `${q.medianMinutes[def.id]} นาที` : '–'}</td>`;
      const detail = document.createElement('tr');
      detail.className = 'qdetail hidden';
      const td = document.createElement('td');
      td.colSpan = 7;
      detail.appendChild(td);
      const toggle = () => {
        const open = detail.classList.toggle('hidden') === false;
        tr.querySelector('.caret')!.textContent = open ? '▾' : '▸';
        if (open && !td.childElementCount) {
          const rows = def.objectives.map((o, i) => ({ label: `${i + 1}. ${o.text}`, value: s.steps[`${def.id}:${o.id}`] ?? 0, sub: true }));
          td.innerHTML = '<p class="muted">จำนวนผู้เล่นที่ทำแต่ละขั้นตอนสำเร็จ (ขั้นที่ตัวเลขลดลงมาก = จุดที่ผู้เล่นติด)</p>';
          const box = document.createElement('div');
          td.appendChild(box);
          barList(box, [{ label: 'รับภารกิจ', value: acc }, ...rows, { label: 'ส่งภารกิจสำเร็จ', value: done }], c.s1, { max: Math.max(1, acc), unit: 'คน' });
        }
      };
      tr.addEventListener('click', toggle);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      body.append(tr, detail);
    }
  };
  table(main, '#t-main');
  table(side, '#t-side');
}

function renderQuiz() {
  const s = stats!;
  const c = colors();
  const host = app.querySelector('#t-quiz')!;
  if (!s.quiz.length) { host.innerHTML = '<p class="muted">ยังไม่มีข้อมูลการตอบคำถาม</p>'; return; }
  host.innerHTML = `<div class="table-wrap"><table><thead><tr><th>#</th><th>คำถาม</th><th>ภารกิจ</th><th>ผู้ตอบ</th><th>ตอบผิดครั้งแรก</th><th>ตัวเลือกผิดที่เลือกบ่อย</th></tr></thead><tbody>${s.quiz.map((q, i) => `
    <tr><td>${i + 1}</td><td class="qtext">${esc(q.text || q.id)}</td><td>${esc(q.quest === 'none' ? '–' : questName(q.quest))}</td><td>${fmt(q.players)}</td>
    <td class="bar-cell"><span class="bl-track"><i style="width:${q.firstTryWrongRate}%;background:${c.s2}"></i></span><b>${q.firstTryWrongRate}%</b></td>
    <td>${q.wrongOptions[0] ? `${esc(q.wrongOptions[0].text || `ตัวเลือก ${Number(q.wrongOptions[0].option) + 1}`)} <small class="muted">(${fmt(q.wrongOptions[0].players)} คน)</small>` : '–'}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderCerts() {
  const s = stats!;
  const c = colors();
  const host = app.querySelector('#t-certs')!;
  if (!s.certificates.length) { host.innerHTML = '<p class="muted">ยังไม่มีการพิมพ์ใบประกาศในช่วงนี้</p>'; return; }
  host.innerHTML = `<div class="hero-num">${fmt(s.totals.certificates)}<small> ใบ จาก ${fmt(s.certificates.filter((x) => x.org).length)} โรงเรียน/หน่วยงาน</small></div><div id="c-certs"></div>`;
  barList(host.querySelector('#c-certs')!, s.certificates.map((x) => ({ label: x.org || '(ไม่ระบุหน่วยงาน)', value: x.certificates, note: `ล่าสุด ${new Date(x.lastAt).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })}` })), c.s1, { unit: 'ใบ' });
}

function renderComments() {
  const s = stats!;
  const f = Number(app.querySelector<HTMLSelectElement>('#cfilter')?.value ?? 0);
  const list = s.rating.comments.filter((c) => !f || c.rating === f);
  app.querySelector('#comments')!.innerHTML = list.length
    ? list.slice(0, 60).map((c) => `<div class="comment"><span class="stars" aria-label="${c.rating} คะแนน">${'★'.repeat(c.rating)}<i>${'★'.repeat(5 - c.rating)}</i></span><p>${esc(c.comment)}</p><small>${new Date(c.at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })} • ${esc(DEVICE_TH[c.device] ?? c.device)}</small></div>`).join('')
    : '<p class="muted">ยังไม่มีความคิดเห็น</p>';
}

/* ================================================================== ตั้งค่าเกม */
function renderSettings() {
  const host = app.querySelector('#settings-form')!;
  const c = live;
  const chk = (name: string, on: boolean, label: string) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}> ${label}</label>`;
  host.innerHTML = `
    <form class="settings">
      <fieldset><legend>📢 ประกาศ (หน้าแรก + แจ้งเตือนตอนเริ่มเล่น)</legend>
        ${chk('ann_on', c.announcement.enabled, 'แสดงประกาศ')}
        <label>ข้อความ<textarea name="ann_text" maxlength="200" rows="2" placeholder="เช่น ขอเชิญร่วมกิจกรรมวันน้ำโลก 22 มี.ค.">${esc(c.announcement.text)}</textarea></label>
        <label>รูปแบบ<select name="ann_style"><option value="info"${c.announcement.style === 'info' ? ' selected' : ''}>ข่าวทั่วไป (ฟ้า)</option><option value="event"${c.announcement.style === 'event' ? ' selected' : ''}>กิจกรรม (เหลือง)</option><option value="warn"${c.announcement.style === 'warn' ? ' selected' : ''}>สำคัญ (ส้ม)</option></select></label>
      </fieldset>
      <fieldset><legend>💧 ข้อความต้อนรับจาก Aqua</legend>
        <label>Aqua พูดตอนเริ่มเล่น (เว้นว่าง = ใช้ข้อความปกติ)<textarea name="welcome" maxlength="200" rows="2">${esc(c.welcomeMessage)}</textarea></label>
      </fieldset>
      <fieldset><legend>🎉 กิจกรรมพิเศษ (คูณรางวัลจากภารกิจ)</legend>
        ${chk('ev_on', c.event.enabled, 'เปิดกิจกรรม')}
        <label>ชื่อกิจกรรม<input name="ev_name" maxlength="60" value="${esc(c.event.name)}" placeholder="เช่น สัปดาห์วันน้ำโลก"></label>
        <div class="row"><label>XP x<input name="ev_xp" type="number" min="1" max="5" step="0.5" value="${c.event.xpMultiplier}"></label>
        <label>เหรียญ x<input name="ev_coin" type="number" min="1" max="5" step="0.5" value="${c.event.coinMultiplier}"></label>
        <label>เริ่ม<input name="ev_start" type="date" value="${esc(c.event.start)}"></label>
        <label>สิ้นสุด<input name="ev_end" type="date" value="${esc(c.event.end)}"></label></div>
      </fieldset>
      <fieldset><legend>📝 หน้าจบเกม</legend>
        ${chk('fb_on', c.feedback.enabled, 'ให้ผู้เล่นให้คะแนนความพึงพอใจ + ความคิดเห็น')}
        <label>คำถาม<input name="fb_q" maxlength="80" value="${esc(c.feedback.question)}"></label>
        ${chk('org_on', c.orgField.enabled, 'แสดงช่องโรงเรียน/หน่วยงาน ก่อนพิมพ์ใบประกาศ')}
        <label>ชื่อช่อง<input name="org_label" maxlength="60" value="${esc(c.orgField.label)}"></label>
      </fieldset>
      <fieldset><legend>🎁 ลงทะเบียนลุ้นรางวัล (เมื่อทำครบทุกภารกิจ)</legend>
        ${prizeReady ? '' : '<p class="warn-line">⚠️ ต้องอัปเดต Code.gs ใน Apps Script ก่อนจึงจะเปิดใช้ได้ (ดูคู่มือ ANALYTICS_SETUP.md)</p>'}
        ${chk('pz_on', c.prize.enabled, 'เปิดรับลงทะเบียน')}
        <label>ชื่อกิจกรรม / ของรางวัล (แสดงในฟอร์ม)<input name="pz_name" maxlength="80" value="${esc(c.prize.name)}" placeholder="เช่น ลุ้นรับกระบอกน้ำ 20 รางวัล"></label>
        <div class="row"><label>เริ่ม<input name="pz_start" type="date" value="${esc(c.prize.start)}"></label>
        <label>สิ้นสุด<input name="pz_end" type="date" value="${esc(c.prize.end)}"></label></div>
        <label>ข้อความยินยอม (เว้นว่าง = ใช้ข้อความมาตรฐาน)<textarea name="pz_consent" maxlength="300" rows="4" placeholder="${esc(DEFAULT_CONSENT)}">${esc(c.prize.consent)}</textarea></label>
      </fieldset>
      <fieldset><legend>🛠️ ปิดปรับปรุง</legend>
        ${chk('mt_on', c.maintenance.enabled, 'ปิดเกมชั่วคราว (หน้าแรกซ่อนปุ่มเล่น)')}
        <label>ข้อความ<textarea name="mt_text" maxlength="200" rows="2" placeholder="ขณะนี้เกมปิดปรับปรุงชั่วคราว กรุณากลับมาใหม่ภายหลัง">${esc(c.maintenance.text)}</textarea></label>
      </fieldset>
      <div class="save-row"><button class="btn primary" type="submit">💾 บันทึกค่าเกม</button><span class="save-msg" role="status">${c.updatedAt ? `บันทึกล่าสุด ${new Date(c.updatedAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}` : ''}</span></div>
      <p class="muted">ผู้เล่นที่เปิดเกมใหม่จะเห็นค่าใหม่ภายในประมาณ 1 นาที ${demo ? '<b>(โหมดตัวอย่าง: ไม่ได้บันทึกจริง)</b>' : ''}</p>
    </form>`;
  const f = host.querySelector('form')!;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const g = (k: string) => String(fd.get(k) ?? '');
    const next = normalizeLiveConfig({
      announcement: { enabled: fd.has('ann_on'), text: g('ann_text'), style: g('ann_style') },
      welcomeMessage: g('welcome'),
      event: { enabled: fd.has('ev_on'), name: g('ev_name'), xpMultiplier: Number(g('ev_xp')), coinMultiplier: Number(g('ev_coin')), start: g('ev_start'), end: g('ev_end') },
      feedback: { enabled: fd.has('fb_on'), question: g('fb_q') },
      orgField: { enabled: fd.has('org_on'), label: g('org_label') },
      maintenance: { enabled: fd.has('mt_on'), text: g('mt_text') },
      prize: { enabled: fd.has('pz_on'), name: g('pz_name'), start: g('pz_start'), end: g('pz_end'), consent: g('pz_consent') },
    });
    const msg = f.querySelector('.save-msg')!;
    const btn = f.querySelector('button')!;
    btn.disabled = true; msg.textContent = 'กำลังบันทึก...';
    try {
      live = await saveConfig(next);
      renderSettings();
      app.querySelector('#settings-form .save-msg')!.textContent = `✅ บันทึกแล้ว ${new Date(live.updatedAt).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok' })}${demo ? ' (ตัวอย่าง)' : ''}`;
    } catch (err) {
      btn.disabled = false;
      msg.textContent = `❌ ${err instanceof Error ? err.message : String(err)}`;
    }
  });
}

/* ================================================================== ส่งออก */
function exportXlsx() {
  const s = stats!;
  const t = s.totals;
  const main = QUESTS.filter((x) => x.kind === 'main').sort((a, b) => a.number - b.number);
  const all = [...main, ...QUESTS.filter((x) => x.kind === 'side')];
  const sheets: SheetData[] = [
    { name: 'สรุป', widths: [34, 18], rows: [
      ['รายการ', 'ค่า'],
      ['ช่วงข้อมูล', `${s.from} ถึง ${s.to}`],
      ['ผู้เข้าชม (คน)', t.visitors], ['ผู้เข้าชมใหม่ (คน)', t.newVisitors], ['ผู้เล่น (คน)', t.players], ['ผู้เล่นใหม่ (คน)', t.newPlayers],
      ['กลับมาเล่นซ้ำ (คน)', t.returningPlayers], ['รอบการเล่น', t.sessions], ['เวลาเล่นรวม (นาที)', Math.round(t.playSeconds / 60)],
      ['เวลาเล่นเฉลี่ยต่อคน (นาที)', Math.round(t.avgPlayerSeconds / 6) / 10], ['เวลาเล่นเฉลี่ยต่อรอบ (นาที)', Math.round(t.avgSessionSeconds / 6) / 10],
      ['เล่นจบเกม (คน)', t.completed], ['ใบประกาศที่พิมพ์', t.certificates], ['ผู้ให้คะแนน (คน)', t.ratings], ['คะแนนเฉลี่ย (เต็ม 5)', t.avgRating],
      ['ผู้เล่นทั้งหมดตั้งแต่เริ่มเก็บ (คน)', t.allTimePlayers],
      ...(['desktop', 'phone', 'tablet'] as const).map((k): Cell[] => [`อุปกรณ์: ${DEVICE_TH[k]} (คน)`, s.devices[k]]),
      ...ZONE_DEFS.map((z): Cell[] => [`ไปถึง Zone ${z.id} ${z.shortTh} (คน)`, s.zones[z.id] ?? 0]),
    ] },
    { name: 'รายวัน', widths: [14, 12, 12, 12, 12, 14], rows: [['วันที่', 'ผู้เข้าชม', 'ผู้เล่น', 'ผู้เล่นใหม่', 'รอบการเล่น', 'นาทีที่เล่น'], ...s.daily.map((d): Cell[] => [d.date, d.visitors, d.players, d.newPlayers, d.sessions, d.playMinutes])] },
    { name: 'ภารกิจ', widths: [34, 10, 10, 18, 14, 22], rows: [['ภารกิจ', 'รับ', 'สำเร็จ', 'สำเร็จจากที่รับ (%)', 'เลิกเล่นที่นี่', 'เวลาที่ใช้ มัธยฐาน (นาที)'],
      ...all.map((q): Cell[] => { const a = s.quests.accepted[q.id] ?? 0, d = s.quests.completed[q.id] ?? 0; return [questName(q.id), a, d, a ? pct(d, a) : '', s.quests.dropped[q.id] ?? 0, s.quests.medianMinutes[q.id] ?? '']; }),
      [], ['เลิกเล่นก่อนรับภารกิจแรก', s.quests.droppedBeforeFirst]] },
    { name: 'ขั้นตอนภารกิจ', widths: [30, 60, 12], rows: [['ภารกิจ', 'ขั้นตอน', 'ผู้เล่นที่ทำสำเร็จ'], ...all.flatMap((q) => q.objectives.map((o): Cell[] => [questName(q.id), o.text, s.steps[`${q.id}:${o.id}`] ?? 0]))] },
    { name: 'แบบทดสอบ', widths: [70, 30, 10, 18, 50, 12], rows: [['คำถาม', 'ภารกิจ', 'ผู้ตอบ', 'ตอบผิดครั้งแรก (%)', 'ตัวเลือกผิดที่เลือกบ่อย', 'คน'], ...s.quiz.map((q): Cell[] => [q.text || q.id, q.quest === 'none' ? '' : questName(q.quest), q.players, q.firstTryWrongRate, q.wrongOptions[0]?.text ?? '', q.wrongOptions[0]?.players ?? ''])] },
    { name: 'ใบประกาศ', widths: [44, 12, 16], rows: [['โรงเรียน / หน่วยงาน', 'จำนวนใบ', 'ล่าสุด'], ...s.certificates.map((c): Cell[] => [c.org || '(ไม่ระบุ)', c.certificates, new Date(c.lastAt + 7 * 3600000).toISOString().slice(0, 10)])] },
    { name: 'ความคิดเห็น', widths: [18, 10, 80, 14], rows: [['วันเวลา (ไทย)', 'คะแนน', 'ความคิดเห็น', 'อุปกรณ์'], ...s.rating.comments.map((c): Cell[] => [new Date(c.at + 7 * 3600000).toISOString().slice(0, 16).replace('T', ' '), c.rating, c.comment, DEVICE_TH[c.device] ?? c.device])] },
    { name: 'วันและชั่วโมง', rows: [['วัน \\ ชั่วโมง', ...Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`)], ...s.heatmap.map((r, d): Cell[] => [WEEKDAYS[d], ...r])] },
  ];
  downloadXlsx(sheets, `stats-${s.from}_${s.to}`);
}

function downloadXlsx(sheets: SheetData[], name: string) {
  const bytes = buildXlsx(sheets);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `mwa-water-adventure-${name}${demo ? '-demo' : ''}.xlsx`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ================================================================== เริ่มต้น */
async function reload(fresh: boolean) {
  const btn = app.querySelector<HTMLButtonElement>('#refresh');
  if (btn) { btn.disabled = true; btn.textContent = 'กำลังโหลด...'; }
  try { await fetchStats(fresh); renderDashboard(); } catch (err) { void showLogin(err instanceof Error ? err.message : String(err)); }
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (stats) drawCharts(); });
let resizeTimer = 0;
let lastWidth = innerWidth;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => { if (stats && innerWidth !== lastWidth) { lastWidth = innerWidth; drawCharts(); } }, 200); });
window.addEventListener('scroll', hideTip, { passive: true });
void (async () => {
  if (demo) { await reload(false); return; }
  endpoint = store.get(LS_ENDPOINT);
  key = store.get(LS_KEY);
  if (endpoint && key) {
    app.innerHTML = '<p class="loading">กำลังโหลดสถิติ...</p>';
    try { await fetchStats(); renderDashboard(); return; } catch (err) { void showLogin(err instanceof Error ? err.message : String(err)); return; }
  }
  void showLogin();
})();
