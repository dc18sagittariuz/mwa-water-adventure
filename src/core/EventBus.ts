/** ระบบส่งเหตุการณ์ระหว่างโมดูล ช่วยให้แต่ละระบบไม่ผูกติดกัน */
export interface GameEvents {
  'item:collected': { item: string; count: number; source?: string };
  'interact': { tag: string; id: string };
  'minigame:complete': { id: string };
  'npc:talk': { npc: string };
  'quest:accepted': { quest: string };
  'quest:updated': { quest: string };
  'quest:ready': { quest: string };
  'quest:completed': { quest: string };
  'zone:unlocked': { zone: string };
  'checkpoint': { id: string };
  'level:up': { level: number };
  'achievement': { id: string };
  'toast': { text: string; kind?: 'info' | 'success' | 'warn' };
  'progress:changed': {};
  'inventory:changed': {};
  /** ซื้อ/สวม/ถอดของจากร้านแต่งตัว */
  'wardrobe:changed': {};
  'save': { reason: string };
  /** ตอบคำถามแบบเลือกตอบในมินิเกม (ใช้เก็บสถิติข้อที่ตอบผิดบ่อย) */
  'quiz:answer': { question: string; option: string; index: number; correct: boolean };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private map = new Map<keyof GameEvents, Handler<any>[]>();
  on<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>) {
    const list = this.map.get(type) ?? [];
    list.push(fn);
    this.map.set(type, list);
    return () => this.off(type, fn);
  }
  off<K extends keyof GameEvents>(type: K, fn: Handler<GameEvents[K]>) {
    const list = this.map.get(type);
    if (list) this.map.set(type, list.filter((f) => f !== fn));
  }
  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]) {
    (this.map.get(type) ?? []).slice().forEach((f) => f(payload));
  }
}

export const bus = new EventBus();
