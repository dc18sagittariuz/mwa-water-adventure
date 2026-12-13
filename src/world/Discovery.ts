/**
 * World Map V3 Phase 4 — ระบบค้นพบพื้นที่ (หมอกบนแผนที่)
 * - พื้นที่ที่เดินผ่านเก็บเป็นตาราง 16 m (bitset ฐาน 36) ใน save.explored
 * - โซนที่เข้าไปแล้ว และสถานที่ที่ค้นพบ เก็บใน save.discovered ('A'..'F' และ 'lm:<id>')
 */
import { MAP_WORLD } from './config/mapProjection';
import { LANDMARKS, type Landmark } from './config/landmarks';
import type { SaveData } from '../save/SaveManager';

export const FOG_CELL = 16;
export const FOG_COLS = Math.ceil((MAP_WORLD.maxX - MAP_WORLD.minX) / FOG_CELL);
export const FOG_ROWS = Math.ceil((MAP_WORLD.maxZ - MAP_WORLD.minZ) / FOG_CELL);
/** รัศมีที่เปิดหมอกรอบตัวผู้เล่น (เมตร) */
export const REVEAL_R = 34;

export function decodeExplored(s: string | undefined): Uint8Array {
  const out = new Uint8Array(FOG_COLS * FOG_ROWS);
  if (!s) return out;
  // เก็บเป็นกลุ่มละ 5 บิต ต่อ 1 ตัวอักษรฐาน 32
  for (let i = 0; i < s.length; i++) {
    const v = parseInt(s[i], 32);
    for (let b = 0; b < 5; b++) { const k = i * 5 + b; if (k < out.length && v & (1 << b)) out[k] = 1; }
  }
  return out;
}
export function encodeExplored(a: Uint8Array): string {
  let s = '';
  for (let i = 0; i < a.length; i += 5) {
    let v = 0;
    for (let b = 0; b < 5; b++) if (a[i + b]) v |= 1 << b;
    s += v.toString(32);
  }
  return s.replace(/0+$/, '');
}

export class Discovery {
  explored: Uint8Array;
  /** เพิ่มขึ้นทุกครั้งที่มีพื้นที่ใหม่ถูกเปิด (ให้แผนที่รู้ว่าต้องวาดหมอกใหม่) */
  version = 0;
  onLandmark?: (l: Landmark) => void;
  private acc = 0;

  constructor(private data: () => SaveData) {
    this.explored = decodeExplored(data().explored);
  }

  reload() { this.explored = decodeExplored(this.data().explored); this.version++; }

  discovered(): Set<string> { return new Set(this.data().discovered ?? []); }
  hasLandmark(id: string) { return (this.data().discovered ?? []).includes(`lm:${id}`); }

  /** เรียกทุกเฟรม: เปิดหมอกรอบตัวผู้เล่น และตรวจการค้นพบสถานที่ */
  update(dt: number, x: number, z: number, zoneUnlocked: (id: string) => boolean) {
    this.acc += dt;
    if (this.acc < 0.4) return;
    this.acc = 0;
    let changed = false;
    const c0 = Math.floor((x - REVEAL_R - MAP_WORLD.minX) / FOG_CELL), c1 = Math.floor((x + REVEAL_R - MAP_WORLD.minX) / FOG_CELL);
    const r0 = Math.floor((z - REVEAL_R - MAP_WORLD.minZ) / FOG_CELL), r1 = Math.floor((z + REVEAL_R - MAP_WORLD.minZ) / FOG_CELL);
    for (let r = Math.max(0, r0); r <= Math.min(FOG_ROWS - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(FOG_COLS - 1, c1); c++) {
      const cx = MAP_WORLD.minX + (c + 0.5) * FOG_CELL, cz = MAP_WORLD.minZ + (r + 0.5) * FOG_CELL;
      if (Math.hypot(cx - x, cz - z) > REVEAL_R) continue;
      const k = r * FOG_COLS + c;
      if (!this.explored[k]) { this.explored[k] = 1; changed = true; }
    }
    const d = this.data();
    if (changed) { d.explored = encodeExplored(this.explored); this.version++; }
    const disc = (d.discovered ??= []);
    for (const l of LANDMARKS) {
      if (disc.includes(`lm:${l.id}`)) continue;
      if (l.unlock && !zoneUnlocked(l.unlock)) continue;
      if (Math.hypot(l.x - x, l.z - z) > Math.max(l.radius, 8) + 4) continue;
      disc.push(`lm:${l.id}`);
      this.version++;
      this.onLandmark?.(l);
    }
  }

  /** เซลล์ (c, r) ถูกสำรวจแล้วหรือไม่ */
  cell(c: number, r: number) { return c >= 0 && r >= 0 && c < FOG_COLS && r < FOG_ROWS && this.explored[r * FOG_COLS + c] === 1; }
}
