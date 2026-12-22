import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGLB } from '../assets/GLBAssets';
import { hdCharacters } from '../world/detail';
import { dressAqua } from '../characters/Cosmetics';
import type { Outfit } from '../core/Wardrobe';
import { bus } from '../core/EventBus';

type AquaClip = 'Idle' | 'Walk' | 'Run' | 'Jump' | 'Wave' | 'Celebrate' | 'Talk';

/** Aqua มาสคอตหยดน้ำ ลอยตามผู้เล่น */
export class Aqua {
  root = new THREE.Group();
  private body: THREE.Mesh;
  private t = 0;
  private bubble: HTMLDivElement;
  private bubbleTimer = 0;

  private armL: THREE.Group;
  private armR: THREE.Group;
  private eyes: THREE.Group[] = [];
  private blinkT = 3;
  /** โมเดล aqua.glb (ถ้าโหลดได้) */
  private glb: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  /** โมเดลที่ไม่มีคลิป: ตำแหน่ง/ขนาดตั้งต้น และเวลาที่เหลือของท่าดีใจ */
  private modelBaseY = 0;
  private rigBase: number | null = null;
  private cheerT = 0;
  private actions = new Map<AquaClip, THREE.AnimationAction>();
  private cur: THREE.AnimationAction | null = null;
  private oneShot = 0;
  private prevPos = new THREE.Vector3();
  private speed = 0;
  kind: 'procedural' | 'glb' = 'procedural';

