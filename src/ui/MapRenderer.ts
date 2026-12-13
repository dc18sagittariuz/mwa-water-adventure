import type { V2 } from '../config/worldLayout';
import { NPCS } from '../config/npcs';
import { CURRENT_PHASE } from '../config/quests';
import { THAI_FONT } from '../world/Props';
import { ZONE_DEFS, ZONE_WORLD_RECTS, legacyToWorld, legacyZoneOf } from '../world/config/worldLayout';
import { LANDMARKS, type Landmark } from '../world/config/landmarks';
import { CHECKPOINTS, type WorldCheckpoint } from '../world/config/checkpointLocations';
import { MAP_PX_PER_M, MAP_W, MAP_H, worldToMapPx } from '../world/config/mapProjection';
import { buildAtlasArt, INK } from './AtlasArt';

/**
 * World Map V3 Phase 4: ข้อมูลและการวาดเครื่องหมายบนแผนที่ (ใช้ร่วมกันทั้งแผนที่เต็มจอและมินิแมป)
 * ภาพพื้นหลังเป็นภาพวาดจาก AtlasArt.ts (สร้างจากข้อมูลโลกจริง) — ตำแหน่งทุกอย่างใช้ worldToMapPx ชุดเดียว
 */
export const MAP_SCALE = MAP_PX_PER_M; // พิกเซลแผนที่ต่อเมตร
export const mapW = MAP_W;
export const mapH = MAP_H;
export const toMap = (x: number, z: number): [number, number] => worldToMapPx(x, z);

export interface MapDynamic {
  player: { x: number; z: number; facing: number };
  /** มุมกล้อง (สำหรับมินิแมปแบบหมุน) */
  camYaw: number;
  markers: { x: number; z: number; kind: 'objective' | 'giver' }[];
  npcMarks: Record<string, string>;
  checkpoint: string;
  visited: string[];
  unlocked: string[];
  discovered: Set<string>;
  /** หมอกเปิดอยู่หรือไม่ (ปิด = โหมดสำรวจอิสระ) */
  fog: boolean;
  /** พื้นที่ (x, z) ถูกเดินสำรวจแล้วหรือไม่ */
  explored: (x: number, z: number) => boolean;
  waypoint: { x: number; z: number; label: string } | null;
  route: V2[];
}

/** ความละเอียดของภาพแผนที่ (เท่าของพิกเซลแผนที่) */
export const ATLAS_RES = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 1.25 : 1.6;
export function buildStaticMap(): HTMLCanvasElement { return buildAtlasArt(ATLAS_RES); }

/* ------------------------------- กติกาการแสดงผล ------------------------------- */

export function zoneKnown(d: MapDynamic, id: string) { return !d.fog || d.discovered.has(id); }

export function landmarkVisible(d: MapDynamic, l: Landmark) {
  if (!d.fog) return true;
  if (d.discovered.has(`lm:${l.id}`)) return true;
  if (l.category === 'secret') return false;
  if (l.zone !== 'wild') return d.discovered.has(l.zone);
  return d.explored(l.x, l.z);
}
export function checkpointVisible(d: MapDynamic, c: WorldCheckpoint) { return zoneKnown(d, c.zone) || d.visited.includes(c.id); }
export function npcWorldPos(id: string) { const n = NPCS.find((x) => x.id === id)!; const w = legacyToWorld(n.x, n.z); return { x: w.x, z: w.z, zone: legacyZoneOf(n.x).id }; }

export interface DrawOpts {
  /** ขนาดไอคอน (เท่า) */
  icon: number;
  /** แสดงชื่อสถานที่ */
  labels: boolean;
  /** วาดสถานะล็อกของโซน */
  locks?: boolean;
  /** id ของสิ่งที่ถูกเลือก/ชี้อยู่ */
  highlight?: string | null;
}

