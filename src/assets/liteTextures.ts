import * as THREE from 'three';

/**
 * ลดหน่วยความจำของโมเดล GLB บนมือถือ/แท็บเล็ต
 *
 * ไฟล์ WebP เล็กก็จริง แต่ตอนใช้งานถูกคลายเป็นพิกเซลเต็ม: ภาพ 2048x2048 หนึ่งภาพ = 16 MB ใน RAM + 21 MB บน GPU
 * เข้า Zone E จะสร้าง Zone F ไปด้วย (อาคาร 2048 หลายหลัง) หน่วยความจำจึงพุ่งเกินที่ Safari บน iPhone ยอมให้ใช้
 * แล้วระบบปิดหน้าเว็บและเปิดใหม่ ผู้เล่นจึงเห็นเกมเด้งกลับหน้าหลัก
 */

/** แผนที่รายละเอียด (normal, roughness, AO ฯลฯ) ใช้ขนาดเล็กกว่าภาพสี เพราะบนจอมือถือแทบไม่เห็นความต่าง */
const DETAIL_MAX = 256;
const NORMAL_MAX = 512;

/** ขนาดใหม่ที่ด้านยาวไม่เกิน max (คงสัดส่วน ไม่ขยายภาพเล็ก) */
export function fitSize(w: number, h: number, max: number): [number, number] {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** ย่อ texture ทุกภาพในโมเดลก่อนส่งขึ้น GPU แล้วคืนหน่วยความจำของภาพเต็ม */
export async function shrinkTextures(root: THREE.Object3D, colorMax: number) {
  // หลาย texture อาจใช้ภาพ (Source) เดียวกัน: ย่อครั้งเดียว ใช้เพดานที่ใหญ่ที่สุดของการใช้งานทั้งหมด
  const limits = new Map<THREE.Texture['source'], number>();
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      for (const [slot, v] of Object.entries(m)) {
        if (!(v instanceof THREE.Texture)) continue;
        const max = slot === 'map' || slot === 'emissiveMap' ? colorMax : slot === 'normalMap' ? NORMAL_MAX : DETAIL_MAX;
        limits.set(v.source, Math.max(limits.get(v.source) ?? 0, max));
      }
    }
  });
  for (const [src, max] of limits) {
    const img = src.data as ImageBitmap | HTMLImageElement | null;
    if (!img?.width) continue;
    const [w, h] = fitSize(img.width, img.height, max);
    if (w === img.width && h === img.height) continue;
    const cv = document.createElement('canvas');
    try {
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      if (!g) continue;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
      src.data = await createImageBitmap(cv);
      src.needsUpdate = true;
      if ('close' in img) img.close();
    } catch (e) {
      console.warn('[assets] ย่อ texture ไม่สำเร็จ ใช้ภาพเดิม', e);
    } finally {
      cv.width = cv.height = 0; // Safari คืนหน่วยความจำ canvas ทันที
    }
  }
}

/** จำกัดจำนวนไฟล์ที่โหลด+ถอดรหัสพร้อมกัน ไม่ให้ภาพเต็มขนาดหลายสิบภาพค้างในหน่วยความจำพร้อมกัน */
const MAX_PARALLEL = 3;
let running = 0;
const waiting: (() => void)[] = [];
export async function limitLoads<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r)); // รับช่องต่อจากงานที่เพิ่งเสร็จ
  else running++;
  try {
    return await job();
  } finally {
    const next = waiting.shift();
    if (next) next(); else running--;
  }
}
