import { LEVELS } from '../config/levels';
import { ACHIEVEMENTS } from '../config/achievements';
import type { GameState } from './GameState';
import { bus } from './EventBus';

/** XP, เลเวล, เหรียญ Water Drop และเหรียญรางวัล (แยกจากค่าคุณภาพน้ำ) */
export class Progression {
  constructor(private state: GameState) {}
  get xp() { return this.state.data.player.xp; }
  get coins() { return this.state.data.player.coins; }
  get level() {
    let lv = LEVELS[0];
    for (const l of LEVELS) if (this.xp >= l.xp) lv = l;
    return lv;
  }
  get nextLevel() { return LEVELS.find((l) => l.xp > this.xp) ?? null; }
  /** สัดส่วน XP ภายในเลเวลปัจจุบัน 0..1 */
  get levelProgress() {
    const n = this.nextLevel;
    if (!n) return 1;
    return (this.xp - this.level.xp) / (n.xp - this.level.xp);
  }
  addXP(n: number) {
    const before = this.level.level;
    this.state.data.player.xp += n;
    const after = this.level.level;
    if (after > before) bus.emit('level:up', { level: after });
    bus.emit('progress:changed', {});
  }
  addCoins(n: number) { this.state.data.player.coins += n; bus.emit('progress:changed', {}); }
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
    return d.player.xp * 10 + d.player.coins * 5 + d.achievements.length * 100 + done * 200;
  }
}
