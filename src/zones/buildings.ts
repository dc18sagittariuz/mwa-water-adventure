import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { StaticBuilder } from '../world/StaticBuilder';
import { placeModels } from '../world/MeshyModels';
import type { CollisionWorld } from '../physics/Collision';
const BOXG = new THREE.BoxGeometry(1, 1, 1);
let rboxg: THREE.BufferGeometry | null = null;
/** กล่องขอบมนหน่วย (ใช้กับสเกล) */
const RBOXG = () => (rboxg ??= new RoundedBoxGeometry(1, 1, 1, 1, 0.3));


/** ทำให้สีเข้ม/อ่อนลง */
function tone(c: string, k: number) { return '#' + new THREE.Color(c).multiplyScalar(k).getHexString(); }

/**
 * อาคารสไตล์การ์ตูนแบบละเอียด: ฐานขอบมน เสามุมอาคาร หน้าต่างมีกรอบ ขอบล่าง และเส้นแบ่งกระจก
 * ประตูกระจกพร้อมกันสาด รางน้ำฝนและท่อลงสีฟ้า เครื่องปรับอากาศ หลังคามีชายคา/ขอบกันตก และอุปกรณ์บนหลังคา
 * door: ทิศของประตู ('s' = +z, 'n' = -z, 'e' = +x, 'w' = -x)
 * Collider ยังเป็นกล่องเดียวขนาดเท่าเดิม (ไม่กระทบ gameplay)
 */
