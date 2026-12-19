import * as THREE from 'three';
import { loadGLB, toFloatGeometry } from '../assets/GLBAssets';
import { worldHeight, worldReserved, worldRiverDistance, zoneWeightAt, islandShape } from './Terrain';
import { NAV_POLYLINES, HUB } from './config/navigationPaths';
import { SEA_LEVEL, TERRAIN_BOUNDS } from './config/worldLayout';
import { PIPELINES } from './config/waterNetwork';
import { distToPolyline, mulberry32 } from '../core/math';
import type { CollisionWorld } from '../physics/Collision';

/**
 * ของตกแต่งเกาะจากโมเดล Meshy ของผู้ใช้ (หิน รั้วไม้) — ทางหินใช้ texture ที่ bake จากโมเดล Cobblestone Pathway (ดู BaseWorld)
 * ต้นฉบับ 1.6k–386k สามเหลี่ยม 3.8–22 MB → weld + simplify (meshoptimizer) + texture WebP 512
 *   mossy_boulder 1.2k, rock_pile 1.1k, rock_formation 1.6k, wood_fence 1.1k สามเหลี่ยม
 * วางแบบ InstancedMesh ใช้วัสดุ PBR เดิมของไฟล์ (1 draw call ต่อชนิดต่อกลุ่ม)
 * ไฟล์ไม่มีหน่วยจริง: ปรับให้ความยาวแกน X = 1 เมตร ฐานที่ y = 0 แล้วขยายตาม s ของแต่ละจุด
 */
export type DecorName = 'mossy_boulder' | 'rock_pile' | 'rock_formation' | 'wood_fence';
const path = (n: DecorName) => `assets/environment/meshy_decor/${n}.glb`;

/** สัดส่วนกรอบ (x = 1): [สูง, ลึก] */
export const DECOR_ASPECT: Record<DecorName, [number, number]> = {
  mossy_boulder: [0.552, 1.034],
  rock_pile: [0.396, 0.965],
  rock_formation: [0.176, 0.773],
  wood_fence: [0.382, 0.102],
};

export interface DecorPlacement { x: number; y: number; z: number; ry?: number; s: number; sy?: number; tilt?: boolean }

const unitCache = new Map<DecorName, Promise<{ geo: THREE.BufferGeometry; mat: THREE.Material }>>();
function unitModel(n: DecorName) {
  let p = unitCache.get(n);
  if (!p) {
    p = loadGLB(path(n)).then((g) => {
      g.scene.updateMatrixWorld(true);
      let mesh: THREE.Mesh | null = null;
      g.scene.traverse((c) => { if (!mesh && (c as THREE.Mesh).isMesh) mesh = c as THREE.Mesh; });
      if (!mesh) throw new Error(`no mesh in ${n}`);
      const m = mesh as THREE.Mesh;
      const geo = toFloatGeometry(m.geometry).applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox();
      const b = geo.boundingBox!;
      const k = 1 / Math.max(1e-6, b.max.x - b.min.x);
      geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      geo.scale(k, k, k);
      geo.computeBoundingSphere();
      // ไฟล์ Meshy ตั้ง metallicFactor = 1 ทำให้มืดเมื่อไม่มี env map: ใช้วัสดุไม่ใช่โลหะ
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) { mat.metalness = 0; mat.metalnessMap = null; mat.roughness = 1; }
      return { geo, mat: mat as THREE.Material };
    });
    unitCache.set(n, p);
    p.catch(() => unitCache.delete(n));
  }
  return p;
}

const UP = new THREE.Vector3(0, 1, 0);
function terrainNormal(x: number, z: number, out: THREE.Vector3) {
  const e = 0.8;
  const hx = worldHeight(x + e, z) - worldHeight(x - e, z), hz = worldHeight(x, z + e) - worldHeight(x, z - e);
  return out.set(-hx, 2 * e, -hz).normalize();
}

/** วางโมเดลหลายจุดเป็น InstancedMesh คืน null ถ้าโหลดไม่ได้ */
export async function placeDecor(parent: THREE.Object3D, n: DecorName, list: DecorPlacement[], opts: { castShadow?: boolean; name?: string } = {}) {
  if (!list.length) return null;
  try {
    const { geo, mat } = await unitModel(n);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = opts.name ?? `decor_${n}`;
    const q = new THREE.Quaternion(), qy = new THREE.Quaternion(), nrm = new THREE.Vector3();
    const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    list.forEach((p, i) => {
      qy.setFromAxisAngle(UP, p.ry ?? 0);
      if (p.tilt) q.setFromUnitVectors(UP, terrainNormal(p.x, p.z, nrm)).multiply(qy); else q.copy(qy);
      m4.compose(pos.set(p.x, p.y, p.z), q, sc.set(p.s, p.s * (p.sy ?? 1), p.s));
      mesh.setMatrixAt(i, m4);
    });
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    return mesh;
  } catch (e) {
    console.warn(`[assets] โหลด ${n} ไม่สำเร็จ`, e);
    return null;
  }
}

