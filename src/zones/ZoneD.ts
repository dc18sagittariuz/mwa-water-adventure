import { meshyForest } from '../world/MeshyForest';
import { installWaterQualityZoneD, wqLabLabel, wqLabRoom } from '../features/water-quality/WaterQualityQuest';
import * as THREE from 'three';
import { anisoLevel } from '../world/detail';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAB, ZONE_D_FENCE_X, ZONE_D_GATE, ZONE_E_FENCE_X, ZONE_E_GATE, type Rect } from '../config/worldLayout';
import { HIDDEN_TOOLS } from '../config/quests';
import { LAB_SAMPLES, COLOR_STANDARDS, failedParams } from '../config/labCriteria';
import { GRAPHICS_PRESETS } from '../config/settings';
import { StaticBuilder } from '../world/StaticBuilder';
import { terrainHeight } from '../world/Terrain';
import { createSign, createGrass, createTextSprite } from '../world/Props';
import { lerpColor } from '../minigames/common';
import { streetLamps } from './streetLamps';
import { parkBenches, signColliders } from './buildings';
import { scatterTrees, scatterSimple, KEEP_CLEAR } from './common';
import { decorateRoadside, createBirds, createButterflies, wavingFlag } from '../world/Decor';
import { wqTable } from './ZoneA';
import { placeInstances, type Placement } from '../assets/GLBAssets';
import type { ZoneContext, MinigameId } from './ZoneContext';
import { placeModels, modelDims, type ModelPlacement } from '../world/MeshyModels';

const WALL_H = 3.4;
const WALL_T = 0.3;
const IN_WALL = '#f6fafc';
const OUT_WALL = '#ffffff';
const ROOMS = [
  { id: 'physical' as const, rect: LAB.physical, name: 'ห้องกายภาพ', icon: '🔦', accent: '#29b6f6', floor: '#d7ecf7' },
  { id: 'chemical' as const, rect: LAB.chemical, name: 'ห้องเคมี', icon: '⚗️', accent: '#ff9800', floor: '#f7e6d2' },
  { id: 'micro' as const, rect: LAB.micro, name: 'ห้องจุลชีววิทยา', icon: '🧫', accent: '#8e5bd0', floor: '#e6def3' },
];
const DOOR_W = 4.4;
const colorOf = (ptco: number) => lerpColor('#f4fbff', '#c98a1e', ptco / 30);

/**
 * Zone D: ศูนย์ห้องปฏิบัติการคุณภาพน้ำ (แบบจำลองเพื่อการศึกษา)
 * อาคารหลัก 3 ห้องแบบเปิดด้านหน้า (หลังคาซ่อนเมื่อผู้เล่นเดินเข้าไป) ลานหน้าอาคารมีจอแสดงผล และสวนฝั่งใต้ถนน
 */
