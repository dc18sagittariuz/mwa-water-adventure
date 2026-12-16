/**
 * World Map V3 — เส้นทางสำรวจของผู้เล่น (พิกัดโลก)
 * ทางเดินโค้งตามธรรมชาติที่เชื่อมทุกโซน ภายในโซนยังใช้ถนน/ทางเดินเดิมของโซน (legacy road) เป็นแกนหลัก
 * ลำดับการเรียนรู้ A → B → C → D → E → F ผู้เล่นกลับไปโซนที่ปลดล็อกแล้วได้ทุกเมื่อ
 */
import { smoothPath, type V2 } from '../../config/worldLayout';
import { legacyToWorld2, type ZoneId } from './zoneDefinitions';

export interface NavPath {
  id: string;
  name: string;
  /** โซนที่เส้นทางเชื่อม */
  from: ZoneId | 'hub';
  to: ZoneId | 'hub';
  kind: 'main' | 'trail' | 'shortcut';
  /** ปลดล็อกเมื่อ (โซนนี้เปิดแล้ว) ใช้กับทางลัด */
  unlock?: ZoneId;
  control: V2[];
  width: number;
}

/** ทางแยกกลางเกาะ (ทิศตะวันออกของโรงงาน) */
export const HUB: V2 = [102, -14];

// จุดเชื่อมกับถนนภายในโซน (พิกัดเดิม → โลก)
const A_EXIT = legacyToWorld2([1, 22]); // ประตู Zone A → B
const B_NORTH = legacyToWorld2([45, -35]); // ทางเดินทุ่งฝั่งเหนือคลอง Zone B
const C_EXIT = legacyToWorld2([236, 32]); // ปลายถนนโรงงานทางตะวันออก (ประตู Zone D)
const D_EAST = legacyToWorld2([312, 32]); // ปลายถนนศูนย์ห้องปฏิบัติการ
const E_WEST = legacyToWorld2([314, 32]);
const F_WEST = legacyToWorld2([379, 32]);
const D_WEST = legacyToWorld2([238, 32]); // ปลายถนนศูนย์ห้องปฏิบัติการด้านตะวันตก

const P = (id: string, name: string, from: NavPath['from'], to: NavPath['to'], control: V2[], kind: NavPath['kind'] = 'main', width = 3.6, unlock?: ZoneId): NavPath =>
  ({ id, name, from, to, control, kind, width, unlock });

export const NAV_PATHS: NavPath[] = [
  P('path_ab', 'ทางเดินริมแม่น้ำ (A → B)', 'A', 'B', [A_EXIT, [-115, -88], [-105, -86], [-96, -80], [-99, -62], [-112, -44], [-124, -30], B_NORTH]),
  P('path_c_hub', 'ทางเดินข้ามลำธาร (C → ทางแยก)', 'C', 'hub', [C_EXIT, [66, 48], [76, 36], [86, 26], [96, 10], HUB]),
  P('path_hub_d', 'บันไดขึ้นเนินห้องปฏิบัติการ (ทางแยก → D)', 'hub', 'D', [HUB, [98, -32], [88, -46], [72, -58], [58, -72], D_EAST]),
  P('path_hub_e', 'ถนนเลียบท่อประปา (ทางแยก → E)', 'hub', 'E', [HUB, [110, 6], [113, 28], [111, 48], [115, 60], E_WEST]),
  P('path_hub_f', 'ทางเดินดอกไม้ (ทางแยก → F)', 'hub', 'F', [HUB, [108, -36], [105, -60], [108, -77], F_WEST]),
  // ทางเดินสำรวจ (ไม่บังคับ)
  // แยกจากทางหินตรงปลายสะพาน (ทางหินเลี้ยวซ้ายขึ้นเหนือ ทางป่าเลี้ยวขวาลงใต้) ไม่วิ่งขนานแล้วตัดข้ามทางหิน
  P('trail_forest', 'ทางเดินป่าสงวน', 'A', 'hub', [[-91, -80], [-86, -84], [-82, -92], [-72, -120], [-66, -146]], 'trail', 2.6),
  P('trail_south', 'ทางเดินชายหาดใต้', 'C', 'hub', [legacyToWorld2([150, 54]), [-28, 96], [-70, 112], [-120, 116], [-160, 104], [-186, 113], [-201, 109]], 'trail', 2.6),
  P('trail_b_beach', 'ทางเดินลงหาด (B → ชายหาดใต้)', 'B', 'hub', [legacyToWorld2([40, 33]), [-143, 70], [-148, 86], [-155, 98], [-160, 104]], 'trail', 2.4),
  P('trail_cave', 'ทางเดินชายฝั่งไปถ้ำคริสตัล', 'E', 'hub', [legacyToWorld2([376, 32]), [199, 57], [208, 50], [213, 46]], 'trail', 2.4),
  // ทางลัดที่ปลดล็อกตามความคืบหน้า: ป่าริมแม่น้ำ (A/B) → ผ่านนิทรรศการโรงสูบเก่า → ห้องปฏิบัติการ (D)
  P('shortcut_ad', 'ทางลัดโรงสูบเก่า (A → D)', 'A', 'D', [[-99, -62], [-82, -58], [-64, -62], [-52, -70], [-42, -76], D_WEST], 'shortcut', 2.8, 'D'),
  P('trail_falls', 'ทางเดินน้ำตกซ่อน', 'D', 'hub', [D_EAST, [52, -96], [58, -122], [62, -146]], 'trail', 2.4),
];

/** สิ่งกีดขวางของทางลัด (หายไปเมื่อโซนที่กำหนดเปิดแล้ว) */
export interface Shortcut { id: string; unlock: ZoneId; barrier: V2; barrierRy: number; lockedText: string }
export const SHORTCUTS: Shortcut[] = [
  { id: 'shortcut_ad', unlock: 'D', barrier: [-47, -73], barrierRy: Math.atan2(10, -6), lockedText: 'เปิดเมื่อปลดล็อก Zone D' },
];

/** เส้นทางที่ผ่าน Catmull-Rom แล้ว (ใช้สร้างทางเดิน แผนที่ และเส้นนำทาง) */
export const NAV_POLYLINES: { def: NavPath; pts: V2[]; box: { x0: number; x1: number; z0: number; z1: number } }[] = NAV_PATHS.map((def) => {
  const pts = smoothPath(def.control, 6);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), m = def.width + 6;
  return { def, pts, box: { x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m } };
});

/** สะพานข้ามลำน้ำในโลก (คำนวณจากจุดตัดของทางเดินกับแม่น้ำใน worldNetwork) */
export interface WorldBridge { id: string; ax: number; az: number; bx: number; bz: number; halfWidth: number; deck: number; deckA: number; deckB: number; style: 'wood' | 'stone' }
