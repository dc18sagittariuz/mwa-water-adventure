import * as THREE from 'three';
import { placeInstances, vcMaterial, loadStaticGeometry, type Placement } from '../assets/GLBAssets';
import { createForest, treeMaterialFor, type TreeSpot } from './Foliage';

/**
 * ป่าจากโมเดล Meshy "Enchanted Forest Trees" ของผู้ใช้
 * ไฟล์ต้นฉบับ (1 mesh, 7.7 ล้านสามเหลี่ยม) ถูกแยกเป็น 15 ชิ้น ลดรูปทรง และ bake texture เป็นสีต่อ vertex
 * (public/assets/environment/meshy/meshy_*.glb, สูงตามจริงเป็นเมตร ฐานอยู่ที่ y=0)
 * วางแบบ InstancedMesh 1 draw call ต่อชนิด ถ้าโหลดไม่ได้ใช้ต้นไม้ procedural เดิมแทนเฉพาะจุดนั้น
 */
const P = (n: string, far = false) => `assets/environment/meshy/meshy_${far ? 'far_' : ''}${n}.glb`;

type Kind = 'tree' | 'bush' | 'still';
/** [ชื่อไฟล์, สัดส่วนสะสม] แยกตามชนิดจุดของ scatterTrees: 0 = ต้นสูงทรงแหลม, 1 = ต้นใบกว้าง, 2 = พุ่มไม้ */
const MIX: Record<0 | 1 | 2, [string, number][]> = {
  0: [['pine', 0.6], ['palm', 1]],
  1: [['round_tree', 0.22], ['green_tree', 0.44], ['big_rain_tree', 0.58], ['pink_trumpet', 0.7], ['palm', 0.84], ['flame_tree', 0.9], ['willow', 0.96], ['sapling', 1]],
  // พุ่มไม้ทุกพุ่มใช้โมเดล Meshy "Compact Stylized Forest Bush" ของผู้ใช้ (meshy_compact_bush.glb: ลดรูปทรงเหลือ ~3.9k สามเหลี่ยม
  // bake สีจาก texture เป็นสีต่อ vertex สูง 1.1 m) แทน bush_round / bush_leafy / flower_bush ของชุด Enchanted Forest เดิม
  2: [['compact_bush', 0.83], ['stump', 0.91], ['fallen_log', 0.96], ['sapling', 1]],
};
/** ป่าบนเขารอบนอก (ไกลจากผู้เล่น): ใช้ไฟล์ LOD ต่ำ meshy_far_* 200–550 สามเหลี่ยม ไม่มีพุ่มไม้ */
const FAR_MIX: Record<0 | 1 | 2, [string, number][]> = {
  0: [['pine', 0.7], ['palm', 0.85], ['green_tree', 1]],
  1: [['round_tree', 0.3], ['green_tree', 0.55], ['big_rain_tree', 0.68], ['pink_trumpet', 0.78], ['palm', 0.9], ['flame_tree', 1]],
  2: [['green_tree', 1]],
};
const KIND: Record<string, Kind> = { stump: 'still', fallen_log: 'still', compact_bush: 'bush', bush_round: 'bush', bush_leafy: 'bush', flower_bush: 'bush' };

const hash = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

export const MESHY_TREE_TYPES = [...new Set(Object.values(MIX).flat().map(([n]) => n))];

export function meshyForest(spots: TreeSpot[], opts: { far?: boolean } = {}): THREE.Group {
  const far = !!opts.far;
  const g = new THREE.Group();
  g.name = far ? 'meshy_forest_far' : 'meshy_forest';
  const tints = ['#ffffff', '#f1f7ea', '#fbf7ea', '#e9f1e2', '#ffffff'];
  const lists = new Map<string, { p: Placement[]; spots: TreeSpot[] }>();
  for (const s of spots) {
    const v = hash(s.x, s.z), w = hash(s.z + 7, s.x - 3);
    const name = (far ? FAR_MIX : MIX)[s.type].find(([, c]) => v < c)![0];
    const kind = KIND[name] ?? 'tree';
    const scale = kind === 'tree' ? 0.55 + s.s * 0.28 : 0.75 + s.s * 0.35;
    const e = lists.get(name) ?? { p: [], spots: [] };
    e.p.push({ x: s.x, y: s.y - 0.05, z: s.z, ry: s.rot, s: scale, tint: tints[Math.floor(w * tints.length)], lean: kind === 'tree' ? (w - 0.5) * 0.05 : 0 });
    e.spots.push(s);
    lists.set(name, e);
  }
  lists.forEach((e, name) => {
    const kind = KIND[name] ?? 'tree';
    // โหลด geometry ก่อน (cache ร่วมกับ placeInstances) เพื่อสร้างวัสดุตามขนาดพุ่มจริง
    loadStaticGeometry(P(name, far)).then((geo) => {
      void placeInstances(g, P(name, far), e.p, {
        name: `meshy_${far ? 'far_' : ''}${name}`,
        material: kind === 'still' ? vcMaterial() : treeMaterialFor(geo, kind),
        castShadow: kind === 'tree' && !far,
      });
    }).catch(() => g.add(createForest(e.spots)));
  });
  return g;
}

