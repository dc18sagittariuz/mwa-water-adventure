import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { assetUrl } from '../assets/GLBAssets';
import { TAP_SIM, POLLUTION_SIM, criterion, meets } from '../config/labCriteria';
import { feedbackBox, quiz, stepOrder, type Sfx } from './common';
import type { AskDef } from '../zones/ZoneContext';

/** กล่องข้อความตอบกลับที่เลื่อนให้เห็นเสมอ */
function fbScroll() {
  const { fb, say: say0 } = feedbackBox();
  const say = (html: string, bad = false) => { say0(html, bad); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  return { fb, say };
}

/** ปุ่ม "เสร็จสิ้น" ที่ซ่อนไว้จนกว่าจะทำครบ (ใช้ data-finish เหมือนมินิเกม Phase 3) */
function finishButton(m: { foot: HTMLElement; close: () => void }, onComplete: () => void, label = '✅ เสร็จสิ้น') {
  const b = button(label, 'green hidden', () => { m.close(); onComplete(); });
  b.dataset.finish = '1';
  m.foot.appendChild(b);
  return b;
}

/** ถามคำถามต่อกันทีละข้อ แล้วเรียก onAll เมื่อตอบถูกครบ */
function quizChain(area: HTMLElement, qs: AskDef[], sfx: Sfx, onAll: () => void) {
  let i = 0;
  const next = () => {
    if (i >= qs.length) { onAll(); return; }
    const q = qs[i++];
    quiz(area, q, sfx, () => setTimeout(next, 250));
  };
  next();
}

/* ===================== Quest 11: ต่อท่อในศูนย์ควบคุมเครือข่าย ===================== */
// บิตทิศ: N=1 E=2 S=4 W=8 (หมุนตามเข็มนาฬิกา N→E→S→W)
const ROWS = 5, COLS = 7;
const rot = (m: number) => ((m << 1) | (m >> 3)) & 15;
/** ทางออกที่ถูกต้อง (คำตอบ) ใช้สร้างรูปร่างท่อเท่านั้น ผู้เล่นต้องหมุนเอง ตรวจด้วยการไหลจริง */
const SOLUTION: number[][] = [
  [6, 3, 12, 6, 10, 10, 10],
  [5, 0, 0, 5, 9, 6, 0],
  [10, 10, 10, 11, 14, 10, 10],
  [0, 6, 12, 0, 5, 3, 12],
  [3, 10, 9, 0, 3, 10, 10],
];
const CRACKED = new Set(['2,1', '4,5']);
const TARGETS: { r: number; icon: string; name: string }[] = [
  { r: 0, icon: '🏠', name: 'บ้านเรือน' },
  { r: 2, icon: '🏫', name: 'โรงเรียน' },
  { r: 4, icon: '🩺', name: 'โรงพยาบาล' },
];
const DIRS = [
  { bit: 1, dr: -1, dc: 0, opp: 4 },
  { bit: 2, dr: 0, dc: 1, opp: 8 },
  { bit: 4, dr: 1, dc: 0, opp: 1 },
  { bit: 8, dr: 0, dc: -1, opp: 2 },
];

function tileSvg(mask: number, wet: boolean, cracked: boolean) {
  const c = wet ? '#29b6f6' : '#90a4ae';
  const seg = (b: number, d: string) => (mask & b ? `<path d="${d}" stroke="${c}" stroke-width="16" stroke-linecap="butt"/>` : '');
  const arms = seg(1, 'M50 50V0') + seg(2, 'M50 50H100') + seg(4, 'M50 50V100') + seg(8, 'M50 50H0');
  const hub = mask ? `<circle cx="50" cy="50" r="9" fill="${c}"/>` : '';
  const crack = cracked ? '<path d="M38 30l10 12-8 8 12 14" stroke="#e53935" stroke-width="5" fill="none"/><circle cx="66" cy="34" r="5" fill="#4fc3f7"/><circle cx="74" cy="24" r="3" fill="#4fc3f7"/>' : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${arms}${hub}${crack}</svg>`;
}

export function openPipePuzzle(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const m = openModal('🗺️ ศูนย์ควบคุมเครือข่ายท่อ (จำลอง)', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> แตะท่อเพื่อหมุน ต่อเส้นทางจาก <b>สถานีสูบจ่าย</b> (ซ้าย) ไปให้ถึง <b>บ้านเรือน โรงเรียน และโรงพยาบาล</b> (ขวา) ท่อที่มีรอยแตกสีแดงต้องเลือก <b>🔧 เครื่องมือซ่อม</b> แล้วแตะเพื่อซ่อมก่อน น้ำจึงจะผ่านได้ และห้ามมีปลายท่อเปิดที่น้ำรั่วออก<br><span class="sim-tag">⚠️ ผังท่อออกแบบเพื่อเกม ไม่ใช่ผังเครือข่ายท่อจริง</span>'));
  // สร้างรูปร่างจากคำตอบ แล้วหมุนแบบคงที่ให้สับสน (ไม่ใช้การสุ่ม เพื่อทดสอบซ้ำได้)
  const grid: number[][] = SOLUTION.map((row, r) => row.map((mask, c) => {
    let v = mask;
    if (!v) v = [3, 10, 6, 5, 12][(r * 3 + c * 5) % 5]; // ท่อหลอก
    const k = (r * 3 + c * 2 + 1) % 4 || ((r + c) % 2 ? 1 : 3);
    for (let i = 0; i < k; i++) v = rot(v);
    return v;
  }));
  const cracked = new Set(CRACKED);
  let tool: 'rotate' | 'repair' = 'rotate';
  let solved = false;

  const tools = el('div', 'pp-tools');
  const tRot = button('🔄 หมุนท่อ', 'white small sel', () => setTool('rotate'));
  const tRep = button('🔧 เครื่องมือซ่อม', 'white small', () => setTool('repair'));
  tRot.dataset.tool = 'rotate';
  tRep.dataset.tool = 'repair';
  tools.append(tRot, tRep);
  const wrap = el('div', 'pp-wrap');
  const src = el('div', 'pp-side', '<div class="pp-src">⚙️<small>สถานีสูบจ่าย</small></div>');
  const board = el('div', 'pp-board');
  board.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
  const tg = el('div', 'pp-side right');
  const tgEls = TARGETS.map((t) => { const d = el('div', 'pp-target', `${t.icon}<small>${t.name}</small>`); d.style.gridRow = String(t.r + 1); tg.appendChild(d); return d; });
  tg.style.gridTemplateRows = `repeat(${ROWS}, 1fr)`;
  src.style.gridTemplateRows = `repeat(${ROWS}, 1fr)`;
  (src.firstElementChild as HTMLElement).style.gridRow = '3';
  wrap.append(src, board, tg);
  const status = el('div', 'pp-status');
  const { fb, say } = fbScroll();
  const quizArea = el('div');
  m.body.append(tools, wrap, status, fb, quizArea);
  const fin = finishButton(m, onComplete);

  function setTool(t: typeof tool) {
    tool = t;
    tRot.classList.toggle('sel', t === 'rotate');
    tRep.classList.toggle('sel', t === 'repair');
    sfx('click');
  }

  /** ไหลจากต้นทาง (แถว 2 ด้านซ้าย) คืนชุดช่องที่มีน้ำ ปลายเปิด และเป้าหมายที่ถึง */
  function flow() {
    const wet = new Set<string>();
    const open: string[] = [];
    const reached = new Set<number>();
    const leaks: string[] = [];
    if (!(grid[2][0] & 8)) return { wet, open, reached, leaks };
    const q: [number, number][] = [[2, 0]];
    wet.add('2,0');
    while (q.length) {
      const [r, c] = q.shift()!;
      const key = `${r},${c}`;
      if (cracked.has(key)) { leaks.push(key); continue; } // น้ำรั่วออก ไม่ไหลต่อ
      for (const d of DIRS) {
        if (!(grid[r][c] & d.bit)) continue;
        const nr = r + d.dr, nc = c + d.dc;
        if (r === 2 && c === 0 && d.bit === 8) continue; // ทางเข้าจากสถานีสูบ
        if (nc === COLS && d.bit === 2) { const t = TARGETS.find((x) => x.r === r); if (t) { reached.add(r); continue; } }
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || !(grid[nr][nc] & d.opp)) { open.push(key); continue; }
        const nk = `${nr},${nc}`;
        if (!wet.has(nk)) { wet.add(nk); q.push([nr, nc]); }
      }
    }
    return { wet, open, reached, leaks };
  }

  // สร้างปุ่มท่อครั้งเดียว แล้วอัปเดตรูปทุกครั้งที่หมุน (ปุ่มไม่ถูกแทนที่ จึงแตะต่อเนื่องได้ลื่น)
  const tiles: HTMLButtonElement[][] = [];
  for (let r = 0; r < ROWS; r++) {
    tiles.push([]);
    for (let c = 0; c < COLS; c++) {
      const b = el('button', 'pp-tile');
      b.dataset.tile = `${r},${c}`;
      b.addEventListener('click', (e) => { e.stopPropagation(); tap(r, c); });
      board.appendChild(b);
      tiles[r].push(b);
    }
  }
  function render() {
    const f = flow();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const key = `${r},${c}`;
      const b = tiles[r][c];
      b.innerHTML = tileSvg(grid[r][c], f.wet.has(key) && !cracked.has(key), cracked.has(key));
      b.dataset.mask = String(grid[r][c]);
      b.classList.toggle('wet', f.wet.has(key));
      b.classList.toggle('crack', cracked.has(key));
      b.classList.toggle('leak', f.open.includes(key));
      b.setAttribute('aria-label', `ท่อแถว ${r + 1} คอลัมน์ ${c + 1}${cracked.has(key) ? ' (แตก)' : ''}`);
    }
    tgEls.forEach((d, i) => d.classList.toggle('on', f.reached.has(TARGETS[i].r)));
    status.innerHTML = `น้ำถึง ${f.reached.size}/3 เป้าหมาย • ท่อแตกที่ยังไม่ซ่อม ${cracked.size} จุด • ปลายท่อเปิด ${f.open.length + f.leaks.length} จุด`;
    return f;
  }

  function tap(r: number, c: number) {
    if (solved) return;
    const key = `${r},${c}`;
    if (tool === 'repair') {
      if (cracked.has(key)) { cracked.delete(key); sfx('success'); say('🔧 ซ่อมท่อแตกแล้ว! ท่อที่แตกทำให้น้ำสะอาดรั่วทิ้ง และสิ่งสกปรกอาจซึมเข้าท่อได้'); }
      else { sfx('error'); say('ท่อนี้ไม่มีรอยแตก เลือก 🔄 หมุนท่อ เพื่อหมุนแทน', true); }
      check(render());
      return;
    }
    if (cracked.has(key)) { sfx('error'); say('⚠️ ท่อนี้แตกอยู่ เลือก 🔧 เครื่องมือซ่อม แล้วแตะเพื่อซ่อมก่อน', true); return; }
    grid[r][c] = rot(grid[r][c]);
    sfx('click');
    check(render());
  }

  function check(f: ReturnType<typeof flow>) {
    if (f.reached.size < 3) return;
    if (f.leaks.length || cracked.size) { say('น้ำไปถึงครบแล้ว แต่ยังมีท่อแตกในเส้นทาง ต้องซ่อมก่อน', true); return; }
    if (f.open.length) { say(`💦 น้ำไปถึงครบแล้ว แต่ยังมีปลายท่อเปิด ${f.open.length} จุด (กรอบสีแดง) น้ำจะรั่วออก ลองหมุนท่อที่ไม่จำเป็นออกจากเส้นทาง`, true); return; }
    solved = true;
    sfx('success');
    say('✅ เยี่ยม! น้ำไหลถึงบ้านเรือน โรงเรียน และโรงพยาบาล โดยไม่มีจุดรั่ว');
    quiz(quizArea, {
      text: 'ทำไมโรงพยาบาลจึงควรได้รับน้ำอย่างต่อเนื่องและมีถังสำรองน้ำ?',
      options: ['เพราะโรงพยาบาลจ่ายค่าน้ำแพงกว่า', 'เพราะต้องใช้น้ำสะอาดดูแลผู้ป่วยและฆ่าเชื้อเครื่องมือตลอดเวลา', 'เพราะน้ำในโรงพยาบาลไม่ต้องตรวจคุณภาพ'],
      correct: 1,
      explain: 'โรงพยาบาลหยุดใช้น้ำไม่ได้แม้ช่วงสั้น ๆ จึงมีถังสำรองน้ำ และเป็นจุดที่ต้องเฝ้าระวังคุณภาพน้ำเป็นพิเศษ',
      wrong: 'ลองคิดถึงสิ่งที่โรงพยาบาลใช้น้ำทำทุกวัน เช่น ล้างมือ ทำความสะอาดเครื่องมือ',
    }, sfx, () => fin.classList.remove('hidden'));
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    const f = flow();
    if (cracked.size) onHint('มีท่อแตก (รอยแดง) 2 จุด เลือกเครื่องมือซ่อมแล้วแตะที่ท่อนั้น');
    else if (!f.reached.has(2)) onHint('เริ่มจากแถวกลาง ต่อท่อตรงไปทางขวาให้ถึงโรงเรียนก่อน');
    else if (!f.reached.has(0)) onHint('ท่อสามทางกลางแถวช่วยแยกน้ำขึ้นไปแถวบนสุด ไปหาบ้านเรือน');
    else if (!f.reached.has(4)) onHint('ท่อสามทางอีกตัวช่วยแยกน้ำลงไปแถวล่างสุด ไปหาโรงพยาบาล');
    else onHint('ดูกรอบสีแดง คือปลายท่อเปิดที่น้ำรั่วออก หมุนให้ปิด');
  });
  m.foot.prepend(hintBtn);
  render();
}

/* ===================== Quest 11: ซ่อมท่อแตกข้างถนน ===================== */
export function openLeakFix(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const m = openModal('🚧 ซ่อมท่อแตกข้างถนน (จำลอง)', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> เรียงขั้นตอนการซ่อมท่อแตกให้ถูกต้องและปลอดภัย แตะปุ่มตามลำดับที่ควรทำ<br><span class="sim-tag">⚠️ ขั้นตอนแบบย่อเพื่อการเรียนรู้ ไม่ใช่คู่มือปฏิบัติงานจริง งานซ่อมท่อต้องทำโดยเจ้าหน้าที่ที่ผ่านการอบรม</span>'));
  const { fb, say } = fbScroll();
  const quizArea = el('div');
  const fin = finishButton(m, onComplete);
  stepOrder(m.body, '🧰 ขั้นตอนซ่อมท่อ', [
    { icon: '🚧', text: 'ตั้งกรวยและป้ายเตือน กั้นพื้นที่ให้ปลอดภัย', why: 'ต้องดูแลความปลอดภัยของคนและรถที่สัญจรก่อนเริ่มงาน' },
    { icon: '🔴', text: 'ปิดวาล์วตัดน้ำช่วงท่อที่แตก', why: 'หยุดน้ำไหลเข้าช่วงที่จะซ่อม และลดน้ำสูญเสีย' },
    { icon: '⛏️', text: 'ขุดเปิดหน้าดินและสูบน้ำออกจากหลุม', why: 'ต้องมองเห็นท่อชัดเจน และกันดินโคลนไหลเข้าท่อ' },
    { icon: '🔧', text: 'ตัดส่วนที่แตกออก ใส่ท่อใหม่หรือข้อต่อซ่อม', why: 'ใช้อุปกรณ์ที่สะอาดและได้มาตรฐานสำหรับท่อน้ำดื่ม' },
    { icon: '💧', text: 'เปิดวาล์วช้า ๆ ไล่อากาศและล้างท่อ', why: 'เปิดเร็วเกินไปทำให้แรงดันกระชาก และต้องล้างสิ่งสกปรกที่อาจเข้าท่อระหว่างซ่อม' },
    { icon: '🧪', text: 'ตรวจคลอรีนคงเหลือและความขุ่นก่อนจ่ายน้ำตามปกติ', why: 'ยืนยันว่าน้ำหลังซ่อมยังสะอาดและปลอดภัย' },
    { icon: '🛣️', text: 'กลบดินและคืนสภาพผิวถนน', why: 'ทำให้ถนนกลับมาใช้งานได้อย่างปลอดภัย' },
  ], sfx, say, () => {
    quiz(quizArea, {
      text: 'ทำไมต้องตรวจคลอรีนคงเหลือหลังซ่อมท่อเสร็จ?',
      options: ['เพื่อดูว่าท่อใหม่สีสวยไหม', 'เพราะระหว่างซ่อมอาจมีสิ่งสกปรกเข้าท่อ ต้องยืนยันว่าน้ำยังปลอดภัย', 'ไม่จำเป็นต้องตรวจ เพราะน้ำมาจากโรงงานแล้ว'],
      correct: 1,
      explain: 'ถ้าคลอรีนคงเหลือหายไปมาก อาจแปลว่ามีสิ่งปนเปื้อน ต้องล้างท่อเพิ่มและตรวจซ้ำก่อนจ่ายน้ำ',
      wrong: 'ลองนึกดูว่าตอนเปิดหลุมซ่อม ดินและน้ำรอบ ๆ อาจเข้าไปในท่อได้ไหม',
    }, sfx, () => fin.classList.remove('hidden'));
  });
  m.body.append(fb, quizArea);
  m.foot.prepend(button('💡 ขอคำใบ้', 'white small', () => onHint('ความปลอดภัยมาก่อน แล้วค่อยหยุดน้ำ ซ่อม ล้างท่อ ตรวจน้ำ และคืนสภาพถนน')));
}

/* ===================== Quest 12: ตรวจน้ำจากก๊อกบ้าน ===================== */
export function openTapTest(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const m = openModal('🚰 ตรวจคุณภาพน้ำจากก๊อก (จำลอง)', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> เก็บตัวอย่างน้ำจากก๊อกให้ถูกวิธี แล้ววัดความขุ่น pH และคลอรีนอิสระคงเหลือ เทียบกับเกณฑ์น้ำประปา กปน.<br><span class="sim-tag">⚠️ ค่าที่วัดได้เป็นข้อมูลจำลองเพื่อการเรียนรู้ เกณฑ์ตามประกาศ กปน. 11 ต.ค. 2565</span>'));
  const { fb, say } = fbScroll();
  const panel = el('div', 'tap-panel');
  const scene = el('div', 'tap-scene', '<div class="tap-faucet">🚰</div><div class="tap-stream"></div><div class="tap-bottle"></div>');
  const ctrl = el('div', 'tap-ctrl');
  const meters = el('div', 'meter-row');
  panel.append(scene, ctrl);
  const quizArea = el('div');
  m.body.append(panel, meters, fb, quizArea);
  const fin = finishButton(m, onComplete);
  let flushed = false, filled = false, warned = false;
  const read = new Map<string, number>();
  const params = [
    { id: 'turbidity', name: 'ความขุ่น', unit: 'NTU', icon: '🔦' },
    { id: 'ph', name: 'pH', unit: '', icon: '🧪' },
    { id: 'chlorine', name: 'คลอรีนอิสระ', unit: 'mg/L', icon: '🟣' },
  ] as const;
  const val = (id: typeof params[number]['id']) => (flushed ? TAP_SIM.flushed : TAP_SIM.stagnant)[id];

  const bFlush = button('💧 เปิดก๊อกปล่อยน้ำทิ้งสักครู่', 'white small', () => {
    if (flushed) return;
    flushed = true;
    scene.classList.add('running');
    sfx('motor');
    say('👍 ปล่อยน้ำที่ค้างอยู่ในท่อบ้านทิ้งก่อน เพื่อให้ได้น้ำจากท่อประธานจริง ๆ (น้ำที่ค้างท่อข้ามคืน คลอรีนอาจลดลง)');
    bFlush.disabled = true;
    if (filled) { read.clear(); renderMeters(); say('ตัวอย่างในขวดเป็นน้ำค้างท่อ เททิ้งแล้วเก็บตัวอย่างใหม่หลังปล่อยน้ำ', true); filled = false; scene.classList.remove('filled'); bFill.disabled = false; }
  });
  bFlush.dataset.tap = 'flush';
  const bFill = button('🧴 รองน้ำใส่ขวดเก็บตัวอย่างที่สะอาด', 'white small', () => {
    if (filled) return;
    filled = true;
    bFill.disabled = true;
    scene.classList.add('filled');
    sfx('pickup');
    if (!flushed && !warned) { warned = true; say('🤔 ยังไม่ได้ปล่อยน้ำทิ้งก่อนนะ ลองวัดดูแล้วสังเกตค่าคลอรีน'); }
    else say('เก็บตัวอย่างแล้ว ปิดฝาขวด ไม่แตะด้านในฝาและปากขวด');
  });
  bFill.dataset.tap = 'fill';
  ctrl.append(bFlush, bFill);

  function renderMeters() {
    meters.innerHTML = '';
    for (const p of params) {
      const card = el('div', 'meter-card');
      const v = read.get(p.id);
      card.innerHTML = `<div>${p.icon} ${p.name}</div><div class="meter-lcd">${v === undefined ? '--' : `${v} ${p.unit}`}</div><small>เกณฑ์ ${criterion(p.id).label}</small>`;
      const b = button(v === undefined ? 'วัด' : 'วัดซ้ำ', 'white small', () => measure(p.id));
      b.dataset.measure = p.id;
      card.appendChild(b);
      meters.appendChild(card);
    }
  }
  function measure(id: typeof params[number]['id']) {
    if (!filled) { sfx('error'); say('ต้องรองน้ำใส่ขวดเก็บตัวอย่างก่อน', true); return; }
    const v = val(id);
    read.set(id, v);
    renderMeters();
    const ok = meets(criterion(id), v);
    sfx(ok ? 'click' : 'error');
    if (!ok && !flushed) say(`🔴 ${id === 'chlorine' ? 'คลอรีนอิสระ' : 'ค่านี้'} = ${v} ต่ำกว่าเกณฑ์! เพราะเป็น <b>น้ำค้างท่อ</b> ลองปล่อยน้ำทิ้งสักครู่ แล้วเก็บตัวอย่างใหม่`, true);
    else say(`${ok ? '🟢' : '🔴'} วัดได้ ${v} (เกณฑ์ ${criterion(id).label})`, !ok);
    if (read.size === params.length && params.every((p) => meets(criterion(p.id), read.get(p.id)!))) done();
  }
  let finished = false;
  function done() {
    if (finished) return;
    finished = true;
    sfx('success');
    say('✅ น้ำจากก๊อกผ่านทุกค่าตามเกณฑ์ กปน. และยังมีคลอรีนอิสระคงเหลือปกป้องอยู่');
    quiz(quizArea, {
      text: 'ถ้าเปิดก๊อกแล้วได้กลิ่นคลอรีนอ่อน ๆ หมายความว่าอย่างไร?',
      options: ['น้ำอันตราย ห้ามใช้เด็ดขาด', 'ปกติ แสดงว่ายังมีคลอรีนคงเหลือช่วยป้องกันเชื้อโรค', 'น้ำยังไม่ได้ผ่านการผลิต'],
      correct: 1,
      explain: 'กลิ่นคลอรีนอ่อน ๆ เป็นเรื่องปกติของน้ำประปา ถ้าไม่ชอบกลิ่น รองน้ำใส่ภาชนะสะอาดเปิดฝาทิ้งไว้สักพักกลิ่นจะลดลง',
      wrong: 'ลองนึกถึงหน้าที่ของคลอรีนอิสระคงเหลือที่เรียนมาในห้องปฏิบัติการ',
    }, sfx, () => fin.classList.remove('hidden'));
  }
  m.foot.prepend(button('💡 ขอคำใบ้', 'white small', () => onHint(!flushed ? 'ก่อนเก็บตัวอย่าง ควรปล่อยน้ำที่ค้างในท่อทิ้งสักครู่' : !filled ? 'รองน้ำใส่ขวดเก็บตัวอย่างที่สะอาด' : 'กดวัดให้ครบทั้ง 3 ค่า')));
  renderMeters();
}

/* ===================== Quest 12: ตรวจสุขลักษณะระบบน้ำในบ้าน ===================== */
/** จุดตรวจวางเป็น % ของภาพ home_check.webp (ภาพสีน้ำจาก Nano Banana 3, 16:9) — side = ด้านที่ป้ายชื่อโผล่ */
interface Spot { id: string; x: number; y: number; icon: string; name: string; risk: boolean; text: string; side?: 'l' | 'r' }
const HOME_SPOTS: Spot[] = [
  { id: 'lid', x: 88, y: 15, icon: '🛢️', name: 'ฝาถังเก็บน้ำเปิดค้าง', risk: true, text: 'ฝาถังต้องปิดสนิทเสมอ กันฝุ่น ใบไม้ แมลง และสัตว์ตกลงไปในน้ำ' },
  { id: 'hose', x: 35.5, y: 82, icon: '🪣', name: 'สายยางจุ่มอยู่ในถังน้ำสกปรก', risk: true, text: 'ถ้าแรงดันในท่อลดลง น้ำสกปรกอาจไหลย้อนเข้าท่อได้ (Backflow) อย่าจุ่มปลายสายยางในภาชนะ' },
  { id: 'sticker', x: 77.5, y: 37, icon: '🗓️', name: 'ป้ายล้างถังล่าสุด: 3 ปีก่อน', risk: true, side: 'l', text: 'ถังเก็บน้ำควรล้างทำความสะอาดเป็นประจำ เช่น ทุก 6 เดือน (คำแนะนำทั่วไป) ตะกอนสะสมทำให้น้ำไม่สะอาด' },
  { id: 'drip', x: 51.5, y: 70, icon: '💧', name: 'ก๊อกน้ำหยดตลอดเวลา', risk: true, text: 'ก๊อกหยดวันละนิด รวมกันเป็นน้ำสูญเปล่ามาก ควรเปลี่ยนวาล์วหรือยางก๊อก' },
  { id: 'vent', x: 76.5, y: 13, icon: '🕸️', name: 'ช่องระบายอากาศมีตะแกรงกันแมลง', risk: false, side: 'l', text: 'ดีแล้ว! ตะแกรงช่วยกันแมลงและสัตว์เล็กเข้าถัง' },
  { id: 'float', x: 86, y: 35, icon: '🎈', name: 'ลูกลอยตัดน้ำทำงานปกติ', risk: false, text: 'ดีแล้ว! ลูกลอยช่วยตัดน้ำเมื่อถังเต็ม ไม่ให้น้ำล้นทิ้ง' },
  { id: 'meter', x: 9.5, y: 78, icon: '⏱️', name: 'มาตรวัดน้ำหน้าบ้าน', risk: false, side: 'r', text: 'มาตรวัดน้ำปกติ ลองปิดก๊อกทุกตัวแล้วดูว่าเข็มยังหมุนไหม ถ้ายังหมุน อาจมีท่อรั่วในบ้าน' },
];
export function openHomeCheck(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const m = openModal('🏠 ตรวจสุขลักษณะระบบน้ำในบ้าน', { wide: true });
  const risks = HOME_SPOTS.filter((s) => s.risk);
  m.body.appendChild(el('div', 'mg-intro', `<b>เป้าหมาย:</b> แตะแว่นขยาย 🔍 สำรวจรอบบ้านป้าสมศรี หา <b>จุดเสี่ยง ${risks.length} จุด</b> ที่ทำให้น้ำไม่สะอาดหรือสูญเปล่า (บางจุดเป็นสิ่งที่ถูกต้องอยู่แล้ว)`));
  const pic = el('div', 'home-pic');
  pic.appendChild(el('img', 'hp-art')).setAttribute('src', assetUrl('assets/ui/minigames/home_check.webp'));
  const art = pic.querySelector('img')!;
  art.alt = 'บ้านป้าสมศรี ถังเก็บน้ำบนขาตั้ง ก๊อกน้ำหน้าบ้าน สายยางในถังน้ำ และมาตรวัดน้ำ';
  art.draggable = false;
  const found = new Set<string>();
  const seen = new Set<string>();
  const count = el('div', 'pp-status', `พบจุดเสี่ยง 0/${risks.length} · สำรวจแล้ว 0/${HOME_SPOTS.length} จุด`);
  const updateCount = () => { count.textContent = `พบจุดเสี่ยง ${found.size}/${risks.length} · สำรวจแล้ว ${seen.size}/${HOME_SPOTS.length} จุด`; };
  const { fb, say } = fbScroll();
  const quizArea = el('div');
  const fin = finishButton(m, onComplete);
  /** เลื่อนป้ายชื่อเข้าในกรอบภาพ เมื่อภาพเล็ก (เช่นมือถือแนวนอน) จนป้ายล้นขอบ */
  const fitTag = (b: HTMLElement) => {
    const tag = b.querySelector<HTMLElement>('.hp-tag')!;
    tag.style.marginLeft = '0px';
    const t = tag.getBoundingClientRect();
    const p = pic.getBoundingClientRect();
    if (!t.width) return;
    const shift = t.right > p.right - 4 ? p.right - 4 - t.right : t.left < p.left + 4 ? p.left + 4 - t.left : 0;
    tag.style.marginLeft = `${shift}px`;
  };
  for (const s of HOME_SPOTS) {
    const b = el('button', `hp-spot side-${s.side ?? 'c'}`, `<span class="hp-pin" aria-hidden="true">🔍</span><small class="hp-tag">${s.icon} ${s.name}</small>`);
    b.style.left = `${s.x}%`;
    b.style.top = `${s.y}%`;
    b.dataset.spot = s.id;
    b.setAttribute('aria-label', `สำรวจจุดนี้`);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      seen.add(s.id);
      b.setAttribute('aria-label', s.name);
      pic.querySelectorAll('.hp-spot.last').forEach((o) => o.classList.remove('last'));
      b.classList.add('last');
      fitTag(b);
      if (!s.risk) {
        sfx('click');
        b.classList.add('ok');
        b.querySelector('.hp-pin')!.textContent = '✓';
        say(`🟢 <b>${s.name}</b> — ${s.text}`);
        updateCount();
        return;
      }
      if (found.has(s.id)) { say(`⚠️ <b>${s.name}</b> — ${s.text}`); return; }
      found.add(s.id);
      b.classList.add('risk');
      b.querySelector('.hp-pin')!.textContent = '!';
      sfx('pickup');
      say(`⚠️ <b>${s.name}</b> — ${s.text}`);
      updateCount();
      if (found.size === risks.length) {
        sfx('success');
        quiz(quizArea, {
          text: 'น้ำประปาจากโรงงานสะอาดแล้ว ทำไมยังต้องดูแลถังเก็บน้ำในบ้าน?',
          options: ['เพราะน้ำจะสกปรกได้อีก ถ้าถังหรือท่อในบ้านไม่สะอาด', 'ไม่ต้องดูแล โรงงานรับผิดชอบทั้งหมด', 'เพราะถังสวยขึ้น'],
          correct: 0,
          explain: 'การประปาดูแลน้ำถึงมาตรวัดหน้าบ้าน ส่วนถังและท่อในบ้าน เจ้าของบ้านต้องช่วยกันดูแลให้สะอาด',
          wrong: 'ลองนึกดูว่าถ้าฝาถังเปิดทิ้งไว้ จะเกิดอะไรกับน้ำในถัง',
        }, sfx, () => fin.classList.remove('hidden'));
      }
    });
    pic.appendChild(b);
  }
  m.body.append(pic, count, fb, quizArea);
  m.foot.prepend(button('💡 ขอคำใบ้', 'white small', () => onHint('ดูที่ถังเก็บน้ำ (ฝาและป้ายวันล้าง) ปลายสายยาง และก๊อกน้ำ')));
}

/* ===================== ชุดคำถาม (บอร์ดชุมชน โซลาร์ เครื่องวิเคราะห์มลพิษ) ===================== */
const ADVICE_QS: AskDef[] = [
  { text: 'วิธีไหนประหยัดน้ำที่สุดเวลาแปรงฟัน?', options: ['เปิดก๊อกทิ้งไว้ตลอด', 'รองน้ำใส่แก้วแล้วปิดก๊อก', 'ใช้ฝักบัวแปรงฟัน'], correct: 1, explain: 'การรองน้ำใส่แก้วช่วยประหยัดน้ำได้หลายลิตรในแต่ละครั้ง', wrong: 'ลองคิดดูว่าน้ำที่ไหลทิ้งระหว่างแปรงฟันไปไหน' },
  { text: 'ถ้าบ้านปิดก๊อกทุกตัวแล้ว แต่เข็มมาตรวัดน้ำยังหมุน ควรทำอย่างไร?', options: ['ไม่ต้องสนใจ', 'สงสัยว่ามีท่อรั่ว ควรตรวจหาหรือเรียกช่างซ่อม', 'เปิดก๊อกเพิ่ม'], correct: 1, explain: 'เข็มหมุนทั้งที่ไม่มีใครใช้น้ำ แปลว่าน้ำกำลังรั่วออกจากท่อหรือสุขภัณฑ์ที่ใดที่หนึ่ง', wrong: 'ถ้าไม่มีใครใช้น้ำ เข็มมาตรวัดควรหยุดนิ่ง' },
  { text: 'น้ำที่ใช้ล้างผักผลไม้แล้ว นำไปใช้ต่อได้อย่างไร?', options: ['รดน้ำต้นไม้', 'นำกลับไปดื่ม', 'เทลงท่อระบายทันที'], correct: 0, explain: 'น้ำล้างผักนำไปรดน้ำต้นไม้ได้ เป็นการใช้น้ำซ้ำอย่างคุ้มค่า', wrong: 'น้ำนี้ไม่เหมาะจะดื่ม แต่ยังนำไปใช้ประโยชน์อื่นได้' },
];
const SOLAR_QS: AskDef[] = [
  { text: 'ทำไมสถานีสูบจ่ายน้ำจึงเหมาะกับการติดตั้งโซลาร์เซลล์?', options: ['เพราะเครื่องสูบน้ำใช้ไฟฟ้ามาก', 'เพราะแผงโซลาร์ช่วยทำให้น้ำสะอาด', 'เพราะไม่ต้องใช้ไฟฟ้าเลย'], correct: 0, explain: 'การสูบน้ำใช้ไฟฟ้าจำนวนมาก พลังงานแสงอาทิตย์ช่วยลดค่าไฟและการปล่อยก๊าซเรือนกระจก', wrong: 'แผงโซลาร์ผลิตไฟฟ้า ไม่ได้ทำความสะอาดน้ำ' },
  { text: 'ตอนกลางคืนที่ไม่มีแสงแดด สถานีสูบจ่ายยังสูบน้ำได้ไหม?', options: ['ไม่ได้เลย บ้านต้องไม่มีน้ำตอนกลางคืน', 'ได้ ใช้ไฟฟ้าจากระบบปกติร่วมด้วย และมีหอถังสูงช่วยเก็บน้ำ', 'ได้ เพราะแผงโซลาร์ใช้แสงจันทร์'], correct: 1, explain: 'ระบบจริงมักใช้โซลาร์ร่วมกับไฟฟ้าจากระบบปกติ และหอถังสูงช่วยสำรองน้ำ น้ำจึงไหลได้ตลอดวันตลอดคืน', wrong: 'แผงโซลาร์ผลิตไฟได้น้อยมากหรือไม่ได้เลยตอนกลางคืน ต้องมีแหล่งพลังงานอื่นร่วมด้วย' },
];

export function openQuizSet(kind: 'advice' | 'solar', onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const conf = kind === 'advice'
    ? { title: '📋 บอร์ดชุมชน: คำแนะนำประหยัดน้ำ', intro: '<b>เป้าหมาย:</b> เลือกคำแนะนำที่ถูกต้องเพื่อติดบนบอร์ดชุมชน ตอบให้ถูกครบ 3 ข้อ', qs: ADVICE_QS, hint: 'คิดถึงวิธีที่ใช้น้ำน้อยลง หรือนำน้ำกลับมาใช้ซ้ำอย่างปลอดภัย' }
    : { title: '☀️ ตู้ควบคุมโซลาร์เซลล์ (จำลอง)', intro: '<b>เป้าหมาย:</b> ตอบคำถามเรื่องพลังงานของสถานีสูบจ่าย ครบ 2 ข้อ<br><span class="sim-tag">ระบบโซลาร์ในเกมเป็นแบบจำลองเพื่อการเรียนรู้</span>', qs: SOLAR_QS, hint: 'เครื่องสูบน้ำใช้ไฟฟ้า และแผงโซลาร์ผลิตไฟได้เฉพาะตอนมีแสงแดด' };
  const m = openModal(conf.title, { wide: true });
  m.body.appendChild(el('div', 'mg-intro', conf.intro));
  if (kind === 'advice') {
    const poster = el('div', 'advice-poster', '<b>💧 ชุมชนรักษ์น้ำ</b><ul><li>ปิดก๊อกให้สนิท ซ่อมก๊อกที่หยด</li><li>อาบน้ำด้วยฝักบัวแทนการตักอาบจากอ่างใหญ่</li><li>ล้างรถด้วยถังน้ำแทนสายยาง</li></ul>');
    m.body.appendChild(poster);
  }
  const area = el('div');
  m.body.appendChild(area);
  const fin = finishButton(m, onComplete);
  quizChain(area, conf.qs, sfx, () => { sfx('success'); fin.classList.remove('hidden'); });
  m.foot.prepend(button('💡 ขอคำใบ้', 'white small', () => onHint(conf.hint)));
}

/* ===================== ภารกิจย่อย Pollution Detective: เครื่องวิเคราะห์สารปนเปื้อน ===================== */
export function openPollutionLab(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const m = openModal('🕵️ เครื่องวิเคราะห์สารปนเปื้อน (จำลอง)', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> วิเคราะห์ตัวอย่างน้ำดิบจากจุดเฝ้าระวังมลพิษ อ่านผลเทียบกับเกณฑ์น้ำประปา กปน. แล้วตอบว่าควรจัดการอย่างไร<br><span class="sim-tag">⚠️ ผลตรวจเป็นข้อมูลจำลองเพื่อการเรียนรู้ เกณฑ์ตามประกาศ กปน. 11 ต.ค. 2565</span>'));
  const tbl = el('table', 'lab-table');
  tbl.innerHTML = '<thead><tr><th>สาร</th><th>ผลวิเคราะห์</th><th>เกณฑ์น้ำประปา กปน.</th><th>สถานะ</th></tr></thead>';
  const body = el('tbody');
  tbl.appendChild(body);
  const { fb, say } = fbScroll();
  const quizArea = el('div');
  const fin = finishButton(m, onComplete);
  let ran = false;
  const run = button('▶ เริ่มวิเคราะห์ตัวอย่าง', 'small', () => {
    if (ran) return;
    ran = true;
    run.disabled = true;
    sfx('motor');
    body.innerHTML = POLLUTION_SIM.results.map((r) => `<tr><th>${r.name}</th><td>…</td><td>ไม่เกิน ${r.guide} ${r.unit}</td><td>กำลังวิเคราะห์</td></tr>`).join('');
    setTimeout(() => {
      body.innerHTML = POLLUTION_SIM.results.map((r) => { const over = r.value > r.guide; return `<tr><th>${r.name}</th><td class="${over ? 'fail' : ''}">${r.value} ${r.unit}</td><td>ไม่เกิน ${r.guide} ${r.unit}</td><td>${over ? '🔴 เกินเกณฑ์น้ำประปา' : '🟢 ไม่เกินเกณฑ์'}</td></tr>`; }).join('');
      sfx('error');
      say('🔴 พบ <b>สารหนู</b> ในน้ำดิบสูงกว่าเกณฑ์น้ำประปา! โรงงานต้องกำจัดให้ต่ำกว่าเกณฑ์ก่อนจ่ายน้ำ สารหนูไม่มีสี ไม่มีกลิ่น มองด้วยตาไม่เห็น ต้องตรวจด้วยเครื่องมือเท่านั้น');
      quizChain(quizArea, [
        { text: 'กระบวนการผลิตน้ำทั่วไป (ตกตะกอน กรอง ฆ่าเชื้อด้วยคลอรีน) กำจัดสารหนูที่ละลายน้ำได้หมดไหม?', options: ['ได้หมด คลอรีนฆ่าได้ทุกอย่าง', 'ไม่ได้หมด คลอรีนฆ่าเชื้อโรคแต่ไม่ได้กำจัดโลหะหนัก ต้องใช้วิธีเฉพาะเพิ่มเติม', 'ได้หมด แค่ต้มน้ำก็พอ'], correct: 1, explain: 'คลอรีนใช้ฆ่าเชื้อโรค ส่วนโลหะหนักที่ละลายน้ำต้องใช้กระบวนการเฉพาะ และบางวิธีลดได้เพียงบางส่วน การต้มน้ำไม่ช่วยลดโลหะหนัก', wrong: 'ทบทวนดู: คลอรีนมีหน้าที่ฆ่าเชื้อโรค และการต้มทำให้น้ำระเหยไป สารที่ละลายอยู่จึงไม่หายไป' },
        { text: 'วิธีที่ดีที่สุดในการป้องกันปัญหาสารปนเปื้อนแบบนี้คืออะไร?', options: ['ปกป้องแหล่งน้ำดิบ ไม่ให้ปล่อยของเสียลงแม่น้ำ และเฝ้าระวังอย่างสม่ำเสมอ', 'เติมคลอรีนให้มากขึ้น', 'ไม่ต้องทำอะไร เพราะมองไม่เห็น'], correct: 0, explain: 'การป้องกันที่ต้นทางได้ผลและคุ้มค่าที่สุด ร่วมกับการตรวจเฝ้าระวังเพื่อรู้ปัญหาให้เร็ว', wrong: 'การเติมคลอรีนไม่ช่วยลดโลหะหนัก ลองคิดถึงการแก้ที่ต้นเหตุ' },
      ], sfx, () => { sfx('success'); say('✅ เยี่ยม! เธอเข้าใจข้อจำกัดของการผลิตน้ำ และความสำคัญของการปกป้องแหล่งน้ำ'); fin.classList.remove('hidden'); });
    }, 900);
  });
  run.dataset.run = '1';
  m.body.append(run, tbl, fb, quizArea);
  m.foot.prepend(button('💡 ขอคำใบ้', 'white small', () => onHint(ran ? 'คลอรีนฆ่าเชื้อโรค แต่โลหะหนักต้องใช้วิธีเฉพาะ การป้องกันที่แหล่งน้ำสำคัญที่สุด' : 'กดเริ่มวิเคราะห์ตัวอย่างก่อน')));
}

/* ===================== คำถามสั้นที่จุดโต้ตอบ ===================== */
export function openAsk(title: string, html: string, q: AskDef, sfx: Sfx, onCorrect: () => void) {
  const m = openModal(title, { wide: false });
  m.body.appendChild(el('div', 'mg-intro', html));
  const fin = finishButton(m, () => undefined, '👍 ปิด');
  const box = quiz(m.body, q, sfx, () => {
    onCorrect();
    fin.classList.remove('hidden');
    // จอเตี้ย (มือถือแนวนอน): เลื่อนให้เห็นคำอธิบายครบ หลังข้อความแสดงแล้ว
    requestAnimationFrame(() => box.querySelector('.feedback')?.scrollIntoView({ block: 'end', behavior: 'smooth' }));
  });
}
