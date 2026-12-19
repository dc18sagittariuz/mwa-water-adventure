import { assetUrl } from '../assets/GLBAssets';
import { ACHIEVEMENTS } from '../config/achievements';
import { ITEMS } from '../config/items';

/**
 * ภาพเหรียญรางวัลและไอคอนไอเทมแบบสีน้ำ (Nano Banana 3)
 * public/assets/ui/badges/<id>.webp และ public/assets/ui/items/<id>.webp
 * ถ้าไม่มีภาพของ id นั้น จะคืนอีโมจิเดิม
 */
const BADGE_ART = new Set(ACHIEVEMENTS.map((a) => a.id));
const ITEM_ART = new Set(Object.keys(ITEMS));

const img = (src: string, cls: string) => `<img class="art-ic ${cls}" src="${src}" alt="" draggable="false" decoding="async">`;

export function badgeArt(id: string, emoji: string) {
  return BADGE_ART.has(id) ? img(assetUrl(`assets/ui/badges/${id}.webp`), 'art-badge') : emoji;
}

export function itemArt(id: string, emoji: string) {
  return ITEM_ART.has(id) ? img(assetUrl(`assets/ui/items/${id}.webp`), 'art-item') : emoji;
}
