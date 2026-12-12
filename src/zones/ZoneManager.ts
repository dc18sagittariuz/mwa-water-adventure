import type { ZoneContext } from './ZoneContext';
import { buildBaseWorld } from './BaseWorld';
import { buildZoneA } from './ZoneA';
import { buildZoneB } from './ZoneB';
import { buildZoneC } from './ZoneC';
import { buildZoneD } from './ZoneD';
import { buildZoneE } from './ZoneE';
import { buildZoneF } from './ZoneF';
import * as THREE from 'three';
import { ZONES } from '../config/worldLayout';
import { GRAPHICS_PRESETS } from '../config/settings';

/**
 * โหลดทรัพยากรแต่ละ Zone เมื่อจำเป็น:
 * Zone A สร้างตอนเริ่มเกม ส่วน Zone B และ C สร้างเมื่อผู้เล่นเดินเข้าใกล้ หรือเมื่อโหลดเซฟที่อยู่ใน Zone B
 */
export class ZoneManager {
  loaded = new Set<string>();
  /** วัตถุ 3 มิติของแต่ละโซน (ใช้ซ่อนโซนที่อยู่ไกลเกินระยะมองเห็น เพื่อลดภาระการวาด) */
  private groups = new Map<string, THREE.Group>();
  private showAllZones = false;
  onZoneLoaded?: (id: string) => void;
  constructor(private ctx: ZoneContext) {}

  buildInitial() {
    buildBaseWorld(this.ctx);
    this.ensure('A');
  }

  ensure(id: string) {
    if (this.loaded.has(id)) return;
    const t0 = performance.now();
    // สร้างโซนก่อนหน้าก่อน (ถ้ามี) เพื่อไม่ให้วัตถุของโซนนั้นปนมาในกลุ่มของโซนนี้
    const prev = { D: 'C', E: 'D', F: 'E' }[id];
    if (prev) this.ensure(prev);
    const before = new Set(this.ctx.scene.children);
    if (id === 'A') buildZoneA(this.ctx);
    else if (id === 'B') buildZoneB(this.ctx);
    else if (id === 'C') buildZoneC(this.ctx);
    else if (id === 'D') buildZoneD(this.ctx);
    else if (id === 'E') buildZoneE(this.ctx);
    else if (id === 'F') buildZoneF(this.ctx);
    else return;
    this.loaded.add(id);
    {
      const g = new THREE.Group();
      g.name = `zone_${id}`;
      for (const o of [...this.ctx.scene.children]) if (!before.has(o)) g.add(o);
      this.ctx.scene.add(g);
      this.groups.set(id, g);
    }
    console.info(`[Zone] โหลด Zone ${id} ใน ${(performance.now() - t0).toFixed(0)} ms`);
    this.onZoneLoaded?.(id);
  }

  /** เรียกทุกเฟรม: โหลด Zone ที่ผู้เล่นกำลังจะเข้าไป และซ่อน Zone ที่ไกลเกินระยะมองเห็น */
  update(px: number) {
    for (const z of ZONES) {
      if (this.loaded.has(z.id)) continue;
      if (px > z.x0 - 55 && px < z.x1 + 55) this.ensure(z.id);
    }
    const far = GRAPHICS_PRESETS[this.ctx.quality].drawDistance + 20;
    for (const [id, g] of this.groups) {
      const z = ZONES.find((zz) => zz.id === id)!;
      const d = px < z.x0 ? z.x0 - px : px > z.x1 ? px - z.x1 : 0;
      g.visible = this.showAllZones || d < far;
    }
  }

  /** แสดงทุกโซน (ใช้ในฉากจบที่กล้องเคลื่อนผ่านทั้งเส้นทาง) */
  showAll(on: boolean) {
    this.showAllZones = on;
    if (on) for (const g of this.groups.values()) g.visible = true;
  }

  zoneAt(x: number) { return ZONES.find((z) => x >= z.x0 && x < z.x1) ?? ZONES[0]; }
}
