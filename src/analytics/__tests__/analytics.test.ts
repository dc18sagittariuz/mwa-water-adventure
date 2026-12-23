import { describe, expect, it } from 'vitest';
import code from '../../../docs/analytics/apps-script/Code.gs?raw';
import { activeEvent, normalizeLiveConfig, DEFAULT_LIVE_CONFIG } from '../liveConfig';
import { textHash } from '../Analytics';
import { crc32, buildXlsx } from '../../admin/xlsx';

// โหลดฟังก์ชันจาก Apps Script จริง (ไม่มี SpreadsheetApp ใน node จึงทดสอบเฉพาะฟังก์ชันล้วน)
// eslint-disable-next-line no-new-func
const gs = new Function(`${code}\nreturn { parseBatch_, aggregate_, normalizeConfig_, cleanText_, dayKey_, jsonpText_ };`)() as {
  parseBatch_: (b: unknown, now: number) => unknown[][];
  aggregate_: (rows: unknown[][], now: number, days: number) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  normalizeConfig_: (raw: unknown) => unknown;
  cleanText_: (s: unknown) => string;
  dayKey_: (ms: number) => string;
  jsonpText_: (text: string, cb: unknown) => string | null;
};

const NOW = Date.parse('2026-12-21T05:00:00Z'); // 12:00 น. เวลาไทย วันจันทร์
const MIN = 60_000, DAY = 86_400_000;
const P1 = 'aaaaaaaa1', P2 = 'bbbbbbbb2', P3 = 'cccccccc3';
const row = (ms: number, pid: string, sid: string, e: string, d = '', s: number | '' = '', x = '', dev = 'desktop') => [ms, pid, sid, e, d, dev, s, '1', x];

describe('Apps Script: รับข้อมูล', () => {
  it('รับเฉพาะเหตุการณ์ที่ถูกรูปแบบ', () => {
    const rows = gs.parseBatch_(JSON.stringify({ pid: P1, sid: 'ssssssss1', device: 'phone', ver: '1', events: [
      { e: 'visit' }, { e: 'hack' }, { e: 'quest', d: 'q01' }, { e: 'quest', d: 'q01;DROP' }, { e: 'ping', s: 999999 }, { e: 'rate', d: '9' }, { e: 'rate', d: '4', x: '=HYPERLINK("x")' },
    ] }), NOW);
    expect(rows.map((r) => r[3])).toEqual(['visit', 'quest', 'rate']);
    expect(rows[0][5]).toBe('phone');
    expect(rows[2][8]).toBe("'=HYPERLINK(\"x\")"); // กันสูตรในชีท
  });
  it('ทิ้งทั้งชุดถ้า pid ผิดรูปแบบ', () => {
    expect(gs.parseBatch_({ pid: 'BAD ID', sid: 'ssssssss1', events: [{ e: 'visit' }] }, NOW)).toEqual([]);
    expect(gs.parseBatch_('not json', NOW)).toEqual([]);
  });
  it('ตัดข้อความยาวและอักขระควบคุม', () => {
    expect(gs.cleanText_('a\nb\u0000c  d')).toBe('a b c d');
    expect(gs.cleanText_('x'.repeat(500)).length).toBe(200);
  });
});

