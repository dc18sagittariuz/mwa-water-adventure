import { meshyForest, meshyForestLOD } from '../world/MeshyForest';
import * as THREE from 'three';
import { anisoLevel } from '../world/detail';
import { ROAD_PATH, TRAIL_PATHS, RIVER_PATH, RIVER_HALF_WIDTH, BRIDGES, CANAL, SUMP, type V2 } from '../config/worldLayout';
import { GRAPHICS_PRESETS } from '../config/settings';
import { buildTerrainMesh, terrainHeight, terrainMeshHeight, worldHeight, worldRiverDistance, worldReserved, zoneWeightAt, islandShape } from '../world/Terrain';
import { buildRibbon } from '../world/geometry';
import { createRocks, createReeds, createSign, type TreeSpot } from '../world/Props';
import { StaticBuilder } from '../world/StaticBuilder';
import { createWaterMaterial } from '../world/WaterShader';
import { distToPolyline, mulberry32, smoothstep } from '../core/math';
import { SEA_LEVEL, TERRAIN_BOUNDS, zoneDef, type ZoneId } from '../world/config/worldLayout';
import { WORLD_RIVERS, WATERFALLS, PIPELINES, FALL_MODEL_ASPECT } from '../world/config/waterNetwork';
import { NAV_POLYLINES, HUB, type WorldBridge } from '../world/config/navigationPaths';
import type { ZoneContext } from './ZoneContext';
import { buildWildAreas, nearWildSite } from './WildAreas';
import { placeMeshyProp, measureDeck } from '../world/MeshyProps';
import { buildMeshyDecor } from '../world/MeshyDecor';
import { assetUrl } from '../assets/GLBAssets';
import { placeModels } from '../world/MeshyModels';

