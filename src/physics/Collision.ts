/**
 * ระบบ Collision แบบเบา (ไม่ต้องโหลด physics engine ขนาดใหญ่)
 * - กล่อง AABB และทรงกระบอกสำหรับอาคาร ต้นไม้ เครื่องจักร
 * - ฟังก์ชันความสูงพื้น (terrain) สำหรับ ground detection
 * - พื้นที่กั้น (เช่น แม่น้ำ) เพื่อไม่ให้ผู้เล่นเดินลงน้ำ
 * - spatial hash เพื่อลดจำนวนการตรวจสอบ
 */
export interface BoxCollider {
  kind: 'box';
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  enabled: boolean;
  id?: string;
}
export interface CylCollider {
  kind: 'cyl';
  x: number; z: number; r: number; minY: number; maxY: number;
  enabled: boolean;
  id?: string;
}
export type Collider = BoxCollider | CylCollider;
export type Blocker = (x: number, z: number) => boolean;
/** พื้นผิวที่ยืนได้ซึ่งไม่ใช่กล่อง AABB (เช่น สะพานแนวเฉียง) คืนค่าความสูง หรือ null ถ้าไม่ได้อยู่บนพื้นผิว */
export type Surface = (x: number, z: number) => number | null;

const CELL = 8;

export class CollisionWorld {
  private cells = new Map<number, Collider[]>();
  private blockers: Blocker[] = [];
  private surfaces: Surface[] = [];
  stepHeight = 0.5;
  count = 0;

  constructor(public terrainHeight: (x: number, z: number) => number) {}

  private key(cx: number, cz: number) { return (cx + 1000) * 4096 + (cz + 1000); }

  private insert(c: Collider, minX: number, minZ: number, maxX: number, maxZ: number) {
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = this.key(x, z);
      const l = this.cells.get(k);
      if (l) l.push(c); else this.cells.set(k, [c]);
    }
    this.count++;
  }

  addBox(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, id?: string): BoxCollider {
    const c: BoxCollider = { kind: 'box', minX, minY, minZ, maxX, maxY, maxZ, enabled: true, id };
    this.insert(c, minX, minZ, maxX, maxZ);
    return c;
  }
  /** กล่องจากจุดศูนย์กลางและขนาด */
  addBoxCentered(x: number, y: number, z: number, w: number, h: number, d: number, id?: string) {
    return this.addBox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, id);
  }
  addCyl(x: number, z: number, r: number, minY: number, maxY: number, id?: string): CylCollider {
    const c: CylCollider = { kind: 'cyl', x, z, r, minY, maxY, enabled: true, id };
    this.insert(c, x - r, z - r, x + r, z + r);
    return c;
  }
  addBlocker(b: Blocker) { this.blockers.push(b); }
  addSurface(s: Surface) { this.surfaces.push(s); }

  query(x: number, z: number, r: number): Collider[] {
    const out = new Set<Collider>();
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const l = this.cells.get(this.key(cx, cz));
      if (l) for (const c of l) if (c.enabled) out.add(c);
    }
    return [...out];
  }

  private overlapXZ(c: Collider, x: number, z: number, r: number) {
    if (c.kind === 'box') {
      const nx = Math.max(c.minX, Math.min(x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nx, dz = z - nz;
      return dx * dx + dz * dz < r * r;
    }
    const dx = x - c.x, dz = z - c.z, rr = c.r + r;
    return dx * dx + dz * dz < rr * rr;
  }

  /** ความสูงพื้นที่ยืนได้ ณ ตำแหน่งนี้ (รวมพื้นผิวด้านบนของกล่องที่ก้าวขึ้นได้) */
  groundHeight(x: number, z: number, feetY: number, r = 0.3) {
    let g = this.terrainHeight(x, z);
    for (const s of this.surfaces) { const y = s(x, z); if (y !== null && y > g && y <= feetY + this.stepHeight + 0.5) g = y; }
    for (const c of this.query(x, z, r)) {
      if (!this.overlapXZ(c, x, z, r)) continue;
      if (c.maxY <= feetY + this.stepHeight && c.maxY > g) g = c.maxY;
    }
    return g;
  }

  /** ตรวจว่าตัวละคร (ทรงกระบอก) ชนสิ่งกีดขวางหรือไม่ */
  collides(x: number, z: number, feetY: number, height: number, r: number) {
    for (const b of this.blockers) if (b(x, z)) return true;
    for (const c of this.query(x, z, r)) {
      if (c.maxY <= feetY + this.stepHeight) continue; // ก้าวขึ้นได้
      if (c.minY >= feetY + height) continue; // อยู่เหนือหัว
      if (this.overlapXZ(c, x, z, r)) return true;
    }
    return false;
  }

  /** ยิงรังสีสำหรับกล้อง คืนค่าสัดส่วนระยะ (0..1) ที่ชนครั้งแรก */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT = 1): number {
    let best = maxT;
    const ex = ox + dx * maxT, ez = oz + dz * maxT;
    const cx = (ox + ex) / 2, cz = (oz + ez) / 2;
    const r = Math.hypot(ex - ox, ez - oz) / 2 + 1;
    for (const c of this.query(cx, cz, r)) {
      let t: number | null = null;
      if (c.kind === 'box') t = rayBox(ox, oy, oz, dx, dy, dz, c);
      else t = rayBox(ox, oy, oz, dx, dy, dz, { minX: c.x - c.r * 0.8, maxX: c.x + c.r * 0.8, minY: c.minY, maxY: c.maxY, minZ: c.z - c.r * 0.8, maxZ: c.z + c.r * 0.8 });
      if (t !== null && t < best) best = t;
    }
    // ไม่ให้กล้องลงไปใต้พื้น
    for (let i = 1; i <= 8; i++) {
      const t = (i / 8) * best;
      const px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
      if (py < this.terrainHeight(px, pz) + 0.3) { best = Math.max(0, t - best / 8); break; }
    }
    return best;
  }
}

function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  b: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }): number | null {
  let tmin = 0, tmax = Infinity;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  const mn = [b.minX, b.minY, b.minZ], mx = [b.maxX, b.maxY, b.maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      if (o[i] < mn[i] || o[i] > mx[i]) return null;
    } else {
      let t1 = (mn[i] - o[i]) / d[i], t2 = (mx[i] - o[i]) / d[i];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}
