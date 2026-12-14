import * as THREE from 'three';
import { CHECKPOINTS } from './config/checkpointLocations';
import { createCheckpointPad, createTextSprite } from './Props';
import type { GameState } from '../core/GameState';
import { bus } from '../core/EventBus';
import { isCompactTouch } from '../ui/dom';

/** จุด Checkpoint: แตะแล้วบันทึกเกมอัตโนมัติ และเป็นจุดเกิดใหม่ */
export class Checkpoints {
  private pads: { id: string; pos: THREE.Vector3; pad: ReturnType<typeof createCheckpointPad>; label: THREE.Sprite }[] = [];
  /** มือถือ: ป้ายเล็กลง และแสดงเฉพาะระยะกลาง (ไม่บังจอตอนยืนใกล้/ไม่รกตอนอยู่ไกล) */
  private compact = isCompactTouch();

  constructor(scene: THREE.Scene, heightAt: (x: number, z: number) => number, private state: GameState) {
    for (const c of CHECKPOINTS) {
      const pad = createCheckpointPad();
      const y = heightAt(c.x, c.z);
      pad.group.position.set(c.x, y + 0.02, c.z);
      const label = createTextSprite(`Checkpoint: ${c.name}`, { bg: 'rgba(2,136,209,0.8)', size: 30, scale: this.compact ? 0.5 : 0.8 });
      label.position.set(0, this.compact ? 2.6 : 3.2, 0);
      pad.group.add(label);
      scene.add(pad.group);
      this.pads.push({ id: c.id, pos: new THREE.Vector3(c.x, y, c.z), pad, label });
    }
  }

  get(id: string) { return CHECKPOINTS.find((c) => c.id === id) ?? CHECKPOINTS[0]; }

  update(dt: number, player: THREE.Vector3) {
    const t = performance.now() / 1000;
    for (const p of this.pads) {
      const active = this.state.data.checkpoint === p.id;
      const visited = this.state.data.visitedCheckpoints.includes(p.id);
      p.pad.flagMat.color.set(active ? '#43a047' : visited ? '#81d4fa' : '#90a4ae');
      p.pad.ringMat.color.set(active ? '#66bb6a' : '#29b6f6');
      p.pad.ring.rotation.z += dt * (active ? 1.5 : 0.6);
      p.pad.ring.position.y = 0.16 + Math.sin(t * 2) * 0.04;
      p.pad.flag.rotation.y = Math.sin(t * 3 + p.pos.x) * 0.25;
      (p.pad.beam.material as THREE.MeshBasicMaterial).opacity = active ? 0.18 : 0.08;
      const d = Math.hypot(player.x - p.pos.x, player.z - p.pos.z);
      if (this.compact) p.label.visible = d > 4 && d < 26;
      if (d < 1.9 && Math.abs(player.y - p.pos.y) < 2 && !active) {
        this.state.data.checkpoint = p.id;
        if (!visited) this.state.data.visitedCheckpoints.push(p.id);
        bus.emit('checkpoint', { id: p.id });
      }
    }
  }
}
