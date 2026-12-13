import * as THREE from 'three';
import { placeInstances, vcMaterial, type Placement } from '../assets/GLBAssets';
import { createForest, windMaterial, type TreeSpot } from './Foliage';

/**
 * ป่าจากโมเดล Meshy "Enchanted Forest Trees" ของผู้ใช้
 * ไฟล์ต้นฉบับ (1 mesh, 7.7 ล้านสามเหลี่ยม) ถูกแยกเป็น 15 ชิ้น ลดรูปทรง และ bake texture เป็นสีต่อ vertex
 * (public/assets/environment/meshy/meshy_*.glb, สูงตามจริงเป็นเมตร ฐานอยู่ที่ y=0)
 * วางแบบ InstancedMesh 1 draw call ต่อชนิด ถ้าโหลดไม่ได้ใช้ต้นไม้ procedural เดิมแทนเฉพาะจุดนั้น
 */
const P = (n: string) => `assets/environment/meshy/meshy_${n}.glb`;

type Kind = 'tree' | 'bush' | 'still';
/** [ชื่อไฟล์, สัดส่วนสะสม] แยกตามชนิดจุดของ scatterTrees: 0 = ต้นสูงทรงแหลม, 1 = ต้นใบกว้าง, 2 = พุ่มไม้ */
const MIX: Record<0 | 1 | 2, [string, number][]> = {
  0: [['pine', 0.6], ['palm', 1]],
  1: [['round_tree', 0.22], ['green_tree', 0.44], ['big_rain_tree', 0.58], ['pink_trumpet', 0.7], ['palm', 0.84], ['flame_tree', 0.9], ['willow', 0.96], ['sapling', 1]],
  2: [['bush_round', 0.3], ['bush_leafy', 0.58], ['flower_bush', 0.83], ['stump', 0.91], ['fallen_log', 0.96], ['sapling', 1]],
};
const KIND: Record<string, Kind> = { stump: 'still', fallen_log: 'still', bush_round: 'bush', bush_leafy: 'bush', flower_bush: 'bush' };

const hash = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

export const MESHY_TREE_TYPES = [...new Set(Object.values(MIX).flat().map(([n]) => n))];

export function meshyForest(spots: TreeSpot[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'meshy_forest';
  const tints = ['#ffffff', '#f1f7ea', '#fbf7ea', '#e9f1e2', '#ffffff'];
  const lists = new Map<string, { p: Placement[]; spots: TreeSpot[] }>();
  for (const s of spots) {
    const v = hash(s.x, s.z), w = hash(s.z + 7, s.x - 3);
    const name = MIX[s.type].find(([, c]) => v < c)![0];
    const kind = KIND[name] ?? 'tree';
    const scale = kind === 'tree' ? 0.55 + s.s * 0.28 : 0.75 + s.s * 0.35;
    const e = lists.get(name) ?? { p: [], spots: [] };
    e.p.push({ x: s.x, y: s.y - 0.05, z: s.z, ry: s.rot, s: scale, tint: tints[Math.floor(w * tints.length)], lean: kind === 'tree' ? (w - 0.5) * 0.05 : 0 });
    e.spots.push(s);
    lists.set(name, e);
  }
  const treeMat = windMaterial('#ffffff', 0.012, 2.5, 0.85);
  const bushMat = windMaterial('#ffffff', 0.03, 0.3, 0.85);
  lists.forEach((e, name) => {
    const kind = KIND[name] ?? 'tree';
    void placeInstances(g, P(name), e.p, {
      name: `meshy_${name}`,
      material: kind === 'tree' ? treeMat : kind === 'bush' ? bushMat : vcMaterial(),
      castShadow: kind === 'tree',
      onFail: () => g.add(createForest(e.spots)),
    });
  });
  return g;
}
