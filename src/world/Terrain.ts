import * as THREE from 'three';
import { RIVER_PATH, RIVER_HALF_WIDTH, CANAL, SUMP, WORLD_BOUNDS, ROAD_PATH, TRAIL_PATHS } from '../config/worldLayout';
import { distToPolyline, fbm, smoothstep, lerp } from '../core/math';

/** พื้นที่ที่ต้องการให้เรียบ (ฐานอาคาร) */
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
    const d = Math.hypot(dx, dz);
    f = Math.max(f, 1 - smoothstep(0, 4, d));
  }
  return f;
}

/** ความสูงของพื้น ณ ตำแหน่ง (x, z) */
export function terrainHeight(x: number, z: number): number {
  // เนินเล็ก ๆ ในพื้นที่เล่น
  let h = (fbm(x * 0.035 + 10, z * 0.035 + 3) - 0.5) * 1.6;
  // เนินลูกคลื่นเล็ก ๆ ให้พื้นไม่แบนเรียบ
  h += (fbm(x * 0.11 + 4, z * 0.11 - 7, 2) - 0.5) * 0.55;
  h *= 1 - padFactor(x, z);

  // ภูเขานอกขอบเขต
  const b = WORLD_BOUNDS;
  const o = Math.max(b.minX - 2 - x, x - b.maxX - 2, b.minZ - 2 - z, z - b.maxZ - 2, 0);
  if (o > 0) h += 30 * (1 - Math.exp(-o / 16)) * (0.55 + 0.9 * fbm(x * 0.045, z * 0.045, 4));

  // แอ่งอ่างเก็บน้ำหลังเขื่อน
  const ex = (x - RESERVOIR.cx) / RESERVOIR.rx, ez = (z - RESERVOIR.cz) / RESERVOIR.rz;
  const e = Math.sqrt(ex * ex + ez * ez);
  if (e < 1.25 && z < -60) h = lerp(1, h, smoothstep(0.85, 1.25, e));

  // ร่องแม่น้ำ
  const dr = distToPolyline(x, z, RIVER_PATH);
  if (dr < RIVER_HALF_WIDTH + 4) h = lerp(-2.4, h, smoothstep(RIVER_HALF_WIDTH - 2, RIVER_HALF_WIDTH + 4, dr));

  // คลองส่งน้ำและบ่อสูบ (ขอบตั้งตรง ปิดด้วยผนังคอนกรีต)
  if (x > CANAL.x0 - 1 && x < CANAL.x1 + 1 && Math.abs(z) < CANAL.halfWidth + 0.6) h = -2.4;
  if (x > SUMP.x0 - 1 && x < SUMP.x1 + 0.6 && z > SUMP.z0 - 0.6 && z < SUMP.z1 + 0.6) h = -2.8;
  return h;
}

/** สร้าง mesh พื้นพร้อมสีตามความสูง/ความชัน */
export function buildTerrainMesh(segFactor: number): THREE.Mesh {
  const W = 760, D = 300;
  const segX = Math.round(380 * segFactor), segZ = Math.round(150 * segFactor);
  const g = new THREE.PlaneGeometry(W, D, segX, segZ);
  g.rotateX(-Math.PI / 2);
  g.translate(175, 0, -20);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  // V2: โทนหญ้าธรรมชาติ (Natural Green #88B96D, Forest Green #426E51) ไม่เขียวสะท้อนแสงเกินไป
  const grassLight = new THREE.Color('#9cc47a'), grassMid = new THREE.Color('#84b56a'), grassDeep = new THREE.Color('#5d8d58'), grassWarm = new THREE.Color('#b6c27c');
  const sand = new THREE.Color('#eadbb6'), dirt = new THREE.Color('#c8ae84'), lawn = new THREE.Color('#8fbf70');
  const rock = new THREE.Color('#9c9d90'), rockDark = new THREE.Color('#7d8479'), mud = new THREE.Color('#9a8466'), slope = new THREE.Color('#567f55');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    // หญ้า: ไล่เฉดตามพื้นที่ (macro) + จุดสีเล็ก (micro) ไม่ให้ดูเป็นสีเดียวทั้งผืน
    const macro = fbm(x * 0.012 + 50, z * 0.012 - 20, 3);
    const micro = fbm(x * 0.09, z * 0.09, 2);
    c.copy(grassMid).lerp(grassDeep, smoothstep(0.45, 0.75, macro)).lerp(grassLight, smoothstep(0.55, 0.3, macro) * 0.7);
    c.lerp(grassWarm, smoothstep(0.62, 0.8, micro) * 0.45);
    c.multiplyScalar(0.94 + micro * 0.12);
    const pf = padFactor(x, z);
    if (pf > 0.3) c.lerp(lawn, 0.35 * pf);
    // ขอบถนน/ทางเดิน: ดินและหญ้าที่ถูกเหยียบ
    const dRoad = distToPolyline(x, z, ROAD_PATH);
    if (dRoad < 6.5) c.lerp(dirt, (1 - smoothstep(3.6, 6.5, dRoad)) * 0.55);
    let dTrail = 99;
    for (const t of TRAIL_PATHS) dTrail = Math.min(dTrail, distToPolyline(x, z, t));
    if (dTrail < 2.8) c.lerp(dirt, (1 - smoothstep(1.2, 2.8, dTrail)) * 0.5);
    const dr = distToPolyline(x, z, RIVER_PATH);
    if (dr < RIVER_HALF_WIDTH + 3.5) c.lerp(sand, 1 - smoothstep(RIVER_HALF_WIDTH + 1.5, RIVER_HALF_WIDTH + 3.5, dr));
    if (Math.abs(z) < CANAL.halfWidth + 2 && x > -1 && x < SUMP.x1 + 1) c.copy(sand);
    if (h < -0.8) c.copy(mud);
    // ภูเขา: เนินหญ้าเข้ม → หิน
    if (h > 3) c.lerp(slope, smoothstep(3, 7, h));
    if (h > 9) c.lerp(rock, smoothstep(9, 16, h) * (0.6 + 0.4 * micro)).lerp(rockDark, smoothstep(14, 24, h) * fbm(x * 0.2, z * 0.2, 2));
    if (h > 24) c.lerp(new THREE.Color('#e9eee8'), smoothstep(24, 28, h));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
