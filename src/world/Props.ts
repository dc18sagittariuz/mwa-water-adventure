import * as THREE from 'three';
import { anisoLevel } from './detail';
import type { StaticBuilder } from './StaticBuilder';

/** ฟอนต์ญี่ปุ่นใช้ของเครื่องผู้เล่น (ไม่ดาวน์โหลด เพราะไฟล์ใหญ่และกินหน่วยความจำบนมือถือ) */
export const JP_FONTS = '"Hiragino Sans", "Yu Gothic UI", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP"';
export const THAI_FONT = `"Kanit", "Sarabun", "Noto Sans Thai", "Leelawadee UI", "Tahoma", ${JP_FONTS}, sans-serif`;

/* ---------------------------- ป้ายภาษาไทย ---------------------------- */
function signTexture(title: string, sub: string | undefined, bg: string, fg: string) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 244, 28);
  ctx.fill();
  ctx.lineWidth = 10; ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 64;
  ctx.font = `700 ${size}px ${THAI_FONT}`;
  while (ctx.measureText(title).width > 460 && size > 24) { size -= 4; ctx.font = `700 ${size}px ${THAI_FONT}`; }
  ctx.fillText(title, 256, sub ? 100 : 128);
  if (sub) {
    let s2 = 38;
    ctx.font = `500 ${s2}px ${THAI_FONT}`;
    while (ctx.measureText(sub).width > 460 && s2 > 18) { s2 -= 2; ctx.font = `500 ${s2}px ${THAI_FONT}`; }
    ctx.globalAlpha = 0.92;
    ctx.fillText(sub, 256, 178);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisoLevel();
  return t;
}

/** ป้ายบนเสา 2 ต้น อ่านได้ทั้งสองด้าน */
export function createSign(sb: StaticBuilder, title: string, sub: string | undefined, x: number, y: number, z: number, ry: number, opts: { bg?: string; fg?: string; w?: number; h?: number; postH?: number } = {}) {
  if (sub?.toLowerCase() === title.toLowerCase()) sub = undefined; // ภาษาอังกฤษ: ชื่อหลักกับคำแปลใต้ชื่ออาจตรงกัน
  const w = opts.w ?? 3.2, h = opts.h ?? 1.6, postH = opts.postH ?? 1.6;
  const cos = Math.cos(ry), sin = Math.sin(ry);
  for (const s of [-1, 1]) {
    const px = x + cos * s * (w / 2 - 0.2), pz = z - sin * s * (w / 2 - 0.2);
    sb.cylR(0.09, postH + h + 0.1, '#7b5a42', px, y + (postH + h + 0.1) / 2 - 0.05, pz, 0, 0, 0, 10);
    sb.sphere(0.12, '#5d4335', px, y + postH + h + 0.08, pz);
    sb.cylR(0.16, 0.25, '#9aa5ab', px, y + 0.06, pz, 0, 0, 0, 10);
  }
  // กรอบป้ายขอบมน
  sb.rbox(w + 0.16, h + 0.16, 0.1, '#f4f7fa', x, y + postH - 0.08, z, ry, 0.06);
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(title, sub, opts.bg ?? '#1e88e5', opts.fg ?? '#ffffff'), roughness: 0.7 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), [
    new THREE.MeshStandardMaterial({ color: '#ffffff' }), new THREE.MeshStandardMaterial({ color: '#ffffff' }),
    new THREE.MeshStandardMaterial({ color: '#ffffff' }), new THREE.MeshStandardMaterial({ color: '#ffffff' }),
    mat, mat,
  ]);
  board.position.set(x, y + postH + h / 2, z);
  board.rotation.y = ry;
  board.castShadow = true;
  return board;
}

