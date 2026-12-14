import { WQ_STAGES, type WQStage } from '../config/waterQuality';
import { CANAL, PLANT, DIST, ZONE_C_FENCE_X, ZONE_D_FENCE_X, ZONE_E_FENCE_X, ZONE_F_FENCE_X } from '../config/worldLayout';
import type { GameState } from '../core/GameState';
import { worldToLegacy } from '../world/config/zoneDefinitions';
import { worldRiverDistance } from '../world/Terrain';

/**
 * ติดตามคุณภาพน้ำตามตำแหน่งในเส้นทางน้ำ (ข้อมูลจำลองจาก config)
 * แยกจากคะแนนความคืบหน้าของเกมโดยสิ้นเชิง
 */
export class WaterQualitySim {
  constructor(private state: GameState) {}
  /** สถานะคุณภาพน้ำ ณ ตำแหน่งผู้เล่น (พิกัดโลก V3) */
  stageAt(wx: number, wz: number): WQStage {
    // ริมแม่น้ำสายหลักของเกาะ (น้ำดิบ) / ลำธาร
    const r = worldRiverDistance(wx, wz);
    if (r.d < r.hw + 8) return WQ_STAGES.river;
    const l = worldToLegacy(wx, wz);
    return this.legacyStageAt(l.x, l.z);
  }

  /** สถานะตามพิกัดเดิมของโซน (ผังภายในโซนเหมือน v2) */
  legacyStageAt(x: number, z: number): WQStage {
    if (x < -30 && z < -38) return WQ_STAGES.reservoir;
    if (x < CANAL.x0 + 2) return WQ_STAGES.river;
    if (x >= ZONE_F_FENCE_X) return WQ_STAGES.tap;
    if (x >= ZONE_E_FENCE_X) return !this.state.flag('leak_fixed') && Math.hypot(x - DIST.leak.x, z - DIST.leak.z) < 9 ? WQ_STAGES.network_leak : WQ_STAGES.network;
    if (x >= ZONE_D_FENCE_X) return WQ_STAGES.lab;
    if (x > PLANT.clearTank.x0 - 16 && z < PLANT.clearTank.z1 + 4) return this.state.flag('clear_released') ? WQ_STAGES.clear : WQ_STAGES.clear_check;
    if (x >= ZONE_C_FENCE_X) {
      if (x < PLANT.inlet.x1 + 3) return WQ_STAGES.inlet;
      // ก่อนถึงกลางถังตกตะกอนกลม = น้ำเติมสารแล้ว (กวนเร็ว/กวนช้า) หลังจากนั้น = น้ำหลังตกตะกอน
      if (x < (PLANT.clarifier.x0 + PLANT.clarifier.x1) / 2) return WQ_STAGES.coag;
      if (x < PLANT.filters.x0 - 1) return WQ_STAGES.settled;
      if (x < PLANT.contact.x0 - 1) return WQ_STAGES.filtered;
      return WQ_STAGES.disinfected;
    }
    if (x > 86 && this.state.flag('pump_running')) return WQ_STAGES.pumped;
    return WQ_STAGES.canal;
  }
}
