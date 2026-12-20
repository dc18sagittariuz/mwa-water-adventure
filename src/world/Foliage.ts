import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { waterUniforms } from './WaterShader';
import { mulberry32 } from '../core/math';

/**
 * พืชพรรณสไตล์การ์ตูน (instanced ทั้งหมด เพื่อประสิทธิภาพ)
 * - ต้นไม้พุ่มกลมหลายก้อน 2 แบบ, สน 2 แบบ, พุ่มไม้ (ไม่ซ้ำหน้าตากันด้วยการสุ่มสี/ขนาด/การหมุน)
 * - shading แบบ smooth + ไล่สีจากโคนเข้มไปยอดสว่าง (ambient occlusion แบบอบ)
 * - ลมพัดใบไม้/หญ้าไหวด้วย vertex shader (ใช้เวลา uTime ร่วมกับน้ำ)
 */

export interface TreeSpot { x: number; y: number; z: number; s: number; type: 0 | 1 | 2; rot: number }

/** ใส่สีไล่ระดับตามความสูง (ล่างเข้ม บนสว่าง) */
function gradient(g: THREE.BufferGeometry, y0: number, y1: number, low: number, high: number, jitter = 0, seed = 1) {
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const rnd = mulberry32(seed);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    const v = low + (high - low) * t + (rnd() - 0.5) * jitter;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** ก้อนพุ่มใบ: icosphere บิดเล็กน้อยให้ดูเป็นธรรมชาติ */
function blob(r: number, x: number, y: number, z: number, seed: number, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position');
  const rnd = mulberry32(seed);
  const v = new THREE.Vector3();
  // ขยับจุดยอดที่ตำแหน่งเดียวกันไปพร้อมกัน (ไม่ให้ผิวแตก)
  const moved = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let k = moved.get(key);
    if (k === undefined) { k = 0.88 + rnd() * 0.22; moved.set(key, k); }
    v.multiplyScalar(k);
    p.setXYZ(i, v.x + x, v.y * 0.9 + y, v.z + z);
  }
  const merged = mergeVertices(g);
  merged.computeVertexNormals();
  return merged;
}

function mergeVertices(g: THREE.BufferGeometry) {
  // IcosahedronGeometry ไม่มี index: รวมจุดซ้ำเพื่อให้ normal เรียบ
  const p = g.getAttribute('position');
  const map = new Map<string, number>();
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let k = map.get(key);
    if (k === undefined) { k = pos.length / 3; map.set(key, k); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(k);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  g.dispose();
  return out;
}

function strip(g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
}
const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(strip), false)!;

/** ตำแหน่งที่กล้องมองอยู่ (ผู้เล่น) อัปเดตทุกเฟรมจาก World.followSun ใช้ทำต้นไม้โปร่งเมื่อบังกล้อง */
export const foliageUniforms = {
  uFocus: { value: new THREE.Vector3(0, -1000, 0) },
  // ไล่เฉดใบไม้ 3 ระดับ (พาเลต v10): เงาเขียวอมฟ้า → เขียวธรรมชาติ → เขียวพาสเทล
  uLeafShade: { value: new THREE.Color('#367d62') },
  uLeafMid: { value: new THREE.Color('#65ae62') },
  uLeafLight: { value: new THREE.Color('#a8cf78') },
};

export interface FoliageOpts {
  /**
   * ทำให้พุ่มใบดูกลมมน (soft low poly): ผสม normal ของผิวกับ normal ทรงกลมรอบจุดกลางพุ่ม
   * ค่า = ความสูงจุดกลางพุ่มในพิกัดโมเดล (เมตร), 0 = ปิด
   */
  crown?: number;
  /** ความแรงของการทำให้กลม 0..1 */
  round?: number;
  /** รัศมีพุ่มในพิกัดโมเดล: ต้นไม้ที่บังระหว่างกล้องกับผู้เล่นจะโปร่งลง (0 = ปิด) */
  fadeRadius?: number;
  /** ปรับสีเขียวของใบเข้าหาพาเลต 3 เฉด + ลดความสดลง ~20% (0 = ปิด) */
  ramp?: number;
}

