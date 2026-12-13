/**
 * World Map V3 — ตำแหน่ง Checkpoint (พิกัดโลก)
 * id และชื่อเดิมทั้งหมดคงไว้ (เซฟเก่าอ้างอิง id) ตำแหน่งย้ายตามโซนบนเกาะ
 */
import { CHECKPOINTS as LEGACY_CHECKPOINTS, type CheckpointDef } from '../../config/worldLayout';
import { legacyToWorld } from './zoneDefinitions';

export interface WorldCheckpoint extends CheckpointDef { y: number; legacyX: number; legacyZ: number }

export const CHECKPOINTS: WorldCheckpoint[] = LEGACY_CHECKPOINTS.map((c) => {
  const w = legacyToWorld(c.x, c.z);
  return { ...c, x: w.x, z: w.z, y: w.y, legacyX: c.x, legacyZ: c.z };
});
export const checkpointById = (id: string) => CHECKPOINTS.find((c) => c.id === id);
/** checkpoint ที่ปลอดภัยของแต่ละโซน (ใช้ย้ายผู้เล่นจากเซฟเก่าที่ตำแหน่งใช้ไม่ได้) */
export const SAFE_CHECKPOINT: Record<string, string> = { A: 'cp_start', B: 'cp_gate', C: 'cp_plant', D: 'cp_lab', E: 'cp_dist', F: 'cp_village' };
