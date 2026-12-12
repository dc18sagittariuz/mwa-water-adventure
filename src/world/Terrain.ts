import * as THREE from 'three';
import { RIVER_PATH, RIVER_HALF_WIDTH, CANAL, SUMP, WORLD_BOUNDS } from '../config/worldLayout';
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
  { x0: 123, x1: 234, z0: -34, z1: 52 }, // โรงงานผลิตน้ำ (Zone C)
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
  const W = 500, D = 300;
  const segX = Math.round(250 * segFactor), segZ = Math.round(150 * segFactor);
  const g = new THREE.PlaneGeometry(W, D, segX, segZ);
  g.rotateX(-Math.PI / 2);
  g.translate(57, 0, -20);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const grassA = new THREE.Color('#79c257'), grassB = new THREE.Color('#5fae4a'), sand = new THREE.Color('#e3cf95');
  const rock = new THREE.Color('#8f9b8a'), rockDark = new THREE.Color('#6f7d74'), mud = new THREE.Color('#9c8460');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const n = fbm(x * 0.08, z * 0.08, 2);
    c.copy(grassA).lerp(grassB, n);
    const dr = distToPolyline(x, z, RIVER_PATH);
    if (dr < RIVER_HALF_WIDTH + 2.5 || (Math.abs(z) < CANAL.halfWidth + 2 && x > -1 && x < SUMP.x1 + 1)) c.copy(sand);
    if (h < -0.8) c.copy(mud);
    if (h > 5) c.copy(rock).lerp(rockDark, fbm(x * 0.2, z * 0.2, 2));
    if (h > 22) c.set('#dfe8e4');
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
