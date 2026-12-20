import * as THREE from 'three';
import { DAM, RESERVOIR_LEVEL, ZONE_FENCE_X, ZONE_GATE, GATE_WING, BRIDGES } from '../config/worldLayout';
import { HIDDEN_DROPS, QUESTS } from '../config/quests';
import { GRAPHICS_PRESETS } from '../config/settings';
import { WQ_STAGES, WQ_PARAMS } from '../config/waterQuality';
import { StaticBuilder } from '../world/StaticBuilder';
import { terrainHeight } from '../world/Terrain';
import { createSign, addFence, createGrass } from '../world/Props';
import { streetLamps } from './streetLamps';
import { building, parkBenches, signColliders } from './buildings';
import { scatterTrees, scatterSimple, KEEP_CLEAR } from './common';
import { decorateRoadside, waterTower, wavingFlag, createBirds, createButterflies } from '../world/Decor';
import type { ZoneContext } from './ZoneContext';
import { bus } from '../core/EventBus';
import { placeInstances } from '../assets/GLBAssets';
import { dressZoneA, tropicalForest, glbSign } from './zoneAEnv';
import { placeMeshyProp, PROP_ASPECT, measureDeck } from '../world/MeshyProps';
import { placeModels } from '../world/MeshyModels';

/** ทิศของโมเดลท่าไม้ (หัวท่าหันไปทางแม่น้ำ) */
const DOCK_RY = 0;
const ay0 = (w: number) => (w * PROP_ASPECT.dark_wood_dock[1]) / PROP_ASPECT.dark_wood_dock[0] * 0.8;

export function wqTable(stageId: string) {
  const st = WQ_STAGES[stageId];
  const rows = WQ_PARAMS.map((p) => `<tr><td>${p.name}</td><td><b>${st.values[p.id]}</b> ${p.unit}</td></tr>`).join('');
  return `<p class="sim-tag">⚠️ ข้อมูลจำลองเพื่อการเรียนรู้ ไม่ใช่ค่าตรวจวัดจริง</p><h4>${st.name}</h4><table class="wq-table">${rows}</table><p>${st.note}</p>`;
}

