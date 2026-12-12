import * as THREE from 'three';
import type { CollisionWorld } from '../physics/Collision';
import { clamp, damp } from '../core/math';

/** กล้องบุคคลที่สาม: หมุนรอบตัวละคร ติดตามแบบนุ่มนวล และไม่ทะลุอาคาร */
export class ThirdPersonCamera {
  yaw = 0;
  pitch = 0.35;
  distance = 8;
  private curDist = 8;
  sensitivity = 1;
  invertY = false;
  private target = new THREE.Vector3();
  private initialized = false;

  constructor(public camera: THREE.PerspectiveCamera, private col: CollisionWorld) {}

  rotate(dx: number, dy: number) {
    const s = 0.0032 * this.sensitivity;
    this.yaw -= dx * s;
    this.pitch = clamp(this.pitch + dy * s * (this.invertY ? -1 : 1), -0.25, 1.2);
  }
  zoom(delta: number) { this.distance = clamp(this.distance + delta * 0.8, 3.5, 14); }

  snap() { this.initialized = false; }

  update(dt: number, focus: THREE.Vector3) {
    const goal = new THREE.Vector3(focus.x, focus.y + 1.9, focus.z);
    if (!this.initialized) { this.target.copy(goal); this.curDist = this.distance; this.initialized = true; }
    // ติดตามแบบหน่วง (camera smoothing)
    this.target.x = damp(this.target.x, goal.x, 14, dt);
    this.target.y = damp(this.target.y, goal.y, 9, dt);
    this.target.z = damp(this.target.z, goal.z, 14, dt);

    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    // กันกล้องทะลุสิ่งกีดขวาง
    const hitT = this.col.raycast(this.target.x, this.target.y, this.target.z, dir.x, dir.y, dir.z, this.distance);
    const want = Math.max(1.2, hitT - 0.3);
    this.curDist = want < this.curDist ? want : damp(this.curDist, want, 4, dt);
    this.camera.position.copy(this.target).addScaledVector(dir, this.curDist);
    this.camera.lookAt(this.target);
  }
}