export function building(sb: StaticBuilder, col: CollisionWorld, o: {
  x: number; z: number; w: number; d: number; h: number; y?: number;
  wall: string; roof: string; trim?: string; door?: 's' | 'n' | 'e' | 'w'; roofType?: 'gable' | 'flat';
  windowColor?: string;
}) {
  const y = o.y ?? 0;
  const trim = o.trim ?? '#ffffff';
  const win = o.windowColor ?? '#8fd0f5';
  const frame = '#f4f7fa';
  const base = tone(o.wall, 0.78);
  // ฐานรากขอบมน + บัวพื้น
  sb.rbox(o.w + 0.7, 0.75, o.d + 0.7, '#b8c2c8', o.x, y - 0.45, o.z, 0, 0.15);
  sb.rbox(o.w + 0.16, 0.55, o.d + 0.16, base, o.x, y, o.z, 0, 0.08);
  // ผนัง
  sb.rbox(o.w, o.h, o.d, o.wall, o.x, y, o.z, 0, 0.14);
  // เสามุมอาคาร
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) sb.rbox(0.55, o.h + 0.05, 0.55, trim, o.x + sx * (o.w / 2 - 0.12), y, o.z + sz * (o.d / 2 - 0.12), 0, 0.12);
  // แถบคาดบน
  sb.rbox(o.w + 0.22, 0.32, o.d + 0.22, trim, o.x, y + o.h - 0.36, o.z, 0, 0.1);

  // หน้าต่าง: กรอบ + กระจก + เส้นแบ่ง + ขอบล่าง + แสงสะท้อน
  const wy = y + o.h * 0.5 - 0.55;
  const windowAt = (wx: number, wz: number, alongX: boolean, s: number) => {
    const ox = alongX ? 0 : s * 0.06, oz = alongX ? s * 0.06 : 0;
    const W = 1.3, H = 1.25;
    sb.rbox(alongX ? W : 0.12, H, alongX ? 0.12 : W, frame, wx + ox, wy, wz + oz, 0, 0.05);
    sb.box(alongX ? W - 0.22 : 0.06, H - 0.22, alongX ? 0.06 : W - 0.22, win, wx + ox * 1.6, wy + 0.11, wz + oz * 1.6);
    sb.box(alongX ? 0.06 : 0.07, H - 0.22, alongX ? 0.07 : 0.06, frame, wx + ox * 1.9, wy + 0.11, wz + oz * 1.9);
    sb.box(alongX ? W - 0.22 : 0.07, 0.06, alongX ? 0.07 : W - 0.22, frame, wx + ox * 1.9, wy + 0.62, wz + oz * 1.9);
    sb.add(BOXG, '#e8f6ff', wx + ox * 1.95 + (alongX ? -0.28 : 0), wy + 0.4, wz + oz * 1.95 + (alongX ? 0 : -0.28), 0, alongX ? 0 : Math.PI / 2, 0.6, 0.06, 0.5, 0.02);
    sb.rbox(alongX ? W + 0.25 : 0.32, 0.1, alongX ? 0.32 : W + 0.25, tone(trim, 0.9), wx + ox * 2, wy - 0.08, wz + oz * 2, 0, 0.04);
  };
  // เว้นหน้าต่างที่ใกล้ประตูเกินไป: ขาค้ำกันสาดห่างกลางประตู 1.3 m + ครึ่งกว้างหน้าต่าง 0.65 m + ระยะเผื่อ
  const DOOR_CLEAR = 2.15;
  const nW = Math.max(1, Math.floor(o.w / 3)), nD = Math.max(1, Math.floor(o.d / 3));
  for (let i = 0; i < nW; i++) {
    const wx = o.x - o.w / 2 + (o.w / nW) * (i + 0.5);
    for (const s of [-1, 1]) {
      if ((o.door === 's' && s === 1 || o.door === 'n' && s === -1) && Math.abs(wx - o.x) < DOOR_CLEAR) continue;
      windowAt(wx, o.z + s * (o.d / 2), true, s);
    }
  }
  for (let i = 0; i < nD; i++) {
    const wz = o.z - o.d / 2 + (o.d / nD) * (i + 0.5);
    for (const s of [-1, 1]) {
      if ((o.door === 'e' && s === 1 || o.door === 'w' && s === -1) && Math.abs(wz - o.z) < DOOR_CLEAR) continue;
      windowAt(o.x + s * (o.w / 2), wz, false, s);
    }
  }
  // ประตูกระจก + กันสาด + บันไดหน้าประตู
  if (o.door) {
    const dz = o.door === 's' ? o.d / 2 : o.door === 'n' ? -o.d / 2 : 0;
    const dx = o.door === 'e' ? o.w / 2 : o.door === 'w' ? -o.w / 2 : 0;
    const sx = Math.sign(dx), sz = Math.sign(dz);
    const alongX = o.door === 's' || o.door === 'n';
    const X = (k: number) => o.x + dx + sx * k, Z = (k: number) => o.z + dz + sz * k;
    sb.rbox(alongX ? 2.1 : 0.16, 2.75, alongX ? 0.16 : 2.1, frame, X(0.06), y + 0.05, Z(0.06), 0, 0.05);
    sb.box(alongX ? 1.7 : 0.08, 2.35, alongX ? 0.08 : 1.7, '#6fb6e0', X(0.12), y + 0.1, Z(0.12));
    sb.box(alongX ? 0.06 : 0.1, 2.35, alongX ? 0.1 : 0.06, frame, X(0.15), y + 0.1, Z(0.15));
    sb.box(alongX ? 0.08 : 0.12, 0.5, alongX ? 0.12 : 0.08, '#cfd8dc', X(0.2) + (alongX ? 0.2 : 0), y + 1.0, Z(0.2) + (alongX ? 0 : 0.2));
    sb.rbox(alongX ? 3.0 : 1.5, 0.18, alongX ? 1.5 : 3.0, o.roof, X(0.75), y + 2.95, Z(0.75), 0, 0.07);
    // ขาค้ำเหล็ก: จากผนังใต้กันสาด เฉียงขึ้นไปรับใต้แผ่นกันสาดใกล้ขอบนอก (ไม่ทะลุแผ่น)
    for (const k of [-1, 1]) {
      const lx = alongX ? k * 1.3 : 0, lz = alongX ? 0 : k * 1.3;
      sb.rod(0.035, '#90a4ae', X(0) + lx, y + 2.05, Z(0) + lz, X(1.2) + lx, y + 2.95, Z(1.2) + lz);
      sb.box(alongX ? 0.16 : 0.04, 0.2, alongX ? 0.04 : 0.16, '#90a4ae', X(0.01) + lx, y + 1.97, Z(0.01) + lz);
    }
    sb.rbox(alongX ? 2.6 : 1.6, 0.18, alongX ? 1.6 : 2.6, '#d5dde1', X(0.8), y - 0.12, Z(0.8), 0, 0.06);
    sb.rbox(alongX ? 2.8 : 0.7, 0.1, alongX ? 0.7 : 2.8, '#c4cdd2', X(1.75), y - 0.12, Z(1.75), 0, 0.04);
  }
  // ท่อน้ำฝนสีฟ้าที่มุมอาคาร + เครื่องปรับอากาศ
  for (const sx of [-1, 1]) {
    const px = o.x + sx * (o.w / 2 + 0.12), pz = o.z - o.d / 2 - 0.12;
    sb.cylR(0.07, o.h, '#4f9fd8', px, y + o.h / 2, pz, 0, 0, 0, 10);
    sb.cylR(0.09, 0.1, '#3d86bd', px, y + o.h * 0.35, pz, 0, 0, 0, 10);
    sb.cylR(0.09, 0.1, '#3d86bd', px, y + o.h * 0.75, pz, 0, 0, 0, 10);
  }
  if (o.w > 5) {
    const ax = o.x + o.w * 0.25, az = o.z - o.d / 2 - 0.35;
    sb.rbox(1.1, 0.75, 0.55, '#eef2f4', ax, y + 0.9, az, 0, 0.08);
    sb.cylR(0.24, 0.05, '#90a4ae', ax + 0.2, y + 1.27, az - 0.28, Math.PI / 2, 0, 0, 16);
    sb.box(0.9, 0.06, 0.4, '#b0bec5', ax, y + 0.83, az);
  }
  // หลังคา
  if (o.roofType === 'flat') {
    sb.rbox(o.w + 0.6, 0.35, o.d + 0.6, tone(o.roof, 0.9), o.x, y + o.h, o.z, 0, 0.08);
    // ขอบกันตก
    for (const s of [-1, 1]) {
      sb.rbox(o.w + 0.6, 0.45, 0.22, o.roof, o.x, y + o.h + 0.3, o.z + s * (o.d / 2 + 0.19), 0, 0.08);
      sb.rbox(0.22, 0.45, o.d + 0.6, o.roof, o.x + s * (o.w / 2 + 0.19), y + o.h + 0.3, o.z, 0, 0.08);
    }
    // อุปกรณ์บนหลังคา: ถังน้ำ / พัดลมระบายอากาศ
    if (o.w > 5 && o.d > 3.5) {
      sb.rbox(1.3, 0.8, 1.0, '#e0e6ea', o.x - o.w * 0.22, y + o.h + 0.35, o.z, 0, 0.1);
      sb.cylR(0.3, 0.1, '#78909c', o.x - o.w * 0.22, y + o.h + 1.2, o.z, 0, 0, 0, 16);
      sb.cylR(0.45, 1.0, '#4fa3e3', o.x + o.w * 0.25, y + o.h + 0.85, o.z + o.d * 0.15, 0, 0, 0, 16);
      sb.sphere(0.45, '#4fa3e3', o.x + o.w * 0.25, y + o.h + 1.35, o.z + o.d * 0.15, 1, 0.35, 1);
    }
  } else {
    const ridgeH = Math.min(3, Math.min(o.w, o.d) * 0.45);
    if (o.w >= o.d) {
      sb.gableRoof(o.w + 1.2, o.d + 1.5, ridgeH, o.roof, o.x, y + o.h, o.z);
      sb.cylR(0.12, o.w + 1.3, tone(o.roof, 0.82), o.x, y + o.h + ridgeH, o.z, 0, 0, Math.PI / 2, 10);
      for (const s of [-1, 1]) sb.cylR(0.09, o.w + 1.2, '#cfd8dc', o.x, y + o.h - 0.05, o.z + s * (o.d / 2 + 0.75), 0, 0, Math.PI / 2, 10);
    } else {
      sb.gableRoof(o.d + 1.2, o.w + 1.5, ridgeH, o.roof, o.x, y + o.h, o.z, Math.PI / 2);
      sb.cylR(0.12, o.d + 1.3, tone(o.roof, 0.82), o.x, y + o.h + ridgeH, o.z, Math.PI / 2, 0, 0, 10);
      for (const s of [-1, 1]) sb.cylR(0.09, o.d + 1.2, '#cfd8dc', o.x + s * (o.w / 2 + 0.75), y + o.h - 0.05, o.z, Math.PI / 2, 0, 0, 10);
    }
    sb.rbox(o.w + 0.3, 0.2, o.d + 0.3, tone(trim, 0.95), o.x, y + o.h - 0.05, o.z, 0, 0.06);
  }
  col.addBox(o.x - o.w / 2, y - 1, o.z - o.d / 2, o.x + o.w / 2, y + o.h + 3, o.z + o.d / 2);
}