/** วัสดุใบไม้ที่ไหวตามลม (sway: ความแรง, above: เริ่มไหวที่ความสูง) */
export function windMaterial(color: string, sway: number, above: number, roughness = 0.8, opts: FoliageOpts = {}) {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness });
  const crown = opts.crown ?? 0, round = opts.round ?? 0.65, fadeR = opts.fadeRadius ?? 0, ramp = opts.ramp ?? 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterUniforms.uTime;
    Object.assign(sh.uniforms, foliageUniforms);
    sh.uniforms.uCrown = { value: crown };
    sh.uniforms.uRound = { value: round };
    sh.uniforms.uFadeR = { value: fadeR };
    sh.uniforms.uRamp = { value: ramp };
    sh.vertexShader = 'uniform float uTime;\nuniform float uCrown;\nuniform float uRound;\nuniform float uFadeR;\nuniform vec3 uFocus;\nvarying float vFade;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      if (uCrown > 0.0) {
        vec3 sp = position - vec3(0.0, uCrown, 0.0);
        float sl = length(sp);
        float k = uRound * smoothstep(uCrown * 0.35, uCrown * 0.8, position.y);
        if (sl > 0.001) objectNormal = normalize(mix(objectNormal, sp / sl, k));
      }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vFade = 0.0;
      {
        vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          // ต้นไม้บังกล้อง: ระยะแนวราบจากลำต้นถึงเส้นกล้อง→ผู้เล่น ถ้าใกล้กว่ารัศมีพุ่มและอยู่หน้าผู้เล่น จะโปร่ง
          if (uFadeR > 0.0) {
            vec2 c = (modelMatrix * vec4(ip, 1.0)).xz;
            vec2 A = cameraPosition.xz, ab = uFocus.xz - A;
            float L2 = max(dot(ab, ab), 0.01);
            float t = dot(c - A, ab) / L2;
            float dist = length(c - (A + ab * clamp(t, 0.0, 1.0)));
            float r = uFadeR * length(instanceMatrix[0].xyz);
            vFade = (1.0 - smoothstep(r * 0.75, r * 1.25, dist)) * (1.0 - smoothstep(0.82, 0.98, t)) * step(-0.2, t);
          }
        #endif
        float h = max(0.0, position.y - ${above.toFixed(2)});
        float ph = ip.x * 0.37 + ip.z * 0.23;
        float w = sin(uTime * 1.6 + ph) * 0.6 + sin(uTime * 2.7 + ph * 1.7) * 0.4;
        transformed.x += w * ${sway.toFixed(3)} * h;
        transformed.z += cos(uTime * 1.3 + ph) * ${(sway * 0.6).toFixed(3)} * h;
      }`);
    sh.fragmentShader = 'uniform float uRamp;\nuniform vec3 uLeafShade;\nuniform vec3 uLeafMid;\nuniform vec3 uLeafLight;\nvarying float vFade;\nfloat fBayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      // โปร่งแบบ dither (ไม่ต้องเรียงลำดับวัตถุโปร่งใส เงายังอยู่ครบ)
      if (vFade > 0.01) {
        float b = fBayer2(0.5 * gl_FragCoord.xy) * 0.25 + fBayer2(gl_FragCoord.xy);
        if (b < vFade * 0.82) discard;
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uRamp > 0.0) {
        vec3 c0 = diffuseColor.rgb;
        float l = dot(c0, vec3(0.299, 0.587, 0.114));
        // ส่วนที่เป็นสีเขียว (ใบไม้) เท่านั้น ลำต้น/ดอกสีชมพู-ส้มคงสีเดิม
        float green = smoothstep(0.0, 0.05, c0.g - max(c0.r, c0.b) * 0.95);
        float t = smoothstep(0.015, 0.3, l);
        vec3 rampC = t < 0.5 ? mix(uLeafShade, uLeafMid, t * 2.0) : mix(uLeafMid, uLeafLight, t * 2.0 - 1.0);
        vec3 soft = mix(vec3(l), c0, 0.8);
        diffuseColor.rgb = mix(soft, rampC, green * uRamp);
      }`);
  };
  m.customProgramCacheKey = () => `wind-${sway}-${above}`;
  return m;
}

