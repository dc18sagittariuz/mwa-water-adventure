import * as THREE from 'three';
import { placeInstances, placeAnimated, type AnimatedModel, type Placement } from '../assets/GLBAssets';
import { terrainHeight } from '../world/Terrain';
import type { StaticBuilder } from '../world/StaticBuilder';
import type { ZoneContext, MinigameId } from './ZoneContext';
import { KEEP_CLEAR } from './common';
import { glbSign } from './zoneAEnv';
import { wqTable } from './ZoneA';
import { buildClarifier } from './zoneCClarifier';
import { parkBenches } from './buildings';
import { drawFilterCutaway, filterCutawayFigure } from '../ui/filterCutaway';
import { anisoLevel } from '../world/detail';

/**
 * Zone C V2: ลานจำลองกระบวนการผลิตน้ำ (Treatment Process Gallery)
 *
 * ทางเดินโค้งด้านเหนือถนนหลัก เรียงสถานีตามลำดับกระบวนการ ใช้โมเดลจาก MWA 3D Asset Pack V2
 * 1 เติมสารสร้างตะกอน → 2 ถังตกตะกอนกลม (กวนเร็ว + กวนช้า + ตกตะกอนในถังเดียว แบบ กปน.) → 3 กรอง → 4 ฆ่าเชื้อ
 * - เป็นนิทรรศการแบบจำลองเพื่อการเรียนรู้ ไม่ใช่ผังหรือค่าควบคุมของโรงงานจริง
 * - แต่ละสถานีมีป้ายความรู้ และจุด "ฝึกซ้ำ" มินิเกมเดิม (เปิดหลังทำภารกิจนั้นแล้ว ไม่ได้รางวัลซ้ำ) ยกเว้น Jar Test ที่เล่นในห้องปฏิบัติการ
 * - ถัง/อาคารมี collider แยก (อาคารเปิดด้านหน้า: เฉพาะผนัง) เดินชมรอบ ๆ ได้
 * - แอนิเมชันอัปเดตเฉพาะเมื่อผู้เล่นอยู่ใกล้ลาน
 */

export const GALLERY = { x0: 154, x1: 215, z0: 38, z1: 62 };
const S = 1.25;
const T = (n: string) => `assets/treatment/${n}.glb`;
/** ศูนย์กลางถังตกตะกอนกลม (แทนตำแหน่งถังกวนเร็ว/กวนช้าเดิม ให้อยู่ถัดจากอาคารเติมสาร) */
const CLAR = { x: 181, z: 53.4 };

