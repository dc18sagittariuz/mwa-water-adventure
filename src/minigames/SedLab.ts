import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { mulberry32 } from '../core/math';
import { feedbackBox, type Sfx } from './common';

/**
 * Quest 06: เซียนการตกตะกอน
 * ส่วนที่ 1 เรียงลำดับขั้นตอน ส่วนที่ 2 ปรับความเร็วน้ำในถังตกตะกอนให้ฟล็อกจมทัน
 */
const ORDER = [
  { id: 'coag', text: '🧴 เติมสารสร้างตะกอน' },
  { id: 'rapid', text: '🌀 กวนเร็ว' },
  { id: 'slow', text: '🔄 กวนช้า (ฟล็อกโตขึ้น)' },
  { id: 'settle', text: '⬇️ ตกตะกอน' },
];
const SPEED_LABEL = ['', 'ช้ามาก', 'ช้า', 'ปานกลาง', 'เร็ว', 'เร็วมาก'];

export function openSedLab(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const picked: string[] = [];
  let orderDone = false;
  let running = false;
  let solved = false;
  let raf = 0;

  const modal = openModal('🌀 แผงควบคุมถังตกตะกอน (จำลอง)', { wide: true, onClose: () => cancelAnimationFrame(raf) });
  modal.body.appendChild(el('div', 'mg-intro', '<b>ขั้นที่ 1:</b> แตะการ์ดเรียงลำดับการทำให้น้ำใส จากขั้นแรกไปขั้นสุดท้าย<br><b>ขั้นที่ 2:</b> ปรับความเร็วน้ำในถังตกตะกอน ให้ฟล็อกจมได้อย่างน้อย 85% และยังผลิตน้ำได้เพียงพอ<br><span class="sim-tag">⚠️ แบบจำลองอย่างง่ายเพื่อการเรียนรู้</span>'));

  // ---------- ส่วนที่ 1 ----------
  const slots = el('div', 'order-slots');
  const deck = el('div', 'order-deck');
  modal.body.append(slots, deck);
  const shuffled = [ORDER[2], ORDER[0], ORDER[3], ORDER[1]];
  const cardBtns = shuffled.map((c) => {
    const b = el('button', 'order-card', c.text);
    b.dataset.card = c.id;
    b.addEventListener('click', () => pick(c.id, b));
    deck.appendChild(b);
    return b;
  });
  const renderSlots = () => {
    slots.innerHTML = ORDER.map((_, i) => `<div class="order-slot${picked[i] ? ' filled' : ''}"><small>${i + 1}</small>${picked[i] ? ORDER.find((o) => o.id === picked[i])!.text : '...'}</div>`).join('<span class="order-arrow">➜</span>');
  };
  const { fb, say } = feedbackBox();

  function pick(id: string, b: HTMLButtonElement) {
    if (orderDone || b.disabled) return;
    const expected = ORDER[picked.length].id;
    if (id !== expected) {
      sfx('error');
      const msg: Record<string, string> = {
        coag: 'ต้องเติมสารสร้างตะกอนเป็นอย่างแรก เพื่อให้อนุภาคพร้อมจับตัวกัน',
        rapid: 'หลังเติมสาร ต้องกวนเร็วทันทีเพื่อให้สารกระจายทั่ว',
        slow: 'กวนช้าหลังจากกวนเร็ว เพื่อให้ฟล็อกชนกันและโตขึ้น',
        settle: 'ตกตะกอนเป็นขั้นสุดท้าย เมื่อฟล็อกโตพอแล้ว',
      };
      say(`⚠️ ยังไม่ใช่ขั้นนี้ — ${msg[expected]} ลองใหม่อีกครั้งนะ`, true);
      picked.length = 0;
      cardBtns.forEach((c) => (c.disabled = false));
      renderSlots();
      return;
    }
    sfx('click');
    picked.push(id);
    b.disabled = true;
    renderSlots();
    if (picked.length === ORDER.length) {
      orderDone = true;
      say('👍 ลำดับถูกต้อง! ต่อไปลองปรับความเร็วน้ำในถังตกตะกอน แล้วกด "เริ่มจำลอง"');
      sim.classList.remove('hidden');
      draw(0, []);
    }
  }

  // ---------- ส่วนที่ 2 ----------
  const sim = el('div', 'sed-sim hidden');
  const cv = el('canvas', 'sed-canvas');
  cv.width = 560; cv.height = 180;
  const ctl = el('div', 'pp-row');
  const speedLbl = el('span', '', '');
  const slider = el('input') as HTMLInputElement;
  slider.type = 'range'; slider.min = '1'; slider.max = '5'; slider.step = '1'; slider.value = '4';
  slider.setAttribute('aria-label', 'ความเร็วน้ำในถังตกตะกอน');
  slider.dataset.speed = '1';
  const runBtn = button('▶ เริ่มจำลอง', 'orange small', () => run());
  runBtn.dataset.run = '1';
  const updLbl = () => { speedLbl.innerHTML = `ความเร็วน้ำ: <b>${SPEED_LABEL[+slider.value]}</b>`; };
  slider.addEventListener('input', () => { updLbl(); });
  updLbl();
  ctl.append(speedLbl, slider, runBtn);
  const result = el('div', 'sed-result');
  sim.append(cv, ctl, result);
  modal.body.append(sim, fb);
  const c = cv.getContext('2d')!;

  const L = 520, D = 140, X0 = 20, Y0 = 20;
  function draw(t: number, ps: { x: number; y: number; s: number; st: number }[]) {
    c.clearRect(0, 0, cv.width, cv.height);
    const g = c.createLinearGradient(X0, 0, X0 + L, 0);
    g.addColorStop(0, '#b9a48f'); g.addColorStop(1, '#9fd3e6');
    c.fillStyle = g; c.fillRect(X0, Y0, L, D);
    c.fillStyle = '#6d4c41'; c.fillRect(X0, Y0 + D - 6, L, 6);
    c.strokeStyle = '#546e7a'; c.lineWidth = 4; c.strokeRect(X0, Y0, L, D);
    c.fillStyle = '#263238'; c.font = '13px sans-serif';
    c.fillText('น้ำเข้า ➜', X0, 14); c.fillText('➜ ไปถังกรอง', X0 + L - 80, 14);
    for (const p of ps) {
      c.fillStyle = p.st === 1 ? '#5d4037' : p.st === 2 ? '#e53935' : '#8d6e63';
      c.beginPath(); c.arc(X0 + p.x, Y0 + p.y, p.s, 0, Math.PI * 2); c.fill();
    }
    void t;
  }

  function run() {
    if (running || solved) return;
    running = true;
    runBtn.disabled = true; slider.disabled = true;
    sfx('motor');
    const v = +slider.value;
    const rng = mulberry32(42);
    const vx = 40 * v; // px/s
    const ps = Array.from({ length: 140 }, () => ({ x: rng() * 30, y: 4 + rng() * (D - 14), vs: 17 + rng() * 20, s: 2 + rng() * 2.5, st: 0 }));
    // ผลลัพธ์คำนวณจากแบบจำลอง (ใช้ทั้งแสดงผลและตัดสิน)
    const settled = ps.filter((p) => (D - 6 - p.y) / p.vs <= (L - p.x) / vx).length;
    const pct = Math.round((settled / ps.length) * 100);
    const scale = Math.max(1, (L / vx) / 3.2); // เร่งเวลาให้ภาพจบภายใน ~3.5 วินาที
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * scale;
      last = now;
      let moving = 0;
      for (const p of ps) {
        if (p.st) continue;
        p.x += vx * dt; p.y += p.vs * dt;
        if (p.y >= D - 6) { p.y = D - 6 - Math.random() * 3; p.st = 1; } else if (p.x >= L) { p.x = L - 2; p.st = 2; } else moving++;
      }
      draw(now, ps);
      if (moving > 0) { raf = requestAnimationFrame(tick); return; }
      finish(v, pct);
    };
    raf = requestAnimationFrame(tick);
  }

  function finish(v: number, pct: number) {
    running = false;
    const outNtu = (30 * (1 - pct / 100) + 0.8).toFixed(1);
    const prod = [0, 40, 75, 100, 120, 140][v];
    result.innerHTML = `ฟล็อกจมทัน <b>${pct}%</b> • ความขุ่นน้ำออก ≈ <b>${outNtu} NTU</b> • ปริมาณน้ำที่ผลิตได้ <b>${prod}%</b> ของความต้องการ (จำลอง)`;
    if (pct >= 85 && v >= 2) {
      solved = true;
      sfx('success');
      say(`🎉 <b>ยอดเยี่ยม!</b> ความเร็วน้ำ "${SPEED_LABEL[v]}" ทำให้ฟล็อกส่วนใหญ่จมก่อนถึงทางออก และยังผลิตน้ำได้เพียงพอ<br>ฟล็อกสีแดงคือส่วนที่จมไม่ทัน จะไปถูกดักต่อที่ถังกรอง`);
      hintBtn.classList.add('hidden');
      finishBtn.classList.remove('hidden');
      return;
    }
    sfx('error');
    if (v < 2) say('🤔 ฟล็อกจมได้ดีมาก แต่น้ำไหลช้าเกินไป <b>ผลิตน้ำได้ไม่พอ</b>สำหรับทุกบ้าน ลองเพิ่มความเร็วขึ้นอีกนิด', true);
    else say(`🤔 น้ำไหลเร็วเกินไป ฟล็อกจมทันแค่ ${pct}% ฟล็อกสีแดงถูกพาออกไปจากถัง ลองลดความเร็วน้ำลง`, true);
    runBtn.disabled = false; slider.disabled = false;
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    if (!orderDone) onHint(`การ์ดถัดไปคือ "${ORDER[picked.length].text}"`);
    else onHint('ลองความเร็ว "ช้า" ฟล็อกจะมีเวลาจมก่อนถึงทางออก และยังผลิตน้ำได้พอ');
  });
  const finishBtn = button('✔ เสร็จสิ้น', 'green', () => { modal.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  modal.foot.append(hintBtn, finishBtn);
  renderSlots();
}
