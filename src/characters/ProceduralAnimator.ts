import * as THREE from 'three';
import type { AnimName } from './CharacterConfig';
import type { AnimBackend } from './AnimationStateMachine';
import { BI, BONES, type BoneName, type ProceduralBody } from './ProceduralBody';

/**
 * แอนิเมชันของตัวละครสำรองแบบ procedural (in-place ไม่มี root motion)
 * - แต่ละท่าเป็นฟังก์ชันที่คืนค่ามุมของกระดูก
 * - ผสมหลายท่าพร้อมกันด้วยน้ำหนัก (crossfade) แทนการตัดท่า
 * - รอบการก้าวเท้าคำนวณจากระยะทางที่เดินจริง → เท้าไม่ไถล
 */

const NB = BONES.length;
const HIPS_Y = NB * 3, HIPS_Z = NB * 3 + 1, EYE = NB * 3 + 2, MOUTH = NB * 3 + 3, BROW = NB * 3 + 4, PROPR = NB * 3 + 5;
const SIZE = NB * 3 + 6;
type Pose = Float32Array;

export interface PoseCtx {
  /** เวลาโดยรวม (วินาที) */
  T: number;
  /** เฟสการก้าวเท้า (เรเดียน) */
  phase: number;
  speed: number;
  vy: number;
  holding: boolean;
  turnRate: number;
}

const ONE_SHOT_DUR: Partial<Record<AnimName, number>> = {
  jumpStart: 0.3, land: 0.38, wave: 1.9, pickup: 1.1, inspect: 2.4, celebrate: 2.1, interact: 0.85,
};

const r = (o: Pose, b: BoneName, x: number, y = 0, z = 0) => { const i = BI[b] * 3; o[i] += x; o[i + 1] += y; o[i + 2] += z; };
const S = Math.sin, C = Math.cos;
const pos = (v: number) => (v > 0 ? v : 0);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** envelope ขึ้นช้า ลงช้า สำหรับท่าครั้งเดียว */
const env = (t: number, dur: number, a = 0.25, d = 0.3) => {
  const x = Math.min(clamp01(t / a), clamp01((dur - t) / d));
  return x * x * (3 - 2 * x);
};

/** ท่ายืนพื้นฐาน + หายใจ */
function stand(o: Pose, g: PoseCtx, breathe = 1) {
  const b = S(g.T * 1.9) * breathe;
  r(o, 'spine', 0.02 - 0.012 * b);
  r(o, 'chest', -0.015 * b);
  r(o, 'upperArmL', 0.04, 0, -0.27 - 0.02 * b);
  r(o, 'upperArmR', 0.04, 0, 0.27 + 0.02 * b);
  r(o, 'foreArmL', -0.18); r(o, 'foreArmR', -0.18);
  r(o, 'handL', 0, 0.2, -0.05); r(o, 'handR', 0, -0.2, 0.05);
  r(o, 'thighL', -0.03, 0, -0.03); r(o, 'thighR', -0.03, 0, 0.03);
  r(o, 'shinL', 0.06); r(o, 'shinR', 0.06);
  r(o, 'footL', -0.03); r(o, 'footR', -0.03);
}

function holdLeft(o: Pose, g: PoseCtx, w = 1) {
  if (!g.holding || w <= 0) return;
  const i = BI.upperArmL * 3, j = BI.foreArmL * 3, k = BI.handL * 3;
  // แทนที่ท่าแขนซ้ายด้วยท่าถืออุปกรณ์ (แท็บเล็ต วิทยุ ขวด)
  o[i] = o[i] * (1 - w) + (-0.35 + 0.03 * S(g.T * 1.9)) * w;
  o[i + 1] = o[i + 1] * (1 - w) + 0.2 * w;
  o[i + 2] = o[i + 2] * (1 - w) + -0.22 * w;
  o[j] = o[j] * (1 - w) + -1.35 * w;
  o[j + 1] = o[j + 1] * (1 - w) + 0.35 * w;
  o[k] = o[k] * (1 - w) + 0.55 * w;
  o[k + 1] = o[k + 1] * (1 - w) + 0.3 * w;
  o[k + 2] = o[k + 2] * (1 - w);
}

