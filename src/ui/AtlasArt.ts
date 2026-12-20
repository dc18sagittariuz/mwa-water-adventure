/**
 * World Map V3 Phase 4 — ภาพแผนที่แบบภาพวาด (Adventure Atlas)
 *
 * ภาพพื้นหลังสร้างจากข้อมูลโลกจริงทั้งหมด (ความสูงของภูมิประเทศ แม่น้ำ ทางเดิน อาคาร) แล้ววาดด้วยสไตล์ภาพประกอบ
 * กระดาษ parchment เส้นหมึกขอบชายฝั่ง สัญลักษณ์ต้นไม้และภูเขา จึงไม่ต้องปรับเทียบ projection:
 * พิกัดบนภาพ = worldToMapPx(x, z) เสมอ (ตรงกับโลก 3 มิติทุกจุด)
 * ภาพนี้ไม่มีเครื่องหมายผู้เล่น/ภารกิจ (วาดแยกในชั้น overlay) และหมอกวาดแยกอีกชั้นหนึ่ง
 */
import { RIVER_PATH, RIVER_HALF_WIDTH, ROAD_PATH, TRAIL_PATHS, CANAL, SUMP, BRIDGES, PLANT, CLARIFIER_TANKS, LAB, DIST, VILLAGE, DAM, type V2, type Rect } from '../config/worldLayout';
import { THAI_FONT } from '../world/Props';
import { worldHeight, islandShape, worldReserved } from '../world/Terrain';
import { SEA_LEVEL, ZONE_DEFS, ZONE_WORLD_RECTS, legacyToWorld, legacyZoneOf, zoneDef, distToRect } from '../world/config/worldLayout';
import { WORLD_RIVERS, PIPELINES, WATERFALLS } from '../world/config/waterNetwork';
import { NAV_POLYLINES } from '../world/config/navigationPaths';
import { MAP_PX_PER_M, MAP_W, MAP_H, MAP_WORLD, worldToMapPx } from '../world/config/mapProjection';
import { FOG_CELL, FOG_COLS, FOG_ROWS, REVEAL_R, type Discovery } from '../world/Discovery';
import { LANDMARKS } from '../world/config/landmarks';

export const INK = '#4a3423';
export const PARCHMENT = '#f1e4c3';
const toMap = worldToMapPx;
const L = (x: number, z: number): [number, number] => { const w = legacyToWorld(x, z); return toMap(w.x, w.z); };

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

/** ตารางความสูงที่ใช้ร่วมกัน (ทุก 2 m) */
const STEP = 2;
const GW = Math.ceil((MAP_WORLD.maxX - MAP_WORLD.minX) / STEP), GH = Math.ceil((MAP_WORLD.maxZ - MAP_WORLD.minZ) / STEP);
let grid: Float32Array | null = null;
function heights() {
  if (grid) return grid;
  grid = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) grid[j * GW + i] = worldHeight(MAP_WORLD.minX + (i + 0.5) * STEP, MAP_WORLD.minZ + (j + 0.5) * STEP);
  return grid;
}
const hAt = (i: number, j: number) => heights()[Math.max(0, Math.min(GH - 1, j)) * GW + Math.max(0, Math.min(GW - 1, i))];

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));

/**
 * สร้างภาพแผนที่ภาพวาด ขนาด MAP_W × MAP_H หน่วยพิกเซลแผนที่ (คูณ res เพื่อความคมชัดตอนซูม)
 */
