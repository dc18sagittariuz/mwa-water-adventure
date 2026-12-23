import { meshyForest } from '../world/MeshyForest';
import * as THREE from 'three';
import { vfxSprite } from '../world/PaintedVFX';
import { DIST, ZONE_E_FENCE_X, ZONE_E_GATE, ZONE_F_FENCE_X, ZONE_F_GATE, type Rect } from '../config/worldLayout';
import { GRAPHICS_PRESETS } from '../config/settings';
import { StaticBuilder } from '../world/StaticBuilder';
import { terrainHeight } from '../world/Terrain';
import { createSign, createGrass, THAI_FONT } from '../world/Props';
import { streetLamps } from './streetLamps';
import { building, parkBenches, signColliders } from './buildings';
import { scatterTrees, scatterSimple, KEEP_CLEAR } from './common';
import { decorateRoadside, createBirds, createButterflies, waterTower, wavingFlag } from '../world/Decor';
import { zoneGate } from './gate';
import { wqTable } from './ZoneA';
import { bus } from '../core/EventBus';
import type { ZoneContext, MinigameId } from './ZoneContext';
import { placeInstances, placeAnimated, type AnimatedModel, type Placement } from '../assets/GLBAssets';
import { infoKiosks } from '../world/InfoKiosk';
import { placeModels, type MeshyModelName, type ModelPlacement } from '../world/MeshyModels';

/** จุดโต้ตอบที่เปิดมินิเกมเมื่อเป็นขั้นตอนของภารกิจ ไม่เช่นนั้นแสดงข้อมูล */
export function questAction(ctx: ZoneContext, id: MinigameId, quest: string, objective: string, title: string, html: () => string, before?: () => string | null) {
  return () => {
    const { quests } = ctx;
    if (quests.isActive(quest) && !quests.isObjectiveDone(quest, objective)) {
      const block = before?.();
      if (block) { ctx.ui.aqua(block); return; }
      ctx.ui.minigame(id);
      return;
    }
    ctx.ui.info(title, html());
  };
}

/**
 * Zone E: ระบบจ่ายน้ำ (แบบจำลองเพื่อการศึกษา)
 * สถานีสูบจ่าย ลานเครื่องสูบ หอถังสูง ศูนย์ควบคุมเครือข่ายท่อ จุดท่อแตก และลานโซลาร์เซลล์
 */
