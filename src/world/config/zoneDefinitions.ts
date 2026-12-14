/**
 * World Map V3 — ตำแหน่งของ 6 โซนบนเกาะ
 *
 * เนื้อหาภายในแต่ละโซน (อาคาร NPC เควสต์ มินิเกม) ยังเขียนด้วย "พิกัดภายในโซน" (legacy coordinates จาก
 * src/config/worldLayout.ts) ซึ่งไม่ซ้ำกันข้ามโซน เพราะเดิมทั้ง 6 โซนเรียงต่อกันตามแกน X
 * V3 ย้ายแต่ละโซนไปวางบนเกาะด้วยการเลื่อน (translation) ตาม offset ด้านล่าง:
 *
 *   world = legacy + offset         (ไม่มีการหมุน: collider กล่อง AABB ยังเป็น AABB เหมือนเดิม)
 *
 * แกนโลก: X = ตะวันออก, Z = ใต้ (ค่าลบ = ทิศเหนือ), Y = ความสูง
 */
import type { V2 } from '../../config/worldLayout';

export type ZoneId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Vec3 { x: number; y: number; z: number }

export interface ZoneDef {
  id: ZoneId;
  name: string;
  nameTh: string;
  shortTh: string;
  color: string;
  /** phase ของเนื้อเรื่องที่โซนนี้เริ่มเล่นได้ */
  phase: number;
  /** ช่วงพิกัด X แบบเดิมของโซน (ใช้แปลงข้อมูลเดิม legacy → world โดยดูจาก x) */
  legacyX: [number, number];
  /** พื้นที่เนื้อหาของโซนในพิกัดเดิม (ใช้ภูมิประเทศเดิมภายในกรอบนี้) */
  legacyRect: Rect;
  /** การเลื่อนจากพิกัดเดิมไปพิกัดโลก (x, z) และยกระดับความสูงของทั้งโซน (y) */
  offset: Vec3;
  /** ตำแหน่งบนแผนที่ภาพประกอบ (ทิศ) */
  region: string;
  description: string;
  activities: string[];
}

const def = (d: Omit<ZoneDef, never>) => d;

export const ZONE_DEFS: ZoneDef[] = [
  def({
    id: 'A', name: 'Raw Water Source', nameTh: 'Zone A: แหล่งน้ำดิบ', shortTh: 'แหล่งน้ำดิบ', color: '#4caf50', phase: 1,
    legacyX: [-200, 3], legacyRect: { x0: -130, x1: 4, z0: -122, z1: 70 },
    offset: { x: -124, y: 0, z: -110 }, region: 'ตะวันตกเฉียงเหนือ (ภูเขา)',
    description: 'ต้นน้ำบนภูเขา เขื่อน อ่างเก็บน้ำ แม่น้ำ จุดเก็บตัวอย่างน้ำ และจุดเฝ้าระวังมลพิษ',
    activities: ['เก็บขยะริมแม่น้ำ', 'เก็บตัวอย่างน้ำดิบ', 'ตรวจจุดเฝ้าระวังมลพิษ'],
  }),
  def({
    id: 'B', name: 'Raw Water Transportation', nameTh: 'Zone B: การส่งน้ำดิบ', shortTh: 'การส่งน้ำดิบ', color: '#2196f3', phase: 1,
    legacyX: [3, 122], legacyRect: { x0: -2, x1: 122, z0: -42, z1: 46 },
    offset: { x: -180, y: 0, z: 20 }, region: 'ตะวันตกเฉียงใต้',
    description: 'คลองส่งน้ำดิบ อาคารควบคุมประตูน้ำ และสถานีสูบน้ำดิบที่ส่งน้ำไปโรงงานผลิตน้ำ',
    activities: ['ปริศนาเส้นทางน้ำ', 'เปิดระบบสูบน้ำ'],
  }),
  def({
    id: 'C', name: 'Water Treatment Plant', nameTh: 'Zone C: โรงงานผลิตน้ำ', shortTh: 'โรงงานผลิตน้ำ', color: '#7e57c2', phase: 2,
    legacyX: [122, 237], legacyRect: { x0: 122, x1: 238, z0: -36, z1: 56 },
    // B และ C ใช้ offset เดียวกัน: ท่อส่งน้ำดิบจากสถานีสูบ (B) ต่อเข้าบ่อรับน้ำ (C) ได้ต่อเนื่องเหมือนเดิม
    offset: { x: -180, y: 0, z: 20 }, region: 'กลางเกาะ',
    description: 'โรงงานผลิตน้ำ: เติมสารสร้างตะกอน ถังตกตะกอนกลม (กวนเร็ว กวนช้า ตกตะกอน) กรอง ฆ่าเชื้อ และถังเก็บน้ำใส',
    activities: ['ตรวจน้ำดิบ', 'Jar Test', 'ควบคุมถังตกตะกอน', 'สร้างถังกรอง', 'ควบคุมคลอรีน', 'อนุมัติส่งน้ำ'],
  }),
  def({
    id: 'D', name: 'Water Quality Laboratory', nameTh: 'Zone D: ห้องปฏิบัติการคุณภาพน้ำ', shortTh: 'ห้องปฏิบัติการ', color: '#00838f', phase: 3,
    legacyX: [237, 313], legacyRect: { x0: 237, x1: 313, z0: -8, z1: 64 },
    offset: { x: -270, y: 6, z: -110 }, region: 'เนินเขาตอนเหนือกลาง (ยกสูง 6 m)',
    description: 'ศูนย์ห้องปฏิบัติการบนเนินเขา: ห้องกายภาพ เคมี จุลชีววิทยา และจอแปลผล',
    activities: ['วัดความขุ่นและสี', 'วัด pH / คลอรีนอิสระ', 'ตรวจโคลิฟอร์ม', 'แปลผลรายงาน'],
  }),
  def({
    id: 'E', name: 'Water Distribution', nameTh: 'Zone E: ระบบจ่ายน้ำ', shortTh: 'ระบบจ่ายน้ำ', color: '#1565c0', phase: 4,
    legacyX: [313, 378], legacyRect: { x0: 313, x1: 378, z0: -20, z1: 58 },
    offset: { x: -190, y: 0, z: 30 }, region: 'ตะวันออกเฉียงใต้',
    description: 'สถานีสูบจ่าย หอถังสูง มาตรวัดน้ำ แผงโซลาร์ และเครือข่ายท่อประปา',
    activities: ['ต่อท่อเครือข่าย', 'ซ่อมท่อแตก', 'ตอบคำถามพลังงานโซลาร์'],
  }),
  def({
    id: 'F', name: 'Customer Village', nameTh: 'Zone F: ชุมชนผู้ใช้น้ำ', shortTh: 'ชุมชนผู้ใช้น้ำ', color: '#ef6c00', phase: 4,
    legacyX: [378, 460], legacyRect: { x0: 378, x1: 454, z0: -8, z1: 64 },
    offset: { x: -260, y: 2, z: -112 }, region: 'ตะวันออกเฉียงเหนือ',
    description: 'ชุมชน บ้าน โรงเรียน โรงพยาบาล สวนสาธารณะ และลานชุมชนปลายทางของน้ำประปา',
    activities: ['ตรวจน้ำจากก๊อก', 'ตรวจระบบน้ำในบ้าน', 'ปิดก๊อกที่เปิดทิ้ง', 'ให้คำแนะนำประหยัดน้ำ'],
  }),
];

