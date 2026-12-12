import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';

/**
 * Quest 03: แผงควบคุมเครื่องสูบน้ำจำลอง
 * ลำดับเป็นแบบจำลองเพื่อการเรียนรู้ ไม่ใช่คู่มือการเดินเครื่องจริง
 */
type StepId = 'level' | 'suction' | 'motor' | 'discharge' | 'check';
const STEPS: { id: StepId; text: string }[] = [
  { id: 'level', text: 'ตรวจระดับน้ำในบ่อสูบ' },
  { id: 'suction', text: 'เปิดวาล์วด้านดูด' },
  { id: 'motor', text: 'เดินเครื่องสูบน้ำ' },
  { id: 'discharge', text: 'ค่อย ๆ เปิดวาล์วด้านจ่าย (ถึง 100%)' },
  { id: 'check', text: 'ตรวจแรงดันและอัตราการไหล' },
];

function gaugeSvg(value: number, max: number, label: string, unit: string) {
  const a = -Math.PI + (Math.min(value, max) / max) * Math.PI;
  const x = 65 + Math.cos(a) * 46, y = 66 + Math.sin(a) * 46;
  return `<svg class="gauge" viewBox="0 0 130 80"><path d="M14 66 A51 51 0 0 1 116 66" stroke="#546e7a" stroke-width="10" fill="none"/><path d="M84 18 A51 51 0 0 1 116 66" stroke="#43a047" stroke-width="10" fill="none" opacity=".8"/><line x1="65" y1="66" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#ffca28" stroke-width="4" stroke-linecap="round"/><circle cx="65" cy="66" r="6" fill="#eceff1"/><text x="65" y="48" fill="#eceff1" font-size="13" text-anchor="middle">${value.toFixed(1)} ${unit}</text><text x="65" y="79" fill="#80deea" font-size="10" text-anchor="middle">${label}</text></svg>`;
}

