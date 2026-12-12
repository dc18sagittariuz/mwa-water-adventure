import type { StaticBuilder } from '../world/StaticBuilder';
import type { CollisionWorld } from '../physics/Collision';

/**
 * อาคารสไตล์การ์ตูน: ฐาน ผนัง หน้าต่าง ประตู กันสาด และหลังคาจั่ว
 * door: ทิศของประตู ('s' = +z, 'n' = -z, 'e' = +x, 'w' = -x)
 */
export function building(sb: StaticBuilder, col: CollisionWorld, o: {
  x: number; z: number; w: number; d: number; h: number; y?: number;
  wall: string; roof: string; trim?: string; door?: 's' | 'n' | 'e' | 'w'; roofType?: 'gable' | 'flat';
  windowColor?: string;
}) {
  const y = o.y ?? 0;
  const trim = o.trim ?? '#ffffff';
  const win = o.windowColor ?? '#90caf9';
  // ฐานรากจมลงดินเล็กน้อย
  sb.box(o.w + 0.6, 0.6, o.d + 0.6, '#b0bec5', o.x, y - 0.4, o.z);
  sb.box(o.w, o.h, o.d, o.wall, o.x, y, o.z);
  // แถบคาด
  sb.box(o.w + 0.1, 0.25, o.d + 0.1, trim, o.x, y + o.h - 0.25, o.z);
  sb.box(o.w + 0.1, 0.2, o.d + 0.1, trim, o.x, y + 0.2, o.z);
  // หน้าต่างทั้ง 4 ด้าน
  const nW = Math.max(1, Math.floor(o.w / 3)), nD = Math.max(1, Math.floor(o.d / 3));
  const wy = y + o.h * 0.5;
  for (let i = 0; i < nW; i++) {
    const wx = o.x - o.w / 2 + (o.w / nW) * (i + 0.5);
    for (const s of [-1, 1]) {
      if ((o.door === 's' && s === 1 || o.door === 'n' && s === -1) && i === Math.floor(nW / 2)) continue;
      sb.box(1.2, 1.1, 0.1, trim, wx, wy - 0.6, o.z + s * (o.d / 2 + 0.02));
      sb.box(1.0, 0.9, 0.12, win, wx, wy - 0.5, o.z + s * (o.d / 2 + 0.03));
    }
  }
  for (let i = 0; i < nD; i++) {
    const wz = o.z - o.d / 2 + (o.d / nD) * (i + 0.5);
    for (const s of [-1, 1]) {
      if ((o.door === 'e' && s === 1 || o.door === 'w' && s === -1) && i === Math.floor(nD / 2)) continue;
      sb.box(0.1, 1.1, 1.2, trim, o.x + s * (o.w / 2 + 0.02), wy - 0.6, wz);
      sb.box(0.12, 0.9, 1.0, win, o.x + s * (o.w / 2 + 0.03), wy - 0.5, wz);
    }
  }
  // ประตูและกันสาด
  if (o.door) {
    const dz = o.door === 's' ? o.d / 2 : o.door === 'n' ? -o.d / 2 : 0;
    const dx = o.door === 'e' ? o.w / 2 : o.door === 'w' ? -o.w / 2 : 0;
    const sx = Math.sign(dx), sz = Math.sign(dz);
    const alongX = o.door === 's' || o.door === 'n';
    sb.box(alongX ? 1.6 : 0.12, 2.3, alongX ? 0.12 : 1.6, '#5d4037', o.x + dx + sx * 0.04, y, o.z + dz + sz * 0.04);
    sb.box(alongX ? 0.12 : 0.1, 0.12, alongX ? 0.1 : 0.12, '#ffd54f', o.x + dx + sx * 0.12 + (alongX ? 0.5 : 0), y + 1.1, o.z + dz + sz * 0.12 + (alongX ? 0 : 0.5));
    sb.box(alongX ? 2.6 : 1.2, 0.15, alongX ? 1.2 : 2.6, o.roof, o.x + dx + sx * 0.6, y + 2.7, o.z + dz + sz * 0.6);
    sb.box(alongX ? 2.2 : 1.4, 0.15, alongX ? 1.4 : 2.2, '#cfd8dc', o.x + dx + sx * 0.7, y - 0.05, o.z + dz + sz * 0.7);
  }
  // หลังคา
  if (o.roofType === 'flat') {
    sb.box(o.w + 0.8, 0.35, o.d + 0.8, o.roof, o.x, y + o.h, o.z);
  } else if (o.w >= o.d) {
    sb.gableRoof(o.w + 1, o.d + 1.4, Math.min(3, o.d * 0.45), o.roof, o.x, y + o.h, o.z);
  } else {
    sb.gableRoof(o.d + 1, o.w + 1.4, Math.min(3, o.w * 0.45), o.roof, o.x, y + o.h, o.z, Math.PI / 2);
  }
  col.addBox(o.x - o.w / 2, y - 1, o.z - o.d / 2, o.x + o.w / 2, y + o.h + 3, o.z + o.d / 2);
}

/** ม้านั่ง */
export function bench(sb: StaticBuilder, col: CollisionWorld, x: number, y: number, z: number, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  sb.add(BOXG, '#8d6e63', x, y + 0.5, z, 0, ry, 0, 1.8, 0.1, 0.5);
  sb.add(BOXG, '#8d6e63', x - s * 0.25, y + 0.85, z - c * 0.25, 0, ry, 0, 1.8, 0.4, 0.08);
  for (const k of [-0.75, 0.75]) sb.add(BOXG, '#5d4037', x + c * k, y + 0.25, z - s * k, 0, ry, 0, 0.1, 0.5, 0.45);
  col.addCyl(x, z, 0.8, y - 0.5, y + 0.6);
}

/** เสาไฟริมทาง */
export function lampPost(sb: StaticBuilder, col: CollisionWorld, x: number, y: number, z: number) {
  col.addBox(x - 0.3, y - 1, z - 0.3, x + 0.3, y + 4.3, z + 0.3);
  sb.cyl(0.08, 4, '#455a64', x, y, z, 6);
  sb.box(0.5, 0.2, 0.5, '#455a64', x, y + 4, z);
  sb.box(0.4, 0.25, 0.4, '#fff9c4', x, y + 3.8, z);
}

/** เพิ่ม collider ให้ป้าย (กันผู้เล่นเดินทะลุ และกันกล้องทะลุ) */
export function signColliders(col: CollisionWorld, signs: THREE.Object3D[]) {
  const box = new THREE.Box3();
  for (const s of signs) {
    s.updateMatrixWorld(true);
    box.setFromObject(s);
    col.addBox(box.min.x, box.min.y - 4, box.min.z, box.max.x, box.max.y, box.max.z);
  }
}

import * as THREE from 'three';
const BOXG = new THREE.BoxGeometry(1, 1, 1);
