import { SHOP_ITEMS, shopItem, type ShopSlot } from '../config/shop';
import type { GameState } from './GameState';
import type { Progression } from './Progression';
import { bus } from './EventBus';

/** ของที่สวมอยู่ แยกตามช่อง (ค่า = id ของใน config/shop.ts) */
export type Outfit = Partial<Record<ShopSlot, string>>;
export interface WardrobeSave { owned: string[]; equipped: Outfit }

/** ของแต่งตัวที่ซื้อและสวมอยู่ (บันทึกในเซฟ) */
export class Wardrobe {
  constructor(private state: GameState, private prog: Progression) {}

  private get data(): WardrobeSave { return (this.state.data.wardrobe ??= { owned: [], equipped: {} }); }
  owns(id: string) { return this.data.owned.includes(id); }
  isEquipped(id: string) { return Object.values(this.data.equipped).includes(id); }
  get ownedCount() { return SHOP_ITEMS.filter((i) => this.owns(i.id)).length; }

  /** ของที่สวมอยู่จริง (ข้าม id ที่ถูกลบออกจากร้านแล้ว) */
  get outfit(): Outfit {
    const out: Outfit = {};
    for (const [slot, id] of Object.entries(this.data.equipped)) if (shopItem(id)?.slot === slot) out[slot as ShopSlot] = id;
    return out;
  }

  /** ซื้อแล้วสวมให้ทันที คืน false ถ้ามีอยู่แล้วหรือเหรียญไม่พอ */
  buy(id: string): boolean {
    const item = shopItem(id);
    if (!item || this.owns(id) || !this.prog.spendCoins(item.price)) return false;
    this.data.owned.push(id);
    this.equip(id);
    return true;
  }

  equip(id: string) {
    const item = shopItem(id);
    if (!item || !this.owns(id)) return;
    this.data.equipped[item.slot] = id;
    this.changed();
  }

  unequip(slot: ShopSlot) {
    delete this.data.equipped[slot];
    this.changed();
  }

  private changed() { bus.emit('wardrobe:changed', {}); bus.emit('save', { reason: 'wardrobe' }); }
}
