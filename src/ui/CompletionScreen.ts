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

/** หน้าสรุปเมื่อจบภารกิจของ Phase 1 พร้อมใบประกาศที่พิมพ์ได้ */
export function openCompletionScreen(qm: QuestManager, prog: Progression, playTime: number, onContinue: () => void) {
  const m = openModal('🎉 สำเร็จภารกิจช่วงต้นน้ำ (Phase 1)!', { wide: true, onClose: onContinue });
  const done = QUESTS.filter((q) => qm.rt(q.id).state === 'completed');
  const mainTotal = QUESTS.filter((q) => q.kind === 'main' && q.phase <= CURRENT_PHASE).length;
  const mainDone = done.filter((q) => q.kind === 'main').length;
  const badges = ACHIEVEMENTS.filter((a) => prog.hasAchievement(a.id));
  m.body.innerHTML = `
    <p>ยอดเยี่ยม! เธอช่วยดูแล <b>น้ำดิบ</b> ตั้งแต่แหล่งน้ำ ผ่านคลองส่งน้ำ จนถึงสถานีสูบน้ำ เพื่อส่งต่อไปยังโรงงานผลิตน้ำแล้ว</p>
    <div class="complete-stats">
      <div><b>${mainDone}/${mainTotal}</b>ภารกิจหลัก (Phase 1)</div>
      <div><b>${done.length - mainDone}</b>ภารกิจย่อย</div>
      <div><b>${prog.score().toLocaleString('th-TH')}</b>คะแนน</div>
      <div><b>${formatTime(playTime)}</b>เวลาเล่น</div>
      <div><b>Lv.${prog.level.level}</b>${prog.level.title}</div>
      <div><b>💧 ${prog.coins}</b>Water Drop Coins</div>
    </div>
    <h4>🏅 เหรียญรางวัล (${badges.length}/${ACHIEVEMENTS.length})</h4>
    <p>${badges.map((b) => `${b.icon} ${escapeHtml(b.name)}`).join(' • ') || '-'}</p>
    <h4>📚 ความรู้ที่ได้รับ</h4>
    <ul>${done.flatMap((q) => q.knowledge ?? []).map((k) => `<li>${escapeHtml(k)}</li>`).join('')}</ul>
    <p class="sim-tag">ภารกิจ 4–12 (โรงงานผลิตน้ำ ห้องปฏิบัติการ ระบบจ่ายน้ำ) จะเปิดใน Phase ถัดไป ใบประกาศ Water Guardian ฉบับเต็มจะได้รับเมื่อจบเกม</p>`;
  const cert = el('div', 'certificate');
  cert.innerHTML = `<div style="font-size:42px">💧</div><div>MWA Water Adventure • ภารกิจพิทักษ์สายน้ำ</div><h3>ใบรับรองการฝึกงาน ช่วงต้นน้ำ</h3><div>มอบให้แก่</div>`;
  const name = el('input') as HTMLInputElement;
  name.placeholder = 'พิมพ์ชื่อเล่นของเธอ (ไม่บันทึก)';
  name.maxLength = 40;
  name.setAttribute('aria-label', 'ชื่อบนใบรับรอง');
  cert.appendChild(name);
  cert.appendChild(el('div', '', `<p>ผ่านการเรียนรู้ภารกิจ Save the River, Follow the Water และ Start the Pump<br>ระดับ: <b>${prog.level.title} (${prog.level.titleTh})</b></p><small>${new Date().toLocaleDateString('th-TH', { dateStyle: 'long' })} • เกมเพื่อการศึกษา (ต้นแบบ Phase 1)</small>`));
  m.body.appendChild(cert);
  m.foot.append(
    button('🖨️ พิมพ์ใบรับรอง', 'white no-print', () => window.print()),
    button('▶ สำรวจต่อ', 'green no-print', () => m.close()),
  );
}
