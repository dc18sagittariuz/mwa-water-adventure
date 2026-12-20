import * as THREE from 'three';
import { anisoLevel } from './detail';
import { RIVER_PATH, RIVER_HALF_WIDTH, CANAL, SUMP, WORLD_BOUNDS as LEGACY_BOUNDS, ROAD_PATH, TRAIL_PATHS, type V2 } from '../config/worldLayout';
import { ZONE_DEFS, ZONE_WORLD_RECTS, ISLAND, MOUNTAINS, ZONE_BLEND, TERRAIN_BOUNDS, SEA_LEVEL, type ZoneDef, type ZoneFrame } from './config/worldLayout';
import { WORLD_RIVERS, WATERFALLS, FALL_MODEL_ASPECT } from './config/waterNetwork';
import { NAV_POLYLINES } from './config/navigationPaths';
import { distToPolyline, fbm, smoothstep, lerp } from '../core/math';

/* =====================================================================
 * ภูมิประเทศภายในโซน (พิกัดเดิมของโซน) — เหมือน World Layout v2 ทุกประการ
 * ยกเว้นภูเขากำแพงรอบขอบเขตเดิม: เหลือเฉพาะเทือกเขาทิศเหนือ/ตะวันตกของ Zone A (หลังเขื่อน)
 * ===================================================================== */

/** พื้นที่ที่ต้องการให้เรียบ (ฐานอาคาร) — พิกัดเดิม */
const FLAT_PADS = [
  { x0: -112, x1: -78, z0: 38, z1: 66 }, // ศูนย์ฝึกอบรม
  { x0: -60, x1: -42, z0: -2, z1: 12 }, // จุดเฝ้าระวังมลพิษ
  { x0: -42, x1: -28, z0: 3, z1: 14 }, // จุดเก็บตัวอย่าง
  { x0: -2, x1: 30, z0: 5, z1: 34 }, // อาคารควบคุมประตูน้ำ
  { x0: 78, x1: 122, z0: 5, z1: 40 }, // สถานีสูบน้ำ
  { x0: 44, x1: 56, z0: -12, z1: 12 }, // สะพานคลอง
  { x0: -80, x1: -54, z0: -31, z1: -19 }, // สะพานไม้
  { x0: 123, x1: 240, z0: -34, z1: 52 }, // โรงงานผลิตน้ำ (Zone C)
  { x0: 240, x1: 304, z0: -6, z1: 36 }, // ศูนย์ห้องปฏิบัติการ (Zone D)
  { x0: 314, x1: 376, z0: -16, z1: 52 }, // สถานีสูบจ่ายน้ำ (Zone E)
  { x0: 380, x1: 450, z0: -4, z1: 60 }, // ชุมชน (Zone F)
];

const RESERVOIR = { cx: -75, cz: -88, rx: 46, rz: 26 };

function padFactor(x: number, z: number) {
  let f = 0;
  for (const p of FLAT_PADS) {
    const dx = Math.max(p.x0 - x, 0, x - p.x1);
    const dz = Math.max(p.z0 - z, 0, z - p.z1);
    if (dx > 4 || dz > 4) continue;
    const d = Math.hypot(dx, dz);
    f = Math.max(f, 1 - smoothstep(0, 4, d));
  }
  return f;
}

