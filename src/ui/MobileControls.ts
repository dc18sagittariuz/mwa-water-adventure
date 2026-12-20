import { el, uiRoot } from './dom';
import type { Input } from '../core/Input';

/** ปุ่มควบคุมบนจอสัมผัส: จอยสติ๊กซ้าย ลากขวาหมุนกล้อง ปุ่มกระโดด/วิ่ง/โต้ตอบ */
export class MobileControls {
  root = el('div', 'touch-controls');
  private lookId: number | null = null;
  private lastX = 0;
  private lastY = 0;

  constructor(input: Input, canvas: HTMLCanvasElement) {
    const joy = el('div', 'joy');
    const knob = el('div', 'knob');
    joy.appendChild(knob);
    let joyId: number | null = null;
    const setKnob = (cx: number, cy: number) => {
      const r = joy.getBoundingClientRect();
      const rad = r.width / 2;
      let dx = cx - (r.left + rad), dy = cy - (r.top + rad);
      const len = Math.hypot(dx, dy);
      if (len > rad) { dx = (dx / len) * rad; dy = (dy / len) * rad; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      input.joy.x = dx / rad; input.joy.y = dy / rad; input.joy.active = true;
    };
    joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); setKnob(e.clientX, e.clientY); e.preventDefault(); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) setKnob(e.clientX, e.clientY); });
    const endJoy = (e: PointerEvent) => { if (e.pointerId !== joyId) return; joyId = null; knob.style.transform = ''; input.joy.x = 0; input.joy.y = 0; input.joy.active = false; };
    joy.addEventListener('pointerup', endJoy);
    joy.addEventListener('pointercancel', endJoy);

    const btns = el('div', 'touch-btns');
    const mk = (label: string, cls: string, onDown: () => void, onUp?: () => void) => {
      const b = el('button', `tbtn ${cls}`, label);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onDown(); });
      if (onUp) { b.addEventListener('pointerup', onUp); b.addEventListener('pointercancel', onUp); }
      btns.appendChild(b);
      return b;
    };
    // มือถือ: เหลือ 3 ปุ่ม (กระเป๋าอยู่ในแถบปุ่มมุมขวาบนแล้ว)
    const run = mk('🏃<span>วิ่ง</span>', 'run', () => { input.runToggle = !input.runToggle; run.classList.toggle('on', input.runToggle); });
    mk('✋<span>คุย</span>', 'big act', () => input.press('KeyE'));
    mk('⬆<span>กระโดด</span>', 'big jump', () => input.press('Space'));
    this.root.append(joy, btns);
    uiRoot().appendChild(this.root);

    // ลากนิ้วบนฉากเพื่อหมุนกล้อง
    // นิ้วใหม่ที่แตะฉากรับหน้าที่หมุนกล้องเสมอ (ไม่รอนิ้วเดิม) กันกล้องค้างถ้า pointerup ของนิ้วเดิมหายไป
    // เช่น ยกนิ้วตอนกล่องบทสนทนา/หน้าต่างเปิดทับ หรือ iOS ยกเลิก gesture
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.lookId = e.pointerId; this.lastX = e.clientX; this.lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* บางเบราว์เซอร์ไม่รองรับ */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      input.lookDX += (e.clientX - this.lastX) * 1.4; input.lookDY += (e.clientY - this.lastY) * 1.4;
      this.lastX = e.clientX; this.lastY = e.clientY;
    });
    const end = (e: PointerEvent) => { if (e.pointerId === this.lookId) this.lookId = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
    window.addEventListener('pointerup', end);
    document.addEventListener('visibilitychange', () => { this.lookId = null; });
  }
  show(v: boolean) { this.root.classList.toggle('hidden', !v); }
}
