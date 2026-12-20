import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { PHASE2_SIM } from '../config/waterQuality';
import { mulberry32 } from '../core/math';
import { feedbackBox, type Sfx } from './common';

/**
 * Quest 08: Germ Defender
 * ปรับปริมาณคลอรีนและเวลาสัมผัส ให้ทำให้เชื้อหมดฤทธิ์ ≥ 99% และคลอรีนอิสระคงเหลืออยู่ในช่วงเป้าหมาย
 * สูตรเป็นแบบจำลองอย่างง่าย (CT = ความเข้มข้นเฉลี่ย × เวลา) เพื่อการเรียนรู้เท่านั้น
 */
export function simulateChlorine(dose: number, minutes: number, demand: number, decay: number) {
  const residual = Math.max(0, dose - demand - decay * minutes);
  const avg = Math.max(0, dose - demand - (decay * minutes) / 2);
  const ct = avg * minutes;
  const k = Math.log(100) / PHASE2_SIM.chlorine.ctTarget;
  const kill = 100 * (1 - Math.exp(-k * ct));
  return { residual, ct, kill };
}

export function openChlorineLab(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const C = PHASE2_SIM.chlorine;
  let round = 0;
  let running = false;
  let raf = 0;

  const modal = openModal('🛡️ Germ Defender: แผงควบคุมการเติมคลอรีน (จำลอง)', { wide: true, onClose: () => cancelAnimationFrame(raf) });
  modal.body.appendChild(el('div', 'mg-intro', `<b>เป้าหมาย:</b> ปรับ <b>ปริมาณคลอรีน</b> และ <b>เวลาสัมผัส</b> ให้ (1) เชื้อโรคหมดฤทธิ์อย่างน้อย 99% และ (2) <b>คลอรีนอิสระคงเหลือ</b> ที่ทางออกอยู่ในแถบสีเขียว ${C.residualMin}–${C.residualMax} mg/L ทำให้ผ่าน 2 สถานการณ์<br><span class="sim-tag">⚠️ ช่วงเป้าหมายตามเกณฑ์น้ำประปา กปน. 2565 ส่วนสูตรการฆ่าเชื้อเป็นแบบจำลองในเกม ไม่ใช่ค่าควบคุมการผลิตจริง</span>`));
  const scen = el('div', 'cl-scen');
  modal.body.appendChild(scen);
  const box = el('div', 'cl-box');
  const cv = el('canvas', 'cl-canvas');
  cv.width = 300; cv.height = 170;
  const ctlBox = el('div', 'cl-ctl');
  box.append(cv, ctlBox);
  modal.body.appendChild(box);
  const { fb, say } = feedbackBox();
  modal.body.appendChild(fb);

  const mkSlider = (label: string, min: number, max: number, step: number, val: number, unit: string, key: string) => {
    const row = el('div', 'cl-row');
    const lbl = el('div', '');
    const s = el('input') as HTMLInputElement;
    s.type = 'range'; s.min = String(min); s.max = String(max); s.step = String(step); s.value = String(val);
    s.dataset[key] = '1';
    s.setAttribute('aria-label', label);
    const upd = () => { lbl.innerHTML = `${label}: <b>${(+s.value).toFixed(step < 1 ? 1 : 0)} ${unit}</b>`; };
    s.addEventListener('input', () => { upd(); preview(); });
    upd();
    row.append(lbl, s);
    ctlBox.appendChild(row);
    return s;
  };
  const doseS = mkSlider('ปริมาณคลอรีนที่เติม', 0.5, 4, 0.1, 1.0, 'mg/L', 'dose');
  const timeS = mkSlider('เวลาสัมผัสในถัง', 10, 60, 5, 15, 'นาที', 'time');
  const meter = el('div', 'cl-meter');
  ctlBox.appendChild(meter);
  const runBtn = button('▶ เริ่มฆ่าเชื้อ (จำลอง)', 'orange small', () => run());
  runBtn.dataset.run = '1';
  ctlBox.appendChild(runBtn);

  const rng = mulberry32(7);
  const germs = Array.from({ length: 60 }, () => ({ x: 14 + rng() * 272, y: 14 + rng() * 142, r: 5 + rng() * 3, ph: rng() * 6, th: rng() }));
  let killed = 0; // สัดส่วนที่แสดง (0..1)

  function drawGerms(t: number) {
    const c = cv.getContext('2d')!;
    c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#e1f5fe'; c.fillRect(0, 0, cv.width, cv.height);
    for (const g of germs) {
      const off = g.th < killed;
      const x = g.x + Math.sin(t / 600 + g.ph) * 3, y = g.y + Math.cos(t / 700 + g.ph) * 3;
      c.fillStyle = off ? 'rgba(144,164,174,0.55)' : '#66bb6a';
      c.beginPath(); c.arc(x, y, g.r, 0, Math.PI * 2); c.fill();
      if (!off) {
        c.fillStyle = '#1b5e20';
        c.beginPath(); c.arc(x - 2, y - 1, 1.2, 0, Math.PI * 2); c.arc(x + 2, y - 1, 1.2, 0, Math.PI * 2); c.fill();
      }
    }
    c.fillStyle = '#0d47a1'; c.font = '12px sans-serif';
    c.fillText(`เชื้อจำลองที่ยังมีฤทธิ์: ${Math.round((1 - killed) * 100)}%`, 8, 164);
  }
  const loop = (t: number) => { drawGerms(t); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);

  function meterHtml(residual: number, kill: number | null) {
    const max = Math.max(2, C.residualMax * 1.5);
    const pos = Math.min(100, (residual / max) * 100);
    const g0 = (C.residualMin / max) * 100, g1 = (C.residualMax / max) * 100;
    return `<div class="cl-bar"><div class="cl-green" style="left:${g0}%;width:${g1 - g0}%"></div><div class="cl-needle" style="left:${pos}%"></div></div><div class="cl-scale"><span>0</span><span>คลอรีนอิสระคงเหลือที่ทางออก: <b>${residual.toFixed(2)} mg/L</b></span><span>${max}</span></div>${kill === null ? '' : `<div>เชื้อหมดฤทธิ์: <b>${kill >= 99.95 ? '>99.9' : kill.toFixed(1)}%</b></div>`}`;
  }
  function preview() {
    if (running) return;
    const R = C.rounds[round];
    const r = simulateChlorine(+doseS.value, +timeS.value, R.demand, R.decay);
    meter.innerHTML = meterHtml(r.residual, null);
  }
  function renderScen() {
    const R = C.rounds[round];
    scen.innerHTML = `สถานการณ์ ${round + 1}/${C.rounds.length}: <b>${R.name}</b> • น้ำใช้คลอรีนไปประมาณ <b>${R.demand} mg/L</b> ก่อนจะเหลือเป็นคลอรีนอิสระ`;
  }

  function run() {
    if (running) return;
    running = true;
    runBtn.disabled = true;
    sfx('motor');
    const R = C.rounds[round];
    const r = simulateChlorine(+doseS.value, +timeS.value, R.demand, R.decay);
    const target = Math.min(1, r.kill / 100);
    const t0 = performance.now();
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / 1400);
      killed = target * p;
      meter.innerHTML = meterHtml(r.residual * p, r.kill * p);
      if (p < 1) { requestAnimationFrame(step); return; }
      meter.innerHTML = meterHtml(r.residual, r.kill);
      running = false;
      runBtn.disabled = false;
      judge(r);
    };
    requestAnimationFrame(step);
  }

  function judge(r: { residual: number; ct: number; kill: number }) {
    const okKill = r.kill >= 99;
    const okRes = r.residual >= C.residualMin && r.residual <= C.residualMax;
    if (okKill && okRes) {
      sfx('success');
      if (round < C.rounds.length - 1) {
        say(`🎉 ผ่านสถานการณ์ที่ ${round + 1}! เชื้อหมดฤทธิ์ ${r.kill.toFixed(1)}% และคลอรีนอิสระเหลือ ${r.residual.toFixed(2)} mg/L<br>➡ ต่อไป: ${C.rounds[round + 1].name} ลองปรับใหม่อีกครั้ง`);
        round++;
        killed = 0;
        renderScen();
        preview();
      } else {
        say(`🏆 <b>ยอดเยี่ยม!</b> ผ่านทั้ง 2 สถานการณ์<br>• ปริมาณคลอรีนต้องปรับตามสภาพน้ำ น้ำที่มีสารอินทรีย์มากจะใช้คลอรีนไปมากขึ้น<br>• เวลาสัมผัสที่นานพอช่วยให้ฆ่าเชื้อได้ดี<br>• คลอรีนอิสระคงเหลือช่วยป้องกันเชื้อระหว่างส่งน้ำ แต่ถ้ามากไปน้ำจะมีกลิ่น`);
        runBtn.disabled = true; doseS.disabled = true; timeS.disabled = true;
        hintBtn.classList.add('hidden');
        finishBtn.classList.remove('hidden');
      }
      return;
    }
    sfx('error');
    const tips: string[] = [];
    if (!okKill) tips.push(`เชื้อหมดฤทธิ์แค่ ${r.kill.toFixed(1)}% ยังไม่ถึง 99% ลอง <b>เพิ่มเวลาสัมผัส</b> หรือเพิ่มคลอรีนอีกนิด`);
    if (r.residual < C.residualMin) tips.push('คลอรีนอิสระเหลือ<b>น้อยเกินไป</b> ไม่พอป้องกันเชื้อในท่อ ลองเพิ่มปริมาณคลอรีน');
    if (r.residual > C.residualMax) tips.push('คลอรีนอิสระเหลือ<b>มากเกินไป</b> น้ำอาจมีกลิ่นคลอรีนและสิ้นเปลือง ลองลดปริมาณลง');
    say(`🤔 ${tips.join('<br>')}`, true);
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    const R = C.rounds[round];
    onHint(`ลองตั้งเวลาสัมผัสประมาณ 40–45 นาที แล้วเติมคลอรีนมากกว่าที่น้ำใช้ไป (${R.demand} mg/L) อีกประมาณ 1 mg/L`);
  });
  const finishBtn = button('✔ เสร็จสิ้น', 'green', () => { modal.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  modal.foot.append(hintBtn, finishBtn);
  renderScen();
  preview();
}