/** ความสูงภายในโซน ณ พิกัดเดิม (x, z) ไม่รวมการยกระดับของโซน */
export function legacyHeight(x: number, z: number, mountains: boolean): number {
  let h = (fbm(x * 0.035 + 10, z * 0.035 + 3) - 0.5) * 1.6;
  h += (fbm(x * 0.11 + 4, z * 0.11 - 7, 2) - 0.5) * 0.55;
  h *= 1 - padFactor(x, z);

  // ภูเขาหลังเขื่อน (เฉพาะ Zone A ด้านเหนือและตะวันตก)
  if (mountains) {
    const b = LEGACY_BOUNDS;
    const o = Math.max(b.minX - 2 - x, b.minZ - 2 - z, 0);
    if (o > 0) h += 30 * (1 - Math.exp(-o / 16)) * (0.55 + 0.9 * fbm(x * 0.045, z * 0.045, 4));
    // แอ่งอ่างเก็บน้ำหลังเขื่อน
    const ex = (x - RESERVOIR.cx) / RESERVOIR.rx, ez = (z - RESERVOIR.cz) / RESERVOIR.rz;
    const e = Math.sqrt(ex * ex + ez * ez);
    if (e < 1.25 && z < -60) h = lerp(1, h, smoothstep(0.85, 1.25, e));
  }

  // ร่องแม่น้ำ (Zone A) — ปลายแม่น้ำต่อกับแม่น้ำสายหลักของเกาะ
  if (x < 14) {
    const dr = distToPolyline(x, z, RIVER_PATH);
    if (dr < RIVER_HALF_WIDTH + 4) h = lerp(-2.4, h, smoothstep(RIVER_HALF_WIDTH - 2, RIVER_HALF_WIDTH + 4, dr));
  }
  // คลองส่งน้ำและบ่อสูบ (Zone B)
  if (x > CANAL.x0 - 1 && x < CANAL.x1 + 1 && Math.abs(z) < CANAL.halfWidth + 0.6) h = -2.4;
  if (x > SUMP.x0 - 1 && x < SUMP.x1 + 0.6 && z > SUMP.z0 - 0.6 && z < SUMP.z1 + 0.6) h = -2.8;
  return h;
}

/* =====================================================================
 * ภูมิประเทศเกาะ (พิกัดโลก)
 * ===================================================================== */

/** ค่ารูปเกาะ: < 1 = บนเกาะ, > 1 = ทะเล */
export function islandShape(x: number, z: number) {
  const wob = 1 + (fbm(x * 0.009 + 3.1, z * 0.009 - 5.7, 3) - 0.5) * 0.32;
  const dx = Math.abs(x - ISLAND.cx) / (ISLAND.rx * wob), dz = Math.abs(z - ISLAND.cz) / (ISLAND.rz * wob);
  return Math.pow(dx, ISLAND.power) + Math.pow(dz, ISLAND.power);
}

function islandBase(x: number, z: number) {
  const s = islandShape(x, z);
  let land = 0.9 + (fbm(x * 0.017 + 7, z * 0.017 + 1, 4) - 0.5) * 6.5 + (fbm(x * 0.07, z * 0.07, 2) - 0.5) * 0.9;
  const rough = 0.7 + 0.6 * fbm(x * 0.035 - 11, z * 0.035 + 17, 3);
  for (const m of MOUNTAINS) {
    const dx = x - m.x, dz = z - m.z;
    const d2 = (dx * dx + dz * dz) / (m.r * m.r);
    if (d2 < 4) land += m.h * Math.exp(-d2 * 2.2) * rough;
  }
  // หน้าผาเหนือน้ำตกซ่อน
  const f = WATERFALLS[0];
  const dc = Math.hypot(x - f.top.x, (z - f.top.z) * 0.8 + 14);
  const cliff = 1 - smoothstep(12, 24, dc);
  if (cliff > 0) land = Math.max(land, lerp(land, f.top.y + 1, cliff));
  // ร่องในหน้าผาที่วางโมเดลน้ำตก: ลดพื้นให้ต่ำกว่าขั้นหินของโมเดล (หน้าต่ำ หลังสูง) ขอบร่องค่อย ๆ กลืนกับเนิน
  {
    const M = f.model;
    const fu = (x - f.bottom.x - M.dx) / M.s, zu = (z - f.bottom.z - M.dz) / M.s;
    const edge = Math.max(Math.abs(fu) - 0.4, Math.abs(zu) - 0.5) * M.s;
    if (edge < 5) {
      const prof = 0.92 * (1 - smoothstep(-0.32, 0.42, zu));
      const cap = f.bottom.y + M.dy + FALL_MODEL_ASPECT * M.s * prof - 2.2;
      land = lerp(land, Math.min(land, cap), 1 - smoothstep(0, 5, edge));
    }
    // ไหล่เขาสองข้างของโมเดล: ยกพื้นขึ้นเกือบถึงขอบหินของแต่ละชั้น กลบผนังข้างทรงกล่องของโมเดล
    const ax = Math.abs(fu);
    if (ax > 0.3 && ax < 0.75 && zu > -0.6 && zu < 0.62) {
      const rim = f.bottom.y + M.dy + FALL_MODEL_ASPECT * M.s * (0.3 + 0.62 * (1 - smoothstep(-0.32, 0.42, zu))) - 0.4;
      const w = smoothstep(0.3, 0.42, ax) * (1 - smoothstep(0.5, 0.75, ax)) * (1 - smoothstep(0.42, 0.62, zu));
      land = lerp(land, Math.max(land, rim), w);
    }
  }
  // ชายหาด: ใกล้ชายฝั่งลาดลงหาทะเล
  land = lerp(land, Math.min(land, 0.4), smoothstep(0.72, 0.9, s));
  return lerp(land, -6.5, smoothstep(0.86, 1.04, s));
}

