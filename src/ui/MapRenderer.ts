import { RIVER_PATH, RIVER_HALF_WIDTH, ROAD_PATH, TRAIL_PATHS, CANAL, SUMP, BRIDGES, PLANT, LAB, DIST, VILLAGE, DAM, type V2, type Rect } from '../config/worldLayout';
import { NPCS } from '../config/npcs';
import { CURRENT_PHASE } from '../config/quests';
import { THAI_FONT } from '../world/Props';
import { worldHeight, islandShape } from '../world/Terrain';
import { SEA_LEVEL, ZONE_DEFS, ZONE_WORLD_RECTS, legacyToWorld, legacyZoneOf, zoneDef } from '../world/config/worldLayout';
import { WORLD_RIVERS, PIPELINES } from '../world/config/waterNetwork';
import { NAV_POLYLINES, HUB } from '../world/config/navigationPaths';
import { LANDMARKS } from '../world/config/landmarks';
import { CHECKPOINTS } from '../world/config/checkpointLocations';
import { MAP_PX_PER_M, MAP_W, MAP_H, MAP_WORLD, worldToMapPx } from '../world/config/mapProjection';

/**
 * แผนที่โลก V3 (Phase 2): วาดจากข้อมูลโลกจริงแบบมองจากด้านบน — ภูมิประเทศ แม่น้ำ ทางเดิน อาคาร
 * ทุกอย่างใช้การแปลงพิกัดชุดเดียวกับเกม (world/config/mapProjection.ts) ตำแหน่งบนแผนที่จึงตรงกับโลก 3 มิติ
 * (แผนที่ภาพวาดแบบ RPG + หมอก เป็นงานของ Phase 4)
 */
export const MAP_SCALE = MAP_PX_PER_M; // พิกเซลต่อเมตร
export const mapW = MAP_W;
export const mapH = MAP_H;
export const toMap = (x: number, z: number): [number, number] => worldToMapPx(x, z);

export interface MapDynamic {
  player: { x: number; z: number; facing: number };
  markers: { x: number; z: number; kind: 'objective' | 'giver' }[];
  npcMarks: Record<string, string>;
  checkpoint: string;
  zoneBUnlocked: boolean;
  zoneCUnlocked?: boolean;
  zoneDUnlocked?: boolean;
  zoneEUnlocked?: boolean;
  zoneFUnlocked?: boolean;
}

/** พิกัดเดิมของโซน → พิกเซลบนแผนที่ */
const L = (x: number, z: number): [number, number] => { const w = legacyToWorld(x, z); return toMap(w.x, w.z); };

