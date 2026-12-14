import { openModal } from './Modal';
import { el, button, escapeHtml } from './dom';
import { QUESTS, CURRENT_PHASE } from '../config/quests';
import { ACHIEVEMENTS } from '../config/achievements';
import type { QuestManager } from '../quests/QuestManager';
import type { Progression } from '../core/Progression';

export function formatTime(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h} ชม. ${m} นาที` : `${m} นาที ${s} วินาที`;
}

const PHASE_TEXT: Record<number, { title: string; intro: string; cert: string; learned: string; next: string }> = {
  1: {
    title: '🎉 สำเร็จภารกิจช่วงต้นน้ำ (Phase 1)!',
    intro: 'ยอดเยี่ยม! เธอช่วยดูแล <b>น้ำดิบ</b> ตั้งแต่แหล่งน้ำ ผ่านคลองส่งน้ำ จนถึงสถานีสูบน้ำ เพื่อส่งต่อไปยังโรงงานผลิตน้ำแล้ว',
    cert: 'ใบรับรองการฝึกงาน ช่วงต้นน้ำ',
    learned: 'Save the River, Follow the Water และ Start the Pump',
    next: 'ประตูไป <b>Zone C: โรงงานผลิตน้ำ</b> เปิดแล้ว! ภารกิจ 4–8 รออยู่ ส่วนภารกิจ 9–12 (ห้องปฏิบัติการ ระบบจ่ายน้ำ) จะเปิดใน Phase ถัดไป',
  },
  2: {
    title: '🎉 สำเร็จภารกิจโรงงานผลิตน้ำ (Phase 2)!',
    intro: 'ยอดเยี่ยม! เธอติดตามน้ำตั้งแต่ตรวจน้ำดิบ ทดลอง Jar Test ควบคุมการตกตะกอน ประกอบถังกรอง จนถึงการฆ่าเชื้อด้วยคลอรีน',
    cert: 'ใบรับรองการฝึกงาน โรงงานผลิตน้ำ',
    learned: 'Raw Water Detective, Jar Test Challenge, Sedimentation Master, Filter Builder และ Germ Defender',
    next: 'ประตูไป <b>Zone D: ศูนย์ห้องปฏิบัติการ</b> เปิดแล้ว! น้ำที่ผลิตแล้วต้องตรวจยืนยันคุณภาพก่อนส่งจ่าย ภารกิจ 9–10 รออยู่ ใบประกาศ Water Guardian ฉบับเต็มจะได้รับเมื่อจบเกม',
  },
  3: {
    title: '🎉 สำเร็จภารกิจห้องปฏิบัติการ (Phase 3)!',
    intro: 'ยอดเยี่ยม! เธอตรวจวิเคราะห์ตัวอย่างน้ำทั้งทางกายภาพ เคมี และจุลชีววิทยา แปลผลเทียบกับเกณฑ์ และตรวจถังเก็บน้ำใสจนน้ำพร้อมส่งเข้าระบบจ่าย',
    cert: 'ใบรับรองการฝึกงาน ห้องปฏิบัติการคุณภาพน้ำ',
    learned: 'Water Quality Scientist และ Clear Water Ready',
    next: 'ประตูไป <b>Zone E: ระบบจ่ายน้ำ</b> เปิดแล้ว! ภารกิจ 11–12 (สถานีสูบจ่าย ระบบท่อ และชุมชนผู้ใช้น้ำ) รออยู่ ใบประกาศ Water Guardian ฉบับเต็มจะได้รับเมื่อจบเกม',
  },
  4: {
    title: '🏆 ภารกิจพิทักษ์สายน้ำ สำเร็จครบทุกภารกิจ!',
    intro: 'ยินดีด้วย! เธอติดตามน้ำตั้งแต่ <b>แหล่งน้ำดิบ</b> ผ่าน <b>โรงงานผลิตน้ำ</b> <b>ห้องปฏิบัติการ</b> <b>สถานีสูบจ่ายและระบบท่อ</b> จนถึง <b>ก๊อกน้ำของทุกบ้าน</b> และช่วยชุมชนใช้น้ำอย่างรู้คุณค่า',
    cert: 'ใบประกาศเกียรติคุณ ผู้พิทักษ์สายน้ำ (Water Guardian)',
    learned: 'ครบทั้ง 12 ภารกิจหลัก ตั้งแต่ Save the River จนถึง Water for Everyone',
    next: 'เกมยังเปิดให้สำรวจต่อได้ ลองเล่นภารกิจย่อยที่เหลือ ตามหาหยดน้ำลับ หรือกลับไปทบทวนความรู้ในแต่ละโซน',
  },
};

/** หน้าสรุปเมื่อจบภารกิจของแต่ละ Phase พร้อมใบรับรองที่พิมพ์ได้ */
export function openCompletionScreen(phase: number, qm: QuestManager, prog: Progression, playTime: number, onContinue: () => void) {
  const T = PHASE_TEXT[phase] ?? PHASE_TEXT[1];
  // ใบประกาศให้เฉพาะเมื่อจบภารกิจหลักครบทุกภารกิจจนถึงภารกิจสุดท้าย (ภารกิจย่อยไม่มีผล)
  const final = phase === 4 && qm.allMainDone();
  const title = phase === 4 && !final ? '🎉 จบภารกิจสุดท้ายแล้ว! แต่ยังมีภารกิจหลักที่ยังไม่สำเร็จ' : T.title;
  const m = openModal(title, { wide: true, onClose: onContinue });
  const done = QUESTS.filter((q) => qm.rt(q.id).state === 'completed');
  const mainTotal = QUESTS.filter((q) => q.kind === 'main' && q.phase <= Math.min(phase, CURRENT_PHASE)).length;
  const mainDone = done.filter((q) => q.kind === 'main').length;
  const badges = ACHIEVEMENTS.filter((a) => prog.hasAchievement(a.id));
  // หน้าสุดท้าย: สรุปความรู้หลัก 1 ข้อต่อภารกิจ เพื่อไม่ให้ยาวเกินไป
  const knowledge = final
    ? done.filter((q) => q.kind === 'main').map((q) => q.knowledge?.[0]).filter((k): k is string => !!k)
    : done.filter((q) => q.phase === phase || q.kind === 'side').flatMap((q) => q.knowledge ?? []);
  m.body.innerHTML = `
    <p>${T.intro}</p>
    <div class="complete-stats">
      <div><b>${mainDone}/${mainTotal}</b>ภารกิจหลัก</div>
      <div><b>${done.length - mainDone}</b>ภารกิจย่อย</div>
      <div><b>${prog.score().toLocaleString('th-TH')}</b>คะแนน</div>
      <div><b>${formatTime(playTime)}</b>เวลาเล่น</div>
      <div><b>Lv.${prog.level.level}</b>${prog.level.title}</div>
      <div><b>💧 ${prog.coins}</b>Water Drop Coins</div>
    </div>
    <h4>🏅 เหรียญรางวัล (${badges.length}/${ACHIEVEMENTS.length})</h4>
    <p>${badges.map((b) => `${b.icon} ${escapeHtml(b.name)}`).join(' • ') || '-'}</p>
    <h4>📚 ${final ? 'สรุปความรู้ตลอดเส้นทางของน้ำ' : `ความรู้ที่ได้รับใน Phase ${phase}`}</h4>
    <ul>${knowledge.map((k) => `<li>${escapeHtml(k)}</li>`).join('')}</ul>
    <p class="sim-tag">คะแนนเกมแยกจากค่าคุณภาพน้ำ ค่าคุณภาพน้ำทั้งหมดในเกมเป็นข้อมูลจำลอง</p>
    <p>${T.next}</p>`;
  if (!final) {
    m.body.appendChild(el('p', 'cert-later', '🏆 ใบประกาศ <b>Water Guardian</b> จะได้รับเมื่อทำภารกิจหลักครบทุกภารกิจจนถึงภารกิจสุดท้าย'));
    m.foot.append(button('▶ เล่นต่อ', 'green', () => m.close()));
    return;
  }
  const cert = el('div', 'certificate final');
  cert.innerHTML = `<div style="font-size:42px">${final ? '🏆' : '💧'}</div><div>MWA Water Adventure • ภารกิจพิทักษ์สายน้ำ</div><h3>${T.cert}</h3><div>มอบให้แก่</div>`;
  const name = el('input') as HTMLInputElement;
  name.placeholder = 'พิมพ์ชื่อเล่นของเธอ (ไม่บันทึก)';
  name.maxLength = 40;
  name.setAttribute('aria-label', 'ชื่อบนใบรับรอง');
  cert.appendChild(name);
  cert.appendChild(el('div', '', `<p>ผ่านการเรียนรู้ภารกิจ ${T.learned}<br>ระดับ: <b>${prog.level.title} (${prog.level.titleTh})</b></p><small>${new Date().toLocaleDateString('th-TH', { dateStyle: 'long' })} • ${final ? 'เกมเพื่อการศึกษา MWA Water Adventure • ค่าคุณภาพน้ำในเกมเป็นข้อมูลจำลอง' : `เกมเพื่อการศึกษา (ใบรับรองช่วง Phase ${phase})`}</small>`));
  m.body.appendChild(cert);
  m.foot.append(
    button('🖨️ พิมพ์ใบรับรอง', 'white no-print', () => window.print()),
    button('▶ สำรวจต่อ', 'green no-print', () => m.close()),
  );
}
