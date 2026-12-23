import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error สคริปต์ .mjs ไม่มีไฟล์ type
import { checkLocales } from '../../../scripts/i18n/check.mjs';
// @ts-expect-error สคริปต์ .mjs ไม่มีไฟล์ type
import { transformThai } from '../../../scripts/i18n/thai-strings.mjs';
import { fill, joinTitle, mainTitle, tr, trData, useLanguage } from '../runtime';

const compile = (code: string): string => transformThai(code, '/src/x.ts')?.ms.toString() ?? code;

describe('คำแปล', () => {
  // ข้อความใหม่ที่ยังไม่แปลจะแสดงเป็นไทย ไม่ทำให้เทสต์ล้ม (ดูด้วย npm run i18n:check) แต่คำแปลที่ผิดรูปแบบต้องแก้
  it('ช่อง {n} และแท็ก HTML ในคำแปลตรงกับข้อความไทย', () => {
    const { problems } = checkLocales() as { problems: string[] };
    expect(problems.filter((p) => !p.includes('ยังไม่มีคำแปล'))).toEqual([]);
  });
});

describe('ปลั๊กอินแปลงข้อความไทย', () => {
  it('แปลงข้อความ เทมเพลต และแยกแท็ก HTML ที่มี attribute ออก', () => {
    expect(compile("const a = 'น้ำ';")).toBe('const a = __tr("น้ำ");');
    expect(compile('const a = `มี ${n} ขวด`;')).toBe('const a = __tr("มี {0} ขวด", n);');
    expect(compile('const a = `<p class="x">น้ำ <b>ใส</b></p>`;')).toBe('const a = `<p class="x">${__tr("น้ำ <b>ใส</b>")}</p>`;');
  });
  it('ไม่แตะชื่อ key ของ object, type และ console', () => {
    for (const c of ["const a = { 'น้ำ': 1 };", "type A = 'น้ำ';", "console.warn('น้ำ');"]) expect(compile(c)).toBe(c);
  });
});

describe('tr', () => {
  afterEach(() => useLanguage('th'));
  it('ภาษาไทยคงข้อความเดิม และข้อความที่ไม่มีคำแปลแสดงเป็นไทย', () => {
    expect(tr('มี {0} ขวด', 3)).toBe('มี 3 ขวด');
    useLanguage('en', {});
    expect(tr('มี {0} ขวด', 3)).toBe('มี 3 ขวด');
  });
  it('สลับตำแหน่งค่าและเลือกเอกพจน์/พหูพจน์ได้', () => {
    expect(fill('{1} of {0}', ['a', 'b'])).toBe('b of a');
    expect(fill('{0} {0?coin:coins}', [1])).toBe('1 coin');
    expect(fill('{0} {0?coin:coins}', [2])).toBe('2 coins');
  });
  it('แปลข้อมูล JSON โดยไม่แก้ของเดิม', () => {
    const d = { a: ['น้ำ', 1], b: null };
    useLanguage('en', { น้ำ: 'water' });
    expect(trData(d)).toEqual({ a: ['water', 1], b: null });
    expect(d.a[0]).toBe('น้ำ');
  });
  it('ชื่อภารกิจ: ไทยแสดงคู่ ภาษาอื่นแสดงชื่อเดียว', () => {
    const q = { title: 'Save the River', titleTh: 'ปกป้องแม่น้ำ' };
    expect(joinTitle(q, ' — ')).toBe('Save the River — ปกป้องแม่น้ำ');
    useLanguage('ja');
    expect(mainTitle({ ...q, titleTh: '川を守ろう' })).toBe('川を守ろう');
  });
});