function legsCycle(o: Pose, p: number, amp: number, knee: number, kneeBase: number) {
  const sp = S(p), cp = C(p);
  const tL = amp * sp, tR = -amp * sp;
  const kL = kneeBase + knee * pos(-cp), kR = kneeBase + knee * pos(cp);
  r(o, 'thighL', tL); r(o, 'thighR', tR);
  r(o, 'shinL', kL); r(o, 'shinR', kR);
  // เท้าขนานพื้น + ยกปลายเท้าตอนส้นเท้าแตะ
  r(o, 'footL', -(tL + kL) * 0.75 - 0.18 * pos(-sp) + 0.25 * pos(sp) * pos(-cp));
  r(o, 'footR', -(tR + kR) * 0.75 - 0.18 * pos(sp) + 0.25 * pos(-sp) * pos(cp));
}

const POSES: Record<AnimName, (o: Pose, g: PoseCtx, t: number) => void> = {
  idle(o, g) {
    stand(o, g);
    // ถ่ายน้ำหนักตัว มองไปรอบ ๆ ช้า ๆ
    const w = S(g.T * 0.55);
    r(o, 'hips', 0, 0.03 * w, 0.025 * w);
    r(o, 'thighL', 0, 0, -0.025 * w); r(o, 'thighR', 0, 0, -0.025 * w);
    r(o, 'spine', 0, 0, -0.02 * w);
    r(o, 'head', 0.03 * S(g.T * 0.6), 0.22 * S(g.T * 0.31) * S(g.T * 0.17), 0.03 * S(g.T * 0.45));
    o[HIPS_Y] += -0.008 + 0.004 * S(g.T * 1.9);
    holdLeft(o, g);
  },
  walk(o, g) {
    const s = Math.max(0.6, g.speed);
    const amp = Math.min(0.62, 0.22 + 0.08 * s);
    const p = g.phase, sp = S(p), cp = C(p);
    legsCycle(o, p, amp, 0.55 + 0.06 * s, 0.1);
    r(o, 'upperArmL', -amp * 0.8 * sp, 0, -0.26);
    r(o, 'upperArmR', amp * 0.8 * sp, 0, 0.26);
    r(o, 'foreArmL', -0.3 - 0.25 * pos(-sp)); r(o, 'foreArmR', -0.3 - 0.25 * pos(sp));
    r(o, 'handL', 0, 0.2); r(o, 'handR', 0, -0.2);
    r(o, 'hips', 0, -0.13 * sp, 0.035 * cp);
    r(o, 'spine', 0.05 + 0.006 * s, 0.07 * sp, -0.02 * cp);
    r(o, 'chest', 0, 0.09 * sp);
    r(o, 'head', -0.04 + 0.025 * C(2 * p), -0.05 * sp);
    o[HIPS_Y] += 0.022 * C(2 * p) - 0.02;
    holdLeft(o, g, 0.85);
  },
  run(o, g) {
    const s = Math.max(4, g.speed);
    const amp = Math.min(1.0, 0.55 + 0.05 * s);
    const p = g.phase, sp = S(p), cp = C(p);
    legsCycle(o, p, amp, 1.45, 0.3);
    r(o, 'thighL', -0.18); r(o, 'thighR', -0.18);
    r(o, 'upperArmL', -0.85 * sp, 0, -0.32);
    r(o, 'upperArmR', 0.85 * sp, 0, 0.32);
    r(o, 'foreArmL', -1.35 - 0.2 * sp, 0.25); r(o, 'foreArmR', -1.35 + 0.2 * sp, -0.25);
    r(o, 'hips', 0.05, -0.16 * sp, 0.04 * cp);
    r(o, 'spine', 0.16, 0.08 * sp);
    r(o, 'chest', 0.05, 0.12 * sp);
    r(o, 'head', -0.14, -0.07 * sp);
    o[HIPS_Y] += 0.045 * Math.abs(C(p)) - 0.05;
    holdLeft(o, g, 0.7);
  },
  turn(o, g) {
    stand(o, g, 0.5);
    const p = g.T * 10;
    r(o, 'thighL', -0.28 * pos(S(p))); r(o, 'shinL', 0.55 * pos(S(p))); r(o, 'footL', -0.2 * pos(S(p)));
    r(o, 'thighR', -0.28 * pos(-S(p))); r(o, 'shinR', 0.55 * pos(-S(p))); r(o, 'footR', -0.2 * pos(-S(p)));
    r(o, 'hips', 0, 0, 0.04 * S(p));
    const dir = Math.sign(g.turnRate);
    r(o, 'head', 0, dir * 0.28);
    r(o, 'chest', 0, dir * 0.1);
    o[HIPS_Y] += -0.015;
    holdLeft(o, g);
  },
  talk(o, g) {
    stand(o, g);
    const T = g.T;
    const g1 = S(T * 2.3), g2 = S(T * 1.7 + 1), g3 = S(T * 1.3 + 2);
    r(o, 'upperArmR', -0.45 - 0.25 * pos(g1), 0.1, 0.1 + 0.08 * g3);
    r(o, 'foreArmR', -0.95 - 0.35 * g2, -0.3);
    r(o, 'handR', 0.2 * g1, 0, 0.3 * g2);
    r(o, 'upperArmL', -0.15 - 0.15 * pos(-g1), 0, 0.05);
    r(o, 'foreArmL', -0.5 - 0.3 * pos(g3));
    r(o, 'head', 0.05 * S(T * 4.1) * pos(g2), 0.08 * g3, 0.06 * S(T * 2));
    r(o, 'chest', 0, 0.05 * g1);
    const m = pos(S(T * 13)) * (0.5 + 0.5 * pos(S(T * 3.1 + 1)));
    o[MOUTH] += 0.1 + 0.7 * m;
    o[BROW] += 0.5 * pos(g1);
    holdLeft(o, g);
  },
  jumpStart(o, g, t) {
    const k = clamp01(t / 0.2);
    stand(o, g, 0);
    r(o, 'thighL', 0.05 - 0.3 * k); r(o, 'thighR', 0.1);
    r(o, 'shinL', 0.4 * k); r(o, 'shinR', 0.1);
    r(o, 'footL', 0.3); r(o, 'footR', 0.5);
    r(o, 'upperArmL', -1.2 * k, 0, -0.45 * k); r(o, 'upperArmR', -1.2 * k, 0, 0.45 * k);
    r(o, 'foreArmL', -0.3); r(o, 'foreArmR', -0.3);
    r(o, 'spine', -0.08 * k); r(o, 'head', -0.12 * k);
    o[MOUTH] += 0.35; o[BROW] += 0.4;
  },
  jumpLoop(o, g) {
    const fall = clamp01(-g.vy / 7);
    const up = 1 - fall;
    const b = S(g.T * 7) * 0.08;
    r(o, 'thighL', -0.95 * up - 0.35 * fall); r(o, 'shinL', 1.35 * up + 0.35 * fall); r(o, 'footL', 0.1 * up - 0.2 * fall);
    r(o, 'thighR', -0.25 * up - 0.05 * fall); r(o, 'shinR', 0.65 * up + 0.2 * fall); r(o, 'footR', 0.3 * up - 0.1 * fall);
    r(o, 'upperArmL', -0.35 * up - 0.1 * fall + b, 0, -1.2 * up - 1.45 * fall);
    r(o, 'upperArmR', -0.35 * up - 0.1 * fall - b, 0, 1.2 * up + 1.45 * fall);
    r(o, 'foreArmL', -0.6 * up - 0.25 * fall); r(o, 'foreArmR', -0.6 * up - 0.25 * fall);
    r(o, 'spine', 0.08 * up + 0.04 * fall); r(o, 'head', -0.08 * up + 0.12 * fall);
    o[MOUTH] += 0.45 * up + 0.25; o[BROW] += 0.6;
  },
  land(o, g, t) {
    const dur = ONE_SHOT_DUR.land!;
    const a = Math.pow(clamp01(1 - t / dur), 1.6) * clamp01(t / 0.06 + 0.4);
    stand(o, g, 0);
    r(o, 'thighL', -0.75 * a, 0, -0.06 * a); r(o, 'thighR', -0.75 * a, 0, 0.06 * a);
    r(o, 'shinL', 1.35 * a); r(o, 'shinR', 1.35 * a);
    r(o, 'footL', -0.6 * a); r(o, 'footR', -0.6 * a);
    r(o, 'spine', 0.35 * a); r(o, 'head', -0.25 * a);
    r(o, 'upperArmL', -0.45 * a, 0, -0.45 * a); r(o, 'upperArmR', -0.45 * a, 0, 0.45 * a);
    o[HIPS_Y] += -0.17 * a;
    o[EYE] -= 0.45 * a;
    holdLeft(o, g, 1 - a);
  },
  wave(o, g, t) {
    const k = env(t, ONE_SHOT_DUR.wave!, 0.28, 0.32);
    stand(o, g);
    r(o, 'upperArmR', -0.25 * k, 0, 2.45 * k);
    r(o, 'foreArmR', -0.25 * k, 0, (0.35 + 0.5 * S(t * 11)) * k);
    r(o, 'handR', 0, -0.3 * k, 0.2 * k);
    r(o, 'head', -0.05 * k, -0.1 * k, -0.12 * k);
    r(o, 'chest', 0, 0, -0.06 * k);
    o[MOUTH] += 0.55 * k; o[BROW] += 0.6 * k; o[EYE] -= 0.15 * k;
    holdLeft(o, g);
  },
  pickup(o, g, t) {
    const dur = ONE_SHOT_DUR.pickup!;
    const k = env(t, dur, 0.4, 0.5);
    stand(o, g, 1 - k);
    r(o, 'thighL', -1.0 * k, 0, -0.1 * k); r(o, 'thighR', -0.75 * k, 0, 0.1 * k);
    r(o, 'shinL', 1.7 * k); r(o, 'shinR', 1.35 * k);
    r(o, 'footL', -0.75 * k); r(o, 'footR', -0.6 * k);
    r(o, 'spine', 0.4 * k); r(o, 'chest', 0.25 * k);
    r(o, 'head', -0.15 * k);
    r(o, 'upperArmR', -0.85 * k, 0, -0.12 * k); r(o, 'foreArmR', -0.25 * k);
    r(o, 'handR', 0.5 * k);
    r(o, 'upperArmL', -0.45 * k, 0, 0.1 * k); r(o, 'foreArmL', -0.7 * k);
    o[HIPS_Y] += -0.27 * k;
    holdLeft(o, g, 1 - k);
  },
  inspect(o, g, t) {
    const dur = ONE_SHOT_DUR.inspect!;
    const k = env(t, dur, 0.35, 0.4);
    stand(o, g);
    r(o, 'upperArmR', -0.95 * k, 0.15 * k, -0.12 * k);
    r(o, 'foreArmR', -1.45 * k, -0.3 * k);
    r(o, 'handR', 0.25 * k, 0, 0.35 * S(t * 6) * k * clamp01((t - 0.5) * 2));
    r(o, 'upperArmL', 0.35 * k, 0, -0.35 * k);
    r(o, 'foreArmL', -1.2 * k, 0.4 * k);
    r(o, 'head', 0.16 * k, 0.28 * k, 0.1 * k);
    r(o, 'chest', 0, 0.1 * k);
    o[PROPR] += k > 0.04 ? 1 : 0;
    o[BROW] += 0.5 * k; o[MOUTH] += 0.15 * k;
  },
  celebrate(o, g, t) {
    const dur = ONE_SHOT_DUR.celebrate!;
    const k = env(t, dur, 0.22, 0.35);
    const b = Math.abs(S(t * Math.PI * 2.3));
    stand(o, g, 0);
    r(o, 'upperArmL', -0.35 * k, 0, -2.45 * k);
    r(o, 'upperArmR', -0.35 * k, 0, 2.45 * k);
    r(o, 'foreArmL', -0.3 * k, 0, -0.55 * S(t * 14) * k);
    r(o, 'foreArmR', -0.3 * k, 0, 0.55 * S(t * 14 + 1) * k);
    r(o, 'thighL', -0.25 * b * k); r(o, 'thighR', -0.25 * b * k);
    r(o, 'shinL', 0.45 * b * k); r(o, 'shinR', 0.45 * b * k);
    r(o, 'footL', 0.3 * (1 - b) * k); r(o, 'footR', 0.3 * (1 - b) * k);
    r(o, 'spine', -0.1 * k); r(o, 'head', -0.18 * k, 0, 0.1 * S(t * 5) * k);
    o[HIPS_Y] += (0.09 * (1 - b) - 0.04) * k;
    o[EYE] -= 0.7 * k; o[MOUTH] += 0.95 * k; o[BROW] += 0.7 * k;
    holdLeft(o, g, 1 - k);
  },
  interact(o, g, t) {
    const dur = ONE_SHOT_DUR.interact!;
    const k = env(t, dur, 0.2, 0.3);
    const press = pos(S(clamp01((t - 0.2) / 0.4) * Math.PI));
    stand(o, g);
    r(o, 'upperArmR', -1.25 * k, 0, 0.0 * k);
    r(o, 'foreArmR', (-0.45 + 0.3 * press) * k);
    r(o, 'handR', -0.3 * press * k);
    r(o, 'spine', 0.1 * k + 0.05 * press); r(o, 'head', 0.12 * k);
    r(o, 'thighR', -0.15 * k); r(o, 'shinR', 0.2 * k);
    o[BROW] += 0.3 * k;
    holdLeft(o, g);
  },
};