/** Zone A: แหล่งน้ำดิบ — แม่น้ำ เขื่อน ป่า ภูเขา จุดเก็บตัวอย่าง จุดเฝ้าระวังมลพิษ */
export function buildZoneA(ctx: ZoneContext) {
  const { scene, col, water, inter, state } = ctx;
  const sb = new StaticBuilder();
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const signs: THREE.Object3D[] = [];
  const h = terrainHeight;
  // V2: โมเดลจาก Asset Pack โหลดแบบ async แล้วใส่ใน group นี้ (อยู่ใน group ของ Zone A จึงถูกซ่อนตามระยะเหมือนเดิม)
  const env = new THREE.Group();
  env.name = 'zoneA_glb';
  scene.add(env);
  /** ของเดิม (procedural) แยกไว้ ใช้เมื่อโหลด GLB ชิ้นนั้นไม่สำเร็จ */
  const legacy = (name: string) => {
    const b = new StaticBuilder();
    return { b, use: () => { const m = b.build(name); if (m) env.add(m); } };
  };

  /* ---------- ศูนย์ฝึกอบรม (จุดเริ่มต้น) ---------- */
  building(sb, col, { x: -104, z: 53, w: 14, d: 9, h: 4.5, wall: '#e3f2fd', roof: '#1e88e5', trim: '#ffffff', door: 'e' });
  building(sb, col, { x: -106, z: 41, w: 6, d: 5, h: 3.2, wall: '#fff8e1', roof: '#43a047', door: 'e' });
  sb.cyl(0.1, 8, '#eceff1', -97, 0, 44, 6);
  wavingFlag(ctx, -96.95, 7.3, 44, '#29b6f6');
  // หอถังเก็บน้ำ: จุดสังเกตของศูนย์ฝึกอบรม
  waterTower(ctx, sb, -110, 24, 0.3, 11);
  KEEP_CLEAR.push({ x0: -115, x1: -105, z0: 19, z1: 29 });
  parkBenches(scene, col, [{ x: -92, y: 0, z: 56 }, { x: -88, y: 0, z: 56 }], 'zoneA_benches');
  signs.push(createSign(sb, 'ศูนย์ฝึกอบรมเจ้าหน้าที่', 'จุดเริ่มต้นการเดินทาง', -95, 0, 60, 0.2, { bg: '#0d47a1' }));
  signs.push(createSign(sb, '➜ แหล่งน้ำดิบ', 'Zone A: Raw Water Source', -80, h(-80, 48), 49, -0.4, { bg: '#2e7d32', w: 3.4 }));
  // เสาไฟถนน (โมเดล Meshy) หันโคมเข้าหาถนน
  streetLamps(env, col, [[-84, 41], [-60, 40], [-44, 33.5], [-20, 28.5]], h, 'zoneA_lamps');

  /* ---------- เขื่อนและอ่างเก็บน้ำ ----------
   * ส่วนกลางของเขื่อนใช้โมเดล Meshy "Hydro Plant" (อาคารเขื่อน + ช่องปล่อยน้ำ) ปีกสองข้างเป็นกำแพงเขื่อนเดิม
   * ถ้าโหลดโมเดลไม่ได้ ใช้เขื่อนแบบเดิมทั้งเส้น */
  const damX0 = DAM.x0 - 8, damX1 = DAM.x1 + 8, damCz = (DAM.z0 + DAM.z1) / 2;
  const HYD = { x: -75, size: 26, gap0: -87, gap1: -63 };
  const wing = (a: number, b: number, into: StaticBuilder) => {
    into.box(b - a, DAM.height + 3, DAM.z1 - DAM.z0, '#cfd8dc', (a + b) / 2, -3, damCz);
    into.box(b - a, 5.5, 2.5, '#b0bec5', (a + b) / 2, -2, DAM.z1 + 1.25);
    into.box(b - a, 2.5, 2, '#a7b5bc', (a + b) / 2, -2, DAM.z1 + 3.2);
    for (let x = a + 2; x < b - 1; x += 3) into.box(0.15, 1, 0.15, '#eceff1', x, DAM.height, DAM.z1 - 0.3);
    into.box(b - a - 2, 0.12, 0.12, '#eceff1', (a + b) / 2, DAM.height + 0.9, DAM.z1 - 0.3);
    col.addBox(a, -5, DAM.z0, b, DAM.height + 1, DAM.z1 + 4.5);
  };
  wing(damX0, HYD.gap0, sb);
  wing(HYD.gap1, damX1, sb);
  building(sb, col, { x: -96, z: -63, w: 6, d: 4, h: 3, y: DAM.height, wall: '#fafafa', roof: '#0277bd', roofType: 'flat', door: 's' });
  {
    const hydro = new THREE.Group();
    hydro.name = 'dam_hydro';
    scene.add(hydro);
    const [ax, ay, az] = PROP_ASPECT.hydro_plant;
    const k = HYD.size / ax, hh = ay * k, hd = az * k;
    const by = h(HYD.x, DAM.z1 + hd / 2 - 1) - 0.3;
    const front = DAM.z1 + 4.5; // ด้านหน้าโมเดล (ท้ายน้ำ) เสมอฐานบันไดของปีกเขื่อน
    const cz = front - hd / 2;
    void placeMeshyProp(hydro, 'hydro_plant', { x: HYD.x, y: by, z: cz, ry: 0, size: HYD.size, lodDist: 120, low: ctx.quality === 'low', name: 'dam_hydro_model' }).then((root) => {
      if (root) {
        root.updateMatrixWorld(true);
        // อ่างด้านบนของโมเดลสูงกว่าระดับอ่างเก็บน้ำจริง: วัดความสูงแล้วปูผิวน้ำแบบเดียวกับอ่างทับไว้ให้สีกลืนกัน
        const prof = measureDeck(root as THREE.LOD, hd, 31, 'z');
        let pool = 0, i1 = 1;
        for (let i = 1; i < 15 && prof[i] > 0 && Math.abs(prof[i] - prof[1]) < 0.4; i++) { pool = Math.max(pool, prof[i]); i1 = i; }
        if (pool > 0) {
          const back = cz - hd / 2;
          water.addLake(HYD.x - HYD.size * 0.5, HYD.x + HYD.size * 0.5, back - 0.2, back + (hd / 30) * (i1 + 1), by + pool + 0.06, () => -20, { foam: 0, deep: '#1b5c8c', shallow: '#4f9fae' });
        }
        col.addBox(HYD.gap0 - 0.5, -5, cz - hd / 2, HYD.gap1 + 0.5, by + hh * 0.9, front);
        return;
      }
      // สำรอง: เขื่อนส่วนกลางแบบเดิม
      const fb = new StaticBuilder();
      wing(HYD.gap0, HYD.gap1, fb);
      const m = fb.build('dam_fallback');
      if (m) hydro.add(m);
      water.addFall(-75, DAM.z1 - 1, DAM.z1 + 5, RESERVOIR_LEVEL, -0.5, 9.5);
    });
  }
  water.addLake(-128, -22, -118, -62.5, RESERVOIR_LEVEL, terrainHeight, { foam: 0.45, deep: '#22668a', shallow: '#56a99a', fish: 1, lily: 1 });
  signs.push(createSign(sb, 'เขื่อน (แบบจำลอง)', 'กักเก็บน้ำดิบไว้ใช้ตลอดปี', -88, h(-88, -50), -50, 0.35, { bg: '#455a64' }));
  inter.add({
    id: 'info_dam', tag: 'info', pos: new THREE.Vector3(-88, h(-88, -50), -49), radius: 3, label: () => 'อ่านป้ายความรู้: เขื่อน',
    onInteract: () => {
      ctx.ui.info('เขื่อนและอ่างเก็บน้ำ', `<p>เขื่อนช่วย <b>กักเก็บน้ำ</b> ในฤดูฝนไว้ใช้ในฤดูแล้ง และค่อย ๆ ปล่อยน้ำลงแม่น้ำ ทำให้มีน้ำดิบเพียงพอสำหรับผลิตน้ำประปา</p><p>น้ำในอ่างที่นิ่งทำให้ตะกอนบางส่วนตกลงก้นอ่าง น้ำจึงขุ่นน้อยกว่าน้ำในแม่น้ำ แต่ <b>ยังไม่ใช่น้ำที่ดื่มได้</b></p><p>อาคารกลางเขื่อนเป็น <b>โรงไฟฟ้าพลังน้ำ (แบบจำลอง)</b>: น้ำที่ปล่อยจากอ่างไหลผ่านกังหันซึ่งหมุนเครื่องกำเนิดไฟฟ้า แล้วไหลกลับลงแม่น้ำ น้ำจึงไม่ได้หายไป</p>${wqTable('reservoir')}`);
      bus.emit('interact', { tag: 'info', id: 'info_dam' });
    },
  });

  /* ---------- สะพานไม้ข้ามแม่น้ำ ---------- */
  const fb = BRIDGES[0];
  const fbCx = (fb.x0 + fb.x1) / 2, fbCz = (fb.z0 + fb.z1) / 2;
  // โครงใต้สะพาน (ต่ำกว่าพื้นไม้ของโมเดล)
  sb.box(fb.x1 - fb.x0, 0.75, fb.z1 - fb.z0, '#8d6e63', fbCx, fb.deck - 0.97, fbCz);
  // V2: wooden_bridge.glb 4 ช่วง ช่วงละ 5 m (ไฟล์ยาวตามแกน Z จึงหมุน 90°) พื้นไม้สูงเท่าพื้นสะพานเดิม
  const br = legacy('zoneA_bridge_legacy');
  for (let x = fb.x0 + 0.5; x < fb.x1; x += 1.2) br.b.box(0.9, 0.06, fb.z1 - fb.z0, '#8d6e63', x, fb.deck - 0.06, fbCz);
  for (const z of [fb.z0 + 0.1, fb.z1 - 0.1]) {
    for (let x = fb.x0; x <= fb.x1; x += 2.5) br.b.box(0.18, 1.2, 0.18, '#6d4c41', x, fb.deck, z);
    br.b.box(fb.x1 - fb.x0, 0.12, 0.14, '#6d4c41', fbCx, fb.deck + 1.05, z);
    col.addBox(fb.x0, fb.deck, z - 0.15, fb.x1, fb.deck + 1.3, z + 0.15);
  }
  const span = fb.x1 - fb.x0, nSeg = Math.round(span / 5), segL = span / nSeg;
  void placeInstances(env, 'assets/environment/wooden_bridge.glb',
    Array.from({ length: nSeg }, (_, i) => ({ x: fb.x0 + segL * (i + 0.5), y: fb.deck - 0.2, z: fbCz, ry: Math.PI / 2, s: [(fb.z1 - fb.z0) / 2.43, 1, segL / 5.25] as [number, number, number] })),
    { onFail: br.use });
  for (const x of [fb.x0 + 4, fb.x1 - 4]) sb.box(0.6, 3, 0.6, '#795548', x, -2.6, fbCz);
  col.addBox(fb.x0, -4, fb.z0, fb.x1, fb.deck, fb.z1);
  // ทางลาดขึ้นสะพานทั้งสองฝั่ง: ตลิ่งแม่น้ำลาดต่ำกว่าพื้นสะพาน จึงต้องมีทางลาดให้เดินขึ้นได้ทั้งความกว้าง
  for (const dir of [-1, 1]) {
    const ex = dir < 0 ? fb.x0 : fb.x1;
    const len = 3.2, n = 16, w = fb.z1 - fb.z0;
    const gEnd = h(ex + dir * len, fbCz);
    for (let i = 0; i < n; i++) {
      const a = ex + dir * (i * len) / n, b = ex + dir * ((i + 1) * len) / n;
      const top = fb.deck + (gEnd - fb.deck) * ((i + 0.5) / n);
      col.addBox(Math.min(a, b), -4, fb.z0, Math.max(a, b), Math.max(top, -3.9), fb.z1);
    }
    const dy = fb.deck - gEnd, slope = Math.atan2(dy, len);
    const cx = ex + dir * len / 2, cy = (fb.deck + gEnd) / 2;
    sb.add(new THREE.BoxGeometry(1, 1, 1), '#8d6e63', cx, cy - 0.1, fbCz, 0, 0, -dir * slope, Math.hypot(len, dy) + 0.1, 0.2, w);
    sb.box(0.5, 0.6, w, '#795548', cx + dir * len / 2 - dir * 0.25, gEnd - 0.55, fbCz);
  }
  signs.push(createSign(sb, 'สะพานไม้', 'ไปเส้นทางเดินป่าฝั่งเหนือ', fb.x0 - 3, h(fb.x0 - 3, -20), -20, -1.2, { bg: '#6d4c41', w: 2.8, h: 1.3 }));

  /* ---------- จุดเฝ้าระวังมลพิษ ---------- */
  const px = -50, pz = 4;
  sb.box(3.2, 0.3, 2.2, '#cfd8dc', px, 0, pz);
  // V2: monitoring_station.glb (ตู้ตรวจวัด + เสาเซนเซอร์) แทนตู้สีส้มเดิม
  const mon = legacy('zoneA_monitor_legacy');
  mon.b.box(1.6, 2.2, 1.0, '#ff7043', px, 0.3, pz);
  mon.b.box(1.3, 0.8, 0.05, '#263238', px, 1.4, pz + 0.52);
  mon.b.box(1.1, 0.12, 0.06, '#69f0ae', px, 1.75, pz + 0.54);
  mon.b.box(0.8, 0.12, 0.06, '#ffee58', px, 1.55, pz + 0.54);
  mon.b.cyl(0.05, 3.6, '#90a4ae', px + 1.2, 0.3, pz, 6);
  mon.b.add(new THREE.BoxGeometry(1, 1, 1), '#1a237e', px + 1.2, 3.9, pz, -0.6, 0, 0, 1.6, 0.06, 1.0);
  mon.b.cyl(0.03, 1.4, '#eceff1', px - 0.6, 2.5, pz, 6);
  sb.pipe(0.12, 7, '#78909c', px - 1, -0.2, pz - 4, 'z');
  col.addBox(px - 1.6, -1, pz - 1.1, px + 1.6, 2.6, pz + 1.1);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffeb3b' }));
  beacon.position.set(px - 0.6, 4.0, pz);
  scene.add(beacon);
  // Meshy Water Monitoring Station (ตู้มีจอ pH/DO/ความขุ่น แผงโซลาร์ ไฟเตือนสีส้ม) หน้าจอหัน +z ไปทางที่ผู้เล่นเดินมา
  // ฐานโมเดลวางบนแท่นปูน (y = 0.3) กว้าง 1.45 m สูง ~2.9 m โหลดไม่ได้ใช้ monitoring_station.glb เดิม แล้วค่อยใช้ตู้ procedural
  const MON_S = 1.45;
  void placeModels(env, 'monitoring_station', [{ x: px, y: 0.3, z: pz, s: MON_S }], { name: 'zoneA_monitoring_station' }).then((m) => {
    // ไฟกะพริบซ้อนบนไฟเตือนของโมเดล (สูง 80% ของตัว อยู่บนเสาหลังตู้)
    if (m) { beacon.position.set(px, 0.3 + 0.8 * 2.031 * MON_S, pz - 0.24 * MON_S); beacon.scale.setScalar(0.6); return; }
    void placeInstances(env, 'assets/environment/monitoring_station.glb', [{ x: px, y: 0.3, z: pz, s: 1.3 }], { onFail: mon.use })
      .then((g) => { if (g) beacon.position.set(px + 0.58 * 1.3, 0.3 + 2.42 * 1.3 + 0.12, pz); });
  });
  ctx.animators.push((_, t) => { (beacon.material as THREE.MeshBasicMaterial).color.setHSL(0.13, 1, 0.5 + 0.3 * Math.sin(t * 5)); });
  signs.push(createSign(sb, 'จุดเฝ้าระวังมลพิษ', 'Pollution Monitoring Point', px + 4, 0, pz + 2.5, -0.3, { bg: '#e65100' }));
  inter.add({
    id: 'pollution_station', tag: 'pollution_station', pos: new THREE.Vector3(px, 0, pz + 1.6), radius: 3.2, priority: 1,
    label: () => 'ตรวจจุดเฝ้าระวังมลพิษ',
    onInteract: () => {
      ctx.ui.info('จุดเฝ้าระวังมลพิษ (ข้อมูลจำลอง)', `<p>สถานีนี้มีเครื่องวัดที่ช่วย <b>เฝ้าดูคุณภาพน้ำดิบ</b> ตลอดเวลา ถ้าค่าผิดปกติ เช่น น้ำขุ่นขึ้นมากหลังฝนตก หรือมีน้ำเสียไหลลงแม่น้ำ เจ้าหน้าที่จะรู้ได้เร็วและเตรียมรับมือได้ทัน</p>
        <p>แหล่งมลพิษที่พบบ่อย: ขยะ น้ำเสียจากบ้านเรือน สารเคมีจากการเกษตร และน้ำทิ้งจากโรงงาน</p>
        <p>💡 กระบวนการผลิตน้ำแต่ละขั้นกำจัดสิ่งปนเปื้อนได้ <b>ไม่เท่ากัน</b> บางชนิดกำจัดได้ยาก จึงสำคัญมากที่ต้องป้องกันมลพิษตั้งแต่ต้นน้ำ</p>${wqTable('river')}`);
      bus.emit('interact', { tag: 'pollution_station', id: 'pollution_station' });
    },
  });

  // ภารกิจย่อย Pollution Detective: เก็บตัวอย่างจากท่อเก็บตัวอย่างของสถานี
  // ก๊อกเก็บตัวอย่างใช้เสาก๊อก Meshy (stone_tap) ตัวเดียวกับก๊อกเก็บตัวอย่างในหมู่บ้าน ปากก๊อกหัน +z ไปทางที่ผู้เล่นเดินมา
  // ถ้าโหลดไม่ได้ใช้ท่อ + ปากก๊อก + ลูกบิดแบบเดิม
  const ST = { x: px - 1.9, z: pz + 0.6 };
  const stLegacy = legacy('zoneA_sample_tap_legacy');
  stLegacy.b.cyl(0.07, 0.9, '#90a4ae', ST.x, 0, ST.z, 8);
  stLegacy.b.cylR(0.05, 0.3, '#cfd8dc', ST.x, 0.85, ST.z + 0.15, Math.PI / 2, 0, 0, 10);
  stLegacy.b.sphere(0.07, '#ff7043', ST.x, 0.95, ST.z);
  void placeModels(env, 'stone_tap', [{ x: ST.x, y: Math.max(0, h(ST.x, ST.z)) + 0.02, z: ST.z, s: 0.47 }], { name: 'zoneA_sample_tap' })
    .then((m) => { if (!m) stLegacy.use(); });
  col.addBox(ST.x - 0.25, -1, ST.z - 0.2, ST.x + 0.25, 1, ST.z + 0.2);
  inter.add({
    id: 'pollution_sample', tag: 'pollution_sample', pos: new THREE.Vector3(px - 2.4, 0, pz + 1.8), radius: 1.4, priority: 2,
    enabled: () => ctx.quests.isActive('side_pollution') && !ctx.quests.isObjectiveDone('side_pollution', 'sample'),
    label: () => 'เก็บตัวอย่างไปตรวจสารปนเปื้อน',
    onInteract: () => {
      ctx.ui.toast('🧪 เก็บตัวอย่างน้ำดิบแล้ว นำไปตรวจที่เครื่องวิเคราะห์ในห้องเคมี Zone D', 'success');
      bus.emit('interact', { tag: 'pollution_sample', id: 'pollution_sample' });
    },
  });

  /* ---------- ท่าเก็บตัวอย่างน้ำ ---------- */
  const jt = BRIDGES[2];
  const jx = (jt.x0 + jt.x1) / 2, jz = (jt.z0 + jt.z1) / 2;
  // V2: sampling_pier.glb (ท่าไม้ ราวสีฟ้า ห่วงชูชีพ) + safety_rail.glb ปิดปลายท่าฝั่งแม่น้ำ
  const pr = legacy('zoneA_pier_legacy');
  pr.b.box(jt.x1 - jt.x0, 1.4, jt.z1 - jt.z0, '#bcaaa4', jx, jt.deck - 1.4, jz);
  for (let z = jt.z0 + 0.4; z < jt.z1; z += 1.1) pr.b.box(jt.x1 - jt.x0, 0.06, 0.9, '#a1887f', jx, jt.deck, z);
  for (const x of [jt.x0 + 0.1, jt.x1 - 0.1]) {
    pr.b.box(0.12, 1.1, jt.z1 - jt.z0, '#eceff1', x, jt.deck, jz);
    col.addBox(x - 0.15, jt.deck, jt.z0, x + 0.15, jt.deck + 1.3, jt.z1 - 1.5);
  }
  pr.b.box(jt.x1 - jt.x0, 1.1, 0.12, '#eceff1', jx, jt.deck, jt.z0 + 0.1);
  pr.b.cyl(0.06, 2.5, '#0288d1', jt.x1 - 0.3, jt.deck, jt.z0 + 0.4, 6);
  // ท่าไม้สีเข้มจากโมเดล Meshy ของผู้ใช้ (398k → 11k สามเหลี่ยม) วัดระดับพื้นท่าจากโมเดลแล้วยกให้พื้นตรงกับ deck เดิม
  {
    const W = jt.x1 - jt.x0 + 0.1, [ax, , az] = PROP_ASPECT.dark_wood_dock, Lz = (W * az) / ax;
    void placeMeshyProp(env, 'dark_wood_dock', { x: jx, y: 0, z: jz - (Lz - (jt.z1 - jt.z0)) / 2 + 0.4, ry: DOCK_RY, size: W, low: true, name: 'sampling_dock' }).then((root) => {
      if (!root) { pr.use(); void placeInstances(env, 'assets/environment/sampling_pier.glb', [{ x: jx, y: jt.deck - 0.5, z: jz, s: [(jt.x1 - jt.x0) / 2.6, 1, (jt.z1 - jt.z0) / 3.4] }]); return; }
      root.updateMatrixWorld(true);
      const prof = measureDeck(root as THREE.LOD, Lz * 0.6, 15, 'z').filter((v) => v > 0).sort((a, b) => a - b);
      const top = prof.length ? prof[Math.floor(prof.length / 2)] : ay0(W);
      root.position.y = jt.deck - top;
      (window as unknown as { __dock?: unknown }).__dock = { top, Lz, prof };
    });
  }
  // ขวดเก็บตัวอย่างวางบนท่า (ของตกแต่ง)
  void placeInstances(env, 'assets/environment/sample_bottle.glb', [{ x: jx - 0.55, y: jt.deck, z: jz + 0.35, s: 1.4 }, { x: jx - 0.35, y: jt.deck, z: jz + 0.55, s: 1.4, ry: 0.6 }], { castShadow: false });
  col.addBox(jt.x0, jt.deck, jt.z0 - 0.2, jt.x1, jt.deck + 1.3, jt.z0 + 0.25);
  // V2: กล่องเก็บตัวอย่างน้ำ (sample cooler) ข้างขวดตัวอย่าง: เก็บตัวอย่างให้เย็นระหว่างนำส่งห้องปฏิบัติการ
  void placeInstances(env, 'assets/items/sample_cooler.glb', [{ x: jx - 1.1, y: jt.deck, z: jz + 0.45, ry: 0, s: 1.6 }]);
  col.addBox(jx - 1.5, jt.deck, jz + 0.1, jx - 0.7, jt.deck + 0.6, jz + 0.8);
  col.addBox(jt.x0, -4, jt.z0, jt.x1, jt.deck, jt.z1);
  // ทางลาดจากตลิ่งขึ้นท่า: ตลิ่งตรงหัวท่าต่ำกว่าพื้นท่า ~0.9 m (เกินขั้นบันไดที่เดินขึ้นได้) จึงเพิ่มทางลาดเต็มความกว้าง
  {
    const len = 2.6, n = 12, w = jt.x1 - jt.x0;
    const gEnd = h(jx, jt.z1 + len);
    for (let i = 0; i < n; i++) {
      const a = jt.z1 + (i * len) / n, b = jt.z1 + ((i + 1) * len) / n;
      const top = jt.deck + (gEnd - jt.deck) * ((i + 0.5) / n);
      col.addBox(jt.x0, -4, a, jt.x1, Math.max(top, -3.9), b);
    }
    const dy = jt.deck - gEnd, slope = Math.atan2(dy, len);
    sb.add(new THREE.BoxGeometry(1, 1, 1), '#4e3828', jx, (jt.deck + gEnd) / 2 - 0.1, jt.z1 + len / 2, slope, 0, 0, w, 0.2, Math.hypot(len, dy) + 0.1);
    for (let z = jt.z1 + 0.3; z < jt.z1 + len; z += 0.55) {
      const y = jt.deck + (gEnd - jt.deck) * ((z - jt.z1) / len);
      sb.box(w, 0.05, 0.12, '#33241a', jx, y, z);
    }
  }
  signs.push(createSign(sb, 'จุดเก็บตัวอย่างน้ำ', 'Water Sampling Point', jt.x0 - 2.6, 0, jt.z1 + 3, 0.4, { bg: '#00838f' }));
  inter.add({
    id: 'sampling_point', tag: 'sampling_point', pos: new THREE.Vector3(jx, jt.deck, jt.z0 + 1.2), radius: 2.6, priority: 1,
    label: () => (ctx.inv.has('sample_bottle') ? 'เก็บตัวอย่างน้ำดิบ (ใช้ขวดเก็บตัวอย่าง)' : 'ดูจุดเก็บตัวอย่างน้ำ'),
    onInteract: () => collectSample(ctx),
  });

  /* ---------- ริมแม่น้ำ: พี่ธารา ลุงบุญมี ป้ายความรู้ ---------- */
  signs.push(createSign(sb, 'แหล่งน้ำดิบ', 'Raw Water Source • Zone A', -70, h(-70, 31), 31, 0.5, { bg: '#2e7d32', w: 3.6 }));
  signs.push(createSign(sb, 'รู้จักน้ำดิบ', 'กด E เพื่ออ่าน', -57, h(-57, 30), 30, -0.5, { bg: '#1565c0', w: 2.6, h: 1.3 }));
  inter.add({
    id: 'info_raw', tag: 'info', pos: new THREE.Vector3(-57, h(-57, 30), 31), radius: 2.6, label: () => 'อ่านป้าย: รู้จักน้ำดิบ',
    onInteract: () => ctx.ui.info('รู้จักน้ำดิบ', `<p><b>น้ำดิบ</b> คือน้ำจากแหล่งธรรมชาติ เช่น แม่น้ำ คลอง อ่างเก็บน้ำ ที่ยังไม่ผ่านกระบวนการผลิต</p><p>น้ำดิบอาจมีดินตะกอน สิ่งมีชีวิตเล็ก ๆ และเชื้อโรค จึง <b>ต้องผ่านโรงงานผลิตน้ำ</b> ก่อนจะกลายเป็นน้ำประปาที่ดื่มได้</p><p>เส้นทางของน้ำ: แหล่งน้ำดิบ ➜ คลองส่งน้ำดิบ ➜ สถานีสูบน้ำดิบ ➜ โรงงานผลิตน้ำ ➜ ระบบจ่ายน้ำ ➜ บ้านของเรา</p>`),
  });
  // ม้านั่งตกปลาของลุงบุญมี: ตั้งบนตลิ่งที่แห้ง (z ≥ 9) ข้างลุง หันหน้าลงแม่น้ำ
  // คันเบ็ดพิงปลายม้านั่ง ความสูงอิงพื้นจริง (เดิมใช้ y คงที่ คันเบ็ดจึงลอยเมื่อพื้นตลิ่งต่ำลง)
  const BB = { x: -22.6, z: 10.2 }, bby = h(BB.x, BB.z);
  parkBenches(scene, col, [{ x: BB.x, y: bby, z: BB.z, ry: Math.PI }], 'zoneA_bench_river');
  {
    const tilt = -0.9, len = 5, bx = BB.x + 0.75, by = bby + 0.5, bz = BB.z - 0.25;
    sb.add(new THREE.CylinderGeometry(1, 1, 1, 5), '#8d6e63', bx, by + Math.cos(tilt) * len / 2, bz + Math.sin(tilt) * len / 2, tilt, 0, 0, 0.03, len, 0.03);
  }
  ctx.npcs.spawn('chief');
  ctx.npcs.spawn('tara');
  ctx.npcs.spawn('boonmee');
  ctx.npcs.spawn('fon');
  ctx.npcs.spawn('phu');

  /* ---------- ขยะ (Quest 01) ---------- */
  const q01 = QUESTS.find((q) => q.id === 'q01')!;
  q01.objectives[0].markers!.forEach(([x, z], i) => {
    ctx.collectibles.addTrash(i, x, h(x, z), z, () => state.data.quests['q01']?.state === 'active');
  });
  HIDDEN_DROPS.forEach(([x, z], i) => { if (x < ZONE_FENCE_X) ctx.collectibles.addDrop(i, x, h(x, z), z); });

  /* ---------- รั้วและประตูระหว่าง Zone A และ Zone B ---------- */
  const fx = ZONE_FENCE_X;
  const segs: [number, number][] = [[ZONE_GATE.z0 - GATE_WING, ZONE_GATE.z0], [ZONE_GATE.z1, ZONE_GATE.z1 + GATE_WING]];
  for (const [z0, z1] of segs) {
    addFence(sb, fx, z0, fx, z1, h, '#eceff1', 2.5, 1.3);
    col.addBox(fx - 0.25, -5, z0, fx + 0.25, 4, z1);
  }
  sb.box(1.4, 3, 1.4, '#ffffff', fx, h(fx, ZONE_GATE.z0 - 1), ZONE_GATE.z0 - 1);
  sb.box(2.2, 2.6, 2.2, '#ffcc80', fx - 2, h(fx - 2, ZONE_GATE.z1 + 2.5), ZONE_GATE.z1 + 2.5);
  sb.box(2.6, 0.3, 2.6, '#e65100', fx - 2, h(fx - 2, ZONE_GATE.z1 + 2.5) + 2.6, ZONE_GATE.z1 + 2.5);
  const arm = new THREE.Group();
  arm.position.set(fx, h(fx, ZONE_GATE.z0 - 1) + 1.8, ZONE_GATE.z0 - 1);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.85), new THREE.MeshStandardMaterial({ color: i % 2 ? '#ffffff' : '#e53935' }));
    seg.position.z = 0.9 + i * 1.85;
    seg.castShadow = true;
    arm.add(seg);
  }
  scene.add(arm);
  const gateCol = col.addBox(fx - 0.3, -2, ZONE_GATE.z0, fx + 0.3, 5, ZONE_GATE.z1, 'zone_gate');
  let armAngle = 0;
  const unlocked = () => state.data.unlockedZones.includes('B');
  ctx.animators.push((dt) => {
    const target = unlocked() ? -1.35 : 0;
    armAngle += (target - armAngle) * (1 - Math.exp(-dt * 3));
    arm.rotation.x = armAngle;
    gateCol.enabled = !unlocked();
  });
  // ป้ายอยู่หน้าป้อมยาม (ฝั่งที่ผู้เล่นเดินมา) ห่างจากป้อมพอไม่ให้ทับกัน
  signs.push(createSign(sb, 'Zone B: การส่งน้ำดิบ', 'เปิดเมื่อสำเร็จภารกิจ Save the River', fx - 6.5, h(fx - 6.5, 32.5), 32.5, -Math.PI / 2 + 0.3, { bg: '#1565c0', w: 3.8 }));
  inter.add({
    id: 'zone_gate', tag: 'gate', pos: new THREE.Vector3(fx - 1, 0, 22), radius: 4, enabled: () => !unlocked(),
    label: () => 'ประตูไป Zone B (ปิดอยู่)',
    onInteract: () => ctx.ui.aqua('ประตูนี้จะเปิดเมื่อเธอทำภารกิจ "Save the River" ของพี่ธาราสำเร็จนะ'),
  });

  /* ---------- ต้นไม้ หญ้า ดอกไม้ ---------- */
  const d = preset.treeDensity;
  const trees = [
    ...scatterTrees(col, 11, { x0: -122, x1: -80, z0: -56, z1: 34 }, Math.round(80 * d), 0.7),
    ...scatterTrees(col, 12, { x0: -62, x1: 0, z0: -56, z1: -10 }, Math.round(70 * d), 0.55),
    ...scatterTrees(col, 13, { x0: -122, x1: 0, z0: 0, z1: 72 }, Math.round(55 * d), 0.25, 0.3),
  ];
  // V2: ต้นไม้ใบกว้างเขตร้อน 3 แบบ + พุ่มไม้ (GLB, InstancedMesh) แทนต้นกรวย/ทรงกลมเดิม
  tropicalForest(env, trees);
  // หญ้าแบบเดิมเหลือส่วนหนึ่งเป็นพื้นหลัง ส่วนกอหญ้า/ดอกไม้หลักมาจาก Asset Pack (dressZoneA)
  const grass = scatterSimple(21, { x0: -122, x1: 2, z0: -56, z1: 72 }, Math.round(300 * preset.grass));
  scene.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: g.r < 0.25 }))));

  /* ---------- ของตกแต่งริมถนน และชีวิตชีวาของฉาก ---------- */
  decorateRoadside(ctx, sb, -122, 0, 101, [{ x0: -2, x1: 8, z0: 10, z1: 40 }], d);
  createBirds(ctx, -60, 5, Math.round(10 * Math.max(0.5, d)), 5);
  createButterflies(ctx, [[-70, 50], [-50, 44], [-92, 30], [-28, 40], [-64, 58], [-40, 50]]);

  /* ---------- V2: หินริมตลิ่ง กอไผ่ กอหญ้า ดอกไม้ ไฟทาง ศาลาชมวิว ม้านั่ง ป้ายความรู้ ---------- */
  const dressed = dressZoneA(ctx, env, col);
  const pv = dressed.pavilion;
  const sgx = pv.x + 4.2, sgz = pv.z + 3.2;
  glbSign(env, col, 'จุดชมวิวแม่น้ำ', 'River Viewpoint • กด E อ่าน', sgx, sgz, 0.9, '#2e7d32');
  inter.add({
    id: 'info_viewpoint', tag: 'viewpoint', pos: new THREE.Vector3(sgx + 0.9, h(sgx, sgz), sgz + 0.6), radius: 2.4, label: () => 'อ่านป้าย: จุดชมวิวแม่น้ำ',
    onInteract: () => ctx.ui.info('จุดชมวิวแม่น้ำ', `<p>จากศาลานี้มองเห็น <b>เขื่อน</b> แม่น้ำ และป่าริมตลิ่งได้พร้อมกัน</p><p>ต้นไม้ ไผ่ และพืชริมตลิ่งช่วย <b>ยึดดิน</b> ลดการกัดเซาะ และช่วยลดตะกอนที่ถูกชะลงแม่น้ำ น้ำดิบจึงขุ่นน้อยลง</p><p>แต่ถึงน้ำจะดูใส ก็ <b>ยังต้องผ่านการผลิตและตรวจคุณภาพ</b> ก่อนนำมาดื่มเสมอ เพราะสีหรือความใสของน้ำบอกความปลอดภัยไม่ได้</p><p class="sim-tag">ฉากนี้เป็นแบบจำลองเพื่อการเรียนรู้</p>`),
  });

  const mesh = sb.build('zoneA_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
  signColliders(col, signs);
}

