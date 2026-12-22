/**
 * ร้านแต่งตัว: ของทั้งหมดซื้อด้วย Water Drop Coins ที่ได้จากการเล่นเท่านั้น
 * - ไม่มีการสุ่มรางวัล และของแต่งตัวไม่มีผลต่อภารกิจหรือคะแนน
 * - มงกุฎทองเป็นของแพงสุดที่ต้องตั้งใจเก็บเงิน ราคารวมทุกชิ้น (1,540) จึงเกินเหรียญทั้งเกม (1,185) ผู้เล่นต้องเลือกซื้อ
 * - ของทุกชิ้นต้องซื้อได้ด้วยเหรียญจากภารกิจหลักอย่างเดียว (730) มีเทสต์ตรวจใน src/core/__tests__/wardrobe.test.ts
 */

/** ช่องแต่งตัว ใส่ได้ช่องละ 1 ชิ้น */
export type ShopSlot = 'helmet' | 'suit' | 'top' | 'back' | 'aquaHat' | 'aquaColor';

/** สีใหม่: hue 0..1, sat = ตัวคูณความอิ่มสี, gamma < 1 = สว่างขึ้น */
export interface Tint { hue: number; sat: number; gamma: number }

export interface ShopItem {
  id: string;
  slot: ShopSlot;
  name: string;
  price: number;
  /** ของสวม: การ์ดใช้รูปที่วาดจากโมเดลจริง อีโมจินี้เป็นตัวสำรอง | สี: วงกลมสีตัวอย่าง */
  icon?: string;
  swatch?: string;
  tint?: Tint;
}

export const SHOP_SLOTS: { id: ShopSlot; name: string; who: 'player' | 'aqua' }[] = [
  { id: 'helmet', name: 'สีหมวก', who: 'player' },
  { id: 'suit', name: 'สีชุด', who: 'player' },
  { id: 'top', name: 'ของติดหมวก', who: 'player' },
  { id: 'back', name: 'ของติดหลัง', who: 'player' },
  { id: 'aquaHat', name: 'หมวก Aqua', who: 'aqua' },
  { id: 'aquaColor', name: 'สี Aqua', who: 'aqua' },
];

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'helmet_white', slot: 'helmet', name: 'หมวกขาว', price: 30, swatch: '#f4f6f8', tint: { hue: 0.58, sat: 0.05, gamma: 0.7 } },
  { id: 'helmet_pink', slot: 'helmet', name: 'หมวกชมพู', price: 40, swatch: '#ff8fbf', tint: { hue: 0.93, sat: 0.5, gamma: 0.9 } },
  { id: 'helmet_mint', slot: 'helmet', name: 'หมวกมินต์', price: 40, swatch: '#5fe0b5', tint: { hue: 0.44, sat: 0.6, gamma: 1 } },
  { id: 'helmet_purple', slot: 'helmet', name: 'หมวกม่วง', price: 50, swatch: '#9b6cf0', tint: { hue: 0.73, sat: 0.6, gamma: 1 } },

  { id: 'suit_green', slot: 'suit', name: 'ชุดเขียวป่า', price: 50, swatch: '#3f9d57', tint: { hue: 0.38, sat: 0.8, gamma: 0.85 } },
  { id: 'suit_orange', slot: 'suit', name: 'ชุดส้มสดใส', price: 50, swatch: '#f08a2c', tint: { hue: 0.075, sat: 1, gamma: 0.36 } },
  { id: 'suit_pink', slot: 'suit', name: 'ชุดชมพูกุหลาบ', price: 60, swatch: '#e8639a', tint: { hue: 0.93, sat: 0.75, gamma: 0.42 } },
  { id: 'suit_purple', slot: 'suit', name: 'ชุดม่วงองุ่น', price: 60, swatch: '#7e57c2', tint: { hue: 0.75, sat: 0.8, gamma: 0.75 } },

  { id: 'top_flower', slot: 'top', name: 'มงกุฎดอกไม้', price: 60, icon: '🌸' },
  { id: 'top_cat', slot: 'top', name: 'หูแมว', price: 70, icon: '🐱' },
  { id: 'top_propeller', slot: 'top', name: 'ใบพัดหมุน', price: 80, icon: '🚁' },
  { id: 'top_crown', slot: 'top', name: 'มงกุฎทอง', price: 500, icon: '👑' },

  { id: 'back_balloon', slot: 'back', name: 'ลูกโป่งหยดน้ำ', price: 60, icon: '🎈' },
  { id: 'back_wings', slot: 'back', name: 'ปีกสายน้ำ', price: 130, icon: '🦋' },

  { id: 'aqua_bow', slot: 'aquaHat', name: 'โบว์แดง', price: 40, icon: '🎀' },
  { id: 'aqua_ngob', slot: 'aquaHat', name: 'งอบชาวสวน', price: 60, icon: '👒' },
  { id: 'aqua_helmet', slot: 'aquaHat', name: 'หมวกช่างจิ๋ว', price: 60, icon: '⛑️' },

  { id: 'aqua_pink', slot: 'aquaColor', name: 'Aqua ชมพู', price: 30, swatch: '#ff8cc0', tint: { hue: 0.92, sat: 0.6, gamma: 0.8 } },
  { id: 'aqua_green', slot: 'aquaColor', name: 'Aqua เขียว', price: 30, swatch: '#57cf7d', tint: { hue: 0.38, sat: 0.75, gamma: 1 } },
  { id: 'aqua_gold', slot: 'aquaColor', name: 'Aqua ทอง', price: 40, swatch: '#ffc53d', tint: { hue: 0.12, sat: 0.95, gamma: 0.75 } },
];

export const shopItem = (id: string | undefined) => SHOP_ITEMS.find((i) => i.id === id);
/** ราคาถูกที่สุดในร้าน (ใช้บอกผู้เล่นครั้งแรกที่มีเหรียญพอซื้อ) */
export const CHEAPEST_PRICE = Math.min(...SHOP_ITEMS.map((i) => i.price));
