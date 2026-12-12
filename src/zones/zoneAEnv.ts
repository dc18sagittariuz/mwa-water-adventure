import * as THREE from 'three';
import { RIVER_PATH, RIVER_HALF_WIDTH, BRIDGES, ROAD_PATH, TRAIL_PATHS, CHECKPOINTS, type V2 } from '../config/worldLayout';
import { NPCS } from '../config/npcs';
import { QUESTS, HIDDEN_DROPS } from '../config/quests';
import { GRAPHICS_PRESETS } from '../config/settings';
import { mulberry32, distToPolyline } from '../core/math';
import { terrainHeight } from '../world/Terrain';
import { placeInstances, type Placement } from '../assets/GLBAssets';
import { windMaterial, createForest, createGrass } from '../world/Foliage';
import type { TreeSpot } from '../world/Props';
import type { CollisionWorld } from '../physics/Collision';
import type { ZoneContext } from './ZoneContext';
import { KEEP_CLEAR, inRects, nearPaths, nearWater } from './common';

/**
 * Zone A V2: จัดฉากด้วยโมเดลจาก MWA 3D Asset Pack v1
 *
 * หลักการ
 * - ใช้ InstancedMesh 1 ชุดต่อชนิด (draw call ต่ำ) และ seed คงที่ ฉากจึงเหมือนเดิมทุกครั้ง
 * - ของตกแต่งทุกชิ้นผ่าน clearSpot(): ไม่วางบนถนน ทางเดิน แม่น้ำ จุดภารกิจ NPC checkpoint และพื้นที่อาคาร
 * - วางเป็นกลุ่มตามธรรมชาติ (cluster) ไม่โรยสุ่มทั่วทั้งพื้นที่
 * - ถ้าโหลดไฟล์ไม่สำเร็จ ใช้ของเดิม (procedural) แทนเสมอ
 */

const P = (n: string) => `assets/environment/${n}.glb`;
const hash = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

/** จุดสำคัญที่ห้ามวางของทับ (NPC, checkpoint, ตำแหน่งภารกิจ, ขยะ, หยดน้ำซ่อน) */
function anchorsA(): V2[] {
  const out: V2[] = [];
  for (const n of NPCS) if (n.x < 3) out.push([n.x, n.z]);
  for (const c of CHECKPOINTS) if (c.x < 3) out.push([c.x, c.z]);
  for (const q of QUESTS) for (const o of q.objectives) for (const m of o.markers ?? []) if (m[0] < 3) out.push(m);
  for (const d of HIDDEN_DROPS) if (d[0] < 3) out.push(d);
  return out;
}

export function makeClearSpot(ctx: ZoneContext) {
  const anchors = anchorsA();
  const inter = ctx.inter.all.map((i) => [i.pos.x, i.pos.z] as V2);
  return (x: number, z: number, r: number) => {
    if (nearWater(x, z, r)) return false;
    if (nearPaths(x, z, r)) return false;
    if (inRects(x, z, KEEP_CLEAR, r * 0.5)) return false;
    for (const b of BRIDGES) if (x > b.x0 - 4 - r && x < b.x1 + 4 + r && z > b.z0 - 4 - r && z < b.z1 + 4 + r) return false;
    for (const [ax, az] of anchors) if (Math.hypot(ax - x, az - z) < r + 3) return false;
    for (const [ax, az] of inter) if (Math.hypot(ax - x, az - z) < r + 2.5) return false;
    return true;
  };
}

/** ต้นไม้ใบกว้างเขตร้อน 3 แบบ + พุ่มไม้ 2 แบบ แทนต้นกรวย/ทรงกลมเดิม */
export function tropicalForest(group: THREE.Group, trees: TreeSpot[]) {
  const t1: Placement[] = [], t2: Placement[] = [], t3: Placement[] = [], bg: Placement[] = [], bf: Placement[] = [];
  const tints = ['#ffffff', '#eef6e4', '#f7f3df', '#e3eedb', '#fbf6ea'];
  const treeSpots: TreeSpot[] = [], bushSpots: TreeSpot[] = [];
  for (const s of trees) {
    const v = hash(s.x, s.z), w = hash(s.z + 7, s.x - 3);
    const tint = tints[Math.floor(w * tints.length)];
    if (s.type === 2) {
      bushSpots.push(s);
      (v < 0.4 ? bf : bg).push({ x: s.x, y: s.y + 0.05, z: s.z, ry: s.rot, s: 1.4 + s.s * 0.9, tint });
    } else {
      treeSpots.push(s);
      // ต้นไม้ในไฟล์สูง ~3.7–4.3 m → ขยายให้สูง 7–11 m ใกล้เคียงต้นไม้เดิม
      const p: Placement = { x: s.x, y: s.y, z: s.z, ry: s.rot, s: 1.75 + s.s * 0.6, tint, lean: (w - 0.5) * 0.06 };
      (v < 0.36 ? t1 : v < 0.7 ? t2 : t3).push(p);
    }
  }
  const leafMat = windMaterial('#ffffff', 0.018, 1.3, 0.8);
  const bushMat = windMaterial('#ffffff', 0.03, 0.15, 0.85);
  let treeFailed = false, bushFailed = false;
  const treeFail = () => { if (treeFailed) return; treeFailed = true; group.add(createForest(treeSpots)); };
  const bushFail = () => { if (bushFailed) return; bushFailed = true; group.add(createForest(bushSpots)); };
  void placeInstances(group, P('tropical_tree_01'), t1, { material: leafMat, onFail: treeFail });
  void placeInstances(group, P('tropical_tree_02'), t2, { material: leafMat, onFail: treeFail });
  void placeInstances(group, P('tropical_tree_03'), t3, { material: leafMat, onFail: treeFail });
  void placeInstances(group, P('bush_green'), bg, { material: bushMat, castShadow: false, onFail: bushFail });
  void placeInstances(group, P('bush_flowering'), bf, { material: bushMat, castShadow: false, onFail: bushFail });
}

