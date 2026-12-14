// ผังภายในของแต่ละโซน (Legacy zone-local coordinates, World Layout v1/v2)
// V3: พิกัดในไฟล์นี้เป็น "พิกัดภายในโซน" ทุกโซนถูกย้ายไปวางบนเกาะด้วย src/world/config/zoneDefinitions.ts (ZONE_DEFS[].offset)
// ห้ามใช้ค่าในไฟล์นี้เป็นพิกัดโลกโดยตรง ให้แปลงด้วย legacyToWorld()
// แกน X = ตะวันออก, แกน Z = ใต้ (ค่าลบคือทิศเหนือ)

export type V2 = [number, number];

export const WORLD_BOUNDS = { minX: -122, maxX: 452, minZ: -56, maxZ: 72 };

/** จุดควบคุมแนวแม่น้ำ จากเขื่อนไปยังจุดรับน้ำเข้าคลอง */
export const RIVER_CONTROL: V2[] = [
  [-75, -60], [-74, -46], [-73, -35], [-62, -15], [-45, -5], [-25, 0], [-5, 0], [2, 0],
];

/** ทำให้เส้นโค้งนุ่มนวลด้วย Catmull-Rom (ผ่านทุกจุดควบคุม) */
export function smoothPath(pts: V2[], perSeg = 8): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < perSeg; j++) {
      const t = j / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** เส้นกลางแม่น้ำ (โค้งนุ่มนวล) */
export const RIVER_PATH: V2[] = smoothPath(RIVER_CONTROL);
export const RIVER_HALF_WIDTH = 5;

/** คลองส่งน้ำดิบ (แนวตรง) */
export const CANAL = { x0: 0, x1: 96, halfWidth: 4 };
/** บ่อสูบน้ำ (Sump) ปลายคลอง */
export const SUMP = { x0: 96, x1: 112, z0: -6, z1: 6 };

export const DAM = { x0: -112, x1: -38, z0: -66, z1: -59, height: 11 };
export const RESERVOIR_LEVEL = 7.5;

/** ถนนหลัก (จุดควบคุม แล้วทำให้โค้งนุ่มนวล) */
export const ROAD_CONTROL: V2[] = [
  [-100, 52], [-80, 44], [-55, 32], [-30, 24], [0, 22], [40, 24], [80, 32], [122, 32], [232, 32], [300, 32], [440, 32],
];
export const ROAD_PATH: V2[] = smoothPath(ROAD_CONTROL, 6);
/** ทางเดินดินสำรวจ (โค้งตามธรรมชาติ) */
const TRAIL_CONTROL: V2[][] = [
  [[-80, 44], [-86, 20], [-84, -10], [-82, -40]], // เลียบแม่น้ำฝั่งตะวันตก
  [[-55, 32], [-55, 10], [-52, 4]], // ไปจุดเฝ้าระวังมลพิษ
  [[-30, 24], [-35, 10]], // ไปจุดเก็บตัวอย่าง
  [[-84, -10], [-80, -25], [-76, -25]], // ไปสะพานไม้
  [[-58, -25], [-50, -30], [-40, -38]], // ทางเดินป่าฝั่งเหนือ
  [[40, 24], [48, 10], [50, 7]], // ไปสะพานคลอง
  [[50, -7], [52, -20], [45, -35]], // ทุ่งฝั่งเหนือคลอง
];
export const TRAIL_PATHS: V2[][] = TRAIL_CONTROL.map((t) => smoothPath(t, 6));

/** พื้นที่สะพาน (ยกเว้นจากการกั้นน้ำ) */
export interface Bridge { x0: number; x1: number; z0: number; z1: number; deck: number; axis: 'x' | 'z' }
export const BRIDGES: Bridge[] = [
  { x0: -77, x1: -57, z0: -27, z1: -23, deck: 0.35, axis: 'x' }, // สะพานไม้ข้ามแม่น้ำ
  { x0: 48, x1: 52, z0: -7, z1: 7, deck: 0.35, axis: 'z' }, // สะพานข้ามคลองส่งน้ำ
  { x0: -37, x1: -33, z0: -0.5, z1: 5, deck: 0.35, axis: 'z' }, // ท่าเก็บตัวอย่างน้ำ
];

/** แนวรั้วกั้นระหว่าง Zone A และ Zone B (เปิดเมื่อจบ Quest 01) */
/** V3: รั้วข้างประตูโซนเหลือเพียงปีกสั้น ๆ ข้างละ GATE_WING เมตร (ไม่ใช่กำแพงตลอดแนวเขต) */
export const GATE_WING = 9;
export const ZONE_FENCE_X = 3;
export const ZONE_GATE = { z0: 17, z1: 27 };

export interface ZoneInfo { id: string; name: string; nameTh: string; x0: number; x1: number; color: string; phase: number }
export const ZONES: ZoneInfo[] = [
  { id: 'A', name: 'Raw Water Source', nameTh: 'Zone A: แหล่งน้ำดิบ', x0: -122, x1: ZONE_FENCE_X, color: '#4caf50', phase: 1 },
  { id: 'B', name: 'Raw Water Transportation', nameTh: 'Zone B: การส่งน้ำดิบ', x0: ZONE_FENCE_X, x1: 122, color: '#2196f3', phase: 1 },
  { id: 'C', name: 'Water Treatment Plant', nameTh: 'Zone C: โรงงานผลิตน้ำ', x0: 122, x1: 237, color: '#7e57c2', phase: 2 },
  { id: 'D', name: 'Water Quality Laboratory', nameTh: 'Zone D: ห้องปฏิบัติการคุณภาพน้ำ', x0: 237, x1: 313, color: '#00838f', phase: 3 },
  { id: 'E', name: 'Water Distribution', nameTh: 'Zone E: ระบบจ่ายน้ำ', x0: 313, x1: 378, color: '#1565c0', phase: 4 },
  { id: 'F', name: 'Customer Village', nameTh: 'Zone F: ชุมชนผู้ใช้น้ำ', x0: 378, x1: 453, color: '#ef6c00', phase: 4 },
];

/** แนวรั้วและประตูระหว่าง Zone B และ Zone C (เปิดเมื่อจบ Quest 03) */
export const ZONE_C_FENCE_X = 122;
export const ZONE_C_GATE = { z0: 27, z1: 37 };

/**
 * ผังโรงงานผลิตน้ำแบบจำลอง (Zone C) — น้ำไหลจากตะวันตกไปตะวันออก
 * บ่อรับน้ำ → (เติมสาร) → ถังตกตะกอนกลม → ถังกรอง → ถังสัมผัสคลอรีน → ถังเก็บน้ำใส
 * ขนาดและตำแหน่งออกแบบเพื่อการเล่นเกมเท่านั้น ไม่ได้อ้างอิงโรงงานจริง
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export const PLANT = {
  inlet: { x0: 126, x1: 132, z0: 11, z1: 19 },
  /**
   * พื้นที่ถังตกตะกอนแบบกลมของ กปน. (ล้อมทุกถังใน CLARIFIER_TANKS) แต่ละถังทำกวนเร็ว กวนช้า และตกตะกอนในถังเดียว
   * แทนถังกวนเร็ว (rapidMix) ถังกวนช้า (floc) และถังตกตะกอน (sed) แบบสี่เหลี่ยมเดิม
   */
  clarifier: { x0: 141, x1: 180, z0: 7.5, z1: 19.5 },
  filters: { x0: 190, x1: 212, z0: 6, z1: 24 },
  contact: { x0: 216, x1: 232, z0: 8, z1: 22 },
  clearTank: { x0: 200, x1: 228, z0: -30, z1: -12 },
  chem: { x0: 134, x1: 146, z0: -6, z1: 3 },
  chlorine: { x0: 216, x1: 226, z0: -5, z1: 3 },
  lab: { x0: 128, x1: 146, z0: 43, z1: 52 },
  walkZ: 25.5,
} satisfies Record<string, Rect | number>;

