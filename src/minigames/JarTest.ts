import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { PHASE2_SIM } from '../config/waterQuality';
import { feedbackBox, turbidColor, type Sfx } from './common';

/**
 * Quest 05: Jar Test 6 บีกเกอร์
 * ทำตามลำดับ กวนเร็ว → กวนช้า → ตั้งทิ้งไว้ แล้วเลือกบีกเกอร์ที่เหมาะสมที่สุด
 */
const STEPS = [
  { id: 'rapid', label: '🌀 กวนเร็ว (จำลอง 1 นาที)', done: 'กวนเร็วให้สารผสมทั่วทุกบีกเกอร์แล้ว' },
  { id: 'slow', label: '🔄 กวนช้า (จำลอง 15 นาที)', done: 'กวนช้าให้ฟล็อกชนกันจนโตขึ้นแล้ว สังเกตขนาดฟล็อกในแต่ละบีกเกอร์' },
  { id: 'settle', label: '⏳ ตั้งทิ้งไว้ให้ตกตะกอน (จำลอง 20 นาที)', done: 'ฟล็อกจมลงก้นบีกเกอร์แล้ว ดูค่าความขุ่นที่เหลือใต้บีกเกอร์' },
] as const;

export function openJarTest(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const J = PHASE2_SIM.jar;
  let step = 0; // จำนวนขั้นที่ทำแล้ว
  let busy = false;
  let solved = false;

  const modal = openModal('⚗️ Jar Test Challenge', { wide: true });
  modal.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> น้ำดิบเดียวกัน 6 บีกเกอร์ เติมสารสร้างตะกอนต่างกัน ทำการทดลองตามลำดับ แล้วเลือกบีกเกอร์ที่ <b>น้ำใสที่สุดโดยใช้สารไม่มากเกินจำเป็น</b><br><span class="sim-tag">⚠️ ปริมาณและผลการทดลองเป็นข้อมูลจำลอง ไม่ใช่ค่าที่ใช้ผลิตจริง</span>'));
  const rack = el('div', 'jar-rack');
  modal.body.appendChild(rack);
  const btnRow = el('div', 'jar-steps');
  modal.body.appendChild(btnRow);
  const { fb, say } = feedbackBox();
  modal.body.appendChild(fb);

  const jars = J.doses.map((dose, i) => {
    const j = el('button', 'jar');
    j.dataset.jar = String(i);
    j.disabled = true;
    const water = el('div', 'jar-water');
    water.style.background = turbidColor(30);
    const flocs = el('div', 'jar-flocs');
    const n = i === 0 ? 0 : 6 + i * 3;
    for (let k = 0; k < n; k++) {
      const f = el('i');
      f.style.left = `${8 + ((k * 37) % 80)}%`;
      f.style.top = `${10 + ((k * 53) % 70)}%`;
      flocs.appendChild(f);
    }
    water.appendChild(flocs);
    const label = el('div', 'jar-label', `<b>${dose}</b> mg/L`);
    const result = el('div', 'jar-result', '&nbsp;');
    j.append(water, label, result);
    j.addEventListener('click', () => choose(i));
    rack.appendChild(j);
    return { j, water, flocs, result };
  });

  const stepBtns = STEPS.map((s, i) => {
    const b = button(s.label, 'small', () => doStep(i));
    b.dataset.step = s.id;
    btnRow.appendChild(b);
    return b;
  });

  function doStep(i: number) {
    if (busy || solved) return;
    if (i < step) return;
    if (i > step) {
      sfx('error');
      say(i === 1 ? '⚠️ ต้อง <b>กวนเร็ว</b> ก่อน เพื่อให้สารกระจายทั่วน้ำ ถ้ากวนช้าเลย สารจะผสมไม่ทั่ว' : '⚠️ ยังตั้งทิ้งไว้ไม่ได้ ต้อง <b>กวนช้า</b> ให้ฟล็อกโตก่อน ฟล็อกเล็ก ๆ จะจมช้ามาก', true);
      return;
    }
    busy = true;
    sfx('motor');
    rack.classList.add(STEPS[i].id === 'rapid' ? 'spin-fast' : STEPS[i].id === 'slow' ? 'spin-slow' : 'settling');
    if (STEPS[i].id === 'slow') jars.forEach((jr, k) => { jr.flocs.style.setProperty('--fs', `${3 + Math.max(0, 9 - Math.abs(k - J.best) * 2.5) * (k === 0 ? 0 : 1)}px`); jr.flocs.classList.add('grown'); });
    setTimeout(() => {
      busy = false;
      rack.classList.remove('spin-fast', 'spin-slow');
      step = i + 1;
      stepBtns[i].disabled = true;
      stepBtns[i].classList.add('done');
      if (STEPS[i].id === 'settle') {
        jars.forEach((jr, k) => {
          jr.water.style.background = turbidColor(J.turbidity[k]);
          jr.flocs.classList.add('settled');
          jr.result.innerHTML = `${J.turbidity[k]} NTU<br><small>pH ${J.ph[k]}</small>`;
          jr.j.disabled = false;
        });
        say('👀 ดูผลใต้บีกเกอร์ทุกใบ แล้ว <b>แตะเลือกบีกเกอร์ที่ดีที่สุด</b> (ใสที่สุด และไม่ใช้สารมากเกินจำเป็น)');
      } else {
        say(`👍 ${STEPS[i].done}`);
      }
      sfx('click');
    }, 1100);
  }

  function choose(i: number) {
    if (solved || step < 3) return;
    jars.forEach((jr, k) => jr.j.classList.toggle('picked', k === i));
    if (i === J.best) {
      solved = true;
      sfx('success');
      say(`🎉 <b>ถูกต้อง!</b> ${J.doses[i]} mg/L ให้น้ำใสที่สุด (${J.turbidity[i]} NTU)<br>• ใส่น้อยไป (0–20 mg/L) ฟล็อกเกิดน้อย น้ำยังขุ่น<br>• ใส่มากไป (40–50 mg/L) น้ำกลับขุ่นขึ้น สิ้นเปลืองสาร และ pH ลดลงมาก<br>โรงงานจึงใช้ผล Jar Test ปรับปริมาณสารให้เหมาะกับน้ำดิบแต่ละวัน`);
      hintBtn.classList.add('hidden');
      finishBtn.classList.remove('hidden');
    } else if (i > J.best) {
      sfx('error');
      say(`🤔 บีกเกอร์ ${J.doses[i]} mg/L ใช้สารมากกว่า แต่ขุ่นกว่า (${J.turbidity[i]} NTU) ใส่สารมากเกินไปทำให้อนุภาคกลับลอยตัวและ pH ลดลง ลองเลือกใหม่`, true);
    } else {
      sfx('error');
      say(`🤔 บีกเกอร์ ${J.doses[i]} mg/L ยังขุ่นอยู่ (${J.turbidity[i]} NTU) สารน้อยเกินไปจนฟล็อกเกิดได้ไม่ดี ลองเลือกใหม่`, true);
    }
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    if (step < 3) onHint(`ขั้นต่อไปคือ "${STEPS[step].label}"`);
    else onHint('หาบีกเกอร์ที่ค่า NTU ต่ำที่สุด ถ้าใกล้กัน ให้เลือกใบที่ใช้สารน้อยกว่า');
  });
  const finishBtn = button('✔ บันทึกผลการทดลอง', 'green', () => { modal.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  modal.foot.append(hintBtn, finishBtn);
}
