import * as THREE from 'three';
import type { GraphicsQuality } from '../config/settings';

/**
 * ระดับรายละเอียดตามโหมดกราฟิก
 *
 * - anisotropic filtering: ทำให้ texture พื้น/ถนนคมขึ้นเมื่อมองเฉียง ไม่เพิ่มขนาดไฟล์
 *   (ตั้งผ่าน THREE.Texture.DEFAULT_ANISOTROPY จึงมีผลกับ texture ที่สร้างหลังจากนี้ทั้งหมด รวมถึงใน GLB)
 * - โมเดลตัวละคร HD: ใช้เฉพาะโหมด "สูง" บนอุปกรณ์ที่ไม่ใช่มือถือ/แท็บเล็ต
 *   (ไฟล์ *_hd.glb ใหญ่กว่า จึงไม่โหลดบนมือถือเพื่อเลี่ยงหน่วยความจำเต็มบน Safari)
 *   ตัดสินตอนเริ่มเกม เปลี่ยนโหมดระหว่างเล่นจะมีผลกับตัวละครที่โหลดใหม่/ครั้งถัดไปที่เปิดเกม
 */

const ANISO: Record<GraphicsQuality, number> = { low: 2, medium: 8, high: 16 };
let level = 4;
let hd = false;
let lite = false;

export const anisoLevel = () => level;
export const hdCharacters = () => hd;
/** มือถือ/แท็บเล็ต: ย่อ texture และจำกัดจำนวนไฟล์ที่ถอดรหัสพร้อมกัน (ดู assets/liteTextures.ts) ทุกระดับกราฟิก */
export const liteAssets = () => lite;

export function setDetailQuality(q: GraphicsQuality, renderer: THREE.WebGLRenderer, mobile: boolean) {
  level = Math.max(1, Math.min(ANISO[q], renderer.capabilities.getMaxAnisotropy()));
  THREE.Texture.DEFAULT_ANISOTROPY = level;
  hd = q === 'high' && !mobile;
  lite = mobile;
}

/** อัปเดต texture ที่สร้างไปแล้วในฉาก (ตอนเปลี่ยนโหมดกราฟิกระหว่างเล่น) */
export function applyAnisotropy(root: THREE.Object3D) {
  const seen = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      for (const v of Object.values(m)) {
        if (v instanceof THREE.Texture && !seen.has(v) && !(v instanceof THREE.CanvasTexture && v.anisotropy <= 1)) {
          seen.add(v);
          if (v.anisotropy !== level) { v.anisotropy = level; v.needsUpdate = true; }
        }
      }
    }
  });
}