/** ม้านั่งไม้ระแนง ขาเหล็กโค้ง */
export function bench(sb: StaticBuilder, col: CollisionWorld, x: number, y: number, z: number, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < 3; i++) sb.add(RBOXG(), '#b07a4f', x - s * (i - 1) * 0.15, y + 0.5, z - c * (i - 1) * 0.15, 0, ry, 0, 1.8, 0.07, 0.13);
  for (let i = 0; i < 2; i++) sb.addYXZ(RBOXG(), '#b07a4f', x - s * 0.27, y + 0.75 + i * 0.18, z - c * 0.27, -0.15, ry, 0, 1.8, 0.12, 0.05);
  for (const k of [-0.7, 0.7]) {
    sb.add(BOXG, '#4b5a63', x + c * k, y + 0.25, z - s * k, 0, ry, 0, 0.07, 0.5, 0.45);
    sb.addYXZ(BOXG, '#4b5a63', x + c * k - s * 0.27, y + 0.65, z - s * k - c * 0.27, -0.15, ry, 0, 0.07, 0.4, 0.06);
  }
  col.addCyl(x, z, 0.8, y - 0.5, y + 0.6);
}

/** ม้านั่งทั้งเกมใช้โมเดล Meshy ตัวเดียวกัน ยาว 1.8 m ทิศเดียวกับ bench() (ด้านนั่งหัน +z เมื่อ ry = 0) */
export const BENCH_LEN = 1.8;
export interface BenchSpot { x: number; y: number; z: number; ry?: number }

