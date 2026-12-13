/**
 * World Map V3 — สถานที่สำคัญ (Landmarks)
 * ทุกจุดมีพิกัดโลก (x, y, z) และพิกัดแผนที่ (u, v) จากการแปลงชุดเดียวกัน (mapProjection.ts)
 * จุดในโซนอ้างอิงตำแหน่งเดิมของวัตถุในฉาก (legacy) แล้วแปลงผ่าน offset ของโซน จึงตรงกับโลกจริงเสมอ
 */
import { DAM, PLANT, LAB, DIST, VILLAGE, BRIDGES } from '../../config/worldLayout';
import { legacyToWorld, type ZoneId } from './zoneDefinitions';
import { HUB } from './navigationPaths';
import { WATERFALLS } from './waterNetwork';
import { worldToMapUV } from './mapProjection';

export type LandmarkCategory = 'facility' | 'nature' | 'viewpoint' | 'community' | 'secret' | 'junction';

export interface Landmark {
  id: string;
  zone: ZoneId | 'wild';
  x: number; y: number; z: number;
  u: number; v: number;
  name: string;
  category: LandmarkCategory;
  /** รัศมีที่นับว่า "ค้นพบ" / โต้ตอบได้ (เมตร) */
  radius: number;
  /** ต้องปลดล็อกโซนนี้ก่อนจึงจะเข้าถึงได้ */
  unlock: ZoneId | null;
  /** สร้างเป็นวัตถุในฉากแล้วหรือยัง */
  built: boolean;
  /** ไอคอนบนแผนที่/มินิแมป */
  icon: string;
}

const CATEGORY_ICON: Record<LandmarkCategory, string> = { facility: '🏭', nature: '🌿', viewpoint: '🔭', community: '🏘️', secret: '✨', junction: '🧭' };
const ICONS: Record<string, string> = {
  training_center: '🏫', dam: '🏞️', sampling_pier: '🧪', pollution_station: '📡', wood_bridge: '🌉',
  gate_house: '🚪', raw_canal: '🌊', raw_pump: '⚙️',
  plant_inlet: '💧', clarifiers: '🌀', filters: '🧱', clear_tank: '🛢️', plant_lab: '⚗️',
  lab_campus: '🔬', lab_board: '📊', science_garden: '🌱',
  dist_station: '🚰', water_tower: '🗼', solar_field: '☀️',
  village_square: '⛲', school: '🏫', hospital: '🏥', park: '🌳',
  hidden_falls: '💦', forest_tower: '🔭', riverside_camp: '⛺', lighthouse: '🗼', treasure_cove: '🧰',
  old_waterworks: '🏛️', crystal_cave: '💎', conservation_garden: '🌻', solar_oasis: '🔆', hydro_demo: '⚡',
};

type Raw = Omit<Landmark, 'x' | 'y' | 'z' | 'u' | 'v' | 'icon'> & ({ legacy: [number, number] } | { world: [number, number] });
const mid = (r: { x0: number; x1: number; z0: number; z1: number }): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];

