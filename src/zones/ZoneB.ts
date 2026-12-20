import { meshyForest } from '../world/MeshyForest';
import * as THREE from 'three';
import { CANAL, SUMP, BRIDGES, ZONE_FENCE_X, ZONE_C_FENCE_X, ZONE_C_GATE, GATE_WING } from '../config/worldLayout';
import { HIDDEN_DROPS } from '../config/quests';
import { GRAPHICS_PRESETS } from '../config/settings';
import { StaticBuilder } from '../world/StaticBuilder';
import { terrainHeight } from '../world/Terrain';
import { createSign, createGrass, addFence } from '../world/Props';
import { streetLamps } from './streetLamps';
import { building, parkBenches, signColliders } from './buildings';
import { scatterTrees, scatterSimple } from './common';
import { decorateRoadside, createBirds } from '../world/Decor';
import { wqTable } from './ZoneA';
import type { ZoneContext } from './ZoneContext';
import { bus } from '../core/EventBus';
import { placeInstances, placeAnimated, type AnimatedModel } from '../assets/GLBAssets';
import { glbSign } from './zoneAEnv';
import { placeModels } from '../world/MeshyModels';
import { infoKiosks } from '../world/InfoKiosk';

const PUMP_X = [100, 105, 110];
const PUMP_Z = 14;
const HEADER_Y = 3.4;
const HEADER_Z = 17.5;

