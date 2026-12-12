import * as THREE from 'three';
import type { StaticBuilder } from './StaticBuilder';

export const THAI_FONT = '"Kanit", "Sarabun", "Noto Sans Thai", "Leelawadee UI", "Tahoma", sans-serif';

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
  t.anisotropy = 4;
  return t;
}

/** ป้ายบนเสา 2 ต้น อ่านได้ทั้งสองด้าน */
export function createSign(sb: StaticBuilder, title: string, sub: string | undefined, x: number, y: number, z: number, ry: number, opts: { bg?: string; fg?: string; w?: number; h?: number; postH?: number } = {}) {
  const w = opts.w ?? 3.2, h = opts.h ?? 1.6, postH = opts.postH ?? 1.6;
  const cos = Math.cos(ry), sin = Math.sin(ry);
  for (const s of [-1, 1]) sb.box(0.16, postH + h, 0.16, '#6d4c41', x + cos * s * (w / 2 - 0.2), y, z - sin * s * (w / 2 - 0.2));
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(title, sub, opts.bg ?? '#1e88e5', opts.fg ?? '#ffffff'), roughness: 0.7 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [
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
  ctx.lineWidth = size * 0.12; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  if (!opts.bg) ctx.strokeText(text, cv.width / 2, cv.height / 2 + size * 0.06);
  ctx.fillText(text, cv.width / 2, cv.height / 2 + size * 0.06);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
  const sp = new THREE.Sprite(mat);
  const sc = (opts.scale ?? 1) * 0.012;
  sp.scale.set(cv.width * sc, cv.height * sc, 1);
  return sp;
}

/* ---------------------------- ต้นไม้ / หิน (Instanced) ---------------------------- */
export interface TreeSpot { x: number; y: number; z: number; s: number; type: 0 | 1 | 2; rot: number }

export function createForest(spots: TreeSpot[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'forest';
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const pineGeo = new THREE.ConeGeometry(1.4, 3.4, 7);
  pineGeo.translate(0, 3.2, 0);
  const pine2Geo = new THREE.ConeGeometry(1.05, 2.4, 7);
  pine2Geo.translate(0, 4.6, 0);
  const roundGeo = new THREE.IcosahedronGeometry(1.6, 0);
  roundGeo.translate(0, 3.0, 0);
  const bushGeo = new THREE.IcosahedronGeometry(0.9, 0);
  bushGeo.translate(0, 0.6, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7b5a3c', flatShading: true });
  const pineMat = new THREE.MeshStandardMaterial({ color: '#2f8f4e', flatShading: true });
  const roundMat = new THREE.MeshStandardMaterial({ color: '#58b947', flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: '#4aa83f', flatShading: true });

  const trees = spots.filter((s) => s.type !== 2);
  const pines = spots.filter((s) => s.type === 0);
  const rounds = spots.filter((s) => s.type === 1);
  const bushes = spots.filter((s) => s.type === 2);
  const d = new THREE.Object3D();
  const color = new THREE.Color();

  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, list: TreeSpot[], trunkScale = false, tint = false) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => {
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(0, s.rot, 0);
      if (trunkScale) d.scale.set(s.s, s.s * (s.type === 0 ? 2.2 : 2.0), s.s); else d.scale.setScalar(s.s);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      if (tint) m.setColorAt(i, color.setHSL(0.27 + ((s.x * 13.1 + s.z * 7.3) % 1 + 1) % 1 * 0.08, 0.5, 0.38 + (((s.x * 3.7) % 1 + 1) % 1) * 0.12));
    });
    m.castShadow = true;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    g.add(m);
  };
  make(trunkGeo, trunkMat, trees, true);
  make(pineGeo, pineMat, pines, false, true);
  make(pine2Geo, pineMat, pines, false, true);
  make(roundGeo, roundMat, rounds, false, true);
  make(bushGeo, bushMat, bushes, false, true);
  return g;
}

export function createRocks(spots: { x: number; y: number; z: number; s: number; rot: number }[], color = '#9aa3a0') {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, flatShading: true }), Math.max(1, spots.length));
  const d = new THREE.Object3D();
  spots.forEach((s, i) => {
    d.position.set(s.x, s.y, s.z);
    d.rotation.set(s.rot, s.rot * 2, 0);
    d.scale.set(s.s * 1.3, s.s * 0.8, s.s);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  });
  m.count = spots.length;
  m.castShadow = true; m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}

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

/** หญ้าและดอกไม้ (ตกแต่ง ไม่มี collision) */
export function createGrass(spots: { x: number; y: number; z: number; flower: boolean }[]) {
  const g = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(0.12, 0.6, 3);
  bladeGeo.translate(0, 0.3, 0);
  const flowerGeo = new THREE.IcosahedronGeometry(0.16, 0);
  flowerGeo.translate(0, 0.45, 0);
  const grass = spots.filter((s) => !s.flower), flowers = spots.filter((s) => s.flower);
  const d = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = ['#ffeb3b', '#ff80ab', '#ffffff', '#b388ff', '#ff8a65'];
  const mk = (geo: THREE.BufferGeometry, list: typeof spots, matColor: string, tint: boolean) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: matColor, flatShading: true }), list.length);
    list.forEach((s, i) => {
      d.position.set(s.x, s.y, s.z);
      d.rotation.set(0, (s.x * 7) % 6, 0);
      d.scale.setScalar(0.8 + ((s.z * 3.3) % 1 + 1) % 1 * 0.7);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      if (tint) m.setColorAt(i, col.set(palette[i % palette.length]));
    });
    m.computeBoundingSphere();
    g.add(m);
  };
  mk(bladeGeo, grass, '#4c9f3a', false);
  mk(flowerGeo, flowers, '#ffffff', true);
  return g;
}

/* ---------------------------- รั้ว ---------------------------- */
const RAIL_GEO = new THREE.BoxGeometry(1, 1, 1);
export function addFence(sb: StaticBuilder, x0: number, z0: number, x1: number, z1: number, heightAt: (x: number, z: number) => number, color = '#f5f5f5', postEvery = 2.5, h = 1.1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / postEvery));
  const ang = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    sb.box(0.15, h, 0.15, color, x, heightAt(x, z) - 0.2, z);
    if (i < n) {
      const tx = x0 + (x1 - x0) * (t + 0.5 / n), tz = z0 + (z1 - z0) * (t + 0.5 / n);
      const y = heightAt(tx, tz);
      const seg = len / n;
      sb.add(RAIL_GEO, color, tx, y + h * 0.75, tz, 0, ang, 0, 0.08, 0.1, seg);
      sb.add(RAIL_GEO, color, tx, y + h * 0.35, tz, 0, ang, 0, 0.08, 0.1, seg);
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