export function buildZoneD(ctx: ZoneContext) {
  const { scene, col, water, inter, state, quests } = ctx;
  const sb = new StaticBuilder();
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const signs: THREE.Object3D[] = [];
  const h = terrainHeight;
  const B = LAB.building;
  const glassGeoms: THREE.BufferGeometry[] = [];
  const glass = (w: number, hh: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, hh, d);
    g.translate(x, y + hh / 2, z);
    glassGeoms.push(g);
  };

  /* ---------- ลานหน้าอาคาร ---------- */
  const P = LAB.plaza;
  sb.rbox(P.x1 - P.x0, 0.12, P.z1 - P.z0, '#dfe6ea', (P.x0 + P.x1) / 2, -0.06, (P.z0 + P.z1) / 2, 0, 0.05);
  for (let x = P.x0 + 2; x < P.x1 - 1; x += 4) sb.box(0.06, 0.01, P.z1 - P.z0 - 0.6, '#c9d3d8', x, 0.06, (P.z0 + P.z1) / 2);
  sb.rbox(B.x1 - B.x0 + 1.2, 0.2, B.z1 - B.z0 + 1.2, '#b8c2c8', (B.x0 + B.x1) / 2, -0.12, (B.z0 + B.z1) / 2, 0, 0.08);

  /* ---------- อาคารห้องปฏิบัติการ ---------- */
  // ผนังหลัง ผนังข้าง และผนังกั้นห้อง
  sb.box(B.x1 - B.x0 + WALL_T, WALL_H, WALL_T, OUT_WALL, (B.x0 + B.x1) / 2, 0, B.z0 + WALL_T / 2);
  col.addBox(B.x0, -1, B.z0, B.x1, WALL_H, B.z0 + WALL_T);
  for (const x of [B.x0, LAB.chemical.x0, LAB.micro.x0, B.x1]) {
    sb.box(WALL_T, WALL_H, B.z1 - B.z0, x === B.x0 || x === B.x1 ? OUT_WALL : IN_WALL, x, 0, (B.z0 + B.z1) / 2);
    col.addBox(x - WALL_T / 2, -1, B.z0, x + WALL_T / 2, WALL_H, B.z1);
  }
  // เสามุมและบัวบน
  for (const x of [B.x0, LAB.chemical.x0, LAB.micro.x0, B.x1]) sb.rbox(0.6, WALL_H + 0.2, 0.6, '#e3eaee', x, 0, B.z1, 0, 0.1);
  const roofs: THREE.Mesh[] = [];
  const roofMat = new THREE.MeshStandardMaterial({ color: '#2b7fa8', roughness: 0.7 });
  for (const r of ROOMS) {
    const R = r.rect, cx = (R.x0 + R.x1) / 2, w = R.x1 - R.x0;
    // พื้นห้อง
    sb.rbox(w - WALL_T, 0.14, R.z1 - R.z0 - WALL_T, r.floor, cx, -0.04, (R.z0 + R.z1) / 2, 0, 0.04);
    for (let x = R.x0 + 1.5; x < R.x1 - 0.5; x += 1.5) sb.box(0.03, 0.005, R.z1 - R.z0 - 0.6, '#ffffff', x, 0.1, (R.z0 + R.z1) / 2);
    // ผนังหน้า: เว้นประตูกว้างตรงกลาง ส่วนที่เหลือเป็นผนังเตี้ย + กระจก
    const d0 = cx - DOOR_W / 2, d1 = cx + DOOR_W / 2;
    for (const [a, b] of [[R.x0 + 0.3, d0], [d1, R.x1 - 0.3]] as [number, number][]) {
      const sw = b - a, sx = (a + b) / 2;
      sb.rbox(sw, 1.0, WALL_T, OUT_WALL, sx, 0, B.z1, 0, 0.06);
      sb.box(sw, 0.06, WALL_T + 0.1, '#cfd8dc', sx, 1.0, B.z1);
      for (let x = a + sw / 3; x < b - 0.2; x += sw / 3) sb.box(0.08, WALL_H - 1.0, 0.1, '#eceff1', x, 1.0, B.z1);
      glass(sw, WALL_H - 1.0 - 0.4, 0.06, sx, 1.06, B.z1);
      col.addBox(a, -1, B.z1 - WALL_T / 2, b, WALL_H, B.z1 + WALL_T / 2);
    }
    // คานเหนือประตู + แถบสีประจำห้อง + กันสาด
    sb.box(w, 0.5, WALL_T + 0.1, OUT_WALL, cx, WALL_H - 0.5, B.z1);
    sb.box(w - 0.2, 0.18, 0.06, r.accent, cx, WALL_H - 0.38, B.z1 + 0.22);
    sb.rbox(DOOR_W + 1.2, 0.14, 1.4, r.accent, cx, WALL_H - 0.95, B.z1 + 0.75, 0, 0.05);
    // เหล็กยึดกันสาด: แขวนจากคานเหนือประตูลงมาจับผิวบนแผ่นกันสาดใกล้ขอบนอก (ไม่ทะลุแผ่น)
    for (const s of [-1, 1]) {
      const rx = cx + s * (DOOR_W / 2 + 0.4);
      sb.rod(0.035, '#90a4ae', rx, WALL_H - 0.25, B.z1 + WALL_T / 2 + 0.05, rx, WALL_H - 0.81, B.z1 + 1.25);
    }
    // ป้ายชื่อห้อง (หันเข้าหากล้อง)
    const label = createTextSprite(`${r.icon} ${r.name}`, { bg: r.accent, size: 34, scale: 0.9 });
    label.position.set(cx, WALL_H + 0.65, B.z1 + 0.4);
    scene.add(label);
    // หลังคาแยกเป็นห้อง ๆ ซ่อนเมื่อผู้เล่นอยู่ในห้องนั้น (มองเห็นภายในแบบบ้านตุ๊กตา)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.3, B.z1 - B.z0 + 1.0), roofMat);
    roof.position.set(cx, WALL_H + 0.15, (B.z0 + B.z1) / 2 + 0.3);
    roof.castShadow = true;
    roof.receiveShadow = true;
    scene.add(roof);
    roofs.push(roof);
    // ไฟเพดาน (แถบเรืองแสง) มองเห็นเมื่อหลังคาซ่อน
    for (let z = R.z0 + 4; z < R.z1 - 2; z += 6) sb.box(w - 3, 0.06, 0.3, '#fffde7', cx, WALL_H - 0.12, z);
  }
  // บัวหลังคา (รอบนอก) และป้ายอาคาร
  sb.box(B.x1 - B.x0 + 0.6, 0.35, 0.4, '#e3eaee', (B.x0 + B.x1) / 2, WALL_H + 0.3, B.z0);
  signs.push(createSign(sb, 'ศูนย์ห้องปฏิบัติการคุณภาพน้ำ', 'Water Quality Laboratory (แบบจำลอง)', 248, 0, 27.6, 0.25, { w: 4.4, h: 1.5, bg: '#00838f' }));

  /* ---------- อุปกรณ์ในห้อง ---------- */
  // V2: เครื่องมือบนโต๊ะใช้โมเดล GLB จาก Asset Pack V2 (วางที่ความสูงผิวโต๊ะ 0.94 m)
  // ของเดิม (procedural) แยกไว้ใน legacy builder ใช้เมื่อโหลด GLB ชิ้นนั้นไม่สำเร็จ
  const env = new THREE.Group();
  env.name = 'zoneD_glb';
  scene.add(env);
  const legacy = (name: string) => {
    const b = new StaticBuilder();
    return { b, use: () => { const m = b.build(name); if (m) env.add(m); } };
  };
  const L = (n: string) => `assets/laboratory/${n}.glb`;
  const TOP = 0.94;
  const tabletop = (file: string, list: (Omit<Placement, 'y'> & { y?: number })[], fallback?: { use: () => void }) =>
    void placeInstances(env, L(file), list.map((p) => ({ ...p, y: p.y ?? TOP })), { onFail: fallback?.use });
  const island = (cx: number, z: number, w: number, top = '#eceff1') => {
    sb.rbox(w, 0.86, 1.2, '#cfd8dc', cx, 0, z, 0, 0.06);
    sb.rbox(w + 0.2, 0.08, 1.36, top, cx, 0.86, z, 0, 0.03);
    for (let x = cx - w / 2 + 0.7; x < cx + w / 2 - 0.3; x += 1.4) sb.box(0.5, 0.04, 0.02, '#90a4ae', x, 0.62, z + 0.61);
    col.addBox(cx - w / 2 - 0.1, -1, z - 0.68, cx + w / 2 + 0.1, 0.95, z + 0.68);
  };
  const backCounter = (x0: number, x1: number, shelfColors: string[]) => {
    const z = B.z0 + 0.9, cx = (x0 + x1) / 2, w = x1 - x0;
    sb.rbox(w, 0.86, 1.0, '#cfd8dc', cx, 0, z, 0, 0.05);
    sb.rbox(w + 0.1, 0.07, 1.1, '#eceff1', cx, 0.86, z, 0, 0.03);
    col.addBox(x0, -1, B.z0, x1, 0.95, z + 0.55);
    for (const y of [1.75, 2.35]) {
      sb.box(w, 0.05, 0.4, '#b0bec5', cx, y, B.z0 + 0.5);
      for (let i = 0, x = x0 + 0.3; x < x1 - 0.2; x += 0.34, i++) {
        const c = shelfColors[i % shelfColors.length];
        sb.cyl(0.08 + ((i * 7) % 3) * 0.015, 0.22 + ((i * 5) % 3) * 0.06, c, x, y + 0.05, B.z0 + 0.5, 6);
      }
    }
  };
  const bottle = (x: number, z: number, tint: string, cap = '#1565c0') => {
    sb.cyl(0.085, 0.28, tint, x, 0.94, z, 10);
    sb.cyl(0.05, 0.06, cap, x, 1.22, z, 6);
  };
  const stool = (x: number, z: number) => { sb.cyl(0.04, 0.62, '#90a4ae', x, 0, z, 6); sb.cyl(0.2, 0.06, '#26a69a', x, 0.62, z, 10); };

  // ห้องกายภาพ
  const PX = (LAB.physical.x0 + LAB.physical.x1) / 2;
  island(PX, 12, 7);
  const turbL = legacy('zoneD_turbidity_legacy');
  turbL.b.rbox(0.6, 0.34, 0.46, '#37474f', PX - 2, 0.94, 12, 0, 0.06); // เครื่องวัดความขุ่น
  turbL.b.box(0.34, 0.12, 0.02, '#80cbc4', PX - 2, 1.06, 12.24);
  turbL.b.cyl(0.08, 0.06, '#eceff1', PX - 2.1, 1.28, 11.95, 10);
  tabletop('turbidity_meter', [{ x: PX - 2.2, z: 12, s: 1.4 }], turbL);
  tabletop('lab_glassware', [{ x: PX - 2.9, z: 11.7 }]);
  LAB_SAMPLES.forEach((s, i) => sb.cyl(0.04, 0.16, s.tint, PX - 1.3 + i * 0.14, 0.94, 12.2, 6));
  sb.rbox(1.3, 0.08, 0.32, '#8d6e63', PX + 0.8, 0.94, 12, 0, 0.03); // ชุดหลอดเทียบสี
  COLOR_STANDARDS.forEach((v, i) => sb.cyl(0.045, 0.34, colorOf(v), PX + 0.3 + i * 0.2, 1.0, 12, 6));
  LAB_SAMPLES.forEach((s, i) => bottle(PX + 2.3 + (i - 1) * 0.3, 12.1, s.tint));
  backCounter(LAB.physical.x0 + 0.8, LAB.physical.x1 - 0.8, ['#b3e5fc', '#ffffff', '#c5e1a5', '#ffe082']);
  sb.rbox(0.9, 0.1, 0.6, '#90a4ae', LAB.physical.x1 - 2, 0.9, B.z0 + 0.9, 0, 0.03); // อ่างล้าง
  sb.cylR(0.03, 0.4, '#b0bec5', LAB.physical.x1 - 2, 1.2, B.z0 + 0.7, 0.6, 0, 0, 10);
  for (const x of [PX - 2.5, PX, PX + 2.5]) stool(x, 13.6);

  // ห้องเคมี
  const CX = (LAB.chemical.x0 + LAB.chemical.x1) / 2;
  island(CX, 12, 8);
  const phL = legacy('zoneD_ph_legacy');
  phL.b.rbox(0.5, 0.14, 0.36, '#eceff1', CX - 2.4, 0.94, 12, 0, 0.04); // เครื่องวัด pH
  phL.b.box(0.3, 0.02, 0.18, '#263238', CX - 2.4, 1.08, 11.98);
  phL.b.cyl(0.02, 0.7, '#90a4ae', CX - 1.9, 0.94, 11.9, 6);
  phL.b.cylR(0.015, 0.4, '#90a4ae', CX - 1.75, 1.6, 11.9, 0, 0, Math.PI / 2, 10);
  phL.b.cylR(0.025, 0.3, '#263238', CX - 1.58, 1.42, 11.9, 0, 0, 0, 10);
  tabletop('ph_meter', [{ x: CX - 2.2, z: 11.95, s: 1.4 }], phL);
  [['#fdd835', 'pH 4'], ['#66bb6a', 'pH 7'], ['#42a5f5', 'pH 10']].forEach(([c], i) => bottle(CX - 3.4 + i * 0.25, 12.35, c as string, '#eceff1'));
  const ecL = legacy('zoneD_ec_legacy');
  ecL.b.rbox(0.36, 0.3, 0.26, '#1565c0', CX - 0.3, 0.94, 12, 0, 0.05); // เครื่องวัดการนำไฟฟ้า
  ecL.b.box(0.22, 0.1, 0.02, '#80cbc4', CX - 0.3, 1.08, 12.14);
  tabletop('conductivity_meter', [{ x: CX - 0.45, z: 11.95, s: 1.4 }], ecL);
  LAB_SAMPLES.forEach((s, i) => sb.cyl(0.11, 0.16, s.tint, CX + 0.3 + i * 0.3, 0.94, 12.15, 10));
  // เครื่องวัดคลอรีน (GLB) + แถบเทียบสี DPD (ของเดิม ยังใช้อธิบายผล)
  sb.rbox(0.7, 0.18, 0.3, '#fafafa', CX + 2.9, 0.94, 12.2, 0, 0.04); // ชุดเทียบสี DPD
  ['#fbf7f9', '#f2b5cf', '#d6508e'].forEach((c, i) => sb.box(0.12, 0.16, 0.12, c, CX + 2.7 + i * 0.2, 1.12, 12.2));
  tabletop('chlorine_colorimeter', [{ x: CX + 2.1, z: 11.95, s: 1.4 }]);
  tabletop('lab_glassware', [{ x: CX + 1.4, z: 11.65 }]);
  // ตู้ดูดควัน
  const fhX = LAB.chemical.x0 + 2.4;
  sb.rbox(3.2, 0.9, 1.2, '#cfd8dc', fhX, 0, B.z0 + 0.9, 0, 0.06);
  sb.rbox(3.2, 1.5, 1.2, '#eceff1', fhX, 0.9, B.z0 + 0.9, 0, 0.06);
  sb.rbox(3.3, 0.4, 1.3, '#ff9800', fhX, 2.4, B.z0 + 0.9, 0, 0.06);
  sb.cyl(0.25, 0.7, '#b0bec5', fhX, 2.8, B.z0 + 0.8, 10);
  glass(2.9, 1.2, 0.04, fhX, 1.05, B.z0 + 1.52);
  col.addBox(fhX - 1.6, -1, B.z0, fhX + 1.6, 2.8, B.z0 + 1.6);
  backCounter(fhX + 1.8, LAB.chemical.x1 - 0.8, ['#ffcc80', '#ffffff', '#ef9a9a', '#90caf9', '#a5d6a7']);
  // ที่ล้างตา (ป้ายสีเขียว)
  sb.box(0.6, 0.6, 0.05, '#2e7d32', LAB.chemical.x1 - 0.35, 1.6, 17, Math.PI / 2);
  sb.cyl(0.05, 1.2, '#43a047', LAB.chemical.x1 - 0.45, 0, 18, 6);
  sb.cyl(0.18, 0.08, '#66bb6a', LAB.chemical.x1 - 0.45, 1.2, 18, 10);
  for (const x of [CX - 3, CX, CX + 3]) stool(x, 13.6);

  // ห้องจุลชีววิทยา
  const MX = (LAB.micro.x0 + LAB.micro.x1) / 2;
  island(MX, 12, 7);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3 + (i % 2); k++) sb.cyl(0.11, 0.025, k % 2 ? '#fff59d' : '#ffe082', MX - 2.6 + i * 0.32, 0.94 + k * 0.028, 11.8 + (i % 2) * 0.3, 10);
  sb.rbox(1.3, 0.12, 0.34, '#90a4ae', MX, 0.94, 12, 0, 0.04); // ชุดกรองเมมเบรน
  for (let i = -1; i <= 1; i++) { sb.cyl(0.04, 0.16, '#cfd8dc', MX + i * 0.42, 1.06, 12, 6); sb.cyl(0.12, 0.24, '#e1f5fe', MX + i * 0.42, 1.22, 12, 10); }
  const msL = legacy('zoneD_microscope_legacy');
  msL.b.rbox(0.4, 0.26, 0.3, '#455a64', MX + 1.4, 0.94, 12, 0, 0.05);
  // กล้องจุลทรรศน์ (โมเดล Meshy สูง ~0.6 m) ถ้าโหลดไม่ได้ใช้โมเดลเดิม
  void placeModels(env, 'microscope', [{ x: MX + 1.45, y: TOP, z: 11.95, ry: -0.35, s: 0.3 }], { name: 'zoneD_microscope' }).then((m) => {
    if (!m) tabletop('microscope', [{ x: MX + 1.45, z: 11.95, ry: -0.35, s: 1.4 }], msL);
  });
  tabletop('sample_rack', [{ x: MX - 1.2, z: 12.35 }]);
  LAB_SAMPLES.forEach((s, i) => bottle(MX + 2.3 + (i - 1) * 0.3, 12.1, s.tint, '#8e24aa'));
  // ตู้ปลอดเชื้อ
  const bsX = LAB.micro.x0 + 2.2;
  sb.rbox(3.2, 0.9, 1.1, '#cfd8dc', bsX, 0, B.z0 + 0.85, 0, 0.06);
  sb.rbox(3.2, 1.3, 1.1, '#eceff1', bsX, 0.9, B.z0 + 0.85, 0, 0.06);
  sb.rbox(3.3, 0.45, 1.2, '#8e5bd0', bsX, 2.2, B.z0 + 0.85, 0, 0.06);
  glass(2.9, 0.95, 0.04, bsX, 1.0, B.z0 + 1.42);
  col.addBox(bsX - 1.6, -1, B.z0, bsX + 1.6, 2.6, B.z0 + 1.5);
  const uv = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.08), new THREE.MeshBasicMaterial({ color: '#b388ff' }));
  uv.position.set(bsX, 2.08, B.z0 + 1.2);
  scene.add(uv);
  // ตู้บ่มเชื้อ
  const incX = LAB.micro.x1 - 3.6;
  sb.rbox(1.7, 2.0, 1.0, '#cfd8dc', incX, 0, B.z0 + 0.8, 0, 0.08);
  for (const y of [0.55, 1.05, 1.55]) { sb.box(1.4, 0.03, 0.7, '#b0bec5', incX, y, B.z0 + 0.8); for (let i = 0; i < 4; i++) sb.cyl(0.1, 0.05, '#ffe082', incX - 0.5 + i * 0.33, y + 0.03, B.z0 + 0.8, 10); }
  glass(1.5, 1.7, 0.04, incX, 0.15, B.z0 + 1.32);
  sb.box(0.5, 0.18, 0.03, '#263238', incX, 2.05, B.z0 + 1.31);
  col.addBox(incX - 0.9, -1, B.z0, incX + 0.9, 2.1, B.z0 + 1.35);
  const fX = LAB.micro.x1 - 1.3;
  sb.rbox(1.1, 2.1, 0.9, '#fafafa', fX, 0, B.z0 + 0.75, 0, 0.1);
  sb.box(0.05, 0.5, 0.06, '#90a4ae', fX - 0.4, 1.2, B.z0 + 1.22);
  col.addBox(fX - 0.6, -1, B.z0, fX + 0.6, 2.1, B.z0 + 1.25);
  for (const x of [MX - 2.5, MX + 2.5]) stool(x, 13.6);

  // V2: ตู้เก็บของและอ่างล้างตามผนังข้าง (ไม่บังประตูและทางเดินรอบโต๊ะ) + ชุด Jar Test บนเคาน์เตอร์หลังห้องเคมี
  const side = (file: string, list: Placement[], hx: number, hz: number, top: number) => {
    void placeInstances(env, L(file), list);
    for (const p of list) col.addBox(p.x - hx, -1, p.z - hz, p.x + hx, top, p.z + hz);
  };
  const wl = LAB.physical.x0 + WALL_T / 2, wr = LAB.micro.x1 - WALL_T / 2;
  side('lab_cabinet', [{ x: wl + 0.24, y: 0.1, z: 5.2, ry: Math.PI / 2 }, { x: wl + 0.24, y: 0.1, z: 6.35, ry: Math.PI / 2 },
    { x: wr - 0.24, y: 0.1, z: 7.4, ry: -Math.PI / 2 }, { x: wr - 0.24, y: 0.1, z: 8.55, ry: -Math.PI / 2 }], 0.33, 0.58, 2.1);
  side('lab_sink', [{ x: wl + 0.4, y: 0.1, z: 8.6, ry: Math.PI / 2 }, { x: wr - 0.4, y: 0.1, z: 10.6, ry: -Math.PI / 2 }], 0.45, 0.78, 1.0);
  tabletop('jar_test_station', [{ x: 276.5, y: 0.93, z: B.z0 + 0.95 }]);

  // V8: ชุดเครื่องแก้วเคมี (โมเดล Meshy) บนเคาน์เตอร์หลังห้องเคมี ฝั่งซ้ายของชุด Jar Test
  void placeModels(env, 'chemistry_set', [{ x: 272.4, y: 0.93, z: B.z0 + 0.95, s: 1.4 }], { name: 'zoneD_chemistry_set' });

  // กระจก (โปร่งใส รวมเป็น mesh เดียว)
  if (glassGeoms.length) {
    const gm = new THREE.Mesh(mergeGeometries(glassGeoms), new THREE.MeshPhysicalMaterial({ color: '#d6f1ff', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, depthWrite: false }));
    gm.renderOrder = 2;
    scene.add(gm);
  }

  ctx.npcs.spawn('pim');
  ctx.npcs.spawn('ton');
  installWaterQualityZoneD(ctx);
  ctx.npcs.spawn('mali');

  /* ---------- จุดโต้ตอบในห้อง ---------- */
  const roomAction = (id: MinigameId, objective: string, title: string, html: () => string) => () => {
    if (quests.isActive('q09') && !quests.isObjectiveDone('q09', objective)) { ctx.ui.minigame(id); return; }
    // ภารกิจย่อย Water Quality Explorer: ใช้มินิเกมห้องเดิมกับตัวอย่างน้ำชุมชน F1–F3
    if (wqLabRoom(ctx, objective as 'physical' | 'chemical' | 'micro')) return;
    ctx.ui.info(title, html());
  };
  const idleRoom = (what: string) => () => (quests.isActive('q09') || state.flag('lab_report_done')
    ? `<p>✅ ตรวจ${what}ของตัวอย่างทั้ง 3 ขวดแล้ว ผลอยู่บนจอแสดงผลหน้าอาคาร</p>`
    : `<p>ห้องนี้ใช้ตรวจ${what} ภารกิจ Water Quality Scientist รับได้จาก ดร.พิมพ์ ที่ลานหน้าอาคาร</p>`);
  inter.add({
    id: 'lab_physical', tag: 'lab_physical', pos: new THREE.Vector3(PX, 0, 14.4), radius: 2.6, priority: 1,
    label: () => (quests.isActive('q09') && !quests.isObjectiveDone('q09', 'physical') ? 'ตรวจความขุ่นและสี' : wqLabLabel(ctx, 'physical') ?? 'ดูโต๊ะห้องกายภาพ'),
    onInteract: roomAction('lab_physical', 'physical', '🔦 ห้องตรวจวิเคราะห์ทางกายภาพ', idleRoom('ความขุ่นและสี')),
  });
  inter.add({
    id: 'lab_chemical', tag: 'lab_chemical', pos: new THREE.Vector3(CX, 0, 14.4), radius: 2.6, priority: 1,
    label: () => (quests.isActive('q09') && !quests.isObjectiveDone('q09', 'chemical') ? 'ตรวจ pH การนำไฟฟ้า TDS และคลอรีน' : wqLabLabel(ctx, 'chemical') ?? 'ดูโต๊ะห้องเคมี'),
    onInteract: roomAction('lab_chemical', 'chemical', '⚗️ ห้องตรวจวิเคราะห์ทางเคมี', idleRoom('pH การนำไฟฟ้า TDS และคลอรีนอิสระคงเหลือ')),
  });
  inter.add({
    id: 'lab_micro', tag: 'lab_micro', pos: new THREE.Vector3(MX, 0, 14.4), radius: 2.6, priority: 1,
    label: () => (quests.isActive('q09') && !quests.isObjectiveDone('q09', 'micro') ? 'ตรวจเชื้อแบคทีเรีย' : wqLabLabel(ctx, 'micro') ?? 'ดูโต๊ะห้องจุลชีววิทยา'),
    onInteract: roomAction('lab_micro', 'micro', '🧫 ห้องตรวจวิเคราะห์ทางจุลชีววิทยา', idleRoom('เชื้อโคลิฟอร์มและ E. coli')),
  });

  /* ---------- เครื่องวิเคราะห์สารปนเปื้อน (ภารกิจย่อย Pollution Detective) ---------- */
  const AN = { x: 279, z: B.z0 + 0.9 };
  sb.rbox(1.4, 0.7, 0.8, '#455a64', AN.x, 0.93, AN.z, 0, 0.08);
  sb.box(0.7, 0.35, 0.03, '#80deea', AN.x - 0.2, 1.2, AN.z + 0.41);
  sb.cyl(0.08, 0.2, '#ff7043', AN.x + 0.45, 1.63, AN.z, 8);
  sb.box(0.25, 0.06, 0.03, '#ffca28', AN.x + 0.42, 1.0, AN.z + 0.41);
  inter.add({
    id: 'pollution_lab', tag: 'pollution_lab', pos: new THREE.Vector3(AN.x, 0, 5.2), radius: 2.0, priority: 2,
    label: () => (quests.isActive('side_pollution') && !quests.isObjectiveDone('side_pollution', 'test') ? 'วิเคราะห์สารปนเปื้อน' : 'ดูเครื่องวิเคราะห์สารปนเปื้อน'),
    onInteract: () => {
      if (quests.isActive('side_pollution') && !quests.isObjectiveDone('side_pollution', 'test')) {
        if (!quests.isObjectiveDone('side_pollution', 'sample')) { ctx.ui.aqua('ต้องไปเก็บตัวอย่างจากจุดเฝ้าระวังมลพิษริมแม่น้ำใน Zone A ก่อนนะ'); return; }
        ctx.ui.minigame('pollution_lab');
        return;
      }
      ctx.ui.info('🕵️ เครื่องวิเคราะห์สารปนเปื้อน', '<p>เครื่องนี้ใช้ตรวจหาสารที่มองไม่เห็นด้วยตา เช่น โลหะหนักบางชนิด ผลตรวจช่วยบอกว่าแหล่งน้ำดิบมีปัญหาหรือไม่ และต้องจัดการอย่างไร</p><p class="sim-tag">อุปกรณ์ในเกมเป็นแบบจำลอง</p>');
    },
  });

  /* ---------- จอแสดงผลหน้าอาคาร ---------- */
  const BD = LAB.board;
  for (const s of [-1, 1]) { sb.rbox(0.3, 1.2, 0.3, '#455a64', BD.x + s * 2.6, 0, BD.z, 0, 0.06); }
  sb.rbox(6.4, 3.4, 0.4, '#263238', BD.x, 1.0, BD.z, 0, 0.12);
  sb.rbox(6.6, 0.3, 0.6, '#00838f', BD.x, 4.4, BD.z, 0, 0.1);
  col.addBox(BD.x - 3.3, -1, BD.z - 0.25, BD.x + 3.3, 4.7, BD.z + 0.25);
  const cv = document.createElement('canvas');
  cv.width = 768; cv.height = 384;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisoLevel();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.0), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.set(BD.x, 2.7, BD.z + 0.21);
  scene.add(screen);
  let lastSig = '';
  const drawBoard = () => {
    const sig = ['lab_physical_done', 'lab_chemical_done', 'lab_micro_done', 'lab_report_done'].map((f) => (state.flag(f) ? 1 : 0)).join('');
    if (sig === lastSig) return;
    lastSig = sig;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#0b2533'; c.fillRect(0, 0, 768, 384);
    c.fillStyle = '#4dd0e1'; c.font = '700 34px Kanit, sans-serif'; c.textAlign = 'left';
    c.fillText('ผลตรวจคุณภาพน้ำ (ข้อมูลจำลอง)', 24, 50);
    const cols = ['ขวด', 'กายภาพ', 'เคมี', 'จุลชีวะ', 'สรุป'];
    const xs = [24, 170, 330, 470, 620];
    c.font = '500 26px Kanit, sans-serif'; c.fillStyle = '#b2ebf2';
    cols.forEach((t, i) => c.fillText(t, xs[i], 100));
    c.fillStyle = '#26c6da'; c.fillRect(24, 112, 720, 3);
    LAB_SAMPLES.forEach((s, r) => {
      const y = 160 + r * 64;
      c.fillStyle = s.tint; c.fillRect(24, y - 30, 26, 36);
      c.fillStyle = '#ffffff'; c.font = '700 28px Kanit, sans-serif';
      c.fillText(s.code, 62, y);
      [sig[0], sig[1], sig[2]].forEach((d, i) => { c.fillStyle = d === '1' ? '#69f0ae' : '#78909c'; c.fillText(d === '1' ? '✔ ตรวจแล้ว' : '… รอตรวจ', xs[i + 1], y); });
      if (sig[3] === '1') { const ok = failedParams(s).length === 0; c.fillStyle = ok ? '#69f0ae' : '#ff8a80'; c.fillText(ok ? '✅ ผ่าน' : '❌ ไม่ผ่าน', xs[4], y); }
      else { c.fillStyle = '#78909c'; c.fillText('รอแปลผล', xs[4], y); }
    });
    c.fillStyle = '#ffcc80'; c.font = '400 20px Kanit, sans-serif';
    c.fillText('เกณฑ์ตัวอย่างแก้ไขได้ในไฟล์ config • ไม่ใช่ผลตรวจจริง', 24, 366);
    tex.needsUpdate = true;
  };
  drawBoard();
  inter.add({
    id: 'lab_report', tag: 'lab_report', pos: new THREE.Vector3(BD.x, 0, BD.z + 1.4), radius: 2.8, priority: 1,
    label: () => (quests.isActive('q09') && !quests.isObjectiveDone('q09', 'report') ? 'แปลผลคุณภาพน้ำ' : 'ดูจอแสดงผล'),
    onInteract: () => {
      if (quests.isActive('q09') && !quests.isObjectiveDone('q09', 'report')) {
        const left = ['physical', 'chemical', 'micro'].filter((o) => !quests.isObjectiveDone('q09', o));
        if (left.length) { ctx.ui.aqua(`ต้องตรวจให้ครบทั้ง 3 ห้องก่อน ยังเหลือ: ${left.map((o) => ({ physical: 'ห้องกายภาพ', chemical: 'ห้องเคมี', micro: 'ห้องจุลชีววิทยา' }[o])).join(', ')}`); return; }
        ctx.ui.minigame('lab_report');
        return;
      }
      ctx.ui.info('📊 จอแสดงผลคุณภาพน้ำ', state.flag('lab_report_done') ? '<p>ดูรายงานผลฉบับเต็มได้จากไอเทม "รายงานผลตรวจคุณภาพน้ำ" ในช่องเก็บของ (กด F)</p>' + wqTable('lab') : '<p>จอนี้จะแสดงผลเมื่อห้องปฏิบัติการตรวจตัวอย่างเสร็จ</p>');
    },
  });

  /* ---------- ประตูทางเข้า Zone D และตกแต่งลาน ---------- */
  signs.push(createSign(sb, 'Zone D: ศูนย์ห้องปฏิบัติการ', 'Water Quality Laboratory', ZONE_D_FENCE_X + 6, h(ZONE_D_FENCE_X + 6, 38.5), 38.5, -0.2, { bg: '#00838f', w: 3.8 }));
  // กระถางยาวหน้าอาคาร: พุ่มไม้ Meshy (Compact Stylized Forest Bush) 2 พุ่มต่อกระถาง ถ้าโหลดไม่ได้ใช้พุ่มทรงกลมเดิม
  const potBushes: ModelPlacement[] = [], potL = new StaticBuilder();
  for (const x of [252, 262, 286, 296]) {
    sb.rbox(1.6, 0.5, 1.0, '#b0bec5', x, 0, 29.0, 0, 0.12);
    sb.box(1.42, 0.02, 0.82, '#6d4c41', x, 0.47, 29.0);
    potL.sphere(0.55, '#66bb6a', x - 0.3, 0.75, 29.0, 1, 0.75, 1); potL.sphere(0.45, '#81c784', x + 0.35, 0.7, 29.0, 1, 0.8, 1);
    potBushes.push({ x: x - 0.36, y: 0.44, z: 29.0, ry: x * 0.9, s: 0.86 }, { x: x + 0.38, y: 0.44, z: 29.02, ry: x * 1.7 + 2, s: 0.76 });
    col.addBox(x - 0.8, -1, 28.5, x + 0.8, 0.9, 29.5);
  }
  void placeModels(env, 'round_bush', potBushes, { name: 'zoneD_planter_bushes' }).then((m) => { if (!m) { const mesh = potL.build('zoneD_planter_bushes_legacy'); if (mesh) env.add(mesh); } });
  parkBenches(scene, col, [{ x: 268, y: 0, z: 29.2 }, { x: 281, y: 0, z: 29.2 }], 'zoneD_benches');
  streetLamps(scene, col, [[246, 22.5], [302, 22.5], [270, 37], [292, 37]], h, 'zoneD_lamps');
  sb.cyl(0.07, 6, '#cfd8dc', B.x0 - 1.8, 0, B.z1 + 1.6, 10);
  sb.sphere(0.12, '#ffca28', B.x0 - 1.8, 6.05, B.z1 + 1.6);
  col.addCyl(B.x0 - 1.8, B.z1 + 1.6, 0.15, -1, 6);
  wavingFlag(ctx, B.x0 - 1.73, 5.35, B.z1 + 1.6, '#00838f');

  /* V3: ประตูไป Zone E ย้ายไปสร้างที่ทางเข้าของ Zone E (ZoneE.ts) เพราะปลายถนนฝั่งตะวันออกของ D เป็นทางเข้าจากทางแยกกลางเกาะ */

  /* ---------- สวนและลานจอดรถฝั่งใต้ถนน ---------- */
  sb.rbox(16, 0.08, 10, '#cfd8dc', 300, h(300, 46) - 0.04, 46, 0, 0.04); // ลานจอดรถ
  for (let x = 293.5; x < 308; x += 3) sb.box(0.08, 0.01, 4, '#ffffff', x, h(x, 44) + 0.05, 44);
  // รถตรวจคุณภาพน้ำเคลื่อนที่: โมเดล Meshy รถตู้ Citroën สีขาว ยาว VAN_L m หัวรถหันไปทาง -x (เหมือนรถการ์ตูนเดิม)
  // ถ้าโหลดไม่ได้ใช้รถการ์ตูนทรงกล่องเดิม
  const vy = h(298, 44);
  const VAN_L = 5.0, [, VAN_H, VAN_D] = modelDims('van', VAN_L);
  void placeModels(env, 'van', [{ x: 297.8, y: vy, z: 44, ry: 0, s: VAN_L }], { name: 'zoneD_van' }).then((m) => {
    if (m) return;
    const vl = new StaticBuilder();
    vl.rbox(4.0, 1.5, 1.9, '#fafafa', 298, vy + 0.45, 44, 0, 0.35);
    vl.rbox(1.4, 1.0, 1.9, '#fafafa', 296.4 - 0.2, vy + 0.45, 44, 0, 0.3);
    vl.box(4.02, 0.25, 1.92, '#0288d1', 298, vy + 1.0, 44);
    for (const [dx, dz] of [[-1.3, -0.95], [-1.3, 0.95], [1.3, -0.95], [1.3, 0.95]]) vl.cylR(0.38, 0.3, '#263238', 298 + dx, vy + 0.4, 44 + dz, Math.PI / 2, 0, 0, 16);
    const mesh = vl.build('zoneD_van_legacy');
    if (mesh) env.add(mesh);
  });
  col.addBox(297.8 - VAN_L / 2 + 0.1, -1, 44 - VAN_D / 2 + 0.05, 297.8 + VAN_L / 2 - 0.1, vy + VAN_H, 44 + VAN_D / 2 - 0.05);
  // บ่อน้ำในสวน
  const pondY = h(268, 52) - 0.25;
  sb.rbox(9.4, 0.4, 6.4, '#b0bec5', 268, pondY - 0.2, 52, 0, 0.3);
  water.addPlane(263.6, 272.4, 49.2, 54.8, pondY + 0.12, { flowAxis: 'x', depth: 0.6, flow: [0.05, 0.1], deep: '#2f8fb0', shallow: '#7fd0de' });
  col.addBox(263.3, -1, 48.8, 272.7, pondY + 0.5, 55.2);
  parkBenches(scene, col, [[258, 56], [276, 47], [284, 58]].map(([x, z]) => ({ x, y: h(x, z), z, ry: Math.PI })), 'zoneD_garden_benches');
  // ทางเดินหินในสวน
  for (let i = 0; i < 12; i++) { const x = 252 + i * 2.6, z = 44 + Math.sin(i * 0.7) * 2.2; sb.rbox(1.2, 0.08, 0.9, '#d7ccc8', x, h(x, z) - 0.03, z, i * 0.4, 0.2); }

  /* ---------- เครื่องมือวิทยาศาสตร์ที่ซ่อนอยู่ (ภารกิจย่อย) ---------- */
  HIDDEN_TOOLS.forEach(([x, z], i) => ctx.collectibles.addTool(i, x, h(x, z), z));

  /* ---------- ต้นไม้ หญ้า และสิ่งมีชีวิต ---------- */
  KEEP_CLEAR.push({ x0: 244, x1: 304, z0: -2, z1: 31 }, { x0: 262, x1: 274, z0: 47, z1: 57 }, { x0: 292, x1: 309, z0: 40, z1: 51 });
  const d = preset.treeDensity;
  decorateRoadside(ctx, sb, 239, 311, 104, [{ x0: ZONE_D_FENCE_X - 2, x1: ZONE_D_FENCE_X + 8, z0: ZONE_D_GATE.z0 - 4, z1: ZONE_D_GATE.z1 + 4 }, { x0: ZONE_E_FENCE_X - 8, x1: ZONE_E_FENCE_X + 2, z0: ZONE_E_GATE.z0 - 4, z1: ZONE_E_GATE.z1 + 4 }], d);
  const areas: Rect[] = [
    { x0: 239, x1: 312, z0: -56, z1: -6 }, { x0: 239, x1: 248, z0: -6, z1: 22 }, { x0: 300, x1: 312, z0: -6, z1: 26 },
    { x0: 239, x1: 312, z0: 38, z1: 72 },
  ];
  const trees = areas.flatMap((a, i) => scatterTrees(col, 81 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 75 * d), 0.35, 0.3));
  scene.add(meshyForest(trees.filter((t) => !HIDDEN_TOOLS.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < 2))));
  const grass = areas.flatMap((a, i) => scatterSimple(91 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 12 * preset.grass)));
  scene.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: g.r < 0.35 }))));
  createBirds(ctx, 275, 20, Math.round(7 * Math.max(0.5, d)), 8);
  createButterflies(ctx, [[258, 50], [278, 54], [250, 60], [286, 46]]);

  /* ---------- Animation ---------- */
  const inside = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 + 0.6;
  ctx.animators.push((_, t) => {
    const p = ctx.playerPos?.();
    ROOMS.forEach((r, i) => { roofs[i].visible = !(p && inside(p.x, p.z, r.rect)); });
    (uv.material as THREE.MeshBasicMaterial).color.setHSL(0.74, 0.9, 0.7 + Math.sin(t * 3) * 0.08);
    drawBoard();
  });

  const mesh = sb.build('zoneD_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
  signColliders(col, signs);
}
