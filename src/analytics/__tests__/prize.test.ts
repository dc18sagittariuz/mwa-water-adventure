import { describe, expect, it } from 'vitest';
import code from '../../../docs/analytics/apps-script/Code.gs?raw';
import { fakeAppsScript } from './fakeAppsScript';
import { normalizeLiveConfig, prizeOpen } from '../liveConfig';
import { personKey, prizeSheets, prizeSummary, type PrizeRow } from '../../admin/prize';

const key = 'secret';
const rid = (n: number) => `r${String(n).padStart(19, '0')}`;
const entry = (n: number, more = {}) => ({ type: 'prize', rid: rid(n), name: `ผู้เล่น ${n}`, org: 'โรงเรียนทดสอบ', contact: '', minutes: 90, agree: true, consent: 'ยินยอม', ...more });
function boot(prize: object = { enabled: true }) {
  const s = fakeAppsScript(code);
  s.post({ type: 'config', key, config: { prize } });
  return s;
}
const list = (s: ReturnType<typeof boot>) => s.get({ action: 'prizes', key }).entries as PrizeRow[];

describe('ลงทะเบียนลุ้นรางวัล', () => {
  it('ปิดเป็นค่าเริ่มต้น และปิดนอกช่วงวันที่', () => {
    expect(fakeAppsScript(code).post(entry(1)).error).toBe('closed');
    expect(boot({ enabled: true, end: '2020-01-01' }).post(entry(1)).error).toBe('closed');
    const c = normalizeLiveConfig({ prize: { enabled: true, start: '2026-12-20', end: '2026-12-21' } });
    expect(prizeOpen(c, Date.parse('2026-12-21T16:59:00Z'))).toBe(true);
    expect(prizeOpen(c, Date.parse('2026-12-21T17:01:00Z'))).toBe(false);
  });
  it('บังคับชื่อ โรงเรียน/หน่วยงาน และการยินยอม ส่วนช่องทางติดต่อไม่บังคับ', () => {
    const s = boot();
    for (const bad of [{ name: ' ' }, { org: '' }, { agree: false }, { rid: 'X' }]) expect(s.post(entry(1, bad)).error).toBe('bad_entry');
    expect(list(s)).toEqual([]);
    expect(s.post(entry(1))).toEqual({ ok: true, saved: true });
    expect(list(s)[0]).toMatchObject({ name: 'ผู้เล่น 1', org: 'โรงเรียนทดสอบ', contact: '', minutes: 90, wonAt: 0 });
  });
  it('เบอร์โทรไม่เสียเลข 0 กันสูตร และไม่เก็บในชีทสถิติ', () => {
    const s = boot();
    s.post(entry(1, { contact: '0812345678', name: '=HYPERLINK("x")' }));
    expect(s.sheets.prize_entries.cells[1][2]).toBe('\'=HYPERLINK("x")');
    expect(list(s)[0]).toMatchObject({ contact: '0812345678', name: '=HYPERLINK("x")' });
    expect(s.sheets.events).toBeUndefined();
  });
  it('ส่งซ้ำด้วยรหัสเดิม = แก้ไขรายการเดิม รับจากฟอร์มสำรองได้ และเพิ่มแถวเมื่อชีทเต็ม', () => {
    const s = boot();
    s.post(entry(1));
    s.postRaw('prize=...', { prize: JSON.stringify(entry(1, { contact: 'a@b.c' })) });
    expect(list(s)).toHaveLength(1);
    expect(list(s)[0].contact).toBe('a@b.c');
    for (let i = 2; i < 8; i++) s.post(entry(i));
    expect(list(s)).toHaveLength(7);
    expect(s.get({ action: 'prizeCheck', rid: rid(7) })).toEqual({ ok: true, saved: true });
    expect(s.get({ action: 'prizeCheck', rid: rid(9) })).toEqual({ ok: true, saved: false });
  });
  it('รายชื่อ สุ่ม และยกเลิกผล ต้องมีรหัสผู้ดูแล', () => {
    const s = boot();
    s.post(entry(1));
    for (const action of ['prizes', 'prizeDraw', 'prizeClear']) expect(s.get({ action, key: 'wrong', rid: rid(1) })).toEqual({ ok: false, error: 'bad_key' });
    expect(list(s)[0].wonAt).toBe(0);
  });
  it('สุ่มไม่ซ้ำคนเดิม ชื่อซ้ำนับ 1 สิทธิ์ และยกเลิกผลแล้วลุ้นใหม่ได้', () => {
    const s = boot();
    for (let i = 1; i <= 4; i++) s.post(entry(i));
    s.post(entry(5, { name: 'ผู้เล่น  4 ' })); // คนเดียวกับ 4
    const a = s.get({ action: 'prizeDraw', key, n: '3', label: 'รางวัลที่ 1' });
    const b = s.get({ action: 'prizeDraw', key, n: '9' });
    expect(a.winners).toHaveLength(3);
    expect(b.winners).toHaveLength(1);
    const won = list(s).filter((r) => r.wonAt);
    expect(new Set(won.map(personKey)).size).toBe(4);
    expect(won.filter((r) => r.prize === 'รางวัลที่ 1')).toHaveLength(3);
    // ได้รางวัลแล้วเปลี่ยนชื่อไม่ได้
    s.post({ ...entry(1), rid: a.winners[0], name: 'คนอื่น' });
    expect(list(s).some((r) => r.name === 'คนอื่น')).toBe(false);
    expect(s.get({ action: 'prizeClear', key, rid: a.winners[0] }).ok).toBe(true);
    expect(s.get({ action: 'prizeDraw', key, n: '9' }).winners).toHaveLength(1);
  });
  it('ทุกคนมีโอกาสเท่ากันโดยประมาณ', () => {
    const s = boot();
    for (let i = 1; i <= 4; i++) s.post(entry(i));
    const hits: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) {
      const [w] = s.get({ action: 'prizeDraw', key, n: '1' }).winners;
      hits[w] = (hits[w] ?? 0) + 1;
      s.get({ action: 'prizeClear', key, rid: w });
    }
    expect(Object.keys(hits)).toHaveLength(4);
    for (const n of Object.values(hits)) expect(Math.abs(n - 500)).toBeLessThan(120); // > 6 sigma
  });
  it('สรุปและไฟล์ Excel', () => {
    const s = boot();
    s.post(entry(1)); s.post(entry(2)); s.post(entry(3, { name: 'ผู้เล่น 1' }));
    s.get({ action: 'prizeDraw', key, n: '1' });
    const rows = list(s);
    expect(prizeSummary(rows)).toMatchObject({ entries: 3, people: 2, winners: 1, eligible: 1 });
    expect(prizeSheets(rows).map((x) => x.rows.length)).toEqual([2, 4]);
  });
});
