import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { feedbackBox, quiz, type Sfx } from './common';
import { assetUrl } from '../assets/GLBAssets';
import { filterCutawayFigure } from '../ui/filterCutaway';

/**
 * Quest 07: ประกอบถังกรอง
 * ลาก (หรือแตะเลือกแล้วแตะช่อง) วัสดุกรองลงช่อง 3 ชั้น จากบนลงล่าง
 */
/** tex = เนื้อวัสดุตัดจากภาพตัดขวางสีน้ำ (filter_cutaway.webp) ใช้เป็นพื้นหลังแบบปูซ้ำ */
interface Mat { id: string; name: string; desc: string; color: string; pattern: string; tex?: string }
const MATS: Mat[] = [
  { id: 'sand', name: 'ทรายกรอง', desc: 'เม็ดเล็ก ค่อนข้างหนัก', color: '#e6c98f', pattern: 'radial-gradient(#c9a86a 1px, transparent 1.5px) 0 0/6px 6px', tex: 'filter_sand' },
  { id: 'clay', name: 'ดินเหนียว', desc: 'เนื้อละเอียดมาก เหนียว', color: '#a1887f', pattern: 'none' },
  { id: 'anthracite', name: 'แอนทราไซต์', desc: 'เม็ดใหญ่ แต่น้ำหนักเบา', color: '#37474f', pattern: 'radial-gradient(#607d8b 2px, transparent 2.5px) 0 0/12px 12px', tex: 'filter_anthracite' },
  { id: 'gravel', name: 'กรวดรองรับ', desc: 'เม็ดใหญ่มาก หนัก', color: '#9e9e9e', pattern: 'radial-gradient(#757575 4px, transparent 4.5px) 0 0/16px 16px', tex: 'filter_gravel' },
];
const ANSWER = ['anthracite', 'sand', 'gravel'];
/** พื้นหลังของวัสดุ: ภาพเนื้อวัสดุสีน้ำ (ถ้ามี) ทับสีพื้น */
const matBg = (m: Mat) => (m.tex ? `url("${assetUrl(`assets/ui/minigames/${m.tex}.webp`)}") center/auto 100% repeat-x, ` : m.pattern === 'none' ? '' : `${m.pattern}, `) + m.color;
const SLOT_NAMES = ['ชั้นบน', 'ชั้นกลาง', 'ชั้นล่าง'];

