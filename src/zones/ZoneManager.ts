import type { ZoneContext } from './ZoneContext';
import { buildBaseWorld, buildZoneBase } from './BaseWorld';
import { buildZoneA } from './ZoneA';
import { buildZoneB } from './ZoneB';
import { buildZoneC } from './ZoneC';
import { buildZoneD } from './ZoneD';
import { buildZoneE } from './ZoneE';
import { buildZoneF } from './ZoneF';
import * as THREE from 'three';
import { ZONE_DEFS, ZONE_ORDER, ZONE_WORLD_RECTS, distToRect, frameOf, zoneDef, type ZoneDef, type ZoneId } from '../world/config/zoneDefinitions';
import { frameContext } from '../world/frames';
import { setTerrainFrame } from '../world/Terrain';
import { GRAPHICS_PRESETS } from '../config/settings';
import { pendingAssetLoads } from '../assets/GLBAssets';

/** layer สำหรับรายละเอียดที่ซ่อนในโซนความละเอียดต่ำ (กล้องและเงาวาดเฉพาะ layer 0) */
export const LOW_DETAIL_LAYER = 1;
/** layer ของวัตถุที่อยู่ไกลเกินหมอก (มองไม่เห็นอยู่แล้ว) กล้องจึงข้ามการวาด */
export const FAR_CULL_LAYER = 2;
const _c = new THREE.Vector3();
/** วัตถุที่เล็กกว่านี้ (รัศมี เมตร) ถือเป็นรายละเอียด: ของประดับ หญ้า พุ่มไม้ ป้าย ตัวละคร */
const DETAIL_RADIUS = 2.5;
/** ระยะกันสลับโซนไปมาที่แนวเขต (เมตร) */
const ZONE_HYSTERESIS = 6;
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();

const BUILDERS: Record<ZoneId, (ctx: ZoneContext) => void> = { A: buildZoneA, B: buildZoneB, C: buildZoneC, D: buildZoneD, E: buildZoneE, F: buildZoneF };

