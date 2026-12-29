/** ส่งข้อมูลลงทะเบียนลุ้นรางวัลไป Apps Script และรอคำยืนยันว่าบันทึกแล้วจริง */
export interface PrizeEntry { rid: string; name: string; org: string; contact: string; minutes: number; agree: boolean; consent: string }
export type PrizeResult = 'saved' | 'closed' | 'failed';

const FETCH_MS = 15_000;
const CHECK_MS = 10_000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ถามหลังบ้านว่ามีรายการนี้แล้วหรือยัง ผ่านแท็ก <script> (JSONP) */
function check(endpoint: string, rid: string): Promise<boolean> {
  return new Promise((resolve) => {
    const name = `__mwaPrize${Math.random().toString(36).slice(2, 10)}`;
    const w = window as unknown as Record<string, unknown>;
    const s = document.createElement('script');
    const finish = (v: boolean) => { clearTimeout(timer); s.remove(); w[name] = () => undefined; resolve(v); };
    const timer = setTimeout(() => finish(false), CHECK_MS);
    w[name] = (r: { saved?: boolean }) => finish(r?.saved === true);
    s.onerror = () => finish(false);
    s.referrerPolicy = 'no-referrer';
    s.src = `${endpoint}?action=prizeCheck&rid=${rid}&callback=${name}`;
    document.head.appendChild(s);
  });
}

/** ส่งด้วยฟอร์มใน iframe ที่ซ่อนไว้ (ข้อมูลอยู่ใน body ไม่อยู่ใน URL) */
function postForm(endpoint: string, body: string) {
  const frame = document.createElement('iframe');
  frame.name = `mwa-prize-${Date.now()}`;
  frame.hidden = true;
  const form = document.createElement('form');
  form.method = 'POST'; form.action = endpoint; form.target = frame.name; form.hidden = true;
  const field = document.createElement('input');
  field.name = 'prize'; field.value = body;
  form.appendChild(field);
  document.body.append(frame, form);
  form.submit();
  form.remove();
  setTimeout(() => frame.remove(), 60_000);
}

/**
 * วิธีหลักคือ fetch ซึ่งได้คำตอบกลับทันที ถ้าใช้ไม่ได้ (Safari บางเครื่องค้างเมื่อ fetch ข้ามโดเมนไป script.google.com)
 * ส่งซ้ำด้วยฟอร์มแล้วถามว่าบันทึกหรือยัง ส่งซ้ำได้ไม่เกิดรายการซ้ำเพราะหลังบ้านบันทึก 1 รายการต่อ rid
 */
export async function submitPrize(endpoint: string, entry: PrizeEntry): Promise<PrizeResult> {
  const body = JSON.stringify({ type: 'prize', ...entry });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_MS);
  try {
    const r = await fetch(endpoint, { method: 'POST', body, credentials: 'omit', signal: ctl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
    const j = await r.json() as { ok?: boolean; saved?: unknown; error?: string };
    if (j.ok && j.saved === true) return 'saved';
    if (j.error === 'closed') return 'closed';
    if (j.error) return 'failed';
  } catch { /* ลองวิธีสำรอง */ } finally { clearTimeout(timer); }
  postForm(endpoint, body);
  for (let i = 0; i < 3; i++) {
    await wait(2500);
    if (await check(endpoint, entry.rid)) return 'saved';
  }
  return 'failed';
}
