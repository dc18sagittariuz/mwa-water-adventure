import * as THREE from 'three';
import { loadGLB, loadStaticGeometry, placeAnimated, vcMaterial, type AnimatedModel } from '../assets/GLBAssets';
import { CLARIFIER_CONFIG as CFG } from '../config/clarifier';
import { createTextSprite } from '../world/Props';
import { terrainHeight } from '../world/Terrain';
import { wqTable } from './ZoneA';
import type { ZoneContext } from './ZoneContext';

/**
 * ถังตกตะกอนกลม (Circular Clarifier) ของลานจำลองกระบวนการ Zone C
 *
 * - ตัวถังใช้โมเดล Meshy ของผู้ใช้ (Meshy_AI_ClarifierTank) 3 ระดับ LOD ในไฟล์ assets/treatment/clarifier_meshy_lod*.glb
 *   LOD0 = PBR (baseColor + normal + metallicRoughness, 42k สามเหลี่ยม) / LOD1, LOD2 = สีต่อ vertex 11k / 3.4k สามเหลี่ยม
 * - ผนังถัง รางรวบรวมน้ำ สะพานทางเดิน และราวกันตก อยู่กับที่ (เป็นส่วนของโมเดล)
 * - ชุดที่หมุน (แกนกลาง วงแหวนขับ แขนกวาดผิวน้ำ และแขนกวาดตะกอนก้นถัง) สร้างแยกและหมุนรอบจุดศูนย์กลางของถัง
 * - ผิวน้ำเป็น shader: ระลอกวงจากบ่อกระจายน้ำกลาง สีน้ำค่อย ๆ ใสขึ้นจากกลางถังไปทางขอบ (ภาพจำลอง)
 * - ภาพตัดขวาง: ระนาบตัดครึ่งถังด้านทางเดิน แสดงพื้นลาดเอียง ชั้นตะกอน ฟล็อกที่กำลังจม และป้ายอธิบาย
 * - โหลดไม่ได้ทั้งหมด → ใช้โมเดล circular_clarifier เดิม (Asset Pack V2)
 */

/** สัดส่วนจากไฟล์ (หน่วยของโมเดล): ฐาน y = -0.29, ผิวน้ำ 0.040, ขอบถัง r 0.869, บ่อกลาง r 0.19 */
const SCALE = 6.2;
const BASE = 0.29;
const Y = (ym: number) => (ym + BASE) * SCALE;
const WATER_Y = Y(0.04);
const RIM_Y = Y(0.096);
const R_TANK = 0.869 * SCALE;
const R_IN = 0.19 * SCALE;
const R_OUT = 0.845 * SCALE;
/** พื้นถังภายใน (ภาพตัดขวาง): ขอบ 0.55 m ลาดลงสู่หลุมตะกอนกลางถัง 0.15 m */
const R_HOP = 0.7;
const floorY = (r: number) => (r < R_HOP ? 0.15 : 0.15 + ((r - R_HOP) / (R_OUT - R_HOP)) * 0.4);

const SIM = '<p class="sim-tag">ภาพจำลองเพื่อการเรียนรู้ ไม่ใช่ผังหรือค่าควบคุมของโรงงานจริง</p>';

const waterVert = /* glsl */ `
uniform float uT;
varying vec3 vLocal;
varying vec3 vWorld;
#include <fog_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
  vLocal = position;
  float r = length(position.xz);
  vec3 p = position;
  p.y += sin(r * 2.6 - uT * 1.4) * 0.012 + sin(position.x * 1.3 + uT * 0.9) * 0.006;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
  #include <fog_vertex>
}`;

