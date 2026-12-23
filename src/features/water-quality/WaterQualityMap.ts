import { VILLAGE } from '../../config/worldLayout';
import { assetUrl } from '../../assets/GLBAssets';
import { ASSESSMENT_UI } from './WaterQualityCriteria';
import { fmtResult, unitOf, viewStation, type StationView } from './WaterQualityFormat';
import type { DataMode, ParameterId, WaterQualityDataset } from './WaterQualityTypes';

/**
 * ตัววาดแผนที่คุณภาพน้ำบน Canvas 2D (ใช้ทั้งหน้าจอเต็มและ texture บนบอร์ดในฉาก)
 * - โหมดจำลอง: ผังชุมชน Zone F จากพิกัดโลกเกม (ไม่ใช่ภูมิศาสตร์จริง)
 * - โหมดข้อมูลจริง: พิกัด WGS84 (lon/lat) ฉายแบบ Web Mercator ให้ตรงกับแผนที่ฐาน OpenStreetMap
 *   + ชั้น GeoJSON ที่ได้รับอนุญาต (ถ้ามี) ไม่วาดขอบเขตหรือตำแหน่งใดขึ้นเอง
 * - วาดใหม่เฉพาะเมื่อข้อมูล/มุมมองเปลี่ยน (ไม่วาดทุกเฟรม)
 */
export interface GeoLayer { name: string; kind: 'boundary' | 'service_area'; features: { type: string; coordinates: unknown }[] }
type Pt = { x: number; y: number };
interface Projected { v: StationView; wx: number; wy: number }
export interface Cluster { x: number; y: number; items: Projected[] }

const SIM_BOUNDS = { x0: 377, x1: 453, y0: -2, y1: 62 };
const STYLE = { paper: '#f3e7c9', ink: '#4a3423' };

/**
 * ภาพผังชุมชน Zone F แบบสีน้ำ (Nano Banana 3 วาดทับภาพมุมบนของฉากจริง)
 * ภาพครอบคลุม SIM_BOUNDS พอดี (76 × 64 m) จึงวางจุดตรวจตามพิกัดโลกเกมได้ตรงตำแหน่ง
 * ก่อนโหลดเสร็จ (หรือโหลดไม่ได้) ใช้ผังสี่เหลี่ยมแบบเดิม
 */
const VILLAGE_ART = 'assets/ui/map/wq_village_painted.webp';
let villageArt: HTMLImageElement | null = null;
let artLoading = false;
const artWaiters = new Set<() => void>();
/** เรียก cb เมื่อภาพผังพร้อม (คืนฟังก์ชันยกเลิก) — ใช้วาดแผนที่ใหม่หลังโหลดภาพ */
export function onVillageArt(cb: () => void): () => void {
  if (villageArt) return () => {};
  artWaiters.add(cb);
  if (!artLoading && typeof Image !== 'undefined') {
    artLoading = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { villageArt = img; const w = [...artWaiters]; artWaiters.clear(); w.forEach((f) => f()); };
    img.onerror = () => console.warn('[water-quality] โหลดภาพผังชุมชนไม่สำเร็จ ใช้ผังแบบเรียบแทน');
    img.src = assetUrl(VILLAGE_ART);
  }
  return () => artWaiters.delete(cb);
}

/**
 * แผนที่ฐาน OpenStreetMap (เฉพาะโหมดข้อมูลจริงบนหน้าจอ ไม่ใช้กับบอร์ดในฉาก)
 * ต้องแสดงเครดิต "© OpenStreetMap contributors" ทุกครั้งที่แสดงแผ่นแผนที่ (UI แสดงลิงก์ไว้มุมล่างขวา)
 * นโยบายการใช้งาน: https://operations.osmfoundation.org/policies/tiles/ — โหลดเฉพาะแผ่นที่เห็น แคชในหน่วยความจำ
 */
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_MAX_ZOOM = 19;
const tiles = new Map<string, HTMLImageElement | 'loading' | 'error'>();
const TILE_CACHE_MAX = 400;
/** จำนวนแผ่นสูงสุดต่อการวาดหนึ่งครั้ง เกินนี้ใช้ซูมที่หยาบลง */
const TILE_DRAW_MAX = 120;
/** แผ่นที่โหลดไม่สำเร็จ: ลองใหม่หลังเวลานี้ (ms) ไม่เกินจำนวนครั้งที่กำหนด */
const TILE_RETRY_MS = 6000;
const TILE_RETRY_MAX = 3;
const tileFails = new Map<string, number>();