/** วัสดุต้นไม้ตามขนาดโมเดลจริง (จุดกลางพุ่ม/รัศมีพุ่มจาก bounding box) ใช้ร่วมกันต่อ geometry */
const treeMatCache = new WeakMap<THREE.BufferGeometry, THREE.MeshStandardMaterial>();
export function treeMaterialFor(geo: THREE.BufferGeometry, kind: 'tree' | 'bush') {
  let m = treeMatCache.get(geo);
  if (m) return m;
  geo.boundingBox ?? geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const h = bb.max.y - bb.min.y, r = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
  m = kind === 'tree'
    ? windMaterial('#ffffff', 0.014, 2.5, 0.85, { crown: bb.min.y + h * 0.66, round: 0.6, fadeRadius: Math.max(1.2, r * 0.85), ramp: 0.55 })
    : windMaterial('#ffffff', 0.03, 0.3, 0.85, { crown: bb.min.y + h * 0.4, round: 0.5, ramp: 0.5 });
  treeMatCache.set(geo, m);
  return m;
}

// ---------- รูปทรงต้นไม้ (สร้างครั้งเดียว ใช้ร่วมกันทุกที่) ----------
let shapes: ReturnType<typeof buildShapes> | null = null;
function buildShapes() {
  // ลำต้นเรียวโค้ง + กิ่ง
  const trunk = (() => {
    const pts = [new THREE.Vector2(0.34, 0), new THREE.Vector2(0.27, 0.3), new THREE.Vector2(0.22, 1.2), new THREE.Vector2(0.18, 2.4), new THREE.Vector2(0.12, 3.0)];
    const t = new THREE.LatheGeometry(pts, 8);
    const b1 = new THREE.CylinderGeometry(0.06, 0.1, 1.0, 6); b1.rotateZ(-0.8); b1.translate(0.38, 2.2, 0);
    const b2 = new THREE.CylinderGeometry(0.05, 0.09, 0.9, 6); b2.rotateZ(0.9); b2.rotateY(2.2); b2.translate(-0.2, 2.0, 0.3);
    const g = merge([t, b1, b2]);
    return gradient(g, 0, 3, 0.75, 1.05);
  })();
  const roundA = gradient(merge([blob(1.35, 0, 3.4, 0, 11), blob(1.0, 0.95, 3.0, 0.3, 12), blob(1.0, -0.85, 3.1, -0.2, 13), blob(0.95, 0.1, 3.05, -0.95, 14), blob(0.9, -0.1, 4.25, 0.2, 15)]), 2.1, 4.9, 0.62, 1.12, 0.06, 3);
  const roundB = gradient(merge([blob(1.15, 0.2, 3.0, 0, 21), blob(1.05, -0.5, 3.9, 0.2, 22), blob(0.8, 0.8, 3.8, -0.4, 23), blob(0.85, -0.3, 2.9, 0.85, 24)]), 2.0, 4.8, 0.62, 1.12, 0.06, 5);
  // สน: กรวยซ้อนชั้น ขอบล่างพลิ้ว
  const pineTier = (r: number, h: number, y: number) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector2(r * (1 - t) * (1 - t * 0.15) + 0.0001, y + h * t - (i === 0 ? 0.18 : 0))); }
    pts.unshift(new THREE.Vector2(0.0001, y + 0.15));
    return new THREE.LatheGeometry(pts, 9);
  };
  const pineA = gradient(merge([pineTier(1.55, 2.0, 1.4), pineTier(1.25, 1.8, 2.6), pineTier(0.92, 1.6, 3.7), pineTier(0.6, 1.3, 4.8)]), 1.2, 6.1, 0.6, 1.15, 0.05, 7);
  const pineB = gradient(merge([pineTier(1.35, 2.4, 1.2), pineTier(1.0, 2.0, 2.7), pineTier(0.65, 1.7, 4.1)]), 1.0, 5.8, 0.6, 1.15, 0.05, 9);
  const bush = gradient(merge([blob(0.75, 0, 0.55, 0, 31), blob(0.6, 0.55, 0.45, 0.2, 32), blob(0.55, -0.5, 0.42, -0.15, 33), blob(0.5, 0.05, 0.4, 0.55, 34)]), 0, 1.2, 0.6, 1.1, 0.05, 11);
  // ดอกไม้เล็ก ๆ บนพุ่ม
  const blossom = (() => {
    const list: THREE.BufferGeometry[] = [];
    const rnd = mulberry32(41);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2, r = 0.45 + rnd() * 0.3;
      const s = new THREE.IcosahedronGeometry(0.09, 0);
      s.translate(Math.cos(a) * r, 0.75 + rnd() * 0.35, Math.sin(a) * r);
      list.push(s);
    }
    return gradient(merge(list), 0, 1, 1, 1);
  })();
  return { trunk, roundA, roundB, pineA, pineB, bush, blossom };
}