export function buildAtlasArt(res = 1.5, opts: { decorations?: boolean; painted?: boolean } = {}): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.round(MAP_W * res); cv.height = Math.round(MAP_H * res);
  const c = cv.getContext('2d')!;
  c.scale(res, res);
  drawProceduralBase(c);
  if (opts.decorations !== false) drawDecorations(c);
  // ภาพวาดจาก Nano Banana (วาดทับเลย์เอาต์จริงของโลก) — โหลดเสร็จแล้ววาดลง canvas เดิม
  // canvas นี้ถูกใช้ร่วมกันทั้งมินิแมปและแผนที่เต็มจอ จึงอัปเดตพร้อมกันทั้งสองที่
  if (opts.painted !== false && typeof Image !== 'undefined') {
    loadPaintedAtlas().then((img) => {
      if (!img) return;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, cv.width, cv.height);
      c.restore();
      if (opts.decorations !== false) drawDecorations(c, true);
    });
  }
  return cv;
}

/** ภาพแผนที่ภาพวาด (สร้างด้วย Nano Banana จากภาพเลย์เอาต์ของ drawProceduralBase) ครอบคลุม MAP_WORLD ทั้งภาพ */
export const PAINTED_ATLAS_URL = `${import.meta.env.BASE_URL}assets/ui/map/atlas_painted.webp`;
let paintedPromise: Promise<HTMLImageElement | null> | null = null;
function loadPaintedAtlas() {
  paintedPromise ??= new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // ไม่มีไฟล์ = ใช้ภาพที่วาดด้วยโค้ดต่อไป
    img.src = PAINTED_ATLAS_URL;
  });
  return paintedPromise;
}

