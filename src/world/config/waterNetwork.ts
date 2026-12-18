/**
 * World Map V3 — เครือข่ายน้ำ
 * แยก "เส้นทางน้ำในระบบผลิต" (น้ำดิบ → โรงงาน → ระบบจ่าย → ชุมชน) ออกจาก "เส้นทางสำรวจของผู้เล่น" (navigationPaths.ts)
 * ห้องปฏิบัติการ (Zone D) เป็นจุดตรวจคุณภาพ ไม่ใช่ขั้นตอนที่น้ำทั้งหมดไหลผ่าน
 *
 * หมายเหตุ: สีของน้ำในเกมใช้แยกประเภทน้ำเพื่อการเรียนรู้เท่านั้น สีหรือความใสไม่ได้บอกว่าน้ำปลอดภัย
 */
import { smoothPath, type V2 } from '../../config/worldLayout';
import { legacyToWorld2 } from './zoneDefinitions';

export type WaterKind = 'raw' | 'process' | 'treated' | 'natural' | 'ocean';

export interface WorldRiver {
  id: string;
  name: string;
  kind: WaterKind;
  /** เส้นกลางลำน้ำ (พิกัดโลก ผ่าน Catmull-Rom แล้ว) */
  path: V2[];
  halfWidth: number;
  /** ระดับผิวน้ำ */
  y: number;
}

/**
 * แม่น้ำสายหลัก (น้ำดิบ): ต่อจากปลายแม่น้ำใน Zone A (legacy 2,0) อ้อมไปเข้าปากคลองส่งน้ำดิบ Zone B (legacy 0,0)
 */
const RAW_LINK: V2[] = [
  legacyToWorld2([-1, 0]),
  [-114, -108], [-105, -95], [-106, -76], [-116, -58], [-132, -44], [-156, -36], [-182, -28], [-200, -12], [-200, 6], [-192, 16],
  [-186, 19.6], [-181, 20],
];
/** ลำธารใส (ธรรมชาติ): จากน้ำตกซ่อนบนเนินเหนือ ไหลผ่านระหว่างโรงงาน (C) และระบบจ่าย (E) ลงทะเลทางใต้ */
const CRYSTAL: V2[] = [
  [72, -158], [75, -135], [67, -108], [69, -80], [80, -52], [79, -24], [74, 6], [80, 36], [94, 68], [101, 100], [98, 126], [94, 146],
];

export const WORLD_RIVERS: WorldRiver[] = [
  { id: 'raw_link', name: 'แม่น้ำสายหลัก (น้ำดิบ)', kind: 'raw', path: smoothPath(RAW_LINK, 6), halfWidth: 5, y: -0.6 },
  { id: 'crystal', name: 'ลำธารใส', kind: 'natural', path: smoothPath(CRYSTAL, 6), halfWidth: 4.2, y: -0.6 },
];

/**
 * น้ำตก: จุดบนหน้าผา (บน) ลงแอ่งน้ำ (ล่าง)
 * model: โมเดล Meshy หน้าผาน้ำตก วางกึ่งกลางที่ bottom + (dx, dy, dz) กว้างแกน X = s เมตร สูง 0.668 s
 * (ภูมิประเทศเว้าเป็นร่องตามขั้นหน้าผาของโมเดล ดู Terrain.ts)
 */
export const WATERFALLS = [
  { id: 'hidden_falls', name: 'น้ำตกซ่อน', top: { x: 72, y: 9.5, z: -168 }, bottom: { x: 72, y: -0.6, z: -157 }, width: 7, model: { dx: 0, dy: -1.5, dz: -10, s: 22 } },
];
export const FALL_MODEL_ASPECT = 0.668;

/**
 * ท่อประปาหลักในโลก (ภาพจำลอง): ถังเก็บน้ำใส (C) → สถานีสูบจ่าย (E) → ชุมชน (F)
 * ท่อน้ำดิบ B → C อยู่ในฉากของ Zone B อยู่แล้ว (B และ C อยู่ติดกัน)
 */
export const PIPELINES: { id: string; kind: WaterKind; name: string; path: V2[] }[] = [
  { id: 'treated_main', kind: 'treated', name: 'ท่อส่งน้ำประปา (โรงงาน → สถานีสูบจ่าย)', path: [legacyToWorld2([233, -21]), [60, -1], [96, 6], [114, 30], legacyToWorld2([322, 9])] },
  { id: 'village_main', kind: 'treated', name: 'ท่อจ่ายน้ำเข้าชุมชน', path: [legacyToWorld2([368, -10]), [196, 8], [204, -20], [196, -50], legacyToWorld2([450, 26])] },
];

/** ขั้นตอนการผลิตน้ำ (ใช้กับแผนที่และคำอธิบาย ไม่ได้บังคับเส้นทางเดินของผู้เล่น) */
export const PRODUCTION_FLOW = ['A', 'B', 'C', 'E', 'F'] as const;
export const MONITORING_SITES = ['D'] as const;
