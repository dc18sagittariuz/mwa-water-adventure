#!/usr/bin/env node
/**
 * สร้างชุดข้อมูลคุณภาพน้ำจริง (schemaVersion 1) สำหรับแท็บ "ข้อมูลคุณภาพน้ำจริง"
 *
 * ที่มาของข้อมูล
 *   - ค่าคุณภาพน้ำ: แท็บ "Tap" ของ Google Sheet ที่บันทึกค่าจากระบบ TWQMS ของ กปน. ทุก 15 นาที
 *     (อ่านแบบ CSV ผ่าน gviz ซึ่งไม่ต้องใช้ key ชีทต้องแชร์แบบ "ทุกคนที่มีลิงก์ดูได้")
 *   - พิกัด/เขต: scripts/water-quality/twq-stations.json (จาก API สาธารณะของ TWQMS)
 *
 * กติกา
 *   - คัดลอกตัวเลขตามต้นทาง ไม่ปัด ไม่เติมค่าที่ขาด ค่าว่าง = ไม่มีผลนั้น
 *   - pH = 0 ถือว่าเซนเซอร์ขัดข้อง: ทุกค่าของแถวนั้นเป็น invalid
 *   - ค่าการนำไฟฟ้า = 0 → invalid เฉพาะค่านั้น
 *   - ความเค็ม (Salt) และอุณหภูมิ (Temp) ยังไม่มีในทะเบียนพารามิเตอร์ของเกม จึงไม่ส่งออก
 *   - เก็บผลล่าสุดของแต่ละจุดต่อวัน ย้อนหลัง DAYS วัน (ให้ตัวเลือกวันที่บนแผนที่ใช้ได้)
 *
 * ใช้งาน
 *   node scripts/water-quality/build-real-dataset.mjs <ไฟล์ปลายทาง.json>
 *   ตัวแปรเสริม: WQ_SHEET_ID, WQ_SHEET_GID, WQ_CSV_FILE (อ่านจากไฟล์ CSV แทนการดึงจากเน็ต)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHEET_ID = process.env.WQ_SHEET_ID || '1knhZ6McoPDTjEQfSD323N8_lmvb7t_qKL1CMmnB052I';
const SHEET_GID = process.env.WQ_SHEET_GID || '1395136671';
const DAYS = 7;
const TZ = '+07:00';

const PARAMS = [
  // [คอลัมน์ในชีท, parameterId ของเกม, หน่วย]
  ['Cl2', 'free_residual_chlorine', 'mg/L'],
  ['Turb', 'turbidity', 'NTU'],
  ['pH', 'ph', ''],
  ['Cond', 'conductivity', 'µS/cm'],
];

/** CSV parser แบบมาตรฐาน RFC 4180 (รองรับ "" และขึ้นบรรทัดใหม่ในเครื่องหมายคำพูด) */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const head = (rows.shift() ?? []).map((h) => h.trim());
  return rows.filter((r) => r.some((v) => v.trim() !== '')).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** "2026-12-09 08:30" (เวลาไทย) → "2026-12-09T08:30:00+07:00" */
export function toIso(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s ?? '');
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}${TZ}` : null;
}

function num(v) {
  if (v === '' || v === undefined || v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

export function buildResults(row) {
  const phBroken = num(row.pH) === 0;
  const out = [];
  for (const [col, parameterId, unit] of PARAMS) {
    const v = num(row[col]);
    if (v === null) continue;
    const bad = Number.isNaN(v) || phBroken || (parameterId === 'conductivity' && v === 0);
    out.push({
      parameterId, value: Number.isNaN(v) ? null : v, unit, qualifier: null,
      testStatus: bad ? 'invalid' : 'completed', criteriaId: null, method: 'online_sensor',
    });
  }
  return out;
}

export function buildDataset(rows, stationsDoc, now = new Date()) {
  const meta = new Map(stationsDoc.stations.map((s) => [s.stationId, s]));
  const valid = rows.map((r) => ({ r, at: toIso(r.data_time) })).filter((x) => x.at && meta.has(x.r.code));
  const latestAt = valid.reduce((m, x) => (x.at > m ? x.at : m), '');
  const loggedAt = rows.map((r) => toIso(r.logged_at)).filter(Boolean).sort().at(-1) ?? null;
  const cutoff = latestAt ? new Date(Date.parse(latestAt) - DAYS * 86400e3).toISOString() : '';
  // ผลล่าสุดของแต่ละจุดในแต่ละวัน
  const pick = new Map();
  for (const x of valid) {
    if (new Date(Date.parse(x.at)).toISOString() < cutoff) continue;
    const key = `${x.r.code}|${x.at.slice(0, 10)}`;
    const cur = pick.get(key);
    if (!cur || x.at > cur.at) pick.set(key, x);
  }
  const byStation = new Map();
  for (const x of pick.values()) {
    const list = byStation.get(x.r.code) ?? [];
    list.push({ sampleId: `${x.r.code}-${x.at.slice(0, 16).replace(/[-:T]/g, '')}`, sampledAt: x.at, sampleType: meta.get(x.r.code).sampleType, results: buildResults(x.r) });
    byStation.set(x.r.code, list);
  }
  const stations = [...meta.values()].map((s) => ({
    stationId: s.stationId, stationName: s.stationName, province: s.province, district: s.district,
    latitude: s.latitude, longitude: s.longitude, sampleType: s.sampleType,
    samples: (byStation.get(s.stationId) ?? []).sort((a, b) => b.sampledAt.localeCompare(a.sampledAt)),
  }));
  return {
    schemaVersion: 1,
    dataMode: 'real',
    source: 'การประปานครหลวง (ระบบตรวจวัดคุณภาพน้ำประปาออนไลน์ TWQMS, twqonline.mwa.co.th)',
    datasetVersion: `twq-${now.toISOString().slice(0, 16).replace(/[-:T]/g, '')}`,
    publishedAt: loggedAt ?? now.toISOString(),
    dataAsOf: latestAt || null,
    criteriaVersion: 'MWA-2565-10-11',
    stations,
  };
}

async function fetchCsv() {
  if (process.env.WQ_CSV_FILE) return readFileSync(process.env.WQ_CSV_FILE, 'utf8');
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${SHEET_GID}`;
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = res.headers.get('content-type') ?? '';
      if (!type.includes('text/csv')) throw new Error(`ได้ ${type} แทน CSV (ชีทอาจไม่ได้แชร์แบบลิงก์แล้ว)`);
      return await res.text();
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 2000 * (i + 1))); }
  }
  throw last;
}

async function main() {
  const outFile = process.argv[2];
  if (!outFile) { console.error('usage: build-real-dataset.mjs <out.json>'); process.exit(2); }
  const stationsDoc = JSON.parse(readFileSync(join(HERE, 'twq-stations.json'), 'utf8'));
  const rows = parseCsv(await fetchCsv());
  const need = ['data_time', 'code', 'Cl2', 'Turb', 'pH', 'Cond'];
  const missing = need.filter((h) => !(rows[0] && h in rows[0]));
  if (missing.length) throw new Error(`หัวคอลัมน์ในชีทเปลี่ยน ขาด: ${missing.join(', ')}`);
  const ds = buildDataset(rows, stationsDoc);
  const withData = ds.stations.filter((s) => s.samples.length).length;
  if (!withData) throw new Error('ไม่มีจุดตรวจที่มีข้อมูล');
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(ds));
  console.log(`เขียน ${outFile}: ${withData}/${ds.stations.length} จุดมีข้อมูล, ข้อมูลล่าสุด ${ds.dataAsOf}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('[water-quality]', e?.message ?? e); process.exit(1); });
}
