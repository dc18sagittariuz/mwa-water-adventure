import { meshyForest } from '../world/MeshyForest';
import * as THREE from 'three';
import { VILLAGE, ZONE_F_FENCE_X, ZONE_F_GATE, WORLD_BOUNDS, type Rect } from '../config/worldLayout';
import { GRAPHICS_PRESETS } from '../config/settings';
import { StaticBuilder } from '../world/StaticBuilder';
import { terrainHeight } from '../world/Terrain';
import { createSign, createGrass, createTextSprite } from '../world/Props';
import { streetLamps } from './streetLamps';
import { building, parkBenches, signColliders } from './buildings';
import { scatterTrees, scatterSimple, KEEP_CLEAR } from './common';
import { decorateRoadside, createBirds, createButterflies, wavingFlag } from '../world/Decor';
import { questAction } from './ZoneE';
import { wqTable } from './ZoneA';
import { bus } from '../core/EventBus';
import type { ZoneContext, AskDef } from './ZoneContext';
import { zoneGate } from './gate';
import { placeInstances } from '../assets/GLBAssets';
import { glbSign } from './zoneAEnv';
import { installWaterQualityZoneF } from '../features/water-quality/WaterQualityQuest';
import { placeModels, createModel, modelDims, type MeshyModelName, type ModelPlacement } from '../world/MeshyModels';

/**
 * Zone F: ชุมชนผู้ใช้น้ำ (แบบจำลองเพื่อการศึกษา)
 * บ้านเรือน โรงเรียน โรงพยาบาล สวนสาธารณะ ลานชุมชน และตู้น้ำดื่ม
 */
