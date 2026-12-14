import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimName, CharacterConfig } from './CharacterConfig';
import type { AnimBackend } from './AnimationStateMachine';

/**
 * ตัวละครจากไฟล์ GLB (SkinnedMesh + AnimationMixer)
 * - โหลดไฟล์ครั้งเดียวต่อ path แล้ว clone ด้วย SkeletonUtils.clone ให้แต่ละตัว
 * - map ชื่อท่าในเกม → ชื่อคลิปใน GLB ผ่าน config.clips
 * - crossfade ด้วย AnimationAction.crossFadeTo / fadeIn / fadeOut
 * - ลบ root motion แนวราบออก (ให้เป็นแอนิเมชันอยู่กับที่) เพื่อให้ Controller เป็นผู้ขยับตัวละคร
 */

export { loadGLB as loadGLTF } from '../assets/GLBAssets';

/**
 * ชื่อคลิปทางเลือก: MWA 3D Asset Pack v1 ใช้ชื่อ Idle/Walk/Run/Jump/Land/Wave/Talk/Inspect/Collect/Celebrate
 * ถ้าไม่พบชื่อตาม config จะลองชื่อเหล่านี้ตามลำดับ
 */
const _hq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _ax = new THREE.Vector3();

const CLIP_ALIASES: Partial<Record<AnimName, string[]>> = {
  idle: ['Idle', 'Standing', 'Breathing Idle', 'Idle 02', 'Idle_9'], walk: ['Walk', 'Walking'], run: ['Run', 'Running', 'Jogging'],
  jumpStart: ['Jump', 'Jumping', 'Jump Start'], jumpLoop: ['Jump Loop', 'Falling', 'Jump', 'Jumping'], land: ['Land', 'Landing'],
  wave: ['Wave', 'Waving', 'Wave Hello'], talk: ['Talk', 'Talking'], pickup: ['Collect', 'PickUp', 'Pick Up', 'Picking Up'],
  inspect: ['Inspect', 'InspectSample', 'Looking Around', 'Kneeling Inspect'],
  celebrate: ['Celebrate', 'Cheering', 'Victory'], interact: ['Inspect', 'Interact', 'Button Pushing', 'Typing'],
};
/** เทียบชื่อคลิปโดยไม่สนตัวพิมพ์ ช่องว่าง ขีด และขีดล่าง (เช่น "Picking_Up" = "picking up") */
const norm = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');

