import { newSaveData, type SaveData } from '../save/SaveManager';

/** สถานะเกมที่บันทึกได้ (ระบบต่าง ๆ อ่าน/เขียนผ่านออบเจกต์นี้) */
export class GameState {
  data: SaveData = newSaveData();
  reset(d?: SaveData) { this.data = d ?? newSaveData(); }
  flag(name: string) { return !!this.data.flags[name]; }
  setFlag(name: string, v = true) { this.data.flags[name] = v; }
  isCollected(id: string) { return this.data.collected.includes(id); }
  markCollected(id: string) { if (!this.isCollected(id)) this.data.collected.push(id); }
}