/** วางม้านั่งโมเดล Meshy (park_bench) พร้อม collider ถ้าโหลดโมเดลไม่ได้ใช้ม้านั่งไม้ระแนงเดิม */
export function parkBenches(parent: THREE.Object3D, col: CollisionWorld, spots: BenchSpot[], name = 'park_benches') {
  if (!spots.length) return;
  for (const p of spots) col.addCyl(p.x, p.z, 0.8, p.y - 0.5, p.y + 0.6);
  const g = new THREE.Group();
  g.name = name;
  parent.add(g);
  void placeModels(g, 'park_bench', spots.map((p) => ({ x: p.x, y: p.y, z: p.z, ry: p.ry ?? 0, s: BENCH_LEN }))).then((m) => {
    if (m) return;
    const sb = new StaticBuilder(), noCol = { addCyl() {} } as unknown as CollisionWorld;
    for (const p of spots) bench(sb, noCol, p.x, p.y, p.z, p.ry ?? 0);
    const mesh = sb.build(`${name}_legacy`);
    if (mesh) g.add(mesh);
  });
}

/** เสาไฟริมทาง: เสาเรียว แขนโค้ง โคมทรงมน */
export function lampPost(sb: StaticBuilder, col: CollisionWorld, x: number, y: number, z: number) {
  col.addBox(x - 0.3, y - 1, z - 0.3, x + 0.3, y + 4.3, z + 0.3);
  sb.cylR(0.22, 0.35, '#3f5560', x, y + 0.17, z, 0, 0, 0, 16);
  sb.cylR(0.09, 4.1, '#4a6572', x, y + 2.3, z, 0, 0, 0, 10);
  sb.elbow(0.45, 0.06, '#4a6572', x + 0.45, y + 4.35, z, 0, 0, Math.PI / 2);
  sb.sphere(0.27, '#4a6572', x + 0.62, y + 4.78, z, 1.1, 0.55, 1.1);
  sb.sphere(0.2, '#fff3c4', x + 0.62, y + 4.66, z, 1, 0.6, 1);
  sb.cylR(0.12, 0.12, '#3f5560', x, y + 4.35, z, 0, 0, 0, 10);
  sb.sphere(0.1, '#3f5560', x, y + 4.47, z);
}

/** เพิ่ม collider ให้ป้าย (กันผู้เล่นเดินทะลุ และกันกล้องทะลุ) */
export function signColliders(col: CollisionWorld, signs: THREE.Object3D[]) {
  const box = new THREE.Box3();
  for (const s of signs) {
    s.updateMatrixWorld(true);
    box.setFromObject(s);
    col.addBox(box.min.x, box.min.y - 4, box.min.z, box.max.x, box.max.y, box.max.z);
  }
}

