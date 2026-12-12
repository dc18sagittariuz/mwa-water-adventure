import * as THREE from 'three';

/** จุดที่ผู้เล่นโต้ตอบได้ด้วยปุ่ม E */
export interface Interactable {
  id: string;
  tag: string;
  pos: THREE.Vector3;
  radius: number;
  label: () => string;
  enabled?: () => boolean;
  onInteract: () => void;
  /** ลำดับความสำคัญเมื่ออยู่ใกล้หลายจุด */
  priority?: number;
}

export class InteractionSystem {
  private list: Interactable[] = [];
  current: Interactable | null = null;

  add(i: Interactable) { this.list.push(i); return i; }
  /** รายการจุดโต้ตอบทั้งหมด (อ่านอย่างเดียว ใช้ตรวจว่าไม่วางของตกแต่งทับ) */
  get all(): readonly Interactable[] { return this.list; }
  remove(id: string) { this.list = this.list.filter((i) => i.id !== id); if (this.current?.id === id) this.current = null; }
  get(id: string) { return this.list.find((i) => i.id === id); }
  /** มีจุดโต้ตอบอยู่ในรัศมี r รอบ (x, z) หรือไม่ (ใช้ตอนวางของตกแต่ง) */
  near(x: number, z: number, r: number) { return this.list.some((i) => Math.hypot(i.pos.x - x, i.pos.z - z) < r + i.radius * 0.5); }

  update(p: THREE.Vector3) {
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const i of this.list) {
      if (i.enabled && !i.enabled()) continue;
      const dx = i.pos.x - p.x, dz = i.pos.z - p.z, dy = i.pos.y - p.y;
      const d = Math.hypot(dx, dz);
      if (d > i.radius || Math.abs(dy) > 4) continue;
      const score = d - (i.priority ?? 0);
      if (score < bestScore) { bestScore = score; best = i; }
    }
    this.current = best;
    return best;
  }

  trigger() { this.current?.onInteract(); }
}