/** Zone B: การส่งน้ำดิบ — คลองส่งน้ำ อาคารควบคุมประตูน้ำ สถานีสูบน้ำดิบ สะพาน */
export function buildZoneB(ctx: ZoneContext) {
  const { scene, col, water, inter, state, quests } = ctx;
  const sb = new StaticBuilder();
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const signs: THREE.Object3D[] = [];
  const h = terrainHeight;
  const gateOpen = () => state.flag('gate_open');
  const pumpRunning = () => state.flag('pump_running');

  /* ---------- คลองส่งน้ำดิบ ---------- */
  const hw = CANAL.halfWidth;
  for (const s of [-1, 1]) {
    sb.box(CANAL.x1 - CANAL.x0 + 1, 2.9, 0.7, '#cfd8dc', (CANAL.x0 + CANAL.x1) / 2, -2.6, s * (hw + 0.45));
    // ราวกันตก (เว้นช่วงสะพาน)
    for (let x = CANAL.x0 + 4; x <= CANAL.x1; x += 3) {
      if (x > 46 && x < 54) continue;
      sb.box(0.12, 1.0, 0.12, '#eceff1', x, 0.3, s * (hw + 0.6));
    }
    for (const [a, b] of [[CANAL.x0 + 4, 46], [54, CANAL.x1]]) sb.box(b - a, 0.1, 0.12, '#eceff1', (a + b) / 2, 1.2, s * (hw + 0.6));
  }
  water.addPlane(CANAL.x0 - 1, CANAL.x1, -hw, hw, -0.8, { flowAxis: 'x', depth: 1.6, flow: [0, 0.9], deep: '#1f6f9e', shallow: '#4fb3c9' });
  const canalArrows = water.addFlowArrows([[CANAL.x0 + 4, 0], [CANAL.x1 - 1, 0]], -0.74, 8, 2.4, 1.2);
  // เครื่องหมายระดับน้ำ
  for (let x = 20; x < CANAL.x1; x += 25) sb.box(0.2, 2.6, 0.08, '#ffeb3b', x, -2.4, hw - 0.02);

  /* ---------- ประตูน้ำ (Sluice gate) ที่ปากคลอง ---------- */
  const gx = 6;
  for (const s of [-1, 1]) sb.box(2, 7, 1.6, '#b0bec5', gx, -2.6, s * (hw + 0.6));
  sb.box(2.4, 0.8, hw * 2 + 3.2, '#90a4ae', gx, 4.4, 0);
  sb.box(1.2, 1.2, 1.2, '#1565c0', gx, 5.2, 0);
  const gatePanel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.4, hw * 2 + 0.4), new THREE.MeshStandardMaterial({ color: '#455a64', metalness: 0.5, roughness: 0.4 }));
  gatePanel.castShadow = true;
  scene.add(gatePanel);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6), new THREE.MeshStandardMaterial({ color: '#cfd8dc', metalness: 0.7 }));
  screw.position.set(gx, 3.2, 0);
  scene.add(screw);
  let gateY = gateOpen() ? 3.0 : -1.2;
  ctx.animators.push((dt) => {
    const target = gateOpen() ? 3.0 : -1.2;
    gateY += (target - gateY) * (1 - Math.exp(-dt * 1.2));
    gatePanel.position.set(gx, gateY, 0);
    screw.rotation.y += Math.abs(target - gateY) > 0.05 ? dt * 6 : 0;
    canalArrows.mesh.visible = gateOpen();
  });

  /* ---------- อาคารควบคุมประตูน้ำ ---------- */
  building(sb, col, { x: 20, z: 10, w: 10, d: 6, h: 4, wall: '#fff3e0', roof: '#ef6c00', door: 's', roofType: 'flat' });
  sb.cyl(0.06, 4, '#90a4ae', 23.5, 4.35, 9, 6);
  sb.box(0.8, 0.5, 0.8, '#eceff1', 17, 4.35, 9);
  // แผงควบคุมจำลอง (minigame Quest 02)
  sb.box(2.2, 1.1, 0.9, '#37474f', 11, 0, 10);
  sb.add(new THREE.BoxGeometry(1, 1, 1), '#263238', 11, 1.4, 10.1, 0.5, 0, 0, 2.0, 0.08, 0.9);
  const panelScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.7), new THREE.MeshBasicMaterial({ color: '#00e5ff' }));
  panelScreen.rotation.set(-Math.PI / 2 + 0.5, 0, 0);
  panelScreen.position.set(11, 1.45, 10.13);
  scene.add(panelScreen);
  col.addBox(9.9, -1, 9.5, 12.1, 1.5, 10.5);
  ctx.animators.push((_, t) => {
    (panelScreen.material as THREE.MeshBasicMaterial).color.set(gateOpen() ? '#69f0ae' : (Math.sin(t * 4) > 0 ? '#ffca28' : '#ff7043'));
  });
  signs.push(createSign(sb, 'อาคารควบคุมประตูน้ำ', 'Water Gate Control (จำลอง)', 27.5, 0, 15.5, -0.3, { bg: '#ef6c00', w: 3.6 }));
  signs.push(createSign(sb, 'คลองส่งน้ำดิบ', 'Raw Water Canal ➜ ไหลไปทางตะวันออก', 30, 0, 6.6, 0, { bg: '#1565c0', w: 3.8, postH: 1.2 }));
  inter.add({
    id: 'gate_panel', tag: 'gate_panel', pos: new THREE.Vector3(11, 0, 11.2), radius: 2.6, priority: 1,
    label: () => (quests.isActive('q02') && !quests.isObjectiveDone('q02', 'puzzle') ? 'ใช้แผงควบคุมประตูน้ำ (เริ่มปริศนา)' : 'ดูแผงควบคุมประตูน้ำ'),
    onInteract: () => {
      if (quests.isActive('q02') && !quests.isObjectiveDone('q02', 'puzzle')) { ctx.ui.minigame('flow_puzzle'); return; }
      ctx.ui.info('ประตูน้ำ (Sluice Gate)', `<p>ประตูน้ำเป็นบานที่ยกขึ้น-ลงได้ ใช้ <b>ควบคุมปริมาณน้ำ</b> ที่ไหลจากแม่น้ำเข้าสู่คลองส่งน้ำดิบ</p><p>สถานะตอนนี้: <b>${gateOpen() ? '🟢 เปิด น้ำไหลเข้าคลอง' : '🟠 ปิด / รอการตั้งค่าเส้นทาง'}</b></p>${!gateOpen() && !quests.isActive('q02') ? '<p>💡 ไปคุยกับช่างสมชายเพื่อรับภารกิจก่อนนะ</p>' : ''}${wqTable('canal')}`);
    },
  });
  ctx.npcs.spawn('somchai');
  parkBenches(scene, col, [{ x: 26, y: h(26, 18.5), z: 18.5 }], 'zoneB_benches');
  streetLamps(scene, col, [[20, 27.5], [60, 23.5], [100, 27]], h, 'zoneB_lamps');

  /* ---------- สะพานข้ามคลอง ---------- */
  const br = BRIDGES[1];
  const bcx = (br.x0 + br.x1) / 2;
  sb.box(br.x1 - br.x0, 1.0, br.z1 - br.z0, '#b0bec5', bcx, br.deck - 1.0, 0);
  for (const x of [br.x0 + 0.1, br.x1 - 0.1]) {
    for (let z = br.z0; z <= br.z1; z += 1.75) sb.box(0.14, 1.1, 0.14, '#1e88e5', x, br.deck, z);
    sb.box(0.14, 0.12, br.z1 - br.z0, '#1e88e5', x, br.deck + 1.0, 0);
    col.addBox(x - 0.15, br.deck, br.z0, x + 0.15, br.deck + 1.3, br.z1);
  }
  col.addBox(br.x0, -4, br.z0, br.x1, br.deck, br.z1);
  signs.push(createSign(sb, 'สะพานข้ามคลอง', 'เส้นทางเดินสำรวจ', br.x0 - 2.5, h(br.x0 - 2.5, 9), 9, 0.3, { bg: '#0277bd', w: 3, h: 1.3 }));

  /* ---------- บ่อสูบและตะแกรงดักขยะ ---------- */
  for (const s of [-1, 1]) sb.box(SUMP.x1 - SUMP.x0 + 1, 3.2, 0.7, '#cfd8dc', (SUMP.x0 + SUMP.x1) / 2, -2.9, s * (SUMP.z1 + 0.35));
  sb.box(0.7, 3.2, SUMP.z1 * 2 + 1.4, '#cfd8dc', SUMP.x1 + 0.35, -2.9, 0);
  water.addPlane(SUMP.x0 - 0.2, SUMP.x1, SUMP.z0, SUMP.z1, -0.9, { flowAxis: 'x', depth: 1.6, flow: [0, 0.15], deep: '#1d6690', shallow: '#3f9fc0' });
  for (let z = -hw + 0.3; z < hw; z += 0.45) sb.box(0.08, 3.6, 0.08, '#607d8b', SUMP.x0, -2.6, z);
  sb.box(0.3, 0.3, hw * 2 + 1, '#455a64', SUMP.x0, 1.0, 0);
  for (const s of [-1, 1]) sb.box(0.5, 3.8, 0.5, '#90a4ae', SUMP.x0, -2.6, s * (hw + 0.5));

  /* ---------- อาคารสถานีสูบน้ำ (โถงเปิดโล่ง) ---------- */
  const hx0 = 95, hx1 = 115, hz0 = 7.5, hz1 = 23;
  const hcx = (hx0 + hx1) / 2, hcz = (hz0 + hz1) / 2;
  sb.box(hx1 - hx0, 0.9, hz1 - hz0, '#cfd8dc', hcx, -0.6, hcz);
  col.addBox(hx0, -2, hz0, hx1, 0.3, hz1);
  for (const x of [hx0 + 0.5, hcx, hx1 - 0.5]) for (const z of [hz0 + 0.5, hz1 - 0.5]) {
    sb.cyl(0.35, 6, '#eceff1', x, 0.3, z, 10);
    col.addCyl(x, z, 0.4, 0, 7);
  }
  sb.box(hx1 - hx0 + 1.5, 0.5, hz1 - hz0 + 1.5, '#0277bd', hcx, 6.3, hcz);
  sb.gableRoof(hx1 - hx0 + 2, hz1 - hz0 + 2.5, 2.4, '#0288d1', hcx, 6.8, hcz);
  // ราวกันตกด้านเหนือ (ติดบ่อสูบ) และผนังเตี้ยด้านตะวันออก/ใต้
  sb.box(hx1 - hx0, 0.1, 0.1, '#ffca28', hcx, 1.3, hz0 + 0.15);
  for (let x = hx0 + 1; x < hx1; x += 2) sb.box(0.1, 1.05, 0.1, '#ffca28', x, 0.3, hz0 + 0.15);
  col.addBox(hx0, 0.3, hz0 - 0.2, hx1, 1.6, hz0 + 0.35);
  sb.box(0.4, 1.4, hz1 - hz0, '#90caf9', hx1 - 0.2, 0.3, hcz);
  col.addBox(hx1 - 0.4, 0.3, hz0, hx1, 1.7, hz1);
  sb.box(hx1 - hx0 - 6, 1.4, 0.4, '#90caf9', hcx + 3, 0.3, hz1 - 0.2);
  col.addBox(hx0 + 6, 0.3, hz1 - 0.4, hx1, 1.7, hz1);
  // แถบทางเดินสีเหลือง
  sb.box(hx1 - hx0 - 2, 0.02, 0.15, '#ffeb3b', hcx, 0.3, 11.6);
  sb.box(hx1 - hx0 - 2, 0.02, 0.15, '#ffeb3b', hcx, 0.3, 16.6);

  // เครื่องสูบน้ำ 3 ชุด
  const shafts: THREE.Mesh[] = [];
  const lights: THREE.MeshBasicMaterial[] = [];
  const shaftGeo = new THREE.BoxGeometry(0.9, 0.18, 0.18);
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#ffca28' });
  // V7: ตัวเครื่องสูบ + มอเตอร์ใช้โมเดล Meshy (มอเตอร์อุตสาหกรรมสีน้ำเงิน ยาว 2.2 m วางตามแนวท่อ) ถ้าโหลดไม่ได้ใช้ทรงกระบอกเดิม
  const pumpGLB = new THREE.Group();
  pumpGLB.name = 'zoneB_pump_motors';
  scene.add(pumpGLB);
  const pumpL = new StaticBuilder();
  const MOTOR_S = 2.2, MOTOR_Y = 0.5, MOTOR_TOP = MOTOR_Y + MOTOR_S * 0.733;
  const lightMeshes: THREE.Mesh[] = [];
  for (const px of PUMP_X) {
    sb.box(2.2, 0.4, 2.2, '#78909c', px, 0.3, PUMP_Z);
    pumpL.add(new THREE.CylinderGeometry(1, 1, 1, 12), '#1e88e5', px, 1.25, PUMP_Z, Math.PI / 2, 0, 0, 0.75, 1.0, 0.75);
    pumpL.cyl(0.55, 1.6, '#1565c0', px, 1.6, PUMP_Z, 12);
    pumpL.cyl(0.6, 0.15, '#0d47a1', px, 3.2, PUMP_Z, 12);
    // ท่อดูด (ลงบ่อสูบ)
    sb.pipe(0.28, 9, '#546e7a', px, 1.25, PUMP_Z - 5, 'z');
    sb.cyl(0.28, 3.6, '#546e7a', px, -2.4, PUMP_Z - 9.4, 10);
    sb.add(new THREE.TorusGeometry(1, 1, 6, 12), '#e53935', px + 0.45, 1.25, PUMP_Z - 3, 0, Math.PI / 2, 0, 0.35, 0.35, 0.05);
    // ท่อจ่ายขึ้นไปยังท่อรวม
    sb.pipe(0.25, HEADER_Z - PUMP_Z, '#455a64', px, 1.25, (PUMP_Z + HEADER_Z) / 2, 'z');
    sb.cyl(0.25, HEADER_Y - 1.25, '#455a64', px, 1.25, HEADER_Z, 10);
    sb.add(new THREE.TorusGeometry(1, 1, 6, 12), '#43a047', px + 0.35, 2.2, HEADER_Z, 0, Math.PI / 2, 0, 0.3, 0.3, 0.05);
    col.addCyl(px, PUMP_Z, 1.2, 0, 3.4);
    col.addBox(px - 0.32, 0.9, hz0, px + 0.32, 1.6, PUMP_Z);
    col.addBox(px - 0.3, 0.9, PUMP_Z, px + 0.3, 1.6, HEADER_Z);
    col.addCyl(px, HEADER_Z, 0.35, 0, 3.4);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(px, 3.45, PUMP_Z);
    scene.add(shaft);
    shafts.push(shaft);
    const lm = new THREE.MeshBasicMaterial({ color: '#e53935' });
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lm);
    light.position.set(px, 2.6, PUMP_Z + 0.6);
    scene.add(light);
    lights.push(lm);
    lightMeshes.push(light);
  }
  void placeModels(pumpGLB, 'pump_motor', PUMP_X.map((px) => ({ x: px, y: MOTOR_Y, z: PUMP_Z, ry: Math.PI / 2, s: MOTOR_S }))).then((m) => {
    if (!m) { const mesh = pumpL.build('zoneB_pumps_legacy'); if (mesh) scene.add(mesh); return; }
    // ตัวบอกการหมุน (เพลาสีเหลือง) และไฟสถานะย้ายมาอยู่บนตัวมอเตอร์
    shafts.forEach((sh) => { sh.position.y = MOTOR_TOP + 0.12; });
    lightMeshes.forEach((l) => { l.position.y = MOTOR_TOP + 0.05; l.position.z = PUMP_Z + 0.75; });
  });
  // ท่อรวม (header) ออกไปทางตะวันออก → โรงงานผลิตน้ำ
  sb.pipe(0.45, 34, '#37474f', 114, HEADER_Y, HEADER_Z, 'x');
  for (const x of [118, 124.5]) { sb.box(0.5, HEADER_Y - 0.4, 0.5, '#90a4ae', x, 0, HEADER_Z); col.addCyl(x, HEADER_Z, 0.35, -1, HEADER_Y); }
  const pipeArrows = water.addFlowArrows([[98, HEADER_Z], [130, HEADER_Z]], HEADER_Y + 0.5, 3, 3, 0.45);
  signs.push(createSign(sb, '➜ โรงงานผลิตน้ำ (Zone C)', 'ท่อส่งน้ำดิบ', 117, h(117, 24.5), 24.5, 0, { bg: '#546e7a', w: 3.6 }));

  // แผงควบคุมเครื่องสูบน้ำ (minigame Quest 03)
  sb.box(2.6, 1.3, 0.8, '#eceff1', 108, 0.3, 20.8);
  sb.add(new THREE.BoxGeometry(1, 1, 1), '#263238', 108, 1.75, 20.45, -0.5, 0, 0, 2.3, 0.08, 0.7);
  col.addBox(106.7, 0, 20.4, 109.3, 1.8, 21.2);
  const pumpScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.55), new THREE.MeshBasicMaterial({ color: '#ff7043' }));
  pumpScreen.rotation.set(-Math.PI / 2 - 0.5, 0, 0);
  pumpScreen.position.set(108, 1.8, 20.42);
  scene.add(pumpScreen);

  ctx.animators.push((dt, t) => {
    const on = pumpRunning();
    shafts.forEach((s, i) => { if (on) s.rotation.y += dt * (14 + i); });
    lights.forEach((m) => m.color.set(on ? '#00e676' : (Math.sin(t * 3) > 0 ? '#e53935' : '#b71c1c')));
    pipeArrows.mesh.visible = on;
    (pumpScreen.material as THREE.MeshBasicMaterial).color.set(on ? '#69f0ae' : '#ff7043');
  });

  signs.push(createSign(sb, 'สถานีสูบน้ำดิบ', 'Raw Water Pumping Station', 91, h(91, 25), 25, 0.2, { bg: '#0277bd', w: 3.6 }));
  ctx.npcs.spawn('nathee');

  // จุดความรู้ 3 จุด (Quest 03)
  const infoPoints: { id: string; x: number; z: number; title: string; html: string }[] = [
    { id: 'rack', x: 97.5, z: 9.2, title: 'ตะแกรงดักขยะ (Screen)', html: '<p>ตะแกรงเหล็กหน้าบ่อสูบช่วย <b>ดักเศษไม้ ใบไม้ และขยะชิ้นใหญ่</b> ไม่ให้ไหลเข้าไปในเครื่องสูบน้ำ เพราะอาจทำให้ใบพัดเสียหายหรืออุดตันได้</p><p>เจ้าหน้าที่ต้องคอยทำความสะอาดตะแกรงเป็นประจำ</p>' },
    { id: 'sump', x: 106, z: 9.2, title: 'บ่อสูบ (Sump / Wet Well)', html: `<p>บ่อสูบเป็นที่พักน้ำดิบก่อนถูกสูบ ต้องมี <b>ระดับน้ำเพียงพอ</b> เพื่อไม่ให้ปั๊มดูดอากาศเข้าไป ซึ่งอาจทำให้ปั๊มเสียหาย</p>${wqTable('canal')}` },
    { id: 'pump', x: 102.5, z: 11.2, title: 'เครื่องสูบน้ำ (Pump)', html: '<p>มอเตอร์ไฟฟ้าหมุนใบพัดในตัวปั๊ม ทำให้น้ำมี <b>แรงดันสูงขึ้น</b> จึงส่งน้ำไปตามท่อได้ไกลถึงโรงงานผลิตน้ำ</p><p>ท่อ <b>ด้านดูด</b> ต่อจากบ่อสูบ ส่วนท่อ <b>ด้านจ่าย</b> ส่งน้ำออกไป แต่ละด้านมีวาล์วไว้เปิด-ปิด</p><p>💡 การสูบน้ำไม่ได้ทำให้น้ำสะอาดขึ้น เพียงแค่ย้ายน้ำไปยังที่ที่ต้องการ</p>' },
  ];
  // ตู้จุดความรู้แบบจอสัมผัส หันจอไปทางจุดยืนอ่าน (+z)
  infoKiosks(scene, col, infoPoints.map((ip) => ({ x: ip.x, y: 0.3, z: ip.z, color: '#29b6f6' })), 'zoneB_info_kiosks');
  for (const ip of infoPoints) {
    inter.add({
      id: `info_${ip.id}`, tag: 'pump_info', pos: new THREE.Vector3(ip.x, 0.3, ip.z + 0.8), radius: 2.2, priority: 1,
      label: () => `อ่านจุดความรู้: ${ip.title}`,
      onInteract: () => {
        ctx.ui.info(ip.title, ip.html);
        const flag = `q03_info_${ip.id}`;
        if (quests.isActive('q03') && !state.flag(flag)) {
          state.setFlag(flag);
          bus.emit('interact', { tag: 'pump_info', id: ip.id });
        }
      },
    });
  }
  inter.add({
    id: 'pump_panel', tag: 'pump_panel', pos: new THREE.Vector3(108, 0.3, 19.6), radius: 2.4, priority: 1,
    label: () => (pumpRunning() ? 'ดูสถานะเครื่องสูบน้ำ' : 'ใช้แผงควบคุมเครื่องสูบน้ำ'),
    onInteract: () => {
      if (pumpRunning()) {
        ctx.ui.info('สถานะเครื่องสูบน้ำ (จำลอง)', `<p>🟢 เครื่องสูบน้ำทำงานปกติ กำลังส่งน้ำดิบไปยังโรงงานผลิตน้ำ</p>${wqTable('pumped')}`);
        return;
      }
      if (!quests.isActive('q03')) {
        ctx.ui.aqua(state.data.quests['q03']?.state === 'available' ? 'คุยกับวิศวกรนทีหน้าสถานีเพื่อรับภารกิจก่อนนะ' : 'แผงนี้ต้องใช้บัตรผ่าน ทำภารกิจของช่างสมชายให้เสร็จก่อนนะ');
        return;
      }
      if (!quests.isObjectiveDone('q03', 'explore')) {
        ctx.ui.aqua('ก่อนเปิดเครื่อง ไปอ่านจุดความรู้สีฟ้าให้ครบ 3 จุดก่อนนะ จะได้รู้ว่าแต่ละส่วนทำงานยังไง');
        return;
      }
      ctx.ui.minigame('pump_panel');
    },
  });

  /* ---------- รั้วและประตูระหว่าง Zone B และ Zone C (เปิดเมื่อจบ Quest 03) ---------- */
  const cx = ZONE_C_FENCE_X;
  for (const [z0, z1] of [[ZONE_C_GATE.z0 - GATE_WING, ZONE_C_GATE.z0], [ZONE_C_GATE.z1, ZONE_C_GATE.z1 + GATE_WING]] as [number, number][]) {
    addFence(sb, cx, z0, cx, z1, h, '#eceff1', 2.5, 1.3);
    col.addBox(cx - 0.25, -5, z0, cx + 0.25, 4, z1);
  }
  sb.box(1.4, 3, 1.4, '#ffffff', cx, h(cx, ZONE_C_GATE.z0 - 1), ZONE_C_GATE.z0 - 1);
  sb.box(1.4, 3, 1.4, '#ffffff', cx, h(cx, ZONE_C_GATE.z1 + 1), ZONE_C_GATE.z1 + 1);
  const cArm = new THREE.Group();
  cArm.position.set(cx, h(cx, ZONE_C_GATE.z0 - 1) + 1.8, ZONE_C_GATE.z0 - 1);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.85), new THREE.MeshStandardMaterial({ color: i % 2 ? '#ffffff' : '#7e57c2' }));
    seg.position.z = 0.9 + i * 1.85;
    seg.castShadow = true;
    cArm.add(seg);
  }
  scene.add(cArm);
  const cGateCol = col.addBox(cx - 0.3, -2, ZONE_C_GATE.z0, cx + 0.3, 5, ZONE_C_GATE.z1, 'zone_c_gate');
  let cArmAngle = 0;
  const cUnlocked = () => state.data.unlockedZones.includes('C');
  ctx.animators.push((dt) => {
    const target = cUnlocked() ? -1.35 : 0;
    cArmAngle += (target - cArmAngle) * (1 - Math.exp(-dt * 3));
    cArm.rotation.x = cArmAngle;
    cGateCol.enabled = !cUnlocked();
  });
  inter.add({
    id: 'zone_c_gate', tag: 'gate', pos: new THREE.Vector3(cx - 1, 0, 32), radius: 4, enabled: () => !cUnlocked(),
    label: () => 'ประตูไป Zone C (ปิดอยู่)',
    onInteract: () => ctx.ui.aqua('ประตูโรงงานผลิตน้ำจะเปิดเมื่อเธอเดินเครื่องสูบน้ำสำเร็จ (ภารกิจ Start the Pump) นะ'),
  });
  signs.push(createSign(sb, 'Zone C: โรงงานผลิตน้ำ', 'เปิดเมื่อสำเร็จภารกิจ Start the Pump', cx - 3, h(cx - 3, 38.5), 38.5, -0.5, { bg: '#7e57c2', w: 3.8 }));
  signs.push(createSign(sb, 'Zone B: การส่งน้ำดิบ', 'Raw Water Transportation', ZONE_FENCE_X + 6, h(ZONE_FENCE_X + 6, 30), 30.5, -0.2, { bg: '#1565c0', w: 3.6 }));

  /* ---------- V2: โมเดลจาก Asset Pack V2 ---------- */
  const env = new THREE.Group();
  env.name = 'zoneB_glb';
  scene.add(env);
  // นิทรรศการจุดรับน้ำดิบ (แบบจำลอง) หน้าโถงสูบน้ำ
  const RI = { x: 87.5, z: 12.5 };
  void placeInstances(env, 'assets/treatment/raw_water_intake.glb', [{ x: RI.x, y: h(RI.x, RI.z), z: RI.z, ry: 0, s: 1.1 }]);
  col.addBox(RI.x - 2.75, -1, RI.z - 2.1, RI.x + 2.75, h(RI.x, RI.z) + 2.7, RI.z + 2.1);
  glbSign(env, col, 'จุดรับน้ำดิบ (แบบจำลอง)', 'Raw Water Intake', RI.x - 3.9, RI.z + 2.6, 0, '#0277bd');
  inter.add({
    id: 'info_intake', tag: 'info', pos: new THREE.Vector3(RI.x, 0, RI.z + 3.1), radius: 2.0,
    label: () => 'อ่านป้าย: จุดรับน้ำดิบ',
    onInteract: () => ctx.ui.info('🌊 จุดรับน้ำดิบ (แบบจำลอง)', '<p>จุดรับน้ำดิบ <b>ดึงน้ำจากแหล่งน้ำ</b> เข้าสู่คลองหรือท่อส่งน้ำดิบ มีตะแกรงช่วยกันขยะชิ้นใหญ่ และมีประตูน้ำควบคุมปริมาณน้ำที่เข้ามา</p><p>น้ำดิบยังไม่ใช่น้ำดื่ม แม้จะดูใส ก็อาจมีตะกอนเล็ก ๆ หรือเชื้อโรคที่มองไม่เห็น ต้องผ่านกระบวนการผลิตและตรวจคุณภาพก่อนเสมอ</p><p class="sim-tag">นิทรรศการจำลอง ไม่ใช่ผังจุดรับน้ำจริง</p>'),
  });
  // เอฟเฟกต์น้ำไหลผ่านประตูน้ำ (เมื่อเปิด) และฟองอากาศในบ่อสูบ (เมื่อปั๊มทำงาน) เป็นภาพประกอบเท่านั้น
  const fx: { m: AnimatedModel; on: () => boolean; clip: string; playing: boolean }[] = [];
  const addFx = (path: string, p: { x: number; y: number; z: number; ry?: number; s?: number | [number, number, number] }, clip: string, on: () => boolean) =>
    void placeAnimated(env, path, p, undefined, { castShadow: false }).then((m) => { if (m) { m.root.visible = false; fx.push({ m, on, clip, playing: false }); } });
  addFx('assets/effects/spillway_water.glb', { x: gx + 2.4, y: -0.72, z: 0, ry: Math.PI / 2, s: [hw * 2 / 2.2, 1, 1.6] }, 'Spill', gateOpen);
  for (const px of PUMP_X) addFx('assets/effects/bubble_column.glb', { x: px, y: -1.25, z: PUMP_Z - 10.4, s: 1.6 }, 'Rise', pumpRunning);
  ctx.animators.push((dt) => {
    const pp = ctx.playerPos?.();
    const near = !pp || pp.x < 140;
    for (const f of fx) {
      const on = f.on();
      f.m.root.visible = on;
      if (on && !f.playing) { f.m.play(f.clip); f.playing = true; }
      if (!on) f.playing = false;
      if (on && near) f.m.mixer.update(dt);
    }
  });

  /* ---------- หยดน้ำลับ / ต้นไม้ / หญ้า ---------- */
  HIDDEN_DROPS.forEach(([x, z], i) => { if (x >= ZONE_FENCE_X) ctx.collectibles.addDrop(i, x, h(x, z), z); });
  const d = preset.treeDensity;
  const trees = [
    ...scatterTrees(col, 31, { x0: ZONE_FENCE_X + 3, x1: 119, z0: -56, z1: -8 }, Math.round(60 * d), 0.35, 0.25),
    ...scatterTrees(col, 32, { x0: ZONE_FENCE_X + 3, x1: 119, z0: 40, z1: 72 }, Math.round(40 * d), 0.2, 0.3),
    ...scatterTrees(col, 33, { x0: 30, x1: 76, z0: 8, z1: 22 }, Math.round(12 * d), 0.1, 0.4),
  ];
  scene.add(meshyForest(trees));
  const grass = scatterSimple(41, { x0: ZONE_FENCE_X + 1, x1: 122, z0: -56, z1: 72 }, Math.round(600 * preset.grass));
  scene.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: g.r < 0.3 }))));

  decorateRoadside(ctx, sb, 4, 117, 102, [{ x0: ZONE_C_FENCE_X - 6, x1: ZONE_C_FENCE_X + 2, z0: ZONE_C_GATE.z0 - 4, z1: ZONE_C_GATE.z1 + 4 }], d);
  createBirds(ctx, 60, 10, Math.round(8 * Math.max(0.5, d)), 6);

  const mesh = sb.build('zoneB_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
  signColliders(col, signs);
}
