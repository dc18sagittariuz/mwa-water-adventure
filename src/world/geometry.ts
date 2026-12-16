import * as THREE from 'three';
import type { V2 } from '../config/worldLayout';

/** สร้างแถบ (ถนน แม่น้ำ) ตามเส้นทาง โดยให้ความสูงตามพื้น */
/** cols = จำนวนช่องตามแนวกว้าง (มากกว่า 1 ให้แถบโค้งตามพื้นได้ ไม่ให้พื้นที่นูนตรงกลางโผล่ทะลุ) */
export function buildRibbon(points: V2[], width: number, heightAt: (x: number, z: number) => number, yOffset: number, uvScale = 4, step = 2, cols = 1): THREE.BufferGeometry {
  // แบ่งเส้นทางย่อยให้ละเอียด
  const pts: V2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < n; j++) pts.push([ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n]);
  }
  pts.push(points[points.length - 1]);

  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next[0] - prev[0], tz = next[1] - prev[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl; tz /= tl;
    const nx = -tz, nz = tx;
    if (i > 0) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    for (let k = 0; k <= cols; k++) {
      const s = (k / cols) * 2 - 1;
      const x = p[0] + nx * s * width / 2, z = p[1] + nz * s * width / 2;
      const y = yOffset === -999 ? 0 : heightAt(x, z) + yOffset;
      pos.push(x, y, z);
      uv.push(k / cols, dist / uvScale);
    }
    if (i < pts.length - 1) {
      const r = cols + 1;
      for (let k = 0; k < cols; k++) {
        const a = i * r + k;
        idx.push(a, a + 1, a + r, a + 1, a + r + 1, a + r); // หันหน้าขึ้นด้านบน
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** จุดบนเส้นทางตามระยะทาง (ใช้กับลูกศรทิศทางน้ำ) */
export class PathSampler {
  private seg: { ax: number; az: number; bx: number; bz: number; len: number; start: number }[] = [];
  length = 0;
  constructor(points: V2[]) {
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      this.seg.push({ ax, az, bx, bz, len, start: this.length });
      this.length += len;
    }
  }
  at(d: number): { x: number; z: number; angle: number } {
    d = ((d % this.length) + this.length) % this.length;
    for (const s of this.seg) {
      if (d <= s.start + s.len) {
        const t = (d - s.start) / s.len;
        return { x: s.ax + (s.bx - s.ax) * t, z: s.az + (s.bz - s.az) * t, angle: Math.atan2(s.bx - s.ax, s.bz - s.az) };
      }
    }
    const s = this.seg[this.seg.length - 1];
    return { x: s.bx, z: s.bz, angle: Math.atan2(s.bx - s.ax, s.bz - s.az) };
  }
}
