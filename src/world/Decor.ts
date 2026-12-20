import * as THREE from 'three';
import { ROAD_PATH, RIVER_PATH, RIVER_HALF_WIDTH, CANAL, SUMP, CHECKPOINTS, type Rect } from '../config/worldLayout';
import { distToPolyline, mulberry32 } from '../core/math';
import { terrainHeight } from './Terrain';
import { type TreeSpot } from './Foliage';
import { meshyForest } from './MeshyForest';
import { StaticBuilder } from './StaticBuilder';
import { placeModels, type ModelPlacement } from './MeshyModels';
import type { ZoneContext } from '../zones/ZoneContext';

/**
 * ของตกแต่งและชีวิตชีวาของฉาก
 * - ขอบถนน ถังขยะแยกประเภท กระถางดอกไม้ พุ่มไม้ริมทาง
 * - หอถังเก็บน้ำ (จุดสังเกต) พร้อมโลโก้หยดน้ำ
 * - นกบินเป็นฝูง ผีเสื้อ ธงโบกสะบัด
 * ทุกชิ้นตรวจ collider เดิมก่อนวาง จึงไม่บังทางเดินหรือจุดภารกิจ
 */

const inRect = (x: number, z: number, r: Rect, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
function nearWater(x: number, z: number, m: number) {
  if (distToPolyline(x, z, RIVER_PATH) < RIVER_HALF_WIDTH + m) return true;
  return x > CANAL.x0 - 2 && x < SUMP.x1 + 2 && Math.abs(z) < CANAL.halfWidth + m + 2;
}
/** มีจุดโต้ตอบ (ภารกิจ ป้าย NPC) อยู่ใกล้หรือไม่ */
const nearInteract = (ctx: ZoneContext, x: number, z: number, r: number) =>
  ctx.inter.near(x, z, r) || CHECKPOINTS.some((c) => Math.hypot(c.x - x, c.z - z) < r + 2.5);
/** วางของได้หรือไม่: ไม่ชนของเดิม ไม่ใกล้น้ำ ไม่ใกล้จุดโต้ตอบ */
function free(ctx: ZoneContext, x: number, z: number, r: number, avoid: Rect[] = []) {
  if (nearWater(x, z, 2)) return false;
  if (avoid.some((a) => inRect(x, z, a, 1))) return false;
  if (nearInteract(ctx, x, z, 3.5)) return false;
  const y = terrainHeight(x, z);
  return !ctx.col.collides(x, z, y, 2, r + 0.6);
}

/** ขอบถนน + ของตกแต่งริมถนน ช่วง x0..x1 */
export function decorateRoadside(ctx: ZoneContext, sb: StaticBuilder, x0: number, x1: number, seed: number, avoid: Rect[] = [], density = 1) {
  const rng = mulberry32(seed);
  const bushes: TreeSpot[] = [];
  const binSets: { x: number; y: number; z: number; ry: number }[] = [];
  const potBushes: ModelPlacement[] = [], potL = new StaticBuilder();
  const h = terrainHeight;
  // ขอบถนนสีขาวเทา (เตี้ย ไม่ขวางทาง)
  for (let i = 0; i < ROAD_PATH.length - 1; i++) {
    const [ax, az] = ROAD_PATH[i], [bx, bz] = ROAD_PATH[i + 1];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (mx < x0 || mx > x1) continue;
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    const ang = Math.atan2(bx - ax, bz - az);
    for (const s of [-1, 1]) {
      const cx = mx + nx * s * 3.65, cz = mz + nz * s * 3.65;
      if (nearWater(cx, cz, 0.5) || avoid.some((a) => inRect(cx, cz, a))) continue;
      sb.rbox(0.28, 0.16, len + 0.05, '#e4e9ec', cx, h(cx, cz) - 0.03, cz, ang, 0.06);
    }
  }
  // ของตกแต่งริมถนนทุก ๆ ~14 m สลับข้าง
  let dist = 0;
  for (let i = 0; i < ROAD_PATH.length - 1; i++) {
    const [ax, az] = ROAD_PATH[i], [bx, bz] = ROAD_PATH[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let t = 0; t < len; t += 2) {
      dist += 2;
      const px = ax + (bx - ax) * (t / len), pz = az + (bz - az) * (t / len);
      if (px < x0 || px > x1) continue;
      // พุ่มไม้และดอกไม้ริมทาง (ไม่มี collider)
      if (rng() < 0.32 * density) {
        const s = rng() < 0.5 ? -1 : 1, off = 5.2 + rng() * 3;
        const x = px + nx * s * off, z = pz + nz * s * off;
        if (!nearWater(x, z, 2) && !avoid.some((a) => inRect(x, z, a, 0.5)) && !nearInteract(ctx, x, z, 2.5) && !ctx.col.collides(x, z, h(x, z), 2, 0.8))
          bushes.push({ x, y: h(x, z) - 0.05, z, s: 0.6 + rng() * 0.5, type: 2, rot: rng() * 6 });
      }
      if (dist % 14 !== 0) continue;
      const s = Math.floor(dist / 14) % 2 ? 1 : -1;
      const x = px + nx * s * 4.6, z = pz + nz * s * 4.6;
      if (!free(ctx, x, z, 0.5, avoid)) continue;
      const y = h(x, z);
      const kind = Math.floor(dist / 14) % 3;
      if (kind === 0) binSets.push({ x, y, z, ry: Math.atan2(nx * s, nz * s) + Math.PI });
      else planter(sb, potL, potBushes, x, y, z, rng);
      ctx.col.addCyl(x, z, kind === 0 ? 0.75 : 0.6, y - 1, y + 1.1);
    }
  }
  if (bushes.length) ctx.scene.add(meshyForest(bushes));
  if (binSets.length) placeBins(ctx.scene, binSets);
  if (potBushes.length) {
    const g = new THREE.Group();
    g.name = 'roadside_planter_bushes';
    ctx.scene.add(g);
    void placeModels(g, 'round_bush', potBushes).then((m) => { if (m) return; const mesh = potL.build('roadside_planter_bushes_legacy'); if (mesh) g.add(mesh); });
  }
}

/** ถังขยะรีไซเคิล (โมเดล Meshy) ชุดละ 3 ใบเรียงแถว หันหน้าเข้าทางเดิน ถ้าโหลดไม่ได้ใช้ถัง 3 สีแบบเดิม */
function placeBins(parent: THREE.Object3D, sets: { x: number; y: number; z: number; ry: number }[]) {
  const list: ModelPlacement[] = [];
  for (const b of sets) {
    const c = Math.cos(b.ry), s = Math.sin(b.ry);
    for (let i = -1; i <= 1; i++) list.push({ x: b.x + c * i * 0.55, y: b.y, z: b.z - s * i * 0.55, ry: b.ry, s: 0.5 });
  }
  const g = new THREE.Group();
  g.name = 'roadside_bins';
  parent.add(g);
  void placeModels(g, 'recycle_bin', list).then((m) => {
    if (m) return;
    const sb = new StaticBuilder();
    for (const b of sets) recyclingBins(sb, b.x, b.y, b.z, b.ry);
    const mesh = sb.build('roadside_bins_legacy');
    if (mesh) g.add(mesh);
  });
}

/** ถังขยะแยกประเภท 3 สี */
function recyclingBins(sb: StaticBuilder, x: number, y: number, z: number, ry: number) {
  const c = Math.cos(ry), s = Math.sin(ry);
  ['#2e7d32', '#1e88e5', '#fbc02d'].forEach((col, i) => {
    const k = (i - 1) * 0.5;
    const bx = x + c * k, bz = z - s * k;
    sb.rbox(0.44, 0.85, 0.44, col, bx, y, bz, ry, 0.08);
    sb.rbox(0.5, 0.1, 0.5, '#' + new THREE.Color(col).multiplyScalar(0.8).getHexString(), bx, y + 0.85, bz, ry, 0.04);
    sb.sphere(0.06, '#ffffff', bx + s * 0.23, y + 0.55, bz + c * 0.23, 1, 1, 0.4);
  });
}

/** กระถางต้นไม้กลม + พุ่มไม้ Meshy (Compact Stylized Forest Bush) ถ้าโหลดไม่ได้ใช้พุ่มทรงกลมมีดอกไม้เดิม (legacy) */
function planter(sb: StaticBuilder, legacy: StaticBuilder, bushes: ModelPlacement[], x: number, y: number, z: number, rng: () => number) {
  sb.cylR(0.55, 0.55, '#c9b8a2', x, y + 0.27, z, 0, 0, 0, 16);
  sb.cylR(0.6, 0.1, '#b5a48e', x, y + 0.55, z, 0, 0, 0, 16);
  sb.cylR(0.5, 0.02, '#6d4c41', x, y + 0.6, z, 0, 0, 0, 16);
  bushes.push({ x, y: y + 0.56, z, ry: x * 1.3 + z, s: 1.05 });
  legacy.sphere(0.5, '#4f9e45', x, y + 0.72, z, 1, 0.6, 1);
  const pal = ['#ff80ab', '#ffeb3b', '#ffffff', '#ff8a65', '#b388ff'];
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2, r = rng() * 0.38;
    legacy.sphere(0.08, pal[i % pal.length], x + Math.cos(a) * r, y + 0.9 + rng() * 0.08, z + Math.sin(a) * r);
  }
}

