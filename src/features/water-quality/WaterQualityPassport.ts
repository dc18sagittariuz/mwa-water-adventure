import { WQ_STAGES } from '../../config/waterQuality';
import type { GameState } from '../../core/GameState';
import { el, escapeHtml } from '../../ui/dom';
import { openModal } from '../../ui/Modal';
import { fmtDate } from './WaterQualityFormat';
import { LEARN_TOPICS } from './WaterQualityMapUI';
import { paramDef } from './WaterQualityParameters';
import { QUEST_ID, SCENARIO, microStatus, resultsFor, type WaterQualitySave } from './WaterQualityScenario';
import type { ParameterId } from './WaterQualityTypes';
import { resultsTableHtml } from './WaterQualityQuest';
import './water-quality.css';

/**
 * Water Passport: หมวด Community Water Quality
 * - จุดที่เก็บตัวอย่าง ผลตรวจจำลอง วันที่ทำภารกิจ พารามิเตอร์ที่เรียนรู้ ความรู้ที่ปลดล็อก เหรียญรางวัล
 * - กราฟเปรียบเทียบค่าจำลองตามเส้นทางน้ำ (น้ำดิบ → ระหว่างผลิต → หลังผลิต → ระบบจ่าย → บ้านผู้ใช้น้ำ)
 *   เปรียบเทียบทีละพารามิเตอร์ หน่วยเดียวกัน และใช้เฉพาะข้อมูลจำลอง (ไม่รวมกับข้อมูลจริง)
 */
const STAGE_KEYS: { key: string; label: string }[] = [
  { key: 'river', label: 'น้ำดิบ' }, { key: 'settled', label: 'ระหว่างผลิต (หลังตกตะกอน)' },
  { key: 'clear', label: 'หลังผลิต (ถังน้ำใส)' }, { key: 'network', label: 'ระบบจ่าย (ท่อประธาน)' },
];
const STAGE_PARAM: Record<string, string> = { turbidity: 'turbidity', ph: 'ph', free_residual_chlorine: 'chlorine', tds: 'tds', conductivity: 'conductivity' };
const CHART_PARAMS: ParameterId[] = ['turbidity', 'free_residual_chlorine', 'ph', 'tds'];

function chartSvg(pid: ParameterId, s: WaterQualitySave) {
  const p = paramDef(pid)!;
  const bars: { label: string; v: number; home?: boolean }[] = STAGE_KEYS.map((st) => ({ label: st.label, v: Number(WQ_STAGES[st.key].values[STAGE_PARAM[pid]]) }));
  for (const loc of SCENARIO.locations) {
    const r = resultsFor(loc, s.samples[loc.locationId]).find((x) => x.parameterId === pid);
    if (r?.testStatus === 'completed' && r.value !== null) bars.push({ label: `บ้าน: ${loc.name.replace('บ้าน', '')}`, v: r.value, home: true });
  }
  const W = 640, rowH = 34, H = bars.length * rowH + 30, left = 190, max = Math.max(...bars.map((b) => b.v), 1e-6);
  const rows = bars.map((b, i) => {
    const y = 10 + i * rowH, w = Math.max(2, ((W - left - 90) * b.v) / max);
    return `<text x="${left - 8}" y="${y + 20}" text-anchor="end" font-size="14" fill="#3e2a17">${escapeHtml(b.label)}</text>
      <rect x="${left}" y="${y + 6}" width="${w}" height="20" rx="5" fill="${b.home ? '#2e7d32' : '#1e88e5'}"/>
      <text x="${left + w + 6}" y="${y + 21}" font-size="14" font-weight="700" fill="#1b2a36">${b.v}${p.units[0] ? ` ${escapeHtml(p.units[0])}` : ''}</text>`;
  }).join('');
  return `<svg class="wqp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(p.nameTh)} ตามเส้นทางน้ำ (ข้อมูลจำลอง)">${rows}
    <text x="${left}" y="${H - 4}" font-size="12" fill="#6d5a43">${escapeHtml(p.nameTh)}${p.units[0] ? ` (${escapeHtml(p.units[0])})` : ''} • ข้อมูลจำลองในเกม • แกนเริ่มที่ 0</text></svg>`;
}