/**
 * แผนที่ฐานสำรอง: ภาพ OpenStreetMap ซูม 11 รอบพื้นที่ให้บริการ เก็บไว้ในเว็บเกมเอง
 * วาดเป็นชั้นล่างสุดเสมอ แผนที่จึงไม่ว่างแม้โหลดแผ่นจาก tile.openstreetmap.org ไม่ได้
 * สร้างด้วย scripts/water-quality/build-real-basemap.py (ค่าต้องตรงกัน)
 */
const REAL_BASEMAP = { url: 'assets/ui/map/wq_real_basemap.webp', z: 11, x0: 1592, y0: 941, cols: 8, rows: 7 };
let baseImg: HTMLImageElement | 'loading' | null = null;

/** ละติจูด → พิกัด y ของ Web Mercator ในหน่วย "องศา" (ให้สเกลเท่าลองจิจูด) */
export const mercY = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;

export class WaterQualityMap {
  /** มุมมอง: พิกัดแผนที่ → px (CSS) */
  k = 1; tx = 0; ty = 0; minK = 1;
  private views: Projected[] = [];
  private clusters: Cluster[] = [];
  private bounds = { ...SIM_BOUNDS };
  private mode: DataMode = 'simulation';
  private pid: ParameterId = 'free_residual_chlorine';
  private layers: GeoLayer[] = [];
  selected: string | null = null;
  w = 0; h = 0;
  /** เรียกเมื่อแผ่นแผนที่ฐานโหลดเสร็จ (ให้ UI วาดใหม่) */
  onBasemap: (() => void) | null = null;
  constructor(readonly canvas: HTMLCanvasElement, private opts: { board?: boolean; cluster?: boolean; basemap?: boolean } = {}) {}

  setLayers(l: GeoLayer[]) { this.layers = l; }

  setData(ds: WaterQualityDataset | null, mode: DataMode, pid: ParameterId, day: string | 'latest', filter: (sv: StationView) => boolean = () => true) {
    this.mode = mode; this.pid = pid;
    const list: Projected[] = [];
    for (const st of ds?.stations ?? []) {
      const v = viewStation(st, mode, pid, day);
      if (!filter(v)) continue;
      const p = this.project(st);
      if (p) list.push({ v, wx: p.x, wy: p.y });
    }
    this.views = list;
    if (mode === 'real') {
      const xs = list.map((p) => p.wx), ys = list.map((p) => p.wy);
      for (const l of this.layers) for (const f of l.features) eachCoord(f.coordinates, (lon, lat) => { xs.push(lon); ys.push(-mercY(lat)); });
      this.bounds = xs.length ? pad({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }, 0.08) : { x0: 100, x1: 101, y0: -14, y1: -13 };
    } else this.bounds = { ...SIM_BOUNDS };
  }

  /** พิกัดของจุดในระนาบแผนที่ (จำลอง = x/z ของโลกเกม, จริง = lon / -mercY(lat)) */
  private project(st: StationView['station']): Pt | null {
    if (this.mode === 'simulation') return st.game ? { x: st.game.x, y: st.game.z } : null;
    if (st.latitude === null || st.longitude === null) return null;
    return { x: st.longitude, y: -mercY(st.latitude) };
  }

  resize(w: number, h: number, dpr = 1) {
    this.w = w; this.h = h;
    this.canvas.width = Math.max(1, Math.round(w * dpr)); this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.dpr = dpr;
  }
  private dpr = 1;