const waterFrag = /* glsl */ `
uniform float uT;
uniform float uRin;
uniform float uRout;
uniform vec3 uTurbid;
uniform vec3 uClear;
uniform vec3 uSky;
uniform vec3 uSunDir;
varying vec3 vLocal;
varying vec3 vWorld;
#include <fog_pars_fragment>
#include <clipping_planes_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
void main() {
  #include <clipping_planes_fragment>
  float r = length(vLocal.xz);
  float k = clamp((r - uRin) / (uRout - uRin), 0.0, 1.0);
  // กลางถังยังขุ่น (ฟล็อกเพิ่งออกจากบ่อกระจายน้ำ) ใสขึ้นเมื่อไหลออกไปทางขอบ
  vec3 col = mix(uTurbid, uClear, smoothstep(0.0, 0.85, k));
  // ระลอกวงเคลื่อนออกจากกลางถังช้า ๆ
  float ring = sin(r * 5.0 - uT * 1.6) * 0.5 + 0.5;
  float n = noise(vWorld.xz * 1.6 + vec2(uT * 0.15, -uT * 0.1)) * 0.6 + noise(vWorld.xz * 4.1 - uT * 0.3) * 0.4;
  vec3 nrm = normalize(vec3((n - 0.5) * 0.22 + cos(r * 5.0 - uT * 1.6) * 0.05 * (1.0 - k * 0.6), 1.0, (n - 0.5) * 0.22));
  vec3 v = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(v, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
  col = mix(col, uSky, fres * 0.55);
  col += pow(ring, 10.0) * 0.07 * (1.0 - k * 0.5);
  float spec = pow(max(dot(reflect(-uSunDir, nrm), v), 0.0), 80.0);
  col += spec * 0.6;
  // ประกายบนผิวน้ำ
  col += smoothstep(0.82, 0.95, n) * 0.05;
  gl_FragColor = vec4(col, 0.88);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

interface Inspect { id: string; title: string; html: string; at: [number, number]; badge: THREE.Sprite }

export interface ClarifierHandle {
  /** เปิด/ปิดภาพตัดขวาง */
  setCutaway(on: boolean): void;
  readonly cutaway: boolean;
  /** ระดับความเร็วปัจจุบัน (เท่า) */
  readonly speed: number;
  readonly root: THREE.Group;
  readonly rotor: THREE.Group;
}

export function buildClarifier(ctx: ZoneContext, env: THREE.Group, cx: number, cz: number, onFallback: (m: AnimatedModel) => void): ClarifierHandle {
  const { col, inter } = ctx;
  const gy = terrainHeight(cx, cz);
  const low = ctx.quality === 'low';
  const root = new THREE.Group();
  root.name = 'clarifier_meshy';
  root.position.set(cx, gy, cz);
  // สะพานทางเดินของโมเดลอยู่ด้าน +Z ของไฟล์ → หันไปทางเหนือ (หลังถัง) ไม่ขวางทางเดินชมด้านใต้
  root.rotation.y = 0;
  env.add(root);

  const clipMats: THREE.Material[] = [];
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -cz); // เก็บครึ่งเหนือ (z ≥ cz) ตัดครึ่งที่หันหาทางเดิน
  const clipOf = (m: THREE.Material) => { clipMats.push(m); return m; };

  /* ---------- ตัวถัง (LOD) ---------- */
  const lod = new THREE.LOD();
  lod.name = 'clarifier_lod';
  root.add(lod);
  const D = CFG.lodDistances;
  const wrap = (o: THREE.Object3D) => { const g = new THREE.Group(); o.position.y = BASE * SCALE; o.scale.setScalar(SCALE); g.add(o); return g; };
  const baked = (path: string) => loadStaticGeometry(path).then((geo) => {
    const m = new THREE.Mesh(geo, clipOf(vcMaterial().clone()));
    m.castShadow = true; m.receiveShadow = true;
    return wrap(m);
  });
  const levels: Promise<unknown>[] = [];
  if (!low) {
    levels.push(loadGLB('assets/treatment/clarifier_meshy_lod0.glb').then((g) => {
      const o = g.scene.clone(true);
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        mat.envMapIntensity = 0.8;
        m.material = clipOf(mat);
        m.castShadow = true; m.receiveShadow = true;
      });
      lod.addLevel(wrap(o), D[0]);
    }));
  }
  levels.push(baked('assets/treatment/clarifier_meshy_lod1.glb').then((o) => lod.addLevel(o, low ? 0 : D[1])));
  levels.push(baked('assets/treatment/clarifier_meshy_lod2.glb').then((o) => lod.addLevel(o, low ? D[1] * 1.6 : D[2])));
  void Promise.allSettled(levels).then((res) => {
    if (res.every((r) => r.status === 'rejected')) {
      console.warn('[clarifier] โหลดโมเดล Meshy ไม่สำเร็จ ใช้ circular_clarifier เดิม');
      root.visible = false;
      void placeAnimated(env, 'assets/treatment/circular_clarifier.glb', { x: cx, y: gy, z: cz, ry: Math.PI, s: 1.25 }, 'Scrape').then((m) => { if (m) onFallback(m); });
    }
  });
  // collider: ถังทรงกระบอก + บันไดทางขึ้นสะพาน (ด้านเหนือ)
  col.addCyl(cx, cz, R_TANK + 0.08, gy - 1, gy + RIM_Y + 0.2);
  col.addBox(cx - 0.9, gy - 1, cz + R_TANK - 0.2, cx + 0.9, gy + 3.6, cz + 0.96 * SCALE);

  /* ---------- ผิวน้ำ (shader) ---------- */
  const waterU = {
    uT: { value: 0 }, uRin: { value: R_IN }, uRout: { value: R_OUT },
    uTurbid: { value: new THREE.Color('#5f8a6e') }, uClear: { value: new THREE.Color('#2f93b4') },
    uSky: { value: new THREE.Color('#a9d6f2') }, uSunDir: { value: new THREE.Vector3(0.45, 0.8, 0.35).normalize() },
  };
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: false, fog: true, clipping: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, waterU]),
  });
  Object.assign(waterMat.uniforms, waterU);
  clipOf(waterMat);
  const ringGeo = new THREE.RingGeometry(R_IN, R_OUT, low ? 64 : 112, 6);
  ringGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(ringGeo, waterMat);
  water.position.y = WATER_Y;
  water.renderOrder = 2;
  water.name = 'clarifier_water';
  root.add(water);

  /* ---------- ชุดที่หมุน (จุดหมุน = ศูนย์กลางถัง) ---------- */
  const steel = clipOf(new THREE.MeshStandardMaterial({ color: '#2f6fb3', roughness: 0.45, metalness: 0.55 }));
  const blade = clipOf(new THREE.MeshStandardMaterial({ color: '#dfe6ea', roughness: 0.5, metalness: 0.4 }));
  const yellow = clipOf(new THREE.MeshStandardMaterial({ color: '#ffc62e', roughness: 0.55, metalness: 0.2 }));
  const rotor = new THREE.Group();
  rotor.name = 'clarifier_rotor';
  root.add(rotor);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, shadow = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; rotor.add(m); return m;
  };
  // แกนกลาง + วงแหวนขับรอบบ่อกลาง (มีหมุดให้เห็นการหมุน)
  add(new THREE.CylinderGeometry(0.13, 0.13, WATER_Y + 0.4 - 0.15, 12), steel, 0, (WATER_Y + 0.4 + 0.15) / 2, 0);
  const ring = add(new THREE.TorusGeometry(R_IN - 0.08, 0.06, 8, 40), yellow, 0, Y(0.108), 0);
  ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(new THREE.BoxGeometry(0.12, 0.1, 0.12), steel, Math.cos(a) * (R_IN - 0.08), Y(0.108) + 0.06, Math.sin(a) * (R_IN - 0.08)); }
  // แขนกวาดผิวน้ำ (skimmer) ระดับผิวน้ำ 1 แขน
  const armLen = R_OUT - R_IN - 0.1;
  add(new THREE.BoxGeometry(armLen, 0.1, 0.12), steel, R_IN + armLen / 2, WATER_Y + 0.12, 0);
  add(new THREE.BoxGeometry(armLen, 0.22, 0.04), blade, R_IN + armLen / 2, WATER_Y + 0.02, 0.08, false);
  add(new THREE.BoxGeometry(0.3, 0.3, 0.3), yellow, R_OUT - 0.2, WATER_Y + 0.15, 0);
  // แขนกวาดตะกอนก้นถัง 2 แขน พร้อมใบกวาดแบบเฉียง (เห็นชัดในภาพตัดขวาง)
  for (const s of [1, -1]) {
    const arm = new THREE.Group(); arm.rotation.y = s > 0 ? 0 : Math.PI; rotor.add(arm);
    const len = R_OUT - 0.5;
    const tilt = Math.atan2(0.4, R_OUT - R_HOP);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.12), steel);
    beam.position.set(len / 2 + 0.2, floorY(len / 2) + 0.35, 0); beam.rotation.z = tilt; arm.add(beam);
    for (let i = 1; i < 7; i++) {
      const r = (i / 7) * len + 0.3;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.04), blade);
      b.position.set(r, floorY(r) + 0.15, 0.12); b.rotation.y = 0.6; arm.add(b);
    }
  }

  /* ---------- ภายในถัง (แสดงเฉพาะภาพตัดขวาง) ---------- */
  const interior = new THREE.Group();
  interior.name = 'clarifier_interior';
  interior.visible = false;
  root.add(interior);
  const concrete = clipOf(new THREE.MeshStandardMaterial({ color: '#b9c2c6', roughness: 0.9, side: THREE.DoubleSide }));
  const sludgeMat = clipOf(new THREE.MeshStandardMaterial({ color: '#6b5236', roughness: 1 }));
  const fl: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) { const r = (i / 12) * (R_OUT + 0.1); fl.push(new THREE.Vector2(r + 0.001, floorY(r))); }
  interior.add(new THREE.Mesh(new THREE.LatheGeometry(fl, 48), concrete));
  const sl = fl.map((p) => new THREE.Vector2(p.x, p.y + 0.05 + Math.max(0, 0.32 - p.x * 0.06)));
  interior.add(new THREE.Mesh(new THREE.LatheGeometry(sl, 48), sludgeMat));
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R_OUT + 0.12, R_OUT + 0.12, RIM_Y - 0.55, 56, 1, true), concrete);
  wall.position.y = 0.55 + (RIM_Y - 0.55) / 2; interior.add(wall);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(R_IN, R_IN, RIM_Y - 1.3, 32, 1, true), clipOf(new THREE.MeshStandardMaterial({ color: '#90a4ae', roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide })));
  well.position.y = 1.3 + (RIM_Y - 1.3) / 2; interior.add(well);
  // หน้าตัดน้ำ (ไล่สี: บนใส ล่างขุ่น) วางตรงระนาบตัด
  const shape = new THREE.Shape();
  shape.moveTo(-R_OUT, floorY(R_OUT));
  for (let i = 10; i >= -10; i--) { const x = (i / 10) * R_OUT * -1; shape.lineTo(x, floorY(Math.abs(x)) + 0.02); }
  shape.lineTo(R_OUT, WATER_Y); shape.lineTo(-R_OUT, WATER_Y); shape.closePath();
  const faceGeo = new THREE.ShapeGeometry(shape, 4);
  const fp = faceGeo.getAttribute('position'); const fc = new Float32Array(fp.count * 3);
  const top = new THREE.Color('#5ab6d8'), bot = new THREE.Color('#7d8f6a'), c = new THREE.Color();
  for (let i = 0; i < fp.count; i++) { const t = THREE.MathUtils.clamp((fp.getY(i) - 0.2) / (WATER_Y - 0.2), 0, 1); c.copy(bot).lerp(top, Math.pow(t, 0.7)); fc.set([c.r, c.g, c.b], i * 3); }
  faceGeo.setAttribute('color', new THREE.BufferAttribute(fc, 3));
  const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }));
  face.position.z = 0.01; face.renderOrder = 3; interior.add(face);
  const label = (text: string, x: number, y: number, bg = '#235477') => { const s = createTextSprite(text, { bg, size: 40, scale: 0.75 }); s.position.set(x, y, -0.4); interior.add(s); };
  // กล้องมองจากทางเดิน (ทิศ +z) แกน +x อยู่ทางซ้ายของภาพ
  label('① น้ำ + ฟล็อก เข้าทางบ่อกลาง', 0, RIM_Y + 1.0);
  label('③ น้ำใสล้นเข้าราง', 3.7, RIM_Y + 0.45, '#0277bd');
  label('ฟล็อกค่อย ๆ จมตัว', -3.0, 1.75, '#455a64');
  label('④ ชั้นตะกอน → ระบายออก', 2.6, 0.95, '#6b5236');
  label('② ใบกวาดก้นถัง', -2.3, 0.85, '#2f6fb3');

  /* ---------- ฟล็อก (อนุภาคตะกอน) ---------- */
  const N = CFG.flocCount[ctx.quality];
  const floc = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), clipOf(new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.9 })), N);
  floc.name = 'clarifier_floc';
  floc.castShadow = false; floc.frustumCulled = false;
  root.add(floc);
  const fr = new Float32Array(N), fa = new Float32Array(N), fy = new Float32Array(N), fv = new Float32Array(N), fs = new Float32Array(N);
  const spawn = (i: number, anyHeight: boolean) => {
    fr[i] = R_IN * (0.6 + Math.random() * 0.5); fa[i] = Math.random() * Math.PI * 2;
    fy[i] = anyHeight ? 0.4 + Math.random() * (WATER_Y - 0.6) : 1.15 + Math.random() * 0.5;
    if (anyHeight) fr[i] = R_IN + Math.random() * (R_OUT - R_IN - 0.4);
    fv[i] = 0.6 + Math.random() * 0.8; fs[i] = 0.6 + Math.random() * 0.9;
  };
  for (let i = 0; i < N; i++) spawn(i, true);
  const dummy = new THREE.Object3D();

  /* ---------- จุดตรวจสอบ + ป้ายหมายเลขบนถัง ---------- */
  const badge = (text: string, parent: THREE.Object3D, x: number, y: number, z: number) => { const s = createTextSprite(text, { bg: '#ffc62e', color: '#1b2a3a', size: 56, scale: 0.7 }); s.position.set(x, y, z); parent.add(s); return s; };
  const inspects: Inspect[] = [
    { id: 'clar_feed', at: [188.2, 46.9], badge: badge('1', root, 0, RIM_Y + 1.5, 0),
      title: '1. บ่อกระจายน้ำเข้ากลางถัง (Feed Well)',
      html: `<p>น้ำที่ผ่านการกวนช้ามาแล้วมีฟล็อกปนอยู่ ไหลเข้าทางท่อใต้ถังขึ้นมาที่ <b>บ่อกระจายน้ำกลางถัง</b> ผนังบ่อช่วยลดแรงกระแทกของน้ำและกระจายน้ำให้ไหลออกด้านข้างอย่างช้า ๆ</p><p>ถ้าน้ำไหลเร็วเกินไป ฟล็อกจะแตกหรือถูกพัดออกไปก่อนจะจมได้</p>${SIM}` },
    { id: 'clar_rotor', at: [190.4, 46.9], badge: badge('2', rotor, R_IN + armLen * 0.6, WATER_Y + 1.1, 0),
      title: '2. ชุดกวาดตะกอน (Scraper & Skimmer)',
      html: `<p>ชุดนี้ <b>หมุนรอบแกนกลางถังช้ามาก</b> (ในเกมเร่งให้มองเห็นได้) ส่วนผนังถัง รางรวบรวมน้ำ และสะพานทางเดินอยู่กับที่</p><ul><li><b>ใบกวาดก้นถัง</b> ดันตะกอนที่จมแล้วไปรวมที่หลุมกลางถัง</li><li><b>แขนกวาดผิวน้ำ</b> กวาดฝ้าหรือฟองที่ลอยบนผิวน้ำไปทิ้ง</li></ul><p>ปรับความเร็วการจำลองได้ที่แผงควบคุมข้างถัง</p>${SIM}` },
    { id: 'clar_launder', at: [192.6, 46.9], badge: badge('3', root, -0.62 * R_OUT, WATER_Y + 1.2, -0.62 * R_OUT),
      title: '3. รางรวบรวมน้ำใส (Launder & Weir)',
      html: `<p>น้ำชั้นบนที่ฟล็อกจมไปแล้วจะ <b>ไหลล้นขอบฝาย</b> เข้ารางรวบรวมน้ำที่เรียงเป็นรัศมีรอบถัง แล้วไหลต่อไปยังถังกรอง</p><p>สีน้ำในเกมจะใสขึ้นจากกลางถังไปทางขอบเพื่อให้เห็นภาพ แต่ <b>ดูความใสด้วยตาอย่างเดียวไม่ได้บอกว่าน้ำปลอดภัย</b> ยังต้องกรอง ฆ่าเชื้อ และตรวจในห้องปฏิบัติการ</p>${wqTable('settled')}${SIM}` },
    { id: 'clar_sludge', at: [194.8, 46.9], badge: badge('4', root, 0.55 * R_OUT, WATER_Y + 1.2, -0.7 * R_OUT),
      title: '4. ชั้นตะกอนและการระบายตะกอน (Sludge)',
      html: `<p>ฟล็อกที่จมสะสมเป็น <b>ชั้นตะกอน</b> ที่ก้นถังซึ่งลาดเอียงลงสู่หลุมกลางถัง ใบกวาดดันตะกอนลงหลุม แล้วสูบออกไปจัดการอย่างถูกวิธี</p><p>ถ้าปล่อยตะกอนสะสมมากเกินไป ตะกอนอาจลอยกลับขึ้นมาทำให้น้ำขุ่น เปิด <b>ภาพตัดขวาง</b> ที่แผงควบคุมเพื่อดูภายในถัง</p>${SIM}` },
  ];
  let pulse: { s: THREE.Sprite; t: number } | null = null;
  const baseScale = new Map<THREE.Sprite, THREE.Vector3>();
  for (const i of inspects) {
    baseScale.set(i.badge, i.badge.scale.clone());
    inter.add({
      id: i.id, tag: 'gallery', pos: new THREE.Vector3(i.at[0], terrainHeight(i.at[0], i.at[1]), i.at[1]), radius: 1.1,
      label: () => `ตรวจสอบ: ${i.title}`,
      onInteract: () => { pulse = { s: i.badge, t: 3 }; ctx.ui.info(i.title, i.html); },
    });
  }

  /* ---------- แผงควบคุม: ภาพตัดขวาง + ความเร็ว ---------- */
  let cut = false;
  let step = CFG.defaultStep;
  const speed = () => CFG.speedSteps[step];
  const setCutaway = (on: boolean) => {
    cut = on;
    interior.visible = on;
    for (const m of clipMats) { m.clippingPlanes = on ? [plane] : null; m.needsUpdate = true; }
  };
  void loadGLB('assets/treatment/control_console.glb').then((g) => {
    const o = g.scene.clone(true); o.position.set(184.4, terrainHeight(184.4, 51.2), 51.2); o.rotation.y = Math.PI; o.scale.setScalar(1.1);
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    env.add(o);
  }).catch(() => undefined);
  col.addBox(184.4 - 0.85, gy - 1, 51.2 - 0.55, 184.4 + 0.85, gy + 1.4, 51.2 + 0.55);
  inter.add({
    id: 'clar_cutaway', tag: 'gallery', pos: new THREE.Vector3(184.4, terrainHeight(184.4, 50), 50), radius: 1.0, priority: 0.2,
    label: () => (cut ? 'ปิดภาพตัดขวางถังตกตะกอน' : 'เปิดภาพตัดขวางถังตกตะกอน (ดูภายในถัง)'),
    onInteract: () => { setCutaway(!cut); ctx.ui.toast(cut ? 'ภาพตัดขวาง (จำลอง): เห็นฟล็อกจมตัว ชั้นตะกอน และใบกวาดก้นถัง' : 'ปิดภาพตัดขวางแล้ว', 'info'); },
  });
  inter.add({
    id: 'clar_speed', tag: 'gallery', pos: new THREE.Vector3(183.1, terrainHeight(183.1, 50), 50), radius: 1.0,
    label: () => `ปรับความเร็วการจำลอง (ตอนนี้ ×${speed()})`,
    onInteract: () => { step = (step + 1) % CFG.speedSteps.length; ctx.ui.toast(`ความเร็วการจำลองถังตกตะกอน ×${speed()}`, 'info'); },
  });

  /* ---------- อัปเดตทุกเฟรม (เฉพาะเมื่อผู้เล่นอยู่ใกล้) ---------- */
  ctx.animators.push((dt) => {
    const p = ctx.playerPos?.();
    const d = p ? Math.hypot(p.x - cx, p.z - cz) : 0;
    const nearBy = d < 70;
    floc.visible = d < 45;
    for (const i of inspects) i.badge.visible = d < 35 && !cut;
    if (!nearBy) return;
    const sp = speed();
    rotor.rotation.y += ((Math.PI * 2 * CFG.rotorRPM) / 60) * sp * dt;
    waterU.uT.value += dt * CFG.waterSpeed * Math.min(sp, 2);
    if (pulse) {
      pulse.t -= dt;
      const b = baseScale.get(pulse.s)!;
      pulse.s.scale.copy(b).multiplyScalar(pulse.t > 0 ? 1 + Math.abs(Math.sin(pulse.t * 5)) * 0.5 : 1);
      if (pulse.t <= 0) pulse = null;
    }
    if (!floc.visible) return;
    for (let i = 0; i < N; i++) {
      // ไหลออกจากกลางถังไปทางขอบช้า ๆ และจมลง (ภาพจำลอง)
      fy[i] -= CFG.flocSinkSpeed * fv[i] * sp * dt;
      fr[i] += 0.18 * fs[i] * sp * dt * (fy[i] > 1.0 ? 1 : 0.35);
      fa[i] += 0.02 * sp * dt;
      if (fr[i] > R_OUT - 0.3) fr[i] = R_OUT - 0.3;
      if (fy[i] < floorY(fr[i]) + 0.12) spawn(i, false);
      dummy.position.set(Math.cos(fa[i]) * fr[i], fy[i], Math.sin(fa[i]) * fr[i]);
      dummy.rotation.set(fy[i] * 3, fa[i] * 5, 0);
      dummy.scale.setScalar(0.7 + fs[i] * 0.5);
      dummy.updateMatrix();
      floc.setMatrixAt(i, dummy.matrix);
    }
    floc.instanceMatrix.needsUpdate = true;
  });

  return { setCutaway, get cutaway() { return cut; }, get speed() { return speed(); }, root, rotor };
}