export const ZONE_ORDER: ZoneId[] = ['A', 'B', 'C', 'D', 'E', 'F'];
export const zoneDef = (id: string) => ZONE_DEFS.find((z) => z.id === id) ?? ZONE_DEFS[0];

/** กรอบพื้นที่ของโซนในพิกัดโลก */
export function worldRect(z: ZoneDef): Rect {
  const o = z.offset, r = z.legacyRect;
  return { x0: r.x0 + o.x, x1: r.x1 + o.x, z0: r.z0 + o.z, z1: r.z1 + o.z };
}
export const ZONE_WORLD_RECTS: Record<ZoneId, Rect> = Object.fromEntries(ZONE_DEFS.map((z) => [z.id, worldRect(z)])) as Record<ZoneId, Rect>;

/** ระยะจากจุดถึงกรอบสี่เหลี่ยม (0 = อยู่ในกรอบ) */
export function distToRect(r: Rect, x: number, z: number) {
  const dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

/* ------------------------- การแปลงพิกัด legacy ↔ world ------------------------- */

/** โซนเจ้าของพิกัดเดิม (ดูจาก x เพราะโซนเดิมเรียงต่อกันตามแกน X) */
export function legacyZoneOf(lx: number): ZoneDef {
  return ZONE_DEFS.find((z) => lx >= z.legacyX[0] && lx < z.legacyX[1]) ?? (lx < 0 ? ZONE_DEFS[0] : ZONE_DEFS[ZONE_DEFS.length - 1]);
}

/** แปลงพิกัดเดิม (ข้อมูล NPC เควสต์ checkpoint) เป็นพิกัดโลก */
export function legacyToWorld(lx: number, lz: number, ly = 0): Vec3 {
  const o = legacyZoneOf(lx).offset;
  return { x: lx + o.x, y: ly + o.y, z: lz + o.z };
}
export const legacyToWorld2 = (p: V2): V2 => { const w = legacyToWorld(p[0], p[1]); return [w.x, w.z]; };

/** โซนที่ใกล้จุดในโลกที่สุด (อยู่ในกรอบ = ระยะ 0) */
export function zoneAtWorld(x: number, z: number, filter?: (z: ZoneDef) => boolean): ZoneDef {
  let best = ZONE_DEFS[0], bd = Infinity;
  for (const zd of ZONE_DEFS) {
    if (filter && !filter(zd)) continue;
    const d = distToRect(ZONE_WORLD_RECTS[zd.id], x, z);
    if (d < bd) { bd = d; best = zd; }
  }
  return best;
}

/** แปลงพิกัดโลกเป็นพิกัดเดิมของโซนที่จุดนั้นอยู่ (หรือโซนที่ใกล้ที่สุด) */
export function worldToLegacy(x: number, z: number, zone?: ZoneDef) {
  const zd = zone ?? zoneAtWorld(x, z);
  return { x: x - zd.offset.x, z: z - zd.offset.z, y: -zd.offset.y, zone: zd };
}

/**
 * กรอบอ้างอิงของโซนขณะสร้างฉาก: โค้ดของโซนเขียนด้วยพิกัดเดิม
 * ระบบกลาง (collision, interaction, collectibles, water) แปลงเป็นพิกัดโลกผ่าน frame นี้
 */
export interface ZoneFrame { zone: ZoneId; ox: number; oy: number; oz: number }
export const frameOf = (id: string): ZoneFrame => { const z = zoneDef(id); return { zone: z.id, ox: z.offset.x, oy: z.offset.y, oz: z.offset.z }; };