export function openPumpPanel(onComplete: () => void, onHint: (text: string) => void, sfx: (n: 'click' | 'success' | 'error' | 'motor') => void) {
  const done = new Set<StepId>();
  let discharge = 0;
  let pressure = 0, flow = 0;
  let finished = false;
  const next = () => STEPS.find((s) => !done.has(s.id))?.id;

  const modal = openModal('⚙️ แผงควบคุมเครื่องสูบน้ำดิบ หมายเลข 1 (จำลอง)', { wide: true, onClose: () => cancelAnimationFrame(raf) });
  modal.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> เปิดระบบสูบน้ำให้ถูกลำดับ เพื่อส่งน้ำดิบไปยังโรงงานผลิตน้ำ ถ้าทำผิดลำดับไม่เป็นไร จะมีคำอธิบายและลองใหม่ได้ทันที<br><span class="sim-tag">⚠️ ลำดับและตัวเลขเป็นแบบจำลองเพื่อการเรียนรู้ ไม่ใช่ขั้นตอนการเดินเครื่องจริง</span>'));
  const wrap = el('div', 'pump-panel');
  const left = el('div', 'pp-box');
  const right = el('div', 'pp-box');
  wrap.append(left, right);
  modal.body.appendChild(wrap);
  const fb = el('div', 'feedback hidden');
  modal.body.appendChild(fb);

  left.innerHTML = '<h4>อุปกรณ์</h4>';
  // 1) ระดับน้ำ
  const lvRow = el('div', 'pp-row');
  const meter = el('div', 'level-meter'); const fill = el('div'); fill.style.height = '0%'; meter.appendChild(fill);
  const lvText = el('div', '', 'ระดับน้ำในบ่อสูบ: <b>?</b>');
  const lvBtn = button('📏 ตรวจระดับน้ำ', 'small', () => act('level'));
  const lvCol = el('div'); lvCol.append(lvText, lvBtn);
  lvRow.append(meter, lvCol);
  // 2) วาล์วด้านดูด
  const suRow = el('div', 'pp-row', '<span>🔴 วาล์วด้านดูด (Suction)</span>');
  const suSw = el('button', 'switch'); suSw.setAttribute('aria-label', 'วาล์วด้านดูด');
  suSw.addEventListener('click', () => act('suction'));
  suRow.appendChild(suSw);
  // 3) มอเตอร์
  const moRow = el('div', 'pp-row');
  const lamp = el('span', 'lamp');
  const moLbl = el('span', '', ' มอเตอร์: หยุด');
  const moLeft = el('span'); moLeft.append(lamp, moLbl);
  const moBtn = button('▶ เดินเครื่อง', 'green small', () => act('motor'));
  moRow.append(moLeft, moBtn);
  // 4) วาล์วด้านจ่าย
  const diRow = el('div', 'pp-row');
  const diLbl = el('span', '', '🟢 วาล์วด้านจ่าย: 0%');
  const diCtl = el('span');
  const diDown = button('−', 'white small', () => setDischarge(discharge - 25));
  const diUp = button('+25%', 'white small', () => setDischarge(discharge + 25));
  diCtl.append(diDown, diUp);
  diRow.append(diLbl, diCtl);
  // 5) ตรวจสอบ
  const ckRow = el('div', 'pp-row');
  const ckBtn = button('✅ ตรวจแรงดันและอัตราการไหล', 'orange small', () => act('check'));
  ckRow.appendChild(ckBtn);
  left.append(lvRow, suRow, moRow, diRow, ckRow);

  right.innerHTML = '<h4>ขั้นตอน</h4>';
  const steps = el('ol', 'steps');
  right.appendChild(steps);
  const gauges = el('div', 'pp-row');
  right.appendChild(gauges);
  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    const n = STEPS.find((s) => s.id === next());
    onHint(n ? `ขั้นต่อไปคือ "${n.text}"` : 'เสร็จแล้ว!');
  });
  const finishBtn = button('✔ เสร็จสิ้น', 'green', () => { modal.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  modal.foot.append(hintBtn, finishBtn);

  function say(html: string, bad = false) {
    fb.classList.remove('hidden');
    fb.classList.toggle('bad', bad);
    fb.innerHTML = html;
  }

  const wrongMsg: Record<StepId, string> = {
    level: '',
    suction: 'ตรวจระดับน้ำในบ่อสูบก่อนนะ ถ้าน้ำน้อยเกินไป ปั๊มจะดูดอากาศเข้าไปและเสียหายได้',
    motor: 'ยังเดินเครื่องไม่ได้! ต้องมีน้ำพร้อมและเปิด <b>วาล์วด้านดูด</b> ก่อน ไม่อย่างนั้นปั๊มจะหมุนตัวเปล่า (ไม่มีน้ำหล่อเลี้ยง) และร้อนจนเสียหาย',
    discharge: 'ต้อง <b>เดินเครื่อง</b> ก่อน แล้วจึงค่อย ๆ เปิดวาล์วด้านจ่าย',
    check: 'ยังตรวจไม่ได้ ระบบยังเปิดไม่ครบทุกขั้นตอน',
  };

  function act(id: StepId) {
    if (finished) return;
    if (done.has(id)) return;
    if (next() !== id) { sfx('error'); say(`⚠️ ${wrongMsg[id]}`, true); return; }
    sfx('click');
    if (id === 'level') { fill.style.height = '78%'; lvText.innerHTML = 'ระดับน้ำในบ่อสูบ: <b>78% (เพียงพอ)</b>'; say('👍 ระดับน้ำเพียงพอ ปั๊มจะดูดน้ำได้โดยไม่ดูดอากาศเข้าไป'); }
    if (id === 'suction') { suSw.classList.add('on'); suRow.firstElementChild!.textContent = '🟢 วาล์วด้านดูด (Suction): เปิด'; say('👍 เปิดวาล์วด้านดูดแล้ว น้ำจากบ่อสูบไหลเข้ามาเติมเต็มตัวปั๊ม'); }
    if (id === 'motor') { lamp.classList.add('on'); moLbl.textContent = ' มอเตอร์: ทำงาน'; moBtn.disabled = true; sfx('motor'); say('👍 มอเตอร์เริ่มหมุนแล้ว! ต่อไปค่อย ๆ เปิดวาล์วด้านจ่ายทีละขั้น (+25%)'); }
    if (id === 'check') {
      finished = true;
      sfx('success');
      say('🎉 <b>ระบบสูบน้ำทำงานปกติ!</b> แรงดันและอัตราการไหลอยู่ในช่วงสีเขียว น้ำดิบกำลังถูกส่งไปยังโรงงานผลิตน้ำ<br>อย่าลืมนะ: น้ำที่สูบไปยังเป็น <b>น้ำดิบ</b> ต้องผ่านการผลิตและฆ่าเชื้อก่อนจึงจะดื่มได้');
      finishBtn.classList.remove('hidden');
      hintBtn.classList.add('hidden');
    }
    if (id !== 'discharge') done.add(id);
    renderSteps();
  }

  function setDischarge(v: number) {
    if (finished) return;
    if (!done.has('motor')) { sfx('error'); say(`⚠️ ${wrongMsg.discharge}`, true); return; }
    v = Math.max(0, Math.min(100, v));
    if (v === discharge) return;
    discharge = v;
    sfx('click');
    diLbl.textContent = `🟢 วาล์วด้านจ่าย: ${discharge}%`;
    if (discharge === 100) { done.add('discharge'); say('👍 เปิดวาล์วด้านจ่ายครบแล้ว การเปิดทีละน้อยช่วยลดแรงกระแทกของน้ำในท่อ (Water Hammer)'); }
    else if (discharge > 0) say(`ค่อย ๆ เปิดต่อไป... ${discharge}%`);
    renderSteps();
  }

  function renderSteps() {
    steps.innerHTML = STEPS.map((s) => `<li class="${done.has(s.id) ? 'ok' : ''}">${done.has(s.id) ? '✅' : s.id === next() ? '👉' : '⬜'} ${s.text}</li>`).join('');
  }

  let raf = 0;
  const tick = () => {
    const running = done.has('motor');
    const tp = running ? 0.6 + (discharge / 100) * 3.2 : 0;
    const tf = running ? (discharge / 100) * 1.8 : 0;
    pressure += (tp - pressure) * 0.05;
    flow += (tf - flow) * 0.05;
    gauges.innerHTML = gaugeSvg(pressure, 5, 'แรงดัน (จำลอง)', 'bar') + gaugeSvg(flow, 2.5, 'อัตราการไหล (จำลอง)', 'm³/s');
    raf = requestAnimationFrame(tick);
  };
  renderSteps();
  tick();
}
