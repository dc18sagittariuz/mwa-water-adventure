import * as THREE from 'three';
import type { CollisionWorld } from '../physics/Collision';
import { clamp, damp } from '../core/math';

/** กล้องบุคคลที่สาม: หมุนรอบตัวละคร ติดตามแบบนุ่มนวล และไม่ทะลุอาคาร */
export class ThirdPersonCamera {
  yaw = 0;
  /**
   * v10: ซูมเข้า ~15% (ระยะ 5.6 m จากเดิม 6.6 m) ก้มน้อยลง (~14°) และโฟกัสสูงขึ้นเล็กน้อย
   * ตัวละครจึงใหญ่ขึ้นและอยู่ต่ำกว่ากึ่งกลางจอเล็กน้อย เห็นฉากด้านหน้ามากขึ้น
   */
  pitch = 0.24;
  distance = 5.6;
  /** ระยะของโหมดกล้องปกติ / โหมดสำรวจมุมกว้าง (กด V) */
  static readonly NEAR = 5.6;
  static readonly WIDE = 11.5;
  wide = false;
  private curDist = 5.6;
  sensitivity = 1;
  invertY = false;
  private target = new THREE.Vector3();
  private initialized = false;
  private zoomDist = 5.6;
  private run = 0;
  private sway = 0;
  /** ความสูงจุดโฟกัสเหนือเท้า (ประมาณระดับไหล่-ศีรษะของตัวละคร) */
  focusHeight = 1.62;
  baseFov = 55;

  constructor(public camera: THREE.PerspectiveCamera, private col: CollisionWorld) {}

  rotate(dx: number, dy: number) {
    const s = 0.0032 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch + dy * s * (this.invertY ? -1 : 1), -0.25, 1.2);
  }
  zoom(delta: number) { this.distance = clamp(this.distance + delta * 0.6, 3.5, 14); this.wide = this.distance > 9; }
  /** สลับกล้องมุมใกล้ ↔ มุมกว้างสำหรับสำรวจ */
  toggleWide() {
    this.wide = !this.wide;
    this.distance = this.wide ? ThirdPersonCamera.WIDE : ThirdPersonCamera.NEAR;
    if (this.wide && this.pitch < 0.4) this.pitch = 0.42;
    if (!this.wide && this.pitch > 0.4) this.pitch = 0.24;
    return this.wide;
  }
  /** 0..1 ความเร็วการวิ่ง ใช้ทำให้กล้องมีชีวิตชีวาเล็กน้อยตอนวิ่ง */
  setRunAmount(k: number) { this.run = clamp(k, 0, 1); }

  snap() { this.initialized = false; }

  update(dt: number, focus: THREE.Vector3) {
    const goal = new THREE.Vector3(focus.x, focus.y + this.focusHeight, focus.z);
    if (!this.initialized) { this.target.copy(goal); this.curDist = this.distance; this.zoomDist = this.distance; this.initialized = true; }
    // ซูมแบบนุ่มนวล
    this.zoomDist = damp(this.zoomDist, this.distance, 10, dt);
    // ติดตามแบบหน่วง (camera smoothing)
    this.target.x = damp(this.target.x, goal.x, 14, dt);
    this.target.y = damp(this.target.y, goal.y, 9, dt);
    this.target.z = damp(this.target.z, goal.z, 14, dt);

    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    // กันกล้องทะลุสิ่งกีดขวาง
    const hitT = this.col.raycast(this.target.x, this.target.y, this.target.z, dir.x, dir.y, dir.z, this.zoomDist);
    const want = Math.max(1.2, hitT - 0.3);
    this.curDist = want < this.curDist ? want : damp(this.curDist, want, 4, dt);
    this.camera.position.copy(this.target).addScaledVector(dir, this.curDist);
    // ตอนวิ่ง: ถอยกล้อง/เพิ่ม FOV เล็กน้อย และโยกเบา ๆ (ไม่สั่น)
    this.sway += dt * 7 * this.run;
    const fov = this.baseFov + 5 * this.run;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = damp(this.camera.fov, fov, 4, dt); this.camera.updateProjectionMatrix(); }
    this.camera.position.y += Math.sin(this.sway * 2) * 0.03 * this.run;
    this.camera.lookAt(this.target);
  }
}
