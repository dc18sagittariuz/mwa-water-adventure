// หาข้อความภาษาไทยในซอร์สโค้ด แล้วแทนด้วย __tr("ข้อความไทย", ค่าที่แทรก...)
// ใช้ร่วมกันทั้งปลั๊กอิน Vite (ตอน build/dev) และสคริปต์ตรวจคำแปล (npm run i18n:check)
// ข้อความไทยในโค้ดคือ "กุญแจ" ของคำแปล จึงเขียนเกมเป็นภาษาไทยตามเดิมได้ ไม่ต้องตั้งชื่อ key
import { parseSync } from 'vite';
import MagicString from 'magic-string';

export const THAI = /[\u0e01-\u0e5b]/;
// ไม่แปล: หน้าแอดมิน เทสต์ และข้อความที่ผู้เล่นไม่เห็น (คำเตือนใน console ของตัวตรวจข้อมูล)
const SKIP = /\/src\/(admin\/|localization\/|.*__tests__\/|features\/water-quality\/WaterQualityValidator\.ts)/;
export const shouldTranslate = (id) => /\/src\/.*\.ts$/.test(id) && !id.endsWith('.d.ts') && (!SKIP.test(id) || id.endsWith('/localization/th.ts'));

// แท็กที่อยู่กลางประโยคได้ เก็บไว้ในข้อความเดียวกัน แท็กอื่นใช้เป็นจุดแบ่งข้อความ
const INLINE = /^<\/?(b|strong|em|i|u|kbd|sub|sup|wbr)>$/i;
// โค้ด GLSL ที่มีคอมเมนต์ภาษาไทยอยู่ข้างใน ไม่ใช่ข้อความในเกม
const SHADER = /\bgl_|#include <|\bvec[234]\b/;
const TAG = /<\/?[a-zA-Z][^<>]*>/g;
const SLOT = /\u0001(\d+)\u0001/g;

/** แบ่งข้อความ (มี \u0001n\u0001 แทน ${...}) เป็นส่วนที่คงเดิมกับส่วนที่ต้องแปล */
export function segment(text) {
  const out = [];
  const raw = (s) => { if (s) out.push({ raw: s }); };
  const msg = (s) => {
    if (!THAI.test(s)) return raw(s);
    let lead = s.match(/^\s*/)[0]; let tail = s.match(/\s*$/)[0];
    let core = s.slice(lead.length, s.length - tail.length);
    // ปอกแท็กคู่เดียวที่ครอบทั้งข้อความออก เช่น <b>ข้อความ</b>
    for (;;) {
      const m = /^<(b|strong|em|i|u)>([\s\S]*)<\/\1>$/i.exec(core);
      if (!m || m[2].includes(`</${m[1]}>`)) break;
      lead += `<${m[1]}>`; tail = `</${m[1]}>${tail}`; core = m[2];
    }
    const slots = [];
    const key = core.replace(SLOT, (_, n) => { slots.push(Number(n)); return `{${slots.length - 1}}`; }).replace(/\s*\n\s*/g, ' ');
    raw(lead); out.push({ key, slots }); raw(tail);
  };
  let last = 0;
  const open = []; // แท็ก inline ที่มี class/attribute นับเป็นจุดแบ่ง แท็กปิดของมันจึงต้องแบ่งด้วย
  for (const m of text.matchAll(TAG)) {
    const name = /^<\/?([a-zA-Z]+)/.exec(m[0])[1].toLowerCase();
    if (m[0][1] === '/') { const i = open.map((o) => o.name).lastIndexOf(name); const o = i >= 0 ? open.splice(i, 1)[0] : null; if (INLINE.test(m[0]) && !o?.split) continue; }
    else { const split = !INLINE.test(m[0]); open.push({ name, split }); if (!split) continue; }
    msg(text.slice(last, m.index)); last = m.index + m[0].length;
    if (!THAI.test(m[0])) { raw(m[0]); continue; }
    // ข้อความไทยใน attribute (aria-label, title, alt, placeholder)
    let p = 0;
    for (const a of m[0].matchAll(/="([^"]*)"/g)) {
      raw(m[0].slice(p, a.index + 2)); msg(a[1]); p = a.index + 2 + a[1].length;
    }
    raw(m[0].slice(p));
  }
  msg(text.slice(last));
  return out;
}