  fit() {
    const b = this.bounds, sx = this.sx();
    const bw = Math.max(1e-6, (b.x1 - b.x0) * sx), bh = Math.max(1e-6, b.y1 - b.y0);
    const k = Math.min(this.w / bw, this.h / bh) * 0.96;
    this.minK = k; this.k = k;
    this.tx = this.w / 2 - ((b.x0 + b.x1) / 2) * k; this.ty = this.h / 2 - ((b.y0 + b.y1) / 2) * k;
  }
  /** สเกลแกน x (Web Mercator ใช้สเกลเท่ากันทั้งสองแกนอยู่แล้ว) */
  private sx() { return 1; }
  toScreen(x: number, y: number): Pt {
    const cx = (this.bounds.x0 + this.bounds.x1) / 2;
    return { x: (cx + (x - cx) * this.sx()) * this.k + this.tx, y: y * this.k + this.ty };
  }
  zoomAt(f: number, px: number, py: number) {
    const nk = Math.min(Math.max(this.k * f, this.minK * 0.8), this.minK * 12);
    this.tx = px - (px - this.tx) * (nk / this.k); this.ty = py - (py - this.ty) * (nk / this.k); this.k = nk;
  }
  pan(dx: number, dy: number) { this.tx += dx; this.ty += dy; }

