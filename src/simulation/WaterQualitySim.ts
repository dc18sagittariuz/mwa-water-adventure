import { WQ_STAGES, type WQStage } from '../config/waterQuality';
import { CANAL, PLANT, ZONE_C_FENCE_X } from '../config/worldLayout';
import type { GameState } from '../core/GameState';

/**
 * ติดตามคุณภาพน้ำตามตำแหน่งในเส้นทางน้ำ (ข้อมูลจำลองจาก config)
 * แยกจากคะแนนความคืบหน้าของเกมโดยสิ้นเชิง
 */
export class WaterQualitySim {
  constructor(private state: GameState) {}
  stageAt(x: number, z: number): WQStage {
    if (x < -30 && z < -38) return WQ_STAGES.reservoir;
    if (x < CANAL.x0 + 2) return WQ_STAGES.river;
    if (x >= ZONE_C_FENCE_X) {
      if (x < PLANT.rapidMix.x0 - 1) return WQ_STAGES.inlet;
      if (x < PLANT.sed.x0 + 4) return WQ_STAGES.coag;
      if (x < PLANT.filters.x0 - 1) return WQ_STAGES.settled;
      if (x < PLANT.contact.x0 - 1) return WQ_STAGES.filtered;
      return WQ_STAGES.disinfected;
    }
    if (x > 86 && this.state.flag('pump_running')) return WQ_STAGES.pumped;
    return WQ_STAGES.canal;
  }
}
