import * as THREE from 'three';
import { loadGLB } from '../assets/GLBAssets';

/**
 * โมเดลสิ่งก่อสร้าง Meshy ของผู้ใช้ (World Map V3 Phase 3)
 * ไฟล์ต้นฉบับ 0.5–2 ล้านสามเหลี่ยม 44–76 MB → weld + simplify + texture WebP (gltf-transform)
 *   *_lod0.glb: 20–34k สามเหลี่ยม texture 1024 (PBR: baseColor + normal + metallicRoughness)
 *   *_lod1.glb: 4–14k สามเหลี่ยม texture 512 (ระยะไกล และกราฟิกระดับต่ำ)
 * โมเดลไม่มีหน่วยจริง (กรอบ ~±1) จึงปรับขนาดจากกรอบให้ความยาวแกน X เท่ากับ size เมตร และวางฐานที่ y = 0
 */
export type MeshyPropName = 'stone_bridge' | 'hydro_plant' | 'floating_island' | 'dark_wood_dock';
const path = (n: MeshyPropName, lod: 0 | 1) => `assets/environment/meshy_props/${n}_lod${lod}.glb`;

export interface PropPlacement { x: number; y: number; z: number; ry?: number; size: number; lodDist?: number; low?: boolean; name?: string }

function normalized(src: THREE.Object3D, size: number) {
  const o = src.clone(true);
  const box = new THREE.Box3().setFromObject(o);
  const s = size / Math.max(1e-6, box.max.x - box.min.x);
  const wrap = new THREE.Group();
  o.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  o.scale.setScalar(s);
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  wrap.add(o);
  return wrap;
}

/** วางโมเดลพร้อม LOD 2 ระดับ (กราฟิกต่ำใช้ LOD1 อย่างเดียว) คืนค่า null ถ้าโหลดไม่ได้ */
export async function placeMeshyProp(parent: THREE.Object3D, n: MeshyPropName, p: PropPlacement): Promise<THREE.Object3D | null> {
  const root = new THREE.LOD();
  root.name = p.name ?? `meshy_${n}`;
  root.position.set(p.x, p.y, p.z);
  root.rotation.y = p.ry ?? 0;
  try {
    const l1 = await loadGLB(path(n, 1));
    if (!p.low) {
      try { const l0 = await loadGLB(path(n, 0)); root.addLevel(normalized(l0.scene, p.size), 0); } catch { /* ใช้ LOD1 แทน */ }
    }
    root.addLevel(normalized(l1.scene, p.size), p.low ? 0 : p.lodDist ?? 70);
  } catch (e) {
    console.warn(`[assets] โหลด ${n} ไม่สำเร็จ`, e);
    return null;
  }
  parent.add(root);
  return root;
}

/** ขนาดกรอบของโมเดลหลังปรับขนาด (ใช้วาง collider) — สัดส่วนจากกรอบของไฟล์ (x, y, z) */
export const PROP_ASPECT: Record<MeshyPropName, [number, number, number]> = {
  stone_bridge: [1.904, 1.166, 0.558],
  hydro_plant: [1.899, 1.055, 1.530],
  floating_island: [1.884, 0.297, 1.894],
  /** ไฟล์เดียว (dark_wood_dock_lod1.glb 11k tris) ใช้ low: true เสมอ */
  dark_wood_dock: [1.331, 0.851, 1.9],
};

/**
 * ความสูงผิวทางเดินของสะพานตามความยาว (หน่วยเมตร จากฐานของโมเดล) วัดด้วยการยิงรังสีลงบนแนวกลางสะพาน
 * ใช้สร้างพื้นผิวเดินได้ (col.addSurface) ให้ตรงกับรูปทรงโค้งของโมเดลจริง
 */
export function measureDeck(root: THREE.LOD, size: number, samples = 41, axis: 'x' | 'z' = 'x'): number[] {
  const lvl = root.levels[root.levels.length - 1].object;
  lvl.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rc = new THREE.Raycaster();
  rc.layers.enableAll(); // วัดได้แม้ชิ้นนั้นถูกซ่อนด้วย layer (ไกลเกินระยะมองเห็น/ความละเอียดต่ำ)
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    const lx = -size / 2 + (i / (samples - 1)) * size;
    const o = (axis === 'x' ? new THREE.Vector3(lx, 60, 0) : new THREE.Vector3(0, 60, lx)).applyMatrix4(root.matrixWorld);
    rc.set(o, new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObject(lvl, true)[0];
    out.push(hit ? hit.point.clone().applyMatrix4(inv).y : 0);
  }
  return out;
}
