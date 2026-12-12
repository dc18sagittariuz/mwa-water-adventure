import { WQ_STAGES, type WQStage } from '../config/waterQuality';
import { CANAL } from '../config/worldLayout';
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
    if (x > 86 && this.state.flag('pump_running')) return WQ_STAGES.pumped;
    return WQ_STAGES.canal;
  }
}
