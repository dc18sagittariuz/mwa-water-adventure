import { LEVELS } from '../config/levels';
import { ACHIEVEMENTS } from '../config/achievements';
import type { GameState } from './GameState';
import { bus } from './EventBus';

/** XP, เลเวล, เหรียญ Water Drop และเหรียญรางวัล (แยกจากค่าคุณภาพน้ำ) */
export class Progression {
  constructor(private state: GameState) {}
  get xp() { return this.state.data.player.xp; }
  get coins() { return this.state.data.player.coins; }
  /** ระดับสูงสุด (Water Guardian) ได้เมื่อจบเกมครบทุกภารกิจหลักเท่านั้น ไม่ใช่จาก XP อย่างเดียว */
  private reachable(l: (typeof LEVELS)[number]) { return l.level < LEVELS.length || this.state.flag('guardian'); }
  get level() {
    let lv = LEVELS[0];
    for (const l of LEVELS) if (this.xp >= l.xp && this.reachable(l)) lv = l;
    return lv;
  }
  get nextLevel() { return LEVELS.find((l) => l.level > this.level.level) ?? null; }
  /** สัดส่วน XP ภายในเลเวลปัจจุบัน 0..1 */
  get levelProgress() {
    const n = this.nextLevel;
    if (!n) return 1;
    return Math.min(1, (this.xp - this.level.xp) / (n.xp - this.level.xp));
  }
  addXP(n: number) {
    const before = this.level.level;
    this.state.data.player.xp += n;
    const after = this.level.level;
    if (after > before) bus.emit('level:up', { level: after });
    bus.emit('progress:changed', {});
  }
  addCoins(n: number) { this.state.data.player.coins += n; bus.emit('progress:changed', {}); }
  /** เหรียญที่เคยได้ทั้งหมด (รวมที่ใช้ไปแล้ว) ใช้คิดคะแนน การซื้อของจึงไม่ทำให้คะแนนลด */
  get coinsEarned() { return this.coins + (this.state.data.player.spent ?? 0); }
  /** ใช้เหรียญ คืน false ถ้าไม่พอ */
  spendCoins(n: number) {
    const p = this.state.data.player;
    if (n < 0 || p.coins < n) return false;
    p.coins -= n;
    p.spent = (p.spent ?? 0) + n;
    bus.emit('progress:changed', {});
    return true;
  }
  hasAchievement(id: string) { return this.state.data.achievements.includes(id); }
  unlock(id: string) {
    if (this.hasAchievement(id) || !ACHIEVEMENTS.find((a) => a.id === id)) return;
    this.state.data.achievements.push(id);
    bus.emit('achievement', { id });
    bus.emit('progress:changed', {});
  }
  /** คะแนนรวม (Game Progress Score) */
  score() {
    const d = this.state.data;
    const done = Object.values(d.quests).filter((q) => q.state === 'completed').length;
    return d.player.xp * 10 + this.coinsEarned * 5 + d.achievements.length * 100 + done * 200;
  }
}