export function openFilterBuilder(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const slots: (string | null)[] = [null, null, null];
  let selected: string | null = null;
  let built = false;

  const modal = openModal('🧱 ประกอบถังกรอง (Filter Builder)', { wide: true });
  modal.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> <b>ลาก</b>วัสดุกรองไปวางในช่อง หรือ <b>แตะวัสดุแล้วแตะช่อง</b> ให้ได้ 3 ชั้นจากบนลงล่าง น้ำจะไหลผ่านจากด้านบนลงไปที่ท่อรวบรวมน้ำด้านล่าง แตะช่องที่วางแล้วเพื่อเอาออก'));
  const wrap = el('div', 'filter-wrap');
  const column = el('div', 'filter-col');
  const palette = el('div', 'filter-palette');
  wrap.append(column, palette);
  modal.body.appendChild(wrap);
  const { fb, say } = feedbackBox();
  modal.body.appendChild(fb);
  const quizArea = el('div');
  modal.body.appendChild(quizArea);

  column.appendChild(el('div', 'filter-inflow', '⬇ น้ำจากถังตกตะกอน ⬇'));
  const slotEls = SLOT_NAMES.map((n, i) => {
    const s = el('div', 'filter-slot');
    s.dataset.slot = String(i);
    s.setAttribute('role', 'button');
    s.tabIndex = 0;
    s.addEventListener('click', () => clickSlot(i));
    s.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') clickSlot(i); });
    column.appendChild(s);
    void n;
    return s;
  });
  column.appendChild(el('div', 'filter-under', '▦ ท่อรวบรวมน้ำ (Underdrain) ➜ น้ำที่กรองแล้ว'));

  const chips = MATS.map((m) => {
    const c = el('div', 'filter-chip');
    c.dataset.mat = m.id;
    c.innerHTML = `<span class="sw" style='background:${matBg(m)}'></span><b>${m.name}</b><small>${m.desc}</small>`;
    palette.appendChild(c);
    // ลากด้วย pointer (รองรับเมาส์และนิ้ว) หรือแตะเพื่อเลือก
    c.addEventListener('pointerdown', (e) => startDrag(e, m, c));
    return c;
  });

  function startDrag(e: PointerEvent, m: Mat, chip: HTMLElement) {
    if (built) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    let ghost: HTMLElement | null = null;
    const move = (ev: PointerEvent) => {
      if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) {
        ghost = el('div', 'filter-ghost', m.name);
        ghost.style.background = matBg(m);
        document.body.appendChild(ghost);
      }
      if (ghost) { ghost.style.left = `${ev.clientX}px`; ghost.style.top = `${ev.clientY}px`; highlight(ev.clientX, ev.clientY); }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      slotEls.forEach((s) => s.classList.remove('over'));
      if (ghost) {
        ghost.remove();
        const i = slotAt(ev.clientX, ev.clientY);
        if (i !== null) place(i, m.id);
      } else {
        selected = selected === m.id ? null : m.id;
        sfx('click');
        renderChips();
        if (selected) say(`เลือก <b>${m.name}</b> แล้ว แตะช่องที่ต้องการวาง`);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    void chip;
  }
  function slotAt(x: number, y: number) {
    for (let i = 0; i < slotEls.length; i++) {
      const r = slotEls[i].getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return i;
    }
    return null;
  }
  function highlight(x: number, y: number) {
    const i = slotAt(x, y);
    slotEls.forEach((s, k) => s.classList.toggle('over', k === i));
  }
  function clickSlot(i: number) {
    if (built) return;
    if (selected) { place(i, selected); return; }
    if (slots[i]) { slots[i] = null; sfx('click'); render(); }
  }
  function place(i: number, id: string) {
    const prev = slots.indexOf(id);
    if (prev >= 0) slots[prev] = null;
    slots[i] = id;
    selected = null;
    sfx('click');
    render();
    if (slots.every(Boolean)) say('ครบ 3 ชั้นแล้ว กด <b>"ทดสอบการกรอง"</b> ได้เลย');
  }
  function renderChips() {
    chips.forEach((c) => {
      c.classList.toggle('sel', c.dataset.mat === selected);
      c.classList.toggle('used', slots.includes(c.dataset.mat!));
    });
  }
  function render() {
    slotEls.forEach((s, i) => {
      const m = MATS.find((x) => x.id === slots[i]);
      s.style.background = m ? matBg(m) : '';
      s.classList.toggle('filled', !!m);
      s.innerHTML = `<small>${SLOT_NAMES[i]}</small>${m ? `<b class="fs-name">${m.name}</b>` : '<span>วางวัสดุที่นี่</span>'}`;
    });
    renderChips();
    testBtn.disabled = !slots.every(Boolean) || built;
  }

  function test() {
    if (built || !slots.every(Boolean)) return;
    if (slots.includes('clay')) {
      sfx('error');
      say('⚠️ <b>ดินเหนียว</b>ละเอียดและเหนียวมาก น้ำแทบซึมผ่านไม่ได้ ถังจะอุดตันทันที จึงไม่ใช้เป็นวัสดุกรอง ลองเปลี่ยนวัสดุ', true);
      return;
    }
    const wrong = slots.map((id, i) => (id === ANSWER[i] ? -1 : i)).filter((i) => i >= 0);
    if (wrong.length) {
      sfx('error');
      const tips: string[] = [];
      if (slots[2] !== 'gravel') tips.push('ชั้นล่างสุดต้องเป็น<b>กรวดรองรับ</b> เพื่อไม่ให้ทรายหลุดลงท่อรวบรวมน้ำ');
      if (slots.indexOf('sand') < slots.indexOf('anthracite')) tips.push('<b>แอนทราไซต์</b>เบากว่าทราย จึงอยู่ด้านบน หลังล้างย้อนชั้นที่เบาจะลอยขึ้นไปอยู่บนเสมอ และเม็ดใหญ่ด้านบนช่วยดักอนุภาคใหญ่ก่อน ไม่ให้ทรายอุดตันเร็ว');
      say(`🤔 น้ำที่ออกมายังขุ่นหรือมีทรายปน ลองดูใหม่: ${tips.join(' • ') || 'ลองสลับลำดับชั้นดูนะ'}`, true);
      return;
    }
    built = true;
    sfx('motor');
    column.classList.add('flowing');
    say('💧 กำลังทดสอบ... น้ำไหลผ่านแอนทราไซต์ ➜ ทรายกรอง ➜ กรวดรองรับ');
    setTimeout(() => {
      sfx('success');
      say('🎉 <b>ถังกรองทำงานได้!</b> ความขุ่นลดจากประมาณ 4.5 NTU เหลือประมาณ 0.4 NTU (ข้อมูลจำลอง) ตอบคำถามสุดท้ายเพื่อจบภารกิจ');
      quizArea.insertAdjacentHTML('beforebegin', filterCutawayFigure('ถังกรองจริงเรียงชั้นแบบเดียวกับที่ประกอบ: น้ำไหลจากบนลงล่าง (ภาพประกอบ)'));
      quiz(quizArea, {
        text: 'ใช้งานไปหลายวัน น้ำไหลผ่านถังกรองช้าลงมากเพราะสิ่งสกปรกสะสม ควรทำอย่างไร?',
        options: ['เปิดน้ำจากด้านบนให้แรงขึ้น', 'ล้างย้อน (Backwash) ดันน้ำสะอาดขึ้นจากด้านล่าง', 'เติมสารสร้างตะกอนลงในถังกรอง'],
        correct: 1,
        explain: 'การล้างย้อนทำให้ชั้นกรองขยายตัวและปล่อยสิ่งสกปรกออกไป แล้วถังก็กลับมากรองได้ดีอีกครั้ง',
        wrong: 'การเพิ่มแรงดันอาจดันสิ่งสกปรกทะลุชั้นกรองได้ ลองคิดถึงการทำความสะอาดชั้นกรองแทน',
      }, sfx, () => { hintBtn.classList.add('hidden'); finishBtn.classList.remove('hidden'); });
    }, 1600);
    render();
  }

  const testBtn = button('💧 ทดสอบการกรอง', 'orange small', () => test());
  testBtn.dataset.test = '1';
  palette.appendChild(testBtn);
  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    const i = slots.findIndex((s, k) => s !== ANSWER[k]);
    if (i < 0) { onHint(built ? 'ตอบคำถามด้านล่างให้ถูกนะ' : 'กดทดสอบการกรองได้เลย'); return; }
    onHint(`${SLOT_NAMES[i]}ควรเป็น "${MATS.find((m) => m.id === ANSWER[i])!.name}"`);
  });
  const finishBtn = button('✔ เสร็จสิ้น', 'green', () => { modal.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  modal.foot.append(hintBtn, finishBtn);
  render();
}
