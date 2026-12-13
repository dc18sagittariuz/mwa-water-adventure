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
import { pendingAssetLoads } from '../assets/GLBAssets';

/** layer สำหรับรายละเอียดที่ซ่อนในโซนความละเอียดต่ำ (กล้องและเงาวาดเฉพาะ layer 0) */
export const LOW_DETAIL_LAYER = 1;
/** วัตถุที่เล็กกว่านี้ (รัศมี เมตร) ถือเป็นรายละเอียด: ของประดับ หญ้า พุ่มไม้ ป้าย ตัวละคร */
const DETAIL_RADIUS = 2.5;
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();

/**
 * โหลดทรัพยากรแต่ละ Zone เมื่อจำเป็น:
 * Zone A สร้างตอนเริ่มเกม โซนอื่นสร้างระหว่างหน้าโหลดเมื่อผู้เล่นเข้าโซนข้างเคียง (enter) หรือเมื่อโหลดเซฟ/วาร์ป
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
      // โซนที่สร้างใหม่แต่ผู้เล่นไม่ได้อยู่: เริ่มแบบความละเอียดต่ำ
      if (this.current && this.current !== id && !this.showAllZones) this.setLow(g, true);
    }
    console.info(`[Zone] โหลด Zone ${id} ใน ${(performance.now() - t0).toFixed(0)} ms`);
    this.onZoneLoaded?.(id);
  }

  /* ---------------- ระดับรายละเอียดต่อโซน ----------------
   * โซนที่ผู้เล่นอยู่ = ความละเอียดเต็ม, โซนอื่น = ความละเอียดต่ำ (ซ่อนของชิ้นเล็ก NPC หญ้า พุ่มไม้ ป้าย ด้วย layer
   * ไม่แตะ .visible ที่ระบบเกม/เควสต์ใช้ จึงไม่กระทบสถานะเกม เซฟ หรือ collider)
   * เมื่อเดินข้ามโซน Game จะแสดงหน้าโหลด แล้วเรียก enter() เพื่อสร้างโซนข้างเคียงและโหลดไฟล์ให้ครบก่อนเล่นต่อ
   */
  /** โซนที่แสดงแบบความละเอียดเต็ม (null = ยังไม่ได้เข้าโซนใด) */
  current: string | null = null;
  private lowTimer = 0;

  /** ขนาดโดยประมาณ (รัศมี เมตร) ของวัตถุ 1 ชิ้น สำหรับ InstancedMesh ใช้ขนาดต่อ 1 instance */
  private static radius(o: THREE.Object3D) {
    const m = o as THREE.Mesh;
    if ((o as THREE.Sprite).isSprite) return 0;
    if ((m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return 0;
    const g = m.geometry;
    if (!g) return Infinity;
    if (!g.boundingSphere) g.computeBoundingSphere();
    let r = g.boundingSphere?.radius ?? Infinity;
    o.getWorldScale(_s);
    r *= Math.max(_s.x, _s.y, _s.z);
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh && im.count > 0) { im.getMatrixAt(0, _m); r *= _m.getMaxScaleOnAxis(); }
    return r;
  }

  private setLow(g: THREE.Group, low: boolean) {
    g.traverse((o) => {
      if (low) {
        if (o.userData.lodLow || o.userData.lodShadow) return;
        const drawable = (o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints;
        if (!drawable) return;
        if (ZoneManager.radius(o) >= DETAIL_RADIUS) {
          // ของชิ้นใหญ่ยังแสดง แต่ไม่สร้างเงา (ลดงานวาด shadow map ของโซนรอบข้าง)
          if (o.castShadow && o.userData.lodShadow === undefined) { o.userData.lodShadow = true; o.castShadow = false; }
          return;
        }
        o.userData.lodLow = true;
        o.layers.set(LOW_DETAIL_LAYER);
      } else {
        if (o.userData.lodLow) { o.userData.lodLow = false; o.layers.set(0); }
        if (o.userData.lodShadow) { o.castShadow = true; delete o.userData.lodShadow; }
      }
    });
  }

  /** ตั้งโซน id เป็นความละเอียดเต็ม โซนอื่นเป็นความละเอียดต่ำ */
  setFocus(id: string | null) {
    this.current = id;
    for (const [zid, g] of this.groups) this.setLow(g, !this.showAllZones && id !== null && zid !== id);
  }

  /** รายละเอียดของโซน (ใช้ทดสอบ) */
  detailOf(id: string): 'high' | 'low' | 'none' { if (!this.groups.has(id)) return 'none'; return this.showAllZones || this.current === id ? 'high' : 'low'; }

  /** โซนที่ผู้เล่นอยู่ (มีระยะกันสลับไปมา 4 m ที่แนวเขตโซน) */
  zoneFor(px: number) {
    if (this.current) {
      const z = ZONES.find((zz) => zz.id === this.current);
      if (z && px > z.x0 - 4 && px < z.x1 + 4) return z.id;
    }
    return this.zoneAt(px).id;
  }

  /**
   * เข้าโซน: สร้างโซนนั้นและโซนข้างเคียง ตั้งระดับรายละเอียด แล้วรอไฟล์ GLB ที่ยังโหลดค้าง (เรียกขณะแสดงหน้าโหลด)
   * onProgress(0..1)
   */
  async enter(id: string, onProgress: (p: number, text: string) => void, nextFrame: () => Promise<void>) {
    const i = ZONES.findIndex((z) => z.id === id);
    const list = [id, ZONES[i - 1]?.id, ZONES[i + 1]?.id].filter(Boolean) as string[];
    let k = 0;
    for (const z of list) {
      if (!this.loaded.has(z)) { onProgress(0.05 + (k / list.length) * 0.45, z === id ? 'กำลังสร้างพื้นที่...' : 'กำลังสร้างพื้นที่รอบข้าง (ความละเอียดต่ำ)...'); await nextFrame(); this.ensure(z); }
      k++;
    }
    this.setFocus(id);
    // รอไฟล์โมเดลที่ยังโหลดอยู่ (สูงสุด 12 วินาที)
    const t0 = performance.now();
    const pend = pendingAssetLoads();
    const total = pend.length;
    if (total) {
      let done = 0;
      onProgress(0.5, `กำลังโหลดโมเดล 3 มิติ (0/${total})...`);
      await Promise.race([
        Promise.all(pend.map((p) => p.catch(() => undefined).then(() => { done++; onProgress(0.5 + (done / total) * 0.4, `กำลังโหลดโมเดล 3 มิติ (${done}/${total})...`); }))),
        new Promise((r) => setTimeout(r, 12000)),
      ]);
    }
    // วัตถุที่เพิ่งโหลดเสร็จ: จัดระดับรายละเอียดอีกครั้ง
    this.setFocus(id);
    onProgress(0.95, 'กำลังเตรียมกราฟิก...');
    console.info(`[Zone] เข้า Zone ${id} (โหลด ${total} ไฟล์ ${(performance.now() - t0).toFixed(0)} ms)`);
  }

  /** เรียกทุกเฟรม: ซ่อน Zone ที่ไกลเกินระยะมองเห็น และจัดรายละเอียดของวัตถุที่โหลดเสร็จทีหลังในโซนความละเอียดต่ำ */
  update(px: number, dt = 0) {
    this.lowTimer -= dt;
    if (this.lowTimer <= 0 && this.current && !this.showAllZones) {
      this.lowTimer = 1.5;
      for (const [zid, g] of this.groups) if (zid !== this.current) this.setLow(g, true);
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
    this.setFocus(this.current);
  }

  zoneAt(x: number) { return ZONES.find((z) => x >= z.x0 && x < z.x1) ?? ZONES[0]; }
}