/** ป้ายลอย (sprite) เช่น ชื่อ NPC, เครื่องหมาย ! ? */
export function createTextSprite(text: string, opts: { color?: string; bg?: string; size?: number; scale?: number; bold?: boolean } = {}) {
  const cv = document.createElement('canvas');
  const size = opts.size ?? 48;
  const ctx = cv.getContext('2d')!;
  ctx.font = `${opts.bold === false ? 500 : 700} ${size}px ${THAI_FONT}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  cv.width = tw + size; cv.height = Math.ceil(size * 1.6);
  ctx.font = `${opts.bold === false ? 500 : 700} ${size}px ${THAI_FONT}`;
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    ctx.beginPath(); ctx.roundRect(0, 0, cv.width, cv.height, size * 0.5); ctx.fill();
  }
  ctx.fillStyle = opts.color ?? '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // ขอบตัวอักษรเมื่อไม่มีพื้นหลัง (เครื่องหมาย ! ? บนหัว NPC): เส้นบางสีส้มเข้ม มุมมน
  // (เดิมเป็นเส้นดำโปร่งหนา 12% มุมแหลม บนตัว ! ตัวหนาจึงดูเป็นกรอบสี่เหลี่ยมดำ)
  ctx.lineWidth = size * 0.07; ctx.lineJoin = 'round'; ctx.strokeStyle = '#a66300';
  if (!opts.bg) ctx.strokeText(text, cv.width / 2, cv.height / 2 + size * 0.06);
  ctx.fillText(text, cv.width / 2, cv.height / 2 + size * 0.06);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  // ไม่เขียน depth: ส่วนโปร่งใสของป้ายจะไม่บังของโปร่งใสที่วาดทีหลัง (เป็นกรอบมืด)
  // และไม่ทำให้เส้นขอบหมึก (ToonOutlinePass) วาดกรอบสี่เหลี่ยมรอบป้ายบนหัว NPC
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, depthWrite: false, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 10;
  const sc = (opts.scale ?? 1) * 0.012;
  sp.scale.set(cv.width * sc, cv.height * sc, 1);
  return sp;
}

/* ---------------------------- ต้นไม้ / หิน / หญ้า: ดู Foliage.ts ---------------------------- */
export { createForest, createRocks, createGrass, type TreeSpot } from './Foliage';

/** กอกกและพืชน้ำริมตลิ่ง (ตกแต่ง ไม่มี collision) */
export function createReeds(spots: { x: number; y: number; z: number; s: number }[]) {
  const blade = new THREE.ConeGeometry(0.06, 1.6, 3);
  blade.translate(0, 0.8, 0);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const b = blade.clone();
    b.rotateZ((i % 2 ? 1 : -1) * (0.08 + (i * 0.05)));
    b.rotateY(i * 1.05);
    b.translate(Math.cos(i * 2.1) * 0.18, 0, Math.sin(i * 2.1) * 0.18);
    b.scale(1, 0.7 + (i % 3) * 0.2, 1);
    parts.push(b);
  }
  // รวมเป็นกอเดียว
  const flat = parts.map((p) => p.toNonIndexed().getAttribute('position').array as Float32Array);
  const pos = new Float32Array(flat.reduce((a, f) => a + f.length, 0));
  let o = 0;
  for (const f of flat) { pos.set(f, o); o += f.length; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#6d9a3c', flatShading: true, side: THREE.DoubleSide }), Math.max(1, spots.length));
  const d = new THREE.Object3D();
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    d.position.set(s.x, s.y, s.z);
    d.rotation.set(0, (s.x * 13.7) % 6.28, 0);
    d.scale.setScalar(s.s);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    m.setColorAt(i, c.set(i % 3 === 0 ? '#8fae4a' : i % 3 === 1 ? '#5f8f35' : '#7aa443'));
  });
  m.count = spots.length;
  m.computeBoundingSphere();
  return m;
}

/* ---------------------------- รั้ว ---------------------------- */
export function addFence(sb: StaticBuilder, x0: number, z0: number, x1: number, z1: number, heightAt: (x: number, z: number) => number, color = '#f5f5f5', postEvery = 2.5, h = 1.1) {
  // รั้วเสากลมหัวมน ราวเป็นท่อกลม (ดูนุ่มกว่ากล่องเหลี่ยม)
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / postEvery));
  const ang = Math.atan2(x1 - x0, z1 - z0);
  const dark = '#' + new THREE.Color(color).multiplyScalar(0.8).getHexString();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    const y = heightAt(x, z);
    sb.cylR(0.09, h + 0.2, color, x, y - 0.2 + (h + 0.2) / 2, z, 0, 0, 0, 10);
    sb.sphere(0.12, dark, x, y + h, z);
    sb.cylR(0.14, 0.18, dark, x, y + 0.02, z, 0, 0, 0, 10);
    if (i < n) {
      const tx = x0 + (x1 - x0) * (t + 0.5 / n), tz = z0 + (z1 - z0) * (t + 0.5 / n);
      const ym = heightAt(tx, tz);
      const seg = len / n;
      sb.cylR(0.045, seg, color, tx, ym + h * 0.8, tz, 0, ang + Math.PI / 2, Math.PI / 2, 10);
      sb.cylR(0.045, seg, color, tx, ym + h * 0.42, tz, 0, ang + Math.PI / 2, Math.PI / 2, 10);
    }
  }
}

/* ---------------------------- Checkpoint ---------------------------- */
export function createCheckpointPad() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.2, 24), new THREE.MeshStandardMaterial({ color: '#e3f2fd' }));
  base.receiveShadow = true;
  g.add(base);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#29b6f6', transparent: true, opacity: 0.8 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 32), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  g.add(ring);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#eeeeee' }));
  pole.position.set(1.3, 1.3, 0);
  g.add(pole);
  const flagMat = new THREE.MeshStandardMaterial({ color: '#90a4ae', side: THREE.DoubleSide });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), flagMat);
  flag.position.set(1.75, 2.3, 0);
  g.add(flag);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 1.5;
  g.add(beam);
  return { group: g, ring, flagMat, ringMat, flag, beam };
}

/* ---------------------------- ลูกศรชี้ตำแหน่ง/วัตถุส่องแสง ---------------------------- */
export function createGlowMarker(color = '#ffeb3b') {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.7, 4), new THREE.MeshBasicMaterial({ color }));
  m.rotation.x = Math.PI;
  return m;
}