const RAW: Raw[] = [
  // Zone A
  { id: 'training_center', zone: 'A', legacy: [-104, 53], name: 'ศูนย์ฝึกอบรม (จุดเริ่มต้น)', category: 'facility', radius: 12, unlock: null, built: true },
  { id: 'dam', zone: 'A', legacy: [(DAM.x0 + DAM.x1) / 2, DAM.z1], name: 'เขื่อนและอ่างเก็บน้ำ', category: 'facility', radius: 30, unlock: null, built: true },
  { id: 'sampling_pier', zone: 'A', legacy: [-35, 2], name: 'ท่าเก็บตัวอย่างน้ำ', category: 'facility', radius: 6, unlock: null, built: true },
  { id: 'pollution_station', zone: 'A', legacy: [-50, 4], name: 'จุดเฝ้าระวังมลพิษ', category: 'facility', radius: 6, unlock: null, built: true },
  { id: 'wood_bridge', zone: 'A', legacy: [(BRIDGES[0].x0 + BRIDGES[0].x1) / 2, (BRIDGES[0].z0 + BRIDGES[0].z1) / 2], name: 'สะพานไม้ข้ามแม่น้ำ', category: 'nature', radius: 8, unlock: null, built: true },
  // Zone B
  { id: 'gate_house', zone: 'B', legacy: [20, 10], name: 'อาคารควบคุมประตูน้ำ', category: 'facility', radius: 10, unlock: 'B', built: true },
  { id: 'raw_canal', zone: 'B', legacy: [50, 0], name: 'คลองส่งน้ำดิบ', category: 'facility', radius: 20, unlock: 'B', built: true },
  { id: 'raw_pump', zone: 'B', legacy: [105, 15], name: 'สถานีสูบน้ำดิบ', category: 'facility', radius: 14, unlock: 'B', built: true },
  // Zone C
  { id: 'plant_inlet', zone: 'C', legacy: mid(PLANT.inlet), name: 'บ่อรับน้ำดิบ', category: 'facility', radius: 6, unlock: 'C', built: true },
  { id: 'clarifiers', zone: 'C', legacy: mid(PLANT.sed), name: 'ถังตกตะกอน', category: 'facility', radius: 16, unlock: 'C', built: true },
  { id: 'filters', zone: 'C', legacy: mid(PLANT.filters), name: 'ถังกรอง', category: 'facility', radius: 12, unlock: 'C', built: true },
  { id: 'clear_tank', zone: 'C', legacy: mid(PLANT.clearTank), name: 'ถังเก็บน้ำใส', category: 'facility', radius: 14, unlock: 'C', built: true },
  { id: 'plant_lab', zone: 'C', legacy: mid(PLANT.lab), name: 'ห้องปฏิบัติการโรงงาน', category: 'facility', radius: 10, unlock: 'C', built: true },
  // Zone D
  { id: 'lab_campus', zone: 'D', legacy: mid(LAB.building), name: 'ศูนย์ห้องปฏิบัติการคุณภาพน้ำ', category: 'facility', radius: 22, unlock: 'D', built: true },
  { id: 'lab_board', zone: 'D', legacy: [LAB.board.x, LAB.board.z], name: 'จอแปลผล', category: 'facility', radius: 5, unlock: 'D', built: true },
  { id: 'science_garden', zone: 'D', legacy: mid(LAB.garden), name: 'สวนวิทยาศาสตร์', category: 'nature', radius: 16, unlock: 'D', built: true },
  // Zone E
  { id: 'dist_station', zone: 'E', legacy: mid(DIST.station), name: 'สถานีสูบจ่ายน้ำ', category: 'facility', radius: 12, unlock: 'E', built: true },
  { id: 'water_tower', zone: 'E', legacy: [DIST.tower.x, DIST.tower.z], name: 'หอถังสูง', category: 'facility', radius: 8, unlock: 'E', built: true },
  { id: 'solar_field', zone: 'E', legacy: mid(DIST.solar), name: 'แผงโซลาร์เซลล์', category: 'facility', radius: 12, unlock: 'E', built: true },
  // Zone F
  { id: 'village_square', zone: 'F', legacy: [VILLAGE.square.x, VILLAGE.square.z], name: 'ลานชุมชน (ปลายทางของน้ำ)', category: 'community', radius: 12, unlock: 'F', built: true },
  { id: 'school', zone: 'F', legacy: [VILLAGE.school.x, VILLAGE.school.z], name: 'โรงเรียน', category: 'community', radius: 10, unlock: 'F', built: true },
  { id: 'hospital', zone: 'F', legacy: [VILLAGE.hospital.x, VILLAGE.hospital.z], name: 'โรงพยาบาล', category: 'community', radius: 10, unlock: 'F', built: true },
  { id: 'park', zone: 'F', legacy: [VILLAGE.park.x, VILLAGE.park.z], name: 'สวนสาธารณะ', category: 'community', radius: 10, unlock: 'F', built: true },
  // นอกโซน: ทางแยก จุดชมวิว และพื้นที่ลับ (สร้างใน Phase 3: src/zones/WildAreas.ts)
  { id: 'central_crossroads', zone: 'wild', world: HUB, name: 'ทางแยกกลางเกาะ', category: 'junction', radius: 8, unlock: null, built: true },
  { id: 'hidden_falls', zone: 'wild', world: [WATERFALLS[0].bottom.x, WATERFALLS[0].bottom.z], name: 'น้ำตกซ่อน', category: 'secret', radius: 12, unlock: null, built: true },
  { id: 'forest_tower', zone: 'wild', world: [-66, -150], name: 'หอชมวิวกลางป่า', category: 'viewpoint', radius: 8, unlock: null, built: true },
  { id: 'riverside_camp', zone: 'wild', world: [-66, 103], name: 'ลานกางเต็นท์ริมหาด', category: 'secret', radius: 10, unlock: null, built: true },
  { id: 'lighthouse', zone: 'wild', world: [-208, 108], name: 'ประภาคารจุดชมวิว', category: 'viewpoint', radius: 10, unlock: null, built: true },
  { id: 'treasure_cove', zone: 'wild', world: [-96, 124], name: 'หีบสมบัติชายหาด', category: 'secret', radius: 5, unlock: null, built: true },
  { id: 'old_waterworks', zone: 'wild', world: [-40, -60], name: 'นิทรรศการโรงสูบน้ำเก่า', category: 'secret', radius: 10, unlock: null, built: true },
  { id: 'crystal_cave', zone: 'wild', world: [219, 42], name: 'ถ้ำคริสตัล', category: 'secret', radius: 8, unlock: null, built: true },
  { id: 'conservation_garden', zone: 'wild', world: [150, -10], name: 'สวนอนุรักษ์น้ำ', category: 'nature', radius: 12, unlock: null, built: true },
  { id: 'solar_oasis', zone: 'wild', world: [97, 38], name: 'สถานีน้ำสะอาดพลังแสงอาทิตย์', category: 'facility', radius: 11, unlock: null, built: true },
  { id: 'hydro_demo', zone: 'wild', world: [48, -152], name: 'โรงไฟฟ้าพลังน้ำจำลอง', category: 'facility', radius: 12, unlock: null, built: true },
];

export const LANDMARKS: Landmark[] = RAW.map((r) => {
  const p = 'legacy' in r ? legacyToWorld(r.legacy[0], r.legacy[1]) : { x: r.world[0], y: 0, z: r.world[1] };
  const [u, v] = worldToMapUV(p.x, p.z);
  const { ...rest } = r as Raw & { legacy?: unknown; world?: unknown };
  delete rest.legacy; delete rest.world;
  return { ...(rest as Omit<Landmark, 'x' | 'y' | 'z' | 'u' | 'v' | 'icon'>), x: p.x, y: p.y, z: p.z, u, v, icon: ICONS[r.id] ?? CATEGORY_ICON[r.category] };
});
