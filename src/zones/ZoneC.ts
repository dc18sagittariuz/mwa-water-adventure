import * as THREE from 'three';
import { PLANT, ZONE_D_FENCE_X, ZONE_D_GATE, GATE_WING, type Rect } from '../config/worldLayout';
import { GRAPHICS_PRESETS } from '../config/settings';
import { StaticBuilder } from '../world/StaticBuilder';
import { terrainHeight } from '../world/Terrain';
import { createSign, createGrass, addFence } from '../world/Props';
import type { WaterLook } from '../world/WaterShader';
import { building, lampPost, signColliders } from './buildings';
import { scatterTrees, scatterSimple, KEEP_CLEAR } from './common';
import { decorateRoadside, waterTower, createBirds } from '../world/Decor';
import { wqTable } from './ZoneA';
import type { ZoneContext, MinigameId } from './ZoneContext';
import { bus } from '../core/EventBus';
import { mulberry32 } from '../core/math';
import { buildProcessGallery } from './zoneCGallery';
import { tropicalForest } from './zoneAEnv';

const WATER_Y = 1.25; // ระดับน้ำในถังทั่วไป
const WALL_H = 1.5;
const SED_WATER_Y = 2.2;
const SED_WALL_H = 2.5;
const WALL_T = 0.4;
const WALL = '#eceff1';

/**
 * Zone C: โรงงานผลิตน้ำ (แบบจำลองเพื่อการศึกษา)
 * บ่อรับน้ำ → ถังกวนเร็ว → ถังกวนช้า → ถังตกตะกอน → ถังกรอง → ถังสัมผัสคลอรีน → ถังเก็บน้ำใส
 * ผังและขนาดออกแบบเพื่อการเล่นเกม ไม่ได้อ้างอิงโรงงานจริง
 */
