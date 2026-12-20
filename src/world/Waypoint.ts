import * as THREE from 'three';
import type { V2 } from '../config/worldLayout';
import type { CollisionWorld } from '../physics/Collision';
import { worldHeight } from './Terrain';
import { findRoute, routeLength, sampleRoute } from './navGraph';

export interface WaypointTarget { x: number; z: number; label: string; kind: 'quest' | 'landmark' | 'zone' | 'checkpoint' | 'npc' }

/**
 * World Map V3 Phase 4 — จุดหมายที่ผู้เล่นเลือกจากแผนที่
 * แสดงในโลก 3 มิติแบบไม่รบกวน: ลำแสงจาง ๆ ที่จุดหมาย + ลูกศรเล็ก ๆ บนทางเดินช่วง 30 m ข้างหน้า
 * เส้นทางคำนวณจากกราฟทางเดิน (navGraph) ชุดเดียวกับแผนที่และมินิแมป
 */
export class WaypointSystem {
  target: WaypointTarget | null = null;
  route: V2[] = [];
  private group = new THREE.Group();
  private beam: THREE.Mesh;
  private ring: THREE.Mesh;
  private crumbs: THREE.InstancedMesh;
  private lastRouteAt = new THREE.Vector2(1e9, 1e9);
  private routeAge = 0;
  private dummy = new THREE.Object3D();
  static CRUMBS = 9;
  /** จุดหมายทั่วไป (สถานที่ โซน Checkpoint): ถึงแล้วหมุดหายไป */
  onReached?: (t: WaypointTarget) => void;
  /**
   * จุดหมายของภารกิจ/NPC: ถึงแล้ว "ไม่ลบหมุด" (หมุดอยู่จนกว่าจะโต้ตอบสำเร็จและภารกิจคืบหน้า)
   * เรียกครั้งเดียวเมื่อเข้าใกล้ ถ้าเดินออกไปไกลแล้วกลับมาจะเรียกอีกครั้ง
   */
  onArrived?: (t: WaypointTarget) => void;
  /**
   * ตรวจว่าถึงจุดหมายของภารกิจ/NPC แล้วหรือไม่ (ผูกกับระยะกด E ของจุดโต้ตอบ)
   * ไม่ได้กำหนด = ใช้ระยะ ARRIVE_QUEST
   */
  isAtTarget?: (t: WaypointTarget, p: THREE.Vector3) => boolean;
  /** อยู่ที่จุดหมายของภารกิจแล้ว (รอผู้เล่นกด E) */
  arrived = false;
  /** ระยะถึงจุดหมายทั่วไป */
  static ARRIVE = 5;
  /** ระยะถึงจุดหมายของภารกิจ/NPC เมื่อไม่มีจุดโต้ตอบให้เทียบ (ใกล้กว่าระยะกด E ของ NPC 3.2 m) */
  static ARRIVE_QUEST = 2.6;

