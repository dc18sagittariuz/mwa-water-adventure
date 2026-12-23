import baseDataset from '../data/water-quality-simulation.json';
import { SCENARIO, sampleFor, type WaterQualitySave } from '../WaterQualityScenario';
import type { WaterQualityProvider } from '../WaterQualityTypes';
import { trData } from '../../../localization/runtime';

/**
 * ข้อมูลจำลองในเกม: ชุดข้อมูลพื้นฐาน + ผลตรวจจากภารกิจของผู้เล่น (อ่านจากเซฟ)
 * ผลของ 3 บ้านถูกเพิ่มลงแผนที่จำลองหลังผู้เล่น "อัปเดตแผนที่" ในขั้นที่ 6 เท่านั้น
 * Provider นี้ไม่เคยถูกใช้ในโหมดข้อมูลจริง และไม่ส่งข้อมูลออกนอกเกม
 */
export class SimulationProvider implements WaterQualityProvider {
  readonly id = 'simulation';
  readonly mode = 'simulation' as const;
  constructor(private progress: () => WaterQualitySave | undefined) {}

  async load(): Promise<unknown> {
    const d = structuredClone(trData(baseDataset)) as unknown as { stations: { stationId: string; samples: unknown[] }[] };
    const p = this.progress();
    if (p?.mapUpdatedAt) {
      for (const loc of SCENARIO.locations) {
        const rec = Object.values(p.samples).find((s) => s.locationId === loc.locationId);
        const st = d.stations.find((s) => s.stationId === loc.stationId);
        if (rec && st) st.samples = [sampleFor(loc, rec)];
      }
    }
    return d;
  }
}