/**
 * โหลดทรัพยากรแต่ละ Zone เมื่อจำเป็น:
 * Zone A สร้างตอนเริ่มเกม โซนอื่นสร้างระหว่างหน้าโหลดเมื่อผู้เล่นเข้าโซนข้างเคียง (enter) หรือเมื่อโหลดเซฟ/วาร์ป
 *
 * V3: แต่ละโซนสร้างในกรอบพิกัดเดิม แล้ววางลงบนเกาะด้วย offset (ดู world/config/zoneDefinitions.ts)
 *   zone_X (กลุ่มหลัก ไม่เลื่อน)
 *     ├─ zone_X_local (เลื่อนตาม offset) ← วัตถุที่โค้ดของโซนเพิ่มเข้า scene ด้วยพิกัดเดิม
 *     └─ วัตถุ worldSpace (NPC ของสะสม ผืนน้ำของโซน) ที่ระบบกลางวางด้วยพิกัดโลกแล้ว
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
    // โซนที่ยังไม่ปลดล็อก: เดินเข้าพื้นที่โซนไม่ได้ (ประตูที่ทางเข้าเป็นตัวบอก) ไม่มีรั้วสี่เหลี่ยมล้อมโซน
    this.ctx.col.addBlocker((x, z) => this.lockedAt(x, z) !== null);
    this.ensure('A');
  }

  isUnlocked(id: string) { return id === 'A' || this.ctx.state.data.unlockedZones.includes(id); }

  /** โซนที่ยังล็อกอยู่ ณ จุดนี้ (null = เดินได้) */
  lockedAt(x: number, z: number): ZoneDef | null {
    for (const zd of ZONE_DEFS) {
      if (this.isUnlocked(zd.id)) continue;
      const r = ZONE_WORLD_RECTS[zd.id];
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return zd;
    }
    return null;
  }

  ensure(id: string) {
    if (this.loaded.has(id)) return;
    const build = BUILDERS[id as ZoneId];
    if (!build) return;
    const t0 = performance.now();
    // สร้างโซนก่อนหน้าก่อน (ถ้ามี) เพราะโค้ดบางโซนใช้ข้อมูลของโซนก่อนหน้า
    const prev = { D: 'C', E: 'D', F: 'E' }[id];
    if (prev) this.ensure(prev);
    const scene = this.ctx.scene;
    const before = new Set(scene.children);
    const frame = frameOf(id);
    const zctx = frameContext(this.ctx, frame);
    setTerrainFrame(frame);
    try {
      buildZoneBase(zctx, id as ZoneId);
      build(zctx);
    } finally {
      setTerrainFrame(null);
    }
    this.loaded.add(id);
    {
      const g = new THREE.Group();
      g.name = `zone_${id}`;
      const local = new THREE.Group();
      local.name = `zone_${id}_local`;
      local.position.set(frame.ox, frame.oy, frame.oz);
      g.add(local);
      for (const o of [...scene.children]) if (!before.has(o)) (o.userData.worldSpace ? g : local).add(o);
      scene.add(g);
      g.updateMatrixWorld(true);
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
  private farTimer = 0;
  private farX = 0;
  private farZ = 0;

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

  /**
   * โซนที่ผู้เล่นอยู่ (พิกัดโลก 2 มิติ): โซนที่ใกล้ที่สุดในบรรดาโซนที่ปลดล็อกแล้ว
   * มีระยะกันสลับไปมา ZONE_HYSTERESIS ที่แนวเขต (พื้นที่ป่าระหว่างโซนนับเป็นของโซนที่ใกล้กว่า)
   */
  zoneFor(px: number, pz: number) {
    const cand = ZONE_DEFS.filter((z) => this.isUnlocked(z.id));
    let best = cand[0], bd = Infinity;
    for (const z of cand) { const d = distToRect(ZONE_WORLD_RECTS[z.id], px, pz); if (d < bd) { bd = d; best = z; } }
    if (this.current && this.current !== best.id && this.isUnlocked(this.current)) {
      const dc = distToRect(ZONE_WORLD_RECTS[this.current as ZoneId], px, pz);
      if (dc < bd + ZONE_HYSTERESIS) return this.current;
    }
    return best.id;
  }

  /** โซนข้างเคียงบนเกาะ (ตามลำดับเนื้อเรื่องและตามที่ตั้ง) */
  static neighbors(id: string): string[] {
    const near: Record<string, string[]> = { A: ['B'], B: ['A', 'C'], C: ['B', 'D', 'E'], D: ['C', 'F'], E: ['C', 'D', 'F'], F: ['E', 'D'] };
    return near[id] ?? [];
  }

  /**
   * เข้าโซน: สร้างโซนนั้นและโซนข้างเคียง ตั้งระดับรายละเอียด แล้วรอไฟล์ GLB ที่ยังโหลดค้าง (เรียกขณะแสดงหน้าโหลด)
   * onProgress(0..1)
   */
  async enter(id: string, onProgress: (p: number, text: string) => void, nextFrame: () => Promise<void>) {
    const order = ZONE_ORDER as string[];
    const list = [id, ...ZoneManager.neighbors(id).filter((n) => this.isUnlocked(n) || order.indexOf(n) === order.indexOf(id) + 1)];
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
  update(px: number, pz: number, dt = 0) {
    this.lowTimer -= dt;
    if (this.lowTimer <= 0 && this.current && !this.showAllZones) {
      this.lowTimer = 1.5;
      for (const [zid, g] of this.groups) if (zid !== this.current) this.setLow(g, true);
    }
    const far = GRAPHICS_PRESETS[this.ctx.quality].drawDistance + 20;
    for (const [id, g] of this.groups) g.visible = this.showAllZones || distToRect(ZONE_WORLD_RECTS[id as ZoneId], px, pz) < far;
    this.farTimer -= dt;
    // วาร์ป/เกิดใหม่ไกล ๆ: คำนวณใหม่ทันที ไม่ให้ของใกล้ตัวหายไปครู่หนึ่ง
    if (Math.hypot(px - this.farX, pz - this.farZ) > 15) this.farTimer = 0;
    if (this.farTimer <= 0 && !this.showAllZones) {
      this.farTimer = 0.5; this.farX = px; this.farZ = pz;
      this.cullFar(this.ctx.scene, px, pz, far);
    }
  }

  /**
   * วัตถุทั้งชิ้นที่อยู่ไกลเกินหมอก (ขอบใกล้สุดเลยระยะ far) ย้ายไป FAR_CULL_LAYER เพื่อไม่ต้องวาด
   * ทั้งฉาก (โซน พื้นที่ป่า ของกลาง) เพราะโซนที่ผู้เล่นอยู่มักกว้างกว่าระยะหมอก การซ่อนทั้งโซนจึงไม่พอ
   * ใช้ layer แทน .visible เหมือน setLow จึงไม่กระทบสถานะเกม
   */
  private cullFar(root: THREE.Object3D, px: number, pz: number, far: number) {
    root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry || m.frustumCulled === false) return;
      const im = o as THREE.InstancedMesh;
      let sphere: THREE.Sphere | null;
      if (im.isInstancedMesh) { if (!im.boundingSphere) im.computeBoundingSphere(); sphere = im.boundingSphere; }
      else { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); sphere = m.geometry.boundingSphere; }
      if (!sphere || !Number.isFinite(sphere.radius)) return;
      _c.copy(sphere.center).applyMatrix4(o.matrixWorld);
      const d = Math.hypot(_c.x - px, _c.z - pz) - sphere.radius * o.matrixWorld.getMaxScaleOnAxis();
      if (d > far) {
        if (o.layers.mask === 1) { o.layers.set(FAR_CULL_LAYER); o.userData.farCull = true; }
      } else if (o.userData.farCull) {
        if (o.layers.mask === 1 << FAR_CULL_LAYER) o.layers.set(0);
        o.userData.farCull = false;
      }
    });
  }

  /** คืนวัตถุที่ถูกซ่อนเพราะอยู่ไกล (ก่อนฉากที่กล้องบินไปไกลจากผู้เล่น) */
  private uncullAll() {
    this.ctx.scene.traverse((o) => {
      if (!o.userData.farCull) return;
      if (o.layers.mask === 1 << FAR_CULL_LAYER) o.layers.set(0);
      o.userData.farCull = false;
    });
  }

  /** แสดงทุกโซน (ใช้ในฉากจบที่กล้องเคลื่อนผ่านทั้งเส้นทาง) */
  showAll(on: boolean) {
    this.showAllZones = on;
    if (on) { this.uncullAll(); for (const g of this.groups.values()) g.visible = true; }
    this.setFocus(this.current);
  }

  /** โซนที่ใกล้ตำแหน่งนี้ที่สุด (ใช้แสดงชื่อบน HUD) */
  zoneAt(x: number, z: number): ZoneDef {
    let best = ZONE_DEFS[0], bd = Infinity;
    for (const zd of ZONE_DEFS) { const d = distToRect(ZONE_WORLD_RECTS[zd.id], x, z); if (d < bd) { bd = d; best = zd; } }
    return best;
  }
  def(id: string) { return zoneDef(id); }
}