export function buildZoneC(ctx: ZoneContext) {
  const { scene, col, water, inter, state, quests } = ctx;
  const sb = new StaticBuilder();
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const signs: THREE.Object3D[] = [];
  const h = terrainHeight;

  /* ---------- ลานคอนกรีตและทางเดิน ---------- */
  sb.box(110, 0.2, 21, '#c5cdd1', 179, -0.16, 14.5); // ลานใต้ถัง
  sb.box(110, 0.2, 5, '#e0e0e0', 179, -0.14, PLANT.walkZ);
  for (const z of [23.1, 27.9]) sb.box(110, 0.02, 0.15, '#ffca28', 179, 0.06, z);

  /* ---------- ถังน้ำทั่วไป ---------- */
  const tank = (r: Rect, wallH: number, waterY: number | null, look: WaterLook & { flowAxis?: 'x' | 'z'; depth?: number } = {}, skipSouth = false) => {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0;
    sb.box(w, 0.15, d, '#90a4ae', cx, 0, cz);
    sb.box(w, wallH, WALL_T, WALL, cx, 0, r.z0 + WALL_T / 2);
    if (!skipSouth) sb.box(w, wallH, WALL_T, WALL, cx, 0, r.z1 - WALL_T / 2);
    sb.box(WALL_T, wallH, d, WALL, r.x0 + WALL_T / 2, 0, cz);
    sb.box(WALL_T, wallH, d, WALL, r.x1 - WALL_T / 2, 0, cz);
    // ขอบบนสีฟ้า
    sb.box(w + 0.1, 0.12, WALL_T + 0.1, '#4fc3f7', cx, wallH, r.z1 - WALL_T / 2);
    col.addBox(r.x0, -1, r.z0, r.x1, wallH, r.z1);
    if (waterY !== null) water.addPlane(r.x0 + WALL_T, r.x1 - WALL_T, r.z0 + WALL_T, r.z1 - WALL_T, waterY, { flowAxis: 'x', depth: waterY - 0.1, deep: '#2a7aa8', shallow: '#62b6c8', ...look });
  };
  /** รางน้ำเชื่อมระหว่างถัง (แนวแกน x) */
  const channel = (x0: number, x1: number, z0: number, z1: number) => {
    const cx = (x0 + x1) / 2, w = x1 - x0;
    sb.box(w, 0.15, z1 - z0, '#90a4ae', cx, 0, (z0 + z1) / 2);
    sb.box(w, WALL_H, 0.3, WALL, cx, 0, z0 + 0.15);
    sb.box(w, WALL_H, 0.3, WALL, cx, 0, z1 - 0.15);
    col.addBox(x0, -1, z0, x1, WALL_H, z1);
    water.addPlane(x0 - 0.2, x1 + 0.2, z0 + 0.3, z1 - 0.3, WATER_Y, { flowAxis: 'x', depth: 1, flow: [0, 1.2], deep: '#2a7aa8', shallow: '#62b6c8' });
  };

  /* ---------- 1) บ่อรับน้ำดิบ (Inlet) ---------- */
  const IN = PLANT.inlet;
  tank(IN, WALL_H, WATER_Y, { flow: [0, 1.6], foam: 1.6, deep: '#5a7f73', shallow: '#8a9a6e' });
  // ท่อน้ำดิบจากสถานีสูบ ลงบ่อ
  sb.cyl(0.45, 3.4 - 1.0, '#37474f', 130.6, 1.0, 17.5, 10);
  sb.box(1.2, 0.3, 1.2, '#37474f', 130.6, 3.2, 17.5);
  // ก๊อกเก็บตัวอย่าง (Quest 04)
  sb.pipe(0.08, 1.2, '#78909c', 129, 1.0, IN.z1 + 0.5, 'z');
  sb.box(0.35, 0.35, 0.35, '#29b6f6', 129, 0.85, IN.z1 + 1.1);
  sb.box(0.25, 0.9, 0.25, '#78909c', 129, 0, IN.z1 + 1.1);
  col.addCyl(129, IN.z1 + 1.1, 0.3, -1, 1.3);
  signs.push(createSign(sb, 'บ่อรับน้ำดิบ', 'Raw Water Inlet', 126.6, 0, 22.4, 0, { w: 2.6, h: 1.1, postH: 1.2, bg: '#546e7a' }));
  inter.add({
    id: 'inlet_sample', tag: 'inlet_sample', pos: new THREE.Vector3(129, 0, IN.z1 + 1.8), radius: 2.4, priority: 1,
    label: () => (quests.isActive('q04') && !quests.isObjectiveDone('q04', 'sample') ? 'เก็บตัวอย่างน้ำดิบ' : 'ดูก๊อกเก็บตัวอย่างน้ำดิบ'),
    onInteract: () => {
      if (quests.isActive('q04') && !quests.isObjectiveDone('q04', 'sample')) {
        ctx.inv.add('raw_sample', 1);
        bus.emit('item:collected', { item: 'raw_sample', count: 1 });
        bus.emit('interact', { tag: 'inlet_sample', id: 'inlet_sample' });
        ctx.ui.info('เก็บตัวอย่างน้ำดิบสำเร็จ 🫙', `<p>เปิดก๊อกปล่อยน้ำทิ้งสักครู่ก่อนเก็บ เพื่อให้ได้น้ำที่เป็นตัวแทนของน้ำดิบจริง ๆ แล้วเก็บใส่ขวดที่สะอาดพร้อมเขียนป้ายระบุจุดและเวลา</p><p>นำตัวอย่างไปตรวจที่ <b>โต๊ะห้องปฏิบัติการ</b> หน้าอาคารข้างถนนได้เลย</p>`);
      } else {
        ctx.ui.info('ก๊อกเก็บตัวอย่างน้ำดิบ', `<p>ห้องปฏิบัติการเก็บตัวอย่างจากจุดนี้เป็นประจำ เพื่อติดตามคุณภาพน้ำดิบที่เข้าโรงงาน</p>${wqTable('inlet')}`);
      }
    },
  });

  /* ---------- 2) ถังกวนเร็ว (Rapid Mix) ---------- */
  const RM = PLANT.rapidMix;
  channel(IN.x1, RM.x0, 14, 16);
  tank(RM, WALL_H, WATER_Y, { flow: [0.8, 2.2], foam: 1.8, wave: 2, deep: '#5f7c70', shallow: '#8e9c72' });
  const rmx = (RM.x0 + RM.x1) / 2, rmz = (RM.z0 + RM.z1) / 2;
  sb.box(1.2, 0.3, RM.z1 - RM.z0 + 0.4, '#78909c', rmx, WALL_H, rmz); // สะพานแขวนมอเตอร์
  sb.cyl(0.45, 0.9, '#1565c0', rmx, WALL_H + 0.3, rmz, 10);
  const rmShaft = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.25), new THREE.MeshStandardMaterial({ color: '#ffca28' }));
  rmShaft.position.set(rmx, WALL_H + 1.25, rmz);
  scene.add(rmShaft);
  signs.push(createSign(sb, 'ถังกวนเร็ว', 'Rapid Mix', 134.6, 0, 22.4, 0, { w: 2.4, h: 1.1, postH: 1.2, bg: '#546e7a' }));

  /* ---------- อาคารจ่ายสารสร้างตะกอน ---------- */
  const CH = PLANT.chem;
  building(sb, col, { x: (CH.x0 + CH.x1) / 2, z: (CH.z0 + CH.z1) / 2, w: CH.x1 - CH.x0, d: CH.z1 - CH.z0, h: 4.5, wall: '#fafafa', roof: '#00897b', door: 's', roofType: 'flat' });
  for (const z of [-3.5, 0.5]) { sb.cyl(1.1, 3.6, '#e0f2f1', CH.x1 + 1.8, 0, z, 16); sb.box(1.4, 0.4, 0.05, '#00897b', CH.x1 + 1.8, 2.2, z + 1.12); col.addCyl(CH.x1 + 1.8, z, 1.15, -1, 3.6); }
  sb.pipe(0.12, RM.z0 + 1 - CH.z1, '#26a69a', 137, 1.9, (CH.z1 + RM.z0 + 1) / 2, 'z');
  for (const z of [CH.z1 + 2, RM.z0 - 1]) { sb.box(0.15, 1.9, 0.15, '#90a4ae', 137, 0, z); col.addCyl(137, z, 0.2, -1, 2); }
  signs.push(createSign(sb, 'อาคารจ่ายสารสร้างตะกอน', 'Coagulant Feed', 143.5, 0, 5.2, 0, { w: 3.6, h: 1.3, bg: '#00897b' }));
  inter.add({
    id: 'chem_info', tag: 'chem_info', pos: new THREE.Vector3(140, 0, 5), radius: 2.6, priority: 1,
    label: () => 'อ่านจุดความรู้: สารสร้างตะกอน',
    onInteract: () => {
      ctx.ui.info('อาคารจ่ายสารสร้างตะกอน', `<p>อาคารนี้เก็บและจ่าย <b>สารสร้างตะกอน (Coagulant)</b> เช่น สารส้ม ผ่านปั๊มจ่ายสารไปที่ถังกวนเร็ว (ท่อสีเขียว)</p><p>อนุภาคดินเล็ก ๆ ในน้ำมีประจุไฟฟ้าผลักกัน จึงลอยอยู่ได้นาน สารสร้างตะกอนช่วยลบล้างประจุ ทำให้อนุภาคเกาะกันเป็น <b>ฟล็อก (Floc)</b></p><p>ปริมาณที่จ่ายต้องเหมาะกับน้ำดิบในแต่ละวัน ซึ่งหาได้จากการทดลอง <b>Jar Test</b></p><p class="sim-tag">⚠️ ในเกมไม่ระบุสูตรหรือปริมาณจริงของการผลิต ค่าทั้งหมดเป็นแบบจำลอง</p>`);
      if (quests.isActive('q05')) bus.emit('interact', { tag: 'chem_info', id: 'chem_info' });
    },
  });

  /* ---------- 3) ถังกวนช้า (Flocculation) 3 ช่อง ---------- */
  const FL = PLANT.floc;
  channel(RM.x1, FL.x0, 14, 16);
  tank(FL, WALL_H, WATER_Y, { flow: [0, 0.35], foam: 0.8, deep: '#4f7d86', shallow: '#86a89a' });
  const chW = (FL.x1 - FL.x0) / 3;
  for (let i = 1; i < 3; i++) {
    const bx = FL.x0 + chW * i;
    const gap = i % 2 ? [FL.z0, FL.z1 - 2.2] : [FL.z0 + 2.2, FL.z1];
    sb.box(0.3, WALL_H - 0.1, gap[1] - gap[0], '#b0bec5', bx, 0, (gap[0] + gap[1]) / 2);
  }
  const paddles: THREE.Group[] = [];
  const paddleMat = new THREE.MeshStandardMaterial({ color: '#8d6e63' });
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#455a64' });
  for (let i = 0; i < 3; i++) {
    const px = FL.x0 + chW * (i + 0.5);
    const g = new THREE.Group();
    g.position.set(px, 0.95, (FL.z0 + FL.z1) / 2);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, FL.z1 - FL.z0 - 0.6, 6), shaftMat);
    shaft.rotation.x = Math.PI / 2;
    g.add(shaft);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, FL.z1 - FL.z0 - 1.6), paddleMat);
      board.position.set(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0);
      board.rotation.z = a;
      g.add(board);
    }
    scene.add(g);
    paddles.push(g);
    sb.box(0.5, 0.7, 0.5, '#1565c0', px, WALL_H, FL.z1 - 0.2);
  }
  signs.push(createSign(sb, 'ถังกวนช้า', 'Flocculation', 144, 0, 22.6, 0, { w: 2.4, h: 1.1, postH: 1.2, bg: '#546e7a' }));

  /* ---------- 4) ถังตกตะกอน (Sedimentation) มีหน้าต่างกระจก ---------- */
  const SD = PLANT.sed;
  channel(FL.x1, SD.x0, 14, 16);
  tank(SD, SED_WALL_H, SED_WATER_Y, { flow: [0, 0.18], foam: 0.4, depthScale: 2.2, deep: '#2f7398', shallow: '#6fb3bf' }, true);
  const winX0 = 165, winX1 = 181, winY0 = 0.35, winY1 = 2.2;
  const zS = SD.z1 - WALL_T / 2;
  sb.box(winX0 - SD.x0, SED_WALL_H, WALL_T, WALL, (SD.x0 + winX0) / 2, 0, zS);
  sb.box(SD.x1 - winX1, SED_WALL_H, WALL_T, WALL, (winX1 + SD.x1) / 2, 0, zS);
  sb.box(winX1 - winX0, winY0, WALL_T, WALL, (winX0 + winX1) / 2, 0, zS);
  sb.box(winX1 - winX0, SED_WALL_H - winY1, WALL_T, WALL, (winX0 + winX1) / 2, winY1, zS);
  for (let x = winX0; x <= winX1; x += 4) sb.box(0.15, winY1 - winY0, 0.5, '#607d8b', x, winY0, zS);
  sb.box(SD.x1 - SD.x0 + 0.1, 0.12, WALL_T + 0.1, '#4fc3f7', (SD.x0 + SD.x1) / 2, SED_WALL_H, zS);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(winX1 - winX0, winY1 - winY0, 0.06),
    new THREE.MeshStandardMaterial({ color: '#b3e5fc', transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false }),
  );
  glass.position.set((winX0 + winX1) / 2, (winY0 + winY1) / 2, SD.z1 - 0.05);
  glass.renderOrder = 3;
  scene.add(glass);
  // มวลน้ำมองผ่านกระจก
  const vol = new THREE.Mesh(
    new THREE.BoxGeometry(SD.x1 - SD.x0 - 0.9, SED_WATER_Y - 0.2, 5),
    new THREE.MeshStandardMaterial({ color: '#4f9fbf', transparent: true, opacity: 0.22, depthWrite: false }),
  );
  vol.position.set((SD.x0 + SD.x1) / 2, 0.15 + (SED_WATER_Y - 0.2) / 2, SD.z1 - 3);
  vol.renderOrder = 0;
  scene.add(vol);
  // ชั้นตะกอนก้นถัง (หนาขึ้นทางต้นถัง)
  for (let i = 0; i < 6; i++) {
    const x0 = SD.x0 + 0.4 + i * 4.2;
    sb.box(4.2, 0.35 - i * 0.05, SD.z1 - SD.z0 - 0.8, i % 2 ? '#8d6e63' : '#7b5e57', x0 + 2.1, 0.12, (SD.z0 + SD.z1) / 2);
  }
  // ฟล็อกที่ค่อย ๆ จม (อนุภาคแบบ instanced)
  const flocN = Math.round(220 * Math.max(0.5, preset.grass));
  const flocMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#a1887f', flatShading: true }), flocN);
  flocMesh.frustumCulled = false;
  scene.add(flocMesh);
  const rng = mulberry32(909);
  const flocs = Array.from({ length: flocN }, () => ({
    x: SD.x0 + 0.5 + rng() * (SD.x1 - SD.x0 - 1), y: 0.4 + rng() * (SED_WATER_Y - 0.6), z: SD.z1 - 0.6 - rng() * 4.2,
    s: 0.05 + rng() * 0.08, v: 0.05 + rng() * 0.12, ph: rng() * 6,
  }));
  const dummy = new THREE.Object3D();
  signs.push(createSign(sb, 'ถังตกตะกอน', 'Sedimentation • มองผ่านกระจกได้', 161.8, 0, 23.3, 0, { w: 3.2, h: 1.2, postH: 1.1, bg: '#546e7a' }));

  /* ---------- 5) ถังกรอง 4 ถัง (Filters) ---------- */
  const FT = PLANT.filters;
  channel(SD.x1, FT.x0, 14, 16);
  // รางกลางระหว่างแถวถัง
  channel(FT.x0, FT.x1, 14, 16);
  const beds: Rect[] = [
    { x0: FT.x0, x1: 200, z0: FT.z0, z1: 14 }, { x0: 202, x1: FT.x1, z0: FT.z0, z1: 14 },
    { x0: FT.x0, x1: 200, z0: 16, z1: FT.z1 }, { x0: 202, x1: FT.x1, z0: 16, z1: FT.z1 },
  ];
  const repair = beds[2];
  beds.forEach((b, i) => tank(b, WALL_H, i === 2 ? null : 1.1, { flow: [0, 0.05], foam: 0.3, depth: 0.9, deep: '#3b8fb3', shallow: '#7cc8d6' }));
  // ทางเดินระหว่างถังสองแถว (เหนือรางกลาง) ไม่ให้เดินขึ้น แต่ทำให้ดูเป็นโรงกรอง
  sb.box(1, 0.3, FT.z1 - FT.z0, '#78909c', 201, WALL_H, (FT.z0 + FT.z1) / 2);
  // ชั้นวัสดุกรองของถังที่กำลังซ่อม (แสดงเมื่อประกอบเสร็จ)
  const rx = (repair.x0 + repair.x1) / 2, rz = (repair.z0 + repair.z1) / 2, rw = repair.x1 - repair.x0 - 0.8, rd = repair.z1 - repair.z0 - 0.8;
  sb.box(rw, 0.2, rd, '#546e7a', rx, 0.15, rz); // ท่อรวบรวมน้ำ (underdrain)
  for (let x = repair.x0 + 1; x < repair.x1 - 0.5; x += 1.2) sb.pipe(0.06, rd - 0.2, '#b0bec5', x, 0.42, rz, 'z');
  const layer = (y0: number, t: number, color: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(rw, t, rd), new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 1 }));
    m.position.set(rx, y0 + t / 2, rz);
    m.receiveShadow = true;
    m.visible = false;
    scene.add(m);
    return m;
  };
  const layers = [layer(0.35, 0.25, '#9e9e9e'), layer(0.6, 0.3, '#e6c98f'), layer(0.9, 0.2, '#37474f')];
  const repairWater = water.addPlane(repair.x0 + WALL_T, repair.x1 - WALL_T, repair.z0 + WALL_T, repair.z1 - WALL_T, 1.3, { flowAxis: 'x', depth: 0.4, flow: [0, 0.05], foam: 0.3, deep: '#3b8fb3', shallow: '#7cc8d6' });
  repairWater.visible = false;
  // กรวยเตือนงานซ่อม
  const cones: THREE.Mesh[] = [];
  for (const [x, z] of [[191.2, 25.2], [198.8, 25.2]]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.7, 8), new THREE.MeshStandardMaterial({ color: '#ff7043' }));
    c.position.set(x, 0.35, z);
    scene.add(c);
    cones.push(c);
  }
  signs.push(createSign(sb, 'ถังกรอง', 'Rapid Sand Filters', 203.5, 0, 25.6, 0, { w: 2.6, h: 1.1, postH: 1.2, bg: '#546e7a' }));

  /* ---------- 6) ถังสัมผัสคลอรีน (Contact Tank) แบบทางน้ำคดเคี้ยว ---------- */
  const CT = PLANT.contact;
  channel(FT.x1, CT.x0, 9, 11);
  tank(CT, WALL_H, WATER_Y, { flow: [0, 0.45], foam: 0.6, deep: '#1f6fa0', shallow: '#5fb8d0' });
  const laneW = (CT.z1 - CT.z0) / 3;
  for (let i = 1; i < 3; i++) {
    const bz = CT.z0 + laneW * i;
    const span = i === 1 ? [CT.x0, CT.x1 - 2.2] : [CT.x0 + 2.2, CT.x1];
    sb.box(span[1] - span[0], WALL_H - 0.1, 0.3, '#b0bec5', (span[0] + span[1]) / 2, 0, bz);
  }
  const lz = (i: number) => CT.z0 + laneW * (i + 0.5);
  water.addFlowArrows([[CT.x0 + 0.5, lz(0)], [CT.x1 - 1.1, lz(0)], [CT.x1 - 1.1, lz(1)], [CT.x0 + 1.1, lz(1)], [CT.x0 + 1.1, lz(2)], [CT.x1 - 0.6, lz(2)]], WATER_Y + 0.05, 3.2, 1.6, 0.6);
  // ท่อออกไปถังเก็บน้ำใส
  const CW = PLANT.clearTank;
  // ท่อลอดใต้ทางเดินเลียบถังเก็บน้ำใส (z -11.2 .. -7.6) เพื่อให้เดินผ่านได้
  const cwMid = (CW.z0 + CW.z1) / 2, dipN = -7.6, dipS = -11.2;
  sb.pipe(0.35, CT.z1 - 3 - dipN + 0.35, '#1e88e5', 233.6, 0.8, (CT.z1 - 3 + dipN) / 2, 'z');
  sb.pipe(0.35, dipS - cwMid + 0.35, '#1e88e5', 233.6, 0.8, (dipS + cwMid) / 2, 'z');
  for (const z of [dipN, dipS]) {
    sb.rbox(1.3, 1.25, 0.6, '#90a4ae', 233.6, -0.1, z + (z === dipN ? -0.1 : 0.1), 0, 0.08);
    sb.box(1.0, 0.04, 0.04, '#ffca28', 233.6, 1.16, z + (z === dipN ? -0.42 : 0.42));
  }
  sb.box(1.2, 0.03, dipN - dipS - 0.6, '#78909c', 233.6, 0.0, (dipN + dipS) / 2);
  sb.pipe(0.35, 233.6 - CW.x1, '#1e88e5', (233.6 + CW.x1) / 2, 0.8, cwMid, 'x');
  col.addBox(233.0, -1, dipN - 0.4, 234.2, 1.2, CT.z1 - 3);
  col.addBox(233.0, -1, cwMid - 0.4, 234.2, 1.2, dipS + 0.4);
  col.addBox(CW.x1, -1, (CW.z0 + CW.z1) / 2 - 0.4, 234.1, 1.2, (CW.z0 + CW.z1) / 2 + 0.4);
  sb.pipe(0.3, 2, '#1e88e5', CT.x1 + 0.8, 0.8, CT.z1 - 3, 'x');
  water.addFlowArrows([[233.6, CT.z1 - 3], [233.6, (CW.z0 + CW.z1) / 2], [CW.x1, (CW.z0 + CW.z1) / 2]], 1.45, 3, 2.2, 0.35);
  signs.push(createSign(sb, 'ถังสัมผัสคลอรีน', 'Chlorine Contact Tank', 218.6, 0, 23.4, 0, { w: 3.2, h: 1.2, postH: 1.1, bg: '#546e7a' }));

  /* ---------- อาคารคลอรีน ---------- */
  const CL = PLANT.chlorine;
  building(sb, col, { x: (CL.x0 + CL.x1) / 2, z: (CL.z0 + CL.z1) / 2, w: CL.x1 - CL.x0, d: CL.z1 - CL.z0, h: 4, wall: '#fffde7', roof: '#f9a825', door: 's', roofType: 'flat' });
  sb.box(1.2, 1.2, 0.06, '#fdd835', CL.x0 + 2, 2.2, CL.z1 + 0.05);
  sb.box(0.8, 0.8, 0.07, '#212121', CL.x0 + 2, 2.4, CL.z1 + 0.06);
  sb.pipe(0.1, CT.z0 + 0.6 - CL.z1, '#c0ca33', 218, 1.75, (CL.z1 + CT.z0 + 0.6) / 2, 'z');
  for (const z of [CL.z1 + 1.5]) { sb.box(0.15, 1.75, 0.15, '#90a4ae', 218, 0, z); col.addCyl(218, z, 0.2, -1, 2); }
  const clLamp = new THREE.MeshBasicMaterial({ color: '#ffb300' });
  const clLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), clLamp);
  clLight.position.set(CL.x1 - 1.5, 3.4, CL.z1 + 0.15);
  scene.add(clLight);
  signs.push(createSign(sb, '⚠ อาคารคลอรีน', 'เฉพาะเจ้าหน้าที่ • สวมอุปกรณ์ป้องกัน', 224.2, 0, 5.4, 0, { w: 3.6, h: 1.3, bg: '#f57f17' }));
  inter.add({
    id: 'chlorine_safety', tag: 'chlorine_safety', pos: new THREE.Vector3(224, 0, 6.2), radius: 2.6, priority: 1,
    label: () => 'อ่านป้ายความปลอดภัย: อาคารคลอรีน',
    onInteract: () => {
      ctx.ui.info('⚠️ ความปลอดภัยในอาคารคลอรีน', `<p>คลอรีนใช้ <b>ฆ่าเชื้อโรค</b> ในน้ำ แต่คลอรีนเข้มข้นเป็น <b>สารอันตราย</b> ระคายเคืองตา จมูก และปอด</p><ul><li>เข้าได้เฉพาะเจ้าหน้าที่ที่ผ่านการอบรม และต้องสวมอุปกรณ์ป้องกัน</li><li>อาคารมีเครื่องตรวจจับการรั่วไหลและระบบความปลอดภัย</li><li>ถ้าได้กลิ่นผิดปกติ ให้ออกจากบริเวณไปในทิศเหนือลม แล้วแจ้งเจ้าหน้าที่ทันที</li></ul><p>💡 ในเกมนี้ เธอจะควบคุมผ่าน <b>แผงควบคุมจำลอง</b> ข้างถังสัมผัสคลอรีนเท่านั้น</p><p class="sim-tag">ข้อมูลความปลอดภัยแบบย่อเพื่อการเรียนรู้ ไม่ใช่คู่มือปฏิบัติงานจริง</p>`);
      if (quests.isActive('q08')) bus.emit('interact', { tag: 'chlorine_safety', id: 'chlorine_safety' });
    },
  });

  /* ---------- ถังเก็บน้ำใส (Phase 3) ---------- */
  sb.box(CW.x1 - CW.x0, 3.2, CW.z1 - CW.z0, '#b0bec5', (CW.x0 + CW.x1) / 2, 0, (CW.z0 + CW.z1) / 2);
  sb.box(CW.x1 - CW.x0 + 0.6, 0.3, CW.z1 - CW.z0 + 0.6, '#78909c', (CW.x0 + CW.x1) / 2, 3.2, (CW.z0 + CW.z1) / 2);
  for (let x = CW.x0 + 4; x < CW.x1; x += 6) sb.cyl(0.3, 0.8, '#eceff1', x, 3.5, (CW.z0 + CW.z1) / 2, 10);
  col.addBox(CW.x0, -1, CW.z0, CW.x1, 3.6, CW.z1);
  signs.push(createSign(sb, 'ถังเก็บน้ำใส', 'Clear Water Tank', (CW.x0 + CW.x1) / 2 - 2.5, 0, CW.z1 + 0.9, 0, { w: 3.4, h: 1.2, postH: 1.2, bg: '#0277bd' }));

  /* ---------- ห้องปฏิบัติการ และโต๊ะตรวจน้ำใต้หลังคา ---------- */
  const LB = PLANT.lab;
  building(sb, col, { x: (LB.x0 + LB.x1) / 2, z: (LB.z0 + LB.z1) / 2, w: LB.x1 - LB.x0, d: LB.z1 - LB.z0, h: 4, wall: '#ffffff', roof: '#26a69a', door: 'n', roofType: 'flat', windowColor: '#b2ebf2' });
  const cz0 = 37.2, cz1 = 41.8, cx0 = 134.5, cx1 = 144.5;
  for (const x of [cx0, cx1]) for (const z of [cz0, cz1]) { sb.box(0.2, 3, 0.2, '#b0bec5', x, 0, z); col.addCyl(x, z, 0.2, -1, 3); }
  sb.box(cx1 - cx0 + 0.8, 0.2, cz1 - cz0 + 0.8, '#26a69a', (cx0 + cx1) / 2, 3, (cz0 + cz1) / 2);
  const table = (x: number, z: number) => {
    sb.box(2.6, 0.08, 1.0, '#eceff1', x, 0.88, z);
    for (const dx of [-1.2, 1.2]) for (const dz of [-0.4, 0.4]) sb.box(0.08, 0.88, 0.08, '#90a4ae', x + dx, 0, z + dz);
    col.addBox(x - 1.3, -1, z - 0.5, x + 1.3, 1, z + 0.5);
  };
  table(137, 39.6); table(141.6, 39.6);
  // เครื่องมือวัดบนโต๊ะตรวจน้ำดิบ
  sb.box(0.4, 0.3, 0.3, '#1565c0', 136, 0.96, 39.6); sb.box(0.3, 0.35, 0.25, '#43a047', 136.7, 0.96, 39.7);
  sb.box(0.35, 0.3, 0.3, '#ef6c00', 137.4, 0.96, 39.6); sb.box(0.3, 0.25, 0.3, '#6a1b9a', 138.1, 0.96, 39.7);
  // ชุด Jar Test 6 บีกเกอร์
  sb.box(2.4, 0.1, 0.6, '#455a64', 141.6, 0.96, 39.6);
  sb.box(2.4, 0.1, 0.2, '#455a64', 141.6, 1.7, 39.6);
  for (let i = 0; i < 6; i++) {
    const bx = 140.6 + i * 0.4;
    sb.cyl(0.15, 0.4, i < 3 ? '#a1887f' : '#81d4fa', bx, 1.06, 39.6, 10);
    sb.cyl(0.02, 0.6, '#cfd8dc', bx, 1.1, 39.6, 6);
  }
  signs.push(createSign(sb, 'ห้องปฏิบัติการตรวจคุณภาพน้ำ', 'Water Quality Laboratory', 146.8, 0, 38.2, 0, { w: 3.8, h: 1.4, bg: '#00838f' }));
  const labAction = (id: MinigameId, quest: string, objective: string, title: string, idleHtml: string | (() => string)) => () => {
    if (quests.isActive(quest) && !quests.isObjectiveDone(quest, objective)) {
      const q = quests.def(quest);
      const before = q.objectives.slice(0, q.objectives.findIndex((o) => o.id === objective)).find((o) => o.type !== 'return' && !quests.isObjectiveDone(quest, o.id));
      if (before) { ctx.ui.aqua(`ก่อนอื่น ต้อง "${before.text}" ให้เสร็จก่อนนะ`); return; }
      ctx.ui.minigame(id);
      return;
    }
    ctx.ui.info(title, typeof idleHtml === 'string' ? idleHtml : idleHtml());
  };
  inter.add({
    id: 'raw_lab', tag: 'raw_lab', pos: new THREE.Vector3(137, 0, 38.3), radius: 2.2, priority: 1,
    label: () => (quests.isActive('q04') && !quests.isObjectiveDone('q04', 'lab') ? 'ตรวจตัวอย่างน้ำดิบ' : 'ดูโต๊ะตรวจน้ำดิบ'),
    onInteract: labAction('raw_lab', 'q04', 'lab', 'โต๊ะตรวจน้ำดิบ', `<p>โต๊ะนี้มีเครื่องวัดความขุ่น เครื่องวัด pH เครื่องวัดการนำไฟฟ้า และเครื่องวัดความเค็ม</p>${wqTable('inlet')}`),
  });
  inter.add({
    id: 'jar_bench', tag: 'jar_bench', pos: new THREE.Vector3(141.6, 0, 38.3), radius: 2.2, priority: 1,
    label: () => (quests.isActive('q05') && !quests.isObjectiveDone('q05', 'jar') ? 'ทดลอง Jar Test' : 'ดูชุด Jar Test'),
    onInteract: labAction('jar_test', 'q05', 'jar', 'ชุดทดลอง Jar Test', '<p>ชุดกวน 6 บีกเกอร์ ใช้ทดลองหาปริมาณสารสร้างตะกอนที่เหมาะสมกับน้ำดิบแต่ละวัน</p><p>ภารกิจ Jar Test Challenge รับได้จากพี่กมล</p>'),
  });
  ctx.npcs.spawn('scientist');
  ctx.npcs.spawn('kamon');
  ctx.npcs.spawn('kaew');

  /* ---------- จุดความรู้ Quest 06 (สีม่วง) ---------- */
  const infoPost = (x: number, z: number, color: string) => {
    sb.box(0.12, 1.1, 0.12, '#90a4ae', x, 0, z);
    sb.add(new THREE.BoxGeometry(1, 1, 1), color, x, 1.25, z, -0.4, 0, 0, 0.9, 0.6, 0.06);
    col.addCyl(x, z, 0.2, -1, 1.6);
  };
  const sedInfos = [
    { id: 'rapid', x: 137, z: 20.6, title: 'ถังกวนเร็ว (Rapid Mix)', html: `<p>สารสร้างตะกอนถูกเติมที่นี่ แล้ว <b>กวนอย่างแรงในเวลาสั้น ๆ</b> เพื่อให้สารกระจายไปทั่วน้ำ</p><p>ถ้าสารกระจายไม่ทั่ว บางส่วนของน้ำจะได้สารมากไป บางส่วนน้อยไป</p>${wqTable('coag')}` },
    { id: 'floc', x: 150, z: 22.6, title: 'ถังกวนช้า (Flocculation)', html: '<p>ใบกวนหมุน <b>ช้า ๆ</b> ให้ฟล็อกเล็ก ๆ ชนกันแล้วรวมเป็นก้อนใหญ่ขึ้น</p><p>ช่องแรกกวนเร็วกว่าช่องสุดท้ายเล็กน้อย เพราะฟล็อกที่โตแล้วจะแตกได้ง่ายถ้ากวนแรง</p>' },
    { id: 'sed', x: 163.5, z: 23.4, title: 'ถังตกตะกอน (Sedimentation)', html: `<p>น้ำไหลผ่านถังขนาดใหญ่ <b>อย่างช้า ๆ</b> ฟล็อกที่หนักกว่าน้ำจะจมลงก้นถังก่อนน้ำไหลถึงทางออก</p><p>มองผ่านหน้าต่างกระจกจะเห็นฟล็อกค่อย ๆ จม และชั้นตะกอนสีน้ำตาลที่ก้นถัง ตะกอนนี้ต้องระบายออกไปจัดการอย่างถูกวิธี</p>${wqTable('settled')}` },
  ];
  for (const ip of sedInfos) {
    infoPost(ip.x, ip.z, '#ab47bc');
    inter.add({
      id: `sedinfo_${ip.id}`, tag: 'sed_info', pos: new THREE.Vector3(ip.x, 0, ip.z + 0.9), radius: 2.2, priority: 1,
      label: () => `อ่านจุดความรู้: ${ip.title}`,
      onInteract: () => {
        ctx.ui.info(ip.title, ip.html);
        const flag = `q06_info_${ip.id}`;
        if (quests.isActive('q06') && !state.flag(flag)) { state.setFlag(flag); bus.emit('interact', { tag: 'sed_info', id: ip.id }); }
      },
    });
  }
  // แผงควบคุมถังตกตะกอน
  const panel = (x: number, z: number, color: string) => {
    sb.box(1.8, 1.1, 0.6, '#eceff1', x, 0, z);
    sb.add(new THREE.BoxGeometry(1, 1, 1), '#263238', x, 1.35, z - 0.15, -0.5, 0, 0, 1.6, 0.06, 0.5);
    sb.box(1.6, 0.06, 0.06, color, x, 1.1, z + 0.31);
    col.addBox(x - 0.9, -1, z - 0.3, x + 0.9, 1.4, z + 0.3);
  };
  panel(182, 23.6, '#ab47bc');
  inter.add({
    id: 'sed_panel', tag: 'sed_panel', pos: new THREE.Vector3(182, 0, 24.6), radius: 2.2, priority: 1,
    label: () => (quests.isActive('q06') && !quests.isObjectiveDone('q06', 'sim') ? 'ใช้แผงควบคุมถังตกตะกอน' : 'ดูสถานะถังตกตะกอน'),
    onInteract: labAction('sed_lab', 'q06', 'sim', 'สถานะถังตกตะกอน (จำลอง)', `<p>🟢 ถังตกตะกอนทำงานปกติ</p>${wqTable('settled')}`),
  });

  /* ---------- Quest 07: ป้ายความรู้ถังกรอง และแผงประกอบถังกรอง ---------- */
  infoPost(201, 24.6, '#fb8c00');
  inter.add({
    id: 'filter_info', tag: 'filter_info', pos: new THREE.Vector3(201, 0, 25.5), radius: 2, priority: 1,
    label: () => 'อ่านจุดความรู้: ถังกรอง',
    onInteract: () => {
      ctx.ui.info('ถังกรอง (Filter)', `<p>น้ำจากถังตกตะกอนยังมีอนุภาคเล็ก ๆ หลงเหลือ ถังกรองให้น้ำ <b>ซึมผ่านชั้นวัสดุกรองจากบนลงล่าง</b> เพื่อดักอนุภาคเหล่านั้น</p><ul><li><b>แอนทราไซต์</b> (ถ่านหินชนิดหนึ่ง) เม็ดใหญ่แต่เบา อยู่ชั้นบน ดักอนุภาคใหญ่ก่อน</li><li><b>ทรายกรอง</b> เม็ดเล็กกว่าและหนักกว่า อยู่ชั้นกลาง ดักอนุภาคละเอียด</li><li><b>กรวดรองรับ</b> อยู่ชั้นล่าง ไม่ให้ทรายหลุดลงไป</li><li><b>ท่อรวบรวมน้ำ</b> ที่ก้นถัง รวบรวมน้ำที่กรองแล้ว</li></ul><p>เมื่อใช้ไปนาน ชั้นกรองอุดตัน ต้อง <b>ล้างย้อน (Backwash)</b></p>${wqTable('filtered')}`);
      if (quests.isActive('q07')) bus.emit('interact', { tag: 'filter_info', id: 'filter_info' });
    },
  });
  panel(194.5, 25.0, '#fb8c00');
  inter.add({
    id: 'filter_panel', tag: 'filter_panel', pos: new THREE.Vector3(194.5, 0, 26), radius: 2.2, priority: 1,
    label: () => (quests.isActive('q07') && !quests.isObjectiveDone('q07', 'build') ? 'ประกอบชั้นวัสดุกรอง' : 'ดูสถานะถังกรอง'),
    onInteract: labAction('filter_build', 'q07', 'build', 'สถานะถังกรอง (จำลอง)', () => (state.flag('filter_built') ? '<p>🟢 ถังกรองทุกใบทำงานปกติ</p>' : '<p>🛠️ ถังนี้กำลังเปลี่ยนวัสดุกรอง ช่างแก้วต้องการผู้ช่วย</p>')),
  });

  /* ---------- Quest 08: แผงควบคุมการเติมคลอรีน ---------- */
  panel(224, 23.6, '#c0ca33');
  inter.add({
    id: 'chlorine_panel', tag: 'chlorine_panel', pos: new THREE.Vector3(224, 0, 24.6), radius: 2.2, priority: 1,
    label: () => (quests.isActive('q08') && !quests.isObjectiveDone('q08', 'dose') ? 'ควบคุมการเติมคลอรีน' : 'ดูสถานะการฆ่าเชื้อ'),
    onInteract: labAction('chlorine_lab', 'q08', 'dose', 'สถานะการฆ่าเชื้อ (จำลอง)', () => `<p>${state.flag('chlorine_ok') ? '🟢 ระบบเติมคลอรีนทำงานปกติ' : '🟡 รอเจ้าหน้าที่ตั้งค่าระบบเติมคลอรีน'}</p>${wqTable('disinfected')}`),
  });

  /* ---------- ป้าย ทางเดิน ไฟ ต้นไม้ ---------- */
  signs.push(createSign(sb, 'โรงงานผลิตน้ำ (แบบจำลอง)', 'Zone C • Water Treatment Plant', 126.5, h(126.5, 38), 38, 0.3, { w: 4, h: 1.6, bg: '#7e57c2' }));
  signs.push(createSign(sb, 'เส้นทางของน้ำ ➜', 'รับน้ำ ➜ กวน ➜ ตกตะกอน ➜ กรอง ➜ ฆ่าเชื้อ', 152, 0, 37.6, 0, { w: 4.4, h: 1.5, bg: '#0277bd' }));
  for (const [x, z] of [[160, 37], [190, 37], [222, 37], [150, 28.6], [212, 28.6]]) lampPost(sb, col, x, h(x, z), z);
  water.addFlowArrows([[IN.x0 + 1, 15], [FL.x1 - 0.6, 15]], WATER_Y + 0.05, 4, 1.4, 0.6);
  water.addFlowArrows([[SD.x0 + 0.8, 15], [SD.x1 - 0.8, 15]], SED_WATER_Y + 0.05, 5, 0.6, 0.7);
  water.addFlowArrows([[SD.x1 + 0.2, 15], [FT.x1 - 0.4, 15]], WATER_Y + 0.05, 4, 1.4, 0.5);

  /* ---------- Quest 10: รอบถังเก็บน้ำใส ---------- */
  // ทางเดินจากลานถังกรองไปถังเก็บน้ำใส (ฝั่งตะวันออกสุด ข้างท่อสีฟ้า)
  const WALK_X = 235.6;
  sb.rbox(2.4, 0.1, 37, '#cfd8dc', WALK_X, -0.06, 6.5, 0, 0.04);
  sb.rbox(38, 0.1, 3.2, '#cfd8dc', 217.6, -0.06, -9.4, 0, 0.04);
  for (const z of [16, 6, -4]) sb.box(0.9, 0.02, 0.5, '#ffffff', WALK_X, 0.05, z);
  signs.push(createSign(sb, 'ทางไปถังเก็บน้ำใส ➜', 'เดินขึ้นเหนือข้างท่อสีฟ้า', 230.8, 0, 23.0, 0, { w: 2.4, h: 1.0, postH: 1.0, bg: '#0277bd' }));
  // ท่อน้ำออกไปสถานีสูบจ่าย (ด้านตะวันตกของถัง)
  const outZ = (CW.z0 + CW.z1) / 2;
  sb.pipe(0.45, 14, '#1e88e5', CW.x0 - 7, 0.9, outZ, 'x');
  sb.rbox(1.2, 1.4, 1.2, '#1565c0', CW.x0 - 0.4, 0.2, outZ, 0, 0.1);
  col.addBox(CW.x0 - 14, -1, outZ - 0.6, CW.x0, 1.5, outZ + 0.6);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 18), new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.5 }));
  wheel.position.set(CW.x0 - 3, 1.85, outZ);
  wheel.rotation.y = Math.PI / 2;
  scene.add(wheel);
  sb.cyl(0.08, 0.6, '#78909c', CW.x0 - 3, 1.3, outZ, 6);
  signs.push(createSign(sb, 'ท่อส่งน้ำ ➜ สถานีสูบจ่าย', 'Zone E • ระบบจ่ายน้ำ', CW.x0 - 8, 0, outZ + 2.2, 0, { w: 3.4, h: 1.2, postH: 1.1, bg: '#1565c0' }));
  // บันไดและฝาตรวจ
  const ladX = 212;
  for (const dx of [-0.32, 0.32]) sb.box(0.07, 3.9, 0.07, '#90a4ae', ladX + dx, 0, CW.z1 + 0.12);
  for (let y = 0.35; y < 3.8; y += 0.4) sb.box(0.64, 0.05, 0.05, '#b0bec5', ladX, y, CW.z1 + 0.12);
  sb.rbox(1.2, 0.25, 1.2, '#455a64', ladX, 3.5, CW.z1 - 1.2, 0, 0.06);
  sb.box(0.5, 0.06, 0.3, '#ffca28', ladX, 3.76, CW.z1 - 1.2);
  col.addBox(ladX - 0.45, -1, CW.z1, ladX + 0.45, 3.9, CW.z1 + 0.3);
  // มาตรวัดระดับน้ำ
  const gX = 221;
  sb.rbox(0.8, 3.0, 0.12, '#fafafa', gX, 0.2, CW.z1 + 0.08, 0, 0.05);
  sb.box(0.22, 2.7 * 0.78, 0.04, '#0288d1', gX, 0.35, CW.z1 + 0.16);
  for (let i = 0; i <= 10; i++) sb.box(i % 5 ? 0.12 : 0.24, 0.02, 0.03, '#37474f', gX + 0.28, 0.35 + i * 0.27, CW.z1 + 0.15);
  // แผงควบคุมถังเก็บน้ำใส
  const kX = 231, kZ = -11.15;
  sb.rbox(1.6, 1.1, 0.7, '#eceff1', kX, 0, kZ, 0, 0.08);
  sb.add(new THREE.BoxGeometry(1, 1, 1), '#263238', kX, 1.3, kZ + 0.05, -0.55, 0, 0, 1.4, 0.06, 0.6);
  sb.box(1.4, 0.05, 0.05, '#0277bd', kX, 1.1, kZ + 0.36);
  col.addBox(kX - 0.8, -1, kZ - 0.35, kX + 0.8, 1.4, kZ + 0.35);
  const relLampMat = new THREE.MeshBasicMaterial({ color: '#ffb300' });
  const relLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), relLampMat);
  relLamp.position.set(kX + 0.6, 1.75, kZ);
  scene.add(relLamp);
  sb.cyl(0.04, 0.6, '#90a4ae', kX + 0.6, 1.1, kZ, 6);
  const clearInfos = [
    { id: 'outlet', x: CW.x0 - 1.2, z: -10.6, title: 'ท่อน้ำออกไปสถานีสูบจ่าย', html: `<p>น้ำที่ผลิตเสร็จแล้วออกจากถังทาง <b>ท่อสีฟ้าใหญ่</b> ไปยังสถานีสูบจ่าย ซึ่งจะสูบน้ำเข้าท่อประธานไปถึงบ้านเรือน</p><p>วาล์วสีแดงใช้เปิด-ปิดการส่งน้ำ จะเปิดได้เมื่อตรวจคุณภาพผ่านทุกค่าแล้วเท่านั้น</p><p>ที่ท่อน้ำออกมีเครื่องวัดคุณภาพน้ำต่อเนื่อง (ความขุ่น pH คลอรีน) ให้เจ้าหน้าที่ดูได้ตลอดเวลา</p>${wqTable('clear_check')}` },
    { id: 'hatch', x: ladX + 1.4, z: -10.6, title: 'ฝาตรวจและช่องระบายอากาศ', html: '<p>ถังเก็บน้ำใสต้อง <b>ปิดมิดชิด</b> เพื่อไม่ให้ฝุ่น ใบไม้ สัตว์ หรือน้ำฝนปนเปื้อนน้ำที่ผลิตแล้ว</p><ul><li>ช่องระบายอากาศ (ทรงเห็ดบนหลังคา) ให้อากาศเข้าออกได้เมื่อระดับน้ำขึ้นลง และมีตะแกรงกันสัตว์</li><li>ฝาตรวจต้อง <b>ล็อก</b> เสมอ เปิดได้เฉพาะเจ้าหน้าที่ที่ได้รับอนุญาต</li><li>ถังต้องตรวจและทำความสะอาดเป็นระยะ</li></ul>' },
    { id: 'gauge', x: gX + 1.4, z: -10.6, title: 'มาตรวัดระดับน้ำ', html: '<p>มาตรวัดบอกว่าในถังมีน้ำมากแค่ไหน (ตอนนี้ประมาณ 78% จำลอง)</p><p>ถังเก็บน้ำใสช่วย <b>สำรองน้ำ</b> ไว้ใช้ช่วงที่คนใช้น้ำมาก เช่น ตอนเช้าและเย็น และช่วยให้คลอรีนมีเวลาสัมผัสน้ำเพิ่มขึ้น</p><p>ถ้าระดับน้ำต่ำเกินไป อาจส่งน้ำได้ไม่พอ ถ้าสูงเกินไปน้ำอาจล้น เจ้าหน้าที่จึงต้องปรับการผลิตให้สมดุล</p><p class="sim-tag">ตัวเลขทั้งหมดเป็นข้อมูลจำลอง</p>' },
  ];
  for (const ip of clearInfos) {
    infoPost(ip.x, ip.z, '#0288d1');
    inter.add({
      id: `clearinfo_${ip.id}`, tag: 'clear_info', pos: new THREE.Vector3(ip.x, 0, ip.z + 0.9), radius: 2.2, priority: 1,
      label: () => `อ่านจุดความรู้: ${ip.title}`,
      onInteract: () => {
        ctx.ui.info(ip.title, ip.html);
        const flag = `q10_info_${ip.id}`;
        if (quests.isActive('q10') && !state.flag(flag)) { state.setFlag(flag); bus.emit('interact', { tag: 'clear_info', id: ip.id }); }
      },
    });
  }
  inter.add({
    id: 'clear_release', tag: 'clear_release', pos: new THREE.Vector3(kX, 0, kZ + 1.3), radius: 2.4, priority: 1,
    label: () => (quests.isActive('q10') && !quests.isObjectiveDone('q10', 'check') ? 'ตรวจสถานะก่อนส่งน้ำ' : 'ดูแผงควบคุมถังเก็บน้ำใส'),
    onInteract: labAction('clear_release', 'q10', 'check', 'แผงควบคุมถังเก็บน้ำใส (จำลอง)', () => `<p>${state.flag('clear_released') ? '🟢 อนุมัติส่งน้ำเข้าระบบจ่ายแล้ว' : '🟡 รอเจ้าหน้าที่ตรวจสถานะก่อนส่งน้ำ'}</p>${wqTable(state.flag('clear_released') ? 'clear' : 'clear_check')}`),
  });
  ctx.animators.push((dt, t) => {
    const ok = state.flag('clear_released');
    relLampMat.color.set(ok ? '#00e676' : (Math.sin(t * 2.5) > 0 ? '#ffb300' : '#ff6f00'));
    if (ok && wheel.rotation.x < Math.PI * 4) wheel.rotation.x += dt * 2.5;
  });

  /* ---------- รั้วและประตูระหว่าง Zone C และ Zone D (เปิดเมื่อจบ Quest 08) ---------- */
  const dx = ZONE_D_FENCE_X;
  for (const [z0, z1] of [[ZONE_D_GATE.z0 - GATE_WING, ZONE_D_GATE.z0], [ZONE_D_GATE.z1, ZONE_D_GATE.z1 + GATE_WING]] as [number, number][]) {
    addFence(sb, dx, z0, dx, z1, h, '#eceff1', 2.5, 1.3);
    col.addBox(dx - 0.25, -5, z0, dx + 0.25, 4, z1);
  }
  for (const z of [ZONE_D_GATE.z0 - 1, ZONE_D_GATE.z1 + 1]) sb.rbox(1.4, 3, 1.4, '#ffffff', dx, h(dx, z), z, 0, 0.12);
  const dArm = new THREE.Group();
  dArm.position.set(dx, h(dx, ZONE_D_GATE.z0 - 1) + 1.8, ZONE_D_GATE.z0 - 1);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.85), new THREE.MeshStandardMaterial({ color: i % 2 ? '#ffffff' : '#00838f' }));
    seg.position.z = 0.9 + i * 1.85;
    seg.castShadow = true;
    dArm.add(seg);
  }
  scene.add(dArm);
  const dGateCol = col.addBox(dx - 0.3, -2, ZONE_D_GATE.z0, dx + 0.3, 5, ZONE_D_GATE.z1, 'zone_d_gate');
  let dArmAngle = 0;
  const dUnlocked = () => state.data.unlockedZones.includes('D');
  ctx.animators.push((dt) => {
    const target = dUnlocked() ? -1.35 : 0;
    dArmAngle += (target - dArmAngle) * (1 - Math.exp(-dt * 3));
    dArm.rotation.x = dArmAngle;
    dGateCol.enabled = !dUnlocked();
  });
  inter.add({
    id: 'zone_d_gate', tag: 'gate', pos: new THREE.Vector3(dx - 1, 0, 32), radius: 4, enabled: () => !dUnlocked(),
    label: () => 'ประตูไป Zone D (ปิดอยู่)',
    onInteract: () => ctx.ui.aqua('ประตูศูนย์ห้องปฏิบัติการจะเปิดเมื่อเธอสำเร็จภารกิจ Germ Defender นะ'),
  });
  signs.push(createSign(sb, 'Zone D: ห้องปฏิบัติการ', 'เปิดเมื่อสำเร็จภารกิจ Germ Defender', dx - 3, h(dx - 3, 38.5), 38.5, -0.5, { bg: '#00838f', w: 3.8 }));

  /* ---------- V2: ลานจำลองกระบวนการผลิตน้ำ (Asset Pack V2) ---------- */
  const env = new THREE.Group();
  env.name = 'zoneC_glb';
  scene.add(env);
  buildProcessGallery(ctx, sb, env);

  const d = preset.treeDensity;
  // หอถังเก็บน้ำของโรงงาน (วางเมื่อพื้นที่ว่างเท่านั้น)
  if (!col.collides(228, 52, terrainHeight(228, 52), 2, 3.2)) { waterTower(ctx, sb, 228, 52, 0.6, 12); KEEP_CLEAR.push({ x0: 222, x1: 234, z0: 46, z1: 58 }); }
  decorateRoadside(ctx, sb, 126, 234, 103, [{ x0: 233, x1: 240, z0: 20, z1: 40 }], d);
  createBirds(ctx, 185, 0, Math.round(8 * Math.max(0.5, d)), 7);
  const areas: Rect[] = [
    { x0: 124, x1: 236, z0: -56, z1: -38 }, { x0: 152, x1: 184, z0: -32, z1: 0 }, { x0: 124, x1: 132, z0: -32, z1: 6 },
    { x0: 150, x1: 236, z0: 40, z1: 72 }, { x0: 124, x1: 150, z0: 56, z1: 72 },
  ];
  const trees = areas.flatMap((a, i) => scatterTrees(col, 51 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 70 * d), 0.4, 0.25));
  // V2: ต้นไม้ใบกว้างเขตร้อน (Asset Pack V1) แทนต้นกรวยเดิม
  tropicalForest(env, trees);
  const grass = areas.flatMap((a, i) => scatterSimple(61 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 12 * preset.grass)));
  scene.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: g.r < 0.2 }))));

  /* ---------- Animation ---------- */
  ctx.animators.push((dt, t) => {
    rmShaft.rotation.y += dt * 9;
    paddles.forEach((p, i) => { p.rotation.z -= dt * (1.1 - i * 0.3); });
    for (let i = 0; i < flocN; i++) {
      const f = flocs[i];
      f.x += dt * 0.55;
      f.y -= dt * f.v;
      f.s = Math.min(0.2, f.s + dt * 0.004);
      if (f.y < 0.45 || f.x > SD.x1 - 0.6) { f.x = SD.x0 + 0.5 + Math.random() * 3; f.y = 0.6 + Math.random() * (SED_WATER_Y - 0.8); f.s = 0.04 + Math.random() * 0.05; }
      dummy.position.set(f.x, f.y + Math.sin(t * 1.3 + f.ph) * 0.03, f.z);
      dummy.rotation.set(f.ph + t * 0.3, f.ph, 0);
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      flocMesh.setMatrixAt(i, dummy.matrix);
    }
    flocMesh.instanceMatrix.needsUpdate = true;
    const built = state.flag('filter_built');
    if (layers[0].visible !== built) { layers.forEach((l) => (l.visible = built)); repairWater.visible = built; cones.forEach((c) => (c.visible = !built)); }
    clLamp.color.set(state.flag('chlorine_ok') ? '#00e676' : (Math.sin(t * 2.5) > 0 ? '#ffb300' : '#ff6f00'));
  });

  const mesh = sb.build('zoneC_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
  signColliders(col, signs);
}