const tplEscape = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

/** แปลงไฟล์ TypeScript หนึ่งไฟล์ คืนโค้ดใหม่และรายการข้อความที่พบ (null = ไม่มีข้อความไทย) */
export function transformThai(code, id) {
  if (!THAI.test(code)) return null;
  const { program, errors } = parseSync(id, code, { sourceType: 'module' });
  if (errors.length) return null; // ให้ตัวแปลงหลักของ Vite เป็นผู้รายงาน syntax error
  const keys = [];

  /** โค้ดของโหนดหลังแปลงข้อความข้างในแล้ว */
  const render = (node) => {
    const ms = new MagicString(code);
    visit(node, null, null, ms);
    return ms.slice(node.start, node.end);
  };
  const emit = (text, exprs) => {
    const segs = segment(text);
    const call = (s) => {
      keys.push({ key: s.key, line: 0 });
      return `__tr(${JSON.stringify(s.key)}${s.slots.map((i) => `, ${exprs[i]}`).join('')})`;
    };
    if (segs.length === 1 && segs[0].key) return call(segs[0]);
    return `\`${segs.map((s) => (s.key ? `\${${call(s)}}` : tplEscape(s.raw).replace(SLOT, (_, n) => `\${${exprs[n]}}`))).join('')}\``;
  };
  function visit(node, parent, prop, ms) {
    if (!node || typeof node.type !== 'string') return;
    if (/^TS(LiteralType|TypeAnnotation|InterfaceDeclaration|TypeAliasDeclaration)$/.test(node.type)) return;
    if (/^(Import|Export(All|Named))Declaration$/.test(node.type) && node.source) return;
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.object.name === 'console') return;
    if (node.type === 'Literal' && typeof node.value === 'string') {
      if (!THAI.test(node.value) || SHADER.test(node.value)) return;
      if (prop === 'key' && !parent.computed) return;
      const n = keys.length;
      ms.overwrite(node.start, node.end, emit(node.value, []));
      for (let i = n; i < keys.length; i++) keys[i].line = node.start;
      return;
    }
    if (node.type === 'TemplateLiteral' && parent?.type !== 'TaggedTemplateExpression' && node.quasis.some((q) => THAI.test(q.value.cooked)) && !node.quasis.some((q) => SHADER.test(q.value.cooked))) {
      const text = node.quasis.map((q, i) => q.value.cooked + (i < node.expressions.length ? `\u0001${i}\u0001` : '')).join('');
      const n = keys.length;
      ms.overwrite(node.start, node.end, emit(text, node.expressions.map(render)));
      for (let i = n; i < keys.length; i++) keys[i].line ||= node.start;
      return;
    }
    for (const k in node) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      const v = node[k];
      if (Array.isArray(v)) for (const c of v) visit(c, node, k, ms);
      else if (v && typeof v === 'object') visit(v, node, k, ms);
    }
  }
  const ms = new MagicString(code);
  visit(program, null, null, ms);
  if (!keys.length) return null;
  const lineOf = (o) => code.slice(0, o).split('\n').length;
  return { ms, keys: keys.map((k) => ({ key: k.key, line: lineOf(k.line) })) };
}

/** ข้อความไทยทุกค่าในไฟล์ข้อมูล JSON (เกมแปลด้วย trData ตอนโหลด) */
export function jsonStrings(v, out = []) {
  if (typeof v === 'string') { if (THAI.test(v)) out.push(v); } else if (v && typeof v === 'object') Object.values(v).forEach((x) => jsonStrings(x, out));
  return out;
}

/** ปลั๊กอิน Vite */
export function thaiSourceI18n() {
  return {
    name: 'thai-source-i18n',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/');
      if (!shouldTranslate(file)) return null;
      const r = transformThai(code, file);
      if (!r) return null;
      // ต่อท้ายบรรทัดแรกเพื่อไม่ให้เลขบรรทัดเลื่อน
      r.ms.prepend("import { tr as __tr } from '/src/localization/runtime.ts'; ");
      return { code: r.ms.toString(), map: r.ms.generateMap({ hires: true, source: id }) };
    },
  };
}
