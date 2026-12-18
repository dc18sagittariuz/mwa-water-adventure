import * as THREE from 'three';
import { ROAD_PATH } from '../config/worldLayout';
import { StaticBuilder } from '../world/StaticBuilder';
import type { CollisionWorld } from '../physics/Collision';
import { placeModels, type ModelPlacement } from '../world/MeshyModels';
import { lampPost } from './buildings';

/**
 * เสาไฟถนน (โมเดล Meshy "Street Lamp" ของผู้ใช้) ใช้ทุกโซน
 * ไฟล์ปรับให้ยาวแกน X = 1: เสาอยู่ที่ x = +0.295 แขนโคมยื่นไปทาง -X สูง 2.79 เท่าของความยาวแกน X
 * วางให้เสาอยู่ตรงพิกัดเดิม (collider เดิม) และหันโคมเข้าหาถนนหลักที่ใกล้ที่สุด
 * ถ้าโหลดโมเดลไม่ได้ ใช้เสาไฟแบบเดิม (lampPost)
 */
const LAMP_H = 5;
const LAMP_S = LAMP_H / 2.79;
const POLE_X = 0.295;

export function streetLamps(parent: THREE.Object3D, col: CollisionWorld, pts: [number, number][], h: (x: number, z: number) => number, name = 'street_lamps') {
  const legacyB = new StaticBuilder();
  const list: ModelPlacement[] = pts.map(([x, z]) => {
    const y = h(x, z);
    lampPost(legacyB, col, x, y, z);
    let best = ROAD_PATH[0], bd = Infinity;
    for (const p of ROAD_PATH) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = p; } }
    const dx = best[0] - x, dz = best[1] - z;
    // แขนโคม (-X ของไฟล์) หันไปทาง (dx, dz): หมุนรอบแกน Y แล้ว (-1, 0, 0) → (-cos ry, 0, sin ry)
    const ry = bd > 1e-3 ? Math.atan2(dz, -dx) : 0;
    // เลื่อนจุดกึ่งกลางไฟล์ให้ตัวเสาตรงพิกัดที่กำหนด
    const ox = POLE_X * LAMP_S * Math.cos(ry), oz = -POLE_X * LAMP_S * Math.sin(ry);
    return { x: x - ox, y: y - 0.03, z: z - oz, ry, s: LAMP_S };
  });
  // เพิ่มกลุ่มเข้าฉากตั้งแต่ตอนสร้างโซน (กรอบพิกัดของโซนมีผลเฉพาะตอนนี้) แล้วค่อยใส่โมเดลที่โหลดเสร็จทีหลัง
  const g = new THREE.Group();
  g.name = name;
  parent.add(g);
  void placeModels(g, 'street_lamp', list, { name: `${name}_meshy` }).then((m) => {
    if (m) return;
    const mesh = legacyB.build(`${name}_legacy`);
    if (mesh) g.add(mesh);
  });
}
