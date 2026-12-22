import * as THREE from 'three';
import { anisoLevel } from '../../world/detail';
import { assetUrl, loadGLB } from '../../assets/GLBAssets';
import { THAI_FONT } from '../../world/Props';
import { terrainHeight } from '../../world/Terrain';
import type { ZoneContext } from '../../zones/ZoneContext';
import { BOARD_CONFIG as B } from './WaterQualityConfig';
import { WaterQualityMap, onVillageArt } from './WaterQualityMap';
import type { WaterQualityService } from './WaterQualityService';

/**
 * บอร์ดแผนที่คุณภาพน้ำ กลางลานชุมชน Zone F (โมเดล Meshy "Water Quality Notice Board" ของผู้ใช้)
 *
 * โมเดล (ลดรูปจาก 630k สามเหลี่ยม 37 MB ด้วย gltf-transform: weld → simplify (meshopt) → texture WebP):
 *   water_quality_map_board.glb       31.5k สามเหลี่ยม texture 1024 (PBR: baseColor + normal + metallicRoughness + emissive)
 *   water_quality_map_board_lod1.glb  7.6k สามเหลี่ยม texture 512 (ระยะไกล และกราฟิก Low)
 *   emissive = หน้ากากคริสตัลสีฟ้าที่ตัดจาก baseColor (คริสตัลเรืองแสง)
 * ข้อมูลไม่ได้ฝังในโมเดล: แผ่นแสดงผลเป็น PlaneGeometry แยก วางทับผิวกระดาษของบอร์ด (เลื่อนออกมากัน z-fighting)
 * texture เป็น CanvasTexture ตัวเดียว วาดใหม่เมื่อข้อมูลเปลี่ยนเท่านั้น (ไม่วาดทุกเฟรม ไม่ต้องโหลด GLB ใหม่)
 * ถ้าโหลดโมเดลไม่ได้ ใช้บอร์ดสำรองและแสดงป้าย "Missing Premium Asset"
 */
