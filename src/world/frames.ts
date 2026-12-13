/**
 * World Map V3 — กรอบอ้างอิงของโซน
 * โค้ดสร้างฉากของแต่ละโซนเขียนด้วยพิกัดเดิมของโซน (legacy) ส่วนระบบกลางของเกมทำงานด้วยพิกัดโลก
 * ไฟล์นี้ห่อระบบกลางให้แปลง legacy → world อัตโนมัติ (ผูกถาวรกับโซน จึงใช้ได้ทั้งตอนสร้างและใน callback แบบ async)
 *
 * - วัตถุ 3 มิติที่โซนเพิ่มเข้า scene: ZoneManager ใส่ไว้ในกลุ่มที่เลื่อนตาม offset ของโซน
 * - วัตถุที่ระบบกลางวางด้วยพิกัดโลกแล้ว (NPC, ของสะสม, ผืนน้ำ) ติด userData.worldSpace = true
 */
import * as THREE from 'three';
import type { CollisionWorld } from '../physics/Collision';
import type { InteractionSystem, Interactable } from '../core/Interactions';
import type { CollectibleSystem } from './Collectibles';
import type { WaterSystem } from './Water';
import type { ZoneContext } from '../zones/ZoneContext';
import type { ZoneFrame } from './config/zoneDefinitions';
import { worldHeight } from './Terrain';

/** ห่อวัตถุ: เมธอดอื่นทำงานกับวัตถุจริง (this = ตัวจริง) เฉพาะเมธอดใน overrides ที่แปลงพิกัด */
function wrap<T extends object>(obj: T, overrides: Partial<Record<keyof T, unknown>> & Record<string, unknown>): T {
  return new Proxy(obj, {
    get(t, k) {
      if (k in overrides) return (overrides as Record<string | symbol, unknown>)[k];
      const v = Reflect.get(t, k, t);
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) { return Reflect.set(t, k, v, t); },
  });
}

export function frameCollision(col: CollisionWorld, f: ZoneFrame): CollisionWorld {
  const { ox, oy, oz } = f;
  const addBox: CollisionWorld['addBox'] = (x0, y0, z0, x1, y1, z1, id) => col.addBox(x0 + ox, y0 + oy, z0 + oz, x1 + ox, y1 + oy, z1 + oz, id);
  return wrap(col, {
    addBox,
    addBoxCentered: ((x, y, z, w, h, d, id) => addBox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, id)) as CollisionWorld['addBoxCentered'],
    addCyl: ((x, z, r, minY, maxY, id) => col.addCyl(x + ox, z + oz, r, minY + oy, maxY + oy, id)) as CollisionWorld['addCyl'],
    addBlocker: ((b) => col.addBlocker((x, z) => b(x - ox, z - oz))) as CollisionWorld['addBlocker'],
    groundHeight: ((x, z, feetY, r) => col.groundHeight(x + ox, z + oz, feetY + oy, r) - oy) as CollisionWorld['groundHeight'],
    collides: ((x, z, feetY, height, r) => col.collides(x + ox, z + oz, feetY + oy, height, r)) as CollisionWorld['collides'],
    query: ((x, z, r) => col.query(x + ox, z + oz, r)) as CollisionWorld['query'],
    terrainHeight: (x: number, z: number) => worldHeight(x + ox, z + oz) - oy,
  });
}

export function frameInteractions(inter: InteractionSystem, f: ZoneFrame): InteractionSystem {
  const { ox, oy, oz } = f;
  return wrap(inter, {
    add: (i: Interactable) => { i.pos.set(i.pos.x + ox, i.pos.y + oy, i.pos.z + oz); return inter.add(i); },
    near: (x: number, z: number, r: number) => inter.near(x + ox, z + oz, r),
    // รายการจุดโต้ตอบในพิกัดของโซน (ใช้ตอนวางของตกแต่งไม่ให้ทับจุดโต้ตอบ) — อ่านค่า ณ ตอนเรียก
    get all() { return inter.all.map((i) => ({ ...i, pos: i.pos.clone().set(i.pos.x - ox, i.pos.y - oy, i.pos.z - oz) })); },
  });
}

export function frameCollectibles(c: CollectibleSystem, f: ZoneFrame): CollectibleSystem {
  const { ox, oy, oz } = f;
  return wrap(c, {
    addTrash: ((i, x, y, z, vis) => c.addTrash(i, x + ox, y + oy, z + oz, vis)) as CollectibleSystem['addTrash'],
    addDrop: ((i, x, y, z) => c.addDrop(i, x + ox, y + oy, z + oz)) as CollectibleSystem['addDrop'],
    addTool: ((i, x, y, z) => c.addTool(i, x + ox, y + oy, z + oz)) as CollectibleSystem['addTool'],
  });
}

/** ผืนน้ำของโซน: ใส่ในกลุ่มที่เลื่อนตาม offset (ลูกศรทิศทางน้ำที่ขยับตามพิกัดเดิมจึงยังถูกต้อง) */
export function frameWater(water: WaterSystem, f: ZoneFrame, scene: THREE.Object3D): WaterSystem {
  const g = new THREE.Group();
  g.name = `water_${f.zone}`;
  g.position.set(f.ox, f.oy, f.oz);
  g.userData.worldSpace = true;
  scene.add(g);
  const p = Object.create(water) as WaterSystem;
  p.target = g;
  return p;
}

/** ZoneContext ที่ผูกกับกรอบอ้างอิงของโซน */
export function frameContext(ctx: ZoneContext, f: ZoneFrame): ZoneContext {
  const pp = ctx.playerPos;
  return {
    ...ctx,
    col: frameCollision(ctx.col, f),
    inter: frameInteractions(ctx.inter, f),
    collectibles: frameCollectibles(ctx.collectibles, f),
    water: frameWater(ctx.water, f, ctx.scene),
    playerPos: pp ? () => { const p = pp(); return { x: p.x - f.ox, z: p.z - f.oz }; } : undefined,
  };
}
