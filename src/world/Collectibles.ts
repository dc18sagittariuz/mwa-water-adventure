import * as THREE from 'three';
import type { InteractionSystem } from '../core/Interactions';
import type { GameState } from '../core/GameState';
import type { Inventory } from '../inventory/Inventory';
import { bus } from '../core/EventBus';
import { createGlowMarker } from './Props';
import { loadStaticGeometry, vcMaterial } from '../assets/GLBAssets';
import { vfxSprite, spawnBurst, updateBursts } from './PaintedVFX';

/** V2: เปลี่ยนรูปทรงเป็นโมเดลจาก Asset Pack V2 เมื่อโหลดสำเร็จ (ถ้าไม่สำเร็จใช้รูปทรงเดิมต่อ) */
function swapToGLB(old: THREE.Object3D, path: string, place: (m: THREE.Mesh) => void) {
  loadStaticGeometry(path).then((geo) => {
    if (!old.parent) return;
    const m = new THREE.Mesh(geo, vcMaterial('soft'));
    m.castShadow = true;
    place(m);
    old.parent.add(m);
    old.visible = false;
  }).catch(() => { /* ใช้รูปทรงเดิม */ });
}

/** เหรียญต่อหยดน้ำลับ 1 หยด (แยกจากรางวัลของภารกิจ Hidden Water Drops) */
export const DROP_COINS = 5;

type Kind = 'trash_bottle' | 'trash_can' | 'trash_bag' | 'drop' | 'tool';

interface Item {
  id: string;
  kind: Kind;
  group: THREE.Group;
  visible: () => boolean;
  base: number;
}

/** ไอเทมที่เก็บได้ในโลก: ขยะ (กด E) และหยดน้ำลับ (เดินชน) */
export class CollectibleSystem {
  private items: Item[] = [];
  onCollect?: (kind: Kind) => void;
  /** หยดน้ำลับให้เหรียญทันทีที่เก็บ */
  onDropCoins?: (n: number) => void;

  constructor(private scene: THREE.Scene, private inter: InteractionSystem, private state: GameState, private inv: Inventory) {}

