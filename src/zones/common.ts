import { ROAD_PATH, TRAIL_PATHS, RIVER_PATH, RIVER_HALF_WIDTH, CANAL, SUMP, ZONE_FENCE_X, type V2 } from '../config/worldLayout';
import { distToPolyline, mulberry32 } from '../core/math';
import { terrainHeight, currentFrame, worldReserved, zoneWeightAt, worldRiverDistance } from '../world/Terrain';
import type { TreeSpot } from '../world/Props';
import type { CollisionWorld } from '../physics/Collision';

export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** พื้นที่ที่ห้ามวางต้นไม้ (อาคาร ลานกิจกรรม) */
export const KEEP_CLEAR: Rect[] = [
  { x0: -114, x1: -76, z0: 36, z1: 68 },
  { x0: -60, x1: -40, z0: -2, z1: 12 },
  { x0: -44, x1: -26, z0: 2, z1: 15 },
  { x0: -26, x1: -14, z0: 4, z1: 14 },
  { x0: -72, x1: -58, z0: 18, z1: 34 },
  { x0: -4, x1: 32, z0: 4, z1: 36 },
  { x0: 76, x1: 124, z0: 4, z1: 42 },
  { x0: 42, x1: 58, z0: -12, z1: 14 },
  { x0: -82, x1: -52, z0: -32, z1: -18 },
  { x0: -116, x1: -34, z0: -70, z1: -52 },
];

export function inRects(x: number, z: number, rects: Rect[], pad = 0) {
  return rects.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad);
}

export function nearPaths(x: number, z: number, margin: number) {
  if (distToPolyline(x, z, ROAD_PATH) < margin + 3) return true;
  for (const t of TRAIL_PATHS) if (distToPolyline(x, z, t) < margin + 1) return true;
  return false;
}

export function nearWater(x: number, z: number, margin: number) {
  if (distToPolyline(x, z, RIVER_PATH) < RIVER_HALF_WIDTH + margin) return true;
  if (x > CANAL.x0 - 2 && x < SUMP.x1 + 2 && Math.abs(z) < CANAL.halfWidth + margin + 2) return true;
  return false;
}

/**
 * V3: จุดนี้ (พิกัดเดิมของโซนที่กำลังสร้าง) ไปทับทางเดิน/แม่น้ำ/ทะเลของเกาะ หรือเลยเข้าไปในโซนอื่นหรือไม่
 * โซนเดิมกระจายต้นไม้ทั่วแถบพิกัดเดิม เมื่อย้ายมาบนเกาะ ขอบโซนจึงอาจไปทับพื้นที่ของโลก
 */
export function outsideZoneArea(x: number, z: number, margin = 1.5) {
  const f = currentFrame();
  if (!f) return false;
  const wx = x + f.ox, wz = z + f.oz;
  const zw = zoneWeightAt(wx, wz);
  if (zw.zone && zw.zone.id !== f.zone && zw.w > 0.2) return true;
  // แม่น้ำของโลกที่ไหลผ่านขอบโซน (เช่นแม่น้ำใต้ Zone A) อยู่ในพื้นที่ที่ w = 1 ด้วย ต้องกันไว้ก่อน ไม่งั้นต้นไม้ไปขึ้นกลางน้ำ
  const rv = worldRiverDistance(wx, wz);
  if (rv.d < rv.hw + 1 + margin || (rv.d < rv.hw + 12 && terrainHeight(x, z) < rv.y + 0.3)) return true;
  if (zw.w > 0.98 && zw.zone?.id === f.zone) return false;
  return worldReserved(wx, wz, margin);
}

/** กระจายต้นไม้แบบสุ่ม (seed คงที่) และเพิ่ม collider ให้ต้นไม้ในพื้นที่เล่น */
export function scatterTrees(col: CollisionWorld, seed: number, area: Rect, count: number, pineRatio: number, bushRatio = 0.15): TreeSpot[] {
  const rng = mulberry32(seed);
  const spots: TreeSpot[] = [];
  let tries = 0;
  while (spots.length < count && tries < count * 20) {
    tries++;
    const x = area.x0 + rng() * (area.x1 - area.x0);
    const z = area.z0 + rng() * (area.z1 - area.z0);
    if (nearWater(x, z, 2.5) || nearPaths(x, z, 1.5) || inRects(x, z, KEEP_CLEAR)) continue;
    if (Math.abs(x - ZONE_FENCE_X) < 3) continue;
    if (outsideZoneArea(x, z, 2)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 3.2)) continue;
    const y = terrainHeight(x, z);
    if (y > 16) continue;
    const r = rng();
    const type: 0 | 1 | 2 = r < bushRatio ? 2 : r < bushRatio + pineRatio ? 0 : 1;
    const s = type === 2 ? 0.8 + rng() * 0.6 : 0.8 + rng() * 0.6;
    spots.push({ x, y: y - 0.1, z, s, type, rot: rng() * Math.PI * 2 });
    // V3: ทั้งเกาะเดินได้ ต้นไม้ทุกต้น (ยกเว้นพุ่มไม้) จึงมี collider
    if (type !== 2) col.addCyl(x, z, 0.45 * s, y - 1, y + 6);
  }
  return spots;
}

export function scatterSimple(seed: number, area: Rect, count: number, avoidPaths = true) {
  const rng = mulberry32(seed);
  const out: { x: number; y: number; z: number; r: number }[] = [];
  for (let i = 0; i < count * 4 && out.length < count; i++) {
    const x = area.x0 + rng() * (area.x1 - area.x0), z = area.z0 + rng() * (area.z1 - area.z0);
    if (nearWater(x, z, 0.5) || inRects(x, z, KEEP_CLEAR, -2)) continue;
    if (avoidPaths && nearPaths(x, z, 0)) continue;
    if (outsideZoneArea(x, z, 0.5)) continue;
    out.push({ x, y: terrainHeight(x, z), z, r: rng() });
  }
  return out;
}

export const pathLen = (p: V2[]) => p.reduce((a, c, i) => (i ? a + Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0);