let logoTex: THREE.CanvasTexture | null = null;
function towerLogo() {
  if (logoTex) return logoTex;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#1e73d8';
  c.beginPath();
  c.moveTo(128, 24);
  c.bezierCurveTo(165, 80, 190, 110, 190, 140);
  c.arc(128, 140, 62, 0, Math.PI, false);
  c.bezierCurveTo(66, 110, 91, 80, 128, 24);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.8)';
  c.beginPath(); c.ellipse(104, 148, 12, 22, -0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1e5fbf';
  c.font = 'bold 50px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('MWA', 128, 246);
  logoTex = new THREE.CanvasTexture(cv);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  return logoTex;
}

/** หอถังเก็บน้ำ (จุดสังเกต): ขาเสา 4 ต้น ค้ำยัน ถังทรงมน บันได และโลโก้หยดน้ำ */
export function waterTower(ctx: ZoneContext, sb: StaticBuilder, x: number, z: number, ry = 0, height = 11) {
  const y = terrainHeight(x, z);
  const legR = 2.2;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2 + ry;
    const lx = x + Math.cos(a) * legR, lz = z + Math.sin(a) * legR;
    sb.cylR(0.22, height + 0.6, '#dfe6ea', lx, y + height / 2, lz, 0, 0, 0, 10);
    sb.cylR(0.42, 0.5, '#b8c2c8', lx, y + 0.2, lz, 0, 0, 0, 10);
  }
  // คานค้ำยัน 2 ชั้น
  for (const hy of [height * 0.35, height * 0.7]) {
    for (let i = 0; i < 4; i++) {
      const a0 = Math.PI / 4 + (i * Math.PI) / 2 + ry, a1 = a0 + Math.PI / 2;
      const ax = x + Math.cos(a0) * legR, az = z + Math.sin(a0) * legR, bx = x + Math.cos(a1) * legR, bz = z + Math.sin(a1) * legR;
      const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az);
      sb.cylR(0.09, len, '#cfd8dc', (ax + bx) / 2, y + hy, (az + bz) / 2, 0, ang + Math.PI / 2, Math.PI / 2, 10);
    }
  }
  // ท่อน้ำขึ้นถัง (สีฟ้า)
  sb.cylR(0.28, height, '#3d8fd6', x, y + height / 2, z, 0, 0, 0, 16);
  // ถัง
  const ty = y + height;
  sb.cylR(3.3, 0.35, '#b8c2c8', x, ty + 0.1, z, 0, 0, 0, 16);
  sb.cylR(3.0, 3.4, '#f2f6f9', x, ty + 1.9, z, 0, 0, 0, 16);
  sb.cylR(3.06, 0.25, '#3d8fd6', x, ty + 1.0, z, 0, 0, 0, 16);
  sb.cylR(3.06, 0.25, '#3d8fd6', x, ty + 3.2, z, 0, 0, 0, 16);
  sb.sphere(3.0, '#e6edf2', x, ty + 3.6, z, 1, 0.38, 1);
  sb.sphere(0.35, '#3d8fd6', x, ty + 4.75, z);
  // ราวทางเดินรอบถัง
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    sb.cylR(0.05, 1.0, '#90a4ae', x + Math.cos(a) * 3.55, ty + 0.75, z + Math.sin(a) * 3.55, 0, 0, 0, 10);
  }
  const ring = new THREE.TorusGeometry(3.55, 0.05, 6, 32);
  sb.add(ring, '#90a4ae', x, ty + 1.25, z, Math.PI / 2, 0, 0);
  sb.cylR(3.7, 0.12, '#a9b6bd', x, ty + 0.25, z, 0, 0, 0, 16);
  // บันไดลิง
  const lx = x + Math.cos(ry + Math.PI / 4) * (legR + 0.1), lz = z + Math.sin(ry + Math.PI / 4) * (legR + 0.1);
  for (const k of [-0.25, 0.25]) sb.cylR(0.04, height, '#90a4ae', lx + k * Math.sin(ry), y + height / 2, lz - k * Math.cos(ry), 0, 0, 0, 10);
  // โลโก้หยดน้ำ 2 ด้าน
  const logoMat = new THREE.MeshStandardMaterial({ map: towerLogo(), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [0, Math.PI]) {
    const g = new THREE.CylinderGeometry(3.02, 3.02, 2.0, 16, 1, true, s + ry - 0.45 + Math.PI / 2, 0.9);
    const m = new THREE.Mesh(g, logoMat);
    m.position.set(x, ty + 2.1, z);
    ctx.scene.add(m);
  }
  ctx.col.addCyl(x, z, legR + 0.5, y - 1, ty + 5);
}

