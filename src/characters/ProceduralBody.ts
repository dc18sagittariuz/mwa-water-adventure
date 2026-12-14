import * as THREE from 'three';
import { anisoLevel } from '../world/detail';
import type { CharacterLook } from './CharacterConfig';

/**
 * ตัวละครสำรองแบบ procedural (ชั่วคราว ระหว่างรอไฟล์ GLB)
 *
 * สร้างเป็น SkinnedMesh ชิ้นเดียว + Skeleton จริง:
 * - รูปทรงโค้งมนทั้งหมด (Sphere / Capsule / Lathe / Torus) shading แบบ smooth
 * - สัดส่วน chibi ประมาณ 3.5 หัว
 * - แขนขาเป็นชิ้นต่อเนื่องที่ "ถ่วงน้ำหนัก" ระหว่างกระดูก ทำให้ข้อศอก/เข่าโค้งนุ่ม ไม่ใช่ข้อต่อหุ่นยนต์
 * - ใช้สีแบบ vertex color จึงวาดทั้งตัวได้ใน draw call เดียว (ดีต่อประสิทธิภาพ)
 */

export const BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'eyeL', 'eyeR', 'mouth', 'browL', 'browR',
  'upperArmL', 'foreArmL', 'handL', 'propL',
  'upperArmR', 'foreArmR', 'handR', 'propR',
  'thighL', 'shinL', 'footL',
  'thighR', 'shinR', 'footR',
  'hair',
] as const;
export type BoneName = (typeof BONES)[number];
export const BI = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

/** ตำแหน่ง bone (offset จาก parent) ในท่ายืนตรง (rest pose) */
const REST: Record<BoneName, [BoneName | null, number, number, number]> = {
  hips: [null, 0, 0.8, 0],
  spine: ['hips', 0, 0.12, 0],
  chest: ['spine', 0, 0.22, 0],
  neck: ['chest', 0, 0.16, 0],
  head: ['neck', 0, 0.06, 0],
  eyeL: ['head', -0.105, 0.2, 0.25],
  eyeR: ['head', 0.105, 0.2, 0.25],
  mouth: ['head', 0, 0.075, 0.265],
  browL: ['head', -0.105, 0.305, 0.245],
  browR: ['head', 0.105, 0.305, 0.245],
  upperArmL: ['chest', -0.222, 0.12, 0],
  foreArmL: ['upperArmL', 0, -0.25, 0],
  handL: ['foreArmL', 0, -0.22, 0],
  propL: ['handL', 0, -0.07, 0.03],
  upperArmR: ['chest', 0.222, 0.12, 0],
  foreArmR: ['upperArmR', 0, -0.25, 0],
  handR: ['foreArmR', 0, -0.22, 0],
  propR: ['handR', 0, -0.07, 0.03],
  thighL: ['hips', -0.105, -0.05, 0],
  shinL: ['thighL', 0, -0.33, 0],
  footL: ['shinL', 0, -0.32, 0],
  thighR: ['hips', 0.105, -0.05, 0],
  shinR: ['thighR', 0, -0.33, 0],
  footR: ['shinR', 0, -0.32, 0],
  hair: ['head', 0, 0.26, -0.18],
};

/** ตำแหน่งโลกของ bone ในท่ายืน */
export const REST_WORLD: Record<BoneName, THREE.Vector3> = {} as Record<BoneName, THREE.Vector3>;
for (const b of BONES) {
  const [p, x, y, z] = REST[b];
  const v = new THREE.Vector3(x, y, z);
  if (p) v.add(REST_WORLD[p]);
  REST_WORLD[b] = v;
}

type Skin = BoneName | ((p: THREE.Vector3) => [BoneName, BoneName, number]);
type ColorFn = string | THREE.Color | ((p: THREE.Vector3) => THREE.Color);

/** ประกอบ geometry หลายชิ้นเป็น geometry เดียวพร้อม skin weights */
class SkinnedBuilder {
  /** ชิ้นส่วนที่เล็กกว่านี้ (เมตร) จะถูกตัดทิ้ง ใช้สร้างรุ่น low detail */
  constructor(private minSize = 0) {}
  pos: number[] = []; nor: number[] = []; col: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = [];
  private v = new THREE.Vector3();
  private c = new THREE.Color();

  add(geo: THREE.BufferGeometry, color: ColorFn, skin: Skin, m?: THREE.Matrix4) {
    if (m) geo.applyMatrix4(m);
    if (this.minSize > 0) {
      geo.computeBoundingSphere();
      if (geo.boundingSphere!.radius < this.minSize) { geo.dispose(); return; }
    }
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
    const base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i);
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      const cc = typeof color === 'function' ? color(this.v) : this.c.set(color as THREE.ColorRepresentation);
      this.col.push(cc.r, cc.g, cc.b);
      if (typeof skin === 'string') { this.si.push(BI[skin], 0, 0, 0); this.sw.push(1, 0, 0, 0); }
      else {
        const [a, b, w] = skin(this.v);
        this.si.push(BI[a], BI[b], 0, 0); this.sw.push(1 - w, w, 0, 0);
      }
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    geo.dispose();
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// ---------- helpers ----------
const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
/** Matrix: ตำแหน่ง (โลก) + หมุน + สเกล */
function M(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  tmpQ.setFromEuler(tmpE.set(rx, ry, rz));
  return tmpM.clone().compose(new THREE.Vector3(x, y, z), tmpQ, new THREE.Vector3(sx, sy, sz));
}
/** ตำแหน่งสัมพัทธ์กับ bone (ท่ายืน) */
function at(bone: BoneName, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const w = REST_WORLD[bone];
  return M(w.x + x, w.y + y, w.z + z, rx, ry, rz, sx, sy, sz);
}
/** ลดจำนวนโพลิกอนของชิ้นส่วนเล็ก ๆ (ตา ผม กระดุม) เพื่อประสิทธิภาพบนมือถือ */
let DETAIL = 0.6;
const seg = (n: number, min: number) => Math.max(min, Math.round(n * DETAIL));
const sphere = (r = 1, w = 20, h = 14, ...rest: number[]) => new THREE.SphereGeometry(r, w >= 24 ? Math.round(w * Math.min(1, DETAIL * 1.6)) : seg(w, 6), h >= 18 ? Math.round(h * Math.min(1, DETAIL * 1.6)) : seg(h, 4), ...rest);
const capsule = (r: number, len: number, cs = 6, rs = 14) => new THREE.CapsuleGeometry(r, len, Math.max(2, Math.round(cs * 0.6)), seg(rs, 6));
function lathe(profile: [number, number][], segs = 24, phiStart = 0, phiLen = Math.PI * 2) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), Math.max(8, Math.round(segs * DETAIL * 1.25)), phiStart, phiLen);
}
const torus = (r: number, t: number, rs = 8, ts = 16, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, DETAIL < 0.5 ? Math.max(3, Math.round(rs * 0.6)) : rs, DETAIL < 0.5 ? Math.max(6, Math.round(ts * 0.55)) : ts, arc);
const cylinder = (rt: number, rb: number, h: number, rs = 12, hs = 1, open = false, ts = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, DETAIL < 0.5 ? Math.max(6, Math.round(rs * 0.6)) : rs, hs, open, ts, tl);
/** สร้าง profile ที่ละเอียดขึ้น (สำหรับลายทาง / น้ำหนัก skin ที่นุ่ม) */
function refine(profile: [number, number][], steps0 = 3): [number, number][] {
  const steps = DETAIL < 0.5 ? 1 : steps0;
  const out: [number, number][] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1];
    for (let s = 0; s < steps; s++) { const t = s / steps; out.push([r0 + (r1 - r0) * t, y0 + (y1 - y0) * t]); }
  }
  out.push(profile[profile.length - 1]);
  return out;
}
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** น้ำหนัก skin ตามความสูง: ล่าง = a, บน = b */
const byY = (lower: BoneName, upper: BoneName, y0: number, y1: number) => (p: THREE.Vector3): [BoneName, BoneName, number] => [lower, upper, sstep(y0, y1, p.y)];
const shade = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
const mix = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

