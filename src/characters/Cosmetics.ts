import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shopItem, type Tint } from '../config/shop';
import type { Outfit } from '../core/Wardrobe';
import { vcMaterial } from '../assets/GLBAssets';

/**
 * ของแต่งตัวจากร้าน บนโมเดล GLB ของผู้เล่นและ Aqua
 * - สี: เปลี่ยนเฉพาะช่วงสีเดิม (หมวกเหลือง / ชุดน้ำเงิน / ตัวฟ้า) ใน shader จึงคงลวดลายและแสงเงาของ texture
 * - ของสวม: mesh เดียวต่อชิ้น (vertex colour) ผูกกับกระดูกด้วยท่า bind จึงขยับตามแอนิเมชันโดยไม่ขึ้นกับท่าตอนติด
 * พิกัดของของสวมใช้หน่วย "ความสูงตัวละคร = 1" จุดเริ่มที่พื้นกลางตัว หันหน้าไป +Z
 */

/* ---------------------------- สี ---------------------------- */
interface TintUniforms { uTintA: { value: THREE.Vector4 }; uTintB: { value: THREE.Vector4 }; uTintY: { value: THREE.Vector4 } }

const TINT_FN = `
uniform vec4 uTintA, uTintB; uniform vec4 uTintY; varying float vTintY;
vec3 tintToHsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)), d/(q.x+1e-6), q.x); }
vec3 tintToRgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
float tintBand(float h, float lo, float hi){ return smoothstep(lo-.02,lo+.02,h)*(1.-smoothstep(hi-.02,hi+.02,h)); }
vec3 tintApply(vec3 lin){
  vec3 s=pow(max(lin,vec3(0.)),vec3(1./2.2)); vec3 h=tintToHsv(s);
  float a=uTintA.w*tintBand(h.x,.10,.19)*smoothstep(.3,.5,h.y)*step(uTintY.x,vTintY);
  float b=uTintB.w*tintBand(h.x,.50,.72)*smoothstep(.36,.54,h.y)*step(uTintY.y,vTintY)*step(vTintY,uTintY.z);
  vec3 ca=tintToRgb(vec3(uTintA.x,clamp(h.y*uTintA.y,0.,1.),pow(h.z,uTintA.z)));
  vec3 cb=tintToRgb(vec3(uTintB.x,clamp(h.y*uTintB.y,0.,1.),pow(h.z,uTintB.z)));
  return pow(mix(mix(s,ca,a),cb,b),vec3(2.2));
}`;

const setTint = (v: THREE.Vector4, t?: Tint) => { if (t) v.set(t.hue, t.sat, t.gamma, 1); else v.w = 0; };