  hit(px: number, py: number): Cluster | null {
    let best: Cluster | null = null, bd = 26;
    for (const c of this.clusters) { const d = Math.hypot(c.x - px, c.y - py + 14); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /** จุดที่แสดงอยู่ (หลังกรอง) */
  get stations() { return this.views.map((p) => p.v); }
  focus(stationId: string) {
    const p = this.views.find((q) => q.v.station.stationId === stationId);
    if (!p) return;
    if (this.k < this.minK * 2.5) { const s0 = this.toScreen(p.wx, p.wy); this.zoomAt((this.minK * 2.5) / this.k, s0.x, s0.y); }
    const s = this.toScreen(p.wx, p.wy);
    this.pan(this.w / 2 - s.x, this.h / 2 - s.y);
  }

  draw() {
    const g = this.canvas.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    if (this.mode === 'simulation') this.drawVillage(g); else this.drawGeo(g);
    this.drawMarkers(g);
  }

  /* -------------------- ฐานแผนที่ -------------------- */
  private rect(g: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, fill: string, stroke = '#00000022', r = 3) {
    const a = this.toScreen(x - w / 2, z - d / 2), b = this.toScreen(x + w / 2, z + d / 2);
    g.fillStyle = fill; g.strokeStyle = stroke; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(a.x, a.y, b.x - a.x, b.y - a.y, Math.min(r * this.k * 0.2, 10)); g.fill(); g.stroke();
  }
  private label(g: CanvasRenderingContext2D, text: string, x: number, z: number, size = 13, color = STYLE.ink) {
    const p = this.toScreen(x, z);
    g.font = `600 ${size}px "Kanit", "Noto Sans Thai", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3.5; g.strokeStyle = color === '#ffffff' ? 'rgba(40,50,60,.85)' : 'rgba(255,250,235,.9)'; g.strokeText(text, p.x, p.y);
    g.fillStyle = color; g.fillText(text, p.x, p.y);
  }
  private drawVillage(g: CanvasRenderingContext2D) {
    g.fillStyle = this.opts.board ? '#eadbb4' : STYLE.paper;
    g.fillRect(0, 0, this.w, this.h);
    const b = SIM_BOUNDS;
    if (villageArt) {
      const a = this.toScreen(b.x0, b.y0), c = this.toScreen(b.x1, b.y1);
      // ขอบกระดาษนุ่ม ๆ รอบภาพ แล้ววางภาพสีน้ำตรงกรอบพิกัดโลกเกม
      g.save();
      g.shadowColor = 'rgba(74,52,35,.28)'; g.shadowBlur = 12; g.shadowOffsetY = 3;
      g.beginPath(); g.roundRect(a.x, a.y, c.x - a.x, c.y - a.y, Math.min(12, this.k * 0.6)); g.clip();
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(villageArt, a.x, a.y, c.x - a.x, c.y - a.y);
      g.restore();
      g.strokeStyle = 'rgba(122,90,58,.55)'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(a.x, a.y, c.x - a.x, c.y - a.y, Math.min(12, this.k * 0.6)); g.stroke();
      this.villageLabels(g);
      return;
    }
    this.rect(g, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.x1 - b.x0, b.y1 - b.y0, '#cfe3a5', '#9fb879', 6);
    // ถนนสายหลักและทางเท้า
    this.rect(g, 415, 32.2, 76, 8.4, '#8f9aa3', '#6f7a83', 0);
    g.setLineDash([6, 6]); g.strokeStyle = '#f5f5f5'; g.lineWidth = 2;
    const l0 = this.toScreen(378, 32.2), l1 = this.toScreen(452, 32.2);
    g.beginPath(); g.moveTo(l0.x, l0.y); g.lineTo(l1.x, l1.y); g.stroke(); g.setLineDash([]);
    this.rect(g, 414, 26.8, 68, 2.4, '#e0e4e6'); this.rect(g, 414, 37.6, 68, 2.4, '#e0e4e6');
    const sq = VILLAGE.square;
    this.rect(g, sq.x, 22.6, 22, 11, '#efe2cf', '#c9b79f');
    this.rect(g, VILLAGE.park.x, 49, 13, 15, '#a5d38a', '#7cb35e');
    this.rect(g, VILLAGE.school.x, VILLAGE.school.z, 14, 9, '#ffe0b2', '#e0a060');
    this.rect(g, VILLAGE.hospital.x, VILLAGE.hospital.z, 14, 10, '#e3f2fd', '#64b5f6');
    for (const [x, z] of VILLAGE.homes) this.rect(g, x, z, 8, 7, '#f7e9d7', '#c49a6c');
    // บอร์ดแผนที่กลางลาน
    this.rect(g, 414.6, 21.4, 4.0, 0.8, '#8d5a34', '#5d3a1f', 1);
    this.villageLabels(g);
  }
  private villageLabels(g: CanvasRenderingContext2D) {
    const sq = VILLAGE.square;
    const fs = Math.max(10, Math.min(15, this.k * 0.9));
    this.label(g, 'ลานชุมชน', sq.x, 25.4, fs);
    this.label(g, 'โรงเรียน', VILLAGE.school.x, VILLAGE.school.z, fs);
    this.label(g, 'โรงพยาบาล', VILLAGE.hospital.x, VILLAGE.hospital.z - 2, fs);
    this.label(g, 'สวนสาธารณะ', VILLAGE.park.x, 51, fs);
    this.label(g, 'บ้านป้าสมศรี', 396, 10, fs * 0.9);
    this.label(g, 'บ้านป้าฝน', 405, 50, fs * 0.9);
    this.label(g, 'บ้านป้าน้อย', 446, 10, fs * 0.9);
    this.label(g, 'ถนนสายหลัก', 386, 32.2, fs * 0.8, '#ffffff');
  }
  private drawGeo(g: CanvasRenderingContext2D) {
    g.fillStyle = '#e8eef1'; g.fillRect(0, 0, this.w, this.h);
    if (this.opts.basemap && !this.opts.board) this.drawTiles(g);
    for (const l of this.layers) {
      g.strokeStyle = l.kind === 'service_area' ? '#1565c0' : '#78909c';
      g.fillStyle = l.kind === 'service_area' ? 'rgba(21,101,192,.08)' : 'rgba(255,255,255,.4)';
      g.lineWidth = l.kind === 'service_area' ? 2 : 1;
      for (const f of l.features) {
        g.beginPath();
        eachRing(f, (ring) => ring.forEach(([lon, lat], i) => { const p = this.toScreen(lon, -mercY(lat)); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }));
        g.fill('evenodd'); g.stroke();
      }
    }
  }

  /** วาดแผ่นแผนที่ OSM ที่อยู่ในจอ (แผ่นที่ยังไม่โหลดใช้แผ่นซูมต่ำกว่าที่มีอยู่แทนชั่วคราว) */
  private drawTiles(g: CanvasRenderingContext2D) {
    if (typeof Image === 'undefined' || this.k <= 0) return;
    this.drawBase(g);
    let z = Math.max(0, Math.min(OSM_MAX_ZOOM, Math.round(Math.log2((this.k * this.dpr * 360) / 256))));
    // จอใหญ่มาก: ลดซูมจนจำนวนแผ่นไม่เกินเพดาน (เดิมเลิกวาดทั้งหมด ทำให้พื้นหลังว่าง)
    while (z > 0 && (this.w / this.k / 360 * 2 ** z + 2) * (this.h / this.k / 360 * 2 ** z + 2) > TILE_DRAW_MAX) z--;
    const n = 2 ** z;
    const lonAt = (px: number) => (px - this.tx) / this.k;
    const mAt = (py: number) => -(py - this.ty) / this.k;
    const tileX = (lon: number) => Math.floor(((lon + 180) / 360) * n);
    const tileY = (m: number) => Math.floor(((180 - m) / 360) * n);
    const x0 = Math.max(0, tileX(lonAt(0))), x1 = Math.min(n - 1, tileX(lonAt(this.w)));
    const y0 = Math.max(0, tileY(mAt(0))), y1 = Math.min(n - 1, tileY(mAt(this.h)));
    g.save();
    g.imageSmoothingEnabled = true;
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      const lonL = (tx / n) * 360 - 180, lonR = ((tx + 1) / n) * 360 - 180;
      const mT = 180 - (ty / n) * 360, mB = 180 - ((ty + 1) / n) * 360;
      const a = this.toScreen(lonL, -mT), b = this.toScreen(lonR, -mB);
      const img = this.tile(z, tx, ty);
      if (img) { g.drawImage(img, a.x, a.y, b.x - a.x + 0.5, b.y - a.y + 0.5); continue; }
      // ใช้แผ่นของซูมที่ต่ำกว่า (ถ้าโหลดไว้แล้ว) ระหว่างรอ
      for (let up = 1; up <= 4 && z - up >= 0; up++) {
        const pz = z - up, f = 2 ** up, px = Math.floor(tx / f), py = Math.floor(ty / f);
        const p = tiles.get(`${pz}/${px}/${py}`);
        if (p instanceof HTMLImageElement) {
          const s = 256 / f;
          g.drawImage(p, (tx - px * f) * s, (ty - py * f) * s, s, s, a.x, a.y, b.x - a.x + 0.5, b.y - a.y + 0.5);
          break;
        }
      }
    }
    g.restore();
  }
  private drawBase(g: CanvasRenderingContext2D) {
    const B = REAL_BASEMAP;
    if (!baseImg) {
      baseImg = 'loading';
      const img = new Image();
      img.onload = () => { baseImg = img; this.onBasemap?.(); };
      img.onerror = () => { baseImg = null; console.warn('[water-quality] โหลดแผนที่ฐานสำรองไม่สำเร็จ'); };
      img.src = assetUrl(B.url);
    }
    if (!(baseImg instanceof HTMLImageElement)) return;
    const d = 360 / 2 ** B.z;
    const a = this.toScreen(B.x0 * d - 180, B.y0 * d - 180), b = this.toScreen((B.x0 + B.cols) * d - 180, (B.y0 + B.rows) * d - 180);
    g.drawImage(baseImg, a.x, a.y, b.x - a.x, b.y - a.y);
  }
  private tile(z: number, x: number, y: number): HTMLImageElement | null {
    const key = `${z}/${x}/${y}`;
    const t = tiles.get(key);
    if (t instanceof HTMLImageElement) return t;
    if (t) return null;
    if (tiles.size >= TILE_CACHE_MAX) { const first = tiles.keys().next().value; if (first !== undefined) tiles.delete(first); }
    tiles.set(key, 'loading');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { tiles.set(key, img); tileFails.delete(key); this.onBasemap?.(); };
    img.onerror = () => {
      tiles.set(key, 'error');
      const fails = (tileFails.get(key) ?? 0) + 1;
      tileFails.set(key, fails);
      if (fails === 1) console.warn('[water-quality] โหลดแผ่นแผนที่ไม่สำเร็จ', key);
      if (fails <= TILE_RETRY_MAX) setTimeout(() => { if (tiles.get(key) === 'error') { tiles.delete(key); this.onBasemap?.(); } }, TILE_RETRY_MS * fails);
    };
    img.src = OSM_TILE_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
    return null;
  }

  /* -------------------- จุดตรวจ (รูปหยดน้ำ) + จัดกลุ่ม -------------------- */
  private drawMarkers(g: CanvasRenderingContext2D) {
    const cell = this.opts.cluster === false ? 0 : 46;
    const clusters: Cluster[] = [];
    for (const p of this.views) {
      const s = this.toScreen(p.wx, p.wy);
      const c = cell ? clusters.find((q) => Math.abs(q.x - s.x) < cell && Math.abs(q.y - s.y) < cell) : undefined;
      if (c) { c.items.push(p); c.x = (c.x * (c.items.length - 1) + s.x) / c.items.length; c.y = (c.y * (c.items.length - 1) + s.y) / c.items.length; }
      else clusters.push({ x: s.x, y: s.y, items: [p] });
    }
    this.clusters = clusters;
    const scale = this.opts.board ? 1.25 : 1;
    for (const c of clusters) {
      if (c.items.length > 1) { this.drawCluster(g, c, scale); continue; }
      const v = c.items[0].v;
      const ui = ASSESSMENT_UI[v.assessment];
      drop(g, c.x, c.y, 15 * scale, ui.color, this.selected === v.station.stationId);
      g.fillStyle = '#fff'; g.font = `700 ${12 * scale}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ui.icon, c.x, c.y - 14 * scale);
      // ค่าของพารามิเตอร์ที่เลือก (ตามข้อมูล ไม่ปัดเอง)
      const txt = `${fmtResult(v.result)}${v.result?.testStatus === 'completed' && v.result.value !== null && unitOf(v.result, this.pid) ? ` ${unitOf(v.result, this.pid)}` : ''}`;
      g.font = `600 ${12.5 * scale}px "Kanit", "Noto Sans Thai", sans-serif`;
      const w = g.measureText(txt).width + 12;
      g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = ui.color; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(c.x - w / 2, c.y + 4, w, 19 * scale, 9); g.fill(); g.stroke();
      g.fillStyle = '#1b2a36'; g.fillText(txt, c.x, c.y + 4 + 9.5 * scale);
    }
  }
  private drawCluster(g: CanvasRenderingContext2D, c: Cluster, scale: number) {
    const r = 17 * scale;
    g.fillStyle = '#1565c0'; g.strokeStyle = '#fff'; g.lineWidth = 3;
    g.beginPath(); g.arc(c.x, c.y - 10, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = `700 ${13 * scale}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(c.items.length), c.x, c.y - 10);
  }
}

function drop(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, sel: boolean) {
  g.save();
  g.translate(x, y - r * 0.9);
  g.beginPath();
  g.moveTo(0, r * 0.95);
  g.bezierCurveTo(r * 0.9, 0, r * 0.75, -r * 0.85, 0, -r * 0.95);
  g.bezierCurveTo(-r * 0.75, -r * 0.85, -r * 0.9, 0, 0, r * 0.95);
  g.closePath();
  g.fillStyle = color; g.fill();
  g.lineWidth = sel ? 4 : 2; g.strokeStyle = sel ? '#ffd54f' : '#ffffff'; g.stroke();
  g.restore();
}

function pad(b: { x0: number; x1: number; y0: number; y1: number }, f: number) {
  const dx = Math.max(0.01, (b.x1 - b.x0) * f), dy = Math.max(0.01, (b.y1 - b.y0) * f);
  return { x0: b.x0 - dx, x1: b.x1 + dx, y0: b.y0 - dy, y1: b.y1 + dy };
}
function eachCoord(c: unknown, f: (lon: number, lat: number) => void) {
  if (Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number') { f(c[0], c[1]); return; }
  if (Array.isArray(c)) for (const x of c) eachCoord(x, f);
}
function eachRing(feat: { type: string; coordinates: unknown }, f: (ring: [number, number][]) => void) {
  const c = feat.coordinates as unknown;
  if (feat.type === 'Polygon') (c as [number, number][][]).forEach(f);
  else if (feat.type === 'MultiPolygon') (c as [number, number][][][]).forEach((p) => p.forEach(f));
  else if (feat.type === 'LineString') f(c as [number, number][]);
  else if (feat.type === 'MultiLineString') (c as [number, number][][]).forEach(f);
}

/** แปลง GeoJSON FeatureCollection (EPSG:4326) เป็นชั้นแผนที่ — ไม่แก้ไขพิกัด */
export function geoLayerFrom(name: string, kind: GeoLayer['kind'], json: unknown): GeoLayer | null {
  const j = json as { type?: string; features?: { geometry?: { type?: string; coordinates?: unknown } }[] };
  if (!j || j.type !== 'FeatureCollection' || !Array.isArray(j.features)) return null;
  const features = j.features.map((f) => f.geometry).filter((g): g is { type: string; coordinates: unknown } => !!g && typeof g.type === 'string' && Array.isArray(g.coordinates));
  return features.length ? { name, kind, features } : null;
}
