/** World Map V3: ข้อมูลผังโลกสำหรับทดสอบผ่าน console (window.mwaWorld) */
export { NAV_POLYLINES, HUB } from './config/navigationPaths';
export { ZONE_DEFS, ZONE_WORLD_RECTS, legacyToWorld, worldToLegacy } from './config/zoneDefinitions';
export { LANDMARKS } from './config/landmarks';
export { CHECKPOINTS } from './config/checkpointLocations';
export { QUEST_LOCATIONS, npcWorld } from './config/questLocations';
export { WORLD_RIVERS } from './config/waterNetwork';
export { worldToMapUV } from './config/mapProjection';
export { worldHeight } from './Terrain';
export { WORLD_BRIDGES } from '../zones/BaseWorld';
export { QUESTS, CURRENT_PHASE } from '../config/quests';
export { findRoute } from './navGraph';
export { WILD_SITES } from './config/wildAreas';
export { placeMeshyProp } from './MeshyProps';

import { NPCS } from '../config/npcs';
import { npcWorld as npcAt } from './config/questLocations';
import { legacyToWorld as toWorld } from './config/zoneDefinitions';
/**
 * สำหรับสคริปต์ทดสอบ: วาร์ปผู้เล่นไปหน้า NPC (ระบุ id หรือชื่อไทย) ในผัง V3
 * สคริปต์เก่าที่ใช้พิกัดแผนที่ v2 ให้แปลงด้วย legacyToWorld(x, z) ก่อน teleport
 */
export function warpToNpc(key: string, dist = 2.5) {
  const n = NPCS.find((x) => x.id === key || x.name === key);
  const p = n && npcAt(n.id);
  const m = (window as unknown as { mwa?: { player: { teleport: (x: number, z: number, yaw?: number) => void } } }).mwa;
  if (!n || !p || !m) return null;
  const f = n.facing ?? 0;
  const x = p.x + Math.sin(f) * dist, z = p.z + Math.cos(f) * dist;
  m.player.teleport(x, z, Math.atan2(x - p.x, z - p.z));
  return { id: n.id, x, z, npc: [p.x, p.z] };
}
/** วาร์ปไปพิกัดแผนที่ v2 (พิกัดเดิมของโซน) */
export function warpLegacy(lx: number, lz: number, yaw = 0) {
  const w = toWorld(lx, lz);
  (window as unknown as { mwa?: { player: { teleport: (x: number, z: number, yaw?: number) => void } } }).mwa?.player.teleport(w.x, w.z, yaw);
  return w;
}
