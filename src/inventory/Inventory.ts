import { ITEMS } from '../config/items';
import type { GameState } from '../core/GameState';
import { bus } from '../core/EventBus';

/** ระบบกระเป๋า (Inventory) เบื้องต้น */
export class Inventory {
  selected = 0;
  constructor(private state: GameState) {}

  get items() { return this.state.data.inventory; }
  count(id: string) { return this.items.find((i) => i.id === id)?.count ?? 0; }
  has(id: string) { return this.count(id) > 0; }

  add(id: string, n = 1, silent = false) {
    const def = ITEMS[id];
    if (!def) return;
    const e = this.items.find((i) => i.id === id);
    if (e) e.count = def.stackable ? e.count + n : 1;
    else this.items.push({ id, count: def.stackable ? n : 1 });
    bus.emit('inventory:changed', {});
    if (!silent) bus.emit('toast', { text: `ได้รับ ${def.icon} ${def.name}${n > 1 ? ` x${n}` : ''}`, kind: 'success' });
  }
  remove(id: string, n = 1) {
    const e = this.items.find((i) => i.id === id);
    if (!e) return false;
    e.count -= n;
    if (e.count <= 0) this.state.data.inventory = this.items.filter((i) => i.id !== id);
    bus.emit('inventory:changed', {});
    return true;
  }
  /** รายการที่แสดงใน hotbar (ไม่รวมของสะสม) */
  hotbar() { return this.items.filter((i) => ITEMS[i.id] && i.id !== 'water_drop' && i.id !== 'trash').slice(0, 6); }
  selectedItem() { const h = this.hotbar(); return h[Math.min(this.selected, h.length - 1)]; }
}
