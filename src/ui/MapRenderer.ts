import { WORLD_BOUNDS, RIVER_PATH, RIVER_HALF_WIDTH, ROAD_PATH, TRAIL_PATHS, CANAL, SUMP, BRIDGES, ZONE_FENCE_X, ZONE_GATE, ZONE_C_FENCE_X, ZONE_C_GATE, ZONE_D_FENCE_X, ZONE_D_GATE, ZONE_E_FENCE_X, ZONE_E_GATE, ZONE_F_FENCE_X, ZONE_F_GATE, PLANT, LAB, DIST, VILLAGE, CHECKPOINTS, DAM, type V2, type Rect } from '../config/worldLayout';
import { NPCS } from '../config/npcs';
import { CURRENT_PHASE } from '../config/quests';
import { THAI_FONT } from '../world/Props';

export const MAP_SCALE = 4; // พิกเซลต่อเมตร
const B = WORLD_BOUNDS;
export const mapW = (B.maxX - B.minX) * MAP_SCALE;
export const mapH = (B.maxZ - B.minZ) * MAP_SCALE;
export const toMap = (x: number, z: number): [number, number] => [(x - B.minX) * MAP_SCALE, (z - B.minZ) * MAP_SCALE];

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

/** วาดแผนที่พื้นหลังครั้งเดียว (แบบจำลองเพื่อการศึกษา) */
export function buildStaticMap(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = mapW; cv.height = mapH;
  const c = cv.getContext('2d')!;
  c.fillStyle = '#9ccc65'; c.fillRect(0, 0, mapW, mapH);
  c.fillStyle = 'rgba(33,150,243,0.12)';
  const [fx] = toMap(ZONE_FENCE_X, 0);
  c.fillRect(fx, 0, mapW - fx, mapH);
  c.fillStyle = 'rgba(126,87,194,0.14)';
  const [gx] = toMap(ZONE_C_FENCE_X, 0);
  c.fillRect(gx, 0, mapW - gx, mapH);
  c.fillStyle = 'rgba(0,131,143,0.16)';
  const [hx] = toMap(ZONE_D_FENCE_X, 0);
  c.fillRect(hx, 0, mapW - hx, mapH);
  c.fillStyle = 'rgba(21,101,192,0.14)';
  const [ex] = toMap(ZONE_E_FENCE_X, 0);
  c.fillRect(ex, 0, mapW - ex, mapH);
  c.fillStyle = 'rgba(239,108,0,0.14)';
  const [fx2] = toMap(ZONE_F_FENCE_X, 0);
  c.fillRect(fx2, 0, mapW - fx2, mapH);
  // ป่า (โทนเข้ม)
  c.fillStyle = 'rgba(46,125,50,0.35)';
  const [a0, b0] = toMap(-122, -56), [a1, b1] = toMap(-80, 34); c.fillRect(a0, b0, a1 - a0, b1 - b0);
  const [c0, d0] = toMap(-62, -56), [c1, d1] = toMap(0, -12); c.fillRect(c0, d0, c1 - c0, d1 - d0);
  // เขื่อน
  c.fillStyle = '#90a4ae';
  const [dx0, dz0] = toMap(DAM.x0 - 8, DAM.z0), [dx1, dz1] = toMap(DAM.x1 + 8, DAM.z1 + 4); c.fillRect(dx0, dz0, dx1 - dx0, dz1 - dz0);
  const line = (pts: V2[], w: number, color: string, dash?: number[]) => {
    c.strokeStyle = color; c.lineWidth = w * MAP_SCALE; c.lineCap = 'round'; c.lineJoin = 'round';
    c.setLineDash(dash ?? []);
    c.beginPath(); pts.forEach(([x, z], i) => { const [px, pz] = toMap(x, z); i ? c.lineTo(px, pz) : c.moveTo(px, pz); }); c.stroke();
    c.setLineDash([]);
  };
  line(RIVER_PATH, RIVER_HALF_WIDTH * 2, '#42a5f5');
  c.fillStyle = '#1e88e5';
  const [cx0, cz0] = toMap(CANAL.x0, -CANAL.halfWidth), [cx1, cz1] = toMap(CANAL.x1, CANAL.halfWidth); c.fillRect(cx0, cz0, cx1 - cx0, cz1 - cz0);
  const [sx0, sz0] = toMap(SUMP.x0, SUMP.z0), [sx1, sz1] = toMap(SUMP.x1, SUMP.z1); c.fillRect(sx0, sz0, sx1 - sx0, sz1 - sz0);
  TRAIL_PATHS.forEach((t) => line(t, 2.4, '#d7b98a'));
  line(ROAD_PATH, 6, '#78909c');
  line(ROAD_PATH, 0.4, '#ffffff', [12, 12]);
  c.fillStyle = '#8d6e63';
  for (const b of BRIDGES) { const [x0, z0] = toMap(b.x0, b.z0), [x1, z1] = toMap(b.x1, b.z1); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  // อาคาร
  const rect = (x: number, z: number, w: number, d: number, color: string) => { c.fillStyle = color; const [px, pz] = toMap(x - w / 2, z - d / 2); c.fillRect(px, pz, w * MAP_SCALE, d * MAP_SCALE); c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(px, pz, w * MAP_SCALE, d * MAP_SCALE); };
  rect(-104, 53, 14, 9, '#1e88e5'); rect(-106, 41, 6, 5, '#43a047');
  rect(-50, 4, 3, 2, '#ff7043');
  rect(20, 10, 10, 6, '#ef6c00'); rect(11, 10, 2.2, 1, '#37474f');
  rect(105, 15.25, 20, 15.5, '#0288d1');
  // โรงงานผลิตน้ำ (Zone C)
  const pr = (r: Rect, color: string) => rect((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, r.x1 - r.x0, r.z1 - r.z0, color);
  c.fillStyle = '#cfd8dc';
  { const [x0, z0] = toMap(124, 4), [x1, z1] = toMap(234, 28); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  pr(PLANT.inlet, '#8d9b6e'); pr(PLANT.rapidMix, '#7fa38f'); pr(PLANT.floc, '#5f9fae'); pr(PLANT.sed, '#3d8fc0');
  pr(PLANT.filters, '#29a3d6'); pr(PLANT.contact, '#1e88e5'); pr(PLANT.clearTank, '#90a4ae');
  pr(PLANT.chem, '#00897b'); pr(PLANT.chlorine, '#f9a825'); pr(PLANT.lab, '#26a69a');
  // ศูนย์ห้องปฏิบัติการ (Zone D)
  pr(LAB.plaza, '#dfe6ea'); pr(LAB.physical, '#29b6f6'); pr(LAB.chemical, '#ff9800'); pr(LAB.micro, '#8e5bd0');
  c.fillStyle = '#4fc3f7'; { const [x0, z0] = toMap(263.6, 49.2), [x1, z1] = toMap(272.4, 54.8); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  c.fillStyle = '#b0bec5'; { const [x0, z0] = toMap(292, 41), [x1, z1] = toMap(308, 51); c.fillRect(x0, z0, x1 - x0, z1 - z0); }
  // ระบบจ่ายน้ำ (Zone E)
  pr(DIST.station, '#1565c0'); pr(DIST.pumpYard, '#64b5f6'); pr(DIST.solar, '#283593');
  rect(DIST.tower.x, DIST.tower.z, 6, 6, '#90caf9');
  rect(DIST.leak.x, DIST.leak.z, 4, 3, '#ef6c00');
  // ชุมชน (Zone F)
  for (const [x, z] of VILLAGE.homes) rect(x, z, 8, 7, '#ffab91');
  rect(VILLAGE.school.x, VILLAGE.school.z, 14, 9, '#ffb74d');
  rect(VILLAGE.hospital.x, VILLAGE.hospital.z, 14, 10, '#4fc3f7');
  rect(VILLAGE.park.x, 49, 13, 15, '#7cb342');
  rect(VILLAGE.square.x, 22.6, 22, 11, '#e8ded2');
  // รั้วกั้นโซน
  line([[ZONE_FENCE_X, B.minZ], [ZONE_FENCE_X, ZONE_GATE.z0]], 0.6, '#ffffff', [8, 6]);
  line([[ZONE_FENCE_X, ZONE_GATE.z1], [ZONE_FENCE_X, B.maxZ]], 0.6, '#ffffff', [8, 6]);
  line([[ZONE_C_FENCE_X, B.minZ], [ZONE_C_FENCE_X, ZONE_C_GATE.z0]], 0.6, '#ffffff', [8, 6]);
  line([[ZONE_C_FENCE_X, ZONE_C_GATE.z1], [ZONE_C_FENCE_X, B.maxZ]], 0.6, '#ffffff', [8, 6]);
  line([[ZONE_D_FENCE_X, B.minZ], [ZONE_D_FENCE_X, ZONE_D_GATE.z0]], 0.6, '#ffffff', [8, 6]);
  line([[ZONE_D_FENCE_X, ZONE_D_GATE.z1], [ZONE_D_FENCE_X, B.maxZ]], 0.6, '#ffffff', [8, 6]);
  for (const [fxv, g] of [[ZONE_E_FENCE_X, ZONE_E_GATE], [ZONE_F_FENCE_X, ZONE_F_GATE]] as [number, { z0: number; z1: number }][]) {
    line([[fxv, B.minZ], [fxv, g.z0]], 0.6, '#ffffff', [8, 6]);
    line([[fxv, g.z1], [fxv, B.maxZ]], 0.6, '#ffffff', [8, 6]);
  }
  // ชื่อสถานที่
  c.fillStyle = '#0d2b45'; c.textAlign = 'center';
  const label = (t: string, x: number, z: number, size = 22) => { c.font = `700 ${size}px ${THAI_FONT}`; const [px, pz] = toMap(x, z); c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.strokeText(t, px, pz); c.fillText(t, px, pz); };
  label('Zone A: แหล่งน้ำดิบ', -45, 64, 30);
  label('Zone B: การส่งน้ำดิบ', 60, 62, 30);
  label('เขื่อน', -75, -52);
  label('แม่น้ำ', -64, -2);
  label('ศูนย์ฝึกอบรม', -104, 64);
  label('จุดเฝ้าระวังมลพิษ', -50, 12, 18);
  label('จุดเก็บตัวอย่าง', -35, 18, 18);
  label('คลองส่งน้ำดิบ', 70, -8);
  label('อาคารควบคุมประตูน้ำ', 20, 2, 18);
  label('สถานีสูบน้ำดิบ', 105, 2);
  label('Zone C: โรงงานผลิตน้ำ', 180, 62, 30);
  label('บ่อรับน้ำ', 129, 8, 15);
  label('ถังกวน', 148, 6, 16);
  label('ถังตกตะกอน', 173, 5, 18);
  label('ถังกรอง', 201, 3, 18);
  label('ถังสัมผัสคลอรีน', 224, 30, 15);
  label('อาคารคลอรีน', 221, -8, 15);
  label('สารสร้างตะกอน', 140, -9, 15);
  label('ถังเก็บน้ำใส', 214, -21, 18);
  label('ห้องปฏิบัติการ', 137, 56, 18);
  label('Zone D: ห้องปฏิบัติการ', 274, 68, 28);
  label('ห้องกายภาพ', 257, -1, 15);
  label('ห้องเคมี', 273, -1, 15);
  label('ห้องจุลชีวะ', 290, -1, 15);
  label('จอแสดงผล', 274, 34.5, 15);
  label('Zone E: ระบบจ่ายน้ำ', 345, 68, 26);
  label('สถานีสูบจ่าย', 332, 0, 15);
  label('เครื่องสูบ', 355, 1, 15);
  label('หอถังสูง', 368, -16, 15);
  label('ท่อแตก', 356, 51, 15);
  label('โซลาร์เซลล์', 329, 56, 15);
  label('Zone F: ชุมชน', 415, 68, 26);
  label('บ้านป้าสมศรี', 396, 4, 15);
  label('โรงเรียน', 432, 1, 15);
  label('โรงพยาบาล', 434, 60, 15);
  label('สวน', 416, 59, 15);
  label('ลานชุมชน', 414, 16, 15);
  label('สวน', 268, 60, 16);
  return cv;
}

export function drawDynamic(c: CanvasRenderingContext2D, d: MapDynamic, toScreen: (x: number, z: number) => [number, number], scale: number) {
  // Checkpoint
  for (const cp of CHECKPOINTS) {
    const [x, y] = toScreen(cp.x, cp.z);
    c.fillStyle = cp.id === d.checkpoint ? '#43a047' : '#29b6f6';
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, 5 * scale, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // NPC
  for (const n of NPCS) {
    if (n.phase > CURRENT_PHASE) continue;
    const [x, y] = toScreen(n.x, n.z);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 4 * scale, 0, Math.PI * 2); c.fill();
    const m = d.npcMarks[n.id];
    if (m) {
      c.font = `700 ${16 * scale}px ${THAI_FONT}`; c.textAlign = 'center';
      c.lineWidth = 4; c.strokeStyle = '#0d2b45'; c.strokeText(m, x, y - 6 * scale);
      c.fillStyle = '#ffd600'; c.fillText(m, x, y - 6 * scale);
    }
  }
  // เป้าหมายภารกิจ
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