/**
 * World Map V3 Phase 6 — ป่าแบบ LOD ตามระยะ (ใช้กับป่านอกโซนบนเกาะ ซึ่งมีต้นไม้มากที่สุด)
 * แต่ละต้นมีทั้งโมเดลละเอียด (meshy_*) และโมเดลไกล (meshy_far_* 200–550 สามเหลี่ยม)
 * ทุก ~8 m ที่กล้องเคลื่อนที่ จะจัดสรร instance ใหม่: ใกล้กว่า lodDist ใช้โมเดลละเอียด ไกลกว่านั้นใช้โมเดลไกล
 * พุ่มไม้/ตอไม้ที่ไกลเกิน lodDist ซ่อนไปเลย จำนวน draw call เท่าเดิม (1 ต่อชนิด) แต่สามเหลี่ยมลดลงมาก
 */
export function meshyForestLOD(spots: TreeSpot[], lodDist: number) {
  const g = new THREE.Group();
  g.name = 'meshy_forest_lod';
  const tints = ['#ffffff', '#f1f7ea', '#fbf7ea', '#e9f1e2', '#ffffff'];
  const n = spots.length;
  const mats = new Float32Array(n * 16);
  const cols: THREE.Color[] = [];
  const d = new THREE.Object3D();
  const near = new Map<string, number[]>(), far = new Map<string, number[]>();
  spots.forEach((s, i) => {
    const v = hash(s.x, s.z), w = hash(s.z + 7, s.x - 3);
    const nn = MIX[s.type].find(([, c]) => v < c)![0];
    const kind = KIND[nn] ?? 'tree';
    const scale = kind === 'tree' ? 0.55 + s.s * 0.28 : 0.75 + s.s * 0.35;
    d.position.set(s.x, s.y - 0.05, s.z);
    const lean = kind === 'tree' ? (w - 0.5) * 0.05 : 0;
    d.rotation.set(lean, s.rot, -lean * 0.6);
    d.scale.setScalar(scale);
    d.updateMatrix();
    d.matrix.toArray(mats, i * 16);
    cols.push(new THREE.Color(tints[Math.floor(w * tints.length)]));
    (near.get(nn) ?? near.set(nn, []).get(nn)!).push(i);
    if (kind === 'tree') { const fn = FAR_MIX[s.type].find(([, c]) => v < c)![0]; (far.get(fn) ?? far.set(fn, []).get(fn)!).push(i); }
  });
  const meshes: { mesh: THREE.InstancedMesh; idx: number[]; near: boolean }[] = [];
  const m4 = new THREE.Matrix4();
  const make = (name: string, idx: number[], isNear: boolean) => {
    const kind = KIND[name] ?? 'tree';
    loadStaticGeometry(P(name, !isNear)).then((geo) => {
      const mesh = new THREE.InstancedMesh(geo, kind === 'still' ? vcMaterial() : treeMaterialFor(geo, kind), idx.length);
      mesh.name = `meshy_lod_${isNear ? '' : 'far_'}${name}`;
      idx.forEach((k, j) => { mesh.setMatrixAt(j, m4.fromArray(mats, k * 16)); mesh.setColorAt(j, cols[k]); });
      mesh.computeBoundingSphere();
      mesh.castShadow = isNear && kind === 'tree';
      mesh.receiveShadow = true;
      g.add(mesh);
      meshes.push({ mesh, idx, near: isNear });
      last.x = 1e9; // จัดสรรใหม่ในเฟรมถัดไป
    }).catch(() => { if (isNear) g.add(createForest(idx.map((k) => spots[k]))); });
  };
  near.forEach((idx, name) => make(name, idx, true));
  far.forEach((idx, name) => make(name, idx, false));
  const last = { x: 1e9, z: 1e9 };
  const L2 = lodDist * lodDist;
  const update = (cx: number, cz: number) => {
    if ((cx - last.x) ** 2 + (cz - last.z) ** 2 < 64) return;
    last.x = cx; last.z = cz;
    for (const { mesh, idx, near: isNear } of meshes) {
      let k = 0;
      for (const i of idx) {
        const dx = mats[i * 16 + 12] - cx, dz = mats[i * 16 + 14] - cz;
        if ((dx * dx + dz * dz < L2) !== isNear) continue;
        mesh.setMatrixAt(k, m4.fromArray(mats, i * 16));
        mesh.setColorAt(k, cols[i]);
        k++;
      }
      mesh.count = k;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
  return { group: g, update, stats: () => ({ near: meshes.filter((m) => m.near).reduce((a, m) => a + m.mesh.count, 0), far: meshes.filter((m) => !m.near).reduce((a, m) => a + m.mesh.count, 0) }) };
}