interface Layer { name: AnimName; w: number; target: number; rate: number; t: number }

export class ProceduralAnimator implements AnimBackend {
  private layers: Layer[] = [];
  private acc = new Float32Array(SIZE);
  private tmp = new Float32Array(SIZE);
  private phase = 0;
  private blinkT = 2 + Math.random() * 3;
  private blink = 0;
  private T = Math.random() * 100;
  private yaw = 0; private pitch = 0;
  private lean = 0; private bank = 0;
  private lastSpeed = 0;
  holding: boolean;

  constructor(private body: ProceduralBody, holding: boolean) { this.holding = holding; }

  duration(name: AnimName) { return ONE_SHOT_DUR[name] ?? 1; }

  fadeTo(name: AnimName, duration: number) {
    const rate = duration <= 0 ? Infinity : 1 / duration;
    let found = false;
    for (const l of this.layers) {
      if (l.name === name && l.target === 1 && !ONE_SHOT_DUR[name]) { found = true; continue; }
      l.target = 0; l.rate = rate;
    }
    if (!found) {
      // ท่าครั้งเดียวเริ่มใหม่เสมอ
      this.layers.push({ name, w: duration <= 0 ? 1 : 0, target: 1, rate, t: 0 });
      if (duration <= 0) this.layers = this.layers.filter((l) => l.target === 1);
    }
  }

