import * as THREE from 'three';
import { resolveConfig, type CharacterConfig, type CharacterRef, type OneShot } from './CharacterConfig';
import { AnimationStateMachine, type LocoInput } from './AnimationStateMachine';
import { buildProceduralBody, type ProceduralBody } from './ProceduralBody';
import { ProceduralAnimator } from './ProceduralAnimator';
import { GLBCharacter, loadGLTF } from './GLBCharacter';
import { assetUrl } from '../assets/GLBAssets';
import { dressPlayer } from './Cosmetics';
import type { Outfit } from '../core/Wardrobe';
import { hdCharacters } from '../world/detail';

/**
 * ตัวละคร 1 ตัว = root (Controller ขยับ/หมุน) + visual (GLB หรือ procedural) + state machine
 * Collider และ Controller ไม่ขึ้นกับโมเดลที่มองเห็น จึงเปลี่ยนโมเดลได้โดยไม่กระทบ gameplay
 */

/** รายชื่อไฟล์ GLB ที่มีจริง (อ่านจาก public/assets/characters/manifest.json) */
let manifest: Record<string, string> = {};
/** ไฟล์ความละเอียดสูง (ใช้เฉพาะโหมดกราฟิก "สูง" บนคอม ดู world/detail.ts) */
let hdManifest: Record<string, string> = {};
let manifestLoaded = false;

/** โหลด manifest ครั้งเดียวตอนเริ่มเกม ไม่มีไฟล์ก็ไม่เป็นไร (ใช้ตัวละครสำรอง) */
export async function loadCharacterManifest() {
  if (manifestLoaded) return manifest;
  manifestLoaded = true;
  try {
    const res = await fetch(assetUrl('assets/characters/manifest.json'), { cache: 'no-cache' });
    if (res.ok) {
      const j = await res.json() as { models?: Record<string, string>; hd?: Record<string, string> };
      manifest = j.models ?? {};
      hdManifest = j.hd ?? {};
    }
  } catch { manifest = {}; }
  return manifest;
}
export const characterManifest = () => manifest;