/** ตกแต่ง Zone A ด้วยโมเดลจาก Asset Pack */
export function dressZoneA(ctx: ZoneContext, group: THREE.Group, col: CollisionWorld) {
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const h = terrainHeight;
  const clear = makeClearSpot(ctx);
  const rng = mulberry32(2024);

  /* ---------- หินริมตลิ่ง: วางเป็นกลุ่มตามโค้งแม่น้ำ ---------- */
  const rocks: Placement[] = [];
  const pier = BRIDGES[2], bridge = BRIDGES[0];
  const nearStructure = (x: number, z: number) =>
    [pier, bridge].some((b) => x > b.x0 - 5 && x < b.x1 + 5 && z > b.z0 - 5 && z < b.z1 + 5) || Math.hypot(x + 50, z - 4) < 6;
  for (let i = 2; i < RIVER_PATH.length - 2; i += 2) {
    const [ax, az] = RIVER_PATH[i], [bx, bz] = RIVER_PATH[i + 1];
    const tx = bx - ax, tz = bz - az, tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    for (const side of [-1, 1]) {
      if (rng() < 0.35) continue;
      const n = 1 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const off = RIVER_HALF_WIDTH + 0.2 + rng() * 1.6;
        const along = (rng() - 0.5) * 3;
        const x = ax + nx * off * side + (tx / tl) * along, z = az + nz * off * side + (tz / tl) * along;
        if (x > 1 || nearStructure(x, z)) continue;
        if (distToPolyline(x, z, ROAD_PATH) < 5) continue;
        rocks.push({ x, y: h(x, z) - 0.15, z, ry: rng() * Math.PI * 2, s: 0.9 + rng() * 1.1 });
      }
    }
  }
  void placeInstances(group, P('river_rocks'), rocks, { castShadow: true });

  /* ---------- กอไผ่: ริมแม่น้ำด้านใน และหลังศูนย์ฝึกอบรม ---------- */
  const bambooCand: V2[] = [[-92, 8], [-96, 22], [-70, -2], [-24, 14], [-12, 12], [-100, 30], [-40, -14], [-30, -12], [-75, 12], [-8, 40]];
  const bamboo: Placement[] = [];
  // กอไผ่ ~18k triangles ต่อกอ จึงจำกัดจำนวนตามระดับกราฟิก
  const maxBamboo = ctx.quality === 'low' ? 3 : ctx.quality === 'medium' ? 5 : 8;
  for (const [x, z] of bambooCand) {
    if (bamboo.length >= maxBamboo) break;
    if (!clear(x, z, 1.5)) continue;
    bamboo.push({ x, y: h(x, z) - 0.05, z, ry: hash(x, z) * 6.28, s: 1.5 + hash(z, x) * 0.4 });
    col.addCyl(x, z, 1.1, h(x, z) - 1, h(x, z) + 5);
  }
  void placeInstances(group, P('bamboo_cluster'), bamboo, { material: windMaterial('#ffffff', 0.012, 1.0, 0.8) });

  /* ---------- หญ้าและดอกไม้: เป็นกอ ๆ ตามธรรมชาติ ---------- */
  const grass: Placement[] = [], flowers: Placement[] = [];
  const clusters = Math.round(120 * preset.grass);
  for (let c = 0, tries = 0; c < clusters && tries < clusters * 8; tries++) {
    const cx = -120 + rng() * 120, cz = -54 + rng() * 124;
    if (!clear(cx, cz, 0.8) || h(cx, cz) > 10) continue;
    c++;
    const n = 3 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      const a = rng() * Math.PI * 2, r = rng() * 1.6;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      grass.push({ x, y: h(x, z) - 0.02, z, ry: rng() * 6.28, s: 1.5 + rng() * 1.3 });
    }
    // ดอกไม้ขึ้นแซมในบางกอ (ไม่ใส่ทุกกอ เพื่อไม่ให้ดูรก)
    // ดอกไม้ ~6k triangles ต่อกอ จึงใช้เฉพาะจุดเด่น
    if (rng() < 0.22 && flowers.length < 18 * preset.grass) {
      const x = cx + (rng() - 0.5), z = cz + (rng() - 0.5);
      flowers.push({ x, y: h(x, z) - 0.02, z, ry: rng() * 6.28, s: 1.3 + rng() * 0.7 });
    }
  }
  void placeInstances(group, P('grass_cluster'), grass, { material: windMaterial('#ffffff', 0.12, 0.0, 0.9), castShadow: false, onFail: () => group.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: false })))) });
  void placeInstances(group, P('flower_cluster'), flowers, { material: windMaterial('#ffffff', 0.08, 0.0, 0.8), castShadow: false });

  /* ---------- ไฟทางเดินเตี้ยตามทางเดินดิน ---------- */
  const bollards: Placement[] = [];
  for (const ti of [1, 2]) {
    const path = TRAIL_PATHS[ti];
    let acc = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i];
      const seg = Math.hypot(bx - ax, bz - az);
      acc += seg;
      if (acc < 7) continue;
      acc = 0;
      const nx = -(bz - az) / seg, nz = (bx - ax) / seg;
      const side = i % 2 ? 1 : -1;
      const x = bx + nx * 1.9 * side, z = bz + nz * 1.9 * side;
      if (nearWater(x, z, 0.5) || distToPolyline(x, z, ROAD_PATH) < 4.5) continue;
      bollards.push({ x, y: h(x, z), z, s: 1.1 });
      col.addCyl(x, z, 0.12, h(x, z) - 0.5, h(x, z) + 1.1);
    }
  }
  void placeInstances(group, P('bollard_light'), bollards, { castShadow: false });

  /* ---------- ศาลาชมวิวริมแม่น้ำ + ม้านั่ง + ป้ายความรู้ ---------- */
  const pav = { x: -66, z: -2, ry: Math.PI * 0.86 };
  const pavY = h(pav.x, pav.z);
  void placeInstances(group, P('view_pavilion'), [{ x: pav.x, y: pavY - 0.05, z: pav.z, ry: pav.ry, s: 1.35 }]);
  // collider เฉพาะเสา 4 ต้น (เดินเข้าไปนั่งชมวิวได้)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = sx * 1.6 * 1.35, lz = sz * 1.5 * 1.35;
    const c = Math.cos(pav.ry), s = Math.sin(pav.ry);
    col.addCyl(pav.x + lx * c + lz * s, pav.z - lx * s + lz * c, 0.18, pavY - 1, pavY + 4.5);
  }
  const benches: Placement[] = [
    { x: -42, z: 13.5, ry: Math.PI + 0.25 },
    { x: -60.5, z: 8.5, ry: Math.PI - 0.5 },
    { x: -82, z: 57, ry: Math.PI },
  ].map((b) => ({ ...b, y: h(b.x, b.z), s: 1.15 }));
  for (const b of benches) col.addBox(b.x - 0.9, b.y - 0.5, b.z - 0.9, b.x + 0.9, b.y + 0.6, b.z + 0.9);
  void placeInstances(group, P('park_bench'), benches);

  return { pavilion: pav };
}

