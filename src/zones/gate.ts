import * as THREE from 'three';
import { GATE_WING } from '../config/worldLayout';
import { terrainHeight } from '../world/Terrain';
import { addFence, createSign } from '../world/Props';
import type { StaticBuilder } from '../world/StaticBuilder';
import type { ZoneContext } from './ZoneContext';

/**
 * รั้วกั้นตลอดแนว x พร้อมไม้กั้นทางเข้าที่ยกขึ้นเองเมื่อปลดล็อกโซน
 * V3: ประตูอยู่ที่ทางเข้าฝั่งตะวันตกของ Zone E และ Zone F (สร้างพร้อมโซนนั้น) รั้วเหลือเพียงปีกสั้นข้างประตู
 */
export function zoneGate(ctx: ZoneContext, sb: StaticBuilder, signs: THREE.Object3D[], o: {
  x: number; gate: { z0: number; z1: number }; zone: string; color: string;
  label: string; lockedMsg: string; signTitle: string; signSub: string;
}) {
  const { scene, col, inter, state } = ctx;
  const h = terrainHeight;
  const dx = o.x;
  for (const [z0, z1] of [[o.gate.z0 - GATE_WING, o.gate.z0], [o.gate.z1, o.gate.z1 + GATE_WING]] as [number, number][]) {
    addFence(sb, dx, z0, dx, z1, h, '#eceff1', 2.5, 1.3);
    col.addBox(dx - 0.25, -5, z0, dx + 0.25, 4, z1);
  }
  for (const z of [o.gate.z0 - 1, o.gate.z1 + 1]) sb.rbox(1.4, 3, 1.4, '#ffffff', dx, h(dx, z), z, 0, 0.12);
  const arm = new THREE.Group();
  arm.position.set(dx, h(dx, o.gate.z0 - 1) + 1.8, o.gate.z0 - 1);
  const mats = [new THREE.MeshStandardMaterial({ color: o.color }), new THREE.MeshStandardMaterial({ color: '#ffffff' })];
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.85), mats[i % 2]);
    seg.position.z = 0.9 + i * 1.85;
    seg.castShadow = true;
    arm.add(seg);
  }
  scene.add(arm);
  const gateCol = col.addBox(dx - 0.3, -2, o.gate.z0, dx + 0.3, 5, o.gate.z1, `zone_${o.zone.toLowerCase()}_gate`);
  let ang = 0;
  const unlocked = () => state.data.unlockedZones.includes(o.zone);
  ctx.animators.push((dt) => {
    const target = unlocked() ? -1.35 : 0;
    ang += (target - ang) * (1 - Math.exp(-dt * 3));
    arm.rotation.x = ang;
    gateCol.enabled = !unlocked();
  });
  inter.add({
    id: `zone_${o.zone.toLowerCase()}_gate`, tag: 'gate', pos: new THREE.Vector3(dx - 1, 0, (o.gate.z0 + o.gate.z1) / 2), radius: 4, enabled: () => !unlocked(),
    label: () => o.label,
    onInteract: () => ctx.ui.aqua(o.lockedMsg),
  });
  signs.push(createSign(sb, o.signTitle, o.signSub, dx - 3, h(dx - 3, 38.5), 38.5, -0.5, { bg: o.color, w: 3.8 }));
}
