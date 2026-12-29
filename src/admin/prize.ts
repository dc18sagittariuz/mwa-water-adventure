import code from '../../docs/analytics/apps-script/Code.gs?raw';
import { esc, fmt } from './charts';
import type { Cell, SheetData } from './xlsx';

/** ผู้ลงทะเบียนลุ้นรางวัล (prizeEntries_ ใน Code.gs) */
export interface PrizeRow { at: number; rid: string; name: string; org: string; contact: string; minutes: number | null; wonAt: number; prize: string }
export interface PrizeReply { ok: boolean; error?: string; entries?: PrizeRow[]; winners?: string[] }
/** เรียกหลังบ้าน เช่น call({ action: 'prizes' }) */
export type PrizeCall = (params: Record<string, string>) => Promise<PrizeReply>;

const SHOW_MAX = 300;
/** คนเดียวกัน = ชื่อและโรงเรียน/หน่วยงานตรงกัน ต้องตรงกับ personKey_ ใน Code.gs */
export const personKey = (e: PrizeRow) => `${e.name}|${e.org}`.toLowerCase().replace(/\s+/g, '');

export function prizeSummary(rows: PrizeRow[]) {
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(personKey(r), (seen.get(personKey(r)) ?? 0) + 1);
  const won = new Set(rows.filter((r) => r.wonAt).map(personKey));
  return { entries: rows.length, people: seen.size, winners: rows.filter((r) => r.wonAt).length, eligible: seen.size - won.size, isDuplicate: (r: PrizeRow) => (seen.get(personKey(r)) ?? 0) > 1 };
}

const when = (ms: number) => (ms ? new Date(ms).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }) : '');
const whenIso = (ms: number) => (ms ? new Date(ms + 7 * 3600000).toISOString().slice(0, 16).replace('T', ' ') : '');

export function prizeSheets(rows: PrizeRow[]): SheetData[] {
  const { isDuplicate } = prizeSummary(rows);
  const head: Cell[] = ['ลงทะเบียนเมื่อ (ไทย)', 'ชื่อ', 'โรงเรียน / หน่วยงาน', 'ช่องทางติดต่อ', 'เวลาเล่น (นาที)', 'ชื่อซ้ำ', 'ได้รางวัลเมื่อ (ไทย)', 'รางวัล'];
  const line = (r: PrizeRow): Cell[] => [whenIso(r.at), r.name, r.org, r.contact, r.minutes, isDuplicate(r) ? 'ซ้ำ' : '', whenIso(r.wonAt), r.prize];
  const widths = [20, 28, 36, 30, 14, 10, 20, 24];
  return [
    { name: 'ผู้โชคดี', widths, rows: [head, ...rows.filter((r) => r.wonAt).sort((a, b) => a.wonAt - b.wonAt).map(line)] },
    { name: 'ผู้ลงทะเบียนทั้งหมด', widths, rows: [head, ...rows.map(line)] },
  ];
}

const ERRORS: Record<string, string> = {
  bad_key: 'รหัสผู้ดูแลไม่ถูกต้อง',
  unknown_action: 'โค้ดใน Apps Script ยังเป็นเวอร์ชันเก่า ให้วาง Code.gs เวอร์ชันล่าสุดแล้วทำให้ใช้งานได้เป็นเวอร์ชันใหม่ (ดูคู่มือ ANALYTICS_SETUP.md)',
};

