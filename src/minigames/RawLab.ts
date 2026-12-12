import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { WQ_STAGES } from '../config/waterQuality';
import { feedbackBox, quiz, type Sfx } from './common';

/**
 * Quest 04: ห้องปฏิบัติการตรวจน้ำดิบ
 * เลือกค่าที่จะวัด → เลือกเครื่องมือให้ถูก → อ่านค่า (ข้อมูลจำลอง) → ตอบคำถามแปลผล
 */
interface Param { id: string; name: string; inst: string; unit: string; value: string; explain: string }

export function openRawLab(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const v = WQ_STAGES.inlet.values;
  const PARAMS: Param[] = [
    { id: 'turbidity', name: 'ความขุ่น', inst: 'turbidimeter', unit: 'NTU', value: String(v.turbidity), explain: 'ขุ่นปานกลาง มีอนุภาคดินแขวนลอยอยู่ ต้องเติมสารสร้างตะกอนช่วย' },
    { id: 'ph', name: 'ความเป็นกรด-ด่าง (pH)', inst: 'phmeter', unit: '', value: String(v.ph), explain: 'ใกล้เป็นกลาง (7) เหมาะกับการตกตะกอน' },
    { id: 'conductivity', name: 'การนำไฟฟ้า', inst: 'ecmeter', unit: 'µS/cm', value: String(v.conductivity), explain: 'ไม่สูง แปลว่ามีเกลือแร่ละลายอยู่ไม่มาก' },
    { id: 'salinity', name: 'ความเค็ม', inst: 'salmeter', unit: 'ppt', value: '0.12', explain: 'ต่ำมาก ไม่มีสัญญาณน้ำเค็มรุกล้ำ' },
  ];
  const INSTRUMENTS = [
    { id: 'turbidimeter', name: 'เครื่องวัดความขุ่น', icon: '🔦', use: 'ความขุ่น โดยส่องแสงผ่านน้ำแล้ววัดแสงที่กระเจิง' },
    { id: 'phmeter', name: 'เครื่องวัด pH', icon: '🧪', use: 'ความเป็นกรด-ด่าง' },
    { id: 'thermo', name: 'เทอร์โมมิเตอร์', icon: '🌡️', use: 'อุณหภูมิ ไม่ได้อยู่ในรายการที่ต้องวัดวันนี้' },
    { id: 'ecmeter', name: 'เครื่องวัดการนำไฟฟ้า', icon: '⚡', use: 'การนำไฟฟ้าของน้ำ' },
    { id: 'salmeter', name: 'เครื่องวัดความเค็ม', icon: '🧂', use: 'ความเค็ม (Salinity)' },
  ];
  const measured = new Set<string>();
  let selected: string | null = null;
  let busy = false;

  const modal = openModal('🔬 ห้องปฏิบัติการ: ตรวจน้ำดิบ (Raw Water Detective)', { wide: true });
  modal.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> แตะค่าที่ต้องการวัด แล้วเลือก <b>เครื่องมือที่ถูกต้อง</b> ให้ครบทั้ง 4 ค่า จากนั้นตอบคำถามแปลผล<br><span class="sim-tag">⚠️ ค่าที่อ่านได้เป็นข้อมูลจำลองเพื่อการเรียนรู้</span>'));
  const grid = el('div', 'lab-grid');
  const cards = el('div', 'lab-cards');
  const tools = el('div', 'lab-tools');
  grid.append(cards, tools);
  modal.body.appendChild(grid);
  const { fb, say } = feedbackBox();
  modal.body.appendChild(fb);
  const quizArea = el('div');
  modal.body.appendChild(quizArea);

  const cardEls = new Map<string, HTMLButtonElement>();
  for (const p of PARAMS) {
    const c = el('button', 'lab-card');
    c.dataset.param = p.id;
    c.addEventListener('click', () => { if (busy || measured.has(p.id)) return; selected = p.id; sfx('click'); render(); say(`เลือกวัด <b>${p.name}</b> แล้ว ต่อไปเลือกเครื่องมือทางขวา`); });
    cardEls.set(p.id, c);
    cards.appendChild(c);
  }
  tools.appendChild(el('div', 'lab-tools-title', 'เครื่องมือ'));
  for (const t of INSTRUMENTS) {
    const b = el('button', 'lab-tool', `<span>${t.icon}</span>${t.name}`);
    b.dataset.inst = t.id;
    b.addEventListener('click', () => useTool(t.id));
    tools.appendChild(b);
  }

  function render() {
    for (const p of PARAMS) {
      const c = cardEls.get(p.id)!;
      const done = measured.has(p.id);
      c.classList.toggle('sel', selected === p.id);
      c.classList.toggle('done', done);
      c.innerHTML = `<b>${p.name}</b><span class="lab-val">${done ? `${p.value} ${p.unit}` : selected === p.id ? '👉 เลือกเครื่องมือ' : 'ยังไม่วัด'}</span>${done ? `<small>${p.explain}</small>` : ''}`;
    }
  }

  function useTool(id: string) {
    if (busy) return;
    const inst = INSTRUMENTS.find((t) => t.id === id)!;
    if (!selected) { sfx('error'); say('แตะเลือกค่าที่จะวัดทางซ้ายก่อนนะ', true); return; }
    const p = PARAMS.find((x) => x.id === selected)!;
    if (p.inst !== id) { sfx('error'); say(`⚠️ ${inst.icon} ${inst.name} ใช้วัด<b>${inst.use}</b> ลองเลือกเครื่องมือที่วัด <b>${p.name}</b> ได้`, true); return; }
    busy = true;
    sfx('click');
    const card = cardEls.get(p.id)!;
    card.querySelector('.lab-val')!.textContent = '⏳ กำลังวัด...';
    setTimeout(() => {
      busy = false;
      measured.add(p.id);
      selected = null;
      sfx('pickup');
      render();
      say(`👍 ${inst.name}: <b>${p.name} = ${p.value} ${p.unit}</b> — ${p.explain}`);
      if (measured.size === PARAMS.length) startQuiz();
    }, 700);
  }

  function startQuiz() {
    say('🎉 วัดครบทั้ง 4 ค่าแล้ว! ต่อไปลองแปลผลดูนะ');
    quiz(quizArea, {
      text: 'ถ้าวันหนึ่งค่าการนำไฟฟ้าและความเค็มของน้ำดิบสูงขึ้นมากผิดปกติ น่าจะหมายถึงอะไร?',
      options: ['มีน้ำเค็มรุกล้ำเข้ามาในแหล่งน้ำดิบ', 'น้ำมีตะกอนดินมากขึ้น', 'น้ำมีคลอรีนมากเกินไป'],
      correct: 0,
      explain: 'การนำไฟฟ้าและความเค็มช่วยเฝ้าระวังน้ำเค็มรุกล้ำ ซึ่งการผลิตน้ำแบบทั่วไปกำจัดเกลือได้น้อยมาก',
      wrong: 'ตะกอนดินทำให้น้ำขุ่น ส่วนน้ำดิบยังไม่มีการเติมคลอรีน ลองคิดว่าอะไรทำให้น้ำมีเกลือละลายมากขึ้น',
    }, sfx, () => {
      quiz(quizArea, {
        text: 'จากผลตรวจวันนี้ (ขุ่นปานกลาง pH ใกล้ 7 ความเค็มต่ำ) โรงงานควรทำอะไรต่อ?',
        options: ['ส่งน้ำให้บ้านเรือนได้เลย เพราะ pH ปกติ', 'เติมสารสร้างตะกอนเพื่อลดความขุ่น แล้วผลิตตามขั้นตอน', 'ไม่ต้องทำอะไร เพราะน้ำดิบดูไม่ขุ่นมาก'],
        correct: 1,
        explain: 'น้ำดิบต้องผ่านการตกตะกอน กรอง และฆ่าเชื้อเสมอ ผลตรวจช่วยบอกว่าควรปรับการผลิตอย่างไร',
        wrong: 'น้ำดิบยังไม่ผ่านการผลิตและฆ่าเชื้อ จึงยังส่งจ่ายไม่ได้ แม้บางค่าจะดูปกติ',
      }, sfx, () => {
        hintBtn.classList.add('hidden');
        finishBtn.classList.remove('hidden');
      });
    });
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    const left = PARAMS.find((p) => !measured.has(p.id));
    if (!left) { onHint('ตอบคำถามแปลผลด้านล่างให้ถูกนะ'); return; }
    const inst = INSTRUMENTS.find((t) => t.id === left.inst)!;
    onHint(`ค่า "${left.name}" ใช้ ${inst.icon} ${inst.name}`);
  });
  const finishBtn = button('✔ บันทึกผลการตรวจ', 'green', () => { modal.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  modal.foot.append(hintBtn, finishBtn);
  render();
}