function roadTexture(dirt: boolean) {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const c = cv.getContext('2d')!;
  // V3: ถนนในโซนเป็นทางเดินปูหินโทนอุ่น (ไม่มีเส้นจราจร) ทางเดินเชื่อมโซนเป็นทางดิน
  c.fillStyle = dirt ? '#d2b48c' : '#cdbfa6';
  c.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 120; i++) {
    c.fillStyle = dirt ? (i % 2 ? '#c4a57a' : '#dcc39b') : (i % 2 ? '#bfae92' : '#d9ccb5');
    c.fillRect((i * 37) % 64, (i * 61) % 128, 2, 2);
  }
  if (!dirt) {
    c.strokeStyle = 'rgba(140,120,95,0.45)'; c.lineWidth = 1.5;
    for (let y = 0; y < 128; y += 16) { c.beginPath(); c.moveTo(6, y); c.lineTo(58, y); c.stroke(); }
    for (let y = 0; y < 128; y += 32) for (const x of [20, 42]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 16); c.stroke(); c.beginPath(); c.moveTo(x - 11, y + 16); c.lineTo(x - 11, y + 32); c.stroke(); }
    c.fillStyle = '#a99677';
    c.fillRect(0, 0, 4, 128); c.fillRect(60, 0, 4, 128);
  } else {
    c.fillStyle = '#b89a70';
    c.fillRect(0, 0, 5, 128); c.fillRect(59, 0, 5, 128);
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let roadMat: THREE.MeshStandardMaterial | null = null;
let dirtMat: THREE.MeshStandardMaterial | null = null;
const mats = () => {
  roadMat ??= new THREE.MeshStandardMaterial({ map: roadTexture(false), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 });
  dirtMat ??= new THREE.MeshStandardMaterial({ map: roadTexture(true), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
  return { roadMat, dirtMat };
};
/**
 * ทางหิน: texture มองจากด้านบนที่ bake จากโมเดล Meshy "Cobblestone Pathway" (2.2 m ต่อแผ่น)
 * ใช้กับทางเดินหลักเชื่อมโซนและลานทางแยก ถ้าโหลดไม่ได้ใช้ทางดินเดิม
 */
let cobbleMat: THREE.MeshStandardMaterial | null = null;
const cobble = () => {
  if (cobbleMat) return cobbleMat;
  // ทางหินอยู่เหนือทางดินเสมอตรงจุดที่ทางเดินมาบรรจบกัน (ไม่ให้ z-fighting)
  const m = new THREE.MeshStandardMaterial({ map: mats().dirtMat.map, color: '#ffffff', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  // เฟส 2: ทางหินวาดมือ (Nano Banana 3) ก้อนหินเล็กกว่าภาพเดิม จึงขยาย 2.5 เท่า (repeat 0.4) ปูแบบกลับด้านสลับไม่มีรอยต่อ
  new THREE.TextureLoader().load(assetUrl('assets/environment/painted/cobble_painted.jpg'), (t) => {
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(0.4, 0.4);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisoLevel();
    m.map = t; m.needsUpdate = true;
  });
  cobbleMat = m;
  return m;
};

/* =====================================================================
 * สะพานในโลก: คำนวณจากจุดที่ทางเดินตัดแม่น้ำ
 * ===================================================================== */
function segIntersect(a: V2, b: V2, c: V2, d: V2): number | null {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

export const WORLD_BRIDGES: WorldBridge[] = (() => {
  const out: WorldBridge[] = [];
  for (const p of NAV_POLYLINES) for (const r of WORLD_RIVERS) {
    for (let i = 0; i < p.pts.length - 1; i++) for (let j = 0; j < r.path.length - 1; j++) {
      const t = segIntersect(p.pts[i], p.pts[i + 1], r.path[j], r.path[j + 1]);
      if (t === null) continue;
      const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1];
      const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const dx = (bx - ax) / l, dz = (bz - az) / l;
      // ความยาวสะพาน: ปลายทั้งสองต้องพ้นตลิ่งที่ลาดลงน้ำ (ทางเดินตัดแม่น้ำแนวเฉียงต้องใช้สะพานยาวขึ้น)
      const [rax, raz] = r.path[j], [rbx, rbz] = r.path[j + 1];
      const rl = Math.hypot(rbx - rax, rbz - raz) || 1;
      const sinA = Math.max(0.35, Math.abs(dx * (rbz - raz) / rl - dz * (rbx - rax) / rl));
      const half = (r.halfWidth + 6) / sinA;
      out.push({ id: `bridge_${p.def.id}_${r.id}`, ax: cx - dx * half, az: cz - dz * half, bx: cx + dx * half, bz: cz + dz * half, halfWidth: p.def.width / 2 + 0.3, deck: 0, deckA: 0, deckB: 0, style: p.def.kind === 'main' ? 'stone' : 'wood' });
    }
  }
  for (const b of out) { b.deckA = Math.max(worldHeightNoBridge(b.ax, b.az), 0) + 0.12; b.deckB = Math.max(worldHeightNoBridge(b.bx, b.bz), 0) + 0.12; b.deck = Math.max(b.deckA, b.deckB); }
  return out;
})();
function worldHeightNoBridge(x: number, z: number) { return worldHeight(x, z); }

/** ตำแหน่งบนสะพาน: s = 0..1 ตามความยาว, c = ระยะจากแนวกลาง */
function bridgeLocal(b: WorldBridge, x: number, z: number) {
  const L = Math.hypot(b.bx - b.ax, b.bz - b.az), dx = (b.bx - b.ax) / L, dz = (b.bz - b.az) / L;
  const px = x - b.ax, pz = z - b.az;
  return { s: (px * dx + pz * dz) / L, c: Math.abs(-px * dz + pz * dx), L };
}
export function onWorldBridge(x: number, z: number, pad = 0) {
  for (const b of WORLD_BRIDGES) { const q = bridgeLocal(b, x, z); if (q.s >= -0.02 && q.s <= 1.02 && q.c <= b.halfWidth + pad) return b; }
  return null;
}
/** ความสูงพื้นสะพาน: ไล่ระดับระหว่างตลิ่งสองฝั่ง + โค้งขึ้นตรงกลาง */
const deckY = (b: WorldBridge, s: number) => { const t = Math.min(1, Math.max(0, s)); return b.deckA + (b.deckB - b.deckA) * t + Math.sin(Math.PI * t) * 0.8; };

/**
 * ความสูงผิวทางเดิน (ใช้วางแถบทางเดิน): บนสะพานอยู่เหนือพื้นสะพานเล็กน้อยไม่ให้แผ่นพื้นโผล่ทะลุ
 * และที่ปลายสะพานมีทางลาดสั้น ๆ ลงไปหาพื้นดิน แทนขั้นสะดุดที่ทางเดินจมใต้แผ่นพื้นแผ่นแรก
 */
function pathSurfaceY(x: number, z: number) {
  const g = Math.max(worldHeight(x, z), terrainMeshHeight(x, z));
  let y = g;
  for (const b of WORLD_BRIDGES) {
    const q = bridgeLocal(b, x, z);
    if (q.c > b.halfWidth + 0.6) continue;
    const over = q.s < 0 ? -q.s * q.L : q.s > 1 ? (q.s - 1) * q.L : 0;
    if (over > 3) continue;
    y = Math.max(y, deckY(b, q.s) + 0.04 - over * 0.12);
  }
  return y;
}

/**
 * ทางเดินที่ข้ามสะพาน: ตัดจุดที่อยู่ในช่วงสะพานออกแล้ววางแนวตรงตามแกนสะพานแทน
 * (สะพานยาวกว่าช่วงเส้นทางที่ตัดแม่น้ำ ปลายสะพานจึงเคยเลยไปยังช่วงที่ทางเดินเลี้ยว ทำให้ขอบทางเดินจมใต้พื้นสะพาน)
 */
function alignToBridges(pts: V2[], pathId: string): V2[] {
  let out = pts.slice();
  for (const b of WORLD_BRIDGES) {
    if (!b.id.startsWith(`bridge_${pathId}_`)) continue;
    const L = Math.hypot(b.bx - b.ax, b.bz - b.az);
    const near = (p: V2) => { const q = bridgeLocal(b, p[0], p[1]); return q.s > -1.5 / L && q.s < 1 + 1.5 / L && q.c < 6; };
    const first = out.findIndex(near);
    if (first < 0) continue;
    let last = first;
    while (last + 1 < out.length && near(out[last + 1])) last++;
    // เรียงปลายสะพานตามทิศของเส้นทาง
    const sFirst = bridgeLocal(b, out[first][0], out[first][1]).s, sLast = bridgeLocal(b, out[last][0], out[last][1]).s;
    const ends: V2[] = sFirst <= sLast ? [[b.ax, b.az], [b.bx, b.bz]] : [[b.bx, b.bz], [b.ax, b.az]];
    // จุดพักทางลาดสั้น ๆ ต่อจากปลายสะพาน ให้แถบทางเดินเลี้ยวบนพื้นดินแทนบนสะพาน
    const ux = (ends[1][0] - ends[0][0]) / L, uz = (ends[1][1] - ends[0][1]) / L;
    const r0: V2 = [ends[0][0] - ux * 1.5, ends[0][1] - uz * 1.5], r1: V2 = [ends[1][0] + ux * 1.5, ends[1][1] + uz * 1.5];
    // ต่อทางลาดกลับเข้าเส้นทางเดิมด้วยโค้งนุ่มนวล: ปลายสะพานมักยื่นเลยจุดที่ทางเดินเลี้ยว
    // ถ้าต่อตรง ๆ แถบทางเดินจะหักมุมย้อนกลับแล้วพับทับตัวเอง (ขอบหยัก หญ้าโผล่ทะลุ)
    const before = joinBridgeEnd(out.slice(0, first).reverse(), r0, [-ux, -uz]).reverse();
    const after = joinBridgeEnd(out.slice(last + 1), r1, [ux, uz]);
    out = [...before, r0, ends[0], ends[1], r1, ...after];
  }
  return out;
}

/**
 * ทางเดินต่อจากปลายทางลาด r (ทิศ u ออกจากสะพาน): ตัดจุดเดิมที่อยู่ใกล้หรือย้อนไปด้านหลังปลายสะพานทิ้ง
 * แล้ววางโค้ง Bezier จาก r ไปจุดแรกที่เหลือ โดยสัมผัสทั้งทิศสะพานและทิศของเส้นทางเดิม
 */
function joinBridgeEnd(rest: V2[], r: V2, u: V2): V2[] {
  const MIN = 9;
  let k = 0;
  while (k < rest.length - 1) {
    const dx = rest[k][0] - r[0], dz = rest[k][1] - r[1];
    if (Math.hypot(dx, dz) >= MIN && dx * u[0] + dz * u[1] > -2) break;
    k++;
  }
  const tail = rest.slice(k);
  if (!tail.length) return tail;
  const q = tail[0], q2 = tail[1] ?? [q[0] + u[0], q[1] + u[1]];
  const d = Math.hypot(q[0] - r[0], q[1] - r[1]);
  const tl = Math.hypot(q2[0] - q[0], q2[1] - q[1]) || 1;
  const h = d * 0.45;
  const c1: V2 = [r[0] + u[0] * h, r[1] + u[1] * h];
  const c2: V2 = [q[0] - ((q2[0] - q[0]) / tl) * h, q[1] - ((q2[1] - q[1]) / tl) * h];
  const n = Math.max(4, Math.ceil(d / 1));
  const curve: V2[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3;
    curve.push([a * r[0] + b * c1[0] + c * c2[0] + e * q[0], a * r[1] + b * c1[1] + c * c2[1] + e * q[1]]);
  }
  return [...curve, ...tail];
}

function buildBridgeMesh(sb: StaticBuilder, b: WorldBridge) {
  const L = Math.hypot(b.bx - b.ax, b.bz - b.az);
  const ry = Math.atan2(b.bx - b.ax, b.bz - b.az);
  const n = Math.ceil(L / 1.2);
  const w = b.halfWidth * 2;
  const deckCol = b.style === 'stone' ? '#d8d2c4' : '#9c7651';
  const railCol = b.style === 'stone' ? '#bdb5a5' : '#7a5636';
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n;
    const x = b.ax + (b.bx - b.ax) * s, z = b.az + (b.bz - b.az) * s;
    const y = deckY(b, s);
    // แผ่นพื้นสะพาน (เอียงเล็กน้อยตามความโค้ง)
    sb.addYXZ(new THREE.BoxGeometry(w, 0.32, L / n + 0.06), deckCol, x, y - 0.16, z, -Math.atan2(deckY(b, s + 0.5 / n) - deckY(b, s - 0.5 / n), L / n), ry, 0);
    for (const side of [-1, 1]) {
      const ox = Math.cos(ry) * side * (b.halfWidth + 0.05), oz = -Math.sin(ry) * side * (b.halfWidth + 0.05);
      if (i % 2 === 0) sb.box(0.22, 1.05, 0.22, railCol, x + ox, y, z + oz, ry);
      sb.add(new THREE.BoxGeometry(0.12, 0.14, L / n + 0.05), railCol, x + ox, y + 1.0, z + oz, 0, ry, 0);
    }
  }
  // ตอม่อ
  for (const s of [0.28, 0.72]) {
    const x = b.ax + (b.bx - b.ax) * s, z = b.az + (b.bz - b.az) * s;
    sb.box(w * 0.8, deckY(b, s) + 2.6, 0.8, b.style === 'stone' ? '#a9a191' : '#6d4c33', x, -2.6, z, ry);
  }
}

/** แผ่นกลมวางตามพื้น (ลานหิน) UV เป็นพิกัดโลก / 2.2 m ให้ลายหินต่อกับทางหิน */
function drapedDisc(cx: number, cz: number, r: number, lift: number, seg = 24, rings = 3) {
  const g = new THREE.RingGeometry(0, r, seg, rings);
  g.rotateX(-Math.PI / 2);
  const pa = g.getAttribute('position') as THREE.BufferAttribute, ua = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const x = cx + pa.getX(i), z = cz + pa.getZ(i);
    pa.setXYZ(i, x, pathSurfaceY(x, z) + lift, z);
    ua.setXY(i, (x - cx) / 2.2, (z - cz) / 2.2);
  }
  g.computeVertexNormals();
  return g;
}

/* =====================================================================
 * ฐานของโลก (พิกัดโลก): ภูมิประเทศเกาะ ทะเล แม่น้ำ ทางเดิน สะพาน ป่า
 * ===================================================================== */
export function buildBaseWorld(ctx: ZoneContext) {
  const { scene, col, water } = ctx;
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const { dirtMat } = mats();
  scene.add(buildTerrainMesh(preset.terrainSeg));
  const sb = new StaticBuilder();

  // ทะเลรอบเกาะ
  {
    const B = TERRAIN_BOUNDS, ext = 520;
    const x0 = B.minX - ext, x1 = B.maxX + ext, z0 = B.minZ - ext, z1 = B.maxZ + ext;
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 120, 100);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, SEA_LEVEL, (z0 + z1) / 2);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const dep = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      dep[i] = Math.max(0, SEA_LEVEL - worldHeight(x, z));
      uv.setXY(i, x * 0.6, z * 0.6);
    }
    g.setAttribute('depth', new THREE.BufferAttribute(dep, 1));
    const sea = new THREE.Mesh(g, createWaterMaterial({ deep: '#1f6fae', shallow: '#5fd0d6', flow: [0.02, 0.05], depthScale: 5, foam: 0.35, wave: 1 }));
    sea.name = 'ocean';
    sea.renderOrder = 1;
    water.group.add(sea);
  }

  // แม่น้ำสายหลักและลำธาร
  for (const r of WORLD_RIVERS) {
    // น้ำดิบ = เขียวอมฟ้า (#56A99A) / น้ำใส = ฟ้าใส (#48B9DF) แยกกันชัดเจน + ปลาและใบบัวริมตลิ่ง
    const look = r.kind === 'raw' ? { deep: '#2c8282', shallow: '#5db4a2', depthScale: 1.6, fish: 1, lily: 0.8 } : { deep: '#1d86bd', shallow: '#62c6e6', depthScale: 1.4, fish: 1, lily: 0.35 };
    water.addRiver(r.path, (r.halfWidth + 3.5) * 2, r.y, worldHeight, { flow: [0, 0.75], ...look });
    water.addFlowArrows(r.path.slice(1, -1), r.y + 0.05, 12, 2.2, 1.2);
  }
  // น้ำตกซ่อน: โมเดล Meshy "Modular River Waterfall" (หน้าผาหินมีมอส น้ำตก 2 ชั้นลงแอ่ง น้ำไหลออกทาง +Z)
  // ฝังด้านหลังเข้าไปในหน้าผาของภูมิประเทศ แอ่งน้ำด้านหน้าต่อกับต้นลำธารใส ถ้าโหลดไม่ได้ใช้แผ่นน้ำตกแบบเดิม
  for (const f of WATERFALLS) {
    const M = f.model, cx = f.bottom.x + M.dx, cz = f.bottom.z + M.dz, by = f.bottom.y + M.dy;
    void placeModels(scene, 'waterfall', [{ x: cx, y: by, z: cz, ry: 0, s: M.s }], { name: `waterfall_${f.id}` }).then((m) => {
      // หน้าผาชั้นกลางและชั้นบนเป็นหินทึบ (แอ่งน้ำด้านหน้ากันไว้ด้วยตัวกั้นแม่น้ำอยู่แล้ว)
      if (m) { col.addBox(cx - 0.42 * M.s, by - 1, cz - 0.54 * M.s, cx + 0.42 * M.s, by + FALL_MODEL_ASPECT * M.s, cz + 0.12 * M.s); return; }
      water.addFall(f.top.x, f.top.z, f.bottom.z, f.top.y, f.bottom.y + 0.1, f.width);
      const fb = new StaticBuilder();
      fb.box(f.width + 3, 1.2, 3, '#8d8f86', f.top.x, f.top.y - 0.9, f.top.z - 1.5);
      const mesh = fb.build(`waterfall_${f.id}_legacy`);
      if (mesh) scene.add(mesh);
    });
  }

  // ทางเดินเชื่อมโซน
  for (const p of NAV_POLYLINES) {
    // ทางหลักปูหิน (UV: u ข้ามความกว้าง, v = ระยะ/2.2 m) ทางเดินสำรวจเป็นทางดิน
    const main = p.def.kind === 'main';
    // ทางหินอยู่สูงกว่าทางดินเล็กน้อย ตรงทางแยกทางดินจึงมุดใต้ขอบทางหินอย่างเรียบร้อย
    const geo = buildRibbon(alignToBridges(p.pts, p.def.id), p.def.width, pathSurfaceY, main ? 0.09 : 0.06, main ? 2.2 : 4, 0.75, 4);
    if (main) { const uv = geo.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * p.def.width / 2.2); }
    const m = new THREE.Mesh(geo, main ? cobble() : dirtMat);
    m.receiveShadow = true;
    m.name = `nav_${p.def.id}`;
    scene.add(m);
    // ปลายทางหินเป็นลานกลมเล็ก ๆ (ไม่ใช่ขอบตัดเหลี่ยม) ทางแยกกับทางดิน/ถนนในโซนจึงดูต่อกันเรียบร้อย
    if (main) for (const e of [p.pts[0], p.pts[p.pts.length - 1]]) {
      if (Math.hypot(e[0] - HUB[0], e[1] - HUB[1]) < 1) continue; // ทางแยกกลางเกาะมีลานหินใหญ่อยู่แล้ว
      const cap = new THREE.Mesh(drapedDisc(e[0], e[1], p.def.width * 0.62, 0.085), cobble());
      cap.receiveShadow = true;
      cap.name = `nav_${p.def.id}_end`;
      scene.add(cap);
    }
  }

  // ลานหินที่ทางแยกกลางเกาะ
  {
    const pm = new THREE.Mesh(drapedDisc(HUB[0], HUB[1], 7.5, 0.075, 40, 6), cobble());
    pm.receiveShadow = true; pm.name = 'hub_plaza';
    scene.add(pm);
  }

  // สะพาน
  // V3 Phase 3: สะพานหินโค้ง (โมเดล Meshy ของผู้ใช้) แทนสะพานบนทางหลัก C → ทางแยก
  const stoneId = 'bridge_path_c_hub_crystal';
  for (const b of WORLD_BRIDGES) if (b.id !== stoneId) buildBridgeMesh(sb, b);
  const stoneB = WORLD_BRIDGES.find((b) => b.id === stoneId);
  if (stoneB) void placeStoneBridge(ctx, stoneB);
  col.addSurface((x, z) => { const b = onWorldBridge(x, z, 0.1); return b ? deckY(b, bridgeLocal(b, x, z).s) : null; });

  // กั้นไม่ให้เดินลงแม่น้ำและทะเล (ยกเว้นบนสะพาน)
  col.addBlocker((x, z) => {
    const r = worldRiverDistance(x, z);
    const nearRiver = r.d < r.hw + 2;
    if (!nearRiver) {
      if (islandShape(x, z) < 0.78) return false;
      const { w } = zoneWeightAt(x, z);
      if (w > 0.6) return false;
      return worldHeight(x, z) < SEA_LEVEL + 0.35;
    }
    return !onWorldBridge(x, z);
  });

  // ท่อประปาหลัก (ยกสูงบนเสา ผู้เล่นเดินลอดได้)
  // ท่อเป็นเส้นต่อเนื่อง: ทุกช่วงวางจากจุดต่อหนึ่งไปอีกจุดต่อหนึ่ง (เอียงตามระดับพื้น) มีข้อต่อที่ทุกจุด และมีเสารับที่จุดต่อ
  const pipeMat = '#1e88e5';
  const PIPE_CYL = new THREE.CylinderGeometry(0.42, 0.42, 1, 14);
  const FLANGE = new THREE.CylinderGeometry(0.52, 0.52, 1, 14);
  const pipeY = (x: number, z: number) => Math.max(worldHeight(x, z), 0.4) + 3.4;
  for (const pl of PIPELINES) {
    const pts = pl.path;
    // จุดต่อตลอดแนว (แบ่งช่วงยาวไม่เกิน ~6 ม.)
    const nodes: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
      for (let k = 0; k < n; k++) {
        const x = ax + (bx - ax) * (k / n), z = az + (bz - az) * (k / n);
        nodes.push(new THREE.Vector3(x, pipeY(x, z), z));
      }
    }
    const [lx, lz] = pts[pts.length - 1];
    nodes.push(new THREE.Vector3(lx, pipeY(lx, lz), lz));
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      const prev = nodes[Math.max(0, i - 1)], next = nodes[Math.min(nodes.length - 1, i + 1)];
      if (i < nodes.length - 1) sb.addBetween(PIPE_CYL, pipeMat, p, next, 1);
      // ข้อต่อหน้าแปลนตามแนวท่อ (ปิดรอยต่อที่มุมเลี้ยว)
      const dir = new THREE.Vector3().subVectors(next, prev).normalize();
      sb.addBetween(FLANGE, '#1565c0', p.clone().addScaledVector(dir, -0.11), p.clone().addScaledVector(dir, 0.11), 1);
      sb.sphere(0.43, pipeMat, p.x, p.y, p.z);
      // เสารับท่อ: คานขวางตั้งฉากกับแนวท่อ
      const ry = Math.atan2(next.x - prev.x, next.z - prev.z);
      if (!worldReserved(p.x, p.z, 0.4) && worldRiverDistance(p.x, p.z).d > 7) {
        const gy = worldHeight(p.x, p.z);
        sb.box(0.3, p.y - 0.5 - gy, 0.3, '#b0bec5', p.x, gy, p.z, ry);
        sb.box(1.1, 0.18, 0.5, '#90a4ae', p.x, p.y - 0.6, p.z, ry);
        col.addCyl(p.x, p.z, 0.25, gy - 1, p.y);
      }
    }
  }

  // ป้ายทางแยกกลางเกาะ
  const signs: THREE.Object3D[] = [];
  const hy = worldHeight(HUB[0] + 4, HUB[1] + 3);
  signs.push(createSign(sb, 'ทางแยกกลางเกาะ', '↑ D ห้องปฏิบัติการ • ↗ F ชุมชน • ↘ E ระบบจ่ายน้ำ • ← C โรงงาน', HUB[0] + 4, hy, HUB[1] + 3, -0.6, { bg: '#0d47a1', w: 4.6, h: 1.4 }));
  col.addCyl(HUB[0] + 4, HUB[1] + 3, 1.2, hy - 1, hy + 3);

  // หินริมตลิ่งและกอกกริมแม่น้ำในโลก
  const rng = mulberry32(77);
  const rocks: { x: number; y: number; z: number; s: number; rot: number }[] = [];
  const reeds: { x: number; y: number; z: number; s: number }[] = [];
  for (const r of WORLD_RIVERS) {
    const P = r.path;
    for (let i = 0; i < 70; i++) {
      const seg = Math.floor(rng() * (P.length - 1));
      const [ax, az] = P[seg], [bx, bz] = P[seg + 1];
      const t = rng(), len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len, nz = (bx - ax) / len, side = rng() < 0.5 ? -1 : 1;
      const off = r.halfWidth + 0.6 + rng() * 1.8;
      const x = ax + (bx - ax) * t + nx * side * off, z = az + (bz - az) * t + nz * side * off;
      if (onWorldBridge(x, z, 2.5) || zoneWeightAt(x, z).w > 0.9) continue;
      rocks.push({ x, y: worldHeight(x, z) - 0.1, z, s: 0.3 + rng() * 0.5, rot: rng() * 3 });
    }
    for (let i = 0; i < Math.round(160 * Math.max(0.4, preset.treeDensity)); i++) {
      const seg = Math.floor(rng() * (P.length - 1));
      const [ax, az] = P[seg], [bx, bz] = P[seg + 1];
      const t = rng(), len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const off = (rng() < 0.5 ? -1 : 1) * (r.halfWidth + 0.4 + rng() * 2.2);
      const x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
      const y = worldHeight(x, z);
      if (y > 0.6 || y < r.y - 0.9 || onWorldBridge(x, z, 2) || zoneWeightAt(x, z).w > 0.9) continue;
      reeds.push({ x, y: y - 0.05, z, s: 0.7 + rng() * 0.6 });
    }
  }
  scene.add(createRocks(rocks));
  scene.add(createReeds(reeds));

  // ป่าบนเกาะนอกโซน: ในพื้นที่เดินได้มี collider, บนภูเขาใช้โมเดล LOD ต่ำ
  const near: TreeSpot[] = [], far: TreeSpot[] = [];
  const B = TERRAIN_BOUNDS;
  const n = Math.round(3600 * preset.treeDensity);
  for (let i = 0; i < n; i++) {
    const x = B.minX + rng() * (B.maxX - B.minX), z = B.minZ + rng() * (B.maxZ - B.minZ);
    if (islandShape(x, z) > 0.8) continue;
    if (zoneWeightAt(x, z).w > 0.15) continue;
    if (worldReserved(x, z, 2.2) || onWorldBridge(x, z, 4)) continue;
    if (Math.hypot(x - HUB[0], z - HUB[1]) < 12 || nearWildSite(x, z)) continue;
    // เว้นแนวท่อ
    if (PIPELINES.some((pl) => distToPolyline(x, z, pl.path) < 3)) continue;
    const y = worldHeight(x, z);
    if (y > 26) continue;
    // กลุ่มป่า: ความหนาแน่นตาม noise ทำให้มีทุ่งโล่งสลับป่า
    const dens = smoothstep(0.3, 0.62, Math.sin(x * 0.031 + Math.cos(z * 0.027) * 2) * 0.5 + 0.5);
    if (rng() > dens * 0.85 + 0.08) continue;
    const r = rng();
    const spot: TreeSpot = { x, y: y - 0.2, z, s: 0.9 + rng() * 0.7, type: r < 0.16 ? 2 : r < 0.5 ? 0 : 1, rot: rng() * 6 };
    if (y > 9) far.push(spot);
    else {
      near.push(spot);
      if (spot.type !== 2) col.addCyl(x, z, 0.45 * spot.s, y - 1, y + 6);
    }
  }
  // V3 Phase 6: ป่าในพื้นที่เดินได้ใช้ LOD ตามระยะจากผู้เล่น
  const lod = meshyForestLOD(near, preset.lodDist);
  scene.add(lod.group);
  ctx.animators.push(() => { const p = ctx.playerPos?.(); if (p) lod.update(p.x, p.z); });
  (window as unknown as { __forestLOD?: unknown }).__forestLOD = lod;
  scene.add(meshyForest(far, { far: true }));

  // V3 Phase 3: พื้นที่ลับ จุดชมวิว และทางลัด
  buildWildAreas(ctx);
  // ของตกแต่งจากโมเดล Meshy: หิน ทางหิน รั้วไม้
  buildMeshyDecor(scene, col, { density: Math.max(0.45, preset.treeDensity), blocked: (x, z) => nearWildSite(x, z) || !!onWorldBridge(x, z, 3) });

  const mesh = sb.build('world_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
}