let logoTex: THREE.CanvasTexture | null = null;
function helmetLogoTexture() {
  if (logoTex) return logoTex;
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const c = cv.getContext('2d')!;
  c.clearRect(0, 0, 256, 128);
  // หยดน้ำ
  c.fillStyle = '#1e73d8';
  c.beginPath();
  c.moveTo(128, 8);
  c.bezierCurveTo(150, 40, 160, 52, 160, 64);
  c.arc(128, 64, 32, 0, Math.PI, false);
  c.bezierCurveTo(96, 52, 106, 40, 128, 8);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath(); c.ellipse(116, 66, 7, 12, -0.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1e5fbf';
  c.font = 'bold 34px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('MWA', 128, 124);
  logoTex = new THREE.CanvasTexture(cv);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = anisoLevel();
  return logoTex;
}

/**
 * วัสดุตัวละคร: PBR (MeshStandardMaterial) + แสงเติมอ่อน ๆ จากสีของตัวเอง และแสงขอบ (rim light)
 * ช่วยให้ใบหน้าไม่มืดเมื่อหันหลังให้แสง และตัวละครเด่นจากฉากแบบงานการ์ตูน
 */
const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0 });
bodyMaterial.onBeforeCompile = (sh) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {
      float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
      totalEmissiveRadiance += diffuseColor.rgb * 0.16 + vec3(0.55, 0.7, 0.85) * rim * 0.22;
    }`);
};
bodyMaterial.customProgramCacheKey = () => 'mwa-character-v1';
const logoMaterial = () => new THREE.MeshStandardMaterial({ map: helmetLogoTexture(), transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

export interface ProceduralBody {
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  low: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  rest: THREE.Vector3[];
}

/** สร้างตัวละครทรงโค้งมนจาก CharacterLook */
function buildGeometry(look: CharacterLook, low: boolean) {
  DETAIL = low ? 0.34 : 0.6;
  const B = new SkinnedBuilder(low ? 0.024 : 0);
  const L = look;
  const build = L.build ?? 1;
  const skinC = L.skin, skinD = shade(L.skin, 0.88).getStyle();

  // ---------------- ศีรษะ ----------------
  const HC = REST_WORLD.head.clone().add(new THREE.Vector3(0, 0.26, 0)); // จุดศูนย์กลางหัว
  B.add(sphere(0.3, 28, 20), skinC, 'head', M(HC.x, HC.y, HC.z, 0, 0, 0, 1.04, 0.97, 0.97));
  // หู
  for (const s of [-1, 1]) {
    B.add(sphere(0.06, 12, 10), skinC, 'head', M(s * 0.305, HC.y - 0.03, 0.0, 0, 0, 0, 0.55, 1, 0.8));
    B.add(sphere(0.035, 10, 8), skinD, 'head', M(s * 0.33, HC.y - 0.03, 0.01, 0, 0, 0, 0.4, 0.8, 0.6));
  }
  // จมูก แก้ม
  B.add(sphere(0.02, 12, 10), shade(L.skin, 0.96), 'head', M(0, HC.y - 0.095, 0.284, 0, 0, 0, 1.2, 0.8, 0.7));
  for (const s of [-1, 1]) B.add(sphere(0.045, 12, 8), mix(L.skin, '#ff8a80', 0.28), 'head', M(s * 0.17, HC.y - 0.115, 0.222, 0, s * 0.64, 0, 1, 0.6, 0.2));

  // ดวงตา (bone ของตาใช้ย่อแนวตั้งเพื่อกะพริบตา)
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? -1 : 1;
    const bone = (side === 'L' ? 'eyeL' : 'eyeR') as BoneName;
    const ry = s * 0.34;
    const e = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const m = at(bone, 0, 0, 0, 0, ry, 0);
      return m.multiply(M(x, y, z, 0, 0, 0, sx, sy, sz));
    };
    B.add(sphere(1, 20, 14), '#ffffff', bone, e(0, 0, 0, 0.064, 0.08, 0.032));
    B.add(sphere(1, 20, 14), L.eyes, bone, e(0, -0.006, 0.016, 0.05, 0.064, 0.024));
    B.add(sphere(1, 14, 10), mix(L.eyes, '#000000', 0.55), bone, e(0, -0.004, 0.026, 0.034, 0.046, 0.02));
    B.add(sphere(1, 12, 8), '#140c08', bone, e(0, -0.006, 0.034, 0.022, 0.03, 0.014));
    B.add(sphere(1, 10, 8), '#ffffff', bone, e(-s * 0.016, 0.024, 0.046, 0.016, 0.018, 0.008));
    B.add(sphere(1, 8, 6), '#ffffff', bone, e(s * 0.017, -0.026, 0.044, 0.008, 0.008, 0.005));
    // เส้นขอบตาบน (ขนตา)
    B.add(torus(0.066, 0.01, 4, 13, 1.9), '#22140c', bone, e(0, 0.002, 0.02, 1, 1.22, 0.7).multiply(M(0, 0, 0, 0, 0, Math.PI / 2 - 0.95)));
    // ขนตาเล็ก ๆ ที่หางตา
    B.add(capsule(0.008, 0.025, 3, 6), '#22140c', bone, e(s * 0.066, 0.045, 0.014, 1, 1, 0.7).multiply(M(0, 0, 0, 0, 0, -s * 0.9)));
  }
  // คิ้ว
  for (const s of [-1, 1]) {
    const bone = (s < 0 ? 'browL' : 'browR') as BoneName;
    B.add(torus(0.07, 0.009, 4, 11, 1.05), shade(L.hair, 0.8), bone, at(bone, 0, -0.06, -0.012, 0, s * 0.34, Math.PI / 2 - 0.525));
  }
  // ปาก: ครึ่งวงรีด้านล่าง (ปากยิ้ม) ย่อ/ขยายแนวตั้งด้วย bone mouth
  {
    const mouthM = at('mouth', 0, 0, 0, 0.32, 0, 0);
    B.add(sphere(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#7a2630', 'mouth', mouthM.clone().multiply(M(0, 0.004, 0, 0, 0, 0, 0.058, 0.05, 0.02)));
    B.add(sphere(1, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#e57373', 'mouth', mouthM.clone().multiply(M(0, -0.022, 0.006, 0, 0, 0, 0.034, 0.022, 0.016)));
    B.add(capsule(0.009, 0.06, 3, 6), '#ffffff', 'mouth', mouthM.clone().multiply(M(0, -0.002, 0.012, 0, 0, Math.PI / 2, 1, 1, 0.6)));
    // เส้นยิ้มปิด (อยู่กับศีรษะ)
    B.add(torus(0.048, 0.008, 4, 11, 1.9), '#8a3a3a', 'head', at('mouth', 0, 0.035, 0.004, 0.32, 0, 0).multiply(M(0, 0, 0, 0, 0, -Math.PI / 2 - 0.95)));
  }
  if (L.mustache) for (const s of [-1, 1]) B.add(sphere(0.04, 12, 8), shade(L.hair, 0.85), 'head', M(s * 0.035, HC.y - 0.145, 0.282, 0, 0, s * 0.35, 1.2, 0.45, 0.5));
  if (L.glasses) {
    for (const s of [-1, 1]) B.add(torus(0.062, 0.009, 6, 17), '#24324a', 'head', M(s * 0.105, HC.y - 0.06, 0.3, 0, s * 0.3, 0));
    B.add(capsule(0.007, 0.04, 3, 6), '#24324a', 'head', M(0, HC.y - 0.045, 0.31, 0, 0, Math.PI / 2));
    for (const s of [-1, 1]) B.add(capsule(0.007, 0.24, 3, 6), '#24324a', 'head', M(s * 0.29, HC.y - 0.05, 0.13, Math.PI / 2, 0, 0));
  }

  // ---------------- ผม ----------------
  const hairC = L.hair;
  const hairHi = shade(L.hair, 1.25).getStyle();
  const cap = L.headwear !== 'none';
  // ฐานผม: ครอบด้านบน/หลัง
  B.add(sphere(0.315, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.42), hairC, 'head', M(HC.x, HC.y + 0.005, HC.z - 0.004, -0.18, 0, 0, 1.06, 1.02, 1.03));
  B.add(sphere(0.318, 24, 16, Math.PI - 0.55, Math.PI + 1.1, Math.PI * 0.3, Math.PI * (L.hairStyle === 'bob' || L.hairStyle === 'long' ? 0.45 : 0.4)), hairC, 'head', M(HC.x, HC.y, HC.z - 0.01, 0, 0, 0, 1.06, 1.0, 1.03));
  const tuft = (x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number, c = hairC) =>
    B.add(sphere(1, 14, 10), c, 'head', M(HC.x + x, HC.y + y, HC.z + z, rx, ry, rz, sx, sy, sz));
  // ผมหน้าม้า
  const fringe = L.hairStyle === 'gray' ? 3 : 5;
  for (let i = 0; i < fringe; i++) {
    const t = i / (fringe - 1) - 0.5;
    const ang = t * 1.5;
    const r = 0.29;
    tuft(Math.sin(ang) * r, (cap ? 0.04 : 0.17) - Math.abs(t) * 0.05, Math.cos(ang) * (cap ? 0.3 : r) - 0.02, -0.6, ang, t * 0.5, 0.085, 0.06 + (i % 2) * 0.012, 0.05, i % 2 ? hairHi : hairC);
  }
  // จอนข้างหู
  for (const s of [-1, 1]) tuft(s * 0.28, 0.02, 0.06, 0, 0, s * -0.2, 0.05, 0.11, 0.07);
  if (L.hairStyle === 'messy' || L.hairStyle === 'short') {
    // ผมชี้ด้านหลัง
    for (let i = 0; i < 4; i++) tuft((i - 1.5) * 0.12, -0.02 - (i % 2) * 0.03, -0.27, 0.5, 0, (i - 1.5) * 0.3, 0.07, 0.1, 0.05);
    if (!cap) for (let i = 0; i < 5; i++) tuft((i - 2) * 0.09, 0.3 - Math.abs(i - 2) * 0.03, 0.02 - Math.abs(i - 2) * 0.03, -0.3, 0, (i - 2) * 0.35, 0.07, 0.09, 0.07, i % 2 ? hairHi : hairC);
  }
  if (L.hairStyle === 'ponytail') {
    B.add(sphere(1, 16, 12), '#e53950', 'hair', at('hair', 0, -0.02, -0.06, 0, 0, 0, 0.05, 0.05, 0.04));
    B.add(capsule(0.07, 0.18, 6, 12), hairC, 'hair', at('hair', 0, -0.13, -0.11, 0.45, 0, 0, 1, 1, 0.9));
    B.add(sphere(1, 14, 10), hairHi, 'hair', at('hair', 0, -0.27, -0.16, 0.5, 0, 0, 0.06, 0.08, 0.05));
  }
  if (L.hairStyle === 'bun') {
    B.add(sphere(0.11, 18, 14), hairC, 'hair', at('hair', 0, 0.08, -0.08));
    B.add(torus(0.075, 0.016, 6, 13), '#5c6bc0', 'hair', at('hair', 0, 0.03, -0.02, Math.PI / 2.4, 0, 0));
  }
  if (L.hairStyle === 'long') {
    B.add(capsule(0.2, 0.22, 8, 16), hairC, 'hair', at('hair', 0, -0.2, -0.02, 0.12, 0, 0, 1.25, 1, 0.55));
    for (const s of [-1, 1]) B.add(capsule(0.065, 0.22, 6, 10), hairHi, 'head', M(s * 0.25, HC.y - 0.15, 0.02, 0.1, 0, s * -0.12, 1, 1, 0.8));
  }
  if (L.hairStyle === 'bob') for (const s of [-1, 1]) tuft(s * 0.25, -0.1, -0.02, 0, 0, s * 0.15, 0.09, 0.17, 0.2);

  // ---------------- หมวก ----------------
  if (L.headwear === 'helmet') {
    const hc = L.headwearColor;
    const HY = HC.y + 0.04;
    const sc = [1.04, 0.95, 1.08] as const;
    B.add(sphere(0.35, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), hc, 'head', M(0, HY, -0.005, -0.06, 0, 0, ...sc));
    // สันหมวก
    B.add(torus(0.346, 0.022, 6, 21, Math.PI * 0.55), shade(hc, 0.96), 'head',
      M(0, HY, -0.005, -0.06, 0, 0, ...sc).multiply(M(0, 0, 0, 0, Math.PI / 2, 0)).multiply(M(0, 0, 0, 0, 0, Math.PI * 0.22)));
    // ปีกหมวกรอบ + กระบังหน้า
    B.add(cylinder(0.39, 0.405, 0.032, 28), shade(hc, 0.94), 'head', M(0, HY + 0.008, 0.035, -0.1, 0, 0, 1.03, 1, 1.15));
    B.add(torus(0.398, 0.016, 4, 28), shade(hc, 0.9), 'head', M(0, HY + 0.008, 0.035, Math.PI / 2 - 0.1, 0, 0, 1.03, 1.15, 1));
    if (L.headlamp) {
      B.add(cylinder(0.06, 0.07, 0.07, 11), '#2b2f36', 'head', M(0, HY + 0.17, 0.34, Math.PI / 2 - 0.35, 0, 0));
      B.add(cylinder(0.05, 0.05, 0.01, 11), '#fff6c8', 'head', M(0, HY + 0.155, 0.377, Math.PI / 2 - 0.35, 0, 0));
      B.add(torus(0.352, 0.016, 4, 25), '#2b2f36', 'head', M(0, HY + 0.12, -0.005, Math.PI / 2 - 0.06, 0, 0, 1.06, 1.1, 1));
    }
  } else if (L.headwear === 'sunhat') {
    const hc = L.headwearColor;
    const HY = HC.y + 0.06;
    B.add(sphere(0.33, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), hc, 'head', M(0, HY, -0.01, -0.1, 0, 0, 1.04, 0.85, 1.05));
    B.add(cylinder(0.58, 0.6, 0.025, 28), hc, 'head', M(0, HY + 0.01, 0, -0.12, 0, 0));
    B.add(torus(0.335, 0.03, 6, 25), '#f48fb1', 'head', M(0, HY + 0.05, -0.01, Math.PI / 2 - 0.1, 0, 0, 1.04, 1.05, 1));
  } else if (L.headwear === 'flatcap') {
    const hc = L.headwearColor;
    const HY = HC.y + 0.08;
    B.add(sphere(0.34, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), hc, 'head', M(0, HY, -0.02, -0.15, 0, 0, 1.06, 0.6, 1.12));
    B.add(cylinder(0.17, 0.17, 0.025, 14, 1, false, -Math.PI / 2, Math.PI), shade(hc, 0.85), 'head', M(0, HY + 0.02, 0.28, -0.3, 0, 0, 1.4, 1, 0.8));
  } else if (L.headwear === 'cap') {
    const hc = L.headwearColor;
    const HY = HC.y + 0.05;
    B.add(sphere(0.33, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), hc, 'head', M(0, HY, -0.01, -0.08, 0, 0, 1.03, 0.85, 1.05));
    B.add(sphere(0.03, 10, 8), shade(hc, 0.85), 'head', M(0, HY + 0.28, -0.04));
    // กระบังหมวก
    B.add(cylinder(0.2, 0.2, 0.025, 17, 1, false, -Math.PI / 2, Math.PI), shade(hc, 0.9), 'head', M(0, HY + 0.02, 0.27, -0.22, 0, 0, 1.35, 1, 1.1));
  }

  // ---------------- ลำตัว ----------------
  const isCasual = L.outfit === 'casual' || L.outfit === 'polo' || L.outfit === 'cardigan';
  const plaid = (p: THREE.Vector3) => {
    const a = Math.atan2(p.x, p.z);
    const u = Math.floor(a * 3.2), v = Math.floor(p.y * 14);
    const c = new THREE.Color(L.shirt);
    if (u % 2 === 0) c.lerp(new THREE.Color(L.shirtAccent), 0.55);
    if (v % 2 === 0) c.lerp(new THREE.Color('#8d5a3b'), 0.3);
    return c;
  };
  const torsoProf = refine([[0.0, 0.6], [0.15, 0.62], [0.2, 0.68], [0.205, 0.76], [0.21, 0.84], [0.2, 0.95], [0.203, 1.05], [0.212 * build, 1.16], [0.205 * build, 1.24], [0.175, 1.3], [0.11, 1.345], [0.06, 1.36], [0.0, 1.365]], 3);
  const shirtTop = isCasual ? L.shirt : L.shirtAccent;
  const torsoColor = (p: THREE.Vector3) => {
    if (p.y < 0.8) return new THREE.Color(L.pants);
    if (L.outfit === 'casual' && Math.floor(p.y * 18) % 2 === 0) return new THREE.Color(L.outer ?? '#ffffff');
    if (L.outfit === 'elder') return plaid(p);
    if (L.outfit === 'coverall' && p.y < 0.9) return new THREE.Color(L.pants);
    if (p.y > 1.2) return new THREE.Color(shirtTop); // แผงไหล่สีอ่อน (ทูโทน)
    return new THREE.Color(L.shirt);
  };
  const torsoSkin = (p: THREE.Vector3): [BoneName, BoneName, number] => {
    if (p.y < 0.98) return ['hips', 'spine', sstep(0.84, 0.98, p.y)];
    return ['spine', 'chest', sstep(1.04, 1.16, p.y)];
  };
  B.add(lathe(torsoProf, 28), torsoColor, torsoSkin, M(0, 0, 0, 0, 0, 0, 1, 1, 0.74));
  // คอ
  B.add(cylinder(0.062, 0.07, 0.16, 10), skinC, byY('chest', 'head', 1.36, 1.43), M(0, 1.38, 0.0));
  // ปกเสื้อ
  const collarC = L.outfit === 'polo' ? '#ffffff' : isCasual ? L.outer ?? L.shirt : L.shirtAccent;
  for (const s of [-1, 1]) B.add(sphere(1, 14, 10), collarC, 'chest', M(s * 0.065, 1.335, 0.075, 0.5, s * 0.6, s * 0.5, 0.085, 0.022, 0.06));
  B.add(torus(0.08, 0.02, 6, 14), collarC, 'chest', M(0, 1.33, -0.005, Math.PI / 2, 0, 0, 1, 1, 0.85));
  // สาบเสื้อ กระดุม กระเป๋าหน้าอก ตะเข็บ
  if ((!isCasual || L.outfit === 'polo') && L.outfit !== 'elder') {
    const front = (y: number) => 0.74 * (y > 1.16 ? 0.212 : 0.203) + 0.003;
    B.add(capsule(0.006, L.outfit === 'polo' ? 0.1 : 0.36, 3, 6), shade(L.shirt, 0.7), byY('spine', 'chest', 1.04, 1.16), M(0, L.outfit === 'polo' ? 1.24 : 1.06, front(1.1) + 0.002));
    for (const y of L.outfit === 'polo' ? [1.27, 1.2] : [1.24, 1.12, 1.0, 0.9]) B.add(sphere(0.011, 8, 6), '#eef3fa', y > 1.1 ? 'chest' : 'spine', M(0.016, y, front(y) + 0.006));
    if (L.outfit !== 'polo') for (const s of [-1, 1]) {
      B.add(sphere(1, 14, 8), shade(L.shirt, 0.82), 'chest', M(s * 0.1, 1.12, 0.15, -0.05, s * 0.4, 0, 0.065, 0.06, 0.012));
      B.add(capsule(0.012, 0.09, 3, 8), shade(L.shirt, 0.72), 'chest', M(s * 0.1, 1.17, 0.153, 0, s * 0.4, Math.PI / 2, 1, 1, 0.6));
    }
    // ตะเข็บแบ่งสีไหล่
    B.add(torus(0.209 * build, 0.006, 4, 25), shade(L.shirt, 0.7), 'chest', M(0, 1.2, 0, Math.PI / 2, 0, 0, 1, 0.74, 1));
  }
  // เข็มขัด หัวเข็มขัด
  if (L.outfit !== 'casual' && L.outfit !== 'cardigan') {
    B.add(torus(0.21, 0.028, 6, 25), '#2b2724', 'hips', M(0, 0.8, 0, Math.PI / 2, 0, 0, 1, 0.74, 1));
    B.add(new THREE.BoxGeometry(0.075, 0.05, 0.02), '#c7ced6', 'hips', M(0, 0.8, 0.163));
    B.add(new THREE.BoxGeometry(0.05, 0.028, 0.022), '#3a7bd5', 'hips', M(0, 0.8, 0.165));
    // กระเป๋าคาดเอว
    for (const s of [-1, 1]) B.add(capsule(0.04, 0.04, 4, 10), '#3a3430', 'hips', M(s * 0.2, 0.77, 0.06, 0, s * 0.5, 0, 1, 1, 0.75));
  }
  if (L.beltBottle) {
    B.add(cylinder(0.036, 0.036, 0.13, 10), '#d6ecfa', 'hips', M(0.2, 0.71, 0.1, 0, 0, 0.05));
    B.add(cylinder(0.03, 0.03, 0.05, 8), '#1e73d8', 'hips', M(0.2, 0.8, 0.1, 0, 0, 0.05));
    B.add(cylinder(0.037, 0.037, 0.04, 10), '#4fa3e3', 'hips', M(0.2, 0.69, 0.1, 0, 0, 0.05));
  }

  if (L.toolBelt) {
    B.add(capsule(0.05, 0.05, 4, 10), '#a0703c', 'hips', M(-0.19, 0.74, 0.08, 0, -0.5, 0, 1, 1, 0.75));
    B.add(capsule(0.045, 0.04, 4, 10), '#a0703c', 'hips', M(0.19, 0.74, 0.08, 0, 0.5, 0, 1, 1, 0.75));
    // ประแจ
    B.add(capsule(0.012, 0.15, 3, 6), '#b8c0cc', 'hips', M(-0.24, 0.82, 0.06, 0, 0, 0.15));
    B.add(torus(0.028, 0.011, 4, 8, Math.PI * 1.5), '#b8c0cc', 'hips', M(-0.25, 0.92, 0.06, 0, 0, Math.PI * 0.25));
    B.add(capsule(0.01, 0.1, 3, 6), '#e53935', 'hips', M(0.22, 0.8, 0.09, 0, 0, -0.1));
  }
  if (L.shoulderBag) {
    const sb = L.shoulderBag;
    // สายสะพายพาดไหล่ขวาลงไปสะโพกซ้าย
    B.add(capsule(0.016, 0.62, 3, 8), shade(sb, 1.1), byY('spine', 'chest', 1.0, 1.12), M(0.02, 1.05, 0.156, 0, 0, -0.62, 1, 1, 0.6));
    B.add(capsule(0.016, 0.5, 3, 8), shade(sb, 1.1), byY('spine', 'chest', 1.0, 1.12), M(0.02, 1.05, -0.156, 0, 0, 0.62, 1, 1, 0.6));
    B.add(capsule(0.09, 0.12, 6, 12), sb, 'hips', M(-0.25, 0.76, 0.02, 0, 0, Math.PI / 2, 1, 1.1, 0.5));
    B.add(sphere(1, 14, 10), shade(sb, 1.2), 'hips', M(-0.27, 0.8, 0.03, 0, 0, 0, 0.07, 0.07, 0.07 * 0.6));
    B.add(new THREE.BoxGeometry(0.04, 0.03, 0.02), '#c7ced6', 'hips', M(-0.3, 0.78, 0.06));
  }
  if (L.outfit === 'cardigan' || L.outfit === 'elder') {
    const cc = L.outer ?? '#f6b8c8';
    const elder = L.outfit === 'elder';
    const prof = refine([[0.222, elder ? 0.8 : 0.74], [0.218, 0.84], [0.212, 0.95], [0.216, 1.05], [0.226 * build, 1.16], [0.219 * build, 1.24], [0.19, 1.3], [0.13, 1.345]], 3);
    B.add(lathe(prof, 28, 0.38, Math.PI * 2 - 0.76), cc, torsoSkin, M(0, 0, 0, 0, 0, 0, 1, 1, 0.77));
    if (elder) for (const s of [-1, 1]) B.add(sphere(1, 12, 8), shade(cc, 0.85), 'spine', M(s * 0.12, 0.9, 0.17, 0, s * 0.45, 0, 0.06, 0.045, 0.012));
    if (elder) for (const y of [1.08, 0.98, 0.88]) B.add(sphere(0.01, 8, 6), '#d8c08a', y > 1.0 ? 'chest' : 'spine', M(-0.07, y, 0.165));
  }
  // เสื้อกั๊ก / เสื้อกาวน์ (ทับเสื้อ เปิดด้านหน้า)
  if (L.outfit === 'vest') {
    const vc = L.outer ?? '#ffc928';
    const prof = refine([[0.222, 0.84], [0.214, 0.95], [0.218, 1.05], [0.228 * build, 1.16], [0.22 * build, 1.24], [0.19, 1.3], [0.13, 1.34]], 3);
    B.add(lathe(prof, 28, 0.32, Math.PI * 2 - 0.64), (p) => (p.y > 0.96 && p.y < 1.0) || (p.y > 1.1 && p.y < 1.14) ? new THREE.Color('#e0e4ea') : new THREE.Color(vc), torsoSkin, M(0, 0, 0, 0, 0, 0, 1, 1, 0.76));
  }
  if (L.outfit === 'labcoat') {
    const cc = L.outer ?? '#f5f7fa';
    const prof = refine([[0.28, 0.5], [0.252, 0.62], [0.228, 0.78], [0.218, 0.9], [0.218, 1.05], [0.226 * build, 1.16], [0.219 * build, 1.24], [0.19, 1.3], [0.13, 1.345]], 3);
    const coatSkin = (p: THREE.Vector3): [BoneName, BoneName, number] => p.y < 0.98 ? ['hips', 'spine', sstep(0.86, 0.98, p.y)] : ['spine', 'chest', sstep(1.04, 1.16, p.y)];
    B.add(lathe(prof, 30, 0.36, Math.PI * 2 - 0.72), cc, coatSkin, M(0, 0, 0, 0, 0, 0, 1, 1, 0.78));
    // ปกเสื้อกาวน์
    for (const s of [-1, 1]) B.add(sphere(1, 12, 8), shade(cc, 0.93), 'chest', M(s * 0.085, 1.2, 0.158, 0.2, s * 0.35, s * -0.35, 0.05, 0.13, 0.014));
    for (const s of [-1, 1]) B.add(sphere(1, 12, 8), shade(cc, 0.9), 'hips', M(s * 0.17, 0.66, 0.17, 0, s * 0.5, 0, 0.07, 0.06, 0.012));
    B.add(capsule(0.008, 0.05, 3, 6), '#1e73d8', 'chest', M(-0.12, 1.15, 0.16, 0, 0, 0.05));
  }
  // บัตรประจำตัว + สายคล้องคอ
  if (L.badge) {
    const bx = -0.1, by = 1.06;
    B.add(capsule(0.006, 0.23, 3, 6), '#1e73d8', 'chest', M(bx * 0.5 - 0.035, (by + 1.33) / 2 + 0.03, 0.158, 0.25, 0, -0.32));
    B.add(capsule(0.006, 0.2, 3, 6), '#1e73d8', 'chest', M(bx * 0.5 + 0.045, (by + 1.33) / 2 + 0.03, 0.158, 0.25, 0, 0.25));
    B.add(new THREE.BoxGeometry(0.075, 0.098, 0.012), '#ffffff', 'chest', M(bx, by, 0.162, -0.05, 0, 0));
    B.add(new THREE.BoxGeometry(0.075, 0.028, 0.014), '#1e73d8', 'chest', M(bx, by + 0.035, 0.163, -0.05, 0, 0));
    B.add(sphere(0.014, 8, 6), '#f6cfa5', 'chest', M(bx, by - 0.008, 0.17, 0, 0, 0, 1, 1, 0.4));
  }
  // เป้สะพายหลัง
  if (L.backpack) {
    const bp = L.backpack;
    B.add(capsule(0.12, 0.17, 6, 14), bp, 'chest', M(0, 1.1, -0.215, 0, 0, 0, 1.3, 1, 0.62));
    B.add(sphere(1, 16, 10), shade(bp, 1.15), 'chest', M(0, 1.24, -0.215, -0.2, 0, 0, 0.16, 0.06, 0.09));
    B.add(capsule(0.07, 0.06, 4, 12), shade(bp, 0.85), 'chest', M(0, 1.02, -0.29, 0, 0, Math.PI / 2, 1, 1.4, 0.5));
    B.add(sphere(0.03, 12, 8), '#4fa3e3', 'chest', M(0, 1.14, -0.3, 0, 0, 0, 1, 1.3, 0.5));
    // สายเป้
    for (const s of [-1, 1]) {
      B.add(capsule(0.02, 0.34, 3, 8), shade(bp, 0.9), 'chest', M(s * 0.11, 1.12, 0.156, -0.08, 0, 0, 1, 1, 0.55));
      B.add(torus(0.1, 0.02, 4, 10, Math.PI), shade(bp, 0.9), 'chest', M(s * 0.12, 1.25, -0.02, 0, Math.PI / 2, 0, 1, 1, 0.9));
    }
  }

  // ---------------- แขน ----------------
  const shortSleeve = isCasual;
  for (const s of [-1, 1]) {
    const sx = s * 0.222;
    const up = (s < 0 ? 'upperArmL' : 'upperArmR') as BoneName;
    const fo = (s < 0 ? 'foreArmL' : 'foreArmR') as BoneName;
    const ha = (s < 0 ? 'handL' : 'handR') as BoneName;
    const armSkin = byY(fo, up, 0.97, 1.05);
    const sleeveC = L.outfit === 'labcoat' || L.outfit === 'cardigan' ? L.outer ?? '#ffffff' : L.outfit === 'vest' ? L.shirtAccent : isCasual ? L.shirt : L.shirtAccent;
    if (shortSleeve && L.outfit !== 'cardigan') {
      B.add(lathe(refine([[0.0, 1.355], [0.075, 1.335], [0.095, 1.28], [0.092, 1.16], [0.088, 1.12], [0.0, 1.115]], 2), 18), sleeveC, up, M(sx, 0, 0));
      B.add(lathe(refine([[0.0, 1.17], [0.06, 1.15], [0.058, 1.02], [0.052, 0.9], [0.046, 0.83], [0.0, 0.82]], 3), 16), skinC, armSkin, M(sx, 0, 0));
    } else {
      const refl = L.reflective && (L.outfit === 'uniform' || L.outfit === 'coverall');
      const sleeveFn = L.outfit === 'elder' ? (p: THREE.Vector3) => plaid(new THREE.Vector3(p.x * 3, p.y, p.z)) : sleeveC;
      if (refl) B.add(cylinder(0.081, 0.082, 0.035, 13, 1, true), '#e3e8ee', up, M(sx, 1.1, 0));
      B.add(lathe(refine([[0.0, 1.35], [0.068, 1.33], [0.082, 1.28], [0.08, 1.16], [0.075, 1.02], [0.07, 0.9], [0.072, 0.865], [0.0, 0.855]], 3), 18), sleeveFn, armSkin, M(sx, 0, 0));
      // ข้อมือเสื้อ
      B.add(torus(0.068, 0.013, 4, 11), shade(L.outfit === 'labcoat' || L.outfit === 'cardigan' ? L.outer ?? '#fff' : L.outfit === 'elder' ? L.shirtAccent : L.shirt, 0.85), fo, M(sx, 0.875, 0, Math.PI / 2, 0, 0));
      // ข้อมือ
      B.add(cylinder(0.045, 0.05, 0.06, 8), skinC, fo, M(sx, 0.83, 0));
    }
    // มือ (กำหลวม ๆ + นิ้วโป้ง)
    const hw = REST_WORLD[ha];
    const handC = L.gloves ?? skinC;
    if (L.gloves) B.add(cylinder(0.058, 0.05, 0.07, 8), shade(L.gloves, 0.85), fo, M(sx, 0.83, 0));
    B.add(sphere(1, 16, 12), handC, ha, M(hw.x, hw.y - 0.06, hw.z + 0.005, 0, 0, 0, 0.055, 0.07, 0.05));
    B.add(capsule(0.022, 0.03, 4, 8), handC, ha, M(hw.x - s * 0.012, hw.y - 0.11, hw.z + 0.025, 0.25, 0, 0, 1.2, 1, 1));
    B.add(capsule(0.019, 0.035, 4, 8), handC, ha, M(hw.x - s * 0.042, hw.y - 0.045, hw.z + 0.03, 0.3, 0, s * 0.6));
    // นาฬิกาข้อมือ (ผู้เล่น)
    if (s < 0 && L.watch) B.add(torus(0.048, 0.013, 4, 10), '#2b3a55', fo, M(sx, 0.835, 0, Math.PI / 2, 0, 0, 1, 1, 0.9));
  }

  // ---------------- ขา ----------------
  for (const s of [-1, 1]) {
    const x = s * 0.105;
    const th = (s < 0 ? 'thighL' : 'thighR') as BoneName;
    const sh = (s < 0 ? 'shinL' : 'shinR') as BoneName;
    const ft = (s < 0 ? 'footL' : 'footR') as BoneName;
    const pc = L.outfit === 'casual' ? L.pants : L.pants;
    if (L.shorts) {
      B.add(lathe(refine([[0.0, 0.8], [0.108, 0.78], [0.122, 0.7], [0.12, 0.56], [0.118, 0.5], [0.0, 0.49]], 3), 18), pc, th, M(x, 0, 0));
      B.add(lathe(refine([[0.0, 0.56], [0.078, 0.55], [0.074, 0.44], [0.062, 0.3], [0.06, 0.2], [0.062, 0.17], [0.0, 0.16]], 3), 16),
        (p) => new THREE.Color(p.y < 0.3 && L.socks ? L.socks : skinC), byY(sh, th, 0.38, 0.48), M(x, 0, 0));
    } else {
      const refl = L.reflective;
      B.add(lathe(refine([[0.0, 0.8], [0.105, 0.78], [0.118, 0.7], [0.11, 0.55], [0.1, 0.44], [0.094, 0.3], [0.098, 0.2], [0.1, 0.17], [0.0, 0.16]], 4), 18),
        (p) => (p.y < 0.215 ? shade(pc, 0.8) : new THREE.Color(pc)), byY(sh, th, 0.38, 0.48), M(x, 0, 0));
      if (refl) B.add(cylinder(0.099, 0.1, 0.045, 14, 1, true), '#e3e8ee', sh, M(x, 0.315, 0));
    }
    // กระเป๋าคาร์โก
    if (!L.shorts && (L.outfit === 'uniform' || L.outfit === 'vest' || L.outfit === 'coverall')) {
      B.add(sphere(1, 14, 10), shade(pc, 0.86), th, M(x + s * 0.1, 0.56, 0.01, 0, s * 1.35, 0, 0.07, 0.085, 0.022));
      B.add(capsule(0.012, 0.11, 3, 8), shade(pc, 0.75), th, M(x + s * 0.104, 0.625, 0.01, 0, s * 1.35, Math.PI / 2, 1, 1, 0.7));
      // แถบเข่า
      B.add(sphere(1, 12, 8), shade(pc, 0.9), byY(sh, th, 0.38, 0.48), M(x, 0.43, 0.085, 0, 0, 0, 0.07, 0.05, 0.03));
    }
    // รองเท้าบูท
    const fw = REST_WORLD[ft];
    const shoe = L.shoes;
    const sneaker = !!L.shorts || L.outfit === 'labcoat';
    if (!sneaker) {
      B.add(cylinder(0.098, 0.105, 0.12, 11), shoe, sh, M(x, 0.16, -0.005));
      B.add(cylinder(0.104, 0.104, 0.02, 11, 1, true), '#3a7bd5', sh, M(x, 0.2, -0.005));
    } else B.add(cylinder(0.075, 0.08, 0.08, 10), shoe, sh, M(x, 0.14, -0.005));
    B.add(sphere(1, 18, 12), shoe, ft, M(x, fw.y - 0.02, fw.z + 0.045, 0, 0, 0, 0.11, 0.085, 0.165));
    B.add(sphere(1, 14, 10), shade(shoe, 1.18), ft, M(x, fw.y - 0.005, fw.z + 0.13, 0, 0, 0, 0.085, 0.06, 0.07));
    B.add(cylinder(1, 1, 1, 13), sneaker ? '#f5f5f5' : '#2a2420', ft, M(x, 0.022, fw.z + 0.045, 0, 0, 0, 0.115, 0.044, 0.175));
    B.add(capsule(0.01, 0.07, 3, 6), '#e6e0d8', ft, M(x, fw.y + 0.04, fw.z + 0.11, 0.6, 0, Math.PI / 2));
  }

  // ---------------- ของในมือ ----------------
  const held = L.held ?? 'none';
  const pl = REST_WORLD.propL;
  if (held === 'tablet') {
    B.add(new THREE.BoxGeometry(0.17, 0.23, 0.018), '#1d3a6e', 'propL', M(pl.x + 0.02, pl.y - 0.03, pl.z + 0.02, 0, 0, 0));
    B.add(new THREE.BoxGeometry(0.145, 0.19, 0.004), '#4fc3f7', 'propL', M(pl.x + 0.02, pl.y - 0.03, pl.z + 0.031));
    B.add(sphere(0.025, 10, 8), '#ffffff', 'propL', M(pl.x + 0.02, pl.y - 0.02, pl.z + 0.034, 0, 0, 0, 1, 1.3, 0.2));
  } else if (held === 'radio') {
    B.add(new THREE.BoxGeometry(0.06, 0.13, 0.04), '#263238', 'propL', M(pl.x, pl.y - 0.02, pl.z + 0.02));
    B.add(cylinder(0.006, 0.006, 0.09, 8), '#111111', 'propL', M(pl.x + 0.018, pl.y + 0.09, pl.z + 0.02));
    B.add(new THREE.BoxGeometry(0.04, 0.03, 0.004), '#7cb342', 'propL', M(pl.x, pl.y + 0.02, pl.z + 0.042));
  } else if (held === 'bottle') {
    B.add(cylinder(0.035, 0.035, 0.13, 10), '#cfe9f7', 'propL', M(pl.x, pl.y - 0.01, pl.z + 0.02));
    B.add(cylinder(0.03, 0.03, 0.04, 8), '#26c6da', 'propL', M(pl.x, pl.y + 0.07, pl.z + 0.02));
  } else if (held === 'tote') {
    B.add(new THREE.BoxGeometry(0.2, 0.22, 0.05), '#efe3c4', 'propL', M(pl.x, pl.y - 0.2, pl.z + 0.01));
    B.add(sphere(1, 10, 8), '#6dbb5a', 'propL', M(pl.x, pl.y - 0.2, pl.z + 0.037, 0, 0, 0.6, 0.04, 0.06, 0.01));
    B.add(torus(0.06, 0.008, 4, 10, Math.PI), '#d8c79f', 'propL', M(pl.x, pl.y - 0.09, pl.z + 0.01));
  } else if (held === 'clipboard') {
    B.add(new THREE.BoxGeometry(0.16, 0.22, 0.012), '#8d6e63', 'propL', M(pl.x + 0.02, pl.y - 0.03, pl.z + 0.02));
    B.add(new THREE.BoxGeometry(0.13, 0.17, 0.004), '#fafafa', 'propL', M(pl.x + 0.02, pl.y - 0.045, pl.z + 0.028));
    B.add(new THREE.BoxGeometry(0.06, 0.02, 0.016), '#9e9e9e', 'propL', M(pl.x + 0.02, pl.y + 0.075, pl.z + 0.026));
  }
  // ขวดตัวอย่างน้ำในมือขวา (แสดงเฉพาะตอนตรวจตัวอย่าง)
  const pr = REST_WORLD.propR;
  B.add(cylinder(0.04, 0.04, 0.14, 11), '#bfe3f7', 'propR', M(pr.x, pr.y + 0.01, pr.z + 0.02));
  B.add(cylinder(0.034, 0.034, 0.045, 8), '#1e73d8', 'propR', M(pr.x, pr.y + 0.1, pr.z + 0.02));
  B.add(cylinder(0.041, 0.041, 0.06, 11), '#4fa3e3', 'propR', M(pr.x, pr.y - 0.025, pr.z + 0.02));

  return B.build();
}

/** สร้างตัวละครทรงโค้งมนจาก CharacterLook (มี 2 ระดับรายละเอียด ใช้โครงกระดูกร่วมกัน) */
export function buildProceduralBody(look: CharacterLook): ProceduralBody {
  // ---------------- Skeleton ----------------
  const bones: THREE.Bone[] = BONES.map((name) => { const b = new THREE.Bone(); b.name = name; return b; });
  const rest: THREE.Vector3[] = [];
  BONES.forEach((name, i) => {
    const [p, x, y, z] = REST[name];
    bones[i].position.set(x, y, z);
    rest.push(new THREE.Vector3(x, y, z));
    if (p) bones[BI[p]].add(bones[i]);
  });
  const root = new THREE.Group();
  root.name = 'procedural-root';
  root.add(bones[0]);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const mk = (low: boolean) => {
    const m = new THREE.SkinnedMesh(buildGeometry(look, low), bodyMaterial);
    m.name = low ? 'procedural-character-low' : 'procedural-character';
    m.castShadow = true;
    m.receiveShadow = false; // ไม่รับเงาตัวเอง (หมวกจะไม่ทำให้ใบหน้ามืด)
    m.bind(skeleton, new THREE.Matrix4());
    // ขอบเขตกว้างพอสำหรับทุกท่า (ป้องกันตัวละครหายตอนอยู่ขอบจอ)
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.0, 0), 1.6);
    m.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -0.2, -1), new THREE.Vector3(1, 2.4, 1));
    return m;
  };
  const mesh = mk(false);
  const low = mk(true);
  // LOD: ใกล้กล้องใช้รุ่นละเอียด ไกลออกไปใช้รุ่นโพลิกอนต่ำ
  const lod = new THREE.LOD();
  lod.addLevel(mesh, 0);
  lod.addLevel(low, 16);
  root.add(lod);

  // โลโก้หมวก (ชิ้นแยก ติดกับ bone หัว)
  const HCY = REST_WORLD.head.y + 0.26;
  if ((look.headwear === 'helmet' || look.headwear === 'cap') && look.logo) {
    const helmet = look.headwear === 'helmet';
    const g = helmet ? new THREE.SphereGeometry(0.356, 16, 8, Math.PI / 2 - 0.42, 0.84, Math.PI * 0.2, Math.PI * 0.2)
      : new THREE.SphereGeometry(0.336, 16, 8, Math.PI / 2 - 0.4, 0.8, Math.PI * 0.14, Math.PI * 0.26);
    const lm = new THREE.Mesh(g, logoMaterial());
    const hwp = REST_WORLD.head;
    lm.position.set(0, HCY + (helmet ? 0.04 : 0.05) - hwp.y, helmet ? -0.005 : -0.01);
    lm.rotation.x = helmet ? -0.06 : -0.08;
    lm.scale.set(1.04, helmet ? 0.95 : 0.85, helmet ? 1.08 : 1.05);
    lm.name = 'helmet-logo';
    bones[BI.head].add(lm);
  }

  return { root, mesh, low, bones, rest };
}
