import * as THREE from 'three';
import { NPCS, type NPCDef } from '../config/npcs';
import { legacyToWorld } from '../world/config/zoneDefinitions';
import { Character } from '../characters/Character';
import { createTextSprite } from '../world/Props';
import { isCompactTouch } from '../ui/dom';
import type { CollisionWorld } from '../physics/Collision';
import type { InteractionSystem } from '../core/Interactions';
import type { QuestManager } from '../quests/QuestManager';

interface NPCInstance {
  def: NPCDef;
  character: Character;
  markerEx: THREE.Sprite;
  markerQ: THREE.Sprite;
  /** ชาวบ้านมีคำถามเรื่องน้ำ */
  markerAsk: THREE.Sprite;
  talking: boolean;
  waved: boolean;
  baseFacing: number;
  facing: number;
  markerY: number;
  nameTag: THREE.Object3D;
  roleTag: THREE.Object3D;
}

/**
 * สร้างและอัปเดต NPC
 * - หันหน้า/หันศีรษะมองผู้เล่นเมื่ออยู่ใกล้ (มีท่าหมุนตัว Turn)
 * - โบกมือทักทายเมื่อมีภารกิจ, ท่าพูดพร้อมมือประกอบระหว่างสนทนา
 * - Collider ของ NPC เป็นทรงกระบอกแยกจากโมเดล
 */
export class NPCManager {
  private npcs = new Map<string, NPCInstance>();
  private headPos = new THREE.Vector3();
  onTalk?: (npcId: string) => void;

  constructor(private scene: THREE.Scene, private col: CollisionWorld, private inter: InteractionSystem, private quests: QuestManager) {}

  spawn(id: string) {
    if (this.npcs.has(id)) return;
    const def = NPCS.find((n) => n.id === id);
    if (!def) return;
    const character = new Character(def.character);
    // V3: ตำแหน่ง NPC ใน config เป็นพิกัดเดิมของโซน → แปลงเป็นพิกัดโลก
    const w = legacyToWorld(def.x, def.z);
    const y = this.col.groundHeight(w.x, w.z, 50 + w.y);
    character.root.position.set(w.x, y, w.z);
    character.root.rotation.y = def.facing;
    character.root.userData.worldSpace = true;
    this.scene.add(character.root);
    const h = character.config.height;

    // มือถือ: ป้ายชื่อเล็กลงและไม่แสดงบรรทัดตำแหน่ง (ดูได้ในกล่องสนทนา) เพื่อไม่ให้บังฉาก
    const compact = isCompactTouch();
    const name = createTextSprite(def.name, { bg: 'rgba(13,71,161,0.78)', size: 34, scale: compact ? 0.6 : 0.9 });
    const role = createTextSprite(def.role, { bg: 'rgba(255,255,255,0.85)', color: '#0d47a1', size: 26, scale: 0.8, bold: false });
    // วางป้ายตามความสูงจริงของป้าย: ตำแหน่ง (บรรทัดล่าง) อยู่เหนือหัว แล้วชื่อต่อด้านบนโดยเว้นช่องไม่ให้ซ้อนกัน
    role.position.set(0, h + 0.08 + role.scale.y / 2, 0);
    const nameBottom = compact ? h + 0.4 - name.scale.y / 2 : role.position.y + role.scale.y / 2 + 0.05;
    name.position.set(0, nameBottom + name.scale.y / 2, 0);
    role.userData.hideOnPhone = compact;
    character.root.add(name, role);

    const markerY = Math.max(h + 1.4, nameBottom + name.scale.y + 0.75);
    const markerEx = createTextSprite('!', { color: '#ffd600', size: 96, scale: 1.6 });
    markerEx.position.set(0, markerY, 0);
    const markerQ = createTextSprite('?', { color: '#ffd600', size: 96, scale: 1.6 });
    markerQ.position.set(0, markerY, 0);
    const markerAsk = createTextSprite('💬', { bg: 'rgba(255,255,255,0.92)', size: 72, scale: 0.5 });
    markerAsk.position.set(0, markerY, 0);
    character.root.add(markerEx, markerQ, markerAsk);

    const c = character.config.collider;
    this.col.addCyl(w.x, w.z, c.radius + 0.13, y - 1, y + c.height, `npc_${id}`);
    this.inter.add({
      id: `npc_${id}`, tag: 'npc', pos: new THREE.Vector3(w.x, y, w.z), radius: 3.2, priority: 1,
      label: () => `คุยกับ${def.name}`,
      onInteract: () => this.onTalk?.(id),
    });
    this.npcs.set(id, { def, character, markerEx, markerQ, markerAsk, talking: false, waved: false, baseFacing: def.facing, facing: def.facing, markerY, nameTag: name, roleTag: role });
  }

