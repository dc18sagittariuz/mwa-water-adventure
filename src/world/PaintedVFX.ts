import * as THREE from 'three';

/**
 * เอฟเฟกต์วาดมือ (Nano Banana 3, Art Bible แบบ A/C): ภาพ 2x2 ช่องละ 1 แบบ ใช้เป็น sprite หันหาผู้เล่นเสมอ
 * - sparkle: 0 ประกายดาว, 1 ลูกแสง, 2 กลุ่มดาว, 3 หยดน้ำเรืองแสง
 * - splash: 0 มงกุฎน้ำกระเซ็น, 1 ละอองน้ำแตก, 2 ฟองน้ำ, 3 น้ำพุ่ง
 */
export type VfxSheet = 'sparkle' | 'splash';

const loader = new THREE.TextureLoader();
const sheets = new Map<VfxSheet, THREE.Texture>();
const mats = new Map<string, THREE.SpriteMaterial>();

function sheet(name: VfxSheet) {
  let t = sheets.get(name);
  if (!t) {
    t = loader.load(`${import.meta.env.BASE_URL}assets/environment/painted/vfx_${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    sheets.set(name, t);
  }
  return t;
}

/** วัสดุของช่องที่ k (0–3) ใช้ร่วมกันได้ ยกเว้นตัวที่ต้องจางหายแยกกัน (fresh) */
export function vfxMaterial(name: VfxSheet, k: number, fresh = false) {
  const key = `${name}:${k}`;
  const cached = mats.get(key);
  if (cached && !fresh) return cached;
  const tex = sheet(name).clone();
  tex.repeat.set(0.5, 0.5);
  tex.offset.set((k % 2) * 0.5, k < 2 ? 0.5 : 0);
  const m = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false,
    blending: name === 'sparkle' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  if (!fresh) mats.set(key, m);
  return m;
}

export function vfxSprite(name: VfxSheet, k: number, size: number) {
  const s = new THREE.Sprite(vfxMaterial(name, k));
  s.scale.setScalar(size);
  s.renderOrder = 5;
  return s;
}

interface Burst { sprite: THREE.Sprite; t: number; life: number; from: number; to: number; rise: number }
const bursts: Burst[] = [];

/** เอฟเฟกต์ครั้งเดียว: ขยายขึ้นแล้วจางหาย (เช่น ตอนเก็บไอเทม) */
export function spawnBurst(scene: THREE.Scene, pos: THREE.Vector3, name: VfxSheet, k: number, opts: { size?: number; life?: number; rise?: number } = {}) {
  const size = opts.size ?? 1.6;
  const sprite = new THREE.Sprite(vfxMaterial(name, k, true));
  sprite.position.copy(pos);
  sprite.renderOrder = 5;
  sprite.scale.setScalar(size * 0.4);
  scene.add(sprite);
  bursts.push({ sprite, t: 0, life: opts.life ?? 0.7, from: size * 0.4, to: size, rise: opts.rise ?? 0.8 });
}

export function updateBursts(dt: number) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.t += dt;
    const p = Math.min(1, b.t / b.life);
    const e = 1 - (1 - p) * (1 - p);
    b.sprite.scale.setScalar(b.from + (b.to - b.from) * e);
    b.sprite.position.y += b.rise * dt;
    b.sprite.material.opacity = 1 - p * p;
    if (p >= 1) {
      b.sprite.removeFromParent();
      b.sprite.material.map?.dispose();
      b.sprite.material.dispose();
      bursts.splice(i, 1);
    }
  }
}