/** กรอบ (bounding box) ของแม่น้ำ เพื่อข้ามการคำนวณระยะเมื่ออยู่ไกล */
const RIVER_BOXES = WORLD_RIVERS.map((r) => {
  const xs = r.path.map((p) => p[0]), zs = r.path.map((p) => p[1]);
  const m = r.halfWidth + 8;
  return { x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m };
});

/** น้ำหนักโซนที่ครอบจุดนี้มากที่สุด */
export function zoneWeightAt(x: number, z: number): { zone: ZoneDef | null; w: number } {
  let best: ZoneDef | null = null, bw = 0;
  for (const zd of ZONE_DEFS) {
    const r = ZONE_WORLD_RECTS[zd.id];
    const dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - z, 0, z - r.z1);
    if (dx > ZONE_BLEND || dz > ZONE_BLEND) continue;
    const w = 1 - smoothstep(0, ZONE_BLEND, Math.hypot(dx, dz));
    if (w > bw) { bw = w; best = zd; }
  }
  return { zone: best, w: bw };
}

/** ระยะถึงแม่น้ำในโลกที่ใกล้ที่สุด (เทียบกับความกว้างครึ่งหนึ่ง) */
export function worldRiverDistance(x: number, z: number): { d: number; hw: number; y: number } {
  let best = { d: Infinity, hw: 5, y: -0.6 };
  WORLD_RIVERS.forEach((r, i) => {
    const b = RIVER_BOXES[i];
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return;
    const d = distToPolyline(x, z, r.path);
    if (d - r.halfWidth < best.d - best.hw) best = { d, hw: r.halfWidth, y: r.y };
  });
  return best;
}

/** ความสูงพื้น ณ พิกัดโลก */
export function worldHeight(x: number, z: number): number {
  let h = islandBase(x, z);
  const { zone, w } = zoneWeightAt(x, z);
  if (zone && w > 0) {
    const o = zone.offset;
    const lh = legacyHeight(x - o.x, z - o.z, zone.id === 'A') + o.y;
    h = w >= 1 ? lh : lerp(h, lh, w);
  }
  const r = worldRiverDistance(x, z);
  if (r.d < r.hw + 5) h = lerp(r.y - 1.8, h, smoothstep(r.hw - 2, r.hw + 5, r.d));
  return h;
}

/* ---------- กรอบอ้างอิงขณะสร้างโซน (โค้ดโซนเรียก terrainHeight ด้วยพิกัดเดิม) ---------- */
let frame: ZoneFrame | null = null;
export function setTerrainFrame(f: ZoneFrame | null) { frame = f; }
export function currentFrame() { return frame; }

/**
 * ความสูงพื้น: นอกการสร้างโซน = พิกัดโลก, ระหว่างสร้างโซน = พิกัดเดิมของโซน (คืนค่าความสูงภายในโซน)
 * ระบบที่ทำงานตอนเล่น (ผู้เล่น กล้อง collision) ต้องใช้ worldHeight
 */