/** เก็บตัวอย่างน้ำที่ท่าเก็บตัวอย่าง (ใช้ได้ทั้งปุ่ม E และ F) */
export function collectSample(ctx: ZoneContext) {
  if (ctx.inv.has('sample_bottle')) {
    ctx.inv.remove('sample_bottle', 1);
    ctx.inv.add('raw_sample', 1);
    bus.emit('item:collected', { item: 'raw_sample', count: 1 });
    ctx.ui.info('เก็บตัวอย่างน้ำดิบสำเร็จ 🫙', `<p>การเก็บตัวอย่างต้องใช้ขวดที่สะอาด ระบุจุดเก็บ วันและเวลา เพื่อให้ห้องปฏิบัติการตรวจได้ถูกต้อง</p><p>ตัวอย่างนี้จะใช้ในภารกิจ "นักสืบน้ำดิบ" ที่โรงงานผลิตน้ำ</p>${wqTable('river')}`);
  } else {
    ctx.ui.info('จุดเก็บตัวอย่างน้ำ', `<p>เจ้าหน้าที่จะเก็บตัวอย่างน้ำดิบจากจุดนี้เป็นประจำ เพื่อนำไปตรวจในห้องปฏิบัติการ</p><p>${ctx.state.data.quests['q01']?.state === 'completed' ? 'เธอใช้ขวดเก็บตัวอย่างไปแล้ว หรือยังไม่มีขวดในกระเป๋า' : 'ทำภารกิจ Save the River ให้สำเร็จ แล้วพี่ธาราจะให้ขวดเก็บตัวอย่างน้ำ'}</p>`);
  }
}