  constructor(scene: THREE.Scene, private col: CollisionWorld) {
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ffd54f') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * 0.55 * (0.8 + 0.2 * sin(uTime * 3.0 + vUv.y * 12.0)); gl_FragColor = vec4(uColor * a, a); }',
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 36, 16, 1, true), beamMat);
    this.beam.position.y = 18;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 32), new THREE.MeshBasicMaterial({ color: '#ffd54f', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.15;
    const beacon = new THREE.Group();
    beacon.name = 'waypoint_beacon';
    beacon.add(this.beam, this.ring);
    // ลูกศรนำทาง: สามเหลี่ยมแบนเรืองแสง
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.55); shape.lineTo(0.45, -0.25); shape.lineTo(0, -0.05); shape.lineTo(-0.45, -0.25); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI);
    this.crumbs = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), WaypointSystem.CRUMBS);
    this.crumbs.frustumCulled = false;
    this.crumbs.name = 'waypoint_crumbs';
    this.group.add(beacon, this.crumbs);
    this.group.visible = false;
    scene.add(this.group);
  }

  /** จุดหมายแบบที่ต้องโต้ตอบให้สำเร็จก่อนหมุดจะหาย */
  static sticky(t: WaypointTarget | null) { return !!t && (t.kind === 'quest' || t.kind === 'npc'); }

  set(t: WaypointTarget | null) {
    const same = !!t && !!this.target && t.kind === this.target.kind && Math.hypot(t.x - this.target.x, t.z - this.target.z) < 0.5;
    if (!same) this.arrived = false;
    this.target = t;
    this.route = [];
    this.lastRouteAt.set(1e9, 1e9);
    this.group.visible = !!t;
    if (t) {
      const beacon = this.group.getObjectByName('waypoint_beacon')!;
      beacon.position.set(t.x, this.ground(t.x, t.z), t.z);
    }
  }

  private ground(x: number, z: number) {
    const h = worldHeight(x, z);
    return Math.max(h, this.col.groundHeight(x, z, h + 2.5));
  }

  /** ระยะทางตามเส้นทางที่เหลือ (เมตร) */
  get remaining() { return this.route.length ? routeLength(this.route) : 0; }
  /** ระยะที่เหลือ (เมตร) ตามเส้นทาง หรือระยะตรงถ้ายังไม่มีเส้นทาง */
  distanceFrom(p: THREE.Vector3) {
    if (!this.target) return 0;
    return Math.max(this.remaining, Math.hypot(p.x - this.target.x, p.z - this.target.z));
  }

  update(dt: number, p: THREE.Vector3, t: number) {
    if (!this.target) return;
    const tg = this.target;
    const d = Math.hypot(p.x - tg.x, p.z - tg.z);
    if (WaypointSystem.sticky(tg)) {
      const at = this.isAtTarget ? this.isAtTarget(tg, p) : d < WaypointSystem.ARRIVE_QUEST;
      if (at && !this.arrived) { this.arrived = true; this.onArrived?.(tg); }
      else if (this.arrived && d > 9) this.arrived = false;
    } else if (d < WaypointSystem.ARRIVE) {
      const done = tg;
      this.set(null);
      this.onReached?.(done);
      return;
    }
    this.routeAge += dt;
    // คำนวณเส้นทางใหม่ทุก ~1 วินาที หรือเมื่อผู้เล่นเดินไปไกลจากจุดที่คำนวณล่าสุด
    if (!this.route.length || this.routeAge > 1.2 || Math.hypot(p.x - this.lastRouteAt.x, p.z - this.lastRouteAt.y) > 6) {
      this.route = findRoute(p.x, p.z, tg.x, tg.z);
      this.lastRouteAt.set(p.x, p.z);
      this.routeAge = 0;
    } else if (this.route.length) {
      this.route[0] = [p.x, p.z];
    }
    (this.beam.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    const s = 1 + Math.sin(t * 2.2) * 0.12;
    this.ring.scale.set(s, s, s);
    // ลูกศรบนทางเดินช่วงข้างหน้า (เริ่ม 3 m ห่างกันทุก 3.5 m)
    const r = this.route;
    const n = WaypointSystem.CRUMBS;
    for (let i = 0; i < n; i++) {
      const sp = sampleRoute(r, 3 + i * 3.5 + ((t * 2) % 3.5));
      if (!sp || this.arrived || Math.hypot(sp.x - tg.x, sp.z - tg.z) < 3) { this.dummy.scale.setScalar(0); }
      else {
        this.dummy.position.set(sp.x, this.ground(sp.x, sp.z) + 0.35, sp.z);
        this.dummy.rotation.set(0, sp.dir, 0);
        const fade = i === 0 ? 0.6 : i === n - 1 ? 0.5 : 1;
        this.dummy.scale.setScalar(fade);
      }
      this.dummy.updateMatrix();
      this.crumbs.setMatrixAt(i, this.dummy.matrix);
    }
    this.crumbs.instanceMatrix.needsUpdate = true;
  }
}