/** สะพานหินโค้งจากโมเดล Meshy: วัดผิวทางเดินจากโมเดลแล้วใช้เป็นพื้นเดิน ถ้าโหลดไม่ได้ใช้สะพานแบบเดิม */
async function placeStoneBridge(ctx: ZoneContext, b: WorldBridge) {
  const L = Math.hypot(b.bx - b.ax, b.bz - b.az);
  const size = L + 3;
  const ry = Math.atan2(-(b.bz - b.az), b.bx - b.ax); // แกน X ของโมเดลตามแนวสะพาน
  const cx = (b.ax + b.bx) / 2, cz = (b.az + b.bz) / 2;
  const root = await placeMeshyProp(ctx.scene, 'stone_bridge', { x: cx, y: 0, z: cz, ry, size, lodDist: 90, low: ctx.quality === 'low', name: 'stone_bridge' });
  if (!root) {
    const sb = new StaticBuilder();
    buildBridgeMesh(sb, b);
    const m = sb.build('bridge_fallback');
    if (m) ctx.scene.add(m);
    return;
  }
  root.updateMatrixWorld(true);
  const prof = measureDeck(root as THREE.LOD, size);
  // ยกโมเดลให้ปลายสะพานพอดีกับตลิ่ง (ปลายที่ต่ำกว่าของโปรไฟล์ = ระดับตลิ่งที่ต่ำกว่า)
  const ends = Math.min(prof[2], prof[prof.length - 3]);
  const y0 = Math.min(b.deckA, b.deckB) - ends - 0.05;
  root.position.y = y0;
  const n = prof.length;
  const dirx = Math.cos(ry), dirz = -Math.sin(ry);
  ctx.col.addSurface((x, z) => {
    const px = x - cx, pz = z - cz;
    const s = px * dirx + pz * dirz, c = Math.abs(-px * dirz + pz * dirx);
    if (c > b.halfWidth + 0.4 || Math.abs(s) > L / 2 + 0.5) return null;
    const f = ((s + size / 2) / size) * (n - 1), i = Math.max(0, Math.min(n - 2, Math.floor(f))), t = f - i;
    const y = y0 + prof[i] * (1 - t) + prof[i + 1] * t;
    return Math.max(y, worldHeight(x, z));
  });
  (window as unknown as { __stoneBridge?: unknown }).__stoneBridge = { prof: prof.map((v) => +v.toFixed(2)), y0, size, L };
}