export function buildWaterQualityBoard(ctx: ZoneContext, service: WaterQualityService, onInteract: () => void) {
  const { scene, col, inter } = ctx;
  const box = B.model.box;
  const gy = terrainHeight(B.position.x, B.position.z);
  const s = B.width / (box.maxX - box.minX);
  const cx = (box.minX + box.maxX) / 2, cz = (box.minZ + box.maxZ) / 2;

  const root = new THREE.Group();
  root.name = 'wq_map_board';
  root.position.set(B.position.x, gy, B.position.z);
  root.rotation.y = B.rotationY;
  scene.add(root);
  /** กลุ่มที่ใช้หน่วยของไฟล์โมเดล */
  const local = new THREE.Group();
  local.scale.setScalar(s);
  local.position.set(-cx * s, -box.minY * s, -cz * s);
  root.add(local);

  /* ---------- collider แยก: เสา 2 ต้น + ตัวบอร์ด ---------- */
  const toWorld = (mx: number, mz: number) => {
    const lx = (mx - cx) * s, lz = (mz - cz) * s, c = Math.cos(B.rotationY), sn = Math.sin(B.rotationY);
    return [B.position.x + lx * c + lz * sn, B.position.z - lx * sn + lz * c] as const;
  };
  const addBox = (mx0: number, mx1: number, mz0: number, mz1: number, y0: number, y1: number) => {
    const a = toWorld(mx0, mz0), b = toWorld(mx1, mz1);
    col.addBox(Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1]));
  };
  const top = gy + (box.maxY - box.minY) * s;
  const [L0, L1] = B.legX;
  addBox(L0, L1, -0.15, 0.15, -1, top);
  addBox(-L1, -L0, -0.15, 0.15, -1, top);
  addBox(L1, -L1, -0.13, 0.13, gy + (B.boardBottomY - box.minY) * s, top);

  /* ---------- โมเดล (LOD 2 ระดับ, PBR, เงา) ---------- */
  const glow: THREE.MeshStandardMaterial[] = [];
  const prep = (src: THREE.Object3D) => {
    const o = src.clone(true);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      // ไฟล์ Meshy ตั้ง metallic = 1 ทำให้มืด: คงค่าความด้านจาก texture แต่ลดความเป็นโลหะ
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.metalness = 0.15;
      if (mat.emissiveMap) { mat.emissive.set('#7fe6ff'); mat.emissiveIntensity = 1; glow.push(mat); }
      m.material = mat;
    });
    return o;
  };
  const lod = new THREE.LOD();
  local.add(lod);
  const low = ctx.quality === 'low';
  void (async () => {
    try {
      const l1 = await loadGLB(B.model.lod1);
      if (!low) { try { lod.addLevel(prep((await loadGLB(B.model.lod0)).scene), 0); } catch { /* ใช้ LOD1 */ } }
      lod.addLevel(prep(l1.scene), low ? 0 : B.lodDistance);
    } catch (e) {
      console.warn('[water-quality] Missing Premium Asset: โหลดโมเดลบอร์ดไม่สำเร็จ ใช้บอร์ดสำรอง', e);
      local.add(fallbackBoard());
    }
  })();

  /* ---------- แผ่นแสดงผล (CanvasTexture ตัวเดียว ใช้ซ้ำ) ---------- */
  const D = B.display;
  const PW = D.x1 - D.x0, PH = D.y1 - D.y0;
  const canvas = document.createElement('canvas');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22 }));
  screen.position.set((D.x0 + D.x1) / 2, (D.y0 + D.y1) / 2, D.z + D.offset);
  screen.receiveShadow = true;
  local.add(screen);
  const cw = D.canvasWidth, ch = Math.round(cw * PH / PW);
  const map = new WaterQualityMap(document.createElement('canvas'), { board: true, cluster: false });
  const pr = low ? 1 : D.pixelRatio;
  map.resize(cw - 40, ch - 96, 1);
  let image: HTMLImageElement | null = null;
  if (D.source === 'image' && D.boardImage) {
    const img = new Image();
    img.onload = () => { image = img; redraw(); };
    img.onerror = () => console.warn('[water-quality] โหลดภาพบนบอร์ดไม่สำเร็จ', D.boardImage);
    img.src = assetUrl(D.boardImage);
  }
  function redraw() {
    canvas.width = Math.round(cw * pr); canvas.height = Math.round(ch * pr);
    const g = canvas.getContext('2d')!;
    g.setTransform(canvas.width / cw, 0, 0, canvas.height / ch, 0, 0);
    if (image) drawImageBoard(g, image); else drawSimulationBoard(g);
    tex.needsUpdate = true;
  }
  /** ภาพแผนที่เต็มบอร์ด ป้ายกำกับวางทับมุมล่าง 2 มุม (นอกพื้นที่จุดตรวจ) */
  function drawImageBoard(g: CanvasRenderingContext2D, img: HTMLImageElement) {
    // cover: เต็มพื้นที่ คงสัดส่วน (ภาพทำมาพอดีสัดส่วนบอร์ด จึงแทบไม่ถูกตัด)
    const k = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    g.strokeStyle = '#a67c4e'; g.lineWidth = 8; g.strokeRect(4, 4, cw - 8, ch - 8);
    const pill = (text: string, y: number, size: number, weight: number, bg: string, fg: string, right: boolean, mx: number) => {
      g.font = `${weight} ${size}px ${THAI_FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
      const pw = g.measureText(text).width + size * 1.1, ph = size * 1.6;
      const x = right ? cw - mx - pw : mx;
      g.fillStyle = bg; g.beginPath(); g.roundRect(x, y - ph / 2, pw, ph, ph / 2); g.fill();
      g.fillStyle = fg; g.fillText(text, x + pw / 2, y + size * 0.04);
    };
    // แถวล่างเว้นขอบมากกว่าเพื่อหลบหมุดทองที่มุมบอร์ด
    const [osm, mwa] = D.imageCredit.split(' • ');
    pill(D.imageTag, ch - 66, 18, 700, '#1565c0', '#fff', false, 20);
    pill(osm, ch - 34, 14, 500, 'rgba(255,250,235,.9)', '#4a3423', false, 40);
    pill(`${D.imageNote} • กด E`, ch - 66, 18, 700, 'rgba(255,250,235,.95)', '#4a3423', true, 20);
    pill(mwa, ch - 34, 14, 500, 'rgba(255,250,235,.9)', '#4a3423', true, 40);
  }
  function drawSimulationBoard(g: CanvasRenderingContext2D) {
    const grad = g.createRadialGradient(cw / 2, ch / 2, ch * 0.2, cw / 2, ch / 2, cw * 0.62);
    grad.addColorStop(0, '#f3e6c4'); grad.addColorStop(1, '#dcc493');
    g.fillStyle = grad; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = '#a67c4e'; g.lineWidth = 5; g.strokeRect(10, 10, cw - 20, ch - 20);
    const st = service.state('simulation');
    map.setData(st.dataset, 'simulation', 'free_residual_chlorine', 'latest');
    map.fit();
    map.draw();
    g.drawImage(map.canvas, 20, 20);
    // แถบสถานะด้านล่าง: ระบุชัดว่าเป็นข้อมูลจำลอง
    g.font = `700 30px ${THAI_FONT}`; g.textBaseline = 'middle';
    const tag = 'ข้อมูลจำลองในเกม';
    const tw = g.measureText(tag).width + 36;
    g.fillStyle = '#ef6c00';
    g.beginPath(); g.roundRect(24, ch - 66, tw, 44, 22); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(tag, 24 + tw / 2, ch - 43);
    g.fillStyle = '#4a3423'; g.textAlign = 'right'; g.font = `600 26px ${THAI_FONT}`;
    g.fillText('คลอรีนอิสระคงเหลือ • กด E หรือแตะเพื่อดูแบบเต็มจอ', cw - 28, ch - 43);
  }
  redraw();
  service.onChange((st) => { if (st.mode === 'simulation') redraw(); });
  void service.load('simulation');
  document.fonts?.ready.then(redraw).catch(() => undefined);
  onVillageArt(redraw);

  /* ---------- ป้ายชื่อ "แผนที่คุณภาพน้ำ" (ตัวอักษรจริง ทับตัวอักษรที่ Meshy สร้างไว้ในภาพ) ---------- */
  const P = B.plaque;
  const plW = P.x1 - P.x0, plH = P.y1 - P.y0;
  const plCanvas = document.createElement('canvas');
  plCanvas.width = 1024; plCanvas.height = Math.round(1024 * plH / plW);
  const plTex = new THREE.CanvasTexture(plCanvas);
  plTex.colorSpace = THREE.SRGBColorSpace; plTex.anisotropy = anisoLevel();
  const drawPlaque = () => { plaqueCanvas(plCanvas, P.title); plTex.needsUpdate = true; };
  drawPlaque();
  document.fonts?.load(`700 64px ${THAI_FONT}`, P.title).then(drawPlaque).catch(() => undefined);
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(plW, plH), new THREE.MeshStandardMaterial({ map: plTex, roughness: 0.5, emissive: '#ffffff', emissiveMap: plTex, emissiveIntensity: 0.25 }));
  plaque.position.set(0, (P.y0 + P.y1) / 2, P.z + 0.003);
  local.add(plaque);

  /* ---------- แสงเรืองของคริสตัล + ไฮไลต์เมื่อเข้าใกล้ ---------- */
  const haloMat = new THREE.SpriteMaterial({ map: haloTexture(), color: '#6fe3ff', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const [x, y, z, size] of B.crystals) {
    const sp = new THREE.Sprite(haloMat);
    sp.position.set(x, y, z); sp.scale.setScalar(size);
    local.add(sp);
  }
  const [fx, fz] = toWorld(0, box.maxZ + 1.0 / s);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 40), new THREE.MeshBasicMaterial({ color: '#6fe3ff', transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(fx, terrainHeight(fx, fz) + 0.04, fz);
  scene.add(ring);
  let near = 0;
  ctx.animators.push((dt, t) => {
    const target = inter.current?.id === 'wq_map_board' ? 1 : 0;
    near += (target - near) * Math.min(1, dt * 6);
    const p = 0.5 + 0.5 * Math.sin(t * 1.6);
    for (const m of glow) m.emissiveIntensity = 0.7 + p * 0.6 + near * 0.9;
    haloMat.opacity = 0.16 + p * 0.16 + near * 0.25;
    (screen.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.22 + near * 0.15;
    (ring.material as THREE.MeshBasicMaterial).opacity = near * (0.45 + 0.25 * Math.sin(t * 4));
    ring.scale.setScalar(1 + 0.06 * Math.sin(t * 4));
  });

  /* ---------- จุดโต้ตอบ: [E] ดูแผนที่คุณภาพน้ำ (มือถือแตะปุ่มโต้ตอบ) ---------- */
  inter.add({
    id: 'wq_map_board', tag: 'wq_map_board', pos: new THREE.Vector3(fx, gy, fz), radius: B.interactionRadius, priority: 1,
    label: () => 'ดูแผนที่คุณภาพน้ำ',
    onInteract,
  });
  return { root, redraw };
}

function plaqueCanvas(c: HTMLCanvasElement, title: string) {
  const g = c.getContext('2d')!;
  const W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1c3f7a'); grad.addColorStop(1, '#0d2752');
  g.fillStyle = grad;
  g.beginPath(); g.roundRect(0, 0, W, H, H * 0.32); g.fill();
  g.strokeStyle = '#e8c15a'; g.lineWidth = H * 0.07;
  g.beginPath(); g.roundRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1, H * 0.28); g.stroke();
  const dx = W * 0.2, dy = H * 0.52, r = H * 0.22;
  g.fillStyle = '#6fd3ff';
  g.beginPath(); g.moveTo(dx, dy - r * 1.7);
  g.bezierCurveTo(dx + r * 0.9, dy - r * 0.6, dx + r, dy, dx + r, dy + r * 0.15);
  g.arc(dx, dy + r * 0.15, r, 0, Math.PI);
  g.bezierCurveTo(dx - r, dy, dx - r * 0.9, dy - r * 0.6, dx, dy - r * 1.7);
  g.fill();
  let size = Math.round(H * 0.58);
  g.font = `700 ${size}px ${THAI_FONT}`;
  while (g.measureText(title).width > W * 0.62 && size > 20) { size -= 2; g.font = `700 ${size}px ${THAI_FONT}`; }
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6;
  g.fillText(title, W * 0.56, H * 0.56);
  g.shadowBlur = 0;
}

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** บอร์ดสำรอง (โหลดโมเดลไม่ได้) หน่วยเดียวกับไฟล์โมเดล พร้อมป้าย Missing Premium Asset */
function fallbackBoard() {
  const g = new THREE.Group();
  g.name = 'wq_board_fallback';
  const wood = new THREE.MeshStandardMaterial({ color: '#8d5a34', roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#5d3a1f', roughness: 0.85 });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b);
  };
  for (const sx of [-1, 1]) add(0.16, 1.7, 0.26, sx * 0.85, -0.03, 0, wood);
  add(1.62, 1.08, 0.1, 0, -0.11, 0.0, dark);
  add(1.0, 0.16, 0.06, 0, 0.395, 0.06, dark);
  add(1.84, 0.12, 0.3, 0, 0.62, 0, wood);
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#c62828'; x.fillRect(0, 0, 512, 64);
  x.fillStyle = '#fff'; x.font = `700 34px ${THAI_FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('Missing Premium Asset', 256, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.1), new THREE.MeshBasicMaterial({ map: t }));
  tag.position.set(0, 0.75, 0.16);
  g.add(tag);
  return g;
}
