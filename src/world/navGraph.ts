/**
 * World Map V3 Phase 4 — กราฟทางเดินสำหรับระบบนำทาง (waypoint)
 * สร้างจากข้อมูลชุดเดียวกับที่ใช้สร้างฉาก: ทางเชื่อมโซน (navigationPaths.ts) ถนนและทางเดินเดิมของแต่ละโซน
 * เส้นทางที่ได้จึงเดินตามทางเดินจริงบนเกาะ ช่วงสุดท้ายจากทางเดินถึงเป้าหมายเป็นเส้นตรง
 */
import { ROAD_PATH, TRAIL_PATHS, type V2 } from '../config/worldLayout';
import { NAV_POLYLINES } from './config/navigationPaths';
import { ZONE_DEFS, legacyZoneOf } from './config/zoneDefinitions';

interface Node { x: number; z: number; edges: { to: number; w: number }[] }

const nodes: Node[] = [];
const lineOf: number[] = [];

function addLine(pts: V2[], line: number, step = 6) {
  let prev = -1;
  let last: V2 | null = null;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    // ลดจำนวนจุด: เก็บทุก ~step เมตร และจุดปลายเสมอ
    if (last && i < pts.length - 1 && Math.hypot(p[0] - last[0], p[1] - last[1]) < step) continue;
    const id = nodes.length;
    nodes.push({ x: p[0], z: p[1], edges: [] });
    lineOf.push(line);
    if (prev >= 0) {
      const w = Math.hypot(p[0] - nodes[prev].x, p[1] - nodes[prev].z);
      nodes[prev].edges.push({ to: id, w });
      nodes[id].edges.push({ to: prev, w });
    }
    prev = id;
    last = p;
  }
}

let built = false;
function build() {
  if (built) return;
  built = true;
  let line = 0;
  for (const p of NAV_POLYLINES) addLine(p.pts, line++);
  for (const z of ZONE_DEFS) {
    const seg = ROAD_PATH.filter(([x]) => x >= z.legacyX[0] && x <= z.legacyX[1]).map(([x, zz]): V2 => [x + z.offset.x, zz + z.offset.z]);
    if (seg.length >= 2) addLine(seg, line++);
  }
  for (const t of TRAIL_PATHS) {
    const o = legacyZoneOf(t[0][0]).offset;
    addLine(t.map(([x, z]): V2 => [x + o.x, z + o.z]), line++);
  }
  // ทางแยก: เชื่อมจุดของเส้นต่างกันที่อยู่ใกล้กัน
  const J = 11;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (lineOf[i] === lineOf[j]) continue;
    const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
    if (d < J) { nodes[i].edges.push({ to: j, w: d }); nodes[j].edges.push({ to: i, w: d }); }
  }
  // ปลายเส้นที่ไม่ได้ต่อกับเส้นอื่น (เช่น ทางเดินเชื่อมโซนที่จบกลางทุ่งของโซน) ต่อกับจุดที่ใกล้ที่สุดของเส้นอื่น แบบนอกทาง
  const ends: number[] = [];
  for (let i = 0; i < nodes.length; i++) if (i === 0 || lineOf[i - 1] !== lineOf[i] || i === nodes.length - 1 || lineOf[i + 1] !== lineOf[i]) ends.push(i);
  for (const i of ends) {
    if (nodes[i].edges.some((e) => lineOf[e.to] !== lineOf[i])) continue;
    let best = -1, bd = 70;
    for (let j = 0; j < nodes.length; j++) {
      if (lineOf[j] === lineOf[i]) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
      if (d < bd) { bd = d; best = j; }
    }
    if (best >= 0) { const w = bd * 1.6; nodes[i].edges.push({ to: best, w }); nodes[best].edges.push({ to: i, w }); }
  }
}

function nearest(x: number, z: number, k: number) {
  return nodes.map((n, i) => ({ i, d: Math.hypot(n.x - x, n.z - z) })).sort((a, b) => a.d - b.d).slice(0, k);
}

/** ค่าปรับของการเดินนอกทางเดิน (ให้เส้นทางชอบเดินตามทาง) */
const OFFROAD = 1.6;

/**
 * หาเส้นทางจาก (ax, az) ไป (bx, bz) ตามทางเดินบนเกาะ
 * คืนค่าเป็นรายการจุด [x, z] เริ่มที่ผู้เล่นและจบที่เป้าหมาย
 */
export function findRoute(ax: number, az: number, bx: number, bz: number): V2[] {
  build();
  const direct = Math.hypot(bx - ax, bz - az);
  const S = nodes.length, T = S + 1;
  const dist = new Float64Array(S + 2).fill(Infinity);
  const prev = new Int32Array(S + 2).fill(-1);
  const startLinks = nearest(ax, az, 4), endLinks = new Map(nearest(bx, bz, 4).map((n) => [n.i, n.d]));
  // Dijkstra แบบ binary heap
  const heap: [number, number][] = [];
  const push = (d: number, i: number) => {
    heap.push([d, i]);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; }
  };
  const pop = () => {
    const top = heap[0], end = heap.pop()!;
    if (heap.length) {
      heap[0] = end;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top;
  };
  // เส้นตรงตรงไปเป้าหมายใช้ได้เฉพาะระยะใกล้ (ไกลกว่านี้ต้องเดินตามทาง ไม่ตัดข้ามแม่น้ำ)
  if (direct < 45) { dist[T] = direct * OFFROAD; prev[T] = S; }
  for (const s of startLinks) { dist[s.i] = s.d * OFFROAD; prev[s.i] = S; push(dist[s.i], s.i); }
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i] || d >= dist[T]) continue;
    const e = endLinks.get(i);
    if (e !== undefined && d + e * OFFROAD < dist[T]) { dist[T] = d + e * OFFROAD; prev[T] = i; }
    for (const { to, w } of nodes[i].edges) {
      const nd = d + w;
      if (nd < dist[to]) { dist[to] = nd; prev[to] = i; push(nd, to); }
    }
  }
  const out: V2[] = [[bx, bz]];
  for (let i = prev[T]; i !== S && i >= 0; i = prev[i]) out.push([nodes[i].x, nodes[i].z]);
  out.push([ax, az]);
  return out.reverse();
}

/** ความยาวเส้นทาง (เมตร) */
export const routeLength = (r: V2[]) => r.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) : 0), 0);

/** จุดบนเส้นทางที่ระยะ s (เมตร) จากจุดเริ่ม พร้อมทิศทาง */
export function sampleRoute(r: V2[], s: number): { x: number; z: number; dir: number } | null {
  for (let i = 1; i < r.length; i++) {
    const [x0, z0] = r[i - 1], [x1, z1] = r[i];
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (s <= L) { const t = L ? s / L : 0; return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, dir: Math.atan2(x1 - x0, z1 - z0) }; }
    s -= L;
  }
  return null;
}