/** เปลี่ยนสีของ mesh: a = ช่วงสีเหลือง (หมวก), b = ช่วงสีน้ำเงิน/ฟ้า; y = [a ต่ำสุด, b ต่ำสุด, b สูงสุด] เทียบความสูงตัว 0..1 */
function tintMesh(mesh: THREE.Mesh, a: Tint | undefined, b: Tint | undefined, y: [number, number, number]) {
  let u = mesh.userData.tint as TintUniforms | undefined;
  if (!u) {
    if (!a && !b) return;
    u = { uTintA: { value: new THREE.Vector4() }, uTintB: { value: new THREE.Vector4() }, uTintY: { value: new THREE.Vector4(...y, 0) } };
    const uniforms = u;
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    // วัสดุถูกใช้ร่วมกันระหว่างตัวที่ clone จากไฟล์เดียวกัน จึงแยกเฉพาะตัวที่แต่งสี (texture ยังใช้ร่วมกัน)
    const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
    const toY = `(position.y - ${box.min.y.toFixed(5)}) / ${(box.max.y - box.min.y).toFixed(5)}`;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTintY;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvTintY = ${toY};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TINT_FN}`).replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = tintApply(diffuseColor.rgb);');
    };
    mat.customProgramCacheKey = () => `tint|${toY}`;
    mesh.material = mat;
    mesh.userData.tint = u;
  }
  setTint(u.uTintA.value, a);
  setTint(u.uTintB.value, b);
}

/* ---------------------------- ของสวม ---------------------------- */
type Part = { g: THREE.BufferGeometry; c: string; p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number] };

function build(parts: Part[]): THREE.Mesh {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  const geos = parts.map(({ g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] }) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    n.applyMatrix4(m.compose(new THREE.Vector3(...p), q.setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    col.set(c);
    const a = new Float32Array(n.getAttribute('position').count * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = col.r; a[i + 1] = col.g; a[i + 2] = col.b; }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return n;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), vcMaterial('soft'));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
/** ขยับของสวมเอง (ใบพัด ปีก ลูกโป่ง) โดยไม่ต้องต่อเข้า game loop */
function animate(m: THREE.Mesh, f: (t: number) => void) { m.onBeforeRender = () => f(performance.now() / 1000); return m; }

const ball = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const GOLD = '#ffc531';

const BUILDERS: Record<string, () => THREE.Object3D> = {
  // จุด (0,0,0) = กลางหมวกที่ระดับขอบ, ยอดหมวกอยู่ที่ y ≈ 0.14
  top_flower: () => {
    const parts: Part[] = [{ g: new THREE.TorusGeometry(0.158, 0.013, 8, 36), c: '#4caf50', r: [Math.PI / 2, 0, 0], p: [0, 0.035, 0] }];
    const cols = ['#ff8fbf', '#fff3f8', '#ffd54f', '#ff7043', '#ba8cf5'];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, x = Math.sin(a) * 0.166, z = Math.cos(a) * 0.166;
      for (let k = 0; k < 5; k++) {
        const b = (k / 5) * Math.PI * 2;
        const lx = Math.cos(b) * 0.02;
        parts.push({ g: ball(0.0155, 8, 6), c: cols[i % cols.length], p: [x + Math.cos(a) * lx, 0.038 + Math.sin(b) * 0.02, z - Math.sin(a) * lx] });
      }
      parts.push({ g: ball(0.012, 8, 6), c: i % 5 === 2 ? '#8d5524' : '#ffca28', p: [x * 1.07, 0.038, z * 1.07] });
    }
    return build(parts);
  },
  top_cat: () => build([-1, 1].flatMap((s): Part[] => [
    { g: new THREE.ConeGeometry(0.052, 0.11, 18), c: '#5b4037', p: [s * 0.082, 0.15, 0.0], r: [0, 0, -s * 0.38], s: [1, 1, 0.55] },
    { g: new THREE.ConeGeometry(0.034, 0.078, 18), c: '#ff9ebb', p: [s * 0.081, 0.146, 0.017], r: [0, 0, -s * 0.38], s: [1, 1, 0.5] },
  ])),
  top_propeller: () => {
    const g = new THREE.Group();
    g.add(build([
      { g: new THREE.CylinderGeometry(0.03, 0.045, 0.02, 18), c: '#e53935', p: [0, 0.145, 0] },
      { g: new THREE.CylinderGeometry(0.007, 0.007, 0.06, 10), c: '#90a4ae', p: [0, 0.18, 0] },
    ]));
    const blades = build([
      { g: ball(0.016), c: '#ffca28' },
      { g: ball(1, 16, 8), c: '#e53935', p: [0.07, 0, 0], r: [0.3, 0, 0], s: [0.062, 0.005, 0.024] },
      { g: ball(1, 16, 8), c: '#1e88e5', p: [-0.07, 0, 0], r: [-0.3, 0, 0], s: [0.062, 0.005, 0.024] },
    ]);
    blades.position.y = 0.212;
    g.add(animate(blades, (t) => { blades.rotation.y = t * 9; }));
    return g;
  },
  top_crown: () => {
    const parts: Part[] = [
      { g: new THREE.CylinderGeometry(0.142, 0.136, 0.05, 40, 1, true), c: GOLD, p: [0, 0.1, 0] },
      { g: new THREE.TorusGeometry(0.137, 0.009, 8, 40), c: '#ffdf7e', p: [0, 0.076, 0], r: [Math.PI / 2, 0, 0] },
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      parts.push({ g: new THREE.ConeGeometry(0.05, 0.075, 4), c: GOLD, p: [x * 0.141, 0.155, z * 0.141], r: [0, a, 0], s: [1, 1, 0.22] });
      parts.push({ g: ball(0.013, 10, 8), c: '#fff3c4', p: [x * 0.142, 0.196, z * 0.142] });
      parts.push({ g: ball(0.013, 10, 8), c: ['#29b6f6', '#ef5350'][i % 2], p: [x * 0.142, 0.103, z * 0.142] });
    }
    const m = build(parts);
    m.position.y = -0.018;
    // ด้านในของวงมงกุฎต้องมองเห็นด้วย (ท่อเปิด)
    m.material = (m.material as THREE.MeshStandardMaterial).clone();
    (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    return m;
  },
  // จุด (0,0,0) = กลางหลังระดับสะบัก
  back_balloon: () => {
    const string = build([{ g: new THREE.CylinderGeometry(0.003, 0.003, 0.62, 6), c: '#eceff1', p: [0, 0.31, 0] }]);
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 20; i++) { const t = Math.PI - (i / 20) * Math.PI; pts.push(new THREE.Vector2(Math.max(0.0001, Math.sin(t) * Math.pow(Math.sin(t / 2), 1.3) * 0.125), Math.cos(t) * 0.125)); }
    const drop = build([
      { g: new THREE.LatheGeometry(pts, 24), c: '#4fc3f7', p: [0, 0.73, 0] },
      { g: ball(0.018), c: '#ffffff', p: [-0.045, 0.74, 0.085], s: [0.8, 1.5, 0.5] },
      { g: ball(0.012), c: '#0d3a5c', p: [-0.03, 0.7, 0.104], s: [1, 1.3, 0.5] },
      { g: ball(0.012), c: '#0d3a5c', p: [0.03, 0.7, 0.104], s: [1, 1.3, 0.5] },
      { g: new THREE.TorusGeometry(0.018, 0.004, 6, 12, Math.PI), c: '#0d3a5c', p: [0, 0.68, 0.107], r: [0, 0, Math.PI] },
    ]);
    const g = new THREE.Group();
    g.add(string, drop);
    g.position.x = 0.1;
    g.rotation.z = -0.22;
    const wrap = new THREE.Group();
    wrap.add(g);
    animate(string, (t) => { g.rotation.z = -0.22 + Math.sin(t * 1.6) * 0.06; g.rotation.x = Math.sin(t * 1.1) * 0.05; });
    return wrap;
  },
  back_wings: () => {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const wing = build([
        { g: ball(1, 20, 12), c: '#4fc3f7', p: [s * 0.15, 0.09, 0], r: [0, 0, s * 0.65], s: [0.16, 0.085, 0.008] },
        { g: ball(1, 20, 12), c: '#b3e5fc', p: [s * 0.16, 0.1, 0], r: [0, 0, s * 0.65], s: [0.11, 0.052, 0.013] },
        { g: ball(1, 18, 10), c: '#26a6e0', p: [s * 0.11, -0.055, 0], r: [0, 0, -s * 0.55], s: [0.11, 0.06, 0.008] },
        { g: ball(1, 18, 10), c: '#b3e5fc', p: [s * 0.115, -0.06, 0], r: [0, 0, -s * 0.55], s: [0.072, 0.034, 0.013] },
        { g: ball(0.014), c: '#ffffff', p: [s * 0.225, 0.16, 0] },
      ]);
      g.add(animate(wing, (t) => { wing.rotation.y = s * (0.35 + Math.sin(t * 5) * 0.28); }));
    }
    return g;
  },
  // Aqua: จุด (0,0,0) = แกนตัวที่ความสูง 0.86 (ใต้ปลายหยดน้ำ)
  aqua_bow: () => build([
    ...[-1, 1].map((s): Part => ({ g: new THREE.ConeGeometry(0.065, 0.12, 18), c: '#e53935', p: [s * 0.062, 0.05, 0.1], r: [0, 0, s * Math.PI / 2], s: [1, 1, 0.55] })),
    { g: ball(0.03), c: '#b71c1c', p: [0, 0.05, 0.108] },
  ]),
  aqua_ngob: () => build([
    { g: new THREE.ConeGeometry(0.27, 0.16, 32), c: '#e8c77e', p: [0, 0.1, -0.02] },
    { g: new THREE.TorusGeometry(0.262, 0.012, 8, 40), c: '#b98a44', p: [0, 0.022, -0.02], r: [Math.PI / 2, 0, 0] },
    { g: new THREE.TorusGeometry(0.175, 0.006, 6, 36), c: '#c89b55', p: [0, 0.079, -0.02], r: [Math.PI / 2, 0, 0] },
    { g: new THREE.TorusGeometry(0.09, 0.006, 6, 30), c: '#c89b55', p: [0, 0.129, -0.02], r: [Math.PI / 2, 0, 0] },
  ]),
  aqua_helmet: () => build([
    { g: new THREE.SphereGeometry(0.165, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), c: '#ffca28', p: [0, 0.01, -0.02], s: [1, 1.05, 1] },
    { g: new THREE.CylinderGeometry(0.2, 0.205, 0.014, 32), c: '#ffb300', p: [0, 0.012, 0] },
    { g: new THREE.TorusGeometry(0.166, 0.013, 8, 24, Math.PI), c: '#ffb300', p: [0, 0.01, -0.02], r: [0, Math.PI / 2, 0], s: [1, 1.05, 1] },
    { g: ball(0.03), c: '#1e88e5', p: [0, 0.085, 0.13], s: [1, 1.2, 0.5] },
  ]),
};

const ATTACH = 'shop-attachment';
function clearAttachments(root: THREE.Object3D) {
  const old: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.name === ATTACH) old.push(o); });
  for (const o of old) { o.removeFromParent(); o.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); }
}
const make = (id: string | undefined, matrix: THREE.Matrix4) => {
  const b = id ? BUILDERS[id] : undefined;
  if (!b) return null;
  const holder = new THREE.Group();
  holder.name = ATTACH;
  holder.add(b());
  holder.matrixAutoUpdate = false;
  holder.matrix.copy(matrix);
  return holder;
};

/** โมเดลของสวม 1 ชิ้น (ใช้วาดรูปบนการ์ดในร้าน) */
export const cosmeticMesh = (id: string) => BUILDERS[id]?.() ?? null;

/** จุดติดของสวม (หน่วยความสูงตัว = 1) ต่างกันตามโมเดล: ผู้เล่นชายมีเป้หลัง ผู้เล่นหญิงหมวกใหญ่กว่าเล็กน้อย */
const FIT: Record<string, { top: [number, number, number]; topScale: number; back: [number, number, number] }> = {
  player: { top: [0, 0.86, 0.005], topScale: 1, back: [0, 0.6, -0.16] },
  player_female: { top: [0.004, 0.86, -0.008], topScale: 1.07, back: [0, 0.58, -0.125] },
};

/** แต่งตัวผู้เล่น: เรียกซ้ำได้ทุกครั้งที่เปลี่ยนชุด */
export function dressPlayer(model: THREE.Object3D, configId: string, outfit: Outfit) {
  let skin: THREE.SkinnedMesh | null = null;
  model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin ??= o as THREE.SkinnedMesh; });
  const fit = FIT[configId];
  if (!skin || !fit) return;
  const mesh = skin as THREE.SkinnedMesh;
  clearAttachments(model);
  tintMesh(mesh, shopItem(outfit.helmet)?.tint, shopItem(outfit.suit)?.tint, [0.74, 0, 0.74]);
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!, H = box.max.y - box.min.y;
  const attach = (id: string | undefined, bone: string, p: [number, number, number], k: number) => {
    const i = mesh.skeleton.bones.findIndex((b) => b.name === bone);
    if (i < 0) return;
    const at = new THREE.Matrix4().makeScale(H * k, H * k, H * k).setPosition(p[0] * H, box.min.y + p[1] * H, p[2] * H);
    const o = make(id, mesh.skeleton.boneInverses[i].clone().multiply(at));
    if (o) mesh.skeleton.bones[i].add(o);
  };
  attach(outfit.top, 'Head', fit.top, fit.topScale);
  attach(outfit.back, 'UpperChest', fit.back, 1);
}

/** คืนหน่วยความจำของตัวละครในหน้าร้านเมื่อปิดหน้าต่าง (geometry/texture ของโมเดลใช้ร่วมกับในเกม จึงไม่ลบ) */
export function undress(model: THREE.Object3D) {
  clearAttachments(model);
  model.traverse((o) => { if (o.userData.tint) ((o as THREE.Mesh).material as THREE.Material).dispose(); });
}

/** แต่งตัว Aqua (โมเดล Meshy ไม่มีกระดูก) model = ฉากของ GLB ที่ clone แล้ว */
export function dressAqua(model: THREE.Object3D, outfit: Outfit) {
  clearAttachments(model);
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) tintMesh(m, undefined, shopItem(outfit.aquaColor)?.tint, [0, 0.39, 1]); });
  let box = model.userData.shopBox as THREE.Box3 | undefined;
  if (!box) {
    // กรอบของโมเดลในพิกัดของ model เอง (ไม่รวมขนาด/ตำแหน่งที่เกมกำลังขยับ)
    box = new THREE.Box3();
    model.updateMatrixWorld(true);
    const inv = model.matrixWorld.clone().invert(), b = new THREE.Box3();
    model.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.computeBoundingBox(); box!.union(b.copy(m.geometry.boundingBox!).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); });
    model.userData.shopBox = box;
  }
  const H = box.max.y - box.min.y;
  const o = make(outfit.aquaHat, new THREE.Matrix4().makeScale(H, H, H).setPosition(0, box.min.y + 0.86 * H, 0));
  if (o) model.add(o);
}