export interface DecorOptions {
  density: number;
  /** จุดที่ห้ามวาง (พื้นที่ลับ สะพาน ฯลฯ) */
  blocked: (x: number, z: number) => boolean;
}

/**
 * ตกแต่งพื้นที่นอกโซน: หินชายหาด หินตะไคร่บนเนิน/ภูเขา รั้วไม้ริมทางที่เป็นตลิ่ง/น้ำ
 * คืนกลุ่มที่ใส่ในฉากแล้ว และเพิ่ม collider ให้ของที่อยู่ในพื้นที่เดินได้
 */
export function buildMeshyDecor(parent: THREE.Object3D, col: CollisionWorld, o: DecorOptions) {
  const g = new THREE.Group();
  g.name = 'meshy_decor';
  parent.add(g);
  const rng = mulberry32(9137);
  const B = TERRAIN_BOUNDS;
  const free = (x: number, z: number, margin: number) =>
    zoneWeightAt(x, z).w < 0.12 && !worldReserved(x, z, margin) && !o.blocked(x, z) && Math.hypot(x - HUB[0], z - HUB[1]) > 10 &&
    !PIPELINES.some((pl) => distToPolyline(x, z, pl.path) < 3.5);
  const solid = (n: DecorName, p: DecorPlacement, inset = 0.38) => {
    const [h] = DECOR_ASPECT[n];
    col.addCyl(p.x, p.z, p.s * inset, p.y - 1, p.y + p.s * h * (p.sy ?? 1) * 0.85);
  };

  // ---- หินชายหาดและแนวหินริมทะเล ----
  const shoreForm: DecorPlacement[] = [], shorePile: DecorPlacement[] = [];
  for (let i = 0, tries = Math.round(5200 * o.density); i < tries; i++) {
    const x = B.minX + rng() * (B.maxX - B.minX), z = B.minZ + rng() * (B.maxZ - B.minZ);
    const sh = islandShape(x, z);
    if (sh < 0.72 || sh > 1.04) continue;
    const y = worldHeight(x, z);
    if (y < SEA_LEVEL - 0.9 || y > 1.6) continue;
    if (zoneWeightAt(x, z).w > 0.12 || o.blocked(x, z)) continue;
    if (NAV_POLYLINES.some((p) => distToPolyline(x, z, p.pts) < p.def.width / 2 + 3)) continue;
    if (rng() > 0.26) continue;
    const big = rng() < 0.45;
    const p: DecorPlacement = { x, y: y - 0.25, z, ry: rng() * 6.28, s: big ? 3.5 + rng() * 4 : 1.6 + rng() * 2.2, sy: 0.8 + rng() * 0.6, tilt: true };
    (big ? shoreForm : shorePile).push(p);
    if (y > SEA_LEVEL - 0.2) solid(big ? 'rock_formation' : 'rock_pile', p, big ? 0.32 : 0.38);
  }

  // ---- หินตะไคร่บนเนินและภูเขา (ไกล: ไม่มี collider) + ก้อนหินกลางทุ่ง ----
  const hillBoulder: DecorPlacement[] = [], hillPile: DecorPlacement[] = [];
  for (let i = 0, tries = Math.round(4200 * o.density); i < tries; i++) {
    const x = B.minX + rng() * (B.maxX - B.minX), z = B.minZ + rng() * (B.maxZ - B.minZ);
    if (islandShape(x, z) > 0.8) continue;
    const y = worldHeight(x, z);
    if (y < 1.2 || y > 34) continue;
    const high = y > 9;
    if (!free(x, z, high ? 1 : 2.5)) continue;
    // หินขึ้นหนาแน่นบนที่ชัน/สูง ทุ่งราบมีห่าง ๆ
    const slope = Math.abs(worldHeight(x + 2, z) - worldHeight(x - 2, z)) + Math.abs(worldHeight(x, z + 2) - worldHeight(x, z - 2));
    const chance = high ? 0.2 + Math.min(0.4, slope * 0.08) : 0.04 + Math.min(0.1, slope * 0.03);
    if (rng() > chance) continue;
    const boulder = rng() < 0.62;
    const p: DecorPlacement = { x, y: y - (boulder ? 0.35 : 0.2), z, ry: rng() * 6.28, s: boulder ? 1.4 + rng() * (high ? 4 : 2.2) : 1.4 + rng() * 2, sy: 0.85 + rng() * 0.4, tilt: true };
    (boulder ? hillBoulder : hillPile).push(p);
    if (!high) solid(boulder ? 'mossy_boulder' : 'rock_pile', p);
  }

  // ---- รั้วไม้ริมทางเดินช่วงที่ติดตลิ่ง/ลำน้ำ (ฝั่งที่ต่ำกว่า) ----
  const fences: DecorPlacement[] = [];
  const SEG = 2.2;
  for (const pl of NAV_POLYLINES) {
    let run = 0;
    for (let k = 0; k < pl.pts.length - 1; k++) {
      const [ax, az] = pl.pts[k], [bx, bz] = pl.pts[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
      for (let t = SEG / 2; t < len; t += SEG) {
        const cx = ax + ux * t, cz = az + uz * t;
        const yc = worldHeight(cx, cz);
        for (const side of [-1, 1]) {
          const off = pl.def.width / 2 + 0.7;
          const fx = cx + nx * off * side, fz = cz + nz * off * side;
          const probe = worldHeight(cx + nx * (off + 3) * side, cz + nz * (off + 3) * side);
          const r = worldRiverDistance(cx + nx * (off + 2.5) * side, cz + nz * (off + 2.5) * side);
          const drop = yc - probe > 1.1 || r.d < r.hw + 0.5;
          if (!drop || o.blocked(fx, fz) || zoneWeightAt(fx, fz).w > 0.3) continue;
          const rf = worldRiverDistance(fx, fz);
          if (rf.d < rf.hw + 0.6) continue;
          // ไม่วางทับทางเดินเส้นอื่น และเว้นช่วงทางแยก/ปลายทาง
          const ex = fx - ux * SEG, ez = fz - uz * SEG;
          if (NAV_POLYLINES.some((q) => q !== pl && (distToPolyline(fx, fz, q.pts) < q.def.width / 2 + 1 || distToPolyline(ex, ez, q.pts) < q.def.width / 2 + 1))) continue;
          const [sx, sz] = pl.pts[0], [tx, tz] = pl.pts[pl.pts.length - 1];
          if (Math.hypot(cx - sx, cz - sz) < 6 || Math.hypot(cx - tx, cz - tz) < 6) continue;
          // ทิ้งช่องว่างเป็นระยะ ให้ดูเป็นรั้วเป็นช่วง ๆ
          if ((run++ % 7) === 6) continue;
          const fy = worldHeight(fx, fz);
          fences.push({ x: fx, y: fy - 0.08, z: fz, ry: Math.atan2(-uz, ux), s: SEG * 1.02, sy: 1.25 });
          col.addCyl(fx - ux * SEG / 2, fz - uz * SEG / 2, 0.14, fy - 1, fy + 1.05);
          col.addCyl(fx, fz, 0.14, fy - 1, fy + 1.05);
        }
      }
    }
  }

  // แบ่งเป็นกลุ่มตามช่องตาราง 110 m ให้ frustum culling ตัดกลุ่มที่อยู่นอกจอได้ เงาเฉพาะหินในพื้นที่เดินได้
  const chunked = (n: DecorName, list: DecorPlacement[]) => {
    const cells = new Map<string, DecorPlacement[]>();
    for (const p of list) {
      const shadow = p.y > 0.4 && p.y < 9 ? 1 : 0;
      const k = `${Math.floor(p.x / 110)},${Math.floor(p.z / 110)},${shadow}`;
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(p);
    }
    cells.forEach((l, k) => void placeDecor(g, n, l, { castShadow: k.endsWith(',1'), name: `decor_${n}_${k}` }));
  };
  chunked('rock_formation', shoreForm);
  chunked('rock_pile', [...shorePile, ...hillPile]);
  chunked('mossy_boulder', hillBoulder);
  chunked('wood_fence', fences);
  const stats = {
    shoreRocks: shoreForm.length + shorePile.length, hillRocks: hillBoulder.length + hillPile.length,
    fenceSegments: fences.length, sample: hillBoulder.filter((p) => p.y < 9 && p.s > 2.2).slice(0, 3).map((p) => [Math.round(p.x), Math.round(p.z)]),
  };
  (window as unknown as { __decor?: unknown }).__decor = stats;
  return { group: g, stats };
}
