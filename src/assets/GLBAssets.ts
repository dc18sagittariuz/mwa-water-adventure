import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { liteAssets } from '../world/detail';
import { limitLoads, shrinkTextures } from './liteTextures';

/**
 * โหลดและเตรียมโมเดล GLB (MWA 3D Asset Pack v1)
 *
 * - URL อิง import.meta.env.BASE_URL จึงใช้ได้ทั้ง dev, preview และ GitHub Pages (base './')
 * - โหลดไฟล์ละครั้ง (cache ตาม URL)
 * - โมเดลใน pack ใช้วัสดุสีล้วน (ไม่มี texture) หลาย primitive ต่อ node จึงรวม primitive ของแต่ละ node
 *   เป็น mesh เดียวแบบ vertex colour + วัสดุร่วม ลด draw call (ตัวละคร 38 → 15, ต้นไม้ 4 → 1)
 *   โดยไม่แตะชื่อ node ที่ animation อ้างถึง
 */

export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\.?\//, '')}`;

// อาคาร Meshy บีบอัดเรขาคณิตด้วย EXT_meshopt_compression
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<GLTF>>();
/** ไฟล์ที่กำลังโหลดอยู่ (หน้าโหลดตอนข้ามโซนรอให้ครบก่อนเล่นต่อ) */
const inflight = new Set<Promise<GLTF>>();
export const pendingAssetLoads = () => [...inflight];

/**
 * แปลง attribute ที่บีบแบบ KHR_mesh_quantization (int8/int16 normalized) เป็น float32
 * ต้องทำก่อน applyMatrix4/merge ไม่งั้นค่าที่เกินช่วง [-1, 1] จะถูกตัดจนรูปทรงพัง
 */
export function toFloatGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  if (src.index) g.setIndex(src.index.clone());
  for (const [k, a] of Object.entries(src.attributes)) {
    if (a instanceof THREE.BufferAttribute && (k === 'skinIndex' || (a.array instanceof Float32Array && !a.normalized))) { g.setAttribute(k, a.clone()); continue; }
    const n = a.count, sz = a.itemSize, out = new Float32Array(n * sz);
    for (let i = 0; i < n; i++) for (let c = 0; c < sz; c++) out[i * sz + c] = a.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(out, sz));
  }
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}

export function loadGLB(path: string): Promise<GLTF> {
  const url = assetUrl(path);
  let p = cache.get(url);
  if (!p) {
    const load = async () => {
      const g = await loader.loadAsync(url);
      if (liteAssets()) await shrinkTextures(g.scene, path.includes('/characters/') ? 512 : 1024);
      prepareScene(g.scene, g.animations);
      return g;
    };
    p = liteAssets() ? limitLoads(load) : load();
    cache.set(url, p);
    const q = p;
    inflight.add(q);
    q.then(() => inflight.delete(q), () => inflight.delete(q));
    // ถ้าล้มเหลว ให้ลองใหม่ได้ในครั้งถัดไป
    p.catch(() => cache.delete(url));
  }
  return p;
}

/** วัสดุร่วม: ผิวด้านแบบการ์ตูน (สีมาจาก vertex colour) */
const sharedMats = new Map<string, THREE.MeshStandardMaterial>();
export function vcMaterial(kind: 'matte' | 'soft' = 'matte') {
  let m = sharedMats.get(kind);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'matte' ? 0.78 : 0.55, metalness: 0 });
    m.name = `glb-vc-${kind}`;
    sharedMats.set(kind, m);
  }
  return m;
}

function colorize(mesh: THREE.Mesh): THREE.BufferGeometry {
  let g = toFloatGeometry(mesh.geometry);
  // ไฟล์ที่มีสีต่อ vertex อยู่แล้ว (เช่น ต้นไม้ Meshy ที่ bake texture เป็นสี) เก็บสีนั้นไว้
  const keepColor = !!g.getAttribute('color');
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(keepColor && k === 'color')) g.deleteAttribute(k);
  const hadNormal = !!g.getAttribute('normal');
  if (g.index) g = g.toNonIndexed();
  // ไม่มี normal ในไฟล์ → คำนวณหลังแยกสามเหลี่ยม ได้ผิวเหลี่ยมแบบ low-poly
  if (!hadNormal) g.computeVertexNormals();
  const mat = mesh.material as THREE.MeshStandardMaterial;
  const c = mat.color ?? new THREE.Color('#ffffff');
  const n = g.getAttribute('position').count;
  if (keepColor) {
    const a = g.getAttribute('color');
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = a.getX(i) * c.r; col[i * 3 + 1] = a.getY(i) * c.g; col[i * 3 + 2] = a.getZ(i) * c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** รวม mesh ลูกที่อยู่ใต้ parent เดียวกันเป็น mesh เดียว (ไม่เปลี่ยนโครง node ที่ animation ใช้) */
function prepareScene(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
  root.updateMatrixWorld(true);
  // node ที่ animation ขยับ ห้ามลบหรือรวมเข้ากับ node อื่น
  const targets = new Set<string>();
  for (const c of clips) for (const t of c.tracks) targets.add(t.name.split('.')[0]);
  const byOwner = new Map<THREE.Object3D, THREE.Mesh[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || !m.parent) return;
    // mesh ที่ใช้ texture (เช่น โมเดล Meshy) ไม่รวม/ไม่แปลงเป็นสีล้วน เพื่อเก็บ texture ไว้
    if ((m.material as THREE.MeshStandardMaterial).map) return;
    const isNode = m.children.length > 0 || targets.has(m.name);
    const owner = isNode ? m : m.parent;
    const list = byOwner.get(owner) ?? [];
    list.push(m);
    byOwner.set(owner, list);
  });
  byOwner.forEach((meshes, owner) => {
    const geos: THREE.BufferGeometry[] = [];
    for (const m of meshes) {
      const g = colorize(m);
      if (m !== owner) { m.updateMatrix(); g.applyMatrix4(m.matrix); }
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    if (!merged) return;
    merged.computeBoundingBox(); merged.computeBoundingSphere();
    const out = new THREE.Mesh(merged, vcMaterial());
    out.name = `${owner.name || 'node'}_merged`;
    out.castShadow = true; out.receiveShadow = true;
    for (const m of meshes) {
      if (m === owner) {
        // node เป็น Mesh เอง: เก็บ node ไว้ (ชื่อที่ animation อ้าง) แต่ไม่วาดรูปทรงเดิม
        const empty = new THREE.BufferGeometry();
        empty.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
        m.geometry = empty;
        m.frustumCulled = false;
        m.castShadow = false;
      } else m.removeFromParent();
    }
    owner.add(out);
  });
}

