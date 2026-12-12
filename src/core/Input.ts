/** รวบรวมอินพุตจากคีย์บอร์ด เมาส์ และจอสัมผัส */
export class Input {
  keys = new Set<string>();
  private pressed = new Set<string>();
  /** การเคลื่อนที่จากจอยสติ๊ก (มือถือ) */
  joy = { x: 0, y: 0, active: false };
  lookDX = 0;
  lookDY = 0;
  wheel = 0;
  runToggle = false;
  enabled = true;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      this.dragging = true;
      this.lastX = e.clientX; this.lastY = e.clientY;
      if (this.enabled && e.button === 0 && !this.isTouch()) {
        // pointer lock ช่วยให้หมุนกล้องได้ต่อเนื่อง (ถ้าเบราว์เซอร์ไม่อนุญาต จะใช้การลากแทน)
        try { const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* ignore */ }
      }
    });
    window.addEventListener('mouseup', () => (this.dragging = false));
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (document.pointerLockElement === canvas) {
        this.lookDX += e.movementX; this.lookDY += e.movementY;
      } else if (this.dragging) {
        this.lookDX += e.clientX - this.lastX; this.lookDY += e.clientY - this.lastY;
        this.lastX = e.clientX; this.lastY = e.clientY;
      }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }

  isTouch() { return document.body.classList.contains('touch'); }

  /** true เฉพาะเฟรมแรกที่กดปุ่ม */
  wasPressed(code: string) { return this.pressed.has(code); }
  /** ปุ่มเสมือนจากหน้าจอสัมผัส */
  press(code: string) { this.pressed.add(code); }
  down(code: string) { return this.keys.has(code); }

  endFrame() {
    this.pressed.clear();
    this.lookDX = 0; this.lookDY = 0; this.wheel = 0;
  }

  releasePointer() { if (document.pointerLockElement) document.exitPointerLock(); }
}
