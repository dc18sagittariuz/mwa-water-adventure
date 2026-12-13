import * as THREE from 'three';
import { PathSampler } from './geometry';
import { createWaterMaterial, waterUniforms, type WaterLook } from './WaterShader';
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
  /** กลุ่มที่ใช้ใส่ผืนน้ำใหม่ (V3: ระหว่างสร้างโซนชี้ไปที่กลุ่มที่เลื่อนตาม offset ของโซน) */
  target: THREE.Object3D = this.group;
  private textures: { tex: THREE.Texture; speed: THREE.Vector2 }[] = [];
  private arrows: FlowArrows[] = [];
  private arrowGeo: THREE.ShapeGeometry;
  // V2: ตัวบอกทิศน้ำแบบจาง ๆ (เดิมเป็นลูกศรขาวทึบขนาดใหญ่ ดูเป็นไดอะแกรม)
  private arrowMat = new THREE.MeshBasicMaterial({ color: '#eaf7ff', transparent: true, opacity: 0.3, depthWrite: false });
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

  /**
   * แม่น้ำ: แถบน้ำกว้างกว่าร่องน้ำเล็กน้อย แบ่งตามขวางหลายช่อง
   * เพื่อคำนวณความลึกจริงจากพื้น → ได้สีตามความลึกและฟองริมตลิ่งตรงแนวฝั่ง
   */
  addRiver(points: V2[], width: number, y: number, heightAt: (x: number, z: number) => number, look: WaterLook = {}) {
    const geo = buildWaterRibbon(points, width, y, heightAt, 14, 1.5);
    const mesh = new THREE.Mesh(geo, createWaterMaterial({ flow: [0, 0.75], ...look }));
    mesh.name = 'river';
    mesh.renderOrder = 1;
    this.target.add(mesh);
    return mesh;
  }

  /** ผืนน้ำสี่เหลี่ยม (คลอง บ่อ ถัง) มีฟองตามแนวผนัง: flowAxis = แกนที่น้ำไหล */
  addPlane(x0: number, x1: number, z0: number, z1: number, y: number, look: WaterLook & { flowAxis?: 'x' | 'z'; wallFoam?: boolean; depth?: number } = {}) {
    const along = look.flowAxis ?? 'x';
    const L = along === 'x' ? x1 - x0 : z1 - z0, W = along === 'x' ? z1 - z0 : x1 - x0;
    const segL = Math.max(2, Math.ceil(L / 2)), segW = Math.max(2, Math.ceil(W / 1));
    const pos: number[] = [], uv: number[] = [], dep: number[] = [], idx: number[] = [];
    const maxD = look.depth ?? 1.8;
    for (let i = 0; i <= segL; i++) for (let j = 0; j <= segW; j++) {
      const a = (i / segL) * L, c = (j / segW) * W;
      const x = along === 'x' ? x0 + a : x0 + c, z = along === 'x' ? z0 + c : z0 + a;
      pos.push(x, y, z);
      uv.push(c, a);
      const edge = Math.min(c, W - c);
      dep.push(look.wallFoam === false ? maxD : Math.min(maxD, 0.25 + edge * 0.9));
      if (i < segL && j < segW) {
        const k = i * (segW + 1) + j;
        idx.push(k, k + segW + 1, k + 1, k + 1, k + segW + 1, k + segW + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, createWaterMaterial({ flow: [0, 0.6], ...look }));
    mesh.renderOrder = 1;
    this.target.add(mesh);
    return mesh;
  }

  /** ผืนน้ำนิ่งขนาดใหญ่ (อ่างเก็บน้ำ) ความลึกคำนวณจากพื้น */
  addLake(x0: number, x1: number, z0: number, z1: number, y: number, heightAt: (x: number, z: number) => number, look: WaterLook = {}) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) / 3), Math.ceil((z1 - z0) / 3));
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.getAttribute('position');
    const uvA = g.getAttribute('uv');
    const dep = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      dep[i] = Math.max(0, y - heightAt(p.getX(i), p.getZ(i)));
      uvA.setXY(i, p.getX(i) * 0.6, p.getZ(i) * 0.6);
    }
    g.setAttribute('depth', new THREE.BufferAttribute(dep, 1));
    const mesh = new THREE.Mesh(g, createWaterMaterial({ flow: [0.05, 0.08], depthScale: 4, ...look }));
    mesh.renderOrder = 1;
    this.target.add(mesh);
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
    this.target.add(mesh);
    return mesh;
  }

  /** ลูกศรสีขาวที่เคลื่อนที่ตามทิศทางการไหลของน้ำ */
  addFlowArrows(points: V2[], y: number, spacing = 9, speed = 2.2, scale = 1.2) {
    scale *= 0.55;
    spacing *= 1.4;
    const sampler = new PathSampler(points);
    const count = Math.max(1, Math.floor(sampler.length / spacing));
    const mesh = new THREE.InstancedMesh(this.arrowGeo, this.arrowMat, count);
    mesh.scale.setScalar(1);
    mesh.userData.scale = scale;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    this.target.add(mesh);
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
    waterUniforms.uTime.value += dt;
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

/** แถบน้ำตามเส้นทาง: uv เป็นเมตร (u = ขวาง, v = ตามแนวไหล) และ attribute ความลึก */
export function buildWaterRibbon(points: V2[], width: number, y: number, heightAt: (x: number, z: number) => number, across = 12, step = 1.5) {
  const pts: V2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let j = 0; j < n; j++) pts.push([ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n]);
  }
  pts.push(points[points.length - 1]);
  const pos: number[] = [], uv: number[] = [], dep: number[] = [], idx: number[] = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next[0] - prev[0], tz = next[1] - prev[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    if (i > 0) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    for (let j = 0; j <= across; j++) {
      const s = j / across - 0.5;
      const x = p[0] - tz * s * width, z = p[1] + tx * s * width;
      pos.push(x, y, z);
      uv.push((s + 0.5) * width, dist);
      dep.push(Math.max(0, y - heightAt(x, z)));
      if (i < pts.length - 1 && j < across) {
        const k = i * (across + 1) + j;
        idx.push(k, k + across + 1, k + 1, k + 1, k + across + 1, k + across + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
