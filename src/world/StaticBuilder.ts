import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * รวมชิ้นส่วนที่ไม่ขยับ (อาคาร ราวกั้น ฯลฯ) เป็น mesh เดียวด้วย vertex color
 * เพื่อลดจำนวน Draw Calls อย่างมาก
 */
const tmpColor = new THREE.Color();
const tmpMat = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpScale = new THREE.Vector3(1, 1, 1);
const tmpPos = new THREE.Vector3();

export const sharedStaticMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0.05 });

export class StaticBuilder {
  private geoms: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: string | number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    if (g.getAttribute('uv1')) g.deleteAttribute('uv1');
    tmpEuler.set(rx, ry, rz);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    tmpPos.set(x, y, z);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    g.applyMatrix4(tmpMat);
    tmpColor.set(color);
    // เพิ่มความต่างของสีเล็กน้อยตามทิศของผิว ให้ดูมีมิติแบบ low-poly
    const n = g.getAttribute('normal');
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const shade = 0.94 + 0.06 * (n ? n.getY(i) : 0);
      colors[i * 3] = tmpColor.r * shade;
      colors[i * 3 + 1] = tmpColor.g * shade;
      colors[i * 3 + 2] = tmpColor.b * shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (geo !== g && geo.userData.temp) geo.dispose();
    this.geoms.push(g);
    return this;
  }

  /** กล่อง: (x,y,z) คือจุดกึ่งกลางฐาน */
  box(w: number, h: number, d: number, color: string | number, x: number, y: number, z: number, ry = 0) {
    return this.add(BOX, color, x, y + h / 2, z, 0, ry, 0, w, h, d);
  }
  /** ทรงกระบอกตั้ง: (x,y,z) คือจุดกึ่งกลางฐาน */
  cyl(r: number, h: number, color: string | number, x: number, y: number, z: number, seg = 10) {
    return this.add(seg === 6 ? CYL6 : seg === 16 ? CYL16 : CYL10, color, x, y + h / 2, z, 0, 0, 0, r, h, r);
  }
  /** ท่อแนวนอน */
  pipe(r: number, len: number, color: string | number, x: number, y: number, z: number, axis: 'x' | 'z') {
    return this.add(CYL10, color, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0, r, len, r);
  }
  /** หลังคาจั่ว: ความยาวตามแกน x (ก่อนหมุน) */
  gableRoof(w: number, d: number, h: number, color: string | number, x: number, y: number, z: number, ry = 0) {
    return this.add(PRISM, color, x, y, z, 0, ry, 0, w, h, d);
  }

  build(name = 'static'): THREE.Mesh | null {
    if (!this.geoms.length) return null;
    const merged = mergeGeometries(this.geoms, false);
    this.geoms.forEach((g) => g.dispose());
    this.geoms = [];
    if (!merged) return null;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, sharedStaticMaterial);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CYL10 = new THREE.CylinderGeometry(1, 1, 1, 10);
const CYL16 = new THREE.CylinderGeometry(1, 1, 1, 16);
// ปริซึมสามเหลี่ยม (หลังคาจั่ว) กว้าง 1 สูง 1 ลึก 1 ฐานอยู่ที่ y=0
const PRISM = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  // หมุนให้สันหลังคาขนานแกน x
  g.rotateY(Math.PI / 2);
  return g;
})();
