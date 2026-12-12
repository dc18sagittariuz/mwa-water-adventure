import * as THREE from 'three';
import { buildRibbon, PathSampler } from './geometry';
import type { V2 } from '../config/worldLayout';

/** พื้นผิวน้ำแบบมีลวดลายเคลื่อนที่ + ลูกศรแสดงทิศทางการไหล */
function makeRippleTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = 'rgba(160,210,255,0.9)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const x = (i * 53) % 128, y = (i * 97) % 256;
    ctx.beginPath();
    ctx.moveTo(x - 12, y);
    ctx.quadraticCurveTo(x, y - 6, x + 12, y);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface FlowArrows { mesh: THREE.InstancedMesh; sampler: PathSampler; y: number; spacing: number; speed: number; offset: number }

export class WaterSystem {
  group = new THREE.Group();
  private textures: { tex: THREE.Texture; speed: THREE.Vector2 }[] = [];
  private arrows: FlowArrows[] = [];
  private arrowGeo: THREE.ShapeGeometry;
  private arrowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });
  private dummy = new THREE.Object3D();

  constructor() {
    this.group.name = 'water';
    const s = new THREE.Shape();
    s.moveTo(0, 0.9); s.lineTo(0.7, 0.1); s.lineTo(0.28, 0.1); s.lineTo(0.28, -0.8);
    s.lineTo(-0.28, -0.8); s.lineTo(-0.28, 0.1); s.lineTo(-0.7, 0.1); s.closePath();
    this.arrowGeo = new THREE.ShapeGeometry(s);
    this.arrowGeo.rotateX(-Math.PI / 2); // ชี้ไปทาง -z → หมุนภายหลัง
  }

  material(color: string, speed: THREE.Vector2, repeat = new THREE.Vector2(1, 1), opacity = 0.88) {
    const tex = makeRippleTexture();
    tex.repeat.copy(repeat);
    this.textures.push({ tex, speed });
    return new THREE.MeshStandardMaterial({ color, map: tex, transparent: true, opacity, roughness: 0.25, metalness: 0.1, depthWrite: true });
  }

  addRiver(points: V2[], width: number, y: number, color = '#3d9be0', speed = 0.25) {
    const geo = buildRibbon(points, width, () => 0, -999, 10);
    geo.translate(0, y, 0);
    const mesh = new THREE.Mesh(geo, this.material(color, new THREE.Vector2(0, -speed), new THREE.Vector2(2, 1)));
    mesh.receiveShadow = true;
    mesh.name = 'river';
    this.group.add(mesh);
    return mesh;
  }

  addPlane(x0: number, x1: number, z0: number, z1: number, y: number, color: string, flowX = 0.0, flowZ = 0.0) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, this.material(color, new THREE.Vector2(-flowX, flowZ), new THREE.Vector2((x1 - x0) / 10, (z1 - z0) / 10)));
    mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  addEllipse(cx: number, cz: number, rx: number, rz: number, y: number, color: string) {
    const g = new THREE.CircleGeometry(1, 40);
    g.rotateX(-Math.PI / 2);
    g.scale(rx, 1, rz);
    const mesh = new THREE.Mesh(g, this.material(color, new THREE.Vector2(0.01, 0.005), new THREE.Vector2(6, 6), 0.92));
    mesh.position.set(cx, y, cz);
    this.group.add(mesh);
    return mesh;
  }

  /** น้ำตก/น้ำล้นจากสันเขื่อน */
  addFall(x: number, z0: number, z1: number, yTop: number, yBottom: number, width: number) {
    const len = Math.hypot(z1 - z0, yTop - yBottom);
    const g = new THREE.PlaneGeometry(width, len);
    const mat = this.material('#bfe6ff', new THREE.Vector2(0, -1.4), new THREE.Vector2(1, 2), 0.8);
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(x, (yTop + yBottom) / 2, (z0 + z1) / 2);
    mesh.rotation.x = -Math.atan2(yTop - yBottom, z1 - z0);
    this.group.add(mesh);
    return mesh;
  }

  /** ลูกศรสีขาวที่เคลื่อนที่ตามทิศทางการไหลของน้ำ */
  addFlowArrows(points: V2[], y: number, spacing = 9, speed = 2.2, scale = 1.2) {
    const sampler = new PathSampler(points);
    const count = Math.max(1, Math.floor(sampler.length / spacing));
    const mesh = new THREE.InstancedMesh(this.arrowGeo, this.arrowMat, count);
    mesh.scale.setScalar(1);
    mesh.userData.scale = scale;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    this.group.add(mesh);
    const fa: FlowArrows = { mesh, sampler, y, spacing, speed, offset: 0 };
    this.arrows.push(fa);
    this.updateArrows(fa);
    return fa;
  }

  private updateArrows(fa: FlowArrows) {
    const sc = fa.mesh.userData.scale as number;
    for (let i = 0; i < fa.mesh.count; i++) {
      const p = fa.sampler.at(i * fa.spacing + fa.offset);
      this.dummy.position.set(p.x, fa.y, p.z);
      this.dummy.rotation.set(0, p.angle + Math.PI, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      fa.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    fa.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number) {
    for (const t of this.textures) {
      t.tex.offset.x += t.speed.x * dt;
      t.tex.offset.y += t.speed.y * dt;
    }
    for (const fa of this.arrows) {
      if (fa.speed === 0) continue;
      fa.offset += fa.speed * dt;
      this.updateArrows(fa);
    }
  }
}