function badge(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, text: string, ring = '#fff') {
  c.fillStyle = 'rgba(40,25,10,0.25)'; c.beginPath(); c.arc(x + 1.5, y + 2, r, 0, Math.PI * 2); c.fill();
  c.fillStyle = fill; c.strokeStyle = ring; c.lineWidth = Math.max(1.5, r * 0.18);
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.font = `${r * 1.15}px ${THAI_FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, x, y + r * 0.06);
  c.textBaseline = 'alphabetic';
}

function label(c: CanvasRenderingContext2D, t: string, x: number, y: number, size: number) {
  c.font = `600 ${size}px ${THAI_FONT}`; c.textAlign = 'center';
  c.lineWidth = 3.5; c.strokeStyle = 'rgba(246,236,210,0.95)'; c.strokeText(t, x, y);
  c.fillStyle = INK; c.fillText(t, x, y);
}

/** วาดเครื่องหมายแบบไดนามิก (ขนาดคงที่บนจอ ไม่ขยายตามการซูม) */
export function drawDynamic(c: CanvasRenderingContext2D, d: MapDynamic, toScreen: (x: number, z: number) => [number, number], o: DrawOpts) {
  const s = o.icon;
  // โซนที่ยังล็อก
  if (o.locks) {
    for (const zd of ZONE_DEFS) {
      if (d.unlocked.includes(zd.id)) continue;
      const r = ZONE_WORLD_RECTS[zd.id];
      const [x, y] = toScreen((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      badge(c, x, y, 15 * s, 'rgba(74,52,35,0.85)', '🔒', '#f1e4c3');
    }
  }
  // เส้นทางไปจุดหมาย
  if (d.waypoint && d.route.length > 1) {
    c.save();
    c.strokeStyle = 'rgba(255,193,7,0.95)'; c.lineWidth = 3.2 * s; c.setLineDash([7 * s, 6 * s]); c.lineCap = 'round'; c.lineJoin = 'round';
    c.shadowColor = 'rgba(80,50,0,0.6)'; c.shadowBlur = 3;
    c.beginPath(); d.route.forEach(([x, z], i) => { const [px, py] = toScreen(x, z); if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.stroke();
    c.restore();
  }
  // สถานที่สำคัญ
  for (const l of LANDMARKS) {
    if (!landmarkVisible(d, l)) continue;
    const [x, y] = toScreen(l.x, l.z);
    const hi = o.highlight === `lm:${l.id}`;
    const secret = l.category === 'secret';
    badge(c, x, y, (hi ? 12 : 9.5) * s, secret ? '#fff4c2' : '#f6ecd2', l.icon, hi ? '#ffb300' : secret ? '#c9a13b' : INK);
    if (o.labels) label(c, l.name, x, y + 21 * s, 11.5 * s);
  }
  // Checkpoint
  for (const cp of CHECKPOINTS) {
    if (!checkpointVisible(d, cp)) continue;
    const [x, y] = toScreen(cp.x, cp.z);
    const visited = d.visited.includes(cp.id), cur = cp.id === d.checkpoint;
    c.fillStyle = cur ? '#43a047' : visited ? '#29b6f6' : 'rgba(255,255,255,0.7)';
    c.strokeStyle = o.highlight === `cp:${cp.id}` ? '#ffb300' : '#0d47a1'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y - 8 * s); c.lineTo(x + 6 * s, y); c.lineTo(x, y + 8 * s); c.lineTo(x - 6 * s, y); c.closePath(); c.fill(); c.stroke();
  }
  // NPC
  for (const n of NPCS) {
    if (n.phase > CURRENT_PHASE) continue;
    const w = npcWorldPos(n.id);
    if (!zoneKnown(d, w.zone)) continue;
    const [x, y] = toScreen(w.x, w.z);
    c.fillStyle = '#fff'; c.strokeStyle = '#37474f'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x, y, 3.6 * s, 0, Math.PI * 2); c.fill(); c.stroke();
    const m = d.npcMarks[n.id];
    if (m) {
      c.font = `800 ${16 * s}px ${THAI_FONT}`; c.textAlign = 'center';
      c.lineWidth = 4; c.strokeStyle = '#0d2b45'; c.strokeText(m, x, y - 6 * s);
      c.fillStyle = '#ffd600'; c.fillText(m, x, y - 6 * s);
    }
  }
  // เป้าหมายภารกิจ (แสดงเสมอ แม้อยู่ใต้หมอก)
  const t = performance.now() / 300;
  for (const mk of d.markers) {
    if (mk.kind !== 'objective') continue;
    const [x, y] = toScreen(mk.x, mk.z);
    c.fillStyle = '#ffeb3b'; c.strokeStyle = '#e65100'; c.lineWidth = 2.2;
    c.beginPath(); c.arc(x, y, (5 + Math.sin(t) * 1.3) * s, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  // จุดหมาย (waypoint)
  if (d.waypoint) {
    const [x, y] = toScreen(d.waypoint.x, d.waypoint.z);
    c.save(); c.translate(x, y);
    c.fillStyle = '#ffc107'; c.strokeStyle = INK; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-9 * s, -10 * s, -7 * s, -21 * s, 0, -21 * s); c.bezierCurveTo(7 * s, -21 * s, 9 * s, -10 * s, 0, 0); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -14 * s, 3.2 * s, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  // ผู้เล่น
  const [px, py] = toScreen(d.player.x, d.player.z);
  c.save(); c.translate(px, py); c.rotate(-d.player.facing + Math.PI);
  c.fillStyle = '#e53935'; c.strokeStyle = '#fff'; c.lineWidth = 2;
  c.shadowColor = 'rgba(0,0,0,0.4)'; c.shadowBlur = 4;
  c.beginPath(); c.moveTo(0, -10 * s); c.lineTo(7 * s, 8 * s); c.lineTo(0, 3.5 * s); c.lineTo(-7 * s, 8 * s); c.closePath(); c.fill(); c.stroke();
  c.restore();
}