export function terrainHeight(x: number, z: number): number {
  if (!frame) return worldHeight(x, z);
  return worldHeight(x + frame.ox, z + frame.oz) - frame.oy;
}

/** จุดนี้ห้ามวางต้นไม้/ของตกแต่ง (ทางเดิน แม่น้ำ ทะเล) — พิกัดโลก */
export function worldReserved(x: number, z: number, margin = 1.5) {
  const r = worldRiverDistance(x, z);
  if (r.d < r.hw + 2 + margin) return true;
  for (const p of NAV_POLYLINES) {
    const bb = p.box;
    if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) continue;
    if (distToPolyline(x, z, p.pts) < p.def.width / 2 + margin) return true;
  }
  return worldHeight(x, z) < SEA_LEVEL + 1.2;
}

/** ระยะถึงถนนเดิมในโซน (พิกัดเดิม) */
function legacyPathDist(lx: number, lz: number) {
  let dRoad = distToPolyline(lx, lz, ROAD_PATH);
  let dTrail = 99;
  for (const t of TRAIL_PATHS) dTrail = Math.min(dTrail, distToPolyline(lx, lz, t as V2[]));
  return { dRoad, dTrail };
}

/** สร้าง mesh พื้นพร้อมสีตามความสูง/ความชัน */
/**
 * พื้นหญ้าจากโมเดล Meshy "Verdant Square" ของผู้ใช้: ภาพมุมบนของโมเดล (1.9 ล้านสามเหลี่ยม) ถูก bake เป็น texture
 * ที่ความละเอียด 50% ของต้นฉบับ (1024 จาก 2048) และทำให้ต่อกันได้ไร้รอย (grass_top.jpg)
 * เฟส 2 (Art Bible แบบ C): เปลี่ยนเป็นหญ้าวาดมือจาก Nano Banana 3 (painted/grass_painted.jpg) ปูแบบกลับด้านสลับ (mirrored) จึงไม่มีรอยต่อ
 * ใช้พิกัดโลก (ปูซ้ำทุก GRASS_TILE เมตร) ผสมเฉพาะส่วนที่เป็นหญ้า (attribute grassW) ทราย หิน ดิน ไม่โดน
 */
const GRASS_TILE = 6;
const GRASS_MEAN = [0.5595, 0.6647, 0.3743];
/** ตัวคูณสีเขียวของ texture ให้ได้ความสว่างเท่าค่าที่ปรับไว้กับ texture เดิม (ความสว่างเฉลี่ยเดิม × 1.9) */
const GRASS_BOOST = (0.253 * 1.9) / (GRASS_MEAN[0] * 0.3 + GRASS_MEAN[1] * 0.6 + GRASS_MEAN[2] * 0.1);
function applyGrassTexture(m: THREE.MeshStandardMaterial) {
  const uni = { grassMap: { value: null as THREE.Texture | null }, grassOn: { value: 0 } };
  new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/environment/painted/grass_painted.jpg`, (t) => {
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = anisoLevel();
    uni.grassMap.value = t; uni.grassOn.value = 1;
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.grassMap = uni.grassMap;
    sh.uniforms.grassOn = uni.grassOn;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float grassW;\nvarying float vGrassW;\nvarying vec2 vGrassUv;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGrassW = grassW;\nvGrassUv = (modelMatrix * vec4(position, 1.0)).xz / ${GRASS_TILE.toFixed(2)};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D grassMap;\nuniform float grassOn;\nvarying float vGrassW;\nvarying vec2 vGrassUv;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (grassOn > 0.5 && vGrassW > 0.01) {
          vec3 gt = texture2D(grassMap, vGrassUv).rgb;
          vec3 gm = vec3(${GRASS_MEAN.map((v) => v.toFixed(4)).join(', ')});
          float lum = dot(gt, vec3(0.3, 0.6, 0.1)) / dot(gm, vec3(0.3, 0.6, 0.1));
          vec3 detail = mix(vec3(lum), gt / gm, 0.25);
          detail = 1.0 + (detail - 1.0) * 1.3; // ลายพู่กันของหญ้าวาดมือ (ภาพมีคอนทราสต์ในตัวแล้ว)
          vec3 tinted = diffuseColor.rgb * clamp(detail, 0.45, 1.8);
          // ดึงสีเขียวของโมเดลเข้ามาบางส่วน
          tinted = mix(tinted, gt * ${GRASS_BOOST.toFixed(3)}, 0.06);
          diffuseColor.rgb = mix(diffuseColor.rgb, tinted, vGrassW);
        }`);
  };
  m.customProgramCacheKey = () => 'terrain_grass_v1';
}

