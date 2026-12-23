import type { Language } from '../localization/runtime';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  master: number; // 0..1
  music: number;
  sfx: number;
  muted: boolean;
  graphics: GraphicsQuality;
  language: Language;
  mouseSensitivity: number;
  invertY: boolean;
  /** ตัวละครผู้เล่น: ชาย (player.glb) หรือ หญิง (Thai Engineer Female = player_female_engineer.glb ตาม manifest) */
  playerModel: 'male' | 'female';
  /** หมอกบนแผนที่ (ปิด = โหมดสำรวจอิสระ/โหมดการเรียนการสอน เห็นทั้งเกาะ) */
  mapFog: boolean;
  /** เล่นคัตซีนวิดีโอ (ปิดได้สำหรับเน็ตช้า/ประหยัดเน็ต) */
  cinematics?: boolean;
  /** แสดงตัวเลข FPS มุมจอ (ช่วยดูว่าเครื่องลื่นแค่ไหน) */
  showFps?: boolean;
  /** มินิแมปหมุนตามกล้อง (false = ทิศเหนืออยู่ด้านบนเสมอ) */
  minimapRotate: boolean;
  /** ระยะที่มินิแมปแสดง (เมตร) */
  minimapRange: number;
}

export function defaultSettings(): GameSettings {
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  return { master: 0.8, music: 0.5, sfx: 0.8, muted: false, graphics: mobile ? 'low' : 'medium', language: 'th', mouseSensitivity: 1, invertY: false, playerModel: 'male', mapFog: true, cinematics: true, minimapRotate: false, minimapRange: 80 };
}

export const GRAPHICS_PRESETS = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 512, treeDensity: 0.5, terrainSeg: 0.5, antialias: false, grass: 0.3, drawDistance: 170, lodDist: 45 },
  medium: { pixelRatio: 1.5, shadows: true, shadowMapSize: 1024, treeDensity: 0.8, terrainSeg: 0.75, antialias: true, grass: 0.7, drawDistance: 240, lodDist: 70 },
  high: { pixelRatio: 2, shadows: true, shadowMapSize: 2048, treeDensity: 1, terrainSeg: 1, antialias: true, grass: 1, drawDistance: 320, lodDist: 100 },
};
