import * as THREE from 'three';
import { loadGLB } from '../assets/GLBAssets';

/**
 * โมเดล Meshy ชุดที่ 7 ของผู้ใช้ (หมู่บ้าน ห้องแล็บ สถานีสูบ)
 * ต้นฉบับ 8–273 MB (0.17–8 ล้านสามเหลี่ยม) → weld + simplify (meshoptimizer) + texture WebP + quantize (gltf-transform 4.5)
 *   ของชิ้นเล็ก 4–8k สามเหลี่ยม texture 512–1024 (100–560 KB)
 *   อาคาร 20–42k สามเหลี่ยม texture 1024 (0.7–1.7 MB)
 * ไฟล์ไม่มีหน่วยจริง: ปรับให้ความยาวแกน X = 1 เมตร ฐานที่ y = 0 กึ่งกลาง x/z ที่ 0 แล้วขยายตาม s (ความยาวแกน X เป็นเมตร)
 * วัสดุ PBR เดิมของไฟล์ ตั้ง metalness = 0 (ไฟล์ Meshy ตั้งเป็น 1 ทำให้มืดเมื่อไม่มี env map)
 */
export type MeshyModelName =
  | 'water_tank' | 'hen_white' | 'hen_gold' | 'cat' | 'park_bench' | 'jar_tester'
  | 'pump_motor' | 'solar_panel' | 'hospital' | 'apartment' | 'pump_pavilion'
  // ชุดที่ 8
  | 'police' | 'city_building' | 'brick_house' | 'bungalow' | 'jp_house' | 'garage' | 'watchtower' | 'car'
  | 'microscope' | 'cat_orange' | 'cat_gray' | 'deer' | 'sheep' | 'tiger' | 'chemistry_set'
  | 'info_kiosk' | 'valve_assembly' | 'flow_meter' | 'water_fountain' | 'recycle_bin'
  | 'stone_tap' | 'wash_trough' | 'tap_station' | 'swing_set' | 'blossom_bush' | 'pink_hedge' | 'round_bush'
  // ชุดที่ 9
  | 'street_lamp' | 'leaking_pipe' | 'schoolhouse' | 'waterfall'
  // ชุดที่ 10
  | 'monitoring_station'
  // ชุดที่ 11: รถตู้ Citroën สีขาว (ลานจอดห้องปฏิบัติการ) และบอร์ดไม้แกะสลัก (บอร์ดชุมชน)
  | 'van' | 'notice_board'
  // ชุดที่ 12: ถ้ำคริสตัล และลานกางเต็นท์ (treasure_chest.glb มีหีบปิด/เปิดในไฟล์เดียว จึงโหลดแยกใน WildAreas)
  | 'cave_entrance' | 'campfire' | 'tent_orange' | 'tent_olive';

const path = (n: MeshyModelName) => `assets/environment/meshy_models/${n}.glb`;

/** สัดส่วนกรอบหลังปรับให้ x = 1: [สูง, ลึก] */
export const MODEL_ASPECT: Record<MeshyModelName, [number, number]> = {
  water_tank: [1.138, 1.0],
  hen_white: [2.241, 1.859],
  hen_gold: [2.206, 2.086],
  cat: [0.715, 0.611],
  park_bench: [0.475, 0.305],
  jar_tester: [0.51, 0.348],
  pump_motor: [0.733, 0.686],
  solar_panel: [0.518, 0.28],
  hospital: [0.629, 0.917],
  apartment: [1.901, 1.031],
  pump_pavilion: [0.488, 0.813],
  police: [0.583, 0.806],
  city_building: [0.8, 0.742],
  brick_house: [0.698, 1.098],
  bungalow: [0.839, 1.485],
  jp_house: [0.669, 1.057],
  garage: [0.602, 0.597],
  watchtower: [1.313, 0.489],
  car: [0.361, 0.403],
  microscope: [2.057, 1.829],
  cat_orange: [1.139, 0.672],
  cat_gray: [0.985, 1.073],
  deer: [1.324, 0.868],
  sheep: [1.959, 2.621],
  tiger: [2.488, 4.956],
  chemistry_set: [0.353, 0.327],
  info_kiosk: [1.81, 0.576],
  valve_assembly: [0.286, 0.187],
  flow_meter: [0.484, 0.341],
  water_fountain: [2.432, 0.944],
  recycle_bin: [1.606, 1.008],
  stone_tap: [2.145, 1.293],
  wash_trough: [0.396, 0.257],
  tap_station: [0.713, 0.442],
  swing_set: [0.882, 0.561],
  blossom_bush: [0.508, 0.552],
  pink_hedge: [0.648, 0.956],
  round_bush: [0.969, 1.1],
  street_lamp: [2.788, 0.357],
  leaking_pipe: [0.461, 0.606],
  schoolhouse: [0.645, 1.297],
  waterfall: [0.668, 1.081],
  monitoring_station: [2.031, 0.855],
  van: [0.415, 0.466],
  notice_board: [0.733, 0.065],
  cave_entrance: [0.53, 1.047],
  campfire: [0.743, 0.996],
  tent_orange: [0.709, 0.837],
  tent_olive: [0.549, 0.999],
};

