import { openModal } from './Modal';
import { el, button, escapeHtml } from './dom';
import { loadCertificateConfig, buildCertificate, printCertificate, cleanupCertificatePrint } from './Certificate';
import { saveCertificatePdf, isStandaloneApp } from './CertificateExport';
import { QUESTS, CURRENT_PHASE } from '../config/quests';
import { ACHIEVEMENTS } from '../config/achievements';
import type { QuestManager } from '../quests/QuestManager';
import type { Progression } from '../core/Progression';
import { analytics } from '../analytics/Analytics';
import { dateLocale, mainTitle, tr } from '../localization/runtime';

const ORG_KEY = 'mwa_cert_org';
const FACES = ['😞', '🙁', '😐', '🙂', '😍'];
const FACE_LABEL = ['ไม่ชอบเลย', 'ไม่ค่อยชอบ', 'เฉย ๆ', 'ชอบ', 'ชอบมาก'];

/** ให้คะแนนความพึงพอใจ + ความคิดเห็นสั้น ๆ (ส่งไปหลังบ้านแบบไม่ระบุตัวตน) คืนฟังก์ชันส่งค้างไว้ตอนปิดหน้า */
function feedbackPanel(): { root: HTMLElement; flush: () => void } {
  const root = el('div', 'feedback-panel no-print');
  root.appendChild(el('h4', '', `💬 ${escapeHtml(tr(analytics.config.feedback.question))}`));
  const faces = el('div', 'fb-faces');
  faces.setAttribute('role', 'radiogroup');
  faces.setAttribute('aria-label', 'ให้คะแนน 1 ถึง 5');
  const comment = el('textarea', 'fb-comment') as HTMLTextAreaElement;
  comment.maxLength = 200;
  comment.rows = 2;
  comment.placeholder = 'อยากบอกอะไรเรา? (ไม่บังคับ ไม่ต้องใส่ชื่อ)';
  comment.setAttribute('aria-label', 'ความคิดเห็น');
  let rating = 0, sent = false;
  const send = button('ส่งความคิดเห็น', 'small', () => submit());
  send.disabled = true;
  FACES.forEach((f, i) => {
    const b = el('button', 'fb-face', `<span>${f}</span><small>${FACE_LABEL[i]}</small>`) as HTMLButtonElement;
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.addEventListener('click', () => {
      rating = i + 1;
      faces.querySelectorAll('.fb-face').forEach((x, j) => { x.classList.toggle('on', j === i); x.setAttribute('aria-checked', String(j === i)); });
      send.disabled = false;
    });
    faces.appendChild(b);
  });
  const row = el('div', 'fb-row');
  row.append(comment, send);
  root.append(faces, row);
  const submit = () => {
    if (sent || !rating) return;
    sent = true;
    analytics.track('rate', String(rating), undefined, comment.value.trim());
    analytics.flush();
    root.innerHTML = '<p class="fb-thanks">💙 ขอบคุณที่ช่วยบอกเรา! ความคิดเห็นของเธอจะช่วยให้เกมดีขึ้น</p>';
  };
  return { root, flush: submit };
}