/** รูปทรงรวมของ asset ที่เป็นของตกแต่ง (static) 1 ชิ้น สำหรับใช้กับ InstancedMesh */
const staticGeoCache = new Map<string, Promise<THREE.BufferGeometry>>();
export function loadStaticGeometry(path: string): Promise<THREE.BufferGeometry> {
  let p = staticGeoCache.get(path);
  if (!p) {
    p = loadGLB(path).then((g) => {
      g.scene.updateMatrixWorld(true);
      const geos: THREE.BufferGeometry[] = [];
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const pos = m.geometry.getAttribute('position');
        if (!pos || !pos.count) return;
        const c = toFloatGeometry(m.geometry);
        c.applyMatrix4(m.matrixWorld);
        geos.push(c);
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) throw new Error(`no geometry in ${path}`);
      merged.computeBoundingBox(); merged.computeBoundingSphere();
      return merged;
    });
    staticGeoCache.set(path, p);
    p.catch(() => staticGeoCache.delete(path));
  }
  return p;
}

export interface Placement {
  x: number; y: number; z: number;
  /** หมุนรอบแกนตั้ง */
  ry?: number;
  /** ขนาด (ตัวเลขเดียว หรือ [sx, sy, sz]) */
  s?: number | [number, number, number];
  /** ย้อมสี (คูณกับ vertex colour) */
  tint?: THREE.ColorRepresentation;
  /** เอียงเล็กน้อย */
  lean?: number;
}

/**
 * วาง asset ซ้ำหลายตำแหน่งด้วย InstancedMesh ตัวเดียว (1 draw call ต่อชนิด)
 * parent ต้องถูกเพิ่มเข้า scene แล้ว (เช่น group ของ Zone) เพราะโหลดแบบ async
 * ถ้าโหลดไม่สำเร็จจะเรียก onFail (ใช้ของเดิมแทน)
 */
export function placeInstances(parent: THREE.Object3D, path: string, list: Placement[], opts: { castShadow?: boolean; material?: THREE.Material; name?: string; onFail?: () => void } = {}) {
  if (!list.length) return Promise.resolve(null);
  return loadStaticGeometry(path).then((geo) => {
    const mat = opts.material ?? vcMaterial();
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = opts.name ?? `inst_${path.split('/').pop()}`;
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    let tinted = false;
    list.forEach((p, i) => {
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.lean ?? 0, p.ry ?? 0, -(p.lean ?? 0) * 0.6);
      const s = p.s ?? 1;
      if (Array.isArray(s)) d.scale.set(s[0], s[1], s[2]); else d.scale.setScalar(s);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      if (p.tint !== undefined) { tinted = true; mesh.setColorAt(i, col.set(p.tint)); }
      else mesh.setColorAt(i, col.set('#ffffff'));
    });
    if (!tinted && mesh.instanceColor) mesh.instanceColor = null;
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    return mesh;
  }).catch((e) => {
    console.warn(`[assets] โหลด ${path} ไม่สำเร็จ ใช้ของเดิมแทน`, e);
    opts.onFail?.();
    return null;
  });
}

export interface AnimatedModel {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  /** เล่นคลิป (loop หรือครั้งเดียว) ตั้งแต่ต้น */
  play: (clip: string, once?: boolean) => void;
  dispose: () => void;
}

/**
 * วางโมเดลที่มี animation (เครื่องกวน สะพานกวาดตะกอน วาล์ว เอฟเฟกต์) 1 ชิ้น
 * clone จากไฟล์ที่ cache ไว้ (geometry ใช้ร่วมกัน) และสร้าง AnimationMixer ของตัวเอง
 */
export function placeAnimated(parent: THREE.Object3D, path: string, p: Placement, autoplay?: string, opts: { castShadow?: boolean } = {}): Promise<AnimatedModel | null> {
  return loadGLB(path).then((g) => {
    const root = g.scene.clone(true);
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.ry ?? 0;
    const s = p.s ?? 1;
    if (Array.isArray(s)) root.scale.set(s[0], s[1], s[2]); else root.scale.setScalar(s);
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = opts.castShadow ?? true; m.receiveShadow = true; } });
    root.name = `anim_${path.split('/').pop()}`;
    parent.add(root);
    const mixer = new THREE.AnimationMixer(root);
    const play = (clip: string, once = false) => {
      const c = g.animations.find((a) => a.name === clip);
      if (!c) return;
      mixer.stopAllAction();
      const a = mixer.clipAction(c);
      a.reset();
      if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
      a.play();
    };
    if (autoplay) play(autoplay);
    return { root, mixer, play, dispose: () => { mixer.stopAllAction(); mixer.uncacheRoot(root); root.removeFromParent(); } };
  }).catch((e) => { console.warn(`[assets] โหลด ${path} ไม่สำเร็จ`, e); return null; });
}