  /**
   * อัปเดตท่าทาง
   * @param look  มุมหันศีรษะ (yaw, pitch) ในพิกัดตัวละคร หรือ null
   */
  update(dt: number, speed: number, vy: number, turnRate: number, look: { yaw: number; pitch: number } | null) {
    this.T += dt;
    // เฟสการก้าวเท้าจากระยะทาง (stride ยาวขึ้นเมื่อเร็วขึ้น)
    const stride = speed <= 5 ? 0.9 + 0.14 * speed : 1.6 + 0.3 * Math.min(4, speed - 5);
    this.phase = (this.phase + (dt * speed / stride) * Math.PI * 2) % (Math.PI * 200);
    const g: PoseCtx = { T: this.T, phase: this.phase, speed, vy, holding: this.holding, turnRate };

    // ปรับน้ำหนักแต่ละชั้น
    for (const l of this.layers) {
      l.t += dt;
      const d = l.rate === Infinity ? 1 : dt * l.rate;
      l.w = l.target > l.w ? Math.min(l.target, l.w + d) : Math.max(l.target, l.w - d);
    }
    this.layers = this.layers.filter((l) => l.w > 0.0001 || l.target > 0);

    const acc = this.acc; acc.fill(0);
    let total = 0;
    for (const l of this.layers) {
      const w = l.w * l.w * (3 - 2 * l.w); // ease
      if (w <= 0) continue;
      const o = this.tmp; o.fill(0); o[EYE] = 1;
      POSES[l.name](o, g, l.t);
      for (let i = 0; i < SIZE; i++) acc[i] += o[i] * w;
      total += w;
    }
    if (total > 0) for (let i = 0; i < SIZE; i++) acc[i] /= total;
    else acc[EYE] = 1;

    // ---- ชั้นเสริม (additive) ----
    // เอนตัวตามการเร่ง/การเลี้ยว
    const accel = (speed - this.lastSpeed) / Math.max(dt, 1e-3);
    this.lastSpeed = speed;
    this.lean += (Math.max(-0.12, Math.min(0.12, accel * 0.012)) - this.lean) * (1 - Math.exp(-dt * 6));
    this.bank += (Math.max(-0.18, Math.min(0.18, -turnRate * speed * 0.012)) - this.bank) * (1 - Math.exp(-dt * 6));
    acc[BI.spine * 3] += this.lean;
    acc[BI.hips * 3 + 2] += this.bank;
    acc[BI.head * 3 + 2] -= this.bank * 0.5;
    // หันศีรษะมองเป้าหมาย
    const ty = look ? Math.max(-1.1, Math.min(1.1, look.yaw)) : 0;
    const tp = look ? Math.max(-0.35, Math.min(0.45, look.pitch)) : 0;
    const k = 1 - Math.exp(-dt * 5);
    this.yaw += (ty - this.yaw) * k; this.pitch += (tp - this.pitch) * k;
    acc[BI.neck * 3 + 1] += this.yaw * 0.35;
    acc[BI.head * 3 + 1] += this.yaw * 0.55;
    acc[BI.chest * 3 + 1] += this.yaw * 0.12;
    acc[BI.head * 3] += this.pitch;
    // กะพริบตา
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 0.14; this.blinkT = 2 + Math.random() * 3.5; }
    let eye = acc[EYE];
    if (this.blink > 0) { this.blink -= dt; eye *= Math.abs(this.blink / 0.07 - 1); }