export function formatTime(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h} ชม. ${m} นาที` : `${m} นาที ${s} วินาที`;
}

const PHASE_TEXT: Record<number, { title: string; intro: string; cert: string; learned: string; next: string }> = {
  1: {
    title: '🎉 สำเร็จภารกิจช่วงต้นน้ำ!',
    intro: 'ยอดเยี่ยม! เธอช่วยดูแล <b>น้ำดิบ</b> ตั้งแต่แหล่งน้ำ ผ่านคลองส่งน้ำ จนถึงสถานีสูบน้ำ เพื่อส่งต่อไปยังโรงงานผลิตน้ำแล้ว',
    cert: 'ใบรับรองการฝึกงาน ช่วงต้นน้ำ',
    learned: 'Save the River, Follow the Water และ Start the Pump',
    next: 'ประตูไป <b>Zone C: โรงงานผลิตน้ำ</b> เปิดแล้ว! ภารกิจ 4–8 รออยู่ จากนั้นจะต่อด้วยห้องปฏิบัติการ ระบบจ่ายน้ำ และชุมชนผู้ใช้น้ำ (ภารกิจ 9–12)',
  },
  2: {
    title: '🎉 สำเร็จภารกิจโรงงานผลิตน้ำ!',
    intro: 'ยอดเยี่ยม! เธอติดตามน้ำตั้งแต่ตรวจน้ำดิบ ทดลอง Jar Test ควบคุมการตกตะกอน ประกอบถังกรอง จนถึงการฆ่าเชื้อด้วยคลอรีน',
    cert: 'ใบรับรองการฝึกงาน โรงงานผลิตน้ำ',
    learned: 'Raw Water Detective, Jar Test Challenge, Sedimentation Master, Filter Builder และ Germ Defender',
    next: 'ประตูไป <b>Zone D: ศูนย์ห้องปฏิบัติการ</b> เปิดแล้ว! น้ำที่ผลิตแล้วต้องตรวจยืนยันคุณภาพก่อนส่งจ่าย ภารกิจ 9–10 รออยู่ ใบประกาศ Water Guardian ฉบับเต็มจะได้รับเมื่อจบเกม',
  },
  3: {
    title: '🎉 สำเร็จภารกิจห้องปฏิบัติการ!',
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
    next: 'เกมยังเปิดให้สำรวจต่อได้ ทำภารกิจย่อยที่เหลือให้ครบ เพื่อปลดล็อก <b>ฉากจบพิเศษ</b> และ <b>ภาพอวดเพื่อน</b> ที่แชร์ลงโซเชียลได้',
  },
};

/** หน้าสรุปเมื่อจบภารกิจของแต่ละ Phase พร้อมใบรับรองที่พิมพ์ได้ */
export function openCompletionScreen(phase: number, qm: QuestManager, prog: Progression, playTime: number, onContinue: () => void) {
  const T = PHASE_TEXT[phase] ?? PHASE_TEXT[1];
  // ใบประกาศให้เฉพาะเมื่อจบภารกิจหลักครบทุกภารกิจจนถึงภารกิจสุดท้าย (ภารกิจย่อยไม่มีผล)
  const final = phase === 4 && qm.allMainDone();
  const title = phase === 4 && !final ? '🎉 จบภารกิจสุดท้ายแล้ว! แต่ยังมีภารกิจหลักที่ยังไม่สำเร็จ' : T.title;
  let flushFeedback: () => void = () => {};
  const m = openModal(title, { wide: true, onClose: () => { flushFeedback(); cleanupCertificatePrint(); onContinue(); } });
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
      <div><b>${prog.score().toLocaleString(dateLocale())}</b>คะแนน</div>
      <div><b>${formatTime(playTime)}</b>เวลาเล่น</div>
      <div><b>Lv.${prog.level.level}</b>${mainTitle(prog.level)}</div>
      <div><b>💧 ${prog.coinsEarned}</b>Water Drop Coins ที่สะสมได้</div>
    </div>
    <h4>🏅 เหรียญรางวัล (${badges.length}/${ACHIEVEMENTS.length})</h4>
    <p>${badges.map((b) => `${b.icon} ${escapeHtml(b.name)}`).join(' • ') || '-'}</p>
    <h4>📚 ${final ? 'สรุปความรู้ตลอดเส้นทางของน้ำ' : 'ความรู้ที่ได้รับในช่วงนี้'}</h4>
    <ul>${knowledge.map((k) => `<li>${escapeHtml(k)}</li>`).join('')}</ul>
    <p class="sim-tag">คะแนนเกมแยกจากค่าคุณภาพน้ำ ค่าคุณภาพน้ำทั้งหมดในเกมเป็นข้อมูลจำลอง</p>
    <p>${T.next}</p>`;
  if (!final) {
    m.body.appendChild(el('p', 'cert-later', '🏆 ใบประกาศ <b>Water Guardian</b> จะได้รับเมื่อทำภารกิจหลักครบทุกภารกิจจนถึงภารกิจสุดท้าย'));
    m.foot.append(button('▶ เล่นต่อ', 'green', () => m.close()));
    return;
  }
  // ระบบหลังบ้าน (ถ้าตั้งค่าไว้): ให้คะแนนความพึงพอใจ และช่องโรงเรียน/หน่วยงานเพื่อนับใบประกาศ
  let org: HTMLInputElement | null = null;
  if (analytics.enabled) {
    if (analytics.config.feedback.enabled) { const fb = feedbackPanel(); flushFeedback = fb.flush; m.body.appendChild(fb.root); }
    if (analytics.config.orgField.enabled) {
      const wrap = el('label', 'cert-org no-print', `<span>🏫 ${escapeHtml(tr(analytics.config.orgField.label))} <small>(ไม่บังคับ ใช้นับจำนวนใบประกาศ)</small></span>`);
      org = el('input') as HTMLInputElement;
      org.maxLength = 80;
      org.placeholder = 'เช่น โรงเรียนวัดสุทธิวราราม';
      try { org.value = localStorage.getItem(ORG_KEY) ?? ''; } catch { /* ข้าม */ }
      wrap.appendChild(org);
      m.body.appendChild(wrap);
    }
  }
  // ใบประกาศ: หน้าตา ข้อความ ผู้อนุมัติ และลายเซ็น ตั้งค่าได้ที่ public/certificate/certificate.json
  const slot = el('div', 'cert-slot');
  m.body.appendChild(slot);
  let cert: ReturnType<typeof buildCertificate> | null = null;
  const note = el('p', 'cert-save-note no-print');
  note.setAttribute('role', 'status');
  void loadCertificateConfig().then((cfg) => {
    cert = buildCertificate(cfg);
    slot.append(cert.root, note);
  });
  const track = () => {
    const o = org?.value.trim() ?? '';
    try { if (o) localStorage.setItem(ORG_KEY, o); } catch { /* ข้าม */ }
    analytics.track('cert', '', undefined, o);
    analytics.flush();
  };
  // บันทึก PDF: สร้างไฟล์ในเครื่อง ใช้ได้ทุกที่รวมถึงไอคอนบนหน้าโฮมของ iPhone (ที่หน้าต่างพิมพ์ใช้ไม่ได้)
  const pdfBtn = button('📄 บันทึก PDF', 'white no-print', () => {
    if (!cert) return;
    track();
    note.textContent = '';
    saveCertificatePdf(cert.page, cert.bgImage).then((msg) => { note.textContent = msg; }, (e) => {
      console.error(e);
      note.textContent = '⚠️ สร้างไฟล์ PDF ไม่สำเร็จ ลองใหม่อีกครั้ง หรือจับภาพหน้าจอเก็บไว้แทน';
    });
  });
  m.foot.append(pdfBtn);
  if (!isStandaloneApp()) {
    m.foot.append(button('🖨️ พิมพ์', 'white no-print', () => { if (!cert) return; track(); printCertificate(cert.page); }));
  }
  m.foot.append(
    button('▶ สำรวจต่อ', 'green no-print', () => m.close()),
  );
}