/** ภาพพื้นแบบวาดด้วยโค้ด (ภูมิประเทศ แม่น้ำ ทางเดิน อาคาร) ไม่มีป้ายชื่อ */
function drawProceduralBase(c: CanvasRenderingContext2D) {
  const S = MAP_PX_PER_M;

  // 1) สีพื้นจากความสูง (โทนภาพวาด ผสมกระดาษ)
  const small = document.createElement('canvas');
  small.width = GW; small.height = GH;
  const sc = small.getContext('2d')!;
  const img = sc.createImageData(GW, GH);
  const PAPER = [241, 228, 195];
  const SEA_D = [104, 165, 190], SEA_S = [150, 206, 206], SAND = [238, 219, 166], LOW = [178, 211, 128], MID = [138, 186, 104], HIGH = [112, 158, 92], ROCK = [176, 162, 132], SNOW = [246, 243, 232];
  const mask = document.createElement('canvas');
  mask.width = GW; mask.height = GH;
  const mc = mask.getContext('2d')!;
  const mimg = mc.createImageData(GW, GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = MAP_WORLD.minX + (i + 0.5) * STEP, z = MAP_WORLD.minZ + (j + 0.5) * STEP;
    const h = hAt(i, j);
    let col: number[];
    const k = (j * GW + i) * 4;
    if (h < SEA_LEVEL) {
      col = islandShape(x, z) > 0.8 ? mix(SEA_S, SEA_D, (SEA_LEVEL - h) / 4) : mix(SEA_S, SEA_D, 0.35);
      col = mix(col, PAPER, 0.18);
    } else {
      mimg.data[k + 3] = 255;
      if (h < 0.5 && islandShape(x, z) > 0.72) col = SAND;
      else {
        // แถบสีแบบภาพวาด (ไล่ระดับนุ่ม ๆ แต่เห็นชั้นความสูง)
        const band = Math.floor(h / 3) * 3;
        col = mix(LOW, MID, (band - 1) / 7);
        if (band > 8) col = mix(col, HIGH, (band - 8) / 6);
        if (h > 13) col = mix(col, ROCK, (h - 13) / 9);
        if (h > 24) col = mix(col, SNOW, (h - 24) / 5);
      }
      // แรเงาแสงจากตะวันตกเฉียงเหนือ
      const shade = Math.max(-0.22, Math.min(0.2, (hAt(i - 1, j - 1) - hAt(i + 1, j + 1)) * 0.09));
      col = col.map((v) => v * (1 + shade));
      col = mix(col, PAPER, 0.12);
    }
    img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
  }
  sc.putImageData(img, 0, 0);
  mc.putImageData(mimg, 0, 0);
  c.imageSmoothingEnabled = true;
  c.drawImage(small, 0, 0, GW * STEP * S, GH * STEP * S);

  // 2) ลายคลื่นในทะเล
  c.strokeStyle = 'rgba(52, 98, 122, 0.32)'; c.lineWidth = 1.3; c.lineCap = 'round';
  for (let n = 0; n < 900; n++) {
    const x = MAP_WORLD.minX + hash(n, 1) * (MAP_WORLD.maxX - MAP_WORLD.minX), z = MAP_WORLD.minZ + hash(n, 2) * (MAP_WORLD.maxZ - MAP_WORLD.minZ);
    if (worldHeight(x, z) > SEA_LEVEL - 1.2) continue;
    const [px, pz] = toMap(x, z), w = 7 + hash(n, 3) * 6;
    c.beginPath();
    c.moveTo(px - w, pz); c.quadraticCurveTo(px - w / 2, pz - 4, px, pz); c.quadraticCurveTo(px + w / 2, pz + 4, px + w, pz);
    c.stroke();
  }

  // 3) เส้นหมึกชายฝั่ง + เส้นคลื่นรอบเกาะ
  const outline = (radius: number, color: string, alpha: number) => {
    const t = document.createElement('canvas');
    t.width = MAP_W; t.height = MAP_H;
    const tc = t.getContext('2d')!;
    tc.imageSmoothingEnabled = true;
    const n = 16;
    for (let a = 0; a < n; a++) tc.drawImage(mask, Math.cos((a / n) * Math.PI * 2) * radius, Math.sin((a / n) * Math.PI * 2) * radius, GW * STEP * S, GH * STEP * S);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = color; tc.fillRect(0, 0, MAP_W, MAP_H);
    tc.globalCompositeOperation = 'destination-out';
    tc.drawImage(mask, 0, 0, GW * STEP * S, GH * STEP * S);
    c.globalAlpha = alpha;
    c.drawImage(t, 0, 0);
    c.globalAlpha = 1;
  };
  outline(16, '#e9f3ef', 0.55);
  outline(9, '#5c8fa3', 0.35);
  outline(2.6, INK, 0.9);

  const line = (pts: [number, number][], w: number, color: string, dash?: number[]) => {
    c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
    c.setLineDash(dash ?? []);
    c.beginPath(); pts.forEach(([px, pz], i) => (i ? c.lineTo(px, pz) : c.moveTo(px, pz))); c.stroke();
    c.setLineDash([]);
  };
  const W = (pts: V2[]) => pts.map(([x, z]) => toMap(x, z));
  const Lp = (pts: V2[]) => pts.map(([x, z]) => L(x, z));

  // 4) พื้นที่โซน: สีอ่อนขอบนุ่ม (ไม่ใช่กรอบสี่เหลี่ยม)
  for (const zd of ZONE_DEFS) {
    const r = ZONE_WORLD_RECTS[zd.id];
    const [x0, z0] = toMap(r.x0, r.z0), [x1, z1] = toMap(r.x1, r.z1);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rr = Math.max(x1 - x0, z1 - z0) * 0.62;
    const g = c.createRadialGradient(cx, cz, rr * 0.2, cx, cz, rr);
    g.addColorStop(0, zd.color + '30'); g.addColorStop(1, zd.color + '00');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(cx, cz, (x1 - x0) * 0.62, (z1 - z0) * 0.62, 0, 0, Math.PI * 2); c.fill();
  }

  // 5) ต้นไม้ (สัญลักษณ์ภาพวาด) ในพื้นที่ป่า นอกโซน
  const trees: [number, number, number, number][] = [];
  for (let z = MAP_WORLD.minZ; z < MAP_WORLD.maxZ; z += 8) for (let x = MAP_WORLD.minX; x < MAP_WORLD.maxX; x += 8) {
    const jx = x + (hash(x, z) - 0.5) * 7, jz = z + (hash(z, x) - 0.5) * 7;
    const h = worldHeight(jx, jz);
    if (h < 1 || h > 17) continue;
    if (hash(jx * 0.03, jz * 0.03) < 0.35 && hash(jx, jz + 9) < 0.55) continue;
    let inZone = false;
    for (const zd of ZONE_DEFS) if (distToRect(ZONE_WORLD_RECTS[zd.id], jx, jz) < 4) { inZone = true; break; }
    if (inZone || worldReserved(jx, jz, 3)) continue;
    trees.push([jx, jz, h, hash(jx + 3, jz)]);
  }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, z, h, v] of trees) {
    const [px, pz] = toMap(x, z);
    const s = 4.2 + v * 2.2;
    if (h > 11 || v < 0.28) {
      // ต้นสน
      c.fillStyle = v < 0.14 ? '#4f7f4a' : '#5e8f52';
      c.strokeStyle = INK; c.lineWidth = 0.9;
      c.beginPath(); c.moveTo(px, pz - s * 2); c.lineTo(px + s * 0.95, pz + s * 0.3); c.lineTo(px - s * 0.95, pz + s * 0.3); c.closePath(); c.fill(); c.stroke();
    } else {
      c.fillStyle = '#6b4a2f'; c.fillRect(px - 0.7, pz - 1, 1.4, s * 0.7);
      c.fillStyle = v > 0.85 ? '#e58f8f' : v > 0.7 ? '#7fae58' : '#6a9f50';
      c.strokeStyle = INK; c.lineWidth = 0.9;
      c.beginPath(); c.arc(px, pz - s * 0.6, s, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,220,0.28)'; c.beginPath(); c.arc(px - s * 0.35, pz - s * 0.9, s * 0.42, 0, Math.PI * 2); c.fill();
    }
  }

  // 6) สัญลักษณ์ภูเขา (บนพื้นที่สูง)
  const peaks: [number, number, number][] = [];
  for (let z = MAP_WORLD.minZ; z < MAP_WORLD.maxZ; z += 15) for (let x = MAP_WORLD.minX; x < MAP_WORLD.maxX; x += 15) {
    const jx = x + (hash(x + 1, z) - 0.5) * 10, jz = z + (hash(z + 1, x) - 0.5) * 10;
    const h = worldHeight(jx, jz);
    if (h < 15) continue;
    let inZone = false;
    for (const zd of ZONE_DEFS) if (distToRect(ZONE_WORLD_RECTS[zd.id], jx, jz) < 6) { inZone = true; break; }
    if (!inZone) peaks.push([jx, jz, h]);
  }
  peaks.sort((a, b) => a[1] - b[1]);
  for (const [x, z, h] of peaks) {
    const [px, pz] = toMap(x, z);
    const w = 13 + (h - 15) * 0.8, ht = w * 0.95;
    c.fillStyle = '#b8a383'; c.strokeStyle = INK; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(px - w, pz + 4); c.lineTo(px - w * 0.1, pz + 4 - ht); c.lineTo(px + w, pz + 4); c.closePath(); c.fill();
    c.fillStyle = '#93805f';
    c.beginPath(); c.moveTo(px - w * 0.1, pz + 4 - ht); c.lineTo(px + w, pz + 4); c.lineTo(px + w * 0.15, pz + 4); c.closePath(); c.fill();
    if (h > 22) {
      c.fillStyle = '#fbf8ef';
      c.beginPath(); c.moveTo(px - w * 0.1, pz + 4 - ht); c.lineTo(px - w * 0.38, pz + 4 - ht * 0.68); c.lineTo(px - w * 0.12, pz + 4 - ht * 0.75); c.lineTo(px + w * 0.2, pz + 4 - ht * 0.64); c.closePath(); c.fill();
    }
    c.beginPath(); c.moveTo(px - w, pz + 4); c.lineTo(px - w * 0.1, pz + 4 - ht); c.lineTo(px + w, pz + 4); c.stroke();
  }

  // 7) แม่น้ำ คลอง น้ำตก (ขอบหมึก + น้ำสีฟ้าสด)
  const river = (pts: [number, number][], hw: number) => { line(pts, hw * 2 * S + 3, '#3f6f86'); line(pts, hw * 2 * S, '#7cc7e6'); line(pts, Math.max(1.2, hw * S * 0.5), 'rgba(255,255,255,0.45)', [6, 10]); };
  river(Lp(RIVER_PATH), RIVER_HALF_WIDTH);
  for (const r of WORLD_RIVERS) river(W(r.path), r.halfWidth);
  {
    const o = zoneDef('B').offset;
    const [x0, z0] = toMap(CANAL.x0 + o.x, -CANAL.halfWidth + o.z), [x1, z1] = toMap(CANAL.x1 + o.x, CANAL.halfWidth + o.z);
    c.fillStyle = '#3f6f86'; c.fillRect(x0 - 1.5, z0 - 1.5, x1 - x0 + 3, z1 - z0 + 3);
    c.fillStyle = '#5bb2dc'; c.fillRect(x0, z0, x1 - x0, z1 - z0);
    const [sx0, sz0] = L(SUMP.x0, SUMP.z0), [sx1, sz1] = L(SUMP.x1, SUMP.z1);
    c.fillStyle = '#5bb2dc'; c.fillRect(sx0, sz0, sx1 - sx0, sz1 - sz0);
  }
  { // อ่างเก็บน้ำ/เขื่อน
    const [x0, z0] = L(DAM.x0 - 8, DAM.z0), [x1, z1] = L(DAM.x1 + 8, DAM.z1 + 4);
    c.fillStyle = '#9aa7ad'; c.strokeStyle = INK; c.lineWidth = 1.2; c.fillRect(x0, z0, x1 - x0, z1 - z0); c.strokeRect(x0, z0, x1 - x0, z1 - z0);
  }
  for (const wf of WATERFALLS) {
    const [px, pz] = toMap(wf.top.x, wf.top.z), [bx, bz] = toMap(wf.bottom.x, wf.bottom.z);
    c.strokeStyle = '#ffffff'; c.lineWidth = 2;
    for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(px + k * 3, pz); c.lineTo(bx + k * 3.4, bz); c.stroke(); }
  }

  // 8) ท่อประปาหลัก (เส้นประสีน้ำเงิน MWA)
  for (const p of PIPELINES) line(W(p.path), 2.2, '#1565c0', [7, 5]);

  // 9) ทางเดิน: ถนนในโซน ทางเชื่อมโซน และทางเดินป่า
  const roadByZone = new Map<string, V2[]>();
  for (const p of ROAD_PATH) { const z = legacyZoneOf(p[0]).id; if (!roadByZone.has(z)) roadByZone.set(z, []); roadByZone.get(z)!.push(p); }
  for (const t of TRAIL_PATHS) line(Lp(t), 2.6, '#8a6a46', [5, 4]);
  for (const seg of roadByZone.values()) { line(Lp(seg), 12, '#8a6a46'); line(Lp(seg), 9, '#ecdcb6'); }
  for (const p of NAV_POLYLINES) {
    if (p.def.kind === 'trail') line(W(p.pts), 2.6, '#8a6a46', [5, 4]);
    else { line(W(p.pts), p.def.width * S + 3, '#8a6a46'); line(W(p.pts), p.def.width * S, '#ecdcb6'); }
  }
  c.fillStyle = '#8d6e63';
  for (const b of BRIDGES) { const [x0, z0] = L(b.x0, b.z0), [x1, z1] = L(b.x1, b.z1); c.fillRect(x0, z0, x1 - x0, z1 - z0); }

  // 10) อาคาร (กล่องสีพร้อมเส้นหมึก มุมมองจากด้านบน)
  const rect = (x: number, z: number, w: number, d: number, color: string) => {
    const [px, pz] = L(x - w / 2, z - d / 2);
    c.fillStyle = 'rgba(60,40,20,0.25)'; c.fillRect(px + 2, pz + 2, w * S, d * S);
    c.fillStyle = color; c.fillRect(px, pz, w * S, d * S);
    c.strokeStyle = INK; c.lineWidth = 1; c.strokeRect(px, pz, w * S, d * S);
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(px, pz, w * S, Math.min(3, d * S * 0.25));
  };
  const pr = (r: Rect, color: string) => rect((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, r.x1 - r.x0, r.z1 - r.z0, color);
  const circ = (r: Rect, color: string) => {
    const [cx, cz] = L((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
    c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cz, ((r.x1 - r.x0) / 2) * S, 0, Math.PI * 2); c.fill(); c.stroke();
  };
  rect(-104, 53, 14, 9, '#2f86d6'); rect(-106, 41, 6, 5, '#55a85a');
  rect(-50, 4, 3, 2, '#ff7043');
  rect(20, 10, 10, 6, '#ef8a2c');
  rect(105, 15.25, 20, 15.5, '#1f7fc2');
  { const [x0, z0] = L(124, 4), [x1, z1] = L(234, 28); c.fillStyle = 'rgba(214,222,224,0.85)'; c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  pr(PLANT.inlet, '#8d9b6e'); rect(136, 15, 8, 2, '#7fa38f');
  rect(155.2, 21.6, 31.6, 0.6, '#7fa38f'); rect(168.75, 22.4, 34.5, 0.6, '#2f86d6'); rect(188, 15, 4, 2, '#5ab4c9');
  for (const x of CLARIFIER_TANKS.xs) {
    const r = CLARIFIER_TANKS.r;
    circ({ x0: x - r, x1: x + r, z0: CLARIFIER_TANKS.z - r, z1: CLARIFIER_TANKS.z + r }, '#5ab4c9');
    const [cx, cz] = L(x, CLARIFIER_TANKS.z); c.fillStyle = '#7d8f6a'; c.beginPath(); c.arc(cx, cz, 2.4 * S, 0, Math.PI * 2); c.fill();
  }
  pr(PLANT.filters, '#45afd8'); pr(PLANT.contact, '#2f86d6'); pr(PLANT.clearTank, '#9fb3bd');
  pr(PLANT.chem, '#2e9a8b'); pr(PLANT.chlorine, '#f2b632'); pr(PLANT.lab, '#3fae9f');
  pr(LAB.plaza, '#e6e9ee'); pr(LAB.physical, '#4cbbf0'); pr(LAB.chemical, '#f3a13a'); pr(LAB.micro, '#9b6fd6');
  pr(DIST.station, '#2a6fc9'); pr(DIST.pumpYard, '#7fbdf0'); pr(DIST.solar, '#33418f');
  rect(DIST.tower.x, DIST.tower.z, 6, 6, '#9dd0f7');
  for (const [x, z] of VILLAGE.homes) rect(x, z, 8, 7, '#f28b5b');
  rect(VILLAGE.school.x, VILLAGE.school.z, 14, 9, '#f6b552');
  rect(VILLAGE.hospital.x, VILLAGE.hospital.z, 14, 10, '#6cc6ef');
  rect(VILLAGE.park.x, 49, 13, 15, '#86bd4f');
  rect(VILLAGE.square.x, 22.6, 22, 11, '#efe4d2');

}

/** ป้ายชื่อโซน เข็มทิศ กรอบชื่อแผนที่ และเนื้อกระดาษ (วาดทับภาพพื้นเสมอ ตัวอักษรไทยจึงคมชัดถูกต้อง) */
function drawDecorations(c: CanvasRenderingContext2D, painted = false) {
  // 11) ป้ายชื่อโซนแบบริบบิ้น
  for (const zd of ZONE_DEFS) {
    const r = ZONE_WORLD_RECTS[zd.id];
    const [px, pz] = toMap((r.x0 + r.x1) / 2, r.z0 + 2);
    ribbon(c, `${zd.id} • ${zd.shortTh}`, px, pz - 6, zd.color);
  }

  // 12) เข็มทิศ และกรอบชื่อแผนที่ (บนทะเล)
  compassRose(c, ...toMap(255, -245), 46);
  cartouche(c, ...toMap(-232, 150));

  // 13) เนื้อกระดาษ (จุดสีจาง ๆ ทั้งภาพ) — ภาพวาดมีเนื้อกระดาษอยู่แล้ว
  if (painted) return;
  c.globalAlpha = 0.06;
  for (let n = 0; n < 2600; n++) {
    c.fillStyle = hash(n, 7) > 0.5 ? '#6b4a2f' : '#ffffff';
    c.fillRect(hash(n, 8) * MAP_W, hash(n, 9) * MAP_H, 1 + hash(n, 10) * 3, 1 + hash(n, 11) * 3);
  }
  c.globalAlpha = 1;
}

/** ป้ายชื่อแบบริบบิ้น */
export function ribbon(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 17) {
  c.font = `700 ${size}px ${THAI_FONT}`;
  const w = c.measureText(text).width + 26, h = size + 12;
  c.save();
  c.translate(x, y);
  // หางริบบิ้น
  c.fillStyle = shade(color, -0.3); c.strokeStyle = INK; c.lineWidth = 1.2;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * (w / 2 - 6), -h / 2 + 5); c.lineTo(s * (w / 2 + 12), -h / 2 + 5); c.lineTo(s * (w / 2 + 5), 3); c.lineTo(s * (w / 2 + 12), h / 2 + 5); c.lineTo(s * (w / 2 - 6), h / 2 + 5);
    c.closePath(); c.fill(); c.stroke();
  }
  c.fillStyle = color;
  c.beginPath(); c.moveTo(-w / 2, -h / 2); c.quadraticCurveTo(0, -h / 2 - 5, w / 2, -h / 2); c.lineTo(w / 2, h / 2); c.quadraticCurveTo(0, h / 2 - 5, -w / 2, h / 2); c.closePath();
  c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 3; c.strokeStyle = shade(color, -0.45); c.strokeText(text, 0, 0);
  c.fillText(text, 0, 0);
  c.restore();
  c.textBaseline = 'alphabetic';
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export function compassRose(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(241,228,195,0.9)'; c.strokeStyle = INK; c.lineWidth = 1.4;
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.82, 0, Math.PI * 2); c.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, long = i % 2 === 0, len = long ? r * 0.95 : r * 0.55;
    c.save(); c.rotate(a);
    c.fillStyle = i === 0 ? '#c0392b' : long ? '#1565c0' : '#8a6a46';
    c.beginPath(); c.moveTo(0, -len); c.lineTo(len * 0.16, 0); c.lineTo(0, len * 0.08); c.lineTo(-len * 0.16, 0); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  c.fillStyle = INK; c.font = `700 ${r * 0.34}px ${THAI_FONT}`; c.textAlign = 'center';
  c.fillText('N', 0, -r - 6);
  c.restore();
}

