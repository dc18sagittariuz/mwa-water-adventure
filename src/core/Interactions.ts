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
  /** จุดโต้ตอบทั้งหมดที่อยู่ในระยะตอนนี้ เรียงจากตัวที่น่าจะต้องการที่สุด */
  candidates: Interactable[] = [];
  /**
   * คะแนนพิเศษของจุดที่เกี่ยวกับภารกิจที่กำลังทำ (เช่น +3) ทำให้ปุ่ม E เลือกจุดของภารกิจก่อน
   * แม้จะมีป้าย/ตู้อื่นอยู่ใกล้กว่าเล็กน้อย
   */
  relevance?: (i: Interactable) => number;
  /** จุดที่ผู้เล่นเลือกเองด้วยปุ่มสลับ (Tab) ใช้ต่อไปจนกว่าจะเดินออกนอกระยะ */
  private pinned: string | null = null;

  add(i: Interactable) { this.list.push(i); return i; }
  /** รายการจุดโต้ตอบทั้งหมด (อ่านอย่างเดียว ใช้ตรวจว่าไม่วางของตกแต่งทับ) */
  get all(): readonly Interactable[] { return this.list; }
  remove(id: string) { this.list = this.list.filter((i) => i.id !== id); if (this.current?.id === id) this.current = null; }
  get(id: string) { return this.list.find((i) => i.id === id); }
  /** มีจุดโต้ตอบอยู่ในรัศมี r รอบ (x, z) หรือไม่ (ใช้ตอนวางของตกแต่ง) */
  near(x: number, z: number, r: number) { return this.list.some((i) => Math.hypot(i.pos.x - x, i.pos.z - z) < r + i.radius * 0.5); }

  update(p: THREE.Vector3) {
    const found: { i: Interactable; score: number }[] = [];
    for (const i of this.list) {
      if (i.enabled && !i.enabled()) continue;
      const dx = i.pos.x - p.x, dz = i.pos.z - p.z, dy = i.pos.y - p.y;
      const d = Math.hypot(dx, dz);
      if (d > i.radius || Math.abs(dy) > 4) continue;
      found.push({ i, score: d - (i.priority ?? 0) - (this.relevance?.(i) ?? 0) });
    }
    found.sort((a, b) => a.score - b.score);
    this.candidates = found.map((f) => f.i);
    const pin = this.pinned ? this.candidates.find((i) => i.id === this.pinned) : undefined;
    if (!pin) this.pinned = null;
    this.current = pin ?? this.candidates[0] ?? null;
    return this.current;
  }

  /** สลับไปจุดโต้ตอบถัดไปเมื่ออยู่ใกล้หลายจุด คืนค่าจุดที่เลือก */
  cycle(): Interactable | null {
    if (this.candidates.length < 2) return this.current;
    const idx = this.current ? this.candidates.indexOf(this.current) : -1;
    this.current = this.candidates[(idx + 1) % this.candidates.length];
    this.pinned = this.current.id;
    return this.current;
  }

  trigger() { this.current?.onInteract(); }
}
