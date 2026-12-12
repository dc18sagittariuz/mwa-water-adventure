export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  master: number; // 0..1
  music: number;
  sfx: number;
  muted: boolean;
  graphics: GraphicsQuality;
  language: 'th' | 'en';
  mouseSensitivity: number;
  invertY: boolean;
  /** ตัวละครผู้เล่น: ชาย (player.glb) หรือ หญิง (player_female.glb) */
  playerModel: 'male' | 'female';
}

export function defaultSettings(): GameSettings {
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  return { master: 0.8, music: 0.5, sfx: 0.8, muted: false, graphics: mobile ? 'low' : 'medium', language: 'th', mouseSensitivity: 1, invertY: false, playerModel: 'male' };
}

export const GRAPHICS_PRESETS = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 512, treeDensity: 0.5, terrainSeg: 0.5, antialias: false, grass: 0.3, drawDistance: 170 },
  medium: { pixelRatio: 1.5, shadows: true, shadowMapSize: 1024, treeDensity: 0.8, terrainSeg: 0.75, antialias: true, grass: 0.7, drawDistance: 240 },
  high: { pixelRatio: 2, shadows: true, shadowMapSize: 2048, treeDensity: 1, terrainSeg: 1, antialias: true, grass: 1, drawDistance: 320 },
};
