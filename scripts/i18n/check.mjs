// ตรวจคำแปล: ข้อความที่ยังไม่แปล คำแปลที่ไม่ใช้แล้ว ช่องแทนค่า {0} และแท็ก HTML ต้องครบตรงกัน
// ใช้: npm run i18n:check          ตรวจและแสดงปัญหา
//      npm run i18n:check -- --fix  ลบคำแปลที่ไม่ใช้แล้ว และเรียงตามลำดับในโค้ด
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, collect } from './collect.mjs';
import { THAI } from './thai-strings.mjs';

const LANGS = ['en', 'ja'];
const file = (l) => resolve(ROOT, `src/localization/locales/${l}.json`);
const slots = (s) => [...new Set([...s.matchAll(/\{(\d+)(?:\?[^:{}]*:[^{}]*)?\}/g)].map((m) => m[1]))].sort().join();
const tags = (s) => (s.match(/<\/?[a-zA-Z][^<>]*>/g) ?? []).sort().join();

export function checkLocales() {
  const found = collect();
  const problems = [], unused = [];
  for (const l of LANGS) {
    const words = JSON.parse(readFileSync(file(l), 'utf8'));
    for (const [key, where] of found) {
      const v = words[key];
      if (typeof v !== 'string' || !v.trim()) problems.push(`${l}: ยังไม่มีคำแปล ${where} "${key}"`);
      else if (slots(key) !== slots(v)) problems.push(`${l}: ช่อง {n} ไม่ตรง ${where} "${key}" → "${v}"`);
      else if (tags(key) !== tags(v)) problems.push(`${l}: แท็ก HTML ไม่ตรง ${where} "${key}" → "${v}"`);
      else if (THAI.test(v)) problems.push(`${l}: มีอักษรไทยในคำแปล ${where} "${v}"`);
    }
    for (const key of Object.keys(words)) if (!found.has(key)) unused.push(`${l}: "${key}"`);
  }
  return { problems, unused, total: found.size };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--fix')) {
    const found = collect();
    for (const l of LANGS) {
      const words = JSON.parse(readFileSync(file(l), 'utf8'));
      writeFileSync(file(l), `${JSON.stringify(Object.fromEntries([...found.keys()].filter((k) => k in words).map((k) => [k, words[k]])), null, 1)}\n`);
    }
  }
  const { problems, unused, total } = checkLocales();
  problems.forEach((p) => console.log(p));
  unused.forEach((p) => console.log(`ไม่ใช้แล้ว ${p}`));
  console.log(`ข้อความ ${total} รายการ, ปัญหา ${problems.length}, คำแปลที่ไม่ใช้แล้ว ${unused.length}`);
  process.exitCode = problems.length ? 1 : 0;
}