let shadowTex: THREE.CanvasTexture | null = null;
function blobTexture() {
  if (shadowTex) return shadowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(20,30,40,0.55)');
  g.addColorStop(0.55, 'rgba(20,30,40,0.25)');
  g.addColorStop(1, 'rgba(20,30,40,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(cv);
  return shadowTex;
}
let blobMat: THREE.MeshBasicMaterial | null = null;
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export class Character {
  root = new THREE.Group();
  config: CharacterConfig;
  kind: 'procedural' | 'glb' = 'procedural';
  asm: AnimationStateMachine;
  private visual: THREE.Object3D;
  private body: ProceduralBody | null = null;
  private proc: ProceduralAnimator | null = null;
  private glb: GLBCharacter | null = null;
  private contact: THREE.Mesh;
  private lookTarget: THREE.Vector3 | null = null;
  private tmp = new THREE.Vector3();
  private lastInput: LocoInput = { speed: 0, vy: 0, grounded: true, turnRate: 0 };
  /** เรียกเมื่อโหลด GLB สำเร็จ/ไม่สำเร็จ (สำหรับหน้า Preview) */
  onVisualChange?: (kind: 'procedural' | 'glb', info: string) => void;

  constructor(refOrConfig: CharacterRef | CharacterConfig) {
    this.config = 'modelPath' in refOrConfig ? refOrConfig : resolveConfig(refOrConfig);
    this.root.name = `character-${this.config.id}`;
    this.body = buildProceduralBody(this.config.look);
    this.proc = new ProceduralAnimator(this.body, !!this.config.look.held && this.config.look.held !== 'none');
    this.visual = this.body.root;
    this.visual.scale.setScalar(this.config.height / 2.0);
    this.root.add(this.visual);
    this.asm = new AnimationStateMachine(this.proc, this.config);

    // เงาสัมผัสพื้นใต้เท้า (contact shadow) ช่วยให้ตัวละครดูยืนบนพื้นจริง
    if (!blobMat) blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.contact = new THREE.Mesh(blobGeo, blobMat);
    this.contact.scale.setScalar(1.25);
    this.contact.position.y = 0.03;
    this.contact.renderOrder = 1;
    this.contact.name = 'contact-shadow';
    this.root.add(this.contact);

    const file = manifest[this.config.modelKey ?? this.config.id] ?? manifest[this.config.id];
    const hdFile = hdCharacters() && file ? hdManifest[file] : undefined;
    if (hdFile) void this.loadGLB(hdFile).then((ok) => { if (!ok) void this.loadGLB(file!); });
    else if (file) void this.loadGLB(file);
  }

  /** โหลดโมเดล GLB (ถ้ามีใน manifest) แล้วสลับแทนตัวละครสำรอง */
  async loadGLB(file: string): Promise<boolean> {
    try {
      const gltf = await loadGLTF(`assets/characters/${file}`);
      const g = new GLBCharacter(gltf, this.config);
      this.root.remove(this.visual);
      this.glb = g;
      this.visual = g.object;
      if (this.outfit) dressPlayer(g.object, this.config.id, this.outfit);
      if (!this.shadowOn) { this.shadowOn = true; this.setCastShadow(false); }
      this.root.add(this.visual);
      this.kind = 'glb';
      this.asm.setBackend(g);
      this.onVisualChange?.('glb', `clips: ${g.availableClips.join(', ') || '(ไม่มีคลิป)'}`);
      return true;
    } catch (e) {
      console.warn(`[character] โหลด ${file} ไม่สำเร็จ ใช้ตัวละครสำรองแทน`, e);
      this.onVisualChange?.('procedural', `โหลด ${file} ไม่สำเร็จ`);
      return false;
    }
  }

  private outfit: Outfit | null = null;
  /** แต่งตัวด้วยของจากร้าน (ถ้าโมเดล GLB ยังโหลดไม่เสร็จ จะแต่งให้ตอนโหลดเสร็จ) */
  setOutfit(o: Outfit) {
    this.outfit = o;
    if (this.glb) dressPlayer(this.glb.object, this.config.id, o);
  }

  /** ซ่อนเฉพาะโมเดล (ป้ายชื่อ/เครื่องหมายยังแสดง) ใช้ลดภาระเมื่ออยู่ไกลมาก */
  setModelVisible(v: boolean) { this.visual.visible = v; this.contact.visible = v; }

  private shadowOn = true;
  /** เปิด/ปิดการสร้างเงาของโมเดล (NPC ที่อยู่ไกลไม่ต้องวาดลง shadow map ลด draw call) */
  setCastShadow(v: boolean) {
    if (v === this.shadowOn) return;
    this.shadowOn = v;
    this.visual.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = v; });
  }

  /** เล่นท่าครั้งเดียว: wave, pickup, inspect, celebrate, interact */
  play(a: OneShot) { this.asm.request(a); }

  /** ให้ศีรษะหันมองจุดหนึ่ง (พิกัดโลก) หรือ null เพื่อมองตรง */
  lookAt(p: THREE.Vector3 | null) { this.lookTarget = p ? (this.lookTarget ?? new THREE.Vector3()).copy(p) : null; }

  get state() { return this.asm.current; }

  update(dt: number, inp: LocoInput) {
    this.lastInput = inp;
    this.asm.update(dt, inp);
    let look: { yaw: number; pitch: number } | null = null;
    if (this.lookTarget) {
      this.root.updateMatrixWorld();
      const local = this.root.worldToLocal(this.tmp.copy(this.lookTarget));
      const eyeY = this.config.height * 0.8;
      const yaw = Math.atan2(local.x, local.z);
      if (Math.abs(yaw) < 1.9) look = { yaw, pitch: -Math.atan2(local.y - eyeY, Math.hypot(local.x, local.z)) };
    }
    if (this.glb) this.glb.update(dt, inp.speed, look);
    else this.proc?.update(dt, inp.speed, inp.vy, inp.turnRate, look);
    // เงาใต้เท้า: เล็กลงและจางลงเมื่อลอยสูง
    const gap = Math.max(0, inp.groundGap ?? 0);
    this.contact.position.y = 0.03 - gap;
    const s = 1.25 * Math.max(0.45, 1 - gap * 0.25);
    this.contact.scale.setScalar(s);
  }

  get debug() { return { kind: this.kind, state: this.asm.current, layers: this.proc?.activeLayers ?? [], input: this.lastInput }; }

  dispose() {
    this.glb?.dispose();
    this.body?.mesh.geometry.dispose();
    this.body?.low.geometry.dispose();
    this.root.removeFromParent();
  }
}
