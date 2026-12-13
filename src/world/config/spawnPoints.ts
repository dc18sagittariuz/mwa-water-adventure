/** World Map V3 — จุดเกิดของผู้เล่น (พิกัดโลก) */
import { SPAWN as LEGACY_SPAWN } from '../../config/worldLayout';
import { legacyToWorld } from './zoneDefinitions';

const s = legacyToWorld(LEGACY_SPAWN.x, LEGACY_SPAWN.z);
/** จุดเริ่มเกมใหม่: ลานหน้าศูนย์ฝึกอบรม Zone A (Aqua แนะนำการเดินทางของน้ำ) */
export const SPAWN = { x: s.x, z: s.z, yaw: LEGACY_SPAWN.yaw };
