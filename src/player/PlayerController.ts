import * as THREE from 'three';
import { CharacterModel, type AnimState } from './CharacterModel';
import type { CollisionWorld } from '../physics/Collision';
import type { Input } from '../core/Input';
import { WORLD_BOUNDS } from '../config/worldLayout';
import { clamp, damp, dampAngle } from '../core/math';

/**
 * ระบบควบคุมตัวละคร: เดิน วิ่ง กระโดด แรงโน้มถ่วง ตรวจพื้น และป้องกันการทะลุ
 */
export class PlayerController {
  model: CharacterModel;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  facing = 0;
  grounded = true;
  state: AnimState = 'idle';
  readonly radius = 0.42;
  readonly height = 2.2;
  walkSpeed = 5;
  runSpeed = 9;
  jumpSpeed = 9;
  gravity = 26;
  private stepDist = 0;
  private airTime = 0;
  onFootstep?: (running: boolean) => void;
  onJump?: () => void;
  onLand?: () => void;
  onFell?: () => void;

  constructor(scene: THREE.Scene, private col: CollisionWorld, private input: Input) {
    this.model = new CharacterModel({ skin: '#f3c99b', shirt: '#29b6f6', pants: '#1a3a6b', hat: 'helmet', hatColor: '#ffffff', accent: undefined });
    // โลโก้หยดน้ำบนหมวก (ตกแต่ง)
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: '#1e88e5' }));
    dot.position.set(0, 0.68, 0.36);
    this.model.head.add(dot);
    scene.add(this.model.root);
  }

  teleport(x: number, z: number, yaw?: number) {
    this.pos.set(x, this.col.groundHeight(x, z, 50), z);
    this.vel.set(0, 0, 0);
    if (yaw !== undefined) this.facing = yaw;
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.facing;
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
    const accel = this.grounded ? 14 : 4;
    this.vel.x = damp(this.vel.x, mx * speed, accel, dt);
    this.vel.z = damp(this.vel.z, mz * speed, accel, dt);
    if (ml > 0.001 && mag > 0.1) this.facing = dampAngle(this.facing, Math.atan2(mx, mz), 12, dt);

    // เคลื่อนที่แนวราบทีละแกน (เลื่อนไถลตามผนังได้)
    const startBlocked = this.blocked(this.pos.x, this.pos.z);
    const steps = Math.max(1, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / 0.25));
    for (let i = 0; i < steps; i++) {
      const nx = this.pos.x + (this.vel.x * dt) / steps;
      if (startBlocked || !this.blocked(nx, this.pos.z)) this.pos.x = nx; else this.vel.x = 0;
      const nz = this.pos.z + (this.vel.z * dt) / steps;
      if (startBlocked || !this.blocked(this.pos.x, nz)) this.pos.z = nz; else this.vel.z = 0;
    }
    const b = WORLD_BOUNDS;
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

    // animation
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (!this.grounded && this.airTime > 0.08) this.state = this.vel.y > 0 ? 'jump' : 'fall';
    else if (hs > 6.5) this.state = 'run';
    else if (hs > 0.6) this.state = 'walk';
    else this.state = 'idle';
    this.model.animate(this.state, dt, hs);
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.facing;

    if (this.grounded && hs > 0.6) {
      this.stepDist += hs * dt;
      const every = this.state === 'run' ? 1.6 : 1.25;
      if (this.stepDist > every) { this.stepDist = 0; this.onFootstep?.(this.state === 'run'); }
    }
  }
}
