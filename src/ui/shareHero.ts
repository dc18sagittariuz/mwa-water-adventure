import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Character } from '../characters/Character';
import { CHARACTER_CONFIGS } from '../characters/CharacterConfig';
import { dressAqua, undress } from '../characters/Cosmetics';
import { loadGLB } from '../assets/GLBAssets';
import { installToonShading } from '../world/ToonShading';
import type { Outfit } from '../core/Wardrobe';

const LOAD_TIMEOUT = 8000;

/** หมุนกระดูกให้ชี้จาก a ไป b ตามทิศที่ต้องการ (พิกัดโลก) */
function aim(a: THREE.Object3D, b: THREE.Object3D, dir: THREE.Vector3) {
  a.updateWorldMatrix(true, true);
  const from = b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize();
  const world = new THREE.Quaternion().setFromUnitVectors(from, dir.clone().normalize()).multiply(a.getWorldQuaternion(new THREE.Quaternion()));
  a.quaternion.copy(a.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
}

/** ชูแขนข้างซ้ายของภาพ (แขนขวาของตัวละคร) ขึ้นแบบดีใจ โมเดลที่ไม่มีกระดูกแขนจะอยู่ท่าเดิม */
function raiseArm(root: THREE.Object3D) {
  const find = (re: RegExp) => { let hit: THREE.Object3D | null = null; root.traverse((o) => { if (!hit && re.test(o.name)) hit = o; }); return hit as THREE.Object3D | null; };
  const arm = find(/Right_?(Upper)?Arm$/i), fore = find(/Right_?(Fore|Lower)Arm$/i), hand = find(/Right_?Hand$/i);
  if (!arm || !fore || !hand) return;
  aim(arm, fore, new THREE.Vector3(-1, 0.55, 0.25));
  aim(fore, hand, new THREE.Vector3(-0.25, 1, 0.2));
}

/** เงาบนพื้นใต้เท้า */
function floorShadow(x: number, z: number, r: number) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2b1c10', transparent: true, opacity: 0.28 }));
  m.position.set(x, 0, z);
  return m;
}

/**
 * วาดผู้เล่น (ชุดที่ใส่อยู่จริง) ยืนคู่กับ Aqua พื้นหลังโปร่งใส สำหรับวางบนภาพแชร์
 * คืน null ถ้าเครื่องสร้างจอ 3 มิติเพิ่มไม่ได้ (ภาพแชร์ยังใช้ได้โดยไม่มีตัวละคร)
 */
export async function renderHero(preset: string, outfit: Outfit, w = 1080, h = 1000): Promise<HTMLCanvasElement | null> {
  installToonShading();
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return null; }
  const scene = new THREE.Scene();
  let player: Character | null = null;
  try {
    renderer.setSize(w, h, false);
    const sun = new THREE.DirectionalLight('#ffeccb', 2.4);
    sun.position.set(2, 4, 5);
    scene.add(new THREE.HemisphereLight('#ffffff', '#c9b79a', 2), sun);

    const p = (player = new Character(CHARACTER_CONFIGS[preset] ?? CHARACTER_CONFIGS.player));
    const ready = new Promise<void>((done) => { p.onVisualChange = () => done(); setTimeout(done, LOAD_TIMEOUT); });
    p.root.position.x = -0.62;
    p.root.rotation.y = 0.18;
    p.setOutfit(outfit);
    scene.add(p.root);

    const aqua = loadGLB('assets/characters/aqua_meshy.glb').then((g) => {
      const m = SkeletonUtils.clone(g.scene);
      const box = new THREE.Box3().setFromObject(m), k = 1.45 / Math.max(0.01, box.max.y - box.min.y);
      m.scale.setScalar(k);
      m.position.y = -box.min.y * k;
      const root = new THREE.Group();
      root.position.set(0.7, 0, 0.1);
      root.rotation.set(0, -0.22, -0.06);
      root.add(m);
      scene.add(root);
      dressAqua(m, outfit);
    }).catch(() => { /* ไม่มีโมเดล Aqua: เหลือผู้เล่นคนเดียว */ });
    await Promise.all([ready, Promise.race([aqua, new Promise((r) => setTimeout(r, LOAD_TIMEOUT))])]);

    // เล่นท่าดีใจจนถึงกลางท่า แล้วชูแขนก่อนถ่ายภาพ
    const still = { speed: 0, vy: 0, grounded: true, turnRate: 0, groundGap: 0 };
    p.play('celebrate');
    for (let i = 0; i < 24; i++) p.update(1 / 30, still);
    if (p.kind === 'glb') raiseArm(p.root);
    scene.add(floorShadow(-0.62, 0, 0.42), floorShadow(0.7, 0.1, 0.46));

    const tall = outfit.back === 'back_balloon' ? 3.2 : 2.55;
    const cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 40), tan = Math.tan((cam.fov * Math.PI) / 360);
    const d = Math.max(tall / (2 * tan), 3.1 / (2 * tan * cam.aspect));
    const vh = d * 2 * tan;
    cam.position.set(0, vh / 2 + 0.5, d);
    cam.lookAt(0, vh / 2 - 0.12, 0);
    renderer.render(scene, cam);
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
    return out;
  } catch (e) {
    console.warn('[share] วาดตัวละครไม่สำเร็จ', e);
    return null;
  } finally {
    undress(scene);
    player?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
