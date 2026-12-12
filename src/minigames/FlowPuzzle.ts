import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { mulberry32 } from '../core/math';

/**
 * Quest 02: ปริศนาเส้นทางการไหลของน้ำ
 * หมุนช่องให้น้ำจากแม่น้ำ (ซ้าย) ไหลต่อเนื่องไปถึงคลองส่งน้ำดิบ (ขวา)
 * บิตทิศทาง: N=1, E=2, S=4, W=8
 */
const N = 1, E = 2, S = 4, W = 8;
const ROWS = 4, COLS = 5;
const START = { r: 1, c: 0 };
const END = { r: 2, c: 4 };
// เส้นทางคำตอบ (สำหรับคำใบ้)
const SOLUTION: Record<string, number> = {
  '1,0': W | E, '1,1': W | S, '2,1': N | E, '2,2': W | E, '2,3': W | N, '1,3': S | E, '1,4': W | S, '2,4': N | E,
};

const rot = (m: number) => ((m << 1) | (m >> 3)) & 15;
const opposite = (d: number) => (d === N ? S : d === S ? N : d === E ? W : E);

function pipeSvg(mask: number, wet: boolean) {
  const c = wet ? '#29b6f6' : '#eceff1';
  const edge = wet ? '#0277bd' : '#90a4ae';
  const parts: string[] = [];
  const seg = (x: number, y: number) => `<line x1="50" y1="50" x2="${x}" y2="${y}"/>`;
  if (mask & N) parts.push(seg(50, 0));
  if (mask & E) parts.push(seg(100, 50));
  if (mask & S) parts.push(seg(50, 100));
  if (mask & W) parts.push(seg(0, 50));
  return `<svg viewBox="0 0 100 100"><g stroke="${edge}" stroke-width="30" stroke-linecap="round">${parts.join('')}</g><g stroke="${c}" stroke-width="20" stroke-linecap="round">${parts.join('')}</g><circle cx="50" cy="50" r="13" fill="${c}" stroke="${edge}" stroke-width="3"/></svg>`;
}