/** สำเนา geometry ที่ทุก attribute เป็น Float32 (ค่าที่ dequantize แล้ว) */
function toFloat(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  if (src.index) g.setIndex(src.index.clone());
  for (const [k, a] of Object.entries(src.attributes)) {
    const n = a.count, sz = a.itemSize, out = new Float32Array(n * sz);
    for (let i = 0; i < n; i++) for (let c = 0; c < sz; c++) out[i * sz + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, sz));
  }
  return g;
}

interface Part { geo: THREE.BufferGeometry; mat: THREE.Material }
const unitCache = new Map<MeshyModelName, Promise<Part[]>>();

function unitModel(n: MeshyModelName): Promise<Part[]> {
  let p = unitCache.get(n);
  if (!p) {
    p = loadGLB(path(n)).then((g) => {
      g.scene.updateMatrixWorld(true);
      const parts: Part[] = [];
      const box = new THREE.Box3();
      g.scene.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        // ไฟล์ quantize (KHR_mesh_quantization) เก็บตำแหน่ง/normal/uv เป็นจำนวนเต็ม: แปลงเป็น float ก่อนแปลงพิกัด
        const geo = toFloat(m.geometry).applyMatrix4(m.matrixWorld);
        geo.computeBoundingBox();
        box.union(geo.boundingBox!);
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        if (mat.isMeshStandardMaterial) { mat.metalness = 0; mat.metalnessMap = null; mat.roughness = 1; }
        parts.push({ geo, mat });
      });
      if (!parts.length) throw new Error(`no mesh in ${n}`);
      const k = 1 / Math.max(1e-6, box.max.x - box.min.x);
      for (const pt of parts) {
        pt.geo.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
        pt.geo.scale(k, k, k);
        pt.geo.computeBoundingSphere();
      }
      return parts;
    });
    unitCache.set(n, p);
    p.catch(() => unitCache.delete(n));
  }
  return p;
}

export interface ModelPlacement { x: number; y: number; z: number; ry?: number; /** ความยาวแกน X (เมตร) */ s: number; sy?: number }

/** วางโมเดลหลายจุดเป็น InstancedMesh (1 draw call ต่อวัสดุ) คืน null ถ้าโหลดไม่ได้ */
export async function placeModels(parent: THREE.Object3D, n: MeshyModelName, list: ModelPlacement[], opts: { castShadow?: boolean; name?: string } = {}) {
  if (!list.length) return null;
  try {
    const parts = await unitModel(n);
    const g = new THREE.Group();
    g.name = opts.name ?? `meshy_${n}`;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const pt of parts) {
      const mesh = new THREE.InstancedMesh(pt.geo, pt.mat, list.length);
      list.forEach((p, i) => {
        q.setFromAxisAngle(up, p.ry ?? 0);
        mesh.setMatrixAt(i, m4.compose(pos.set(p.x, p.y, p.z), q, sc.set(p.s, p.s * (p.sy ?? 1), p.s)));
      });
      mesh.castShadow = opts.castShadow ?? true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      g.add(mesh);
    }
    parent.add(g);
    return g;
  } catch (e) {
    console.warn(`[assets] โหลด ${n} ไม่สำเร็จ`, e);
    return null;
  }
}

/** โมเดลชิ้นเดียวที่ขยับได้ (สัตว์) — วัตถุคืนค่ามีฐานที่ y = 0 ของตัวเอง ยาวแกน X = size เมตร */
export async function createModel(n: MeshyModelName, size: number): Promise<THREE.Object3D | null> {
  try {
    const parts = await unitModel(n);
    const g = new THREE.Group();
    g.name = `meshy_${n}`;
    for (const pt of parts) {
      const m = new THREE.Mesh(pt.geo, pt.mat);
      m.scale.setScalar(size);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  } catch (e) {
    console.warn(`[assets] โหลด ${n} ไม่สำเร็จ`, e);
    return null;
  }
}

/** ขนาดจริง [กว้าง x, สูง, ลึก z] เมื่อยาวแกน X = s เมตร (ใช้วาง collider) */
export function modelDims(n: MeshyModelName, s: number): [number, number, number] {
  const [h, d] = MODEL_ASPECT[n];
  return [s, s * h, s * d];
}
