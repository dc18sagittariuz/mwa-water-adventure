import * as THREE from 'three';
import { Character } from '../characters/Character';
import { CHARACTER_CONFIGS, type AnimName, type OneShot } from '../characters/CharacterConfig';
import type { CollisionWorld } from '../physics/Collision';
import type { Outfit } from '../core/Wardrobe';
import type { Input } from '../core/Input';
import { PLAY_BOUNDS } from '../world/config/worldLayout';
import { clamp, damp, dampAngle } from '../core/math';

/**
 * ระบบควบคุมตัวละคร: เดิน วิ่ง กระโดด แรงโน้มถ่วง ตรวจพื้น และป้องกันการทะลุ
 */
export class PlayerController {
  /** โมเดลที่มองเห็น (แยกจาก collider/controller) */
  character: Character;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  facing = 0;
  grounded = true;
  state: AnimName = 'idle';
  readonly radius: number;
  readonly height: number;
  walkSpeed: number;
  runSpeed: number;
  private turnRate = 0;
  private wantFacing: number | null = null;
  jumpSpeed = 9;
  gravity = 26;
  private stepDist = 0;
  private airTime = 0;
  onFootstep?: (running: boolean) => void;
  onJump?: () => void;
  onLand?: () => void;
  onFell?: () => void;

  constructor(scene: THREE.Scene, private col: CollisionWorld, private input: Input) {
    const cfg = CHARACTER_CONFIGS.player;
    this.radius = cfg.collider.radius;
    this.height = cfg.collider.height;
    this.walkSpeed = cfg.walkSpeed;
    this.runSpeed = cfg.runSpeed;
    this.character = new Character(cfg);
    scene.add(this.character.root);
  }

  /** เปลี่ยนโมเดลผู้เล่น (ชาย/หญิง) โดยไม่กระทบ collider ตำแหน่ง และการควบคุม */
  setPreset(id: string) {
    if (this.character.config.id === id) return;
    const cfg = CHARACTER_CONFIGS[id] ?? CHARACTER_CONFIGS.player;
    const old = this.character;
    const c = new Character(cfg);
    c.root.position.copy(old.root.position);
    c.root.rotation.copy(old.root.rotation);
    old.root.parent?.add(c.root);
    old.dispose();
    this.character = c;
    c.setOutfit(this.outfit);
  }

  private outfit: Outfit = {};
  /** ของแต่งตัวจากร้าน (คงไว้เมื่อสลับตัวละครชาย/หญิง) */
  setOutfit(o: Outfit) { this.outfit = o; this.character.setOutfit(o); }

  /** เล่นท่าครั้งเดียว (หยิบของ ตรวจตัวอย่าง ดีใจ กดปุ่ม โบกมือ) */
  play(a: OneShot) { this.character.play(a); }

  /** หันตัวไปทางจุดหนึ่งแบบนุ่มนวล (ตอนเริ่มคุยกับ NPC) */
  faceTowards(x: number, z: number) { this.wantFacing = Math.atan2(x - this.pos.x, z - this.pos.z); }

  teleport(x: number, z: number, yaw?: number) {
    this.pos.set(x, this.col.groundHeight(x, z, 50), z);
    this.vel.set(0, 0, 0);
    if (yaw !== undefined) this.facing = yaw;
    this.wantFacing = null;
    this.character.root.position.copy(this.pos);
    this.character.root.rotation.y = this.facing;
  }

  private blocked(x: number, z: number) {
    return this.col.collides(x, z, this.pos.y, this.height, this.radius);
  }