  setTalking(id: string | null) {
    this.npcs.forEach((n, k) => (n.talking = k === id));
  }

  /** ตำแหน่งศีรษะ NPC (ให้ผู้เล่นหันมองตอนคุย) */
  headOf(id: string, out = new THREE.Vector3()) {
    const n = this.npcs.get(id);
    if (!n) return null;
    return out.copy(n.character.root.position).setY(n.character.root.position.y + n.character.config.height * 0.82);
  }

  get list() { return [...this.npcs.values()].map((n) => ({ id: n.def.id, character: n.character })); }

  update(dt: number, player: THREE.Vector3, camPos?: THREE.Vector3) {
    const t = performance.now() / 1000;
    this.headPos.set(player.x, player.y + 1.6, player.z);
    this.npcs.forEach((n) => {
      const m = this.quests.markerFor(n.def.id);
      n.markerEx.visible = m === '!';
      n.markerQ.visible = m === '?';
      n.markerAsk.visible = m === '💬';
      const bob = Math.sin(t * 3 + n.def.x) * 0.15;
      n.markerEx.position.y = n.markerY + bob;
      n.markerQ.position.y = n.markerY + bob;
      n.markerAsk.position.y = n.markerY + bob;
      const root = n.character.root;
      const dx = player.x - root.position.x, dz = player.z - root.position.z;
      const d = Math.hypot(dx, dz);
      // V2: ป้ายชื่อแสดงเฉพาะเมื่อเข้าใกล้ (ลดความรกของจอ) และซ่อนเมื่อกล้องอยู่ชิด NPC มากจนป้ายบังจอ
      const camNear = camPos ? Math.hypot(camPos.x - root.position.x, camPos.z - root.position.z) < 4.5 : false;
      n.nameTag.visible = d < 18 && !camNear;
      n.roleTag.visible = d < 9 && !camNear && !n.roleTag.userData.hideOnPhone;
      // ไกลมาก: ซ่อนโมเดลและไม่คำนวณท่าทาง (ป้ายชื่อและเครื่องหมาย ! ? ยังมองเห็น)
      n.character.setModelVisible(d < 85);
      // V2: เงาของ NPC เฉพาะที่อยู่ใกล้ (ไกลกว่านี้เงาเล็กมากจนมองไม่เห็น แต่ยังเสีย draw call ใน shadow pass)
      n.character.setCastShadow(d < 28);
      if (d > 85) return;
      // ใกล้: มองผู้เล่นด้วยศีรษะก่อน แล้วค่อยหมุนตัวเมื่อผู้เล่นอยู่นอกมุมมอง
      const near = d < 8 || n.talking;
      n.character.lookAt(near ? this.headPos : null);
      const toPlayer = Math.atan2(dx, dz);
      let diffP = toPlayer - n.facing;
      while (diffP > Math.PI) diffP -= Math.PI * 2;
      while (diffP < -Math.PI) diffP += Math.PI * 2;
      const want = n.talking ? toPlayer : near && Math.abs(diffP) > 0.9 ? toPlayer : !near ? n.baseFacing : n.facing;
      let diff = want - n.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const prev = n.facing;
      n.facing += diff * (1 - Math.exp(-dt * 3.2));
      root.rotation.y = n.facing;
      const turnRate = (n.facing - prev) / Math.max(dt, 1e-3);
      // โบกมือทักทายครั้งเดียวเมื่อผู้เล่นเดินเข้ามาใกล้ และ NPC มีภารกิจ
      if (d < 9 && m && !n.waved && !n.talking) { n.waved = true; n.character.play('wave'); }
      if (d > 14) n.waved = false;
      n.character.update(dt, { speed: 0, vy: 0, grounded: true, turnRate, talking: n.talking });
    });
  }
}