/** ป้ายความรู้แบบใหม่ (sign_blank.glb + ข้อความภาษาไทยจาก canvas) */
export function glbSign(group: THREE.Group, col: CollisionWorld, title: string, sub: string, x: number, z: number, ry: number, color = '#1565c0') {
  const y = terrainHeight(x, z);
  const S = 1.5;
  void placeInstances(group, P('sign_blank'), [{ x, y, z, ry, s: S }], { name: `sign_${title}` }).then((m) => {
    if (!m) return;
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 196;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 512, 196);
    c.fillStyle = color; c.fillRect(0, 0, 512, 14);
    c.fillStyle = '#123a5c'; c.textAlign = 'center';
    c.font = '700 58px Kanit, sans-serif'; c.fillText(title, 256, 92, 480);
    c.fillStyle = '#4a6a85'; c.font = '500 34px Kanit, sans-serif'; c.fillText(sub, 256, 150, 480);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.34 * S, 0.5 * S), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    plane.position.set(x + Math.sin(ry) * 0.1 * S, y + 1.12 * S, z + Math.cos(ry) * 0.1 * S);
    plane.rotation.y = ry;
    group.add(plane);
  });
  const c = Math.cos(ry), s = Math.sin(ry);
  for (const lx of [-0.7 * S, 0.7 * S]) col.addCyl(x + lx * c, z - lx * s, 0.12, y - 0.5, y + 2.4);
}