const hash = (x: number, z: number) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

export function createForest(spots: TreeSpot[]): THREE.Group {
  shapes ??= buildShapes();
  const S = shapes;
  const g = new THREE.Group();
  g.name = 'forest';
  const trunkMat = windMaterial('#8a6446', 0.006, 1.5, 0.9, { fadeRadius: 1.8 });
  const leafMat = windMaterial('#ffffff', 0.022, 2.0, 0.8, { crown: 3.3, round: 0.55, fadeRadius: 1.8, ramp: 0.45 });
  const pineMat = windMaterial('#ffffff', 0.016, 1.5, 0.8, { crown: 3.2, round: 0.35, fadeRadius: 1.6, ramp: 0.45 });
  const bushMat = windMaterial('#ffffff', 0.03, 0.3, 0.8, { ramp: 0.4 });

  const d = new THREE.Object3D();
  const color = new THREE.Color();
  const groups = {
    trunkR: [] as TreeSpot[], trunkP: [] as TreeSpot[], roundA: [] as TreeSpot[], roundB: [] as TreeSpot[], pineA: [] as TreeSpot[], pineB: [] as TreeSpot[], bush: [] as TreeSpot[], blossom: [] as TreeSpot[],
  };
  for (const s of spots) {
    const v = hash(s.x, s.z);
    if (s.type === 0) { groups.trunkP.push(s); (v < 0.5 ? groups.pineA : groups.pineB).push(s); }
    else if (s.type === 1) { groups.trunkR.push(s); (v < 0.55 ? groups.roundA : groups.roundB).push(s); }
    else { groups.bush.push(s); if (v < 0.35) groups.blossom.push(s); }
  }
  const leafHue = (s: TreeSpot, base: number, spread: number, light: number) => {
    const v = hash(s.x + 3.1, s.z - 1.7), w = hash(s.z, s.x);
    return color.setHSL(base + v * spread, 0.5 + w * 0.15, light + w * 0.08);
  };
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, list: TreeSpot[], tint: ((s: TreeSpot) => THREE.Color) | null, scaleY = 1, shadow = true) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => {
      const lean = (hash(s.x * 2, s.z) - 0.5) * 0.08;
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(lean, s.rot, -lean);
      d.scale.set(s.s, s.s * scaleY * (0.9 + hash(s.z, s.x * 3) * 0.25), s.s);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      if (tint) m.setColorAt(i, tint(s));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    g.add(m);
  };
  make(S.trunk, trunkMat, groups.trunkR, null);
  const pineTrunk = S.trunk.clone(); pineTrunk.scale(0.8, 0.7, 0.8);
  make(pineTrunk, trunkMat, groups.trunkP, null);
  make(S.roundA, leafMat, groups.roundA, (s) => leafHue(s, 0.24, 0.1, 0.4));
  make(S.roundB, leafMat, groups.roundB, (s) => leafHue(s, 0.22, 0.12, 0.42));
  make(S.pineA, pineMat, groups.pineA, (s) => leafHue(s, 0.36, 0.06, 0.3));
  make(S.pineB, pineMat, groups.pineB, (s) => leafHue(s, 0.33, 0.07, 0.32));
  make(S.bush, bushMat, groups.bush, (s) => leafHue(s, 0.25, 0.1, 0.38), 1, false);
  const palette = ['#ff8fb1', '#fff176', '#ffffff', '#ce93d8', '#ffab91'];
  make(S.blossom, bushMat, groups.blossom, (s) => color.set(palette[Math.floor(hash(s.x, s.z * 2) * palette.length)]), 1, false);
  return g;
}

