import type { ZoneContext } from './ZoneContext';
import { buildBaseWorld } from './BaseWorld';
import { buildZoneA } from './ZoneA';
import { buildZoneB } from './ZoneB';
import { buildZoneC } from './ZoneC';
import { buildZoneD } from './ZoneD';
import { ZONES } from '../config/worldLayout';

/**
 * โหลดทรัพยากรแต่ละ Zone เมื่อจำเป็น:
 * Zone A สร้างตอนเริ่มเกม ส่วน Zone B และ C สร้างเมื่อผู้เล่นเดินเข้าใกล้ หรือเมื่อโหลดเซฟที่อยู่ใน Zone B
 */
export class ZoneManager {
  loaded = new Set<string>();
  onZoneLoaded?: (id: string) => void;
  constructor(private ctx: ZoneContext) {}

  buildInitial() {
    buildBaseWorld(this.ctx);
    this.ensure('A');
  }

  ensure(id: string) {
    if (this.loaded.has(id)) return;
    const t0 = performance.now();
    if (id === 'A') buildZoneA(this.ctx);
    else if (id === 'B') buildZoneB(this.ctx);
    else if (id === 'C') buildZoneC(this.ctx);
    else if (id === 'D') { this.ensure('C'); buildZoneD(this.ctx); }
    else return;
    this.loaded.add(id);
    console.info(`[Zone] โหลด Zone ${id} ใน ${(performance.now() - t0).toFixed(0)} ms`);
    this.onZoneLoaded?.(id);
  }

  /** เรียกทุกเฟรม: โหลด Zone ที่ผู้เล่นกำลังจะเข้าไป */
  update(px: number) {
    for (const z of ZONES) {
      if (this.loaded.has(z.id)) continue;
      if (px > z.x0 - 55 && px < z.x1 + 55) this.ensure(z.id);
    }
  }

  zoneAt(x: number) { return ZONES.find((z) => x >= z.x0 && x < z.x1) ?? ZONES[0]; }
}