export function openWaterPassport(state: GameState) {
  if (document.pointerLockElement) document.exitPointerLock();
  const s = ((state.data as { waterQuality?: WaterQualitySave }).waterQuality) ?? { samples: {}, learned: [] };
  const q = state.data.quests[QUEST_ID];
  const doneQuest = q?.state === 'completed';
  const m = openModal('📗 Water Passport • Community Water Quality', { wide: true });
  m.root.classList.add('wqp-modal');
  const dates = Object.values(s.samples).map((r) => r.collectedAt).sort();
  const learned = LEARN_TOPICS.filter((t) => s.learned.includes(t.id));
  m.body.innerHTML = `
    <div class="wqp-card"><h4>🏅 ภารกิจนักสำรวจคุณภาพน้ำชุมชน</h4>
      ${doneQuest ? '<span class="wqp-stamp">✔ Community Water Guardian</span>' : `<span>สถานะ: ${q?.state === 'active' || q?.state === 'ready' ? 'กำลังทำภารกิจ' : 'ยังไม่ได้เริ่ม'}</span>`}
      <div>วันที่ทำภารกิจ: ${dates.length ? `${fmtDate(dates[0])}${s.completedAt ? ` – ${fmtDate(s.completedAt)}` : ''}` : '—'}</div></div>
    <div class="wqp-card"><h4>📍 จุดที่เก็บตัวอย่าง</h4>
      <table class="wq-table"><tr><th>จุด</th><th>Sample ID</th><th>เวลาเก็บ</th><th>ภาคสนาม</th><th>ห้องปฏิบัติการ</th><th>จุลชีววิทยา</th></tr>
      ${SCENARIO.locations.map((l) => {
        const r = s.samples[l.locationId];
        const lab = r?.lab ? (['physical', 'chemical', 'micro'] as const).filter((k) => r.lab?.[k]).length : 0;
        const ms = microStatus(r, l);
        return `<tr><td>${escapeHtml(l.name)}</td><td>${escapeHtml(r?.sampleId ?? '—')}</td><td>${r ? fmtDate(r.collectedAt, true) : 'ยังไม่เก็บ'}</td><td>${r?.fieldTestedAt ? '✔' : '—'}</td><td>${lab}/3 ห้อง</td><td>${{ not_tested: 'ยังไม่ได้ตรวจ', pending: '⏳ รอผล', detected: '⚠️ พบ', not_detected: '✔ ไม่พบ' }[ms]}</td></tr>`;
      }).join('')}</table></div>
    <div class="wqp-card"><h4>🧪 ผลตรวจจำลอง</h4>${resultsTableHtml(s)}</div>
    <div class="wqp-card"><h4>📊 เปรียบเทียบตามเส้นทางน้ำ (ข้อมูลจำลอง)</h4><div class="wqp-params"></div><div class="wqp-chart-wrap"></div>
      <p class="wq-note">แต่ละกราฟเปรียบเทียบพารามิเตอร์เดียวกันในหน่วยเดียวกันเท่านั้น ค่าบ้านผู้ใช้น้ำแสดงหลังตรวจจริงในภารกิจ ไม่เฉลี่ยรวมกัน</p></div>
    <div class="wqp-card"><h4>📘 พารามิเตอร์ที่เรียนรู้ (${learned.length}/${LEARN_TOPICS.length})</h4>${learned.length ? `<ul>${learned.map((t) => `<li>${escapeHtml(t.title)}</li>`).join('')}</ul>` : '<p>ยังไม่ได้อ่านความรู้บนป้ายแผนที่</p>'}</div>`;
  const pw = m.body.querySelector('.wqp-params')!, cw = m.body.querySelector('.wqp-chart-wrap')!;
  let cur: ParameterId = 'turbidity';
  const render = () => {
    pw.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.p === cur));
    cw.innerHTML = chartSvg(cur, s);
  };
  for (const pid of CHART_PARAMS) {
    const b = el('button', '', `${paramDef(pid)!.icon} ${escapeHtml(paramDef(pid)!.short)}`);
    b.dataset.p = pid;
    b.addEventListener('click', () => { cur = pid; render(); });
    pw.appendChild(b);
  }
  render();
  const b = el('button', 'btn', 'ปิด');
  b.addEventListener('click', () => m.close());
  m.foot.appendChild(b);
  return m;
}
