import * as THREE from 'three';
import { NPCS, type NPCDef } from '../config/npcs';
import { CharacterModel } from '../player/CharacterModel';
import { createTextSprite } from '../world/Props';
import type { CollisionWorld } from '../physics/Collision';
import type { InteractionSystem } from '../core/Interactions';
import type { QuestManager } from '../quests/QuestManager';

interface NPCInstance {
  def: NPCDef;
  model: CharacterModel;
  markerEx: THREE.Sprite;
  markerQ: THREE.Sprite;
  talking: boolean;
  wave: number;
  baseFacing: number;
}

/** สร้างและอัปเดต NPC (idle animation, เครื่องหมาย ! ?, หันหน้าหาผู้เล่น) */
export class NPCManager {
  private npcs = new Map<string, NPCInstance>();
  onTalk?: (npcId: string) => void;

  constructor(private scene: THREE.Scene, private col: CollisionWorld, private inter: InteractionSystem, private quests: QuestManager) {}

  spawn(id: string) {
    if (this.npcs.has(id)) return;
    const def = NPCS.find((n) => n.id === id);
    if (!def) return;
    const model = new CharacterModel(def.look);
    const y = this.col.groundHeight(def.x, def.z, 50);
    model.root.position.set(def.x, y, def.z);
    model.root.rotation.y = def.facing;
    this.scene.add(model.root);

    const name = createTextSprite(def.name, { bg: 'rgba(13,71,161,0.78)', size: 34, scale: 0.9 });
    name.position.set(0, 3.15, 0);
    model.root.add(name);
    const role = createTextSprite(def.role, { bg: 'rgba(255,255,255,0.85)', color: '#0d47a1', size: 26, scale: 0.8, bold: false });
    role.position.set(0, 2.78, 0);
    model.root.add(role);

    const markerEx = createTextSprite('!', { color: '#ffd600', size: 96, scale: 1.6 });
    markerEx.position.set(0, 4.0, 0);
    const markerQ = createTextSprite('?', { color: '#ffd600', size: 96, scale: 1.6 });
    markerQ.position.set(0, 4.0, 0);
    model.root.add(markerEx, markerQ);

    this.col.addCyl(def.x, def.z, 0.55, y - 1, y + 2.2, `npc_${id}`);
    this.inter.add({
      id: `npc_${id}`, tag: 'npc', pos: new THREE.Vector3(def.x, y, def.z), radius: 3.2, priority: 1,
      label: () => `คุยกับ${def.name}`,
      onInteract: () => this.onTalk?.(id),
    });
    this.npcs.set(id, { def, model, markerEx, markerQ, talking: false, wave: 0, baseFacing: def.facing });
  }

  setTalking(id: string | null) {
    this.npcs.forEach((n, k) => (n.talking = k === id));
  }

  update(dt: number, player: THREE.Vector3) {
    const t = performance.now() / 1000;
    this.npcs.forEach((n) => {
      const m = this.quests.markerFor(n.def.id);
      n.markerEx.visible = m === '!';
      n.markerQ.visible = m === '?';
      const bob = Math.sin(t * 3 + n.def.x) * 0.15;
      n.markerEx.position.y = 4.0 + bob;
      n.markerQ.position.y = 4.0 + bob;
      const dx = player.x - n.model.root.position.x, dz = player.z - n.model.root.position.z;
      const d = Math.hypot(dx, dz);
      // หันหน้าหาผู้เล่นเมื่ออยู่ใกล้
      const want = d < 7 ? Math.atan2(dx, dz) : n.baseFacing;
      let diff = want - n.model.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      n.model.root.rotation.y += diff * (1 - Math.exp(-dt * 5));
      // โบกมือทักทายเมื่อผู้เล่นเดินเข้ามาใกล้ และมีภารกิจ
      if (d < 9 && m && n.wave <= 0 && !n.talking) n.wave = 2.2;
      if (d > 14) n.wave = Math.min(n.wave, 0);
      if (n.wave > 0) n.wave -= dt;
      const state = n.talking ? 'talk' : n.wave > 0.4 ? 'wave' : 'idle';
      n.model.animate(state, dt, 0);
    });
  }
}