/** ความละเอียดของ mesh ภูมิประเทศที่สร้างล่าสุด (ใช้คำนวณความสูงตามสามเหลี่ยมที่แสดงจริง) */
let meshGrid: { segX: number; segZ: number } | null = null;

/**
 * ความสูงของผิว mesh ภูมิประเทศที่แสดงจริง (ประมาณเส้นตรงระหว่างจุดยอดของสามเหลี่ยม)
 * ต่างจาก worldHeight ตรงที่ราบและเนินเว้า: ใช้ยกแถบทางเดินให้อยู่เหนือหญ้าเสมอ ไม่ให้หญ้าโผล่ทะลุ
 */
export function terrainMeshHeight(x: number, z: number): number {
  if (!meshGrid) return worldHeight(x, z);
  const B = TERRAIN_BOUNDS;
  const cw = (B.maxX - B.minX) / meshGrid.segX, cd = (B.maxZ - B.minZ) / meshGrid.segZ;
  const gx = (x - B.minX) / cw, gz = (z - B.minZ) / cd;
  const ix = Math.min(meshGrid.segX - 1, Math.max(0, Math.floor(gx))), iz = Math.min(meshGrid.segZ - 1, Math.max(0, Math.floor(gz)));
  const fx = gx - ix, fz = gz - iz;
  const x0 = B.minX + ix * cw, z0 = B.minZ + iz * cd;
  const hb = worldHeight(x0, z0 + cd), hd = worldHeight(x0 + cw, z0);
  // PlaneGeometry แบ่งแต่ละช่องด้วยเส้นทแยงจาก (ix, iz + 1) ไป (ix + 1, iz)
  if (fx + fz <= 1) { const ha = worldHeight(x0, z0); return ha + (hd - ha) * fx + (hb - ha) * fz; }
  const hc = worldHeight(x0 + cw, z0 + cd);
  return hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}