/** ถังตกตะกอนกลมในแถวถังหลัก (ทำงานขนานกัน: บ่อแบ่งน้ำจ่ายน้ำเข้าทุกถัง แล้วรวมน้ำใสไปถังกรอง) */
export const CLARIFIER_TANKS = { r: 6, z: 13.5, xs: [147, 160.5, 174] } as const;

/** แนวรั้วและประตูระหว่าง Zone C และ Zone D (เปิดเมื่อจบ Quest 08) */
export const ZONE_D_FENCE_X = 237;
export const ZONE_D_GATE = { z0: 27, z1: 37 };

/**
 * ผังศูนย์ห้องปฏิบัติการคุณภาพน้ำแบบจำลอง (Zone D)
 * อาคารหลักมี 3 ห้องเปิดด้านหน้า (กายภาพ เคมี จุลชีววิทยา) และลานหน้าอาคารมีจอแสดงผล
 */
export const LAB = {
  building: { x0: 250, x1: 298, z0: 2, z1: 22 },
  physical: { x0: 250, x1: 264, z0: 2, z1: 22 },
  chemical: { x0: 264, x1: 282, z0: 2, z1: 22 },
  micro: { x0: 282, x1: 298, z0: 2, z1: 22 },
  plaza: { x0: 246, x1: 302, z0: 22, z1: 29.5 },
  board: { x: 274, z: 26.2 },
  garden: { x0: 250, x1: 298, z0: 40, z1: 62 },
} satisfies Record<string, Rect | { x: number; z: number }>;