/** วาดแผนที่พื้นหลังครั้งเดียว (แบบจำลองเพื่อการศึกษา) */
export function buildStaticMap(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = mapW; cv.height = mapH;
  const c = cv.getContext('2d')!;

  // ภูมิประเทศ: สุ่มตัวอย่างความสูงทุก 2 m แล้วขยาย
  const step = 2;
  const gw = Math.ceil((MAP_WORLD.maxX - MAP_WORLD.minX) / step), gh = Math.ceil((MAP_WORLD.maxZ - MAP_WORLD.minZ) / step);
  const small = document.createElement('canvas');
  small.width = gw; small.height = gh;
  const sc = small.getContext('2d')!;
  const img = sc.createImageData(gw, gh);
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
  const SEA_DEEP = [52, 132, 196], SEA_SHALLOW = [120, 205, 214], SAND = [236, 222, 182], GRASS = [150, 196, 112], GRASS_D = [104, 156, 92], ROCK = [160, 158, 146], SNOW = [236, 240, 236];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = MAP_WORLD.minX + (i + 0.5) * step, z = MAP_WORLD.minZ + (j + 0.5) * step;
    const h = worldHeight(x, z);
    let col: number[];
    if (h < SEA_LEVEL) col = islandShape(x, z) > 0.8 ? mix(SEA_SHALLOW, SEA_DEEP, (SEA_LEVEL - h) / 4) : [96, 170, 214];
    else if (h < 0.4 && islandShape(x, z) > 0.72) col = SAND;
    else {
      col = mix(GRASS, GRASS_D, (h - 1) / 7);
      if (h > 8) col = mix(col, ROCK, (h - 8) / 10);
      if (h > 23) col = mix(col, SNOW, (h - 23) / 5);
    }
    // แรเงาตามความชัน (แสงจากตะวันตกเฉียงเหนือ)
    const shade = Math.max(-0.18, Math.min(0.18, (worldHeight(x - 2, z - 2) - h) * 0.06));
    const k = (j * gw + i) * 4;
    img.data[k] = col[0] * (1 + shade); img.data[k + 1] = col[1] * (1 + shade); img.data[k + 2] = col[2] * (1 + shade); img.data[k + 3] = 255;
  }
  sc.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = true;
  c.drawImage(small, 0, 0, gw * step * MAP_SCALE, gh * step * MAP_SCALE);

  const line = (pts: [number, number][], w: number, color: string, dash?: number[]) => {
    c.strokeStyle = color; c.lineWidth = w * MAP_SCALE; c.lineCap = 'round'; c.lineJoin = 'round';
    c.setLineDash(dash ?? []);
    c.beginPath(); pts.forEach(([px, pz], i) => (i ? c.lineTo(px, pz) : c.moveTo(px, pz))); c.stroke();
    c.setLineDash([]);
  };
  const W = (pts: V2[]) => pts.map(([x, z]) => toMap(x, z));
  const Lp = (pts: V2[]) => pts.map(([x, z]) => L(x, z));

  // พื้นที่โซน (สีอ่อน ขอบโค้งมน ไม่ใช่เส้นแบ่งเขตสี่เหลี่ยม)
  for (const zd of ZONE_DEFS) {
    const r = ZONE_WORLD_RECTS[zd.id];
    const [x0, z0] = toMap(r.x0, r.z0), [x1, z1] = toMap(r.x1, r.z1);
    c.fillStyle = zd.color + '22';
    c.beginPath(); c.roundRect(x0, z0, x1 - x0, z1 - z0, 40); c.fill();
  }
  // เขื่อน
  c.fillStyle = '#90a4ae';
  { const [x0, z0] = L(DAM.x0 - 8, DAM.z0), [x1, z1] = L(DAM.x1 + 8, DAM.z1 + 4); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  // แม่น้ำ ลำธาร คลอง
  line(Lp(RIVER_PATH), RIVER_HALF_WIDTH * 2, '#42a5f5');
  for (const r of WORLD_RIVERS) line(W(r.path), r.halfWidth * 2, r.kind === 'raw' ? '#42a5f5' : '#4fc3f7');
  c.fillStyle = '#1e88e5';
  { const o = zoneDef('B').offset; const [x0, z0] = toMap(CANAL.x0 + o.x, -CANAL.halfWidth + o.z), [x1, z1] = toMap(CANAL.x1 + o.x, CANAL.halfWidth + o.z); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  { const [x0, z0] = L(SUMP.x0, SUMP.z0), [x1, z1] = L(SUMP.x1, SUMP.z1); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  // ท่อประปาหลัก
  for (const p of PIPELINES) line(W(p.path), 1.2, '#1565c0', [10, 6]);
  // ทางเดินในโซน (ถนนเดิมแยกตามโซน) และทางเดินเชื่อมโซน
  const roadByZone = new Map<string, V2[]>();
  for (const p of ROAD_PATH) { const z = legacyZoneOf(p[0]).id; if (!roadByZone.has(z)) roadByZone.set(z, []); roadByZone.get(z)!.push(p); }
  TRAIL_PATHS.forEach((t) => line(Lp(t), 2.4, '#d7b98a'));
  for (const seg of roadByZone.values()) { line(Lp(seg), 6, '#a1887f'); line(Lp(seg), 4.4, '#e8dcc6'); }
  for (const p of NAV_POLYLINES) line(W(p.pts), p.def.width + (p.def.kind === 'main' ? 1.2 : 0.4), p.def.kind === 'main' ? '#c9a877' : '#d7b98a', p.def.kind === 'trail' ? [8, 6] : undefined);
  c.fillStyle = '#8d6e63';
  for (const b of BRIDGES) { const [x0, z0] = L(b.x0, b.z0), [x1, z1] = L(b.x1, b.z1); c.fillRect(x0, z0, x1 - x0, z1 - z0); }

  // อาคาร (ตำแหน่งจากผังโซน แปลงเป็นพิกัดโลก)
  const rect = (x: number, z: number, w: number, d: number, color: string) => {
    c.fillStyle = color;
    const [px, pz] = L(x - w / 2, z - d / 2);
    c.fillRect(px, pz, w * MAP_SCALE, d * MAP_SCALE); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(px, pz, w * MAP_SCALE, d * MAP_SCALE);
  };
  const pr = (r: Rect, color: string) => rect((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, r.x1 - r.x0, r.z1 - r.z0, color);
  rect(-104, 53, 14, 9, '#1e88e5'); rect(-106, 41, 6, 5, '#43a047');
  rect(-50, 4, 3, 2, '#ff7043');
  rect(20, 10, 10, 6, '#ef6c00');
  rect(105, 15.25, 20, 15.5, '#0288d1');
  c.fillStyle = '#cfd8dc';
  { const [x0, z0] = L(124, 4), [x1, z1] = L(234, 28); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  pr(PLANT.inlet, '#8d9b6e'); pr(PLANT.rapidMix, '#7fa38f'); pr(PLANT.floc, '#5f9fae'); pr(PLANT.sed, '#3d8fc0');
  pr(PLANT.filters, '#29a3d6'); pr(PLANT.contact, '#1e88e5'); pr(PLANT.clearTank, '#90a4ae');
  pr(PLANT.chem, '#00897b'); pr(PLANT.chlorine, '#f9a825'); pr(PLANT.lab, '#26a69a');
  pr(LAB.plaza, '#dfe6ea'); pr(LAB.physical, '#29b6f6'); pr(LAB.chemical, '#ff9800'); pr(LAB.micro, '#8e5bd0');
  pr(DIST.station, '#1565c0'); pr(DIST.pumpYard, '#64b5f6'); pr(DIST.solar, '#283593');
  rect(DIST.tower.x, DIST.tower.z, 6, 6, '#90caf9');
  for (const [x, z] of VILLAGE.homes) rect(x, z, 8, 7, '#ffab91');
  rect(VILLAGE.school.x, VILLAGE.school.z, 14, 9, '#ffb74d');
  rect(VILLAGE.hospital.x, VILLAGE.hospital.z, 14, 10, '#4fc3f7');
  rect(VILLAGE.park.x, 49, 13, 15, '#7cb342');
  rect(VILLAGE.square.x, 22.6, 22, 11, '#e8ded2');

  // ชื่อสถานที่
  c.textAlign = 'center';
  const label = (t: string, px: number, pz: number, size = 18, color = '#0d2b45') => {
    c.font = `700 ${size}px ${THAI_FONT}`; c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,0.88)'; c.strokeText(t, px, pz); c.fillStyle = color; c.fillText(t, px, pz);
  };
  for (const zd of ZONE_DEFS) {
    const r = ZONE_WORLD_RECTS[zd.id];
    const [px, pz] = toMap((r.x0 + r.x1) / 2, r.z0 - 4);
    label(zd.nameTh, px, pz, 24, zd.color === '#4caf50' ? '#1b5e20' : '#0d2b45');
  }
  for (const lm of LANDMARKS) {
    if (!lm.built || lm.category === 'secret') continue;
    const [px, pz] = toMap(lm.x, lm.z);
    label(lm.name, px, pz + 4, 13);
  }
  { const [px, pz] = toMap(HUB[0], HUB[1]); c.fillStyle = '#6d4c41'; c.beginPath(); c.arc(px, pz, 6, 0, Math.PI * 2); c.fill(); }
  // เข็มทิศ
  { const cx = mapW - 70, cy = 80; c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(cx, cy, 34, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c62828'; c.beginPath(); c.moveTo(cx, cy - 28); c.lineTo(cx + 8, cy); c.lineTo(cx - 8, cy); c.closePath(); c.fill();
    c.fillStyle = '#37474f'; c.beginPath(); c.moveTo(cx, cy + 28); c.lineTo(cx + 8, cy); c.lineTo(cx - 8, cy); c.closePath(); c.fill();
    label('N', cx, cy - 36, 16, '#c62828'); }
  return cv;
}

export function drawDynamic(c: CanvasRenderingContext2D, d: MapDynamic, toScreen: (x: number, z: number) => [number, number], scale: number) {
  // Checkpoint (พิกัดโลก)
  for (const cp of CHECKPOINTS) {
    const [x, y] = toScreen(cp.x, cp.z);
    c.fillStyle = cp.id === d.checkpoint ? '#43a047' : '#29b6f6';
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, 5 * scale, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // NPC (config เป็นพิกัดเดิมของโซน → แปลงเป็นพิกัดโลก)
  for (const n of NPCS) {
    if (n.phase > CURRENT_PHASE) continue;
    const w = legacyToWorld(n.x, n.z);
    const [x, y] = toScreen(w.x, w.z);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 4 * scale, 0, Math.PI * 2); c.fill();
    const m = d.npcMarks[n.id];
    if (m) {
      c.font = `700 ${16 * scale}px ${THAI_FONT}`; c.textAlign = 'center';
      c.lineWidth = 4; c.strokeStyle = '#0d2b45'; c.strokeText(m, x, y - 6 * scale);
      c.fillStyle = '#ffd600'; c.fillText(m, x, y - 6 * scale);
    }
  }
  // เป้าหมายภารกิจ (พิกัดโลกจาก QuestManager.markers)
  const t = performance.now() / 300;
  for (const mk of d.markers) {
    if (mk.kind !== 'objective') continue;
    const [x, y] = toScreen(mk.x, mk.z);
    c.fillStyle = '#ffeb3b'; c.strokeStyle = '#e65100'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, (4.5 + Math.sin(t) * 1.2) * scale, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // ผู้เล่น
  const [px, py] = toScreen(d.player.x, d.player.z);
  c.save(); c.translate(px, py); c.rotate(-d.player.facing + Math.PI);
  c.fillStyle = '#e53935'; c.strokeStyle = '#fff'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -9 * scale); c.lineTo(6 * scale, 7 * scale); c.lineTo(0, 3 * scale); c.lineTo(-6 * scale, 7 * scale); c.closePath(); c.fill(); c.stroke();
  c.restore();
}