export function buildTerrainMesh(segFactor: number): THREE.Mesh {
  const B = TERRAIN_BOUNDS;
  const W = B.maxX - B.minX, D = B.maxZ - B.minZ;
  const segX = Math.round((W / 2) * segFactor), segZ = Math.round((D / 2) * segFactor);
  meshGrid = { segX, segZ };
  const g = new THREE.PlaneGeometry(W, D, segX, segZ);
  g.rotateX(-Math.PI / 2);
  g.translate((B.minX + B.maxX) / 2, 0, (B.minZ + B.maxZ) / 2);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const grassLight = new THREE.Color('#a8cf78'), grassMid = new THREE.Color('#94c26c'), grassDeep = new THREE.Color('#6c9c5e'), grassWarm = new THREE.Color('#c0d088');
  const sand = new THREE.Color('#eadbb6'), dirt = new THREE.Color('#c8ae84'), lawn = new THREE.Color('#8fbf70');
  const rock = new THREE.Color('#9c9d90'), rockDark = new THREE.Color('#7d8479'), mud = new THREE.Color('#9a8466'), slope = new THREE.Color('#567f55');
  const seabed = new THREE.Color('#c9b98f'), snow = new THREE.Color('#e9eee8');
  const grassW = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    // gw = น้ำหนักพื้นหญ้า (ลดลงเมื่อผสมทราย ดิน หิน ฯลฯ) ใช้ผสม texture หญ้า
    let gw = 1;
    const L = (col: THREE.Color, f: number) => { c.lerp(col, f); gw *= 1 - Math.min(1, Math.max(0, f)); };
    const x = pos.getX(i), z = pos.getZ(i);
    const h = worldHeight(x, z);
    pos.setY(i, h);
    const macro = fbm(x * 0.012 + 50, z * 0.012 - 20, 3);
    const micro = fbm(x * 0.09, z * 0.09, 2);
    c.copy(grassMid).lerp(grassDeep, smoothstep(0.45, 0.75, macro)).lerp(grassLight, smoothstep(0.55, 0.3, macro) * 0.7);
    c.lerp(grassWarm, smoothstep(0.62, 0.8, micro) * 0.5);
    // v10: แต้มหญ้าอ่อน/เข้มเป็นหย่อม ๆ ขนาดกลาง ลานหญ้ากว้างจึงไม่เป็นสีเรียบเดียว
    const patch = fbm(x * 0.045 - 13, z * 0.045 + 7, 2);
    c.lerp(grassLight, smoothstep(0.52, 0.72, patch) * 0.4).lerp(grassDeep, smoothstep(0.42, 0.25, patch) * 0.3);
    c.multiplyScalar(0.94 + micro * 0.12);
    // ภายในโซน: สีพื้นตามผังเดิม (ลานอาคาร ถนน ทางเดิน คลอง)
    const { zone, w } = zoneWeightAt(x, z);
    if (zone && w > 0.35) {
      const lx = x - zone.offset.x, lz = z - zone.offset.z;
      const pf = padFactor(lx, lz);
      if (pf > 0.3) c.lerp(lawn, 0.35 * pf * w);
      const { dRoad, dTrail } = legacyPathDist(lx, lz);
      if (dRoad < 6.5) L(dirt, (1 - smoothstep(3.6, 6.5, dRoad)) * 0.5 * w);
      if (dTrail < 2.8) L(dirt, (1 - smoothstep(1.2, 2.8, dTrail)) * 0.5 * w);
      if (lx < 14) {
        const dr = distToPolyline(lx, lz, RIVER_PATH);
        if (dr < RIVER_HALF_WIDTH + 3.5) L(sand, 1 - smoothstep(RIVER_HALF_WIDTH + 1.5, RIVER_HALF_WIDTH + 3.5, dr));
      }
      if (Math.abs(lz) < CANAL.halfWidth + 2 && lx > -1 && lx < SUMP.x1 + 1) { c.copy(sand); gw = 0; }
    }
    // ทางเดินเชื่อมโซน
    for (const p of NAV_POLYLINES) {
      const bb = p.box;
      if (x < bb.x0 || x > bb.x1 || z < bb.z0 || z > bb.z1) continue;
      const d = distToPolyline(x, z, p.pts);
      if (d < p.def.width + 1.2) L(dirt, (1 - smoothstep(p.def.width * 0.4, p.def.width + 1.2, d)) * 0.45);
    }
    // ริมแม่น้ำ
    const r = worldRiverDistance(x, z);
    if (r.d < r.hw + 3.5) L(sand, 1 - smoothstep(r.hw + 1.5, r.hw + 3.5, r.d));
    if (h < -0.8) { c.copy(mud); gw = 0; }
    // ชายหาดและพื้นทะเล
    const s = islandShape(x, z);
    if (s > 0.7 && h < 1.2) L(sand, smoothstep(0.7, 0.86, s) * (1 - smoothstep(0.6, 1.2, h)));
    if (h < SEA_LEVEL - 0.2 && s > 0.8) { c.copy(seabed).multiplyScalar(0.9 + micro * 0.15); gw = 0; }
    // ภูเขา: เนินหญ้าเข้ม → หิน → ยอดหิมะ
    if (h > 3) c.lerp(slope, smoothstep(3, 7, h));
    if (h > 9) L(rock, smoothstep(9, 16, h) * (0.6 + 0.4 * micro));
    if (h > 14) L(rockDark, smoothstep(14, 24, h) * fbm(x * 0.2, z * 0.2, 2));
    if (h > 24) L(snow, smoothstep(24, 28, h));
    grassW[i] = gw;
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('grassW', new THREE.BufferAttribute(grassW, 1));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  applyGrassTexture(m);
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