/* =====================================================================
 * ฐานของแต่ละโซน (สร้างในกรอบพิกัดเดิมของโซน): ถนน/ทางเดินเดิม แม่น้ำ Zone A คลอง Zone B
 * ===================================================================== */
const ROAD_SEGMENTS: Record<ZoneId, [number, number]> = { A: [-200, 3], B: [3, 122], C: [122, 237], D: [237, 313], E: [313, 378], F: [378, 460] };

/**
 * ตัดเส้นถนนให้พอดีช่วง x0..x1 โดยเติมจุดที่ขอบช่วง (interpolate)
 * เดิมเลือกเฉพาะจุดที่อยู่ในช่วง ถนนในโซนจึงหยุดก่อนขอบโซน 4–14 m ทางหินเชื่อมโซนเลยไปจบกลางหญ้า
 */
export function clipRoad(path: V2[], x0: number, x1: number): V2[] {
  const out: V2[] = [];
  const lerpAt = (a: V2, b: V2, x: number): V2 => { const t = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * t]; };
  for (let i = 0; i < path.length; i++) {
    const p = path[i], prev = path[i - 1];
    if (prev) for (const e of [x0, x1]) if ((prev[0] - e) * (p[0] - e) < 0) out.push(lerpAt(prev, p, e));
    if (p[0] >= x0 - 0.01 && p[0] <= x1 + 0.01) out.push(p);
  }
  return out;
}

