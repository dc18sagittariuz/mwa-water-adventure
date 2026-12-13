/**
 * World Map V3 — การแปลงพิกัดโลก ↔ แผนที่
 * แผนที่ Phase 2 สร้างจากภูมิประเทศจริงแบบมองจากด้านบน (orthographic) จึงแปลงแบบเชิงเส้นได้ตรง
 * ถ้าใช้ภาพวาดแบบเปอร์สเปกทีฟในอนาคต (Phase 4) ให้ใช้ fitHomography() กับจุดอ้างอิงหลายจุด
 */
import { TERRAIN_BOUNDS } from './worldLayout';

/** ส่วนของโลกที่แสดงบนแผนที่ */
export const MAP_WORLD = { minX: -300, maxX: 290, minZ: -290, maxZ: 170 };
/** พิกเซลต่อเมตรของภาพแผนที่พื้นหลัง */
export const MAP_PX_PER_M = 2;
export const MAP_W = Math.round((MAP_WORLD.maxX - MAP_WORLD.minX) * MAP_PX_PER_M);
export const MAP_H = Math.round((MAP_WORLD.maxZ - MAP_WORLD.minZ) * MAP_PX_PER_M);

/** world (x, z) → map uv (0..1) */
export function worldToMapUV(x: number, z: number): [number, number] {
  return [(x - MAP_WORLD.minX) / (MAP_WORLD.maxX - MAP_WORLD.minX), (z - MAP_WORLD.minZ) / (MAP_WORLD.maxZ - MAP_WORLD.minZ)];
}
/** map uv → world (x, z) */
export function mapUVToWorld(u: number, v: number): [number, number] {
  return [MAP_WORLD.minX + u * (MAP_WORLD.maxX - MAP_WORLD.minX), MAP_WORLD.minZ + v * (MAP_WORLD.maxZ - MAP_WORLD.minZ)];
}
/** world → พิกเซลบนภาพแผนที่พื้นหลัง */
export const worldToMapPx = (x: number, z: number): [number, number] => [(x - MAP_WORLD.minX) * MAP_PX_PER_M, (z - MAP_WORLD.minZ) * MAP_PX_PER_M];

/**
 * หา homography 3x3 จากจุดอ้างอิง (world x,z → map u,v) อย่างน้อย 4 จุด (DLT + least squares)
 * ใช้ปรับเทียบภาพแผนที่ที่วาดแบบเปอร์สเปกทีฟให้ตรงกับโลกจริง
 */
export function fitHomography(pairs: { x: number; z: number; u: number; v: number }[]): number[] {
  if (pairs.length < 4) throw new Error('ต้องมีจุดอ้างอิงอย่างน้อย 4 จุด');
  // แก้สมการ A h = b (h33 = 1) ด้วย normal equations
  const A: number[][] = [], b: number[] = [];
  for (const { x, z, u, v } of pairs) {
    A.push([x, z, 1, 0, 0, 0, -u * x, -u * z]); b.push(u);
    A.push([0, 0, 0, x, z, 1, -v * x, -v * z]); b.push(v);
  }
  const n = 8;
  const M = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (j < n ? A.reduce((s, r) => s + r[i] * r[j], 0) : A.reduce((s, r, k) => s + r[i] * b[k], 0))));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return [...M.map((r, i) => r[n] / r[i]), 1];
}
export function applyHomography(H: number[], x: number, z: number): [number, number] {
  const w = H[6] * x + H[7] * z + H[8];
  return [(H[0] * x + H[1] * z + H[2]) / w, (H[3] * x + H[4] * z + H[5]) / w];
}
export const TERRAIN_EXTENT = TERRAIN_BOUNDS;