export function openFlowPuzzle(onComplete: () => void, onHint: (text: string) => void, sfx: (n: 'click' | 'success') => void) {
  const rng = mulberry32(Date.now() & 0xffff);
  // สร้างกระดาน: ช่องที่ไม่ใช่เส้นทางเป็นชิ้นหลอก
  const masks: number[][] = [];
  for (let r = 0; r < ROWS; r++) {
    masks.push([]);
    for (let c = 0; c < COLS; c++) {
      const sol = SOLUTION[`${r},${c}`];
      let m = sol ?? [W | E, N | E, N | E | S, N | S][Math.floor(rng() * 4)];
      const turns = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < turns; i++) m = rot(m);
      masks[r].push(m);
    }
  }
  const angles = masks.map((row) => row.map(() => 0));
  const base = masks.map((row) => row.slice());
  let moves = 0;
  let solved = false;

  const modal = openModal('🧭 ปริศนาเส้นทางน้ำ: Follow the Water', { wide: true });
  modal.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> คลิก/แตะที่ช่องเพื่อหมุน 90° จัดให้น้ำจาก <b>แม่น้ำ</b> (ซ้าย) ไหลต่อกันไปจนถึง <b>คลองส่งน้ำดิบ</b> (ขวา) ช่องที่น้ำไหลถึงจะเปลี่ยนเป็นสีฟ้า'));
  const board = el('div', 'flow-board');
  board.style.gridTemplateColumns = `repeat(${COLS}, auto)`;
  const cells: HTMLDivElement[][] = [];
  for (let r = 0; r < ROWS; r++) {
    cells.push([]);
    for (let c = 0; c < COLS; c++) {
      const cell = el('div', 'flow-cell');
      cell.setAttribute('role', 'button');
      cell.setAttribute('aria-label', `ช่อง แถว ${r + 1} คอลัมน์ ${c + 1}`);
      cell.addEventListener('click', () => {
        if (solved) return;
        masks[r][c] = rot(masks[r][c]);
        angles[r][c] += 90;
        moves++;
        sfx('click');
        render();
      });
      board.appendChild(cell);
      cells[r].push(cell);
    }
  }
  const startLbl = el('div', 'flow-end', '🏞️<br>แม่น้ำ');
  const endLbl = el('div', 'flow-end', '🌊<br>คลอง');
  board.append(startLbl, endLbl);
  modal.body.appendChild(board);
  const status = el('div', 'flow-status');
  modal.body.appendChild(status);
  const info = el('div', 'feedback hidden');
  modal.body.appendChild(info);

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    // หาช่องบนเส้นทางที่ยังหมุนไม่ถูก
    for (const key of Object.keys(SOLUTION)) {
      const [r, c] = key.split(',').map(Number);
      if (masks[r][c] !== SOLUTION[key]) {
        cells.flat().forEach((x) => x.classList.remove('hintflash'));
        void cells[r][c].offsetWidth;
        cells[r][c].classList.add('hintflash');
        onHint('ลองหมุนช่องที่กระพริบสีเหลืองดูนะ น้ำต้องไหลต่อกันโดยไม่มีช่องขาด');
        return;
      }
    }
  });
  const resetBtn = button('↺ เริ่มใหม่', 'white small', () => {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { masks[r][c] = base[r][c]; angles[r][c] = 0; }
    moves = 0; render();
  });
  const doneBtn = button('✔ เปิดประตูน้ำ', 'green', () => { modal.close(); onComplete(); });
  doneBtn.classList.add('hidden');
  modal.foot.append(hintBtn, resetBtn, doneBtn);

  function flow(): Set<string> {
    const wet = new Set<string>();
    if (!(masks[START.r][START.c] & W)) return wet;
    const q = [START];
    wet.add(`${START.r},${START.c}`);
    while (q.length) {
      const { r, c } = q.shift()!;
      const m = masks[r][c];
      for (const [d, dr, dc] of [[N, -1, 0], [E, 0, 1], [S, 1, 0], [W, 0, -1]] as const) {
        if (!(m & d)) continue;
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS) continue;
        if (!(masks[nr][nc] & opposite(d))) continue;
        const k = `${nr},${nc}`;
        if (wet.has(k)) continue;
        wet.add(k);
        q.push({ r: nr, c: nc });
      }
    }
    return wet;
  }

  function render() {
    const wet = flow();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      // วาด mask แบบไม่หมุน แล้วหมุนด้วย CSS เพื่อให้มี animation
      const k = `${r},${c}`;
      let m0 = masks[r][c];
      const turns = ((angles[r][c] / 90) % 4 + 4) % 4;
      for (let i = 0; i < (4 - turns) % 4; i++) m0 = rot(m0);
      cells[r][c].innerHTML = pipeSvg(m0, wet.has(k));
      (cells[r][c].firstElementChild as SVGElement).style.transform = `rotate(${angles[r][c]}deg)`;
    }
    const cellRect = cells[0][0].getBoundingClientRect();
    const h = cellRect.height + 4;
    startLbl.style.left = '0px'; startLbl.style.top = `${START.r * h + h / 2 - 18}px`;
    endLbl.style.right = '0px'; endLbl.style.top = `${END.r * h + h / 2 - 18}px`;
    const reached = wet.has(`${END.r},${END.c}`) && (masks[END.r][END.c] & E);
    if (reached && !solved) {
      solved = true;
      sfx('success');
      info.classList.remove('hidden');
      info.innerHTML = `🎉 <b>สำเร็จ!</b> น้ำไหลจากแม่น้ำเข้าสู่คลองส่งน้ำดิบแล้ว (หมุน ${moves} ครั้ง)<br>ในระบบจริง เจ้าหน้าที่ใช้ <b>ประตูน้ำ</b> ควบคุมปริมาณน้ำที่ไหลเข้าคลอง เพื่อให้มีน้ำดิบเพียงพอส่งไปยังสถานีสูบน้ำ`;
      doneBtn.classList.remove('hidden');
      hintBtn.classList.add('hidden'); resetBtn.classList.add('hidden');
    }
    status.textContent = solved ? 'เส้นทางสมบูรณ์ ✔' : `น้ำไหลได้ ${wet.size} ช่อง • หมุนไปแล้ว ${moves} ครั้ง`;
  }
  requestAnimationFrame(render);
  render();
}