/** หมวดลุ้นรางวัล: รายชื่อ สุ่มผู้โชคดี ยกเลิกผล ส่งออก Excel (แยกจากสถิติและไม่ขึ้นกับช่วงเวลาที่เลือก) */
export async function renderPrize(host: HTMLElement, call: PrizeCall, download: (sheets: SheetData[], name: string) => void) {
  host.innerHTML = '<p class="muted">กำลังโหลดรายชื่อ...</p>';
  let rows: PrizeRow[] = [];
  let drawn: string[] = [];
  let query = '';
  let busy = false;

  const ask = async (params: Record<string, string>) => {
    const r = await call(params);
    if (!r.ok) throw new Error(ERRORS[r.error ?? ''] ?? `ทำรายการไม่สำเร็จ (${r.error ?? 'ไม่ทราบสาเหตุ'})`);
    rows = r.entries ?? [];
    return r;
  };
  const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

  try { await ask({ action: 'prizes' }); } catch (e) {
    host.innerHTML = `<p class="muted">⚠️ ${esc(text(e))}</p>`;
    return;
  }

  host.innerHTML = `
    <div class="prize-stats"></div>
    <form class="prize-draw">
      <label>จำนวนผู้โชคดี<input name="n" type="number" min="1" max="100" value="1" required></label>
      <label>ชื่อรางวัล (ไม่บังคับ)<input name="label" maxlength="80" placeholder="เช่น รางวัลที่ 1"></label>
      <button class="btn primary" type="submit">🎲 สุ่มผู้โชคดี</button>
      <button class="btn" type="button" data-xlsx>⬇ รายชื่อ Excel</button>
    </form>
    <p class="prize-msg" role="status"></p>
    <div class="prize-winners"></div>
    <label class="prize-search">ค้นหา <input type="search" placeholder="ชื่อ โรงเรียน หรือช่องทางติดต่อ"></label>
    <div class="table-wrap prize-table"></div>`;
  const $ = <T extends Element>(s: string) => host.querySelector<T>(s)!;
  const msg = $<HTMLElement>('.prize-msg');
  const drawBtn = $<HTMLButtonElement>('.prize-draw .primary');

  const table = () => {
    const { isDuplicate } = prizeSummary(rows);
    const q = query.trim().toLowerCase();
    const list = [...rows].filter((r) => !q || `${r.name} ${r.org} ${r.contact}`.toLowerCase().includes(q)).sort((a, b) => b.wonAt - a.wonAt || b.at - a.at);
    $('.prize-table').innerHTML = list.length ? `<table><thead><tr><th>ลงทะเบียนเมื่อ</th><th>ชื่อ</th><th>โรงเรียน / หน่วยงาน</th><th>ช่องทางติดต่อ</th><th>เวลาเล่น</th><th>ผลรางวัล</th></tr></thead><tbody>${list.slice(0, SHOW_MAX).map((r) => `
      <tr${r.wonAt ? ' class="won"' : ''}><td>${esc(when(r.at))}</td><td>${esc(r.name)}${isDuplicate(r) ? ' <span class="dup">ชื่อซ้ำ</span>' : ''}</td><td>${esc(r.org)}</td><td>${esc(r.contact || '–')}</td><td>${r.minutes === null ? '–' : `${fmt(r.minutes)} นาที`}</td>
      <td>${r.wonAt ? `🏆 ${esc(r.prize || 'ผู้โชคดี')} <small class="muted">${esc(when(r.wonAt))}</small> <button class="btn mini" type="button" data-clear="${esc(r.rid)}">ยกเลิกผล</button>` : '–'}</td></tr>`).join('')}</tbody></table>${list.length > SHOW_MAX ? `<p class="muted">แสดง ${fmt(SHOW_MAX)} จาก ${fmt(list.length)} รายการ ดูทั้งหมดได้ในไฟล์ Excel</p>` : ''}`
      : `<p class="muted">${rows.length ? 'ไม่พบรายชื่อที่ค้นหา' : 'ยังไม่มีผู้ลงทะเบียน'}</p>`;
  };
  const draw = () => {
    const s = prizeSummary(rows);
    $('.prize-stats').innerHTML = `<div class="hero-num">${fmt(s.people)}<small> คนลงทะเบียน${s.entries > s.people ? ` (${fmt(s.entries)} รายการ รวมชื่อซ้ำ)` : ''} • ได้รางวัลแล้ว ${fmt(s.winners)} • มีสิทธิ์ลุ้น ${fmt(s.eligible)}</small></div>`;
    drawBtn.disabled = busy || !s.eligible;
    const w = drawn.map((id) => rows.find((r) => r.rid === id)).filter((r): r is PrizeRow => !!r?.wonAt);
    $('.prize-winners').innerHTML = w.length ? `<h4>🎉 ผู้โชคดีรอบนี้</h4><ol>${w.map((r) => `<li><b>${esc(r.name)}</b> <span>${esc(r.org)}</span></li>`).join('')}</ol>` : '';
    table();
  };
  const run = async (label: string, job: () => Promise<void>) => {
    if (busy) return;
    busy = true; draw(); msg.textContent = label;
    try { await job(); msg.textContent = ''; } catch (e) {
      // หมดเวลารอไม่ได้แปลว่าหลังบ้านไม่ได้ทำ จึงโหลดรายชื่อจริงมาแสดง
      msg.textContent = `❌ ${text(e)}`;
      await ask({ action: 'prizes' }).then(() => { msg.textContent += ' (โหลดรายชื่อล่าสุดแล้ว ตรวจในตารางก่อนกดซ้ำ)'; }, () => undefined);
    } finally { busy = false; draw(); }
  };

  $<HTMLFormElement>('.prize-draw').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement);
    const n = Math.max(1, Math.min(100, Math.round(Number(fd.get('n'))) || 1));
    const label = String(fd.get('label') ?? '').trim();
    if (!confirm(`สุ่มผู้โชคดี ${n} คน${label ? ` สำหรับ "${label}"` : ''} และบันทึกผลลง Google Sheet?`)) return;
    void run('กำลังสุ่ม...', async () => { drawn = (await ask({ action: 'prizeDraw', n: String(n), label })).winners ?? []; });
  });
  $('.prize-table').addEventListener('click', (e) => {
    const rid = (e.target as HTMLElement).closest<HTMLElement>('[data-clear]')?.dataset.clear;
    const r = rows.find((x) => x.rid === rid);
    if (!r || !confirm(`ยกเลิกผลรางวัลของ ${r.name}? คนนี้จะกลับไปมีสิทธิ์ลุ้นใหม่`)) return;
    void run('กำลังยกเลิก...', async () => { await ask({ action: 'prizeClear', rid: r.rid }); });
  });
  $<HTMLInputElement>('.prize-search input').addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; table(); });
  $('[data-xlsx]').addEventListener('click', () => download(prizeSheets(rows), 'prize-entries'));
  draw();
}