describe('Apps Script: สรุปสถิติ', () => {
  const t0 = NOW - 2 * DAY; // 19 ธ.ค.
  const rows = [
    row(t0 - 40 * DAY, P3, 's3old', 'start', 'new'), // ผู้เล่นเก่า นอกช่วง
    row(t0, P1, 's1', 'visit'),
    row(t0 + MIN, P1, 's1', 'start', 'new'),
    row(t0 + 2 * MIN, P1, 's1', 'accept', 'q01'),
    row(t0 + 3 * MIN, P1, 's1', 'step', 'q01:trash'),
    row(t0 + 4 * MIN, P1, 's1', 'answer', 'q01:abc123:2:0', '', 'น้ำมาจากไหน? \u27EB จากฟ้า'),
    row(t0 + 5 * MIN, P1, 's1', 'answer', 'q01:abc123:0:1', '', 'น้ำมาจากไหน? \u27EB จากแม่น้ำ'),
    row(t0 + 6 * MIN, P1, 's1', 'ping', '', 180),
    row(t0 + 12 * MIN, P1, 's1', 'quest', 'q01'),
    row(t0 + 13 * MIN, P1, 's1', 'accept', 'q02'),
    row(t0 + 14 * MIN, P1, 's1', 'end', '', 600),
    row(t0 + 20 * MIN, P2, 's2', 'visit', '', '', '', 'phone'),
    row(t0 + 21 * MIN, P2, 's2', 'start', 'new', '', '', 'phone'),
    row(t0 + 22 * MIN, P2, 's2', 'answer', 'q01:abc123:0:1', '', 'น้ำมาจากไหน? \u27EB จากแม่น้ำ', 'phone'),
    row(t0 + 23 * MIN, P2, 's2', 'complete', '', '', '', 'phone'),
    row(t0 + 24 * MIN, P2, 's2', 'rate', '5', '', 'สนุกมาก', 'phone'),
    row(t0 + 25 * MIN, P2, 's2', 'cert', '', '', 'โรงเรียนทดสอบ', 'phone'),
    row(t0 + 26 * MIN, P2, 's2', 'end', '', 300, '', 'phone'),
    row(NOW - 2 * MIN, P3, 's3', 'start', 'continue'),
    row(NOW - MIN, P3, 's3', 'cert', '', '', ' โรงเรียนทดสอบ '),
  ];
  const s = gs.aggregate_(rows, NOW, 7);

  it('นับผู้เข้าชม ผู้เล่น ผู้เล่นใหม่ และรอบการเล่น', () => {
    expect(s.totals.visitors).toBe(3);
    expect(s.totals.players).toBe(3);
    expect(s.totals.newPlayers).toBe(2); // P3 เริ่มเล่นครั้งแรกก่อนช่วง
    expect(s.totals.sessions).toBe(3);
    expect(s.totals.allTimePlayers).toBe(3);
    expect(s.daily).toHaveLength(7);
    expect(s.daily.at(-3).players).toBe(2);
  });
  it('เวลาเล่นใช้ค่าสูงสุดของแต่ละรอบ', () => {
    expect(s.totals.playSeconds).toBe(900);
    expect(s.totals.avgSessionSeconds).toBe(450);
  });
  it('ออนไลน์ตอนนี้ และอุปกรณ์', () => {
    expect(s.totals.onlineNow).toBe(1);
    expect(s.totals.playingNow).toBe(1);
    expect(s.devices).toEqual({ desktop: 2, phone: 1, tablet: 0 });
  });
  it('ภารกิจ: รับ สำเร็จ ขั้นตอน และจุดที่เลิกเล่น', () => {
    expect(s.quests.accepted).toEqual({ q01: 1, q02: 1 });
    expect(s.quests.completed).toEqual({ q01: 1 });
    expect(s.steps['q01:trash']).toBe(1);
    expect(s.quests.medianMinutes.q01).toBe(10);
    // P1 หายไป 2 วัน ยังไม่ถึง 3 วัน = ยังไม่นับว่าเลิกเล่น
    expect(s.quests.dropped.q02).toBeUndefined();
    const later = gs.aggregate_(rows, NOW + 2 * DAY, 7);
    expect(later.quests.dropped.q02).toBe(1);
  });
  it('แบบทดสอบ: % ตอบผิดครั้งแรก และตัวเลือกผิดที่เลือกบ่อย', () => {
    expect(s.quiz).toHaveLength(1);
    expect(s.quiz[0]).toMatchObject({ text: 'น้ำมาจากไหน?', players: 2, firstTryWrong: 1, firstTryWrongRate: 50 });
    expect(s.quiz[0].wrongOptions[0]).toEqual({ option: '2', text: 'จากฟ้า', players: 1 });
  });
  it('ใบประกาศรวมตามหน่วยงาน (ไม่สนช่องว่าง)', () => {
    expect(s.certificates).toEqual([expect.objectContaining({ org: 'โรงเรียนทดสอบ', certificates: 2 })]);
    expect(s.totals.certificates).toBe(2);
  });
  it('ความพึงพอใจ', () => {
    expect(s.totals.avgRating).toBe(5);
    expect(s.rating.distribution).toEqual([0, 0, 0, 0, 1]);
    expect(s.rating.comments[0].comment).toBe('สนุกมาก');
  });
  it('วันและชั่วโมงใช้เวลาไทย', () => {
    expect(gs.dayKey_(Date.parse('2026-12-20T18:30:00Z'))).toBe('2026-12-21');
    const hour = new Date(t0 + MIN + 7 * 3600000).getUTCHours();
    expect(s.startHours[hour]).toBeGreaterThanOrEqual(2);
    expect(s.heatmap[0][11]).toBe(1); // P3 จันทร์ 11:58 น.
  });
});

