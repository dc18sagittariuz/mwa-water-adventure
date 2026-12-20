import { toFloatGeometry } from '../assets/GLBAssets';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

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

export const sharedStaticMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 });

export class StaticBuilder {
  private geoms: THREE.BufferGeometry[] = [];

  /**
   * เหมือน add แต่หมุนแบบ yaw ก่อน แล้วค่อยเอียง (ลำดับ YXZ): ry หันชิ้นไปตามแนวโลก rx เอียงขึ้น/ลงตามแนวนั้น
   * ใช้กับชิ้นที่ทั้งหันและเอียงพร้อมกัน เช่น แผ่นพื้นสะพานโค้ง พนักพิงม้านั่ง
   */
  addYXZ(geo: THREE.BufferGeometry, color: string | number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    return this.add(geo, color, x, y, z, rx, ry, rz, sx, sy, sz, 'YXZ');
  }

  /** ทรงกระบอกจากจุด a ไปจุด b (แกน Y ของ geometry วางตามเส้น a→b) */
  addBetween(geo: THREE.BufferGeometry, color: string | number, a: THREE.Vector3, b: THREE.Vector3, r = 1) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return this.add(geo, color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, e.x, e.y, e.z, r, len, r);
  }

  add(geo: THREE.BufferGeometry, color: string | number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, order: THREE.EulerOrder = 'XYZ') {
    let g = toFloatGeometry(geo);
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    if (g.getAttribute('uv1')) g.deleteAttribute('uv1');
    tmpEuler.set(rx, ry, rz, order);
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
  /** กล่องขอบมน (ดูนุ่มแบบงานการ์ตูน): (x,y,z) คือจุดกึ่งกลางฐาน, r = รัศมีขอบ (เมตร) */
  rbox(w: number, h: number, d: number, color: string | number, x: number, y: number, z: number, ry = 0, r = 0.12) {
    const rr = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const key = `${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}|${rr.toFixed(3)}`;
    let g = RBOX_CACHE.get(key);
    if (!g) { g = new RoundedBoxGeometry(w, h, d, 1, rr); RBOX_CACHE.set(key, g); }
    return this.add(g, color, x, y + h / 2, z, 0, ry, 0);
  }
  /** ทรงกลม/ทรงรี */
  sphere(r: number, color: string | number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    return this.add(SPH, color, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz);
  }
  /** ทรงกระบอกที่วางตามแกนใดก็ได้ (หมุนด้วยมุม) */
  cylR(r: number, len: number, color: string | number, x: number, y: number, z: number, rx: number, ry: number, rz: number, seg: 10 | 16 = 16) {
    return this.add(seg === 16 ? CYL16 : CYL10, color, x, y, z, rx, ry, rz, r, len, r);
  }
  /** แท่งกลมจากจุด (ax,ay,az) ถึง (bx,by,bz) เช่น ขาค้ำ/เหล็กยึด ที่ปลายทั้งสองต้องแตะชิ้นอื่นพอดี */
  rod(r: number, color: string | number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    return this.addBetween(CYL10, color, new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz), r);
  }
  /** ท่อโค้ง 90° (ข้องอ) รัศมีโค้ง R รัศมีท่อ r */
  elbow(R: number, r: number, color: string | number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const key = `${R}|${r}`;
    let g = ELBOW_CACHE.get(key);
    if (!g) { g = new THREE.TorusGeometry(R, r, 10, 8, Math.PI / 2); ELBOW_CACHE.set(key, g); }
    return this.add(g, color, x, y, z, rx, ry, rz);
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
const SPH = new THREE.SphereGeometry(1, 14, 10);
const RBOX_CACHE = new Map<string, THREE.BufferGeometry>();
const ELBOW_CACHE = new Map<string, THREE.BufferGeometry>();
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