/** ข้อมูลจำลองสำหรับ admin.html?demo (สุ่มด้วยฟังก์ชันเดียวกับ Apps Script) */
export function demoPrizeCall(): PrizeCall {
  // eslint-disable-next-line no-new-func
  const pick = new Function(`${code}\nreturn pickWinners_;`)() as (rows: PrizeRow[], n: number, rand: () => number) => PrizeRow[];
  const names = ['ตัวอย่าง หนึ่ง', 'ตัวอย่าง สอง', 'ตัวอย่าง สาม', 'ตัวอย่าง สี่', 'ตัวอย่าง ห้า', 'ตัวอย่าง หก', 'ตัวอย่าง เจ็ด', 'ตัวอย่าง แปด', 'ตัวอย่าง สอง'];
  const orgs = ['โรงเรียนบ้านคลองน้ำใส', 'โรงเรียนวัดท่าน้ำ', 'การประปาสาขาตัวอย่าง'];
  const rows: PrizeRow[] = names.map((name, i) => ({
    at: Date.now() - (names.length - i) * 7_900_000, rid: `demo${String(i).padStart(16, '0')}`, name, org: name === 'ตัวอย่าง สอง' ? orgs[1] : orgs[i % 3],
    contact: i % 3 === 2 ? '' : i % 2 ? `demo${i}@example.com` : `000-000-000${i}`, minutes: 95 + i * 13, wonAt: 0, prize: '',
  }));
  return async (p) => {
    const reply = (winners?: string[]): PrizeReply => ({ ok: true, entries: rows.map((r) => ({ ...r })), winners });
    if (p.action === 'prizeDraw') {
      const w = pick(rows, Number(p.n), Math.random);
      for (const r of w) { r.wonAt = Date.now(); r.prize = p.label; }
      return reply(w.map((r) => r.rid));
    }
    if (p.action === 'prizeClear') for (const r of rows) if (r.rid === p.rid) { r.wonAt = 0; r.prize = ''; }
    return reply();
  };
}
