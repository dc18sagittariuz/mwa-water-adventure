import * as THREE from 'three';
import type { NPCLook } from '../config/npcs';

/**
 * ตัวละครแบบบล็อก (สร้างใหม่ทั้งหมดด้วย geometry)
 * ข้อต่อแขนขาอยู่ที่ไหล่/สะโพก เพื่อทำ animation เดิน วิ่ง กระโดด
 */
export type AnimState = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'talk' | 'wave';

function faceTexture(skin: string) {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const c = cv.getContext('2d')!;
  c.fillStyle = skin; c.fillRect(0, 0, 64, 64);
  c.fillStyle = '#263238';
  c.beginPath(); c.ellipse(21, 28, 4, 6, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(43, 28, 4, 6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath(); c.arc(22.5, 26, 1.6, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(44.5, 26, 1.6, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#5d4037'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.arc(32, 38, 9, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
  c.fillStyle = 'rgba(255,120,120,0.35)';
  c.beginPath(); c.arc(14, 40, 4, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(50, 40, 4, 0, Math.PI * 2); c.fill();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string) {
  let m = matCache.get(color);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }); matCache.set(color, m); }
  return m;
}

function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.castShadow = true;
  return mesh;
}

export class CharacterModel {
  root = new THREE.Group();
  body = new THREE.Group();
  head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group;
  legL: THREE.Group; legR: THREE.Group;
  private phase = 0;
  private blend = { swing: 0, jump: 0, wave: 0 };

  constructor(look: NPCLook, opts: { badge?: boolean } = {}) {
    this.root.add(this.body);
    const skin = mat(look.skin), shirt = mat(look.shirt), pants = mat(look.pants);

    // ขา (pivot ที่สะโพก)
    const mkLeg = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.95, 0);
      const leg = box(0.36, 0.8, 0.38, pants); leg.position.y = -0.4; g.add(leg);
      const shoe = box(0.38, 0.18, 0.46, mat('#37474f')); shoe.position.set(0, -0.86, 0.04); g.add(shoe);
      this.body.add(g);
      return g;
    };
    this.legL = mkLeg(-0.2); this.legR = mkLeg(0.2);

    // ลำตัว
    const torso = box(0.86, 0.85, 0.46, shirt); torso.position.y = 1.38; this.body.add(torso);
    if (look.accent) {
      // เสื้อกั๊กสะท้อนแสง
      const vest = box(0.9, 0.62, 0.5, mat(look.accent)); vest.position.y = 1.47; this.body.add(vest);
      const stripe = box(0.92, 0.07, 0.52, mat('#eceff1')); stripe.position.y = 1.36; this.body.add(stripe);
    }
    const belt = box(0.88, 0.1, 0.48, mat('#263238')); belt.position.y = 1.0; this.body.add(belt);
    if (opts.badge !== false) {
      const badge = box(0.16, 0.12, 0.04, mat('#ffffff')); badge.position.set(-0.22, 1.6, 0.24); this.body.add(badge);
      const drop = box(0.07, 0.07, 0.05, mat('#29b6f6')); drop.position.set(-0.22, 1.6, 0.25); this.body.add(drop);
    }

    // แขน (pivot ที่ไหล่)
    const mkArm = (x: number) => {
      const g = new THREE.Group();
      g.position.set(x, 1.74, 0);
      const arm = box(0.3, 0.7, 0.32, shirt); arm.position.y = -0.3; g.add(arm);
      const hand = box(0.28, 0.2, 0.3, skin); hand.position.y = -0.74; g.add(hand);
      this.body.add(g);
      return g;
    };
    this.armL = mkArm(-0.6); this.armR = mkArm(0.6);

    // หัว
    this.head = new THREE.Group();
    this.head.position.y = 1.82;
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTexture(look.skin), roughness: 0.8 });
    const headMesh = box(0.66, 0.62, 0.62, [skin, skin, skin, skin, faceMat, skin]);
    headMesh.position.y = 0.32;
    this.head.add(headMesh);
    if (look.hat === 'helmet') {
      const hm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(look.hatColor));
      hm.position.y = 0.6; hm.scale.set(1, 0.75, 1); hm.castShadow = true; this.head.add(hm);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.05, 12), mat(look.hatColor));
      brim.position.y = 0.6; this.head.add(brim);
    } else if (look.hat === 'cap') {
      const cap = box(0.7, 0.18, 0.66, mat(look.hatColor)); cap.position.y = 0.7; this.head.add(cap);
      const visor = box(0.6, 0.05, 0.3, mat(look.hatColor)); visor.position.set(0, 0.63, 0.44); this.head.add(visor);
    } else if (look.hat === 'hair') {
      const hair = box(0.7, 0.22, 0.66, mat(look.hatColor)); hair.position.set(0, 0.68, -0.02); this.head.add(hair);
      const back = box(0.7, 0.5, 0.14, mat(look.hatColor)); back.position.set(0, 0.42, -0.3); this.head.add(back);
    }
    this.body.add(this.head);
  }

  /** อัปเดตท่าทาง: speed = ความเร็วแนวราบ (m/s) */
  animate(state: AnimState, dt: number, speed = 0) {
    const t = performance.now() / 1000;
    const k = 1 - Math.exp(-dt * 12);
    const moving = state === 'walk' || state === 'run';
    const targetSwing = state === 'run' ? 1.0 : state === 'walk' ? 0.6 : 0;
    const air = state === 'jump' || state === 'fall';
    this.blend.swing += (targetSwing - this.blend.swing) * k;
    this.blend.jump += ((air ? 1 : 0) - this.blend.jump) * k;
    this.blend.wave += ((state === 'wave' ? 1 : 0) - this.blend.wave) * k;
    if (moving) this.phase += dt * (state === 'run' ? 2.4 : 1.9) * Math.max(2.5, speed);

    const s = Math.sin(this.phase) * this.blend.swing;
    const j = this.blend.jump;
    this.legL.rotation.x = s * 0.9 * (1 - j) - j * 0.5;
    this.legR.rotation.x = -s * 0.9 * (1 - j) + j * 0.3;
    this.armL.rotation.x = -s * 0.9 * (1 - j) - j * 2.4;
    this.armR.rotation.x = s * 0.9 * (1 - j) - j * 2.4;
    this.armL.rotation.z = -0.05 - j * 0.3;
    this.armR.rotation.z = 0.05 + j * 0.3;

    // หายใจ / โยกตัว
    const idleBob = Math.sin(t * 2.2) * 0.02 * (1 - this.blend.swing);
    const stepBob = Math.abs(Math.sin(this.phase)) * 0.08 * this.blend.swing;
    this.body.position.y = idleBob + stepBob;
    this.body.rotation.x = state === 'run' ? 0.12 : 0.03 * this.blend.swing;
    if (state === 'idle' || state === 'talk') {
      this.armL.rotation.x += Math.sin(t * 1.6) * 0.05;
      this.armR.rotation.x -= Math.sin(t * 1.6) * 0.05;
    }
    if (state === 'talk') this.head.rotation.z = Math.sin(t * 3) * 0.06; else this.head.rotation.z *= 0.9;
    if (this.blend.wave > 0.01) {
      this.armR.rotation.x = -2.6 * this.blend.wave;
      this.armR.rotation.z = 0.3 + Math.sin(t * 9) * 0.35 * this.blend.wave;
    }
  }
}