function cartouche(c: CanvasRenderingContext2D, x: number, y: number) {
  c.save();
  c.translate(x, y);
  const w = 230, h = 66;
  c.fillStyle = 'rgba(246,236,210,0.95)'; c.strokeStyle = INK; c.lineWidth = 1.6;
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 14); c.fill(); c.stroke();
  c.strokeStyle = '#1565c0'; c.lineWidth = 1;
  c.beginPath(); c.roundRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 10); c.stroke();
  c.fillStyle = '#0d47a1'; c.textAlign = 'center';
  c.font = `700 19px ${THAI_FONT}`; c.fillText('เกาะผจญภัยแห่งสายน้ำ', 0, -4);
  c.fillStyle = INK; c.font = `500 12px ${THAI_FONT}`; c.fillText('MWA Water Adventure • แผนที่จำลองเพื่อการศึกษา', 0, 17);
  c.restore();
}

/* ------------------------------- หมอก (Fog of War) ------------------------------- */

const FOG_RES = 0.25; // พิกเซลหมอกต่อพิกเซลแผนที่
let cloudTex: HTMLCanvasElement | null = null;
function clouds() {
  if (cloudTex) return cloudTex;
  const w = Math.ceil(MAP_W * FOG_RES), h = Math.ceil(MAP_H * FOG_RES);
  cloudTex = document.createElement('canvas');
  cloudTex.width = w; cloudTex.height = h;
  const c = cloudTex.getContext('2d')!;
  c.fillStyle = 'rgba(244,236,214,0.86)';
  c.fillRect(0, 0, w, h);
  // ก้อนเมฆแบบภาพวาด: วงกลมซ้อน สีขาวด้านบน เงาด้านล่าง
  for (let n = 0; n < 420; n++) {
    const x = hash(n, 21) * w, y = hash(n, 22) * h, r = 5 + hash(n, 23) * 12;
    c.fillStyle = 'rgba(206,196,176,0.35)'; c.beginPath(); c.arc(x + 1.5, y + 2, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,253,246,0.55)'; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  return cloudTex;
}

/**
 * วาดชั้นหมอกใหม่ (เรียกเมื่อพื้นที่ที่ค้นพบเปลี่ยน) ขนาดเล็กแล้วขยายตอนวาด
 * ซิลูเอตของโซนหลักยังมองเห็นจาง ๆ ใต้หมอก
 */
export function renderFog(target: HTMLCanvasElement | null, disc: Discovery, unlocked: (id: string) => boolean): HTMLCanvasElement {
  const w = Math.ceil(MAP_W * FOG_RES), h = Math.ceil(MAP_H * FOG_RES);
  const cv = target ?? document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  c.clearRect(0, 0, w, h);
  c.drawImage(clouds(), 0, 0);
  // โซนหลักที่ยังไม่ค้นพบ: หมอกบางลงเล็กน้อยให้เห็นซิลูเอต
  c.globalCompositeOperation = 'destination-out';
  const k = MAP_PX_PER_M * FOG_RES;
  const hole = (x: number, z: number, r: number, strength = 1) => {
    const px = (x - MAP_WORLD.minX) * k, pz = (z - MAP_WORLD.minZ) * k, pr = r * k;
    const g = c.createRadialGradient(px, pz, pr * 0.45, px, pz, pr);
    g.addColorStop(0, `rgba(0,0,0,${strength})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(px, pz, pr, 0, Math.PI * 2); c.fill();
  };
  const discovered = disc.discovered();
  for (const zd of ZONE_DEFS) {
    const r = ZONE_WORLD_RECTS[zd.id];
    const known = discovered.has(zd.id);
    const strength = known ? 1 : unlocked(zd.id) ? 0.45 : 0.25;
    for (let z = r.z0 - 6; z <= r.z1 + 6; z += 22) for (let x = r.x0 - 6; x <= r.x1 + 6; x += 22) hole(x, z, known ? 34 : 26, strength);
  }
  for (let rr = 0; rr < FOG_ROWS; rr++) for (let cc = 0; cc < FOG_COLS; cc++) {
    if (!disc.cell(cc, rr)) continue;
    hole(MAP_WORLD.minX + (cc + 0.5) * FOG_CELL, MAP_WORLD.minZ + (rr + 0.5) * FOG_CELL, REVEAL_R * 0.95);
  }
  for (const l of LANDMARKS) if (discovered.has(`lm:${l.id}`)) hole(l.x, l.z, 30);
  c.globalCompositeOperation = 'source-over';
  return cv;
}