/** ธงที่โบกสะบัดจริง (ขยับจุดยอดทุกเฟรม) */
export function wavingFlag(ctx: ZoneContext, x: number, y: number, z: number, color = '#29b6f6', w = 1.8, h = 1.1) {
  const g = new THREE.PlaneGeometry(w, h, 12, 6);
  g.translate(w / 2, 0, 0);
  const base = Float32Array.from(g.getAttribute('position').array as Float32Array);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8 }));
  m.position.set(x, y, z);
  m.castShadow = true;
  ctx.scene.add(m);
  const p = g.getAttribute('position');
  ctx.animators.push((_, t) => {
    for (let i = 0; i < p.count; i++) {
      const bx = base[i * 3];
      const k = bx / w;
      p.setZ(i, Math.sin(bx * 2.6 - t * 5) * 0.16 * k + Math.sin(bx * 5 - t * 7.3) * 0.04 * k);
      p.setY(i, base[i * 3 + 1] - k * k * 0.08);
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  });
  return m;
}

/** ฝูงนกบินวนบนท้องฟ้า */
export function createBirds(ctx: ZoneContext, cx: number, cz: number, n = 10, seed = 5) {
  const wing = new THREE.BufferGeometry();
  // ลำตัว + ปีก 2 ข้าง (สามเหลี่ยม)
  wing.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.25, -0.9, 0.1, -0.05, 0, 0, -0.2,
    0, 0, 0.25, 0, 0, -0.2, 0.9, 0.1, -0.05,
  ], 3));
  wing.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#33424d', side: THREE.DoubleSide }), n);
  mesh.frustumCulled = false;
  ctx.scene.add(mesh);
  const rng = mulberry32(seed);
  const birds = Array.from({ length: n }, () => ({ r: 14 + rng() * 26, a: rng() * Math.PI * 2, y: 22 + rng() * 10, v: 0.18 + rng() * 0.12, ph: rng() * 6 }));
  const d = new THREE.Object3D();
  ctx.animators.push((dt, t) => {
    birds.forEach((b, i) => {
      b.a += b.v * dt;
      const x = cx + Math.cos(b.a) * b.r, z = cz + Math.sin(b.a) * b.r * 0.7;
      d.position.set(x, b.y + Math.sin(t * 0.7 + b.ph) * 1.5, z);
      d.rotation.set(0, -b.a, 0);
      const flap = Math.sin(t * 9 + b.ph);
      d.scale.set(1.3, 1 + flap * 3, 1.3);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}

/** ผีเสื้อบินวนใกล้ดอกไม้ */
export function createButterflies(ctx: ZoneContext, anchors: [number, number][], seed = 9) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.06, -0.16, 0, 0.1, -0.12, 0, -0.08,
    0, 0, 0.06, 0.12, 0, -0.08, 0.16, 0, 0.1,
  ], 3));
  g.computeVertexNormals();
  const n = anchors.length * 3;
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
  mesh.frustumCulled = false;
  const rng = mulberry32(seed);
  const pal = ['#ffb300', '#ff80ab', '#ffffff', '#4fc3f7', '#ff7043'];
  const col = new THREE.Color();
  const bs = Array.from({ length: n }, (_, i) => {
    const [ax, az] = anchors[Math.floor(i / 3)];
    mesh.setColorAt(i, col.set(pal[Math.floor(rng() * pal.length)]));
    return { ax, az, ay: terrainHeight(ax, az), ph: rng() * 10, r: 1 + rng() * 2.5, v: 0.4 + rng() * 0.5 };
  });
  ctx.scene.add(mesh);
  const d = new THREE.Object3D();
  ctx.animators.push((_, t) => {
    bs.forEach((b, i) => {
      const a = t * b.v + b.ph;
      const x = b.ax + Math.cos(a) * b.r + Math.sin(a * 2.3) * 0.5, z = b.az + Math.sin(a * 1.3) * b.r;
      d.position.set(x, b.ay + 0.7 + Math.abs(Math.sin(a * 3.1)) * 0.6, z);
      d.rotation.set(0, -a, 0);
      const f = Math.sin(t * 22 + b.ph);
      d.scale.set(0.25 + 0.75 * Math.abs(f), 1, 1);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}
