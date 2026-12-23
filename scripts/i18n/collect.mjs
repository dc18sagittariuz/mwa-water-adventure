// รวบรวมข้อความไทยทั้งหมดที่ผู้เล่นเห็น
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsonStrings, shouldTranslate, transformThai } from './thai-strings.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = ['src/features/water-quality/data/water-quality-simulation.json', 'src/features/water-quality/data/community-explorer-scenario.json', 'src/features/water-quality/data/real-criteria.json'];

// ชื่อจุดตรวจ เขต และจังหวัดในข้อมูลคุณภาพน้ำจริง (ดึงมาตอนเล่น) และชื่อแหล่งข้อมูลจาก build-real-dataset.mjs
const STATIONS = 'scripts/water-quality/twq-stations.json';
const REAL_SOURCE = 'scripts/water-quality/build-real-dataset.mjs';

/** Map: ข้อความไทย → ตำแหน่งแรกที่พบ */
export function collect() {
  const found = new Map();
  const add = (key, where) => { if (!found.has(key)) found.set(key, where); };
  const files = readdirSync(resolve(ROOT, 'src'), { recursive: true }).map((f) => resolve(ROOT, 'src', f).replace(/\\/g, '/')).filter(shouldTranslate).sort();
  for (const f of files) {
    const r = transformThai(readFileSync(f, 'utf8'), f);
    for (const k of r?.keys ?? []) add(k.key, `${relative(ROOT, f)}:${k.line}`);
  }
  for (const f of DATA) for (const s of jsonStrings(JSON.parse(readFileSync(resolve(ROOT, f), 'utf8')))) add(s, f);
  for (const s of JSON.parse(readFileSync(resolve(ROOT, STATIONS), 'utf8')).stations) for (const k of ['stationName', 'district', 'province']) add(s[k], STATIONS);
  const source = /^\s*source: '([^']+)'/m.exec(readFileSync(resolve(ROOT, REAL_SOURCE), 'utf8'));
  if (source) add(source[1], REAL_SOURCE);
  return found;
}
