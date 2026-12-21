import { QUESTS } from '../config/quests';
import { textHash } from '../analytics/Analytics';
import { loadAggregator, type Row } from './aggregator';
import type { Stats } from './types';

/** ข้อมูลจำลองสำหรับดูหน้าตาหลังบ้าน (admin.html?demo) ไม่ใช่ข้อมูลจริง */
const SCHOOLS = ['โรงเรียนบ้านคลองน้ำใส', 'โรงเรียนวัดท่าน้ำ', 'โรงเรียนอนุบาลสายธาร', 'โรงเรียนประชาบำรุง', 'การประปาสาขาตัวอย่าง', 'โรงเรียนบ้านหนองบัว'];
const QUIZ = [
  ['ทำไมต้องเติมสารส้มก่อนเข้าถังตกตะกอน?', ['ให้ตะกอนเล็ก ๆ จับตัวเป็นฟล็อก', 'ให้น้ำมีรสชาติดีขึ้น', 'ฆ่าเชื้อโรค']],
  ['ทำไมโรงพยาบาลจึงควรได้รับน้ำอย่างต่อเนื่องและมีถังสำรองน้ำ?', ['ใช้ดูแลผู้ป่วยตลอดเวลา', 'เพราะใช้น้ำน้อย', 'ไม่จำเป็น']],
  ['ชั้นใดในถังกรองที่ช่วยดักตะกอนละเอียดที่สุด?', ['ทรายละเอียด', 'กรวดใหญ่', 'กรวดกลาง']],
  ['คลอรีนอิสระคงเหลือที่ปลายท่อมีไว้ทำอะไร?', ['ป้องกันเชื้อโรคระหว่างทาง', 'ทำให้น้ำใส', 'ลดความกระด้าง']],
  ['ถ้าเปิดก๊อกครั้งแรกหลังไม่ได้ใช้นาน ควรทำอย่างไร?', ['ปล่อยน้ำค้างท่อทิ้งสักครู่', 'ดื่มทันที', 'ต้มน้ำ 1 ชั่วโมง']],
  ['แผงโซลาร์ผลิตไฟได้เมื่อใด?', ['ตอนมีแสงแดด', 'ตลอด 24 ชั่วโมง', 'เฉพาะกลางคืน']],
] as const;
const COMMENTS = ['สนุกมาก อยากให้มีด่านเพิ่ม', 'ได้รู้ว่าน้ำประปามาจากไหน', 'มินิเกม Jar Test ยากนิดนึง', 'ภาพสวย ตัวละครน่ารัก', 'เล่นบนมือถือแล้วร้อนเครื่อง', 'อยากให้มีโหมดแข่งกับเพื่อน', 'ครูให้เล่นในห้องเรียน เด็ก ๆ ชอบ', 'หาทางไปโซน D ไม่เจอตอนแรก'];

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export function demoStats(days: number, now = Date.now()): Stats {
  const r = rng(42);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const id = () => Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(r() * 36)]).join('');
  const rows: Row[] = [];
  const main = QUESTS.filter((q) => q.kind === 'main').sort((a, b) => a.number - b.number);
  const side = QUESTS.filter((q) => q.kind === 'side');
  const span = Math.max(days, 30);
  const DAY = 86400000;
  for (let p = 0; p < span * 22; p++) {
    const pid = id();
    const device = r() < 0.52 ? 'desktop' : r() < 0.6 ? 'phone' : 'tablet';
    // คาบเรียน: วันธรรมดา 9–15 น. มากกว่า
    const dayAgo = Math.floor(r() ** 1.3 * span);
    let t = now - dayAgo * DAY;
    const thai = new Date(t + 7 * 3600000);
    const wd = (thai.getUTCDay() + 6) % 7;
    const hour = wd < 5 && r() < 0.7 ? 9 + Math.floor(r() * 7) : 7 + Math.floor(r() * 15);
    t = t - ((thai.getUTCHours() - hour) * 3600000) - thai.getUTCMinutes() * 60000 + Math.floor(r() * 3600000);
    if (t > now) t = now - Math.floor(r() * 3600000);
    const ev = (ms: number, sid: string, e: string, d = '', s: number | '' = '', x = '') => rows.push([ms, pid, sid, e, d, device, s, '1', x]);
    let sid = id();
    ev(t, sid, 'visit');
    if (r() < 0.18) continue; // เข้ามาดูแต่ไม่เล่น
    const sessions = 1 + (r() < 0.35 ? 1 + Math.floor(r() * 3) : 0);
    let qi = 0, clock = t + 30000, done = false;
    const skill = r();
    for (let s = 0; s < sessions && !done; s++) {
      if (s > 0) { sid = id(); clock += (1 + Math.floor(r() * 3)) * DAY; if (clock > now) break; ev(clock, sid, 'visit'); }
      ev(clock, sid, 'start', s ? 'continue' : 'new');
      const t0 = clock;
      const budget = (12 + r() * 45) * 60000;
      if (qi === 0 && r() < 0.1) { ev(clock + 60000, sid, 'end', '', 60); continue; }
      while (clock - t0 < budget && qi < main.length) {
        const q = main[qi];
        ev(clock, sid, 'accept', q.id);
        if (qi === 0) ev(clock, sid, 'zone', 'A');
        const objs = q.objectives;
        const quit = r() < 0.05 + (qi === 4 ? 0.12 : qi === 8 ? 0.08 : 0) * (1.3 - skill);
        let k = 0;
        for (; k < objs.length; k++) {
          clock += (1 + r() * 4) * 60000;
          if (quit && k >= objs.length / 2) break;
          ev(clock, sid, 'step', `${q.id}:${objs[k].id}`);
        }
        if (quit) { clock += 3 * 60000; break; }
        if (r() < 0.6) {
          const [text, opts] = QUIZ[qi % QUIZ.length];
          const qh = textHash(text);
          const wrong = r() > 0.35 + skill * 0.5 - (qi % QUIZ.length === 0 ? 0.25 : 0);
          if (wrong) { const o = 1 + Math.floor(r() * 2); ev(clock, sid, 'answer', `${q.id}:${qh}:${o}:0`, '', `${text} \u27EB ${opts[o]}`); }
          ev(clock + 20000, sid, 'answer', `${q.id}:${qh}:0:1`, '', `${text} \u27EB ${opts[0]}`);
        }
        ev(clock, sid, 'quest', q.id);
        const zone = { 1: 'B', 3: 'C', 8: 'D', 10: 'E', 11: 'F' }[qi + 1];
        if (zone) ev(clock, sid, 'zone', zone);
        if (qi >= 8 && r() < 0.4) { const sq = pick(side); ev(clock, sid, 'accept', sq.id); if (r() < 0.7) ev(clock + 5 * 60000, sid, 'quest', sq.id); }
        qi++;
      }
      const played = Math.round((clock - t0) / 1000);
      for (let ps = 180; ps < played; ps += 180) ev(t0 + ps * 1000, sid, 'ping', '', ps);
      if (qi >= main.length) {
        done = true;
        ev(clock, sid, 'complete');
        if (r() < 0.75) { const rating = Math.min(5, Math.max(1, Math.round(3.6 + skill * 1.6 + (r() - 0.5) * 2))); ev(clock + 10000, sid, 'rate', String(rating), '', r() < 0.5 ? pick(COMMENTS) : ''); }
        if (r() < 0.8) ev(clock + 30000, sid, 'cert', '', '', r() < 0.85 ? pick(SCHOOLS) : '');
      }
      ev(clock, sid, 'end', '', played);
    }
  }
  rows.sort((a, b) => a[0] - b[0]);
  // ออนไลน์ตอนนี้
  for (let i = 0; i < 7; i++) rows.push([now - i * 30000, `live${i}aaaaaaa`, `livesid${i}aaaa`, 'ping', '', i % 2 ? 'phone' : 'desktop', 600, '1', '']);
  return loadAggregator()(rows.filter((x) => x[0] <= now), now, days);
}
