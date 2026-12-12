import type { AnimName, OneShot } from './CharacterConfig';

/**
 * Animation State Machine ที่ใช้ร่วมกันระหว่างโมเดล GLB และตัวละครสำรอง
 * - ตัดสินใจท่าจากสถานะการเคลื่อนที่ (ความเร็ว, ลอยตัว, หมุนตัว, กำลังคุย)
 * - เปลี่ยนท่าแบบ crossfade 0.15–0.30 วินาที (ไม่ตัดท่าทันที)
 * - ท่าเล่นครั้งเดียว (โบกมือ หยิบของ ตรวจตัวอย่าง ดีใจ กดปุ่ม ลงพื้น) กลับสู่ท่าเคลื่อนที่อัตโนมัติ
 */
export interface AnimBackend {
  /** เปลี่ยนไปยังท่า name ด้วยระยะเวลา crossfade (วินาที) */
  fadeTo(name: AnimName, duration: number): void;
  /** ความยาวของท่า (วินาที) สำหรับท่าที่เล่นครั้งเดียว */
  duration(name: AnimName): number;
}

export interface LocoInput {
  /** ความเร็วแนวราบ (m/s) */
  speed: number;
  /** ความเร็วแนวดิ่ง */
  vy: number;
  grounded: boolean;
  /** ความเร็วการหมุนตัว (rad/s) */
  turnRate: number;
  talking?: boolean;
  /** ระยะจากเท้าถึงพื้น (ใช้กับเงาใต้เท้า) */
  groundGap?: number;
}

const ONESHOTS: AnimName[] = ['wave', 'pickup', 'inspect', 'celebrate', 'interact', 'land', 'jumpStart'];

export class AnimationStateMachine {
  current: AnimName = 'idle';
  time = 0;
  private airTime = 0;
  private wasGrounded = true;
  private pending: OneShot | null = null;
  /** เกณฑ์ความเร็ว (มี hysteresis เพื่อไม่ให้สลับท่าไปมา) */
  walkIn = 0.35; walkOut = 0.2; runIn = 6.6; runOut = 6.0;

  constructor(private backend: AnimBackend, speeds: { walkSpeed: number; runSpeed: number }) {
    const mid = (speeds.walkSpeed + speeds.runSpeed) / 2;
    this.runIn = mid - 0.4; this.runOut = mid - 1.0;
    backend.fadeTo('idle', 0);
  }

  setBackend(b: AnimBackend) {
    this.backend = b;
    b.fadeTo(this.current, 0);
  }

  /** ขอเล่นท่าครั้งเดียว เช่น 'pickup' 'celebrate' */
  request(a: OneShot) { this.pending = a; }

  private go(name: AnimName, fade = 0.22) {
    if (name === this.current && !ONESHOTS.includes(name)) return;
    this.current = name;
    this.time = 0;
    this.backend.fadeTo(name, Math.min(0.3, Math.max(0.15, fade)));
  }

  private locomotion(inp: LocoInput): AnimName {
    const c = this.current;
    const s = inp.speed;
    if (c === 'run' ? s > this.runOut : s > this.runIn) return 'run';
    if ((c === 'walk' || c === 'run') ? s > this.walkOut : s > this.walkIn) return 'walk';
    if (inp.talking) return 'talk';
    if (Math.abs(inp.turnRate) > (c === 'turn' ? 1.2 : 2.4)) return 'turn';
    return 'idle';
  }

  update(dt: number, inp: LocoInput) {
    this.time += dt;
    const c = this.current;
    if (!inp.grounded) {
      this.airTime += dt;
      if (c !== 'jumpStart' && c !== 'jumpLoop') {
        if (inp.vy > 1) this.go('jumpStart', 0.15);
        else if (this.airTime > 0.15) this.go('jumpLoop', 0.2);
      } else if (c === 'jumpStart' && this.time > this.backend.duration('jumpStart') * 0.85) this.go('jumpLoop', 0.18);
      this.wasGrounded = false;
      return;
    }
    // ลงพื้น
    if (!this.wasGrounded) {
      const hard = this.airTime > 0.25;
      this.wasGrounded = true;
      this.airTime = 0;
      if (hard) { this.go('land', 0.15); return; }
    }
    this.airTime = 0;

    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      if (p !== 'land' && p !== 'jumpStart') { this.go(p, 0.2); return; }
    }

    if (ONESHOTS.includes(c)) {
      const dur = this.backend.duration(c);
      const moving = inp.speed > 1.5;
      // ท่าครั้งเดียวจะถูกยกเลิกเมื่อผู้เล่นเริ่มเดิน (ลงพื้นยกเลิกได้เร็วกว่า)
      const cancel = moving && (c === 'land' ? this.time > 0.08 : this.time > 0.25);
      if (!cancel && this.time < dur - 0.18) return;
      this.go(this.locomotion(inp), c === 'land' ? 0.18 : 0.28);
      return;
    }
    if (c === 'jumpStart' || c === 'jumpLoop') { this.go(this.locomotion(inp), 0.2); return; }

    const next = this.locomotion(inp);
    if (next !== c) {
      const fade = (c === 'walk' && next === 'run') || (c === 'run' && next === 'walk') ? 0.3 : next === 'turn' || c === 'turn' ? 0.2 : 0.25;
      this.go(next, fade);
    }
  }
}