export function buildZoneBase(ctx: ZoneContext, id: ZoneId) {
  const { scene, col, water } = ctx;
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const { roadMat, dirtMat } = mats();
  const [rx0, rx1] = ROAD_SEGMENTS[id];

  // ทางเดินหลักภายในโซน (ถนนเดิมตัดเฉพาะช่วงของโซนนี้)
  const seg = clipRoad(ROAD_PATH, rx0, rx1);
  if (seg.length >= 2) {
    const road = new THREE.Mesh(buildRibbon(seg, 6.4, terrainHeight, 0.06, 8, 1.5), roadMat);
    road.receiveShadow = true;
    road.name = `zone_${id}_road`;
    scene.add(road);
  }
  for (const t of TRAIL_PATHS) {
    if (t[0][0] < rx0 || t[0][0] >= rx1) continue;
    const m = new THREE.Mesh(buildRibbon(t, 2.6, terrainHeight, 0.05, 4, 1.5), dirtMat);
    m.receiveShadow = true;
    scene.add(m);
  }

  if (id === 'A') {
    // แม่น้ำ (น้ำไหลจากเขื่อน ต่อกับแม่น้ำสายหลักของเกาะที่ปลายตะวันออก)
    const riverY = -0.55;
    water.addRiver(RIVER_PATH, (RIVER_HALF_WIDTH + 3.5) * 2, riverY, terrainHeight, { flow: [0, 0.75], deep: '#2c8282', shallow: '#5db4a2', depthScale: 1.6, fish: 1, lily: 0.8 });
    water.addFlowArrows(RIVER_PATH.slice(0, -1), riverY + 0.05, 10, 2.2, 1.3);
    col.addBlocker((x, z) => {
      if (x > 6 || x < -100) return false;
      for (const b of BRIDGES) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return false;
      return distToPolyline(x, z, RIVER_PATH) < RIVER_HALF_WIDTH + 1.0;
    });
    const rng = mulberry32(78);
    const rocks: { x: number; y: number; z: number; s: number; rot: number }[] = [];
    for (let i = 0; i < 90; i++) {
      const sgi = Math.floor(rng() * (RIVER_PATH.length - 1));
      const [ax, az] = RIVER_PATH[sgi], [bx, bz] = RIVER_PATH[sgi + 1];
      const t = rng(), len = Math.hypot(bx - ax, bz - az);
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const side = rng() < 0.5 ? -1 : 1, off = RIVER_HALF_WIDTH + 0.6 + rng() * 1.6;
      const x = ax + (bx - ax) * t + nx * side * off, z = az + (bz - az) * t + nz * side * off;
      if (BRIDGES.some((b) => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1)) continue;
      rocks.push({ x, y: terrainHeight(x, z) - 0.1, z, s: 0.3 + rng() * 0.5, rot: rng() * 3 });
    }
    for (let i = 0; i < 14; i++) {
      const sgi = 2 + Math.floor(rng() * (RIVER_PATH.length - 6));
      const [ax, az] = RIVER_PATH[sgi], [bx, bz] = RIVER_PATH[sgi + 1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len, nz = (bx - ax) / len, off = (rng() < 0.5 ? -1 : 1) * (2.2 + rng() * 1.8);
      const x = ax + nx * off, z = az + nz * off;
      if (BRIDGES.some((b) => x > b.x0 - 2 && x < b.x1 + 2 && z > b.z0 - 2 && z < b.z1 + 2)) continue;
      rocks.push({ x, y: terrainHeight(x, z) + 0.9, z, s: 0.5 + rng() * 0.4, rot: rng() * 3 });
    }
    scene.add(createRocks(rocks));
    const reeds: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < Math.round(260 * Math.max(0.4, preset.treeDensity)); i++) {
      const sgi = Math.floor(rng() * (RIVER_PATH.length - 1));
      const [ax, az] = RIVER_PATH[sgi], [bx, bz] = RIVER_PATH[sgi + 1];
      const t = rng(), len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len, nz = (bx - ax) / len, off = (rng() < 0.5 ? -1 : 1) * (RIVER_HALF_WIDTH + 0.4 + rng() * 2.2);
      const x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
      const y = terrainHeight(x, z);
      if (y > 0.4 || y < riverY - 0.9) continue;
      if (BRIDGES.some((b) => x > b.x0 - 1.5 && x < b.x1 + 1.5 && z > b.z0 - 1.5 && z < b.z1 + 1.5)) continue;
      reeds.push({ x, y: y - 0.05, z, s: 0.7 + rng() * 0.6 });
    }
    scene.add(createReeds(reeds));
  }
  if (id === 'B') {
    // คลองส่งน้ำดิบและบ่อสูบ (ยกเว้นบนสะพานคลอง)
    col.addBlocker((x, z) => {
      if (x < -3 || x > SUMP.x1 + 1) return false;
      for (const b of BRIDGES) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return false;
      return x > CANAL.x0 - 1 && x < SUMP.x1 + 0.5 && Math.abs(z) < (x > SUMP.x0 ? SUMP.z1 + 0.5 : CANAL.halfWidth + 0.5);
    });
  }
  void zoneDef(id);
}