/** หินผิวเรียบแบบการ์ตูน ด้านบนมีมอสเล็กน้อย */
export function createRocks(spots: { x: number; y: number; z: number; s: number; rot: number }[], color = '#9aa3a0') {
  const base = blob(1, 0, 0, 0, 51, 1);
  const p = base.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const rock = new THREE.Color(color), moss = new THREE.Color('#7fae5a');
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    tmp.copy(rock).multiplyScalar(0.82 + 0.25 * Math.max(0, y)).lerp(moss, y > 0.45 ? 0.45 : 0);
    c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  base.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.InstancedMesh(base, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), Math.max(1, spots.length));
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.set(s.x, s.y, s.z);
    d.rotation.set(s.rot * 0.3, s.rot * 2, 0);
    d.scale.set(s.s * 1.3, s.s * 0.75, s.s);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  });
  m.count = spots.length;
  m.castShadow = true; m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

/** หญ้าเป็นกอ (3 ใบ) และดอกไม้มีกลีบ ไหวตามลม */
export function createGrass(spots: { x: number; y: number; z: number; flower: boolean }[]) {
  const g = new THREE.Group();
  const blade = (rx: number, ry: number, h: number) => { const b = new THREE.ConeGeometry(0.07, h, 3); b.translate(0, h / 2, 0); b.rotateZ(rx); b.rotateY(ry); return b; };
  const tuft = gradient(merge([blade(0.18, 0, 0.6), blade(-0.22, 1.2, 0.5), blade(0.25, 2.4, 0.45), blade(-0.1, 3.6, 0.55)]), 0, 0.55, 0.55, 1.15);
  const flower = (() => {
    const stem = new THREE.CylinderGeometry(0.015, 0.02, 0.45, 4); stem.translate(0, 0.22, 0);
    const parts: THREE.BufferGeometry[] = [gradient(stem, 0, 0.45, 0.4, 0.5)];
    for (let i = 0; i < 5; i++) {
      const p = new THREE.SphereGeometry(0.06, 4, 3); p.scale(1, 0.35, 0.6); p.translate(0.07, 0.46, 0); p.rotateY((i / 5) * Math.PI * 2);
      parts.push(gradient(p, 0, 1, 1, 1));
    }
    const ctr = new THREE.SphereGeometry(0.04, 5, 4); ctr.translate(0, 0.48, 0);
    parts.push(gradient(ctr, 0, 1, 0.75, 0.75));
    return merge(parts);
  })();
  const grass = spots.filter((s) => !s.flower), flowers = spots.filter((s) => s.flower);
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = ['#ffe14d', '#ff80ab', '#ffffff', '#b388ff', '#ff8a65', '#80d8ff'];
  const mk = (geo: THREE.BufferGeometry, list: typeof spots, mat: THREE.Material, tint: (i: number, s: (typeof spots)[number]) => THREE.Color) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => {
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(0, (s.x * 7) % 6, 0);
      d.scale.setScalar(0.8 + ((s.z * 3.3) % 1 + 1) % 1 * 0.7);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, tint(i, s));
    });
    m.computeBoundingSphere();
    m.receiveShadow = true;
    g.add(m);
  };
  mk(tuft, grass, windMaterial('#ffffff', 0.12, 0.05, 0.9), (_, s) => col.setHSL(0.26 + hash(s.x, s.z) * 0.06, 0.55, 0.36 + hash(s.z, s.x) * 0.08));
  mk(flower, flowers, windMaterial('#ffffff', 0.1, 0.1, 0.7), (i, s) => (hash(s.x, s.z) < 0.15 ? col.set('#ffffff') : col.set(palette[i % palette.length])));
  return g;
}