    // ---- นำไปใช้กับกระดูก ----
    const bones = this.body.bones, rest = this.body.rest;
    for (let i = 0; i < NB; i++) bones[i].rotation.set(acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2]);
    bones[BI.hips].position.set(rest[BI.hips].x, rest[BI.hips].y + acc[HIPS_Y], rest[BI.hips].z + acc[HIPS_Z]);
    const e = Math.max(0.08, Math.min(1, eye));
    bones[BI.eyeL].scale.set(1, e, 1); bones[BI.eyeR].scale.set(1, e, 1);
    const m = Math.max(0, Math.min(1, acc[MOUTH]));
    bones[BI.mouth].scale.set(0.6 + m * 0.4, 0.04 + m * 1.0, 1);
    const br = acc[BROW] * 0.022;
    bones[BI.browL].position.y = rest[BI.browL].y + br;
    bones[BI.browR].position.y = rest[BI.browR].y + br;
    const pv = acc[PROPR] > 0.5 ? 1 : 1e-4;
    bones[BI.propR].scale.setScalar(pv);
    // ผมหางม้าแกว่งตามการเคลื่อนไหว
    bones[BI.hair].rotation.set(0.15 * Math.sin(this.phase * 2) * Math.min(1, speed / 6) - this.lean * 2, 0, 0.12 * Math.sin(this.T * 1.3) * 0.3);
  }

  /** สำหรับหน้า Preview: ท่าที่กำลังเล่นอยู่ */
  get activeLayers() { return this.layers.map((l) => `${l.name}:${l.w.toFixed(2)}`); }
}

export const PROCEDURAL_ONE_SHOT_DURATIONS = ONE_SHOT_DUR;
export { THREE };