  private mesh(kind: Kind): THREE.Group {
    const g = new THREE.Group();
    if (kind === 'trash_bottle') {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#80deea', transparent: true, opacity: 0.8 }));
      b.rotation.z = Math.PI / 2; b.position.y = 0.15; g.add(b);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 8), new THREE.MeshStandardMaterial({ color: '#1565c0' }));
      cap.rotation.z = Math.PI / 2; cap.position.set(0.3, 0.15, 0); g.add(cap);
    } else if (kind === 'trash_can') {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.32, 10), new THREE.MeshStandardMaterial({ color: '#e53935', metalness: 0.4, roughness: 0.4 }));
      c.position.y = 0.16; c.rotation.x = 0.4; g.add(c);
    } else if (kind === 'trash_bag') {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: '#eceff1', flatShading: true }));
      b.scale.set(1, 0.7, 0.9); b.position.y = 0.2; g.add(b);
    } else if (kind === 'tool') {
      // เครื่องมือวิทยาศาสตร์: ขวดรูปชมพู่ทรงกลมเรืองแสงสีเขียว
      const glass = new THREE.MeshStandardMaterial({ color: '#b9f6ca', emissive: '#00c853', emissiveIntensity: 0.55, roughness: 0.15, transparent: true, opacity: 0.9 });
      const pts = [[0.001, 0], [0.2, 0.01], [0.23, 0.07], [0.09, 0.4], [0.07, 0.58], [0.095, 0.62]].map(([r, y]) => new THREE.Vector2(r, y));
      const flask = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), glass);
      flask.position.y = 0.75; g.add(flask);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.12, 14), new THREE.MeshBasicMaterial({ color: '#00e676' }));
      liquid.position.y = 0.82; g.add(liquid);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 6, 20), new THREE.MeshBasicMaterial({ color: '#b9f6ca' }));
      halo.position.y = 1.0; g.add(halo);
      return g;
    } else {
      // หยดน้ำสีฟ้าใส ก้นกลม ปลายแหลม (ยืดครึ่งบนให้อ่านเป็นหยดน้ำได้จากระยะไกล)
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = Math.PI - (i / 24) * Math.PI, c = Math.cos(t);
        pts.push(new THREE.Vector2(Math.max(0.0001, Math.sin(t) * Math.sin(t / 2) * 0.52), c * (c > 0 ? 0.72 : 0.46)));
      }
      const d = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), new THREE.MeshStandardMaterial({ color: '#29b6f6', emissive: '#0288d1', emissiveIntensity: 0.6, roughness: 0.1 }));
      d.position.y = 1.0; d.castShadow = true; g.add(d);
      // แสงสะท้อนสีขาวสองด้าน เห็นได้ตลอดตอนหมุน
      const shine = new THREE.MeshBasicMaterial({ color: '#e1f5fe' });
      for (const side of [1, -1]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), shine);
        s.scale.set(0.8, 1.5, 0.35); s.position.set(-0.17 * side, 1.0, 0.33 * side); s.rotation.y = -0.47;
        g.add(s);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.04, 6, 28), new THREE.MeshBasicMaterial({ color: '#b3e5fc' }));
      halo.position.y = 1.08; g.add(halo);
      return g;
    }
    // วงแสงสีเหลืองใต้ขยะ ให้หาเจอง่าย
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.65, 20), new THREE.MeshBasicMaterial({ color: '#ffeb3b', transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    const marker = new THREE.Group();
    const cone = createGlowMarker('#ffd600');
    marker.add(cone);
    marker.position.y = 1.6; marker.name = 'marker'; g.add(marker);
    // เครื่องหมายภารกิจ (GLB) แทนกรวยเดิม
    swapToGLB(cone, 'assets/items/quest_marker.glb', (m) => { m.scale.setScalar(2.0); m.position.y = -0.4; m.castShadow = false; });
    return g;
  }

  addTrash(index: number, x: number, y: number, z: number, isVisible: () => boolean) {
    const id = `trash_${index}`;
    if (this.state.isCollected(id)) return;
    const kinds: Kind[] = ['trash_bottle', 'trash_can', 'trash_bag'];
    const kind = kinds[index % 3];
    const group = this.mesh(kind);
    group.position.set(x, y, z);
    // V3: ตำแหน่งเป็นพิกัดโลกแล้ว (แปลงจากพิกัดโซนตอนลงทะเบียน) ไม่ต้องเลื่อนตาม offset ของโซนอีก
    group.userData.worldSpace = true;
    this.scene.add(group);
    const item: Item = { id, kind, group, visible: isVisible, base: y };
    this.items.push(item);
    this.inter.add({
      id, tag: 'trash', pos: new THREE.Vector3(x, y, z), radius: 2.4, priority: 2,
      label: () => 'เก็บขยะ',
      enabled: () => isVisible() && !this.state.isCollected(id),
      onInteract: () => {
        this.collect(item);
        this.inv.add('trash', 1, true);
        bus.emit('item:collected', { item: 'trash', count: 1, source: id });
        bus.emit('toast', { text: `เก็บขยะแล้ว ${this.inv.count('trash')}/5 🗑️`, kind: 'success' });
      },
    });
  }

  addDrop(index: number, x: number, y: number, z: number) {
    const id = `drop_${index}`;
    if (this.state.isCollected(id)) return;
    const group = this.mesh('drop');
    group.position.set(x, y, z);
    // V3: ตำแหน่งเป็นพิกัดโลกแล้ว (แปลงจากพิกัดโซนตอนลงทะเบียน) ไม่ต้องเลื่อนตาม offset ของโซนอีก
    group.userData.worldSpace = true;
    this.scene.add(group);
    this.items.push({ id, kind: 'drop', group, visible: () => true, base: y });
  }

  addTool(index: number, x: number, y: number, z: number) {
    const id = `lab_tool_${index}`;
    if (this.state.isCollected(id)) return;
    const group = this.mesh('tool');
    group.position.set(x, y, z);
    // V3: ตำแหน่งเป็นพิกัดโลกแล้ว (แปลงจากพิกัดโซนตอนลงทะเบียน) ไม่ต้องเลื่อนตาม offset ของโซนอีก
    group.userData.worldSpace = true;
    this.scene.add(group);
    this.items.push({ id, kind: 'tool', group, visible: () => true, base: y });
  }

  private collect(item: Item) {
    // เฟส 2: ประกายวาดมือตอนเก็บ (กลุ่มดาว)
    spawnBurst(this.scene, item.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 'sparkle', 2, { size: 2.2 });
    this.state.markCollected(item.id);
    item.group.removeFromParent();
    this.items = this.items.filter((i) => i !== item);
    this.inter.remove(item.id);
    this.onCollect?.(item.kind);
  }

  update(dt: number, player: THREE.Vector3) {
    const t = performance.now() / 1000;
    updateBursts(dt);
    for (const it of [...this.items]) {
      const vis = it.visible();
      it.group.visible = vis;
      if (!vis) continue;
      if (it.kind === 'drop' || it.kind === 'tool') {
        // เฟส 2: ประกายดาววาดมือกระพริบเหนือไอเทมลับ ช่วยให้หาเจอ
        let glint = it.group.getObjectByName('glint') as THREE.Sprite | undefined;
        if (!glint) { glint = vfxSprite('sparkle', 0, 0.9); glint.name = 'glint'; glint.position.set(0.25, 1.55, 0); it.group.add(glint); }
        glint.scale.setScalar(0.55 + 0.35 * Math.abs(Math.sin(t * 2.2 + it.base)));
      }
      it.group.rotation.y += dt * (it.kind === 'drop' || it.kind === 'tool' ? 1.8 : 0.4);
      const m = it.group.getObjectByName('marker');
      if (m) m.position.y = 1.6 + Math.sin(t * 4) * 0.15;
      if (it.kind === 'drop' || it.kind === 'tool') {
        it.group.position.y = it.base + Math.sin(t * 2.5 + it.base) * 0.15;
        const d = Math.hypot(player.x - it.group.position.x, player.z - it.group.position.z);
        if (d < 1.4 && Math.abs(player.y + 1 - (it.group.position.y + 1)) < 2.2 && it.kind === 'tool') {
          this.collect(it);
          this.inv.add('lab_tool', 1, true);
          bus.emit('item:collected', { item: 'lab_tool', count: 1, source: it.id });
          bus.emit('toast', { text: `พบเครื่องมือวิทยาศาสตร์! 🔭 ${this.inv.count('lab_tool')}/5`, kind: 'success' });
        } else if (d < 1.4 && Math.abs(player.y + 1 - (it.group.position.y + 1)) < 2.2) {
          this.collect(it);
          this.inv.add('water_drop', 1, true);
          this.onDropCoins?.(DROP_COINS);
          bus.emit('item:collected', { item: 'water_drop', count: 1, source: it.id });
          bus.emit('toast', { text: `พบหยดน้ำลับ ${this.inv.count('water_drop')}/5 • 💧 +${DROP_COINS} Water Drop Coins`, kind: 'success' });
        }
      }
    }
  }
}