/** ท่าสำรองเมื่อไฟล์ไม่มีคลิปนั้น */
const FALLBACK: Partial<Record<AnimName, AnimName[]>> = {
  run: ['walk', 'idle'], walk: ['idle'], turn: ['walk', 'idle'],
  jumpStart: ['jumpLoop', 'idle'], jumpLoop: ['jumpStart', 'idle'], land: ['idle'],
  talk: ['idle'], wave: ['interact', 'idle'], pickup: ['interact', 'idle'], inspect: ['interact', 'idle'],
  celebrate: ['wave', 'idle'], interact: ['idle'],
};
/** ค่าของ track ณ เวลา t (createInterpolant มีใน three แต่ไม่อยู่ใน type) */
const evalTrack = (tr: THREE.KeyframeTrack, t: number) => (tr as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant().evaluate(t);
const LOOPING: AnimName[] = ['idle', 'walk', 'run', 'jumpLoop', 'turn', 'talk'];

export class GLBCharacter implements AnimBackend {
  object: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  private actions = new Map<AnimName, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private currentName: AnimName = 'idle';
  private head: THREE.Object3D | null = null;
  private headPre: THREE.Quaternion | null = null;
  private blinkMesh: THREE.Mesh | null = null;
  private blinkIndex = -1;
  private blinkT = 3; private blink = 0;
  private yaw = 0; private pitch = 0;
  /** โมเดลไม่มีกระดูกและคลิป: ขยับทั้งตัวแบบ procedural แทน */
  private rigless = false;
  private model!: THREE.Object3D;
  private baseY = 0;
  private baseScale = new THREE.Vector3(1, 1, 1);
  private t = Math.random() * 10;
  private gestureT = 0;

  constructor(gltf: GLTF, private cfg: CharacterConfig) {
    const model = SkeletonUtils.clone(gltf.scene);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true; m.receiveShadow = true;
        // SkinnedMesh: ป้องกันหายตอนอยู่ขอบจอจาก bounding ที่คำนวณจากท่ายืน
        if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
        const dict = m.morphTargetDictionary;
        if (dict && cfg.blinkMorph && dict[cfg.blinkMorph] !== undefined) { this.blinkMesh = m; this.blinkIndex = dict[cfg.blinkMorph]; }
      }
    });
    const wrap = new THREE.Group();
    wrap.name = `glb-${cfg.id}`;
    // ปรับขนาดอัตโนมัติให้สูงเท่าตัวละครในเกม (ถ้า config ไม่ได้กำหนด scale เอง)
    let scale = cfg.scale;
    if (cfg.fitHeight) {
      // SkinnedMesh: อัปเดตกระดูกก่อนวัด ไม่งั้นกล่องขอบเขตคำนวณจากกระดูกที่ยังไม่ได้อัปเดต
      model.updateMatrixWorld(true);
      model.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (sm.isSkinnedMesh) { sm.skeleton.update(); sm.computeBoundingBox(); } });
      const box = new THREE.Box3().setFromObject(model, true);
      const h = box.max.y - box.min.y;
      if (h > 0.1) scale = cfg.height / h;
    }
    model.scale.setScalar(scale);
    model.rotation.set(...cfg.rotation);
    model.position.set(...cfg.offset);
    // โมเดลไม่มี rig (เช่น Meshy image-to-3D) จุด origin มักอยู่กลางตัว → ยกให้เท้าอยู่ที่ y=0
    let skinned = false;
    model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned = true; });
    if (!skinned) {
      const box = new THREE.Box3().setFromObject(model);
      if (Number.isFinite(box.min.y)) model.position.y -= box.min.y;
      this.rigless = gltf.animations.length === 0;
    }
    this.model = model;
    this.baseY = model.position.y;
    this.baseScale = model.scale.clone();
    wrap.add(model);
    this.object = wrap;
    if (cfg.headBone) this.head = model.getObjectByName(cfg.headBone) ?? null;

    this.mixer = new THREE.AnimationMixer(model);
    const byName = new Map<string, THREE.AnimationClip>();
    for (const c of gltf.animations) { byName.set(c.name, c); byName.set(norm(c.name), c); const tail = c.name.split('|').pop(); if (tail) byName.set(norm(tail), c); }
    const names = new Set<AnimName>([...Object.keys(cfg.clips), ...Object.keys(CLIP_ALIASES)] as AnimName[]);
    for (const name of names) {
      const candidates = [cfg.clips[name], ...(CLIP_ALIASES[name] ?? [])].filter(Boolean) as string[];
      const clipName = candidates.find((c) => byName.has(c) || byName.has(norm(c)));
      if (!clipName) continue;
      const clip = byName.get(clipName) ?? byName.get(norm(clipName))!;
      const c = this.inPlace(clip);
      const a = this.mixer.clipAction(c);
      if (!LOOPING.includes(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions.set(name, a);
    }
    this.synthesizeMissing();
  }

  /**
   * ไฟล์ที่มีแค่ท่าเดิน/วิ่ง (เช่นโมเดลจาก Meshy) ไม่มีท่ายืนและกระโดด
   * - idle: ท่าจากคลิปเดินช่วงที่ขาสองข้างชิดกันที่สุด + การหายใจเบา ๆ ที่หน้าอก
   * - jumpStart/jumpLoop: ท่าจากคลิปวิ่งช่วงที่ก้าวขากว้างที่สุด ค้างไว้ระหว่างลอยตัว
   */
  private synthesizeMissing() {
    const walk = this.actions.get('walk')?.getClip();
    const run = this.actions.get('run')?.getClip() ?? walk;
    if (!walk) return;
    const legGap = (clip: THREE.AnimationClip, t: number) => {
      const q = (bone: string) => {
        const tr = clip.tracks.find((k) => k.name === `${bone}.quaternion`);
        if (!tr) return null;
        const v = evalTrack(tr, t) as Float32Array;
        return new THREE.Quaternion(v[0], v[1], v[2], v[3]);
      };
      const l = q('LeftUpperLeg'), r = q('RightUpperLeg');
      return l && r ? l.angleTo(r) : 0;
    };
    const pick = (clip: THREE.AnimationClip, widest: boolean) => {
      let best = 0, bestV = widest ? -1 : Infinity;
      for (let i = 0; i < 40; i++) {
        const t = (clip.duration * i) / 40, g = legGap(clip, t);
        if (widest ? g > bestV : g < bestV) { bestV = g; best = t; }
      }
      return best;
    };
    const pose = (clip: THREE.AnimationClip, t: number, name: string, breathe: boolean) => {
      const tracks = clip.tracks.map((tr) => {
        const v = Array.from(evalTrack(tr, t) as Float32Array);
        const T = tr.constructor as new (n: string, times: number[], values: number[]) => THREE.KeyframeTrack;
        if (breathe && tr.name === 'Chest.quaternion') {
          const b = new THREE.Quaternion().fromArray(v);
          const k = (a: number) => b.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a)).toArray();
          return new THREE.QuaternionKeyframeTrack(tr.name, [0, 1.6, 3.2], [...k(0), ...k(-0.035), ...k(0)]);
        }
        return new T(tr.name, [0, 3.2], [...v, ...v]);
      });
      return new THREE.AnimationClip(name, 3.2, tracks);
    };
    const add = (name: AnimName, clip: THREE.AnimationClip) => {
      if (this.actions.has(name)) return;
      const a = this.mixer.clipAction(clip);
      if (!LOOPING.includes(name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions.set(name, a);
    };
    if (!this.actions.has('idle')) add('idle', pose(walk, pick(walk, false), 'SynthIdle', true));
    if (!this.actions.has('jumpLoop') && !this.actions.has('jumpStart') && run) {
      const j = pose(run, pick(run, true), 'SynthJump', false);
      add('jumpLoop', j);
      add('jumpStart', j);
    }
  }

  /** ลบการเคลื่อนที่แนวราบของกระดูกราก (in-place animation) */
  private inPlace(clip: THREE.AnimationClip) {
    const root = this.cfg.rootBone;
    if (!root) return clip;
    const c = clip.clone();
    for (const t of c.tracks) {
      if (t.name === `${root}.position` && t instanceof THREE.VectorKeyframeTrack) {
        const v = t.values;
        const x0 = v[0], z0 = v[2];
        for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
      }
    }
    return c;
  }

  /** ชื่อคลิปที่มีจริงในไฟล์ */
  get availableClips() { return [...this.actions.keys()]; }

  private resolve(name: AnimName): AnimName | null {
    if (this.actions.has(name)) return name;
    for (const f of FALLBACK[name] ?? []) if (this.actions.has(f)) return f;
    return this.actions.size ? [...this.actions.keys()][0] : null;
  }

  duration(name: AnimName) {
    if (this.rigless) return name === 'celebrate' ? 1.2 : name === 'wave' ? 1.4 : 1;
    const n = this.resolve(name);
    const a = n ? this.actions.get(n) : null;
    return a ? a.getClip().duration / Math.max(0.01, a.getEffectiveTimeScale() || 1) : 1;
  }

  fadeTo(name: AnimName, duration: number) {
    if (this.rigless) { if (name !== this.currentName) this.gestureT = 0; this.currentName = name; return; }
    const n = this.resolve(name);
    if (!n) return;
    const next = this.actions.get(n)!;
    this.currentName = name;
    if (next === this.current && LOOPING.includes(n)) return;
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (this.current && duration > 0) this.current.crossFadeTo(next, duration, false);
    else if (this.current) this.current.stop();
    this.current = next;
  }

  /**
   * ท่าทางของโมเดลที่ไม่มี rig: หายใจ (ยืดหดเล็กน้อย), เดินเด้งและเอียงซ้ายขวา,
   * พูด/โบกมือ = พยักหน้าโยกตัว, ดีใจ = กระโดดเบา ๆ, หันตัวเข้าหาเป้าหมายแทนการหันศีรษะ
   */
  private updateRigless(dt: number, speed: number, look: { yaw: number; pitch: number } | null) {
    this.t += dt; this.gestureT += dt;
    const m = this.model, s = this.baseScale, n = this.currentName;
    let y = 0, rz = 0, rx = 0, sy = 1;
    if (speed > 0.3) {
      const f = speed * 1.15;
      y = Math.abs(Math.sin(this.t * f)) * 0.06 * Math.min(1, speed / 3);
      rz = Math.sin(this.t * f) * 0.05; rx = Math.min(0.12, speed * 0.015);
    } else sy = 1 + Math.sin(this.t * 2.1) * 0.012;
    if (n === 'talk' || n === 'wave' || n === 'interact') { rx += Math.sin(this.t * 6) * 0.035; rz += Math.sin(this.t * 3) * 0.03; }
    if (n === 'celebrate' && this.gestureT < 1.2) y += Math.abs(Math.sin(this.gestureT * Math.PI * 2 / 1.2)) * 0.25;
    if (n === 'pickup' || n === 'inspect') rx += Math.min(1, this.gestureT * 3) * 0.25;
    m.position.y = this.baseY + y;
    m.rotation.x = rx; m.rotation.z = rz;
    m.scale.set(s.x * (1 - (sy - 1) * 0.5), s.y * sy, s.z * (1 - (sy - 1) * 0.5));
    const k = 1 - Math.exp(-dt * 4);
    this.yaw += ((look ? Math.max(-0.6, Math.min(0.6, look.yaw)) : 0) - this.yaw) * k;
    m.rotation.y = this.cfg.rotation[1] + this.yaw * 0.5;
  }

  update(dt: number, speed: number, look: { yaw: number; pitch: number } | null) {
    if (this.rigless) { this.updateRigless(dt, speed, look); return; }
    // ปรับความเร็วคลิปให้ตรงกับความเร็วเคลื่อนที่ (เท้าไม่ไถล)
    const walk = this.actions.get('walk'), run = this.actions.get('run');
    if (walk) walk.timeScale = this.currentName === 'walk' ? Math.max(0.5, speed / this.cfg.clipSpeeds.walk) : 1;
    if (run) run.timeScale = this.currentName === 'run' ? Math.max(0.6, speed / this.cfg.clipSpeeds.run) : 1;
    // คืนค่าการหมุนศีรษะของเฟรมก่อน (กันการหมุนสะสมเมื่อ mixer ไม่เขียนค่าทับ เช่น ตอนเกมหยุด)
    if (this.head && this.headPre) this.head.quaternion.copy(this.headPre);
    this.mixer.update(dt);
    if (this.head) (this.headPre ??= new THREE.Quaternion()).copy(this.head.quaternion);
    // หันศีรษะมองเป้าหมาย (เพิ่มหลังจาก mixer)
    const k = 1 - Math.exp(-dt * 5);
    this.yaw += ((look ? Math.max(-1, Math.min(1, look.yaw)) : 0) - this.yaw) * k;
    this.pitch += ((look ? Math.max(-0.35, Math.min(0.4, look.pitch)) : 0) - this.pitch) * k;
    if (this.head && (Math.abs(this.yaw) > 1e-4 || Math.abs(this.pitch) > 1e-4)) {
      // แกนกระดูกศีรษะของแต่ละไฟล์ไม่เหมือนกัน (เช่น Meshy แกน Y ของกระดูกไม่ได้ชี้ขึ้น) จึงหมุนรอบแกนขึ้น/แกนขวาของตัวละคร
      // แล้วแปลงแกนนั้นเป็นแกนในพื้นที่ของกระดูกก่อนหมุน
      const root = this.object.getWorldQuaternion(_rq);
      this.head.rotateOnAxis(_ax.set(0, 1, 0).applyQuaternion(root).applyQuaternion(this.head.getWorldQuaternion(_hq).invert()).normalize(), this.yaw * 0.7);
      this.head.updateMatrixWorld();
      this.head.rotateOnAxis(_ax.set(1, 0, 0).applyQuaternion(root).applyQuaternion(this.head.getWorldQuaternion(_hq).invert()).normalize(), this.pitch);
    }
    // กะพริบตาด้วย morph target (ถ้ามี)
    if (this.blinkMesh && this.blinkMesh.morphTargetInfluences) {
      this.blinkT -= dt;
      if (this.blinkT <= 0) { this.blink = 0.14; this.blinkT = 2 + Math.random() * 3.5; }
      this.blink = Math.max(0, this.blink - dt);
      this.blinkMesh.morphTargetInfluences[this.blinkIndex] = this.blink > 0 ? 1 - Math.abs(this.blink / 0.07 - 1) : 0;
    }
  }

  dispose() { this.mixer.stopAllAction(); }
}
