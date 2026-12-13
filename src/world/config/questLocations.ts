/**
 * World Map V3 — ตำแหน่งเป้าหมายภารกิจในโลก
 * ข้อมูลภารกิจ (src/config/quests.ts) ยังเก็บพิกัดเดิมของโซน ไฟล์นี้แปลงเป็นพิกัดโลกจุดเดียว
 * ใช้ร่วมกันทั้งแผนที่ มินิแมป และระบบนำทาง
 */
import { QUESTS } from '../../config/quests';
import { NPCS } from '../../config/npcs';
import { legacyToWorld, legacyZoneOf } from './zoneDefinitions';

export interface QuestLocation { quest: string; objective: string; index: number; x: number; y: number; z: number; zone: string }

export const QUEST_LOCATIONS: QuestLocation[] = QUESTS.flatMap((q) => q.objectives.flatMap((o) => (o.markers ?? []).map(([lx, lz], index) => {
  const w = legacyToWorld(lx, lz);
  return { quest: q.id, objective: o.id, index, x: w.x, y: w.y, z: w.z, zone: legacyZoneOf(lx).id };
})));

/** ตำแหน่ง NPC ในโลก */
export function npcWorld(id: string) {
  const n = NPCS.find((x) => x.id === id);
  if (!n) return null;
  const w = legacyToWorld(n.x, n.z);
  return { ...w, zone: legacyZoneOf(n.x).id };
}