/** เส้นโค้ง Catmull-Rom ผ่านจุดควบคุม */
function smooth(pts: [number, number][], per = 8): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** แถบทางเดินเรียบตามพื้น (geometry พิกัดโลก) */
function ribbon(path: [number, number][], width: number, lift: number) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < path.length; i++) {
    const [x, z] = path[i];
    const [ax, az] = path[Math.max(0, i - 1)], [bx, bz] = path[Math.min(path.length - 1, i + 1)];
    const tx = bx - ax, tz = bz - az, tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl, nz = tx / tl;
    for (const s of [-1, 1]) {
      const px = x + nx * s * width / 2, pz = z + nz * s * width / 2;
      pos.push(px, terrainHeight(px, pz) + lift, pz);
    }
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

interface Station {
  n: number; title: string; sub: string; x: number; z: number; html: string;
  practice?: { id: MinigameId; flag: string; label: string; at: [number, number] };
}

export function buildProcessGallery(ctx: ZoneContext, sb: StaticBuilder, env: THREE.Group) {
  const { col, inter, state } = ctx;
  const h = terrainHeight;
  KEEP_CLEAR.push({ ...GALLERY });

  /* ---------- ทางเดินโค้ง + ขอบทาง ---------- */
  const path = smooth([[157, 36.5], [159.5, 43.5], [168, 45.6], [177, 44.2], [188, 45.4], [199, 44], [208, 45.8], [213, 42], [213.5, 36.5]], 8);
  sb.add(ribbon(path, 2.6, 0.04), '#e8dcc0', 0, 0, 0);
  sb.add(ribbon(path, 3.1, 0.02), '#c9b48f', 0, 0, 0);

  /* ---------- โมเดลกระบวนการ (static) ---------- */
  const hall = { x: 161, z: 53.5 };
  const yAt = (x: number, z: number) => h(x, z);
  const st = (n: string, x: number, z: number, ry = Math.PI, s: Placement['s'] = S) => void placeInstances(env, T(n), [{ x, y: yAt(x, z), z, ry, s }]);
  st('treatment_hall', hall.x, hall.z);
  st('chemical_dosing_skid', hall.x - 0.6, hall.z + 0.4);
  st('control_console', hall.x + 3.4, hall.z + 1.6);
  st('filter_basin', 201.5, 51.5);
  filterCutawayBoard(env, sb, 196.9, 47.3);
  st('disinfection_contact_basin', 210, 52.2);

  // อาคารเปิดด้านหน้า: collider เฉพาะผนังหลังและผนังข้าง (ไม่ใช่กล่องทึบทั้งอาคาร)
  const hw = 4.24 * S, hd0 = -3.28 * S, hd1 = 3.35 * S;
  const hy = yAt(hall.x, hall.z);
  // หมุน π: ด้านหลังของไฟล์ (-Z) อยู่ทางเหนือ (+z โลก)
  col.addBox(hall.x - hw, hy - 1, hall.z - hd0 - 0.4, hall.x + hw, hy + 5, hall.z - hd0 + 0.1);
  for (const sx of [-1, 1]) col.addBox(hall.x + sx * hw - 0.25, hy - 1, hall.z - hd1, hall.x + sx * hw + 0.25, hy + 5, hall.z - hd0);
  // พื้นอาคารยกสูงจากดิน (แผ่นพื้นในไฟล์หนา 0.18 หน่วย) ให้เป็นพื้นที่ยืนได้ ไม่งั้นเท้าจะจมลงไปใต้พื้น
  col.addBox(hall.x - 4.03 * S, hy - 1, hall.z - 3.05 * S, hall.x + 4.03 * S, hy + 0.185 * S, hall.z + 3.05 * S);
  col.addBox(hall.x - 0.6 - 1.85 * S, hy - 1, hall.z + 0.4 - 1.27 * S, hall.x - 0.6 + 1.85 * S, hy + 2.2, hall.z + 0.4 + 1.25 * S);
  col.addBox(hall.x + 3.4 - 0.9, hy - 1, hall.z + 1.6 - 0.6, hall.x + 3.4 + 0.9, hy + 1.4, hall.z + 1.6 + 0.6);
  // ถังจัดแสดง: collider ตามขนาดฐาน (เดินรอบได้ ไม่ปีนเข้าไปในถัง)
  const boxCol = (x: number, z: number, hx: number, hz: number, top: number) => col.addBox(x - hx, yAt(x, z) - 1, z - hz, x + hx, yAt(x, z) + top, z + hz);
  // ถังตกตะกอนกลม (CLAR): collider อยู่ใน buildClarifier
  boxCol(201.5, 51.2, 2.48 * S, 2.1 * S, 2.7 * S);
  boxCol(196.9, 47.3, 1.75, 0.35, 2.9);
  boxCol(210, 52.2, 3.3 * S, 1.93 * S, 1.45 * S);

  /* ---------- เครื่องจักรที่เคลื่อนไหว + อนุภาคฟล็อก ---------- */
  const anims: AnimatedModel[] = [];
  const keep = (p: Promise<AnimatedModel | null>) => p.then((m) => { if (m) anims.push(m); return m; });
  // ถังตกตะกอนกลม: โมเดล Meshy + ใบพัดกวน + ชุดกวาดหมุน + ภาพตัดขวาง (ถ้าโหลดไม่ได้ใช้ circular_clarifier เดิม)
  // แทนถังกวนเร็ว (rapid_mix_tank) และถังกวนช้า (flocculation_basin) แบบสี่เหลี่ยมเดิม
  buildClarifier(ctx, env, CLAR.x, CLAR.z, (m) => anims.push(m));
  let floc: AnimatedModel | null = null;
  const fx = CLAR.x + 5.4, fz = 47.6; // ตู้จัดแสดงฟล็อก ข้างถังฝั่งตะวันออก (ทางไปถังกรอง)
  void keep(placeAnimated(env, 'assets/effects/floc_particles.glb', { x: fx, y: yAt(fx, fz) + 0.95, z: fz, s: 1.3 }, undefined, { castShadow: false })).then((m) => { floc = m; m?.play('Settle', true); });
  // แท่นตั้งอนุภาคฟล็อก (ตู้จัดแสดงเล็ก)
  sb.cyl(0.75, 0.95, '#eceff1', fx, yAt(fx, fz), fz, 20);
  sb.cyl(0.8, 0.06, '#399cd2', fx, yAt(fx, fz) + 0.95, fz, 20);
  col.addCyl(fx, fz, 0.8, yAt(fx, fz) - 1, yAt(fx, fz) + 1.2);
  // ตัวชี้ทิศทางน้ำ (Flow) บนทางเดิน: บอกลำดับกระบวนการ
  for (const i of [14, 30, 46, 58]) {
    const [x, z] = path[i], [nx, nz] = path[i + 1];
    void keep(placeAnimated(env, 'assets/effects/flow_indicators.glb', { x, y: yAt(x, z) + 0.05, z, ry: Math.atan2(nx - x, nz - z), s: 1.2 }, 'Flow', { castShadow: false }));
  }
  const near = () => { const p = ctx.playerPos?.(); if (!p) return true; return p.x > GALLERY.x0 - 40 && p.x < GALLERY.x1 + 40 && p.z > GALLERY.z0 - 40 && p.z < GALLERY.z1 + 30; };
  ctx.animators.push((dt) => { if (!near()) return; for (const a of anims) a.mixer.update(dt); });

  /* ---------- ราวกันตกหน้าถัง และไฟทางเดิน ---------- */
  const rails: Placement[] = [];
  const railRow = (x0: number, x1: number, z: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / 2.15));
    const L = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const x = x0 + L * (i + 0.5); rails.push({ x, y: yAt(x, z), z, s: [L / 2.15, 1, 1] }); }
    col.addBox(x0, yAt((x0 + x1) / 2, z) - 0.5, z - 0.12, x1, yAt((x0 + x1) / 2, z) + 1.1, z + 0.12);
  };
  railRow(CLAR.x - 3.8, CLAR.x + 3.8, 47.6);
  railRow(206.2, 213.8, 49.4);
  void placeInstances(env, 'assets/environment/safety_rail.glb', rails);
  const bollards: Placement[] = [];
  for (let i = 4; i < path.length - 4; i += 7) {
    const [x, z] = path[i], [bx, bz] = path[i + 1];
    const tl = Math.hypot(bx - x, bz - z) || 1;
    const ox = x + (bz - z) / tl * 1.75, oz = z - (bx - x) / tl * 1.75; // ฝั่งใต้ของทาง (ไม่ชนถัง)
    bollards.push({ x: ox, y: yAt(ox, oz), z: oz, s: 1.1 });
    col.addCyl(ox, oz, 0.12, yAt(ox, oz) - 0.5, yAt(ox, oz) + 1.1);
  }
  void placeInstances(env, 'assets/environment/bollard_light.glb', bollards, { castShadow: false });
  parkBenches(env, col, [{ x: 184.5, z: 41.6, ry: 0 }, { x: 205, z: 41.4, ry: 0 }].map((b) => ({ ...b, y: yAt(b.x, b.z) })), 'zoneC_benches');

  /* ---------- ป้ายความรู้ + จุดฝึกซ้ำ ---------- */
  const sim = '<p class="sim-tag">นิทรรศการแบบจำลองเพื่อการเรียนรู้ ไม่ใช่ผังหรือค่าควบคุมของโรงงานจริง</p>';
  const stations: Station[] = [
    { n: 1, title: 'เติมสารสร้างตะกอน', sub: 'Chemical Dosing', x: 157, z: 47.6,
      html: `<p>สารสร้างตะกอน (เช่น สารส้ม) ถูกเตรียมเป็นสารละลายแล้ว <b>เติมในปริมาณที่เหมาะสม</b> ซึ่งหาได้จากการทดลอง Jar Test ในห้องปฏิบัติการ</p><p>ถ้าเติมน้อยไป ตะกอนจับตัวไม่ดี ถ้าเติมมากไป เปลืองสารและอาจทำให้น้ำมีสารตกค้างเกินจำเป็น</p>${sim}` },
      // ไม่มีจุดฝึกซ้ำ Jar Test ในอาคารเติมสาร: เกม Jar Test มีที่ห้องปฏิบัติการ Zone C แล้ว ไม่ให้ซ้ำสองที่
    { n: 2, title: 'ถังตกตะกอนกลม', sub: 'กวนเร็ว • กวนช้า • ตกตะกอน', x: CLAR.x - 7.8, z: 47.4,
      html: `<p>ถังตกตะกอนแบบกลมของ กปน. (Solids Contact Clarifier) ทำ <b>3 ขั้นในถังเดียว</b> ไม่ต้องมีถังกวนเร็ว ถังกวนช้า และถังตกตะกอนแยกกัน</p><ul><li><b>กวนเร็ว</b>: ใบพัดกลางถังผสมสารสร้างตะกอนให้ทั่วน้ำ</li><li><b>กวนช้า</b>: น้ำไหลขึ้นในกรวยกลางถัง ฟล็อกชนกันจนโตขึ้น</li><li><b>ตกตะกอน</b>: น้ำลอดใต้กรวยออกสู่วงรอบนอกที่ไหลช้ามาก ฟล็อกที่หนักจมลงก้นถัง ใบกวาดดันตะกอนไปยังจุดระบาย</li></ul><p>น้ำใสล้นเข้ารางรอบถัง แล้ว <b>ไหลไปถังกรองทันที</b> ตู้จัดแสดงข้างถังแสดงฟล็อกค่อย ๆ จม (กด E ที่ตู้เพื่อเล่นซ้ำ)</p>${wqTable('settled')}${sim}`,
      practice: { id: 'sed_lab', flag: 'sed_done', label: 'ฝึกซ้ำ: ทดลองการตกตะกอน', at: [CLAR.x - 9.6, 46.9] } },
    { n: 3, title: 'ถังกรอง', sub: 'Filtration', x: 200.8, z: 47.4,
      get html() { return `<p>น้ำไหลผ่านชั้นกรอง เช่น ทรายและกรวด เพื่อ <b>ดักอนุภาคเล็ก ๆ</b> ที่ยังเหลือหลังการตกตะกอน ป้ายภาพตัดขวางข้างทางแสดงตัวอย่างการเรียงชั้นหนึ่งแบบเท่านั้น โรงงานแต่ละแห่งอาจออกแบบต่างกัน</p>${filterCutawayFigure()}<p>การกรองช่วยลดความขุ่นได้มาก แต่ <b>ไม่ได้กำจัดสิ่งปนเปื้อนได้ทุกชนิด</b> จึงยังต้องฆ่าเชื้อและตรวจคุณภาพต่อ</p>${sim}`; },
      practice: { id: 'filter_build', flag: 'filter_built', label: 'ฝึกซ้ำ: ประกอบชั้นกรอง', at: [204.6, 47.6] } },
    { n: 4, title: 'ถังสัมผัสคลอรีน', sub: 'Disinfection', x: 206.2, z: 48.2,
      html: `<p>หลังเติมคลอรีน น้ำไหลผ่านช่องทางคดเคี้ยวเพื่อให้มี <b>เวลาสัมผัส</b> นานพอในการฆ่าเชื้อโรค</p><p>ต้องควบคุมให้มีคลอรีนคงเหลือพอเหมาะ เพื่อป้องกันเชื้อปนเปื้อนระหว่างส่งน้ำไปถึงบ้าน และต้องตรวจในห้องปฏิบัติการว่าผ่านเกณฑ์จริง</p>${sim}`,
      practice: { id: 'chlorine_lab', flag: 'chlorine_ok', label: 'ฝึกซ้ำ: ปรับคลอรีนคงเหลือ', at: [212.6, 47.6] } },
  ];
  for (const s of stations) {
    glbSign(env, col, `${s.n}. ${s.title}`, s.sub, s.x, s.z, Math.PI, '#235477');
    inter.add({
      id: `gallery_${s.n}`, tag: 'gallery', pos: new THREE.Vector3(s.x, yAt(s.x, s.z), s.z - 1.2), radius: 2.2,
      label: () => `อ่านป้าย: ${s.n}. ${s.title}`,
      onInteract: () => ctx.ui.info(`${s.n}. ${s.title} (${s.sub})`, s.html),
    });
    if (s.practice) {
      const pr = s.practice;
      inter.add({
        id: `gallery_practice_${s.n}`, tag: 'gallery', pos: new THREE.Vector3(pr.at[0], yAt(pr.at[0], pr.at[1]), pr.at[1]), radius: 1.8,
        enabled: () => state.flag(pr.flag),
        label: () => pr.label,
        onInteract: () => ctx.ui.practice(pr.id),
      });
    }
  }
  inter.add({
    id: 'gallery_floc', tag: 'gallery', pos: new THREE.Vector3(fx, yAt(fx, fz - 1.6), fz - 1.6), radius: 1.6,
    label: () => 'ดูอนุภาคฟล็อกจมตัว (เล่นซ้ำ)',
    onInteract: () => { (floc as AnimatedModel | null)?.play('Settle', true); ctx.ui.toast('ดูสิ! ฟล็อกที่หนักค่อย ๆ จมลงก้นถัง (ภาพจำลอง)'); },
  });
  glbSign(env, col, 'ลานจำลองกระบวนการผลิตน้ำ', 'Treatment Process Gallery • 1 ➜ 4', 155.6, 40.2, Math.PI * 0.85, '#399cd2');
}