/** แนวรั้วและประตูระหว่าง Zone D และ Zone E (เปิดเมื่อจบ Quest 10) */
export const ZONE_E_FENCE_X = 313;
export const ZONE_E_GATE = { z0: 27, z1: 37 };
export const ZONE_F_FENCE_X = 378;
export const ZONE_F_GATE = { z0: 27, z1: 37 };

/** ผังระบบจ่ายน้ำ (Zone E) และชุมชน (Zone F) แบบจำลองเพื่อการศึกษา */
export const DIST = {
  station: { x0: 322, x1: 342, z0: 2, z1: 16 },
  pumpYard: { x0: 346, x1: 364, z0: 3, z1: 17 },
  tower: { x: 368, z: -10 },
  kiosk: { x: 340, z: 24.6 },
  leak: { x: 356, z: 46 },
  meter: { x: 324, z: 26.5 },
  sampleTap: { x: 371, z: 26.6 },
  solar: { x0: 318, x1: 340, z0: 40, z1: 52 },
} as const;
export const VILLAGE = {
  square: { x: 414, z: 26 },
  kioskDrink: { x: 420, z: 22.5 },
  board: { x: 409, z: 22.6 },
  home: { x: 396, z: 10 },
  homes: [[396, 10], [408, 8], [392, 48], [405, 50], [446, 10]] as [number, number][],
  school: { x: 432, z: 8 },
  hospital: { x: 434, z: 50 },
  park: { x: 416, z: 48 },
} as const;

export interface CheckpointDef { id: string; name: string; x: number; z: number; zone: string }
export const CHECKPOINTS: CheckpointDef[] = [
  { id: 'cp_start', name: 'จุดเริ่มต้น ศูนย์ฝึกอบรม', x: -90, z: 46, zone: 'A' },
  { id: 'cp_river', name: 'ริมแม่น้ำ', x: -62, z: 22, zone: 'A' },
  { id: 'cp_gate', name: 'อาคารควบคุมประตูน้ำ', x: 16, z: 26, zone: 'B' },
  { id: 'cp_pump', name: 'สถานีสูบน้ำดิบ', x: 86, z: 27, zone: 'B' },
  { id: 'cp_plant', name: 'ทางเข้าโรงงานผลิตน้ำ', x: 128, z: 27.5, zone: 'C' },
  { id: 'cp_filter', name: 'ลานถังกรอง', x: 200, z: 29, zone: 'C' },
  { id: 'cp_lab', name: 'ศูนย์ห้องปฏิบัติการ', x: 244, z: 28, zone: 'D' },
  { id: 'cp_dist', name: 'สถานีสูบจ่ายน้ำ', x: 318, z: 28, zone: 'E' },
  { id: 'cp_village', name: 'ชุมชนผู้ใช้น้ำ', x: 384, z: 28, zone: 'F' },
];

export const SPAWN = { x: -94, z: 49, yaw: Math.PI * 0.8 };