describe('Apps Script: JSONP สำหรับ Safari', () => {
  it('ห่อ JSON ด้วยชื่อ callback ที่ปลอดภัยเท่านั้น', () => {
    expect(gs.jsonpText_('{"ok":true}', '__mwaCb1')).toBe('__mwaCb1({"ok":true});');
    expect(gs.jsonpText_('{"ok":true}', undefined)).toBeNull();
    expect(gs.jsonpText_('{"ok":true}', '')).toBeNull();
    expect(gs.jsonpText_('{"ok":true}', 'alert(1)//')).toBe('/* bad callback */');
  });
});

describe('ค่าเกมจากหลังบ้าน', () => {
  it('เกมกับ Apps Script ตรวจค่าแบบเดียวกัน', () => {
    const raw = { announcement: { enabled: true, text: ' สวัสดี\n', style: 'bad' }, event: { enabled: true, xpMultiplier: 9, coinMultiplier: '1.5', start: '2026-12-01', end: 'x' }, feedback: { question: '' }, updatedAt: 5 };
    expect(normalizeLiveConfig(raw)).toEqual(gs.normalizeConfig_(raw));
    expect(normalizeLiveConfig(null)).toEqual(gs.normalizeConfig_(null));
    expect(normalizeLiveConfig(null)).toEqual(DEFAULT_LIVE_CONFIG);
  });
  it('กิจกรรมเปิดตามช่วงวันที่ (เวลาไทย)', () => {
    const c = normalizeLiveConfig({ event: { enabled: true, xpMultiplier: 2, start: '2026-12-20', end: '2026-12-21' } });
    expect(activeEvent(c, Date.parse('2026-12-21T16:59:00Z'))).not.toBeNull(); // 23:59 น. วันที่ 21
    expect(activeEvent(c, Date.parse('2026-12-21T17:01:00Z'))).toBeNull(); // 00:01 น. วันที่ 22
    expect(activeEvent(c, Date.parse('2026-12-19T12:00:00Z'))).toBeNull();
    expect(activeEvent(normalizeLiveConfig({ event: { enabled: true } }))).toBeNull(); // ตัวคูณ 1 = ไม่มีกิจกรรม
  });
});

describe('ตัวช่วย', () => {
  it('รหัสคำถามคงที่', () => {
    expect(textHash('น้ำมาจากไหน?')).toBe(textHash('น้ำมาจากไหน?'));
    expect(textHash('a')).not.toBe(textHash('b'));
    expect(textHash('x')).toMatch(/^[0-9a-z]{6}$/);
  });
  it('xlsx: crc32 และโครง zip', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const z = buildXlsx([{ name: 'สรุป', rows: [['ก', 1], ['<&>', null]] }]);
    expect([...z.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const text = new TextDecoder().decode(z);
    expect(text).toContain('&lt;&amp;&gt;');
    expect(text).toContain('xl/worksheets/sheet1.xml');
  });
});