  update(dt: number, camYaw: number, canMove: boolean) {
    const inp = this.input;
    let f = 0, r = 0;
    if (canMove) {
      if (inp.down('KeyW') || inp.down('ArrowUp')) f += 1;
      if (inp.down('KeyS') || inp.down('ArrowDown')) f -= 1;
      if (inp.down('KeyD') || inp.down('ArrowRight')) r += 1;
      if (inp.down('KeyA') || inp.down('ArrowLeft')) r -= 1;
      if (inp.joy.active) { f += -inp.joy.y; r += inp.joy.x; }
    }
    const mag = Math.min(1, Math.hypot(f, r));
    const running = canMove && (inp.down('ShiftLeft') || inp.down('ShiftRight') || inp.runToggle || (inp.joy.active && mag > 0.95 && inp.runToggle));
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let mx = fx * f + rx * r, mz = fz * f + rz * r;
    const ml = Math.hypot(mx, mz);
    if (ml > 0.001) { mx /= ml; mz /= ml; }
    const speed = (running ? this.runSpeed : this.walkSpeed) * mag;
    // เร่ง/ชะลอแบบนุ่มนวล: ออกตัวเร็วกว่าหยุดเล็กน้อย ในอากาศควบคุมได้น้อยลง
    const curSpeed = Math.hypot(this.vel.x, this.vel.z);
    const accel = !this.grounded ? 3.5 : speed > curSpeed ? 9 : 11;
    this.vel.x = damp(this.vel.x, mx * speed, accel, dt);
    this.vel.z = damp(this.vel.z, mz * speed, accel, dt);
    const prevFacing = this.facing;
    if (ml > 0.001 && mag > 0.1) {
      this.wantFacing = null;
      // หมุนตัวเร็วเมื่อเดินช้า และนุ่มขึ้นเมื่อวิ่งเร็ว
      this.facing = dampAngle(this.facing, Math.atan2(mx, mz), curSpeed > 6 ? 8 : 11, dt);
    } else if (this.wantFacing !== null) {
      this.facing = dampAngle(this.facing, this.wantFacing, 7, dt);
    }
    let dF = this.facing - prevFacing;
    while (dF > Math.PI) dF -= Math.PI * 2;
    while (dF < -Math.PI) dF += Math.PI * 2;
    this.turnRate = damp(this.turnRate, dF / Math.max(dt, 1e-3), 12, dt);

    // เคลื่อนที่แนวราบทีละแกน (เลื่อนไถลตามผนังได้)
    const startBlocked = this.blocked(this.pos.x, this.pos.z);
    const steps = Math.max(1, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / 0.25));
    for (let i = 0; i < steps; i++) {
      const nx = this.pos.x + (this.vel.x * dt) / steps;
      if (startBlocked || !this.blocked(nx, this.pos.z)) this.pos.x = nx; else this.vel.x = 0;
      const nz = this.pos.z + (this.vel.z * dt) / steps;
      if (startBlocked || !this.blocked(this.pos.x, nz)) this.pos.z = nz; else this.vel.z = 0;
    }
    const b = PLAY_BOUNDS;
    this.pos.x = clamp(this.pos.x, b.minX, b.maxX);
    this.pos.z = clamp(this.pos.z, b.minZ, b.maxZ);

    // กระโดดและแรงโน้มถ่วง
    if (canMove && this.grounded && (inp.wasPressed('Space'))) {
      this.vel.y = this.jumpSpeed;
      this.grounded = false;
      this.onJump?.();
    }
    const prevY = this.pos.y;
    this.vel.y -= this.gravity * dt;
    this.pos.y += this.vel.y * dt;
    const ground = this.col.groundHeight(this.pos.x, this.pos.z, Math.max(prevY, this.pos.y), this.radius * 0.7);
    const wasGrounded = this.grounded;
    if (this.pos.y <= ground) {
      this.pos.y = ground;
      this.vel.y = 0;
      this.grounded = true;
    } else if (wasGrounded && this.vel.y <= 0 && this.pos.y - ground < 0.45) {
      this.pos.y = ground; // เดินลงทางลาด
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    if (!this.grounded) this.airTime += dt;
    else {
      if (!wasGrounded && this.airTime > 0.25) this.onLand?.();
      this.airTime = 0;
    }

    // ตกน้ำหรือหลุดแผนที่ → กลับ Checkpoint อย่างนุ่มนวล
    if (this.pos.y < -1.4) this.onFell?.();

    // animation (state machine อยู่ใน Character)
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.character.root.position.copy(this.pos);
    this.character.root.rotation.y = this.facing;
    this.character.update(dt, { speed: hs, vy: this.vel.y, grounded: this.grounded, turnRate: this.turnRate, groundGap: this.pos.y - ground });
    this.state = this.character.state;

    if (this.grounded && hs > 0.6) {
      this.stepDist += hs * dt;
      // จังหวะเสียงเท้าตรงกับรอบก้าว (stride/2)
      const every = hs <= 5 ? (0.9 + 0.14 * hs) / 2 : (1.6 + 0.3 * Math.min(4, hs - 5)) / 2;
      if (this.stepDist > every) { this.stepDist = 0; this.onFootstep?.(hs > 6.5); }
    }
  }
}