export function buildZoneF(ctx: ZoneContext) {
  const { scene, col, inter, state, quests } = ctx;
  const sb = new StaticBuilder();
  const preset = GRAPHICS_PRESETS[ctx.quality];
  const signs: THREE.Object3D[] = [];

  /* ---------- V3: ประตูทางเข้า Zone F ---------- */
  zoneGate(ctx, sb, signs, {
    x: ZONE_F_FENCE_X, gate: ZONE_F_GATE, zone: 'F', color: '#ef6c00',
    label: 'V3: ประตูทางเข้า Zone F ชุมชน (ปิดอยู่)', lockedMsg: 'ประตูชุมชนจะเปิดเมื่อเธอสำเร็จภารกิจ Pipeline Hero นะ',
    signTitle: 'Zone F: ชุมชนผู้ใช้น้ำ', signSub: 'เปิดเมื่อสำเร็จภารกิจ Pipeline Hero',
  });
  const h = terrainHeight;
  // V2: โมเดลจาก Asset Pack V2 (async) ของเดิมแยกไว้ใน legacy builder ใช้เมื่อโหลด GLB ไม่สำเร็จ
  const env = new THREE.Group();
  env.name = 'zoneF_glb';
  scene.add(env);
  const legacy = (name: string) => {
    const b = new StaticBuilder();
    return { b, use: () => { const m = b.build(name); if (m) env.add(m); } };
  };
  const C = (n: string) => `assets/community/${n}.glb`;
  const TROUGH_RY = 0;
  /** วางโมเดล Meshy ในกลุ่มที่สร้างไว้ตั้งแต่ตอนสร้างโซน ถ้าโหลดไม่ได้ใช้รูปทรงเดิมจาก legacy */
  const meshyOr = (n: MeshyModelName, list: ModelPlacement[], legacyB: StaticBuilder) => {
    const g = new THREE.Group();
    g.name = `zoneF_${n}`;
    env.add(g);
    void placeModels(g, n, list).then((m) => {
      if (m) return;
      const mesh = legacyB.build(`zoneF_${n}_legacy`);
      if (mesh) g.add(mesh);
    });
  };
  const potL = new StaticBuilder(), potBush: ModelPlacement[] = [];
  /** เสาก๊อกหน้าบ้านทุกหลัง (ข้างทางเดิน หันออกถนน) วางหลังประกาศ tapPost */
  const homeTaps: [number, number, number][] = [];

  /* ---------- ลานชุมชน ---------- */
  const SQ = VILLAGE.square;
  sb.rbox(22, 0.1, 11, '#e8ded2', SQ.x, -0.05, 22.6, 0, 0.05);
  for (let x = SQ.x - 10; x <= SQ.x + 10; x += 2) sb.box(0.05, 0.01, 10.6, '#d7ccc0', x, 0.05, 22.6);
  // ทางเท้าหน้าบ้านฝั่งเหนือและฝั่งใต้
  sb.rbox(68, 0.08, 2.4, '#dfe6ea', 414, -0.04, 26.8, 0, 0.04);
  sb.rbox(68, 0.08, 2.4, '#dfe6ea', 414, -0.04, 37.6, 0, 0.04);

  /* ---------- บ้านเรือน ---------- */
  const houseColors = [['#fff3e0', '#e57373'], ['#e3f2fd', '#5c6bc0'], ['#f1f8e9', '#8d6e63'], ['#fce4ec', '#26a69a'], ['#fffde7', '#ef6c00']];
  // บ้าน: collider กล่องเดิม 8x7 m (บ้านปิด ตกแต่งภายนอก) โมเดล GLB ปรับขนาดให้พอดีกับฐานเดิม
  const homeL = legacy('zoneF_homes_legacy');
  const blue: { x: number; y: number; z: number; ry: number; s: [number, number, number] }[] = [];
  const warm: typeof blue = [];
  // V8: บ้าน 3 หลังใช้โมเดล Meshy (บ้านอิฐ 2 ชั้น บ้านญี่ปุ่น บ้านบังกะโล) ยาวตามแนวลึก 7 m เท่าฐานเดิม หันหน้าออกถนน
  // ทุกหลังใช้บ้านอิฐ 2 ชั้น ลึก HOME_D เมตร (ใหญ่กว่าฐานเดิม 7 m)
  const HOME_D = 8.5;
  const meshyHomes: Partial<Record<number, MeshyModelName>> = { 0: 'brick_house', 1: 'brick_house', 2: 'brick_house', 3: 'brick_house', 4: 'brick_house' };
  VILLAGE.homes.forEach(([x, z], i) => {
    const south = z > 30;
    const [wall, roof] = houseColors[i % houseColors.length];
    const ry = south ? Math.PI : 0;
    const mh = meshyHomes[i];
    if (mh) {
      const [, , dz] = modelDims(mh, 1);
      const s = HOME_D / dz, [w] = modelDims(mh, s);
      const hl = legacy(`zoneF_home${i}_legacy`);
      void placeModels(env, mh, [{ x, y: -0.02, z, ry, s }], { name: `zoneF_home_${mh}` }).then((m) => {
        if (m) { col.addBox(x - w / 2 + 0.2, -1, z - HOME_D / 2 + 0.2, x + w / 2 - 0.2, 5, z + HOME_D / 2 - 0.2); return; }
        building(hl.b, col, { x, z, w: 8, d: 7, h: 3.2, wall, roof, door: south ? 'n' : 's', roofType: 'gable' });
        hl.use();
        void placeInstances(env, C(i % 2 ? 'house_blue' : 'house_warm'), [{ x, y: 0, z: z + (south ? 0.52 : -0.52), ry, s: [1.45, 1.3, 1.2] }]);
      });
    } else {
      building(homeL.b, col, { x, z, w: 8, d: 7, h: 3.2, wall, roof, door: south ? 'n' : 's', roofType: 'gable' });
      (i % 2 ? blue : warm).push({ x, y: 0, z: z + (south ? 0.52 : -0.52), ry, s: [1.45, 1.3, 1.2] });
    }
    // ทางเดินหน้าบ้าน + กระถางต้นไม้
    const fz = south ? z - HOME_D / 2 : z + HOME_D / 2, dir = south ? -1 : 1;
    homeTaps.push([x + 1.5, fz + dir * 2.4, ry]);
    for (let k = 0; k < 4; k++) sb.rbox(1.1, 0.06, 0.8, '#d7ccc8', x, h(x, fz + dir * (1 + k * 1.2)) - 0.02, fz + dir * (1 + k * 1.2), 0, 0.15);
    for (const s of [-1, 1]) {
      const px = x + s * 2.6, pz = fz + dir * 1.2;
      sb.cylR(0.32, 0.45, '#a1887f', px, h(px, pz) + 0.22, pz, 0, 0, 0, 10);
      // พุ่มไม้กลมในกระถาง (โมเดล Meshy)
      potL.sphere(0.4, i % 2 ? '#66bb6a' : '#81c784', px, h(px, pz) + 0.7, pz, 1, 0.9, 1);
      potL.sphere(0.12, ['#ff7043', '#ffd54f', '#f06292'][(i + s + 1) % 3], px + 0.15, h(px, pz) + 1.0, pz);
      potBush.push({ x: px, y: h(px, pz) + 0.4, z: pz, ry: (i * 2 + s) * 1.3, s: 0.72 });
      col.addCyl(px, pz, 0.35, -1, 0.9);
    }
  });
  meshyOr('round_bush', potBush, potL);
  void placeInstances(env, C('house_warm'), warm, { onFail: homeL.use }).then((m) => { if (m) void placeInstances(env, C('house_blue'), blue, { onFail: homeL.use }); });
  signs.push(createSign(sb, 'บ้านป้าสมศรี', 'ประธานชุมชน', 391.2, 0, 17.2, 0, { w: 2.2, h: 0.9, postH: 0.9, bg: '#7cb342' }));

  /* ---------- V2: ครัวบ้านป้าสมศรี (ห้องเปิดด้านหน้า เดินเข้าได้) ---------- */
  const KR = { x: 386.4, z: 9.2 };
  const ky = h(KR.x, KR.z);
  void placeInstances(env, C('kitchen_room'), [{ x: KR.x, y: ky, z: KR.z }]);
  // collider แยกผนังหลัง ผนังข้าง และเคาน์เตอร์ (ไม่ใช่กล่องทึบทั้งห้อง)
  col.addBox(KR.x - 2.6, -1, KR.z - 2.2, KR.x + 2.6, ky + 3, KR.z - 1.95);
  for (const sx of [-1, 1]) col.addBox(KR.x + sx * 2.575 - 0.15, -1, KR.z - 2.2, KR.x + sx * 2.575 + 0.15, ky + 3, KR.z + 2.18);
  col.addBox(KR.x - 2.45, -1, KR.z - 2.0, KR.x + 2.45, ky + 0.95, KR.z - 0.95);
  inter.add({
    id: 'kitchen_tap', tag: 'tap_test', pos: new THREE.Vector3(KR.x, 0, KR.z - 0.2), radius: 1.6, priority: 1,
    label: () => (quests.isActive('q12') && !quests.isObjectiveDone('q12', 'taptest') ? 'ตรวจคุณภาพน้ำจากก๊อกในครัว' : 'ดูก๊อกน้ำในครัว'),
    onInteract: questAction(ctx, 'tap_test', 'q12', 'taptest', '🚰 ก๊อกน้ำในครัวบ้านป้าสมศรี', () => `<p>น้ำจากก๊อกในครัวมาจากท่อเส้นเดียวกับก๊อกหน้าบ้าน ควรตรวจคลอรีนคงเหลือเป็นระยะ และดูแลก๊อกกับอ่างให้สะอาด</p><p>สีของน้ำที่ดูใส <b>ไม่ได้บอกว่าปลอดภัยเสมอไป</b> ต้องอาศัยผลตรวจคุณภาพ</p>${wqTable('tap')}`),
  });
  glbSign(env, col, 'ครัวบ้านป้าสมศรี', 'เดินเข้าไปตรวจก๊อกในครัวได้', KR.x - 3.6, KR.z + 3.2, 0, '#7cb342');

  /* ---------- ก๊อกน้ำหน้าบ้านป้าสมศรี (Quest 12: ตรวจน้ำจากก๊อก) ---------- */
  // เสาก๊อกหิน (โมเดล Meshy สูง ~1 m ก๊อกหันไปทาง ry)
  const tapL = new StaticBuilder(), taps: ModelPlacement[] = [];
  const tapPost = (x: number, z: number, ry = 0) => {
    tapL.rbox(0.45, 0.9, 0.3, '#bcaaa4', x, h(x, z), z, ry, 0.06);
    tapL.cylR(0.05, 0.3, '#cfd8dc', x + Math.sin(ry) * 0.25, h(x, z) + 0.8, z + Math.cos(ry) * 0.25, Math.PI / 2, ry, 0, 10);
    tapL.sphere(0.07, '#e53935', x, h(x, z) + 0.97, z + Math.cos(ry) * 0.12);
    sb.rbox(0.7, 0.18, 0.5, '#90a4ae', x + Math.sin(ry) * 0.35, h(x, z), z + Math.cos(ry) * 0.35, ry, 0.05);
    taps.push({ x, y: h(x, z) + 0.02, z, ry, s: 0.47 });
    col.addBox(x - 0.3, -1, z - 0.3, x + 0.3, h(x, z) + 1, z + 0.3);
  };
  /** ตำแหน่งปากก๊อกของเสาก๊อกหิน (Meshy stone_tap s = 0.47): สูง 0.75 m ยื่นจากแกนเสา 0.27 m ไปทาง ry */
  const tapSpout = (x: number, z: number, ry: number, out = 0.27): [number, number, number] =>
    [x + Math.sin(ry) * out, h(x, z) + 0.02 + 0.75, z + Math.cos(ry) * out];
  const HOUSE_TAP = { x: 392, z: 42.4, ry: Math.PI };
  const H = VILLAGE.home;
  tapPost(H.x, 17.2);
  inter.add({
    id: 'tap_test', tag: 'tap_test', pos: new THREE.Vector3(H.x, 0, 18.4), radius: 2.0, priority: 1,
    label: () => (quests.isActive('q12') && !quests.isObjectiveDone('q12', 'taptest') ? 'ตรวจคุณภาพน้ำจากก๊อก' : 'ดูก๊อกน้ำหน้าบ้าน'),
    onInteract: questAction(ctx, 'tap_test', 'q12', 'taptest', '🚰 ก๊อกน้ำหน้าบ้านป้าสมศรี', () => wqTable('tap')),
  });

  /* ---------- ถังเก็บน้ำบนขาตั้ง (Quest 12: ตรวจสุขลักษณะ) ---------- */
  const TK = { x: 401.6, z: 13 };
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) sb.box(0.12, 2.0, 0.12, '#78909c', TK.x + dx, 0, TK.z + dz);
  sb.rbox(1.5, 0.12, 1.5, '#607d8b', TK.x, 2.0, TK.z, 0, 0.04);
  // ถังน้ำพลาสติกสีน้ำเงิน (โมเดล Meshy) บนแท่น ถ้าโหลดไม่ได้ใช้ถังทรงกระบอกเดิม
  const tankL = legacy('zoneF_tank_legacy');
  tankL.b.cylR(0.7, 1.4, '#90a4ae', TK.x, 2.82, TK.z, 0, 0, 0, 16);
  tankL.b.cylR(0.4, 0.1, '#546e7a', TK.x, 3.57, TK.z, 0, 0, 0, 16);
  const TANK_S = 1.45, TANK_TOP = 2.06 + modelDims('water_tank', TANK_S)[1];
  let tankTop = 3.62;
  void placeModels(env, 'water_tank', [{ x: TK.x, y: 2.06, z: TK.z, ry: 0.4, s: TANK_S }]).then((m) => { if (m) tankTop = TANK_TOP; else tankL.use(); });
  sb.pipe(0.06, 2.4, '#eceff1', TK.x - 0.75, 1.0, TK.z, 'x');
  col.addBox(TK.x - 0.8, -1, TK.z - 0.8, TK.x + 0.8, 3.75, TK.z + 0.8);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), new THREE.MeshStandardMaterial({ color: '#0d47a1', roughness: 0.6 }));
  scene.add(lid);
  const placeLid = () => {
    if (state.flag('home_checked')) { lid.position.set(TK.x, tankTop + 0.03, TK.z); lid.rotation.set(0, 0, 0); }
    else { lid.position.set(TK.x + 0.55, tankTop - 0.15, TK.z); lid.rotation.set(0, 0, 1.1); }
  };
  placeLid();
  inter.add({
    id: 'home_check', tag: 'home_check', pos: new THREE.Vector3(TK.x, 0, TK.z + 2.0), radius: 2.0, priority: 1,
    label: () => (quests.isActive('q12') && !quests.isObjectiveDone('q12', 'home') ? 'ตรวจสุขลักษณะระบบน้ำในบ้าน' : 'ดูถังเก็บน้ำ'),
    onInteract: questAction(ctx, 'home_check', 'q12', 'home', '🛢️ ถังเก็บน้ำบ้านป้าสมศรี', () => (state.flag('home_checked')
      ? '<p>✅ ปิดฝาถังแล้ว นัดล้างถัง เก็บสายยางให้พ้นจากถังน้ำ และเปลี่ยนยางก๊อกที่หยดแล้ว</p>'
      : '<p>ถังเก็บน้ำช่วยสำรองน้ำไว้ใช้ แต่ต้องปิดฝาและล้างสม่ำเสมอ</p>')),
  });

  /* ---------- ก๊อกที่เปิดทิ้งไว้ 3 จุด (Quest 12) ---------- */
  const streamMat = new THREE.MeshStandardMaterial({ color: '#81d4fa', transparent: true, opacity: 0.75, roughness: 0.05 });
  const openTaps = [
    { id: 'school', x: 430, z: 17.4, label: 'อ่างล้างมือโรงเรียน', msg: 'ปิดก๊อกอ่างล้างมือแล้ว! ระหว่างถูสบู่ ควรปิดก๊อกไว้ก่อน' },
    { id: 'park', x: 418.5, z: 43.8, label: 'สายยางในสวนสาธารณะ', msg: 'ปิดสายยางแล้ว! สายยางที่เปิดทิ้งไว้ ปล่อยน้ำไหลทิ้งได้หลายร้อยลิตรต่อชั่วโมง' },
    { id: 'house', x: 392, z: 41.6, label: 'ก๊อกหน้าบ้านริมถนน', msg: 'ปิดก๊อกหน้าบ้านแล้ว! ถ้าก๊อกปิดไม่สนิท ควรเปลี่ยนวาล์วหรือยางก๊อก' },
  ];
  // อ่างล้างมือโรงเรียน (รางยาว 3 ก๊อก โมเดล Meshy)
  const troughL = new StaticBuilder();
  troughL.rbox(4.2, 0.9, 0.8, '#eceff1', 430, 0, 16.9, 0, 0.08);
  troughL.box(3.9, 0.12, 0.6, '#b0bec5', 430, 0.86, 16.9);
  for (const dx of [-1.3, 0, 1.3]) troughL.cylR(0.05, 0.6, '#cfd8dc', 430 + dx, 1.2, 16.6, 0, 0, 0, 10);
  meshyOr('wash_trough', [{ x: 430, y: 0, z: 16.9, ry: TROUGH_RY, s: 4.2 }], troughL);
  col.addBox(427.9, -1, 16.5, 432.1, 1.1, 17.3);
  // ม้วนสายยางในสวน + ก๊อกหน้าบ้านริมถนน
  sb.rbox(0.5, 1.0, 0.4, '#8d6e63', 418.5, h(418.5, 44.4), 44.4, 0, 0.06);
  sb.add(new THREE.TorusGeometry(0.35, 0.08, 6, 16), '#43a047', 418.5, h(418.5, 44.4) + 0.6, 44.15, 0, 0, 0);
  col.addBox(418.2, -1, 44.1, 418.8, h(418.5, 44.4) + 1, 44.7);
  tapPost(HOUSE_TAP.x, HOUSE_TAP.z, HOUSE_TAP.ry);
  // ก๊อกหน้าบ้านหลังอื่น ๆ (ตกแต่ง) ข้ามบ้านที่มีก๊อกภารกิจหรือก๊อกเก็บตัวอย่างอยู่ใกล้แล้ว
  const questTaps = [...taps.map((t) => [t.x, t.z]), [397.6, 17.6], [408.6, 44.4], [450.2, 14.4]];
  for (const [x, z, ry] of homeTaps) if (!questTaps.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 5)) tapPost(x, z, ry);
  meshyOr('stone_tap', taps, tapL);
  const streams = openTaps.map((tp) => {
    const sy = h(tp.x, tp.z);
    const len = tp.id === 'school' ? 0.3 : 0.9;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, len, 6), streamMat);
    m.position.set(tp.id === 'school' ? 430 : tp.x, tp.id === 'school' ? 0.95 + len / 2 + 0.05 : sy + (tp.id === 'park' ? 0.35 : 0.42), tp.id === 'school' ? 16.6 : tp.z - (tp.id === 'park' ? -0.1 : 0.4) * (tp.id === 'house' ? -1 : 1));
    if (tp.id === 'park') { m.rotation.x = Math.PI / 2.4; m.position.z = 43.5; m.position.y = sy + 0.25; }
    if (tp.id === 'house') {
      // สายน้ำออกจากปากก๊อกของเสาก๊อกหิน (Meshy) ตกลงแท่นรองน้ำ: ปากก๊อกอยู่ห่างแกนเสา TAP_SPOUT.out ไปทาง ry
      const [px, py, pz] = tapSpout(HOUSE_TAP.x, HOUSE_TAP.z, HOUSE_TAP.ry);
      const top = py - 0.02, bot = h(px, pz) + 0.18;
      m.geometry.dispose();
      m.geometry = new THREE.CylinderGeometry(0.03, 0.045, top - bot, 6);
      m.position.set(px, (top + bot) / 2, pz);
    }
    scene.add(m);
    const pud = new THREE.Mesh(new THREE.CircleGeometry(tp.id === 'school' ? 0.01 : 0.9, 14), new THREE.MeshStandardMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.45, roughness: 0.05 }));
    pud.rotation.x = -Math.PI / 2;
    pud.position.set(tp.x, sy + 0.03, tp.z - 1.0);
    if (tp.id === 'house') {
      // แอ่งน้ำล้นจากแท่นรองน้ำ ตรงหน้าเสาก๊อก
      const [px, , pz] = tapSpout(HOUSE_TAP.x, HOUSE_TAP.z, HOUSE_TAP.ry, 0.75);
      pud.scale.setScalar(0.8);
      pud.position.set(px, h(px, pz) + 0.03, pz);
    }
    scene.add(pud);
    // อ่างล้างมือโรงเรียนเดินถึงได้ทั้งสองฝั่ง (ฝั่งอาคารเรียนและฝั่งถนน) จึงวางจุดกดไว้กลางราง
    const tapZ = tp.id === 'house' ? tp.z - 1.0 : tp.id === 'school' ? 16.9 : tp.z + 1.2;
    inter.add({
      id: `open_tap_${tp.id}`, tag: 'open_tap', pos: new THREE.Vector3(tp.x, 0, tapZ), radius: tp.id === 'school' ? 2.2 : 2.0, priority: 1,
      enabled: () => !state.flag(`tap_closed_${tp.id}`),
      label: () => `ปิดก๊อก: ${tp.label}`,
      onInteract: () => {
        state.setFlag(`tap_closed_${tp.id}`);
        ctx.ui.toast(`🚰 ${tp.msg}`, 'success');
        if (quests.isActive('q12')) bus.emit('interact', { tag: 'open_tap', id: tp.id });
      },
    });
    return { m, pud, id: tp.id };
  });

  /* ---------- โรงเรียน ---------- */
  const SC = VILLAGE.school;
  // โมเดล Meshy "Community Schoolhouse" (หน้าจั่วมีป้ายโรงเรียนและประตูหันออกถนนทาง +Z) กว้าง 11.5 m ลึก ~15 m
  // ผนังด้านหน้าอยู่แนวเดิม (z = 12.5) ขยายไปทางเหนือ อ่างล้างมือและเสาธงหน้าโรงเรียนอยู่ที่เดิม
  // ถ้าโหลดไม่ได้ ใช้อาคารแบบเดิม
  const SCHOOL_S = 11.5;
  const schoolZ = 12.5 - 0.546 * SCHOOL_S;
  void placeModels(env, 'schoolhouse', [{ x: SC.x, y: -0.05, z: schoolZ, s: SCHOOL_S }], { name: 'zoneF_school' }).then((m) => {
    if (m) { col.addBox(SC.x - 0.46 * SCHOOL_S, -1, schoolZ - 0.63 * SCHOOL_S, SC.x + 0.46 * SCHOOL_S, 7.5, schoolZ + 0.55 * SCHOOL_S); return; }
    const schoolL = legacy('zoneF_school_legacy');
    building(schoolL.b, col, { x: SC.x, z: SC.z, w: 14, d: 9, h: 4.2, wall: '#fff8e1', roof: '#f57c00', door: 's', roofType: 'gable', windowColor: '#b3e5fc' });
    void placeInstances(env, C('school'), [{ x: SC.x, y: 0, z: SC.z - 0.59, s: [1.65, 1.3, 1.29] }], { onFail: schoolL.use });
  });
  signs.push(createSign(sb, 'โรงเรียนชุมชน', 'Community School', SC.x + 4.5, 0, 14.6, 0, { w: 3.0, h: 1.1, postH: 1.0, bg: '#f57c00' }));
  sb.cyl(0.07, 6, '#cfd8dc', SC.x - 6, 0, 15.4, 10);
  col.addCyl(SC.x - 6, 15.4, 0.15, -1, 6);
  wavingFlag(ctx, SC.x - 5.93, 5.35, 15.4, '#f57c00');
  // สนามเด็กเล่นเล็ก ๆ ข้างโรงเรียน
  const pgx = 444.5, pgz = 20;
  sb.rbox(5, 0.06, 4, '#ffe0b2', pgx, h(pgx, pgz) - 0.02, pgz, 0, 0.04);
  // ชิงช้าสีแดง (โมเดล Meshy กว้าง 2.8 m)
  const swingL = new StaticBuilder();
  for (const dx of [-1.2, 1.2]) swingL.box(0.12, 2.2, 0.12, '#e53935', pgx + dx, h(pgx, pgz), pgz - 1);
  swingL.box(2.6, 0.12, 0.12, '#e53935', pgx, h(pgx, pgz) + 2.2, pgz - 1);
  for (const dx of [-0.6, 0.6]) { swingL.box(0.03, 1.4, 0.03, '#90a4ae', pgx + dx, h(pgx, pgz) + 0.8, pgz - 1); swingL.rbox(0.5, 0.06, 0.25, '#1e88e5', pgx + dx, h(pgx, pgz) + 0.75, pgz - 1, 0, 0.02); }
  meshyOr('swing_set', [{ x: pgx, y: h(pgx, pgz), z: pgz - 1, s: 2.8 }], swingL);
  col.addBox(pgx - 1.4, -1, pgz - 1.2, pgx + 1.4, h(pgx, pgz) + 2.3, pgz - 0.8);

  /* ---------- โรงพยาบาล (สัญลักษณ์ H สีฟ้า) ---------- */
  const HP = VILLAGE.hospital;
  // โมเดลโรงพยาบาล Meshy (ทางเข้าและกากบาทแดงหันไปทางถนนฝั่งเหนือ) ถ้าโหลดไม่ได้ใช้อาคาร + ป้าย H เดิม
  const HOSP_S = 12.5;
  const [hw, , hd] = modelDims('hospital', HOSP_S);
  const hospZ = HP.z + 0.4;
  void placeModels(env, 'hospital', [{ x: HP.x, y: -0.05, z: hospZ, ry: Math.PI, s: HOSP_S }], { name: 'zoneF_hospital' }).then((m) => {
    if (m) { col.addBox(HP.x - hw / 2 + 0.3, -1, hospZ - hd / 2 + 0.5, HP.x + hw / 2 - 0.3, 8, hospZ + hd / 2 - 0.3); return; }
    const hl = legacy('zoneF_hospital_legacy');
    building(hl.b, col, { x: HP.x, z: HP.z, w: 14, d: 10, h: 5, wall: '#ffffff', roof: '#0288d1', door: 'n', roofType: 'flat', windowColor: '#b2ebf2' });
    hl.use();
    const hSign = createTextSprite('H', { color: '#ffffff', bg: '#0288d1', size: 120, scale: 1.4, bold: true });
    hSign.position.set(HP.x, 6.3, HP.z - 5.2);
    scene.add(hSign);
  });
  signs.push(createSign(sb, 'โรงพยาบาลชุมชน', 'Community Hospital', HP.x - 5, 0, 43.0, 0, { w: 3.2, h: 1.1, postH: 1.0, bg: '#0288d1' }));
  // ถังสำรองน้ำของโรงพยาบาล
  sb.cylR(1.4, 3.6, '#eceff1', 443.6, 1.8, 47.5, 0, 0, 0, 16);
  sb.cylR(1.45, 0.2, '#0288d1', 443.6, 2.6, 47.5, 0, 0, 0, 16);
  col.addCyl(443.6, 47.5, 1.5, -1, 3.7);
  const HW = { x: 430.5, z: 43.2 };
  sb.rbox(1.3, 1.4, 0.6, '#cfd8dc', HW.x, 0, HW.z, 0, 0.08);
  sb.box(0.9, 0.5, 0.05, '#263238', HW.x, 0.8, HW.z - 0.32);
  sb.sphere(0.08, '#00e676', HW.x + 0.4, 1.5, HW.z - 0.2);
  col.addBox(HW.x - 0.65, -1, HW.z - 0.3, HW.x + 0.65, 1.5, HW.z + 0.3);
  inter.add({
    id: 'hospital_water', tag: 'hospital_water', pos: new THREE.Vector3(HW.x, 0, HW.z - 1.4), radius: 2.0, priority: 1,
    label: () => (quests.isActive('q12') && !state.flag('hospital_checked') ? 'ตรวจระบบน้ำของโรงพยาบาล' : 'ดูระบบน้ำของโรงพยาบาล'),
    onInteract: () => {
      ctx.ui.info('🩺 ระบบน้ำของโรงพยาบาล (จำลอง)', `<p>โรงพยาบาลต้องมีน้ำสะอาด <b>ตลอด 24 ชั่วโมง</b> ทั้งล้างมือ ทำความสะอาดและฆ่าเชื้อเครื่องมือ ห้องผ่าตัด และดูแลผู้ป่วย</p><ul><li>🛢️ ถังสำรองน้ำ: ระดับน้ำ 85% <span class="sim-tag">(จำลอง)</span> ใช้ได้แม้น้ำประปาหยุดชั่วคราว</li><li>🧪 ตรวจคลอรีนคงเหลือที่ก๊อกในอาคารทุกวัน</li><li>🧽 ล้างถังและท่อตามรอบ เพื่อไม่ให้เชื้อโรคสะสม</li></ul>${wqTable('tap')}`);
      if (quests.isActive('q12') && !state.flag('hospital_checked')) { state.setFlag('hospital_checked'); bus.emit('interact', { tag: 'hospital_water', id: 'hospital' }); }
    },
  });

  /* ---------- สวนสาธารณะ ---------- */
  const PK = VILLAGE.park;
  sb.rbox(13, 0.05, 15, '#9ccc65', PK.x, h(PK.x, PK.z) - 0.03, 49, 0, 0.04);
  for (let i = 0; i < 9; i++) { const x = PK.x - 4 + Math.sin(i * 0.9) * 2.4, z = 41 + i * 1.8; sb.rbox(1.0, 0.07, 0.8, '#d7ccc8', x, h(x, z) - 0.02, z, i * 0.5, 0.2); }
  // แปลงดอกไม้กลม: พุ่มชมพู (Pink Petal Hedge) และพุ่มไม้ Meshy บนแปลงดินเดิม
  const bedL = new StaticBuilder(), hedges: ModelPlacement[] = [], blossoms: ModelPlacement[] = [];
  for (const [x, z, c] of [[412, 52, '#f06292'], [420.5, 50, '#ffd54f'], [413, 56.5, '#ba68c8']] as [number, number, string][]) {
    sb.cylR(1.1, 0.35, '#a1887f', x, h(x, z) + 0.17, z, 0, 0, 0, 16);
    for (let k = 0; k < 7; k++) bedL.sphere(0.16, k % 2 ? c : '#66bb6a', x + Math.cos(k) * 0.6, h(x, z) + 0.45, z + Math.sin(k) * 0.6);
    // แปลงกลางใช้พุ่มไม้ Meshy (Compact Stylized Forest Bush) 2 พุ่ม แทนพุ่มดอกไม้ทรงก้อนเมฆเดิม
    if (c === '#ffd54f') for (const dz of [-0.45, 0.45]) blossoms.push({ x: x + dz * 0.4, y: h(x, z) + 0.3, z: z + dz, ry: dz * 3, s: 1.0 });
    else hedges.push({ x, y: h(x, z) + 0.33, z, ry: x * 0.7, s: 1.5 });
    col.addCyl(x, z, 1.1, -1, 0.5);
  }
  meshyOr('pink_hedge', hedges, bedL);
  meshyOr('round_bush', blossoms, new StaticBuilder());
  const benchSpots: [number, number, number][] = [[411.5, 47, Math.PI / 2]];
  // V2: แปลงผักชุมชน (รดน้ำด้วยบัวรดน้ำ ประหยัดกว่าสายยาง)
  const gardens = [{ x: 419.6, z: 54.6 }, { x: 419.6, z: 57.0 }].map((g) => ({ ...g, y: h(g.x, g.z), ry: 0 }));
  void placeInstances(env, C('community_garden'), gardens);
  for (const g of gardens) col.addBox(g.x - 1.41, -1, g.z - 0.85, g.x + 1.41, g.y + 0.6, g.z + 0.85);
  benchSpots.push([421.5, 46, -Math.PI / 2]);
  signs.push(createSign(sb, 'สวนสาธารณะชุมชน', 'ช่วยกันรักษาความสะอาด', 410.4, h(410.4, 40.4), 40.4, 0, { w: 2.8, h: 1.0, postH: 0.9, bg: '#43a047' }));

  /* ---------- บอร์ดชุมชน (Quest 12: คำแนะนำประหยัดน้ำ) ---------- */
  const BD = VILLAGE.board;
  // บอร์ดไม้แกะสลัก (โมเดล Meshy "Carved Wooden Headboard" กว้าง BOARD_W m) ติดกระดาษประกาศ 4 แผ่นบนแผ่นไม้ด้านหน้า (+z)
  // ถ้าโหลดไม่ได้ใช้บอร์ดหลังคาจั่วเดิม
  const BOARD_W = 3.2, [, BOARD_H] = modelDims('notice_board', BOARD_W);
  // กระดาษอยู่ในกรอบแผ่นไม้ (ขอบบนโค้งต่ำลงที่ด้านข้าง จึงวางแผ่นด้านข้างให้ต่ำกว่าตรงกลาง)
  const notes: [number, number, string][] = [[-0.72, 1.38, '#81d4fa'], [0.15, 1.5, '#a5d6a7'], [0.78, 1.28, '#ffcc80'], [-0.25, 1.02, '#f48fb1']];
  void placeModels(env, 'notice_board', [{ x: BD.x, y: h(BD.x, BD.z) - 0.02, z: BD.z, ry: 0, s: BOARD_W }], { name: 'zoneF_notice_board' }).then((m) => {
    const b = new StaticBuilder();
    if (m) {
      // แผ่นไม้ของโมเดลอยู่ที่ z ±0.03 x กว้าง: กระดาษแปะชิดผิวด้านหน้า
      for (const [dx, dy, c] of notes) b.box(0.5, 0.36, 0.015, c, BD.x + dx, dy, BD.z + 0.03 * BOARD_W + 0.012);
    } else {
      for (const s of [-1, 1]) b.box(0.15, 2.2, 0.15, '#6d4c41', BD.x + s * 1.4, 0, BD.z);
      b.rbox(3.2, 1.6, 0.15, '#8d6e63', BD.x, 0.9, BD.z, 0, 0.05);
      b.box(2.9, 1.3, 0.04, '#fff8e1', BD.x, 1.05, BD.z + 0.09);
      for (const [dx, dy, c] of notes) b.box(0.6, 0.45, 0.02, c, BD.x + dx, dy, BD.z + 0.12);
      b.gableRoof(3.6, 0.6, 0.4, '#5d4037', BD.x, 2.5, BD.z);
    }
    const mesh = b.build('zoneF_board_notes');
    if (mesh) env.add(mesh);
  });
  col.addBox(BD.x - 1.6, -1, BD.z - 0.2, BD.x + 1.6, Math.max(2.6, BOARD_H), BD.z + 0.2);
  inter.add({
    id: 'advice_quiz', tag: 'advice_quiz', pos: new THREE.Vector3(BD.x, 0, BD.z + 1.4), radius: 2.2, priority: 1,
    label: () => (quests.isActive('q12') && !quests.isObjectiveDone('q12', 'advice') ? 'ติดคำแนะนำประหยัดน้ำ' : 'อ่านบอร์ดชุมชน'),
    onInteract: questAction(ctx, 'advice_quiz', 'q12', 'advice', '📋 บอร์ดชุมชน', () => '<p>💧 <b>ชุมชนรักษ์น้ำ</b></p><ul><li>ปิดก๊อกระหว่างแปรงฟันและถูสบู่</li><li>ล้างรถด้วยถังน้ำแทนสายยาง</li><li>รดน้ำต้นไม้ตอนเช้าหรือเย็น</li><li>เห็นท่อรั่ว แจ้งการประปาทันที</li></ul>'),
  });

  /* ---------- ตู้น้ำดื่มชุมชน ---------- */
  const DK = VILLAGE.kioskDrink;
  const dkL = legacy('zoneF_kiosk_legacy');
  dkL.b.rbox(1.4, 2.1, 1.0, '#29b6f6', DK.x, 0, DK.z, 0, 0.12);
  dkL.b.box(1.0, 0.6, 0.05, '#e1f5fe', DK.x, 1.2, DK.z + 0.52);
  dkL.b.box(0.3, 0.2, 0.1, '#263238', DK.x, 0.65, DK.z + 0.52);
  dkL.b.rbox(1.6, 0.15, 1.2, '#0277bd', DK.x, 2.1, DK.z, 0, 0.05);
  // จุดบริการน้ำ 3 ก๊อกมีหลังคา (โมเดล Meshy กว้าง 3.6 m สูง ~2.6 m)
  // ถ้าโหลดไม่ได้ใช้ GLB เดิม แล้วจึงใช้กล่องเดิม
  const TAP_ST_S = 3.6;
  const dkG = new THREE.Group();
  dkG.name = 'zoneF_tap_station';
  env.add(dkG);
  void placeModels(dkG, 'tap_station', [{ x: DK.x, y: 0, z: DK.z - 0.1, s: TAP_ST_S }]).then((m) => {
    if (m) { col.addBox(DK.x - TAP_ST_S / 2, -1, DK.z - 0.1 - 0.7, DK.x + TAP_ST_S / 2, 2.6, DK.z - 0.1 + 0.7); return; }
    void placeInstances(env, C('drinking_water_station'), [{ x: DK.x, y: 0, z: DK.z - 0.1 }], { onFail: dkL.use });
  });
  col.addBox(DK.x - 1.1, -1, DK.z - 0.85, DK.x + 1.1, 2.3, DK.z + 0.6);
  inter.add({
    id: 'drink_kiosk', tag: 'drink_kiosk', pos: new THREE.Vector3(DK.x, 0, DK.z + 1.4), radius: 2.0, priority: 1,
    label: () => 'ดูตู้น้ำดื่มชุมชน',
    onInteract: () => ctx.ui.info('🥤 ตู้น้ำดื่มชุมชน (จำลอง)', '<p>ตู้น้ำดื่มรับน้ำประปามากรองเพิ่มอีกชั้น ก่อนจ่ายให้คนในชุมชน</p><ul><li>ไส้กรองต้อง <b>เปลี่ยนตามกำหนด</b> ถ้าใช้นานเกินไป ไส้กรองที่อุดตันอาจกลายเป็นแหล่งสะสมเชื้อโรค</li><li>หัวจ่ายน้ำต้องสะอาด ไม่ให้ภาชนะของผู้ใช้สัมผัสหัวจ่าย</li><li>ดูป้ายวันเปลี่ยนไส้กรองและวันทำความสะอาดก่อนใช้ทุกครั้ง</li></ul><p class="sim-tag">ข้อมูลแบบย่อเพื่อการเรียนรู้</p>'),
  });

  /* ---------- จุดน้ำรั่วที่ซ่อนอยู่ (ภารกิจย่อย Save Every Drop) ---------- */
  // ท่อรั่วใช้โมเดล Meshy "Leaking Pipe" (ท่อโค้งมีรอยแตก น้ำพุ่งลงแอ่ง) กว้าง 1.7 m รอยแตกหันออกทาง +Z ของไฟล์
  // แจ้งซ่อมแล้ว: มีกรวยจราจรสีส้มวางข้างท่อ ถ้าโหลดโมเดลไม่ได้ใช้ท่อเล็ก + แอ่งน้ำแบบเดิม
  const leakSpots: [number, number, number][] = [[403.4, 16.2, 0], [440.9, 7.5, Math.PI / 2], [436, 56.4, 0]];
  const LEAK_S = 1.7;
  const [lkW, , lkD] = modelDims('leaking_pipe', LEAK_S);
  const dripMat = new THREE.MeshStandardMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.55, roughness: 0.05 });
  const leakL = new StaticBuilder();
  const coneMat = new THREE.MeshStandardMaterial({ color: '#ff6f00', roughness: 0.6 });
  const coneGeo = new THREE.ConeGeometry(0.2, 0.55, 12);
  const drips = leakSpots.map(([x, z, ry], i) => {
    const y = h(x, z);
    leakL.pipe(0.06, 0.8, '#b0bec5', x, y + 0.5, z, i === 1 ? 'z' : 'x');
    // ขาท่อทั้งสองข้างกันเดินทะลุ (ช่วงกลางเดินเข้าไปดูรอยแตกได้)
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const k of [-1, 1]) {
      const lx = x + c * k * (lkW / 2 - 0.15), lz = z - sn * k * (lkW / 2 - 0.15);
      col.addBox(lx - 0.18, y - 1, lz - 0.18, lx + 0.18, y + LEAK_S * 0.46, lz + 0.18);
    }
    const pud = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14), dripMat.clone());
    pud.rotation.x = -Math.PI / 2;
    pud.position.set(x, y + 0.03, z);
    pud.visible = false;
    scene.add(pud);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), dripMat);
    drop.position.set(x, y + 0.45, z);
    drop.visible = false;
    scene.add(drop);
    // กรวยจราจร (แสดงหลังแจ้งซ่อม) วางมุมหน้าท่อ
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(x + c * (lkW / 2 + 0.25) + sn * lkD * 0.3, y + 0.275, z - sn * (lkW / 2 + 0.25) + c * lkD * 0.3);
    cone.castShadow = true;
    cone.visible = false;
    scene.add(cone);
    inter.add({
      id: `leak_spot_${i}`, tag: 'leak_spot', pos: new THREE.Vector3(x, 0, z), radius: 1.8, priority: 1,
      enabled: () => !state.flag(`leak_spot_${i}`),
      label: () => 'ตรวจท่อน้ำรั่วตรงนี้',
      onInteract: () => {
        if (!quests.isActive('side_drop_save')) { ctx.ui.info('💧 ท่อน้ำรั่ว', '<p>มีน้ำพุ่งออกจากรอยแตกของท่อ ถ้าเห็นแบบนี้ควรแจ้งซ่อม</p>'); return; }
        state.setFlag(`leak_spot_${i}`);
        bus.emit('interact', { tag: 'leak_spot', id: String(i) });
        ctx.ui.toast(`🔧 แจ้งซ่อมจุดน้ำรั่วแล้ว ${leakSpots.filter((_, k) => state.flag(`leak_spot_${k}`)).length}/3`, 'success');
      },
    });
    return { pud, drop, cone, y, i };
  });
  let leakModel = false;
  void placeModels(env, 'leaking_pipe', leakSpots.map(([x, z, ry]) => ({ x, y: h(x, z) - 0.02, z, ry, s: LEAK_S })), { name: 'zoneF_leaking_pipes' }).then((m) => {
    if (m) { leakModel = true; return; }
    const mesh = leakL.build('zoneF_leak_legacy');
    if (mesh) env.add(mesh);
    for (const d of drips) { d.pud.visible = true; d.drop.visible = true; }
  });

  /* ---------- ชาวบ้านที่ต้องการคำแนะนำ (ภารกิจย่อย Water Conservation) ---------- */
  // รถที่กำลังล้างด้วยสายยาง
  const cy = h(385, 40.4);
  // V8: รถเก๋งสีฟ้า (โมเดล Meshy ยาว 3.8 m) ถ้าโหลดไม่ได้ใช้รถทรงกล่องเดิม
  const carL = legacy('zoneF_car_legacy');
  carL.b.rbox(3.6, 0.9, 1.8, '#ef5350', 384.6, cy + 0.35, 40.6, 0, 0.3);
  carL.b.rbox(2.0, 0.7, 1.6, '#e0e0e0', 384.4, cy + 1.2, 40.6, 0, 0.25);
  for (const [dx, dz] of [[-1.1, -0.9], [-1.1, 0.9], [1.1, -0.9], [1.1, 0.9]]) carL.b.cylR(0.34, 0.25, '#263238', 384.6 + dx, cy + 0.34, 40.6 + dz, Math.PI / 2, 0, 0, 16);
  void placeModels(env, 'car', [{ x: 384.6, y: cy, z: 40.6, ry: 0, s: 3.8 }], { name: 'zoneF_car' }).then((m) => { if (!m) carL.use(); });
  col.addBox(382.7, -1, 39.6, 386.5, cy + 2, 41.6);
  // ถังน้ำล้น (ลูกลอยเสีย)
  const OV = { x: 442, z: 15.2 };
  const ovL = legacy('zoneF_overflow_tank_legacy');
  ovL.b.cylR(0.6, 1.2, '#1e88e5', OV.x, h(OV.x, OV.z) + 0.6, OV.z, 0, 0, 0, 16);
  void placeModels(env, 'water_tank', [{ x: OV.x, y: h(OV.x, OV.z) - 0.02, z: OV.z, ry: -0.7, s: 1.22 }]).then((m) => { if (!m) ovL.use(); });
  col.addCyl(OV.x, OV.z, 0.65, -1, 1.4);
  const overflow = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 1.32, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#81d4fa', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  overflow.position.set(OV.x, h(OV.x, OV.z) + 0.68, OV.z);
  scene.add(overflow);
  // สปริงเกอร์รดน้ำตอนเที่ยง
  const SPK = { x: 424, z: 56.8 };
  sb.cylR(0.08, 0.5, '#455a64', SPK.x, h(SPK.x, SPK.z) + 0.25, SPK.z, 0, 0, 0, 10);
  const sprinkler = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.8, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#b3e5fc', transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  sprinkler.position.set(SPK.x, h(SPK.x, SPK.z) + 0.75, SPK.z);
  sprinkler.rotation.x = Math.PI;
  scene.add(sprinkler);
  const conserve: { id: string; x: number; z: number; title: string; html: string; q: AskDef; obj: THREE.Object3D | null }[] = [
    { id: 'car', x: 388, z: 40.6, obj: null, title: '🚗 ลุงศักดิ์กำลังล้างรถ', html: 'ลุงศักดิ์เปิดสายยางฉีดล้างรถทิ้งไว้ตลอด ระหว่างถูแชมพูน้ำก็ยังไหลอยู่', q: { text: 'ควรแนะนำลุงศักดิ์อย่างไร?', options: ['ล้างรถทุกวันจะได้สะอาด', 'ใช้ถังน้ำกับฟองน้ำ แล้วใช้สายยางที่มีหัวฉีดเปิด-ปิดเฉพาะตอนล้างน้ำสุดท้าย', 'เปิดน้ำให้แรงขึ้นจะเสร็จเร็ว'], correct: 1, explain: 'ใช้ถังน้ำล้างรถประหยัดน้ำได้มากกว่าเปิดสายยางทิ้งไว้หลายเท่า', wrong: 'ลองคิดถึงวิธีที่น้ำไม่ไหลทิ้งระหว่างถูทำความสะอาด' } },
    { id: 'sprinkler', x: SPK.x, z: SPK.z - 2.6, obj: sprinkler, title: '🌱 ป้าน้อยรดน้ำต้นไม้ตอนเที่ยง', html: 'ป้าน้อยเปิดสปริงเกอร์รดสนามตอนเที่ยงวันที่แดดร้อนจัด', q: { text: 'รดน้ำต้นไม้ช่วงไหนดีที่สุด?', options: ['ตอนเที่ยง แดดแรงดี', 'ตอนเช้าหรือเย็น', 'ตอนไหนก็ได้ เปิดทิ้งไว้ทั้งวัน'], correct: 1, explain: 'ตอนเช้าหรือเย็นน้ำระเหยน้อยกว่า ต้นไม้ได้น้ำเต็มที่ ใช้น้ำน้อยลง', wrong: 'ตอนแดดร้อนจัด น้ำจะระเหยไปก่อนที่ต้นไม้จะได้ใช้' } },
    { id: 'tank', x: OV.x, z: OV.z + 1.4, obj: overflow, title: '🛢️ ถังน้ำล้นไม่หยุด', html: 'ถังน้ำข้างบ้านมีน้ำล้นออกมาตลอดเวลา เจ้าของบ้านไม่รู้ว่าเกิดอะไรขึ้น', q: { text: 'น่าจะเกิดจากอะไร และควรทำอย่างไร?', options: ['ลูกลอยเสีย ควรเปลี่ยนลูกลอยเพื่อให้ตัดน้ำเมื่อถังเต็ม', 'ถังเล็กไป ต้องซื้อถังใหม่ใบใหญ่', 'ปล่อยไว้ น้ำล้นไม่เป็นไร'], correct: 0, explain: 'ลูกลอยทำหน้าที่ตัดน้ำเมื่อถังเต็ม ถ้าเสีย น้ำจะล้นทิ้งตลอดวัน', wrong: 'ปกติถังน้ำจะหยุดรับน้ำเองเมื่อเต็ม ลองคิดว่าอุปกรณ์ไหนทำหน้าที่นั้น' } },
  ];
  for (const c of conserve) {
    inter.add({
      id: `conserve_${c.id}`, tag: 'conserve_help', pos: new THREE.Vector3(c.x, 0, c.z), radius: 1.8, priority: 1,
      enabled: () => !state.flag(`conserve_${c.id}`),
      label: () => 'ช่วยแนะนำวิธีประหยัดน้ำ',
      onInteract: () => {
        if (!quests.isActive('side_conserve')) { ctx.ui.info(c.title, `<p>${c.html}</p>`); return; }
        ctx.ui.ask(c.title, c.html, c.q, () => {
          state.setFlag(`conserve_${c.id}`);
          bus.emit('interact', { tag: 'conserve_help', id: c.id });
        });
      },
    });
  }

  /* ---------- Water Quality Explorer: บอร์ดแผนที่คุณภาพน้ำกลางลาน + ก๊อกเก็บตัวอย่าง 3 บ้าน ---------- */
  installWaterQualityZoneF(ctx);

  /* ---------- NPC ---------- */
  for (const id of ['somsri', 'kru_dao', 'nurse_jan', 'nong_mew', 'lung_sak', 'pa_noi']) ctx.npcs.spawn(id);

  /* ---------- ป้ายและตกแต่ง ---------- */
  signs.push(createSign(sb, 'Zone F: ชุมชนผู้ใช้น้ำ', 'Customer Village', ZONE_F_FENCE_X + 6, h(ZONE_F_FENCE_X + 6, 38.5), 38.5, -0.2, { bg: '#ef6c00', w: 3.8 }));
  streetLamps(scene, col, [[384, 24.6], [404, 24.6], [426, 24.6], [446, 24.6], [398, 39.6], [426, 39.6], [446, 39.6]], h, 'zoneF_lamps');
  benchSpots.push([414, 19.0, 0], [418.5, 26.2, Math.PI]);
  // ม้านั่งไม้ (โมเดล Meshy) ถ้าโหลดไม่ได้ใช้ม้านั่งเดิม
  parkBenches(env, col, benchSpots.map(([x, z, ry]) => ({ x, y: h(x, z), z, ry })), 'zoneF_benches');
  // หอนาฬิกา/เสาธงกลางลาน
  sb.cyl(0.07, 6, '#cfd8dc', SQ.x - 6, 0, 18.6, 10);
  col.addCyl(SQ.x - 6, 18.6, 0.15, -1, 6);
  wavingFlag(ctx, SQ.x - 5.93, 5.35, 18.6, '#ef6c00');
  // สะพานปลายถนน (ขอบโลก) ป้ายสิ้นสุดเส้นทาง
  signs.push(createSign(sb, '🏁 สิ้นสุดเส้นทางของน้ำ', 'จากแหล่งน้ำ ➜ ถึงก๊อกบ้าน', WORLD_BOUNDS.maxX - 3, 0, 26.6, 0, { w: 3.6, h: 1.2, bg: '#1565c0' }));


  /* ---------- V7: โมเดล Meshy เพิ่มเติมในหมู่บ้าน ---------- */
  // ถังน้ำข้างบ้าน (บนแท่นปูนเตี้ย)
  const sideTanks: [number, number, number][] = [[413.2, 6.0, 0.3], [387.0, 50.6, -0.5], [400.2, 52.6, 1.1]];
  for (const [x, z] of sideTanks) {
    sb.rbox(1.5, 0.16, 1.5, '#bdbdbd', x, h(x, z) - 0.04, z, 0, 0.04);
    col.addCyl(x, z, 0.66, -1, h(x, z) + 1.5);
  }
  void placeModels(env, 'water_tank', sideTanks.map(([x, z, ry]) => ({ x, y: h(x, z) + 0.11, z, ry, s: 1.2 })), { name: 'zoneF_side_tanks' });

  // อาคารอพาร์ตเมนต์ 1 หลังที่ชายหมู่บ้านฝั่งเหนือ (หันหน้าเข้าหมู่บ้าน)
  const APT_S = 6.5;
  const [aw, , ad] = modelDims('apartment', APT_S);
  const apts: [number, number][] = [[402, -8.5]];
  const aptPlace = apts.map(([x, z]) => {
    const y = Math.min(h(x - aw / 2, z - ad / 2), h(x + aw / 2, z - ad / 2), h(x - aw / 2, z + ad / 2), h(x + aw / 2, z + ad / 2), h(x, z)) - 0.1;
    col.addBox(x - aw / 2 + 0.15, -1, z - ad / 2 + 0.15, x + aw / 2 - 0.15, y + 12.5, z + ad / 2 - 0.15);
    KEEP_CLEAR.push({ x0: x - aw / 2 - 2.5, x1: x + aw / 2 + 2.5, z0: z - ad / 2 - 2.5, z1: z + ad / 2 + 3.5 });
    return { x, y, z, ry: 0, s: APT_S };
  });
  void placeModels(env, 'apartment', aptPlace, { name: 'zoneF_apartments' });

  // สถานีสูบจ่ายน้ำระหว่างทาง (โรงสูบหลังคาเปิด: เพิ่มแรงดัน + เติมคลอรีนให้ชุมชนปลายสาย) + แผงโซลาร์เซลล์ ทางใต้ของโรงพยาบาล
  const PS = { x: 440, z: 66, s: 9 };
  const [pw, , pd] = modelDims('pump_pavilion', PS.s);
  const psy = Math.min(h(PS.x - pw / 2, PS.z - pd / 2), h(PS.x + pw / 2, PS.z - pd / 2), h(PS.x - pw / 2, PS.z + pd / 2), h(PS.x + pw / 2, PS.z + pd / 2)) - 0.05;
  void placeModels(env, 'pump_pavilion', [{ x: PS.x, y: psy, z: PS.z, ry: 0, s: PS.s }], { name: 'zoneF_pump_station' });
  // เครื่องสูบและท่อใต้หลังคา (เดินรอบได้ ไม่เดินทะลุเครื่อง) + เสาหลังคา 4 มุม
  col.addBox(PS.x - pw * 0.4, -1, PS.z - pd * 0.3, PS.x + pw * 0.4, psy + 2.2, PS.z + pd * 0.3);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) col.addCyl(PS.x + sx * pw * 0.44, PS.z + sz * pd * 0.44, 0.25, -1, psy + 4.5);
  KEEP_CLEAR.push({ x0: PS.x - pw / 2 - 3, x1: PS.x + pw / 2 + 3, z0: PS.z - pd / 2 - 3, z1: PS.z + pd / 2 + 3 });
  const solarRow: [number, number][] = [[427.2, 63], [429.6, 63], [432, 63]];
  void placeModels(env, 'solar_panel', solarRow.map(([x, z]) => ({ x, y: h(x, z), z, ry: Math.PI, s: 2.2 })), { name: 'zoneF_solar' });
  col.addBox(426, -1, 62.6, 433.2, h(429.6, 63) + 1.2, 63.5);
  KEEP_CLEAR.push({ x0: 424, x1: 435, z0: 60, z1: 66 });
  signs.push(createSign(sb, 'สถานีสูบจ่ายน้ำระหว่างทาง', 'เพิ่มแรงดันน้ำ · เติมคลอรีน', PS.x - pw / 2 - 1.2, h(PS.x - pw / 2 - 1.2, PS.z - pd / 2 - 1), PS.z - pd / 2 - 1, 0.3, { w: 3.4, h: 1.1, postH: 0.9, bg: '#1565c0' }));
  inter.add({
    id: 'village_booster', tag: 'village_booster', pos: new THREE.Vector3(PS.x, 0, PS.z - pd / 2 - 1.2), radius: 2.4, priority: 1,
    label: () => 'ดูสถานีสูบจ่ายน้ำระหว่างทาง',
    onInteract: () => ctx.ui.info('⚙️ สถานีสูบจ่ายน้ำระหว่างทาง (จำลอง)', '<p>ชุมชนนี้อยู่ <b>ปลายสาย</b> ห่างจากโรงงานผลิตน้ำมาก ระหว่างทางน้ำในท่อจะมี <b>แรงดันลดลง</b> และ <b>คลอรีนคงเหลือ</b> ก็ค่อย ๆ ลดลงด้วย สถานีสูบจ่ายน้ำระหว่างทางจึงช่วยสองอย่าง</p><ul><li>💪 <b>เพิ่มแรงดันน้ำ</b> ด้วยเครื่องสูบ (booster pump) ให้น้ำไหลแรงพอถึงบ้านที่อยู่ไกลหรือบนที่สูง</li><li>🧪 <b>เติมคลอรีน</b> ให้คลอรีนคงเหลือได้ตามเกณฑ์ น้ำจึงยังสะอาดปลอดภัยจนถึงก๊อกบ้านปลายสาย</li><li>☀️ แผงโซลาร์เซลล์ช่วยจ่ายไฟให้เครื่องสูบตอนกลางวัน ลดค่าไฟ</li><li>🔧 ช่างต้องตรวจเครื่องสูบ เครื่องเติมคลอรีน และเกจวัดแรงดันเป็นประจำ</li></ul><p class="sim-tag">ข้อมูลแบบย่อเพื่อการเรียนรู้</p>'),
  });


  /* ---------- V8: โมเดล Meshy ชุดที่ 8 ---------- */
  // โรงรถข้างบ้านญี่ปุ่น (ประตูหันไปทางลานล้างรถ)
  const GR = { x: 383.6, z: 49.2, s: 4.4 };
  const [gw, gh, gd] = modelDims('garage', GR.s);
  void placeModels(env, 'garage', [{ x: GR.x, y: h(GR.x, GR.z) - 0.03, z: GR.z, ry: Math.PI, s: GR.s }], { name: 'zoneF_garage' });
  col.addBox(GR.x - gw / 2 + 0.1, -1, GR.z - gd / 2 + 0.1, GR.x + gw / 2 - 0.1, h(GR.x, GR.z) + gh, GR.z + gd / 2 - 0.1);

  // แมวส้มนั่งหน้าบ้านอิฐ และแมวลายเทาในลานชุมชน (นิ่ง)
  void placeModels(env, 'cat_orange', [{ x: 411.2, y: h(411.2, 12.6), z: 12.6, ry: 0.3, s: 0.3 }], { name: 'zoneF_cat_orange' });
  void placeModels(env, 'cat_gray', [{ x: 416.4, y: h(416.4, 20.2), z: 20.2, ry: 2.6, s: 0.3 }], { name: 'zoneF_cat_gray' });

  // ทางใต้ของหมู่บ้าน: สถานีตำรวจชุมชน และสำนักงานประปาสาขา (หันหน้าเข้าหมู่บ้าน)
  const southBuildings: { n: MeshyModelName; x: number; z: number; s: number; title: string; sub: string; bg: string }[] = [
    { n: 'police', x: 390, z: 66.5, s: 14, title: 'สถานีตำรวจชุมชน', sub: 'Community Police Station', bg: '#1a237e' },
    { n: 'city_building', x: 408, z: 66, s: 9, title: 'สำนักงานประปาสาขา', sub: 'ชำระค่าน้ำ · แจ้งท่อแตก (จำลอง)', bg: '#0277bd' },
  ];
  for (const b of southBuildings) {
    const [bw, bh, bd] = modelDims(b.n, b.s);
    // ฐานอาคารวางที่ระดับพื้นสูงสุดใต้ตัวอาคาร ไม่ให้ชั้นล่างจมดินเมื่อพื้นเอียง
    const by = Math.max(h(b.x - bw / 2, b.z - bd / 2), h(b.x + bw / 2, b.z - bd / 2), h(b.x - bw / 2, b.z + bd / 2), h(b.x + bw / 2, b.z + bd / 2), h(b.x, b.z)) - 0.02;
    void placeModels(env, b.n, [{ x: b.x, y: by, z: b.z, ry: Math.PI, s: b.s }], { name: `zoneF_${b.n}` });
    // สถานีตำรวจมีลานจอดรถด้านหน้า: collider เฉพาะตัวอาคาร
    const inset = b.n === 'police' ? [0.12, 0.22] : [0.03, 0.03];
    col.addBox(b.x - bw / 2 + bw * inset[0], -1, b.z - bd / 2 + bd * inset[1], b.x + bw / 2 - bw * inset[0], by + bh, b.z + bd / 2 - 0.2);
    KEEP_CLEAR.push({ x0: b.x - bw / 2 - 2.5, x1: b.x + bw / 2 + 2.5, z0: b.z - bd / 2 - 3.5, z1: b.z + bd / 2 + 2.5 });
    const sx = b.x + bw / 2 - 0.6, sz = b.z - bd / 2 - 1.6;
    signs.push(createSign(sb, b.title, b.sub, sx, h(sx, sz), sz, 0, { w: 3.0, h: 1.0, postH: 0.9, bg: b.bg }));
  }
  inter.add({
    id: 'mwa_branch', tag: 'mwa_branch', pos: new THREE.Vector3(408, 0, 66 - modelDims('city_building', 9)[2] / 2 - 1.2), radius: 2.4, priority: 1,
    label: () => 'ดูสำนักงานประปาสาขา',
    onInteract: () => ctx.ui.info('🏢 สำนักงานประปาสาขา (จำลอง)', '<p>สำนักงานสาขาดูแลผู้ใช้น้ำในพื้นที่ เช่น ขอติดตั้งมาตรวัดน้ำใหม่ ชำระค่าน้ำ และรับแจ้งปัญหา</p><ul><li>🚨 เห็นท่อแตกหรือน้ำรั่วบนถนน แจ้งการประปาได้ทันที</li><li>📟 มาตรวัดน้ำหน้าบ้านช่วยให้รู้ว่าใช้น้ำไปเท่าไร ถ้าปิดก๊อกหมดแล้วตัวเลขยังเดิน อาจมีท่อรั่วในบ้าน</li></ul><p class="sim-tag">ข้อมูลแบบย่อเพื่อการเรียนรู้</p>'),
  });

  // กิมมิค: เสือซ่อนตัวอยู่ลึกในป่าฝั่งเหนือ (นิ่ง สูง ~1 m)
  const TG = { x: 418, z: -40 };
  void placeModels(env, 'tiger', [{ x: TG.x, y: h(TG.x, TG.z) - 0.03, z: TG.z, ry: 2.4, s: 0.42 }], { name: 'zoneF_tiger' });
  col.addCyl(TG.x, TG.z, 0.9, -1, h(TG.x, TG.z) + 1);
  KEEP_CLEAR.push({ x0: TG.x - 3, x1: TG.x + 3, z0: TG.z - 3, z1: TG.z + 3 });

  // หอสังเกตการณ์ไม้ชายป่าฝั่งเหนือ
  const WT = { x: 444, z: -14, s: 4.4 };
  const [tw, , td] = modelDims('watchtower', WT.s);
  void placeModels(env, 'watchtower', [{ x: WT.x, y: h(WT.x, WT.z) - 0.1, z: WT.z, ry: Math.PI, s: WT.s }], { name: 'zoneF_watchtower' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) col.addCyl(WT.x + sx * tw * 0.3, WT.z + sz * td * 0.35, 0.25, -1, h(WT.x, WT.z) + 4);
  KEEP_CLEAR.push({ x0: WT.x - tw / 2 - 2, x1: WT.x + tw / 2 + 2, z0: WT.z - td / 2 - 2, z1: WT.z + td / 2 + 2 });

  // แมวเดินเล่นหน้าบ้านป้าสมศรี และไก่ 4 ตัวคุ้ยหาอาหารระหว่างบ้านฝั่งใต้ (ไม่มี collider)
  // ความสูงพื้นคำนวณตอนสร้างโซนเท่านั้น (terrainHeight ใช้พิกัดของโซนที่กำลังสร้าง) พื้นหมู่บ้านเรียบ จึงใช้ค่าเดียวต่อพื้นที่
  const pets: { o: THREE.Object3D; fwd: 'x' | 'z'; tilt?: number; y: number; x: number; z: number; tx: number; tz: number; speed: number; wait: number; peck: number; area: { x: number; z: number; r: number } | { a: [number, number]; b: [number, number] } }[] = [];
  const petRng = (() => { let t = 0x2f6e2b1; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; })();
  const catPath = { a: [393.4, 14.8] as [number, number], b: [398.8, 15.2] as [number, number] };
  const catY = Math.max(h(...catPath.a), h(...catPath.b));
  void createModel('cat', 0.62).then((o) => {
    if (!o) return;
    o.position.set(catPath.a[0], catY, catPath.a[1]);
    env.add(o);
    pets.push({ o, fwd: 'x', y: catY, x: catPath.a[0], z: catPath.a[1], tx: catPath.b[0], tz: catPath.b[1], speed: 0.32, wait: 0, peck: 0, area: catPath });
  });
  const yard = { x: 398.8, z: 42.4, r: 2.1 };
  const yardY = h(yard.x, yard.z);
  (['hen_white', 'hen_gold', 'hen_white', 'hen_gold'] as const).forEach((n, i) => {
    void createModel(n, n === 'hen_white' ? 0.19 : 0.2).then((o) => {
      if (!o) return;
      const a = i * 1.7, x = yard.x + Math.cos(a) * 1.2, z = yard.z + Math.sin(a) * 1.2;
      o.position.set(x, yardY, z);
      o.rotation.y = a;
      env.add(o);
      pets.push({ o, fwd: 'z', y: yardY, x, z, tx: x, tz: z, speed: 0.45, wait: petRng() * 2, peck: 0, area: yard });
    });
  });
  // กวาง 2 ตัวชายป่าฝั่งเหนือ และแกะ 3 ตัวในทุ่งหลังอพาร์ตเมนต์ (เดินช้า หยุดก้มกินหญ้า)
  const grazers: { n: MeshyModelName; s: number; area: { x: number; z: number; r: number }; speed: number }[] = [
    { n: 'deer', s: 0.76, area: { x: 432, z: -18, r: 4 }, speed: 0.6 },
    { n: 'deer', s: 0.7, area: { x: 432, z: -18, r: 4 }, speed: 0.6 },
    { n: 'sheep', s: 0.42, area: { x: 390, z: -20, r: 3.5 }, speed: 0.35 },
    { n: 'sheep', s: 0.4, area: { x: 390, z: -20, r: 3.5 }, speed: 0.35 },
    { n: 'sheep', s: 0.44, area: { x: 390, z: -20, r: 3.5 }, speed: 0.35 },
  ];
  grazers.forEach((gz, i) => {
    const y = h(gz.area.x, gz.area.z);
    void createModel(gz.n, gz.s).then((o) => {
      if (!o) return;
      const a = i * 2.1, x = gz.area.x + Math.cos(a) * gz.area.r * 0.5, z = gz.area.z + Math.sin(a) * gz.area.r * 0.5;
      o.position.set(x, y, z);
      o.rotation.y = a;
      env.add(o);
      pets.push({ o, fwd: 'z', tilt: 0.08, y, x, z, tx: x, tz: z, speed: gz.speed, wait: 1 + petRng() * 3, peck: 0, area: gz.area });
    });
  });
  ctx.animators.push((dt, t) => {
    for (const p of pets) {
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
      if (p.wait > 0) {
        p.wait -= dt;
        // ไก่ก้มจิกพื้นระหว่างหยุด แมวนั่งพัก (หายใจเบา ๆ)
        const inner = p.fwd === 'z' ? p.o.children[0] : null;
        if (inner) inner.rotation.x = p.peck > 0 ? Math.max(0, Math.sin(t * (p.tilt ? 2 : 9) + p.x)) * (p.tilt ?? 0.55) : 0;
        if (p.fwd === 'x') p.o.scale.y = 1 + Math.sin(t * 2.4) * 0.012;
        if (p.wait <= 0) {
          // เป้าหมายใหม่
          if ('r' in p.area) { const a = petRng() * Math.PI * 2, r = Math.sqrt(petRng()) * p.area.r; p.tx = p.area.x + Math.cos(a) * r; p.tz = p.area.z + Math.sin(a) * r; }
          else { const to = Math.hypot(p.x - p.area.a[0], p.z - p.area.a[1]) < 0.3 ? p.area.b : p.area.a; p.tx = to[0]; p.tz = to[1]; }
          p.peck = 0;
        }
        continue;
      }
      if (d < 0.05) {
        p.wait = p.fwd === 'z' ? 1.2 + petRng() * 2.5 : 3 + petRng() * 4;
        p.peck = p.fwd === 'z' && petRng() < 0.7 ? 1 : 0;
        continue;
      }
      const step = Math.min(d, p.speed * dt);
      p.x += (dx / d) * step; p.z += (dz / d) * step;
      const want = p.fwd === 'z' ? Math.atan2(dx, dz) : Math.atan2(dz, -dx);
      let dr = want - p.o.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      p.o.rotation.y += dr * Math.min(1, dt * 6);
      // เดินเด้งเล็กน้อย
      p.o.position.set(p.x, p.y + Math.abs(Math.sin(t * (p.fwd === 'z' ? 14 : 8))) * (p.fwd === 'z' ? 0.02 : 0.012), p.z);
      if (p.fwd === 'z') p.o.children[0].rotation.x = 0;
    }
  });

  KEEP_CLEAR.push(
    { x0: 380, x1: 452, z0: 2, z1: 28 }, { x0: 380, x1: 452, z0: 37, z1: 58 },
  );
  const d = preset.treeDensity;
  decorateRoadside(ctx, sb, ZONE_F_FENCE_X + 2, 448, 106, [
    { x0: ZONE_F_FENCE_X - 2, x1: ZONE_F_FENCE_X + 8, z0: ZONE_F_GATE.z0 - 4, z1: ZONE_F_GATE.z1 + 4 },
    { x0: 380, x1: 452, z0: 24, z1: 27.6 }, { x0: 380, x1: 452, z0: 36.4, z1: 40 },
  ], d);
  const areas: Rect[] = [
    { x0: 380, x1: 452, z0: -56, z1: 1 }, { x0: 380, x1: 452, z0: 59, z1: 72 },
  ];
  const trees = areas.flatMap((a, i) => scatterTrees(col, 131 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 80 * d), 0.3, 0.3));
  scene.add(meshyForest(trees));
  const grass = areas.flatMap((a, i) => scatterSimple(141 + i, a, Math.round(((a.x1 - a.x0) * (a.z1 - a.z0)) / 12 * preset.grass)));
  scene.add(createGrass(grass.map((g) => ({ x: g.x, y: g.y, z: g.z, flower: g.r < 0.4 }))));
  createBirds(ctx, 415, 10, Math.round(7 * Math.max(0.5, d)), 17);
  createButterflies(ctx, [[414, 50], [420, 55], [398, 18], [446, 50]], 19);

  /* ---------- Animation ---------- */
  ctx.animators.push((dt, t) => {
    for (const s of streams) {
      const on = !state.flag(`tap_closed_${s.id}`);
      s.m.visible = on;
      s.pud.visible = on;
      if (on) s.m.scale.x = s.m.scale.z = 1 + Math.sin(t * 20 + s.id.length) * 0.15;
    }
    for (const dr of drips) {
      const off = state.flag(`leak_spot_${dr.i}`);
      dr.cone.visible = off;
      if (leakModel) continue;
      dr.drop.visible = !off;
      dr.pud.material.opacity = off ? 0.2 : 0.55;
      if (!off) { const u = (t * 1.3 + dr.i * 0.37) % 1; dr.drop.position.y = dr.y + 0.45 - u * u * 0.42; }
    }
    overflow.visible = !state.flag('conserve_tank');
    sprinkler.visible = !state.flag('conserve_sprinkler');
    sprinkler.rotation.y += dt * 2;
    placeLid();
  });

  const mesh = sb.build('zoneF_static');
  if (mesh) scene.add(mesh);
  signs.forEach((s) => scene.add(s));
  signColliders(col, signs);
}
