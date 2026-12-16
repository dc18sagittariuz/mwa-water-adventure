import * as THREE from 'three';
import type { CollisionWorld } from '../physics/Collision';
import { StaticBuilder } from './StaticBuilder';
import { placeModels } from './MeshyModels';

/** ตำแหน่งตู้จุดความรู้ (หน้าจอหันไป +z เมื่อ ry = 0) */
export interface KioskSpot { x: number; y: number; z: number; color: string; ry?: number }

/** ตู้กว้าง 0.95 m สูงราว 1.7 m */
const KIOSK_S = 0.95;

/**
 * ตู้จุดความรู้แบบจอสัมผัส (โมเดล Meshy) แทนเสาป้ายเล็ก
 * ถ้าโหลดโมเดลไม่ได้ จะวาดเสาและแผ่นป้ายสีแบบเดิมแทน
 */
export function infoKiosks(parent: THREE.Object3D, col: CollisionWorld | null, spots: KioskSpot[], name: string) {
  const g = new THREE.Group();
  g.name = name;
  parent.add(g);
  for (const p of spots) {
    if (!col) continue;
    const c = Math.cos(p.ry ?? 0), s = Math.sin(p.ry ?? 0);
    const hx = Math.abs(c) * 0.45 + Math.abs(s) * 0.28, hz = Math.abs(s) * 0.45 + Math.abs(c) * 0.28;
    col.addBox(p.x - hx, p.y - 1, p.z - hz, p.x + hx, p.y + 1.7, p.z + hz);
  }
  void placeModels(g, 'info_kiosk', spots.map((p) => ({ x: p.x, y: p.y, z: p.z, ry: p.ry ?? 0, s: KIOSK_S }))).then((m) => {
    if (m) return;
    const sb = new StaticBuilder();
    for (const p of spots) {
      sb.box(0.12, 1.1, 0.12, '#90a4ae', p.x, p.y, p.z);
      sb.add(new THREE.BoxGeometry(1, 1, 1), p.color, p.x, p.y + 1.25, p.z, -0.4, p.ry ?? 0, 0, 0.9, 0.6, 0.06);
    }
    const mesh = sb.build(`${name}_legacy`);
    if (mesh) g.add(mesh);
  });
  return g;
}