/**
 * ป้ายนิทรรศการภาพตัดขวางถังกรอง (แทนโมเดล filter_cutaway เดิมที่ไม่บอกว่าชั้นไหนคืออะไร)
 * ภาพสีน้ำ Nano Banana 3 + ป้ายชื่อชั้นภาษาไทยที่วาดด้วย Canvas หันหน้าเข้าทางเดิน (−z)
 */
function filterCutawayBoard(env: THREE.Group, sb: StaticBuilder, x: number, z: number) {
  const y = terrainHeight(x, z);
  const PW = 3.2, PH = 2.4, bottom = 0.55;
  const cv = document.createElement('canvas');
  cv.width = 1600; cv.height = 1200;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#f3e7c9'; g.fillRect(0, 0, cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = anisoLevel();
  void drawFilterCutaway(cv, { title: 'ภาพตัดขวางถังกรอง' }).then((ok) => { if (ok) tex.needsUpdate = true; });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 }));
  panel.position.set(x, y + bottom + PH / 2, z - 0.09);
  panel.rotation.y = Math.PI;
  panel.receiveShadow = true;
  env.add(panel);
  // กรอบไม้ + เสา 2 ต้น + หลังคากันฝนเล็ก ๆ
  const wood = '#8d5a34', dark = '#5d3a1f';
  sb.box(PW + 0.24, PH + 0.24, 0.12, wood, x, y + bottom - 0.12, z);
  for (const sx of [-1, 1]) sb.box(0.16, bottom + PH + 0.5, 0.16, dark, x + sx * (PW / 2 + 0.2), y, z);
  sb.box(PW + 0.8, 0.1, 0.62, '#235477', x, y + bottom + PH + 0.5, z - 0.08);
}
