import * as THREE from 'three';

/** Aqua มาสคอตหยดน้ำ ลอยตามผู้เล่น */
export class Aqua {
  root = new THREE.Group();
  private body: THREE.Mesh;
  private t = 0;
  private bubble: HTMLDivElement;
  private bubbleTimer = 0;

  constructor(scene: THREE.Scene) {
    // รูปหยดน้ำจาก LatheGeometry
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = Math.PI - (i / 24) * Math.PI; // จากก้นหยดขึ้นไปยังปลายแหลม
      const r = Math.sin(t) * Math.sin(t / 2);
      pts.push(new THREE.Vector2(Math.max(0.0001, r * 0.62), Math.cos(t) * 0.62));
    }
    const geo = new THREE.LatheGeometry(pts, 20);
    this.body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92, emissive: '#0277bd', emissiveIntensity: 0.25, side: THREE.DoubleSide }));
    this.body.castShadow = true;
    this.root.add(this.body);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#0d2b45' });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeMat);
      eye.position.set(s * 0.16, 0.02, 0.48);
      eye.scale.set(1, 1.4, 0.6);
      this.root.add(eye);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      hl.position.set(s * 0.16 + 0.02, 0.06, 0.53);
      this.root.add(hl);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 12, Math.PI), eyeMat);
    smile.position.set(0, -0.12, 0.49);
    smile.rotation.z = Math.PI;
    this.root.add(smile);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: '#e1f5fe' }));
    shine.position.set(-0.25, 0.3, 0.3);
    this.root.add(shine);
    this.root.scale.setScalar(0.9);
    scene.add(this.root);

    this.bubble = document.createElement('div');
    this.bubble.className = 'aqua-bubble hidden';
    document.getElementById('ui')!.appendChild(this.bubble);
  }

  place(p: THREE.Vector3) { this.root.position.set(p.x + 1.2, p.y + 2.6, p.z + 1.2); }

  say(text: string, seconds = 6) {
    this.bubble.innerHTML = `<b>💧 Aqua:</b> ${text}`;
    this.bubble.classList.remove('hidden');
    this.bubbleTimer = seconds;
  }
  hideBubble() { this.bubbleTimer = 0; this.bubble.classList.add('hidden'); }

  update(dt: number, player: THREE.Vector3, facing: number, camera: THREE.Camera) {
    this.t += dt;
    // ลอยอยู่ด้านหลังเยื้องขวาของผู้เล่น
    const side = facing - Math.PI * 0.75;
    const tx = player.x + Math.sin(side) * 2.1, tz = player.z + Math.cos(side) * 2.1;
    const ty = player.y + 2.9 + Math.sin(this.t * 2.2) * 0.18;
    const k = 1 - Math.exp(-dt * 3);
    this.root.position.x += (tx - this.root.position.x) * k;
    this.root.position.y += (ty - this.root.position.y) * k;
    this.root.position.z += (tz - this.root.position.z) * k;
    const look = Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z);
    this.root.rotation.y = look;
    this.body.rotation.z = Math.sin(this.t * 1.7) * 0.08;
    this.body.scale.set(1 + Math.sin(this.t * 4) * 0.03, 1 - Math.sin(this.t * 4) * 0.03, 1);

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