  constructor(scene: THREE.Scene) {
    // มาสคอตหยดน้ำ (ตามภาพอ้างอิง): ตาโต แว่นกันน้ำบนหน้าผาก ถุงมือและรองเท้าสีขาว
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 32; i++) {
      const t = Math.PI - (i / 32) * Math.PI; // จากก้นหยดขึ้นไปยังปลายแหลม
      const r = Math.sin(t) * Math.pow(Math.sin(t / 2), 1.4);
      pts.push(new THREE.Vector2(Math.max(0.0001, r * 0.6), Math.cos(t) * 0.62 + (1 - Math.cos(t)) * 0.08));
    }
    const geo = new THREE.LatheGeometry(pts, 32);
    geo.computeVertexNormals();
    this.body = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#5cc8fb', roughness: 0.12, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15, transparent: true, opacity: 0.95, emissive: '#0a74c4', emissiveIntensity: 0.22 }));
    this.body.castShadow = true;
    this.root.add(this.body);
    const face = new THREE.Group();
    this.body.add(face);
    const std = (color: string, rough = 0.5) => new THREE.MeshStandardMaterial({ color, roughness: rough });
    const white = std('#ffffff', 0.35), dark = new THREE.MeshBasicMaterial({ color: '#0d2b45' });
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.15, 0.0, 0.355);
      eye.rotation.y = s * 0.28;
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), white);
      sclera.scale.set(0.105, 0.13, 0.05);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), std('#1565c0', 0.3));
      iris.scale.set(0.075, 0.095, 0.04); iris.position.z = 0.025;
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), dark);
      pupil.scale.set(0.045, 0.058, 0.03); pupil.position.z = 0.045;
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      hl.position.set(-s * 0.025, 0.04, 0.075);
      eye.add(sclera, iris, pupil, hl);
      face.add(eye);
      this.eyes.push(eye);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff9eb5', transparent: true, opacity: 0.7 }));
      blush.position.set(s * 0.27, -0.13, 0.32); blush.scale.set(1, 0.6, 0.3);
      face.add(blush);
    }
    // ปากยิ้มเปิด
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7a2630' }));
    mouth.scale.set(0.09, 0.08, 0.03); mouth.position.set(0, -0.15, 0.405); mouth.rotation.x = 0.3;
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: '#ef7a8a' }));
    tongue.position.set(0, -0.19, 0.405); tongue.scale.set(1, 0.6, 0.4);
    face.add(mouth, tongue);
    // แว่นกันน้ำบนหน้าผาก + สายรัด
    const gogMat = std('#1e63c8', 0.4);
    const lensMat = new THREE.MeshPhysicalMaterial({ color: '#d8f2ff', roughness: 0.05, transmission: 0.3, transparent: true, opacity: 0.6 });
    for (const s of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 20), gogMat);
      rim.position.set(s * 0.1, 0.24, 0.2); rim.rotation.set(-0.75, s * 0.45, 0);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.066, 18), lensMat);
      lens.position.copy(rim.position); lens.rotation.copy(rim.rotation); lens.translateZ(0.005);
      face.add(rim, lens);
    }
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.018, 8, 36), gogMat);
    strap.position.set(0, 0.24, -0.01); strap.rotation.x = Math.PI / 2 + 0.2; strap.scale.set(1, 1, 1);
    face.add(strap);
    // เข็มขัดหยดน้ำ
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.028, 8, 36), std('#1e63c8', 0.45));
    belt.position.y = -0.32; belt.rotation.x = Math.PI / 2; belt.scale.set(1.02, 1.02, 1);
    const buckle = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), white);
    buckle.position.set(0, -0.32, 0.385); buckle.scale.set(1, 1, 0.4);
    face.add(belt, buckle);
    // แขนสั้น + ถุงมือขาว
    const mkArm = (s: number) => {
      const g = new THREE.Group();
      g.position.set(s * 0.4, -0.12, 0.03);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 4, 10), this.body.material as THREE.Material);
      arm.position.set(s * 0.08, -0.05, 0); arm.rotation.z = s * 1.1;
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), white);
      glove.position.set(s * 0.16, -0.1, 0.02);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 14), white);
      cuff.position.set(s * 0.12, -0.075, 0.01); cuff.rotation.y = Math.PI / 2; cuff.rotation.x = s * 0.9;
      g.add(arm, glove, cuff);
      this.body.add(g);
      return g;
    };
    this.armL = mkArm(-1); this.armR = mkArm(1);
    // ขาสั้น + รองเท้าบูทขาว
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.08, 4, 10), this.body.material as THREE.Material);
      leg.position.set(s * 0.13, -0.5, 0);
      const boot = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), white);
      boot.scale.set(0.09, 0.07, 0.13); boot.position.set(s * 0.13, -0.58, 0.04);
      const sole = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14), std('#1e63c8', 0.5));
      sole.scale.set(0.09, 0.02, 0.13); sole.position.set(s * 0.13, -0.63, 0.04);
      this.body.add(leg, boot, sole);
    }
    // ประกายสะท้อนบนหยดน้ำ
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#f0fbff' }));
    shine.position.set(-0.12, 0.3, 0.16); shine.scale.set(0.8, 1.4, 0.5); shine.rotation.z = 0.5;
    this.body.add(shine);
    this.root.scale.setScalar(0.85);
    scene.add(this.root);

    void this.loadModel();
    bus.on('quest:completed', () => this.celebrate());

    this.bubble = document.createElement('div');
    this.bubble.className = 'aqua-bubble hidden';
    document.getElementById('ui')!.appendChild(this.bubble);
  }

  /** โหลด aqua.glb แทนตัวสำรอง procedural (ถ้าไม่สำเร็จ ใช้ตัวเดิมต่อ) */
  private async loadModel() {
    try {
      // aqua_meshy.glb = โมเดล Meshy ของผู้ใช้ (ไม่มี rig) ถ้าโหลดไม่ได้ใช้ aqua.glb เดิม แล้วจึงใช้ตัว procedural
      let gltf;
      // โหมดกราฟิก "สูง" บนคอมใช้ aqua_meshy_hd.glb (โมเดลเต็ม texture 2048)
      try { gltf = hdCharacters() ? await loadGLB('assets/characters/aqua_meshy_hd.glb').catch(() => loadGLB('assets/characters/aqua_meshy.glb')) : await loadGLB('assets/characters/aqua_meshy.glb'); }
      catch (e) { console.warn('[aqua] โหลด aqua_meshy.glb ไม่สำเร็จ ลอง aqua.glb', e); gltf = await loadGLB('assets/characters/aqua.glb'); }
      const model = SkeletonUtils.clone(gltf.scene);
      model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; } });
      // ปรับขนาดจากกรอบจริงของโมเดล: สูง ~1.18 หน่วย (ก่อน root ย่อ 0.85 ≈ 1 m) จุดกึ่งกลางตัวอยู่ที่ origin ของ root
      const box = new THREE.Box3().setFromObject(model);
      const h = Math.max(0.01, box.max.y - box.min.y);
      const fit = 1.18 / h;
      model.scale.setScalar(fit);
      model.position.y = -(box.min.y + h / 2) * fit;
      this.modelBaseY = model.position.y;
      this.mixer = new THREE.AnimationMixer(model);
      // รองรับชื่อคลิปแบบ Meshy (Walking, Running, Talking, Waving, Cheering ...) ไม่สนตัวพิมพ์/ช่องว่าง
      const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
      const alias: Record<string, AquaClip> = { idle: 'Idle', standing: 'Idle', breathingidle: 'Idle', walk: 'Walk', walking: 'Walk', run: 'Run', running: 'Run', talk: 'Talk', talking: 'Talk', wave: 'Wave', waving: 'Wave', celebrate: 'Celebrate', cheering: 'Celebrate', victory: 'Celebrate', jump: 'Jump', jumping: 'Jump' };
      for (const clip of gltf.animations) {
        const name = alias[n(clip.name.split('|').pop() ?? clip.name)] ?? (clip.name as AquaClip);
        if (this.actions.has(name)) continue;
        const a = this.mixer.clipAction(clip);
        if (name === 'Wave' || name === 'Celebrate' || name === 'Jump') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
        this.actions.set(name, a);
      }
      this.body.visible = false;
      this.root.add(model);
      this.glb = model;
      dressAqua(model, this.outfit);
      this.kind = 'glb';
      this.fade('Idle');
    } catch (e) {
      console.warn('[aqua] โหลด aqua.glb ไม่สำเร็จ ใช้ตัวสำรองแทน', e);
    }
  }

  /** ท่าทางสำหรับโมเดลที่ไม่มี rig: ยืดหดตัว เอียงตามทิศที่บิน เด้งตอนพูด และหมุนตัวตอนดีใจ */
  private animateRigless(dt: number) {
    const m = this.glb!;
    const talk = this.bubbleTimer > 0 ? Math.abs(Math.sin(this.t * 9)) * 0.05 : 0;
    const squash = Math.sin(this.t * 3.2) * 0.035 + talk;
    const base = this.rigBase ??= m.scale.x;
    m.scale.set(base * (1 - squash * 0.5), base * (1 + squash), base * (1 - squash * 0.5));
    // เอียงไปข้างหน้าเมื่อบินเร็ว
    const lean = Math.min(0.35, this.speed * 0.05);
    m.rotation.x += (lean - m.rotation.x) * (1 - Math.exp(-dt * 5));
    m.rotation.z = Math.sin(this.t * 1.7) * 0.06;
    let hop = 0;
    if (this.cheerT > 0) {
      this.cheerT = Math.max(0, this.cheerT - dt);
      const p = 1 - this.cheerT / 1.1;
      hop = Math.sin(p * Math.PI) * 0.45;
      m.rotation.y = p * Math.PI * 2;
    } else m.rotation.y = 0;
    m.position.y = this.modelBaseY + hop + talk * 0.6;
  }

  private fade(name: AquaClip, t = 0.25) {
    const a = this.actions.get(name);
    if (!a || a === this.cur) return;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.cur) this.cur.crossFadeTo(a, t, false);
    this.cur = a;
  }

  /** ท่าดีใจเมื่อทำภารกิจสำเร็จ */
  celebrate() {
    if (!this.glb) return;
    const a = this.actions.get('Celebrate');
    // โมเดลไม่มีคลิปท่าทาง (เช่น Meshy ที่ไม่ได้ rig) → ท่าดีใจแบบ procedural: กระโดดหมุนตัว 1 รอบ
    if (!a) { this.cheerT = 1.1; return; }
    this.cur = null;
    this.fade('Celebrate', 0.2);
    this.oneShot = a.getClip().duration;
  }

  private outfit: Outfit = {};
  /** ของแต่งตัวจากร้าน (ถ้าโมเดลยังโหลดไม่เสร็จ จะแต่งให้ตอนโหลดเสร็จ) */
  setOutfit(o: Outfit) { this.outfit = o; if (this.glb) dressAqua(this.glb, o); }

  place(p: THREE.Vector3) { this.root.position.set(p.x + 1.2, p.y + 2.6, p.z + 1.2); }

  say(text: string, seconds = 6) {
    this.bubble.innerHTML = `<b>💧 Aqua:</b> ${text}`;
    this.bubble.classList.remove('hidden');
    this.bubbleTimer = seconds;
  }
  hideBubble() { this.bubbleTimer = 0; this.bubble.classList.add('hidden'); }

  update(dt: number, player: THREE.Vector3, facing: number, camera: THREE.Camera) {
    this.t += dt;
    // ลอยอยู่ข้างผู้เล่น (ไม่อยู่ระหว่างกล้องกับผู้เล่น จึงไม่บังตัวละคร)
    const side = facing - Math.PI * 0.5;
    const tx = player.x + Math.sin(side) * 1.9, tz = player.z + Math.cos(side) * 1.9;
    const ty = player.y + (this.glb ? 1.55 : 2.9) + Math.sin(this.t * 2.2) * 0.12;
    const k = 1 - Math.exp(-dt * 3);
    this.root.position.x += (tx - this.root.position.x) * k;
    this.root.position.y += (ty - this.root.position.y) * k;
    this.root.position.z += (tz - this.root.position.z) * k;
    // ความเร็วของ Aqua (ใช้เลือกท่า)
    const sp = this.prevPos.distanceTo(this.root.position) / Math.max(dt, 1e-3);
    this.prevPos.copy(this.root.position);
    this.speed += (sp - this.speed) * (1 - Math.exp(-dt * 6));
    // หันหน้าตามทิศที่บินเมื่อเคลื่อนที่เร็ว และหันหากล้องเมื่ออยู่นิ่ง
    const look = Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z);
    const move = Math.atan2(tx - this.root.position.x, tz - this.root.position.z);
    const want = this.speed > 2.5 ? move : look;
    let dy = want - this.root.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.root.rotation.y += dy * (1 - Math.exp(-dt * 6));
    if (this.glb && this.mixer) {
      if (this.oneShot > 0) this.oneShot -= dt;
      else this.fade(this.speed > 6 ? 'Run' : this.speed > 1.2 ? 'Walk' : this.bubbleTimer > 0 ? 'Talk' : 'Idle');
      this.mixer.update(dt);
    }
    if (this.glb && !this.actions.size) this.animateRigless(dt);
    this.body.rotation.z = Math.sin(this.t * 1.7) * 0.08;
    this.body.scale.set(1 + Math.sin(this.t * 4) * 0.03, 1 - Math.sin(this.t * 4) * 0.03, 1);
    // โบกแขนเบา ๆ และกะพริบตา
    this.armL.rotation.z = -0.2 + Math.sin(this.t * 3) * 0.25;
    this.armR.rotation.z = 0.2 + Math.sin(this.t * 3 + 1.3) * 0.35 + (this.bubbleTimer > 0 ? Math.sin(this.t * 10) * 0.3 + 0.6 : 0);
    this.blinkT -= dt;
    if (this.blinkT <= 0) this.blinkT = 2.5 + Math.random() * 3;
    const b = this.blinkT < 0.12 ? Math.abs(this.blinkT / 0.06 - 1) : 1;
    this.eyes.forEach((e) => (e.scale.y = Math.max(0.1, b)));

    if (this.bubbleTimer > 0) {
      this.bubbleTimer -= dt;
      if (this.bubbleTimer <= 0) this.bubble.classList.add('hidden');
      // ตำแหน่ง speech bubble บนหน้าจอ
      const v = this.root.position.clone().add(new THREE.Vector3(0, 0.8, 0)).project(camera);
      const x = (v.x * 0.5 + 0.5) * window.innerWidth, y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      if (v.z < 1) {
        this.bubble.style.left = `${Math.min(window.innerWidth - 170, Math.max(170, x))}px`;
        this.bubble.style.top = `${Math.max(90, y)}px`;
      }
    }
  }
}