export function buildZoneE(ctx: ZoneContext) {
  const { scene, col, inter, state, quests } = ctx;
  const sb = new StaticBuilder();
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const signs: THREE.Object3D[] = [];

  /* ---------- V3: ประตูทางเข้า Zone E (เปิดเมื่อจบ Quest 10) ---------- */
  zoneGate(ctx, sb, signs, {
    x: ZONE_E_FENCE_X, gate: ZONE_E_GATE, zone: 'E', color: '#1565c0',
    label: 'ประตูไป Zone E ระบบจ่ายน้ำ (ปิดอยู่)', lockedMsg: 'ประตูสถานีสูบจ่ายจะเปิดเมื่อเธอสำเร็จภารกิจ Clear Water Ready นะ',
    signTitle: 'Zone E: ระบบจ่ายน้ำ', signSub: 'เปิดเมื่อสำเร็จภารกิจ Clear Water Ready',
  });
  const h = terrainHeight;
  const released = () => state.flag('clear_released');
  // V2: โมเดลจาก Asset Pack V2 (โหลดแบบ async) ของเดิมแยกไว้ใน legacy builder ใช้เมื่อโหลดไม่สำเร็จ
  const env = new THREE.Group();
  env.name = 'zoneE_glb';
  scene.add(env);
  const legacy = (name: string) => {
    const b = new StaticBuilder();
    return { b, use: () => { const m = b.build(name); if (m) env.add(m); } };
  };
  const D = (n: string) => `assets/distribution/${n}.glb`;
  const valves: { m: AnimatedModel | null; flag: () => boolean; last: boolean }[] = [];
  const valve = (p: Placement, flag: () => boolean) => {
    const v = { m: null as AnimatedModel | null, flag, last: flag() };
    valves.push(v);
    void placeAnimated(env, D('gate_valve'), p).then((m) => { v.m = m; });
  };
  /** วางโมเดล Meshy ถ้าโหลดไม่ได้ใช้รูปทรงเดิมที่วาดไว้ใน legacy */
  const meshyOr = (n: MeshyModelName, p: ModelPlacement, legacy: StaticBuilder, onLegacy?: () => void) => {
    // กลุ่มต้องอยู่ในฉากตั้งแต่ตอนสร้างโซน เพื่อให้ได้ตำแหน่งโซนก่อนแช่แข็ง matrix
    const g = new THREE.Group();
    g.name = `zoneE_${n}`;
    scene.add(g);
    void placeModels(g, n, [p]).then((m) => {
      if (m) return;
      const mesh = legacy.build(`zoneE_${n}_legacy`);
      if (mesh) g.add(mesh);
      onLegacy?.();
    });
  };

  /* ---------- ลานคอนกรีตและอาคารสถานีสูบจ่าย ---------- */
  const ST = DIST.station;
  sb.rbox(58, 0.1, 13, '#dfe6ea', 345, -0.05, 22.2, 0, 0.05); // ลานหน้าอาคารถึงขอบถนน
  for (let x = 318; x < 373; x += 4) sb.box(0.06, 0.01, 12.4, '#c9d3d8', x, 0.05, 22.2);
  building(sb, col, { x: (ST.x0 + ST.x1) / 2, z: (ST.z0 + ST.z1) / 2, w: ST.x1 - ST.x0, d: ST.z1 - ST.z0, h: 5.5, wall: '#e3f2fd', roof: '#1565c0', door: 's', roofType: 'flat', windowColor: '#b3e5fc' });
  signs.push(createSign(sb, 'สถานีสูบจ่ายน้ำ (แบบจำลอง)', 'Zone E • Distribution Pumping Station', 326, 0, 17.6, 0, { w: 4.4, h: 1.5, bg: '#1565c0' }));
  // ท่อประธานจากถังเก็บน้ำใส โผล่จากพื้นเข้าอาคารฝั่งตะวันตก
  sb.pipe(0.5, 4, '#1e88e5', ST.x0 - 2, 0.75, 9, 'x');
  sb.elbow(0.6, 0.5, '#1e88e5', ST.x0 - 4.2, 0.15, 9, 0, 0, 0);
  sb.rbox(1.6, 0.4, 1.6, '#90a4ae', ST.x0 - 4.6, -0.1, 9, 0, 0.1);
  col.addBox(ST.x0 - 5.4, -1, 8.2, ST.x0, 1.3, 9.8);
  signs.push(createSign(sb, 'ท่อประธาน', 'จากถังเก็บน้ำใส', ST.x0 - 4.6, 0, 11.2, 0, { w: 2.2, h: 0.9, postH: 0.9, bg: '#0277bd' }));

  /* ---------- ลานเครื่องสูบจ่าย ---------- */
  const PY = DIST.pumpYard;
  const pyx = (PY.x0 + PY.x1) / 2, pyz = (PY.z0 + PY.z1) / 2;
  sb.rbox(PY.x1 - PY.x0, 0.3, PY.z1 - PY.z0, '#b0bec5', pyx, -0.15, pyz, 0, 0.08);
  for (const x of [PY.x0 + 0.4, PY.x1 - 0.4]) for (const z of [PY.z0 + 0.4, PY.z1 - 0.4]) { sb.box(0.3, 5, 0.3, '#78909c', x, 0, z); col.addBox(x - 0.2, -1, z - 0.2, x + 0.2, 5, z + 0.2); }
  sb.rbox(PY.x1 - PY.x0 + 1.2, 0.3, PY.z1 - PY.z0 + 1.2, '#1565c0', pyx, 5, pyz, 0, 0.1);
  // ท่อด้านดูด (จากอาคาร) และท่อรวมด้านส่ง
  sb.pipe(0.42, PY.x0 - ST.x1 + 1, '#1e88e5', (PY.x0 + ST.x1) / 2, 0.9, 6, 'x');
  sb.pipe(0.42, PY.x1 - PY.x0 - 2, '#1e88e5', pyx, 0.9, 6, 'x');
  sb.pipe(0.42, PY.x1 - PY.x0 - 2, '#0d47a1', pyx, 0.9, 14, 'x');
  col.addBox(ST.x1, -1, 5.4, PY.x1 - 1, 1.4, 6.6);
  col.addBox(PY.x0 + 1, -1, 13.4, PY.x1 + 2, 1.4, 14.6);
  const couplings: THREE.Mesh[] = [];
  const cplMat = new THREE.MeshStandardMaterial({ color: '#ffb300', roughness: 0.5 });
  const pumpL = legacy('zoneE_pumps_legacy');
  const skids: Placement[] = [];
  for (let i = 0; i < 3; i++) {
    const px = PY.x0 + 3.5 + i * 5.5;
    pumpL.b.rbox(2.4, 0.4, 6.4, '#607d8b', px, 0, 10, 0, 0.08); // ฐานเครื่อง
    pumpL.b.cylR(0.75, 1.6, '#1976d2', px, 1.35, 8.6, Math.PI / 2, 0, 0, 16); // ตัวเรือนเครื่องสูบ
    pumpL.b.cylR(0.6, 2.4, '#43a047', px, 1.25, 11.8, Math.PI / 2, 0, 0, 16); // มอเตอร์
    for (let k = 0; k < 5; k++) pumpL.b.cylR(0.64, 0.06, '#388e3c', px, 1.25, 10.9 + k * 0.45, Math.PI / 2, 0, 0, 16);
    // V2: ชุดเครื่องสูบ + มอเตอร์ (GLB) วางตามแนวท่อ (แกนยาวตาม z)
    skids.push({ x: px, y: 0.15, z: 10.2, ry: -Math.PI / 2, s: [2.5, 1.35, 1.7] });
    sb.cylR(0.25, 2.4, '#1e88e5', px, 1.1, 7.0, Math.PI / 2, 0, 0, 10); // ท่อดูด
    sb.cylR(0.25, 4.6, '#0d47a1', px, 2.2, 11.6, 0, 0, 0, 10); // ท่อส่งขึ้น
    sb.cylR(0.25, 2.4, '#0d47a1', px, 4.4, 12.8, Math.PI / 2, 0, 0, 10);
    sb.cylR(0.25, 3.6, '#0d47a1', px, 2.6, 14, 0, 0, 0, 10);
    // วาล์วด้านส่ง (GLB, clip Turn เล่นเมื่อเริ่มจ่ายน้ำ เป็นเพียงภาพประกอบ)
    valve({ x: px, y: 0.9 - 0.22 * 1.8, z: 14, ry: Math.PI / 2, s: 1.8 }, released);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 8), cplMat);
    c.rotation.x = Math.PI / 2;
    c.position.set(px, 1.3, 10.2);
    scene.add(c);
    couplings.push(c);
    col.addBox(px - 1.2, -1, 7, px + 1.2, 2.2, 13);
  }
  void placeInstances(env, D('pump_motor_skid'), skids, { onFail: pumpL.use });
  // เกจวัดแรงดันบนท่อรวมด้านส่ง (ไม่มีตัวเลข เป็นเพียงภาพประกอบ)
  void placeInstances(env, D('pressure_gauge'), [0, 1, 2].map((i) => ({ x: PY.x0 + 5.3 + i * 5.5, y: 0.9 + 0.38, z: 14, s: 1.5 })), { castShadow: false });
  // ท่อส่งออกไปหอถังสูง และท่อจ่ายลงใต้ถนน
  const T = DIST.tower;
  sb.pipe(0.42, 14 - T.z - 1, '#0d47a1', PY.x1 + 2, 0.9, (14 + T.z + 1) / 2, 'z');
  sb.pipe(0.42, T.x - PY.x1 - 2, '#0d47a1', (T.x + PY.x1 + 2) / 2, 0.9, T.z + 1, 'x');
  col.addBox(PY.x1 + 1.4, -1, T.z + 0.4, PY.x1 + 2.6, 1.4, 14.6);
  sb.pipe(0.42, 6, '#0d47a1', 360, 0.9, 17, 'z');
  col.addBox(359.4, -1, 14, 360.6, 1.4, 20);
  sb.rbox(1.6, 0.9, 1.6, '#90a4ae', 360, -0.1, 20.4, 0, 0.1);
  signs.push(createSign(sb, 'เครื่องสูบจ่ายน้ำ', 'เพิ่มแรงดันส่งน้ำเข้าท่อ', PY.x0 + 1, 0, 18.6, 0, { w: 3, h: 1.1, postH: 1.1, bg: '#1565c0' }));

  /* ---------- หอถังสูง ---------- */
  waterTower(ctx, sb, T.x, T.z, 0, 12);
  KEEP_CLEAR.push({ x0: T.x - 5, x1: T.x + 5, z0: T.z - 5, z1: T.z + 5 });

  /* ---------- จุดความรู้ 3 จุด (Quest 11) ---------- */
  const infos = [
    { id: 'pumps', x: 355, z: 18.6, color: '#1565c0', title: 'เครื่องสูบจ่ายน้ำ', html: '<p>เครื่องสูบจ่าย <b>เพิ่มแรงดัน</b> ให้น้ำวิ่งไปตามท่อได้ไกล ๆ จนถึงก๊อกของทุกบ้าน</p><ul><li>มีหลายเครื่อง สลับกันทำงานและสำรองไว้เมื่อเครื่องใดต้องซ่อม</li><li>ช่วงคนใช้น้ำมาก (เช้า เย็น) เปิดเครื่องมากขึ้น ช่วงกลางคืนเปิดน้อยลง</li><li>มอเตอร์ใช้ไฟฟ้ามาก การประหยัดน้ำจึงช่วยประหยัดพลังงานด้วย</li></ul>' },
    { id: 'tower', x: 371.5, z: -3.2, color: '#0288d1', title: 'หอถังสูง', html: '<p>หอถังสูงเก็บน้ำไว้ <b>บนที่สูง</b> แรงโน้มถ่วงช่วยดันน้ำลงไปในท่อ ทำให้แรงดันน้ำสม่ำเสมอ</p><ul><li>ช่วงที่คนใช้น้ำน้อย น้ำจะถูกสูบขึ้นไปเก็บไว้</li><li>ช่วงที่คนใช้น้ำมาก น้ำจากหอถังช่วยเสริมให้ทุกบ้านยังมีน้ำไหลแรงพอ</li><li>ถังต้องปิดมิดชิดและทำความสะอาดเป็นระยะ เหมือนถังเก็บน้ำใส</li></ul>' },
    { id: 'meter', x: DIST.meter.x, z: DIST.meter.z + 0.6, color: '#00897b', title: 'มาตรวัดน้ำขนาดใหญ่', html: `<p>มาตรวัดน้ำขนาดใหญ่วัดว่า <b>น้ำออกจากสถานีไปเท่าไร</b> เมื่อเทียบกับผลรวมมาตรวัดน้ำของทุกบ้าน จะรู้ว่ามี <b>น้ำสูญเสีย</b> ระหว่างทางมากแค่ไหน</p><p>ถ้าน้ำสูญเสียมาก แปลว่าอาจมีท่อรั่วที่มองไม่เห็นอยู่ใต้ดิน ต้องออกสำรวจหาและซ่อม</p>${wqTable('network')}` },
  ];
  // ตู้จุดความรู้แบบจอสัมผัส หันจอไปทางจุดยืนอ่าน (+z)
  infoKiosks(scene, col, infos.map((ip) => ({ x: ip.x, y: terrainHeight(ip.x, ip.z), z: ip.z, color: ip.color })), 'zoneE_info_kiosks');
  for (const ip of infos) {
    inter.add({
      id: `distinfo_${ip.id}`, tag: 'dist_info', pos: new THREE.Vector3(ip.x, 0, ip.z + 1), radius: 2.2, priority: 1,
      label: () => `อ่านจุดความรู้: ${ip.title}`,
      onInteract: () => {
        ctx.ui.info(ip.title, ip.html);
        const flag = `q11_info_${ip.id}`;
        if (quests.isActive('q11') && !state.flag(flag)) { state.setFlag(flag); bus.emit('interact', { tag: 'dist_info', id: ip.id }); }
      },
    });
  }
  // มาตรวัดน้ำขนาดใหญ่ (บ่อมาตร)
  const MT = DIST.meter;
  sb.rbox(2.6, 0.5, 1.8, '#9e9e9e', MT.x, -0.1, MT.z - 0.8, 0, 0.08);
  // ท่อพร้อมมาตรวัดน้ำ (โมเดล Meshy ยาว 2.8 m หน้าปัดอยู่ด้านบน)
  const mtL = new StaticBuilder();
  mtL.pipe(0.3, 2.8, '#1e88e5', MT.x, 0.55, MT.z - 0.8, 'x');
  mtL.cylR(0.42, 0.5, '#455a64', MT.x, 0.85, MT.z - 0.8, 0, 0, 0, 16);
  mtL.cylR(0.34, 0.05, '#fafafa', MT.x, 1.12, MT.z - 0.8, 0, 0, 0, 16);
  meshyOr('flow_meter', { x: MT.x, y: 0.3, z: MT.z - 0.8, s: 2.8 }, mtL);
  col.addBox(MT.x - 1.4, -1, MT.z - 1.7, MT.x + 1.4, 1.2, MT.z + 0.1);

  /* ---------- ศูนย์ควบคุมเครือข่ายท่อ (Quest 11: ต่อท่อ) ---------- */
  const K = DIST.kiosk;
  sb.rbox(2.2, 1.1, 0.9, '#eceff1', K.x, 0, K.z, 0, 0.08);
  sb.add(new THREE.BoxGeometry(1, 1, 1), '#263238', K.x, 1.45, K.z - 0.06, -0.25, 0, 0, 2.0, 1.1, 0.12);
  sb.rbox(2.6, 0.2, 1.3, '#1565c0', K.x, 2.4, K.z, 0, 0.06);
  for (const s of [-1, 1]) sb.box(0.1, 1.4, 0.1, '#90a4ae', K.x + s * 1.2, 1.0, K.z - 0.5);
  col.addBox(K.x - 1.2, -1, K.z - 0.55, K.x + 1.2, 2.5, K.z + 0.45);
  const scr = document.createElement('canvas');
  scr.width = 256; scr.height = 128;
  const scrTex = new THREE.CanvasTexture(scr);
  scrTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }));
  screen.position.set(K.x, 1.48, K.z + 0.02);
  screen.rotation.x = -0.25;
  scene.add(screen);
  let scrSig = '';
  const drawScreen = () => {
    const sig = `${state.flag('pipe_connected') ? 1 : 0}${state.flag('leak_fixed') ? 1 : 0}`;
    if (sig === scrSig) return;
    scrSig = sig;
    const c = scr.getContext('2d')!;
    c.fillStyle = '#0b2533'; c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#4dd0e1'; c.font = `700 20px ${THAI_FONT}`; c.fillText('เครือข่ายท่อ (จำลอง)', 12, 28);
    c.font = `500 18px ${THAI_FONT}`;
    c.fillStyle = sig[0] === '1' ? '#69f0ae' : '#ffb74d'; c.fillText(sig[0] === '1' ? '● ต่อท่อครบ 3 เป้าหมาย' : '● เส้นทางท่อยังไม่ครบ', 12, 64);
    c.fillStyle = sig[1] === '1' ? '#69f0ae' : '#ff8a80'; c.fillText(sig[1] === '1' ? '● ไม่มีจุดท่อแตก' : '● พบท่อแตก 1 จุด', 12, 98);
    scrTex.needsUpdate = true;
  };
  drawScreen();
  inter.add({
    id: 'pipe_puzzle', tag: 'pipe_puzzle', pos: new THREE.Vector3(K.x, 0, K.z + 1.4), radius: 2.4, priority: 1,
    label: () => (quests.isActive('q11') && !quests.isObjectiveDone('q11', 'puzzle') ? 'ต่อท่อในศูนย์ควบคุมเครือข่าย' : 'ดูแผงควบคุมเครือข่ายท่อ'),
    onInteract: questAction(ctx, 'pipe_puzzle', 'q11', 'puzzle', '🗺️ ศูนย์ควบคุมเครือข่ายท่อ', () => `<p>${state.flag('pipe_connected') ? '🟢 น้ำไหลถึงบ้านเรือน โรงเรียน และโรงพยาบาลครบแล้ว' : 'แผงนี้แสดงเส้นทางท่อจากสถานีสูบจ่ายไปยังชุมชน ภารกิจ Pipeline Hero รับได้จากพี่ประสิทธิ์'}</p>${wqTable('network')}`),
  });

  /* ---------- จุดเก็บตัวอย่างน้ำในเครือข่าย ---------- */
  const SP = DIST.sampleTap;
  // ตู้ก๊อกน้ำสีฟ้า (โมเดล Meshy สูง ~1.45 m ก๊อกหันไป +z)
  const spL = new StaticBuilder();
  spL.rbox(0.7, 1.2, 0.5, '#0288d1', SP.x, 0, SP.z, 0, 0.1);
  spL.cylR(0.06, 0.35, '#cfd8dc', SP.x, 0.95, SP.z + 0.35, Math.PI / 2, 0, 0, 10);
  meshyOr('water_fountain', { x: SP.x, y: 0, z: SP.z, s: 0.6 }, spL);
  col.addBox(SP.x - 0.4, -1, SP.z - 0.3, SP.x + 0.4, 1.2, SP.z + 0.3);
  inter.add({
    id: 'network_sample', tag: 'network_sample', pos: new THREE.Vector3(SP.x, 0, SP.z + 1.1), radius: 2, priority: 1,
    label: () => 'ดูจุดเก็บตัวอย่างน้ำในเครือข่ายท่อ',
    onInteract: () => ctx.ui.info('🧪 จุดเก็บตัวอย่างน้ำในเครือข่าย', `<p>เจ้าหน้าที่เก็บตัวอย่างน้ำจากจุดแบบนี้ที่กระจายอยู่ทั่วเครือข่ายท่อ เพื่อตรวจว่าน้ำยังสะอาดตลอดทาง</p>${wqTable(!state.flag('leak_fixed') ? 'network_leak' : 'network')}`),
  });

  /* ---------- จุดท่อแตกข้างถนน (Quest 11: ซ่อมท่อ) ---------- */
  const L = DIST.leak;
  const ly = h(L.x, L.z);
  sb.rbox(4.2, 0.12, 2.6, '#5d4037', L.x, ly - 0.08, L.z, 0, 0.05);
  for (const [dx, dz] of [[-2.6, -1.7], [2.6, -1.7], [-2.6, 1.7], [2.6, 1.7], [0, -1.9]]) {
    sb.cylR(0.22, 0.6, '#ff6f00', L.x + dx, ly + 0.3, L.z + dz, 0, 0, 0, 10);
    sb.cylR(0.23, 0.1, '#ffffff', L.x + dx, ly + 0.36, L.z + dz, 0, 0, 0, 10);
  }
  sb.rbox(2.2, 0.5, 0.15, '#ffffff', L.x + 3.6, ly + 0.5, L.z, Math.PI / 2, 0.03);
  sb.box(0.15, 0.2, 2.2, '#e53935', L.x + 3.6, ly + 0.7, L.z);
  col.addBox(L.x - 2.2, -1, L.z - 1.4, L.x + 2.2, ly + 1.2, L.z + 1.4);
  // V2: ประแจซ่อมท่อวางข้างหลุมซ่อม (ภาพประกอบ)
  void placeInstances(env, 'assets/items/repair_wrench.glb', [{ x: L.x - 3.0, y: ly + 0.02, z: L.z - 1.9, ry: 0.8, s: 2.2 }], { castShadow: false });
  // วาล์วปิด-เปิดช่วงท่อที่ซ่อม (GLB): หมุนเมื่อซ่อมเสร็จ (ภาพประกอบเท่านั้น)
  // ท่อพร้อมวาล์วและข้อต่อ (โมเดล Meshy ยาว 4.6 m วาล์วอยู่ฝั่งตะวันตก ข้อต่ออยู่ตรงจุดแตก)
  const lkL = new StaticBuilder();
  lkL.pipe(0.3, 4.6, '#1e88e5', L.x, ly + 0.05, L.z, 'x');
  meshyOr('valve_assembly', { x: L.x, y: ly - 0.22, z: L.z, ry: Math.PI, s: 4.6 }, lkL,
    () => valve({ x: L.x - 1.7, y: ly + 0.05 - 0.22 * 1.3, z: L.z, ry: Math.PI / 2, s: 1.3 }, () => state.flag('leak_fixed')));
  signs.push(createSign(sb, '⚠ งานซ่อมท่อ', 'ขออภัยในความไม่สะดวก', L.x - 3.8, ly, L.z - 2.4, 0, { w: 2.6, h: 1.0, postH: 0.9, bg: '#ef6c00' }));
  // น้ำพุ่งจากท่อแตก (ซ่อนเมื่อซ่อมเสร็จ)
  const spray = new THREE.Group();
  const dropGeo = new THREE.SphereGeometry(0.09, 6, 4);
  const dropMat = new THREE.MeshStandardMaterial({ color: '#81d4fa', transparent: true, opacity: 0.85, roughness: 0.1 });
  const drops = Array.from({ length: 26 }, (_, i) => {
    const d = new THREE.Mesh(dropGeo, dropMat);
    d.userData = { ph: i / 26, a: (i * 2.39) % (Math.PI * 2) };
    spray.add(d);
    return d;
  });
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20), new THREE.MeshStandardMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.5, roughness: 0.05 }));
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(L.x, ly + 0.04, L.z);
  spray.add(puddle);
  // เฟส 2: น้ำพุ่งและน้ำกระเซ็นวาดมือ (sprite) ซ้อนกับหยดน้ำเดิม ขยับเบา ๆ ให้ดูมีชีวิต
  const jet = vfxSprite('splash', 3, 2.2);
  jet.position.set(L.x, ly + 1.0, L.z);
  const crown = vfxSprite('splash', 0, 1.6);
  crown.position.set(L.x + 0.6, ly + 0.45, L.z + 0.4);
  jet.onBeforeRender = () => { const t = performance.now() / 1000; jet.scale.set(2.2 + Math.sin(t * 9) * 0.12, 2.2 + Math.sin(t * 7) * 0.18, 1); crown.scale.setScalar(1.6 + Math.sin(t * 6 + 1) * 0.15); };
  spray.add(jet, crown);
  scene.add(spray);
  const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 12), new THREE.MeshStandardMaterial({ color: '#b0bec5', metalness: 0.6, roughness: 0.3 }));
  clamp.rotation.z = Math.PI / 2;
  clamp.position.set(L.x + 0.3, ly + 0.05, L.z);
  scene.add(clamp);
  inter.add({
    id: 'leak_fix', tag: 'leak_fix', pos: new THREE.Vector3(L.x, 0, L.z - 2.4), radius: 2.6, priority: 1,
    label: () => (state.flag('leak_fixed') ? 'ดูจุดซ่อมท่อ' : quests.isActive('q11') ? 'ซ่อมท่อแตก' : 'ดูท่อแตก'),
    onInteract: questAction(ctx, 'leak_fix', 'q11', 'leak', '🚧 จุดซ่อมท่อ', () => (state.flag('leak_fixed')
      ? '<p>✅ ซ่อมท่อเรียบร้อย ล้างท่อและตรวจคลอรีนแล้ว น้ำกลับมาจ่ายตามปกติ</p>'
      : '<p>ท่อแตก! น้ำสะอาดไหลทิ้ง และสิ่งสกปรกอาจซึมเข้าท่อ ช่างนกกำลังรอเจ้าหน้าที่จากสถานีสูบจ่ายมาช่วยซ่อม (ภารกิจ Pipeline Hero)</p>')),
  });

  /* ---------- ลานโซลาร์เซลล์ (ภารกิจย่อย Green Energy) ---------- */
  const SO = DIST.solar;
  sb.rbox(SO.x1 - SO.x0 + 2, 0.08, 9, '#cfd8dc', (SO.x0 + SO.x1) / 2 + 1, h(329, 46) - 0.04, 46, 0, 0.04);
  const slots: [number, number][] = [[322, 46], [327.5, 46], [333, 46], [338.5, 46]];
  const panelMat = new THREE.MeshStandardMaterial({ color: '#1a3a6b', metalness: 0.4, roughness: 0.25 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#cfd8dc', metalness: 0.5, roughness: 0.4 });
  const solarL = legacy('zoneE_solar_posts_legacy');
  let solarGLB = false;
  const panels = slots.map(([x, z], i) => {
    const y = h(x, z);
    sb.rbox(4.6, 0.25, 0.6, '#9e9e9e', x, y, z + 1.0, 0, 0.05);
    sb.rbox(4.6, 0.25, 0.6, '#9e9e9e', x, y, z - 1.0, 0, 0.05);
    for (const s of [-1.8, 1.8]) { solarL.b.box(0.12, 1.5, 0.12, '#90a4ae', x + s, y, z - 0.9); solarL.b.box(0.12, 0.8, 0.12, '#90a4ae', x + s, y, z + 0.9); }
    col.addBox(x - 2.3, -1, z - 1.3, x + 2.3, y + 1.3, z + 1.3);
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 2.4), panelMat);
    const f = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 2.5), frameMat);
    f.position.y = -0.05;
    g.add(p, f);
    for (let k = 1; k < 4; k++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 2.38), frameMat); ln.position.x = -2.2 + k * 1.1; g.add(ln); }
    g.position.set(x, y + 1.25, z);
    g.rotation.x = -0.45;
    g.visible = state.flag(`solar_${i}`);
    scene.add(g);
    // V2: แผงโซลาร์ (GLB) แสดงเมื่อติดตั้งแล้ว หันรับแดดทางใต้ (-z) เหมือนแผงเดิม
    const holder = new THREE.Group();
    holder.position.set(x, y + 0.12, z);
    holder.visible = false;
    env.add(holder);
    g.userData.glb = holder;
    void placeInstances(holder, D('solar_array'), [{ x: 0, y: 0, z: 0, ry: Math.PI, s: [1.6, 1.15, 1.35] }]).then((m) => { if (m) solarGLB = true; else solarL.use(); });
    inter.add({
      id: `solar_slot_${i}`, tag: 'solar_slot', pos: new THREE.Vector3(x, 0, z - 2.2), radius: 2.0, priority: 1,
      enabled: () => !state.flag(`solar_${i}`),
      label: () => 'ติดตั้งแผงโซลาร์เซลล์',
      onInteract: () => {
        if (!quests.isActive('side_energy')) { ctx.ui.aqua('ฐานแผงโซลาร์ว่างอยู่ ภารกิจ Green Energy จะเปิดเมื่อจบภารกิจ Clear Water Ready'); return; }
        state.setFlag(`solar_${i}`);
        bus.emit('interact', { tag: 'solar_slot', id: String(i) });
        ctx.ui.toast(`☀️ ติดตั้งแผงโซลาร์แล้ว ${slots.filter((_, k) => state.flag(`solar_${k}`)).length}/4`, 'success');
      },
    });
    return g;
  });
  const SQ = { x: 342.5, z: 46 };
  sb.rbox(1.2, 1.6, 0.8, '#eceff1', SQ.x, h(SQ.x, SQ.z), SQ.z, 0, 0.08);
  sb.box(0.8, 0.5, 0.05, '#263238', SQ.x, h(SQ.x, SQ.z) + 0.9, SQ.z - 0.42);
  sb.box(0.6, 0.12, 0.06, '#fdd835', SQ.x, h(SQ.x, SQ.z) + 1.5, SQ.z - 0.42);
  col.addBox(SQ.x - 0.6, -1, SQ.z - 0.4, SQ.x + 0.6, 1.7, SQ.z + 0.4);
  signs.push(createSign(sb, 'ลานโซลาร์เซลล์', 'พลังงานสะอาดสำหรับเครื่องสูบน้ำ', 318.5, h(318.5, 40), 40, 0, { w: 3.2, h: 1.1, postH: 1.0, bg: '#f9a825' }));
  inter.add({
    id: 'solar_quiz', tag: 'solar_quiz', pos: new THREE.Vector3(SQ.x, 0, SQ.z - 1.4), radius: 2.0, priority: 1,
    label: () => (quests.isActive('side_energy') && !quests.isObjectiveDone('side_energy', 'quiz') ? 'ตอบคำถามที่ตู้ควบคุมโซลาร์' : 'ดูตู้ควบคุมโซลาร์'),
    onInteract: questAction(ctx, 'solar_quiz', 'side_energy', 'quiz', '☀️ ตู้ควบคุมโซลาร์เซลล์ (จำลอง)', () => {
      const n = slots.filter((_, k) => state.flag(`solar_${k}`)).length;
      return `<p>แผงโซลาร์ที่ติดตั้งแล้ว ${n}/4 แผง</p><p>ไฟฟ้าจากแสงอาทิตย์ช่วยลดค่าไฟของเครื่องสูบน้ำในช่วงกลางวัน <span class="sim-tag">(ตัวเลขจำลอง)</span></p>`;
    }, () => (quests.isObjectiveDone('side_energy', 'panels') ? null : 'ติดตั้งแผงโซลาร์ให้ครบ 4 แผงก่อน แล้วค่อยมาตอบคำถามนะ')),
  });

  /* ---------- NPC ---------- */
  ctx.npcs.spawn('distribution');
  ctx.npcs.spawn('nok');

  /* V3: ประตูไป Zone F ย้ายไปสร้างที่ทางเข้าของ Zone F (ZoneF.ts) */
  signs.push(createSign(sb, 'Zone E: ระบบจ่ายน้ำ', 'Water Distribution', ZONE_E_FENCE_X + 6, h(ZONE_E_FENCE_X + 6, 38.5), 38.5, -0.2, { bg: '#1565c0', w: 3.8 }));

  /* ---------- V2: ถังเก็บน้ำใส ต้นทางท่อประธาน + ท่อจ่ายแบบตัดขวาง ---------- */
  const RV = { x: 317.6, z: 3.8 };
  void placeInstances(env, D('clear_water_reservoir'), [{ x: RV.x, y: h(RV.x, RV.z), z: RV.z, ry: 0, s: 1 }]);
  col.addBox(RV.x - 3.3, -1, RV.z - 2.8, RV.x + 3.3, 3.5, RV.z + 3.15);
  inter.add({
    id: 'info_reservoir', tag: 'info', pos: new THREE.Vector3(ST.x0 - 4.6, 0, 12.4), radius: 2.0,
    label: () => 'อ่านป้าย: ถังเก็บน้ำใส และท่อประธาน',
    onInteract: () => ctx.ui.info('🛢️ ถังเก็บน้ำใส (แบบจำลอง)', '<p>น้ำที่ผ่านการผลิตและฆ่าเชื้อแล้วถูกพักไว้ใน <b>ถังปิดมิดชิด</b> ก่อนเครื่องสูบจ่ายจะดันเข้าท่อประธาน</p><p>ถังต้องปิดสนิท ป้องกันสิ่งปนเปื้อน และทำความสะอาดเป็นระยะ และยังต้องตรวจคลอรีนคงเหลือก่อนจ่ายออกไป</p><p class="sim-tag">โมเดลเพื่อการเรียนรู้ ไม่ใช่ผังของสถานีจริง</p>'),
  });
  const CW = { x: 364, z: 25.5 };
  void placeInstances(env, D('pipeline_cutaway'), [{ x: CW.x, y: h(CW.x, CW.z), z: CW.z, ry: 0, s: 1 }]);
  col.addBox(CW.x - 2.15, -1, CW.z - 1.25, CW.x + 2.15, 1.1, CW.z + 1.25);
  inter.add({
    id: 'info_pipeline_cutaway', tag: 'info', pos: new THREE.Vector3(CW.x, 0, CW.z - 2.1), radius: 2.0,
    label: () => 'ดูท่อจ่ายน้ำแบบตัดขวาง',
    onInteract: () => ctx.ui.info('🔧 ท่อจ่ายน้ำใต้ดิน (ภาพตัดขวางจำลอง)', '<p>ท่อจ่ายน้ำส่วนใหญ่ <b>ฝังอยู่ใต้ดิน</b> มีทรายรองรอบท่อเพื่อกันกระแทก และมีวาล์วแบ่งช่วงไว้ปิดเฉพาะส่วนเมื่อต้องซ่อม</p><p>เมื่อท่อแตก นอกจากน้ำจะสูญเสีย สิ่งสกปรกยังอาจซึมเข้าท่อได้ หลังซ่อมจึงต้องล้างท่อและตรวจคลอรีนก่อนจ่ายน้ำต่อ</p><p class="sim-tag">โมเดลจัดแสดง ไม่ใช่แผนผังเครือข่ายท่อจริง</p>'),
  });

  /* ---------- ตกแต่ง ---------- */
  streetLamps(scene, col, [[318, 22.5], [346, 22.5], [372, 22.5], [330, 38], [366, 38]], h, 'zoneE_lamps');
  parkBenches(scene, col, [{ x: 350, y: 0, z: 26.4, ry: Math.PI }], 'zoneE_benches');
  sb.cyl(0.07, 6, '#cfd8dc', ST.x0 - 1.5, 0, ST.z1 + 2.5, 10);
  col.addCyl(ST.x0 - 1.5, ST.z1 + 2.5, 0.15, -1, 6);
  wavingFlag(ctx, ST.x0 - 1.43, 5.35, ST.z1 + 2.5, '#1565c0');
  KEEP_CLEAR.push(
    { x0: 314, x1: 376, z0: -2, z1: 29 }, { x0: T.x - 6, x1: T.x + 6, z0: T.z - 6, z1: T.z + 6 },
    { x0: SO.x0 - 2, x1: SO.x1 + 6, z0: SO.z0 - 1, z1: SO.z1 + 1 }, { x0: L.x - 6, x1: L.x + 6, z0: L.z - 5, z1: L.z + 4 },
  );
  const d = preset.treeDensity;
  decorateRoadside(ctx, sb, ZONE_E_FENCE_X + 2, ZONE_F_FENCE_X - 2, 105, [
    { x0: ZONE_E_FENCE_X - 2, x1: ZONE_E_FENCE_X + 8, z0: ZONE_E_GATE.z0 - 4, z1: ZONE_E_GATE.z1 + 4 },
    { x0: ZONE_F_FENCE_X - 8, x1: ZONE_F_FENCE_X + 2, z0: ZONE_F_GATE.z0 - 4, z1: ZONE_F_GATE.z1 + 4 },
    { x0: L.x - 5, x1: L.x + 5, z0: 34, z1: 40 },
  ], d);
  const areas: Rect[] = [
    { x0: 315, x1: 377, z0: -56, z1: -17 }, { x0: 315, x1: 320, z0: -17, z1: 0 }, { x0: 374, x1: 377, z0: -17, z1: 26 },
    { x0: 315, x1: 377, z0: 53, z1: 72 }, { x0: 362, x1: 377, z0: 38, z1: 53 },
  ];
  const trees = areas.flatMap((a, i) => scatterTrees(col, 111 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 75 * d), 0.35, 0.3));
  scene.add(meshyForest(trees));
  const grass = areas.flatMap((a, i) => scatterSimple(121 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 12 * preset.grass)));
  scene.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: g.r < 0.3 }))));
  createBirds(ctx, 345, 0, Math.round(6 * Math.max(0.5, d)), 11);
  createButterflies(ctx, [[324, 56], [350, 58], [370, 46]], 13);

  /* ---------- Animation ---------- */
  ctx.animators.push((dt, t) => {
    const on = released();
    couplings.forEach((c, i) => { if (on && (i < 2 || Math.sin(t * 0.1) > 0)) c.rotation.y += dt * 14; });
    const fixed = state.flag('leak_fixed');
    spray.visible = !fixed;
    clamp.visible = fixed;
    if (!fixed) {
      for (const dr of drops) {
        const u = (t * 0.9 + dr.userData.ph) % 1;
        const a = dr.userData.a;
        const r = u * 1.1;
        dr.position.set(L.x + 0.3 + Math.cos(a) * r * 0.5, ly + 0.2 + u * 3.6 - u * u * 3.4, L.z + Math.sin(a) * r * 0.5);
      }
    }
    panels.forEach((g, i) => {
      const on = state.flag(`solar_${i}`);
      g.visible = on && !solarGLB;
      (g.userData.glb as THREE.Object3D).visible = on && solarGLB;
    });
    // วาล์ว: หมุน (Turn) หนึ่งครั้งเมื่อสถานะเปลี่ยน และอัปเดต mixer เฉพาะตอนผู้เล่นอยู่ใน Zone E
    const pp = ctx.playerPos?.();
    const nearE = !pp || (pp.x > 305 && pp.x < 385);
    for (const v of valves) {
      const f = v.flag();
      if (f !== v.last && v.m) { v.m.play('Turn', true); v.last = f; }
      if (nearE && v.m) v.m.mixer.update(dt);
    }
    drawScreen();
  });

  const mesh = sb.build('zoneE_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
  signColliders(col, signs);
}
