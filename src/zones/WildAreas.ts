import * as THREE from 'three';
import type { ZoneContext } from './ZoneContext';
import { StaticBuilder } from '../world/StaticBuilder';
import { createSign } from '../world/Props';
import { worldHeight } from '../world/Terrain';
import { loadGLB, placeInstances, vcMaterial } from '../assets/GLBAssets';
import { LANDMARKS } from '../world/config/landmarks';
import { WATERFALLS } from '../world/config/waterNetwork';
import { wildSite } from '../world/config/wildAreas';
import { SHORTCUTS } from '../world/config/navigationPaths';
import { parkBenches } from './buildings';
import { placeModels, modelDims } from '../world/MeshyModels';
import { placeDecor, type DecorPlacement } from '../world/MeshyDecor';

/**
 * World Map V3 Phase 3 — พื้นที่ลับ จุดชมวิว และทางลัด (นอกเขตโซน สร้างพร้อมโลกหลัก พิกัดโลก)
 * ทุกจุดมีป้ายความรู้ (กด E) ให้ XP/เหรียญครั้งเดียว และนับเป็นสถานที่ที่ค้นพบบนแผนที่
 */

/** พื้นที่ที่ต้องเว้นจากป่า (x, z, รัศมี) */
export const WILD_CLEAR: [number, number, number][] = LANDMARKS.filter((l) => l.zone === 'wild' && l.category !== 'junction').map((l) => [l.x, l.z, l.id === 'hidden_falls' ? 8 : 14]);
export const nearWildSite = (x: number, z: number) => WILD_CLEAR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);

const lm = (id: string) => LANDMARKS.find((l) => l.id === id)!;
const H = (x: number, z: number) => worldHeight(x, z);

export function buildWildAreas(ctx: ZoneContext) {
  const { scene, col, inter, state, animators } = ctx;
  const sb = new StaticBuilder();
  const signs: THREE.Object3D[] = [];
  const group = new THREE.Group();
  group.name = 'wild_areas';
  scene.add(group);

  /** ป้ายความรู้ + จุดโต้ตอบ (ให้รางวัลครั้งแรกที่อ่าน) */
  const knowledge = (id: string, x: number, z: number, ry: number, extra?: () => void) => {
    const site = wildSite(id)!;
    const l = lm(id);
    const y = H(x, z);
    const s = createSign(sb, l.name, 'กด E เพื่ออ่าน', x, y, z, ry, { bg: l.category === 'secret' ? '#b8860b' : '#2e7d32', w: 3, h: 1.3, postH: 1.3 });
    signs.push(s);
    col.addBox(x - 1.6, y - 1, z - 0.25, x + 1.6, y + 2.8, z + 0.25);
    const flag = `wild_${id}`;
    inter.add({
      id: `wild_${id}`, tag: `wild_${id}`, pos: new THREE.Vector3(x - Math.sin(ry) * 1.6, y, z - Math.cos(ry) * 1.6), radius: 3, priority: 1,
      label: () => (state.flag(flag) ? `${site.action} (อ่านแล้ว)` : site.action),
      onInteract: () => {
        extra?.();
        ctx.ui.info(site.card.title, site.card.html + (state.flag(flag) ? '' : `<p class="reward-line">🎁 ได้รับ +${site.reward.xp} XP • 💧 +${site.reward.coins} Water Drop Coins</p>`));
        if (!state.flag(flag)) {
          state.setFlag(flag);
          ctx.ui.reward?.(site.reward.xp, site.reward.coins, id);
        }
      },
    });
  };

  // ---------------- 1) น้ำตกซ่อน: ละอองน้ำ + รุ้ง + ป้าย ----------------
  {
    const f = WATERFALLS[0];
    knowledge('hidden_falls', 84, -151.5, -0.5);
    // ละอองน้ำ (points เคลื่อนขึ้นช้า ๆ)
    const n = 60, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32;
    { const dc = dot.getContext('2d')!; const rg = dc.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); dc.fillStyle = rg; dc.fillRect(0, 0, 32, 32); }
    const mist = new THREE.Points(g, new THREE.PointsMaterial({ color: '#f2fbff', map: new THREE.CanvasTexture(dot), size: 1.6, transparent: true, opacity: 0.6, depthWrite: false }));
    mist.frustumCulled = false;
    group.add(mist);
    animators.push((_dt, t) => {
      for (let i = 0; i < n; i++) {
        const k = (seed[i] + t * 0.18) % 1;
        pos[i * 3] = f.bottom.x + (seed[(i * 7) % n] - 0.5) * f.width * 1.3;
        pos[i * 3 + 1] = f.bottom.y + 0.2 + k * 4;
        pos[i * 3 + 2] = f.bottom.z + 0.6 + seed[(i * 3) % n] * 3 + k * 1.2;
      }
      g.attributes.position.needsUpdate = true;
    });
    // รุ้ง (ส่วนโค้งโปร่งแสง)
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
    const c = cv.getContext('2d')!;
    const grad = c.createLinearGradient(0, 0, 0, 64);
    ['#ff5252', '#ffab40', '#ffee58', '#66bb6a', '#42a5f5', '#7e57c2'].forEach((col, i) => grad.addColorStop(i / 5, col));
    c.fillStyle = grad; c.fillRect(0, 0, 4, 64);
    const rb = new THREE.Mesh(new THREE.RingGeometry(5, 6.2, 40, 1, 0.15, Math.PI - 0.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }));
    // ใช้ uv แบบรัศมีให้แถบสีไล่ตามความโค้ง
    const uv = rb.geometry.getAttribute('uv'), p = rb.geometry.getAttribute('position');
    for (let i = 0; i < uv.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, 0.5, (r - 5) / 1.2); }
    rb.position.set(f.bottom.x, f.bottom.y + 0.5, f.bottom.z + 3.5);
    group.add(rb);
  }

  // ---------------- 2) หอชมวิวกลางป่า (โมเดล Meshy หอสังเกตการณ์ไม้ ถ้าโหลดไม่ได้ใช้รูปทรงเดิม) ----------------
  {
    const { x, z } = lm('forest_tower');
    const TW = { s: 5.6, ry: Math.PI };
    const [tw, , td] = modelDims('watchtower', TW.s);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) col.addCyl(x + sx * tw * 0.3, z + sz * td * 0.35, 0.3, H(x, z) - 1, H(x, z) + 6);
    const towerG = new THREE.Group();
    towerG.name = 'wild_forest_tower';
    group.add(towerG);
    void placeModels(towerG, 'watchtower', [{ x, y: H(x, z) - 0.1, z, ry: TW.ry, s: TW.s }]).then((m) => {
      if (m) return;
      const sb = new StaticBuilder();
      const y = H(x, z), wood = '#8d6e4f', dark = '#6d4c37';
      const hgt = 7;
      for (const [dx, dz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) {
        sb.box(0.35, hgt + 0.4, 0.35, dark, x + dx, y - 0.4, z + dz);
      }
      // ค้ำยันไขว้
      for (const s of [-1, 1]) for (const lv of [1.5, 4.2]) {
        sb.add(new THREE.BoxGeometry(0.16, 0.16, 5.4), wood, x + s * 1.8, y + lv + 1.2, z, 0.62, 0, 0);
        sb.add(new THREE.BoxGeometry(5.4, 0.16, 0.16), wood, x, y + lv + 1.2, z + s * 1.8, 0, 0, 0.62);
      }
      sb.box(4.6, 0.3, 4.6, wood, x, y + hgt - 0.3, z);
      for (const [dx, dz, w, d] of [[0, -2.25, 4.6, 0.12], [0, 2.25, 4.6, 0.12], [-2.25, 0, 0.12, 4.6], [2.25, 0, 0.12, 4.6]]) sb.box(w, 1, d, '#a1887f', x + dx, y + hgt, z + dz);
      for (const [dx, dz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) sb.box(0.18, 2.4, 0.18, dark, x + dx, y + hgt, z + dz);
      sb.add(new THREE.ConeGeometry(3.8, 2.2, 4), '#c0623b', x, y + hgt + 3.5, z, 0, Math.PI / 4, 0);
      // บันไดลิง (ตกแต่ง)
      for (let i = 0; i < 12; i++) sb.box(1.1, 0.08, 0.08, '#a1887f', x, y + 0.4 + i * 0.55, z + 2.05);
      sb.box(0.1, hgt, 0.1, dark, x - 0.55, y, z + 2.05); sb.box(0.1, hgt, 0.1, dark, x + 0.55, y, z + 2.05);
      const mesh = sb.build('wild_forest_tower_legacy');
      if (mesh) towerG.add(mesh);
    });
    knowledge('forest_tower', x + 4.5, z + 3.5, 0.6);
  }

  // ---------------- 3) ลานกางเต็นท์ ----------------
  {
    const { x, z } = lm('riverside_camp');
    const fz = z + 1.5, fy = H(x, fz);
    // เต็นท์โดม 2 หลัง (โมเดล Meshy ประตูอยู่ด้าน +z ของไฟล์) หันประตูเข้าหากองไฟ
    const tent = (name: 'tent_orange' | 'tent_olive', tx: number, tz: number, size: number, color: string) => {
      const ty = H(tx, tz), ry = Math.atan2(x - tx, fz - tz);
      const [w, h, d] = modelDims(name, size);
      col.addCyl(tx, tz, Math.max(w, d) * 0.46, ty - 1, ty + h);
      void placeModels(group, name, [{ x: tx, y: ty - 0.05, z: tz, ry, s: size }]).then((m) => {
        if (m) return;
        const fb = new StaticBuilder();
        fb.add(new THREE.CylinderGeometry(0, 1.9, 2.2, 4, 1), color, tx, ty + 1.1, tz, 0, ry + Math.PI / 4, 0, 1, 1, 1.35);
        const mesh = fb.build(`wild_${name}_legacy`);
        if (mesh) group.add(mesh);
      });
    };
    tent('tent_orange', x - 5, z - 3, 3.8, '#ef6c00');
    tent('tent_olive', x + 4.5, z - 4, 4.2, '#6b7a3a');
    // กองไฟ (โมเดล Meshy Camp2: วงหิน ฟืน เปลวไฟ และควัน)
    col.addCyl(x, fz, 1.25, fy - 1, fy + 0.9);
    void placeModels(group, 'campfire', [{ x, y: fy - 0.04, z: fz, s: 2.7 }]).then((m) => {
      if (m) return;
      const fb = new StaticBuilder();
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; fb.sphere(0.28, '#8d8f86', x + Math.cos(a) * 0.85, fy + 0.12, fz + Math.sin(a) * 0.85, 1, 0.7, 1); }
      fb.add(new THREE.ConeGeometry(0.35, 1, 7), '#ffb300', x, fy + 0.7, fz);
      const mesh = fb.build('wild_campfire_legacy');
      if (mesh) group.add(mesh);
    });
    const light = new THREE.PointLight('#ffa040', 6, 9, 2);
    light.position.set(x, fy + 1.1, fz);
    group.add(light);
    animators.push((_dt, t) => { light.intensity = 6 + Math.sin(t * 11) * 1.2 + Math.sin(t * 7.3) * 0.8; });
    void placeInstances(group, 'assets/environment/meshy/meshy_fallen_log.glb', [{ x: x - 2.2, y: H(x - 2.2, z + 3.2), z: z + 3.2, ry: 0.3, s: 0.8 }, { x: x + 2.4, y: H(x + 2.4, z + 3), z: z + 3, ry: -0.5, s: 0.8 }], { material: vcMaterial() });
    knowledge('riverside_camp', x + 7, z + 3, -0.8);
  }

  // ---------------- 4) ประภาคาร ----------------
  {
    const { x, z } = lm('lighthouse');
    const y = H(x, z);
    sb.cyl(3.2, 0.8, '#9e9e9e', x, y - 0.4, z, 16);
    const bands = 6, hb = 2.2;
    for (let i = 0; i < bands; i++) {
      const r0 = 2.2 - i * 0.1;
      sb.add(new THREE.CylinderGeometry(r0 - 0.1, r0, hb, 16), i % 2 ? '#e53935' : '#fafafa', x, y + 0.4 + hb * i + hb / 2, z);
    }
    const top = y + 0.4 + hb * bands;
    sb.cyl(2.2, 0.3, '#37474f', x, top, z, 16);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; sb.box(0.08, 0.9, 0.08, '#37474f', x + Math.cos(a) * 2.05, top + 0.3, z + Math.sin(a) * 2.05); }
    sb.add(new THREE.CylinderGeometry(1.3, 1.3, 1.6, 12, 1, true), '#cfd8dc', x, top + 1.1, z);
    sb.add(new THREE.ConeGeometry(1.6, 1.4, 12), '#c62828', x, top + 2.6, z);
    sb.box(1.1, 2, 0.3, '#5d4037', x, y + 0.4, z + 2.1);
    col.addCyl(x, z, 2.6, y - 1, top + 3);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff59d' }));
    lamp.position.set(x, top + 1.1, z);
    const beamMat = new THREE.MeshBasicMaterial({ color: '#fff8c4', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const beams = new THREE.Group();
    for (const s of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.ConeGeometry(2.6, 26, 16, 1, true), beamMat); b.rotation.z = Math.PI / 2; b.position.x = 13; const piv = new THREE.Group(); piv.rotation.y = s; piv.add(b); beams.add(piv); }
    beams.position.set(x, top + 1.1, z);
    group.add(lamp, beams);
    animators.push((dt) => { beams.rotation.y += dt * 0.6; });
    knowledge('lighthouse', x + 5, z - 4.5, 0.9);
  }

  // ---------------- 5) หีบสมบัติ ----------------
  {
    const { x, z } = lm('treasure_cove');
    const y = H(x, z);
    const CHEST_W = 1.5;
    col.addBox(x - 0.8, y - 1, z - 0.55, x + 0.8, y + 1, z + 0.55);
    const opened = () => state.flag('wild_treasure_cove');
    // โมเดล Meshy: ไฟล์เดียวมี node chest_closed และ chest_open (กว้าง 1 หน่วย ฐานที่ y = 0 ด้านหน้า +z ใช้ texture ร่วมกัน)
    const chest = new THREE.Group();
    chest.name = 'wild_treasure_chest';
    chest.position.set(x, y - 0.03, z);
    chest.scale.setScalar(CHEST_W);
    group.add(chest);
    const closedG = new THREE.Group(), openG = new THREE.Group();
    chest.add(closedG, openG);
    void loadGLB('assets/environment/meshy_models/treasure_chest.glb').then((g) => {
      const c = g.scene.getObjectByName('chest_closed'), o = g.scene.getObjectByName('chest_open');
      if (!c || !o) throw new Error('treasure_chest.glb: missing chest nodes');
      for (const [src, to] of [[c, closedG], [o, openG]] as const) {
        const m = src.clone();
        m.traverse((n) => { n.castShadow = true; n.receiveShadow = true; });
        to.add(m);
      }
    }).catch((e) => {
      console.warn('[assets] โหลดหีบสมบัติไม่สำเร็จ ใช้รูปทรงเดิม', e);
      const mat = new THREE.MeshStandardMaterial({ color: '#8d5a2b', roughness: 0.8 });
      const box = new THREE.BoxGeometry(1, 0.55, 0.65).translate(0, 0.275, 0);
      const lidGeo = new THREE.CylinderGeometry(0.325, 0.325, 1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
      for (const [to, ang] of [[closedG, 0], [openG, -1.4]] as const) {
        const lid = new THREE.Mesh(lidGeo, mat);
        lid.rotation.x = ang; lid.position.set(0, 0.55, ang ? -0.3 : 0);
        to.add(new THREE.Mesh(box, mat), lid);
      }
    });
    // แสงทองในหีบ: วาบตอนเปิดครั้งแรกแล้วค่อย ๆ จางหาย
    const gc = document.createElement('canvas'); gc.width = gc.height = 64;
    { const g = gc.getContext('2d')!; const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,240,170,1)'); rg.addColorStop(0.4, 'rgba(255,213,79,0.55)'); rg.addColorStop(1, 'rgba(255,193,7,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(0, 0.6, 0);
    chest.add(glow);
    let wasOpen = opened(), burst = 0;
    animators.push((dt) => {
      const o = opened();
      if (o && !wasOpen) burst = 1;
      wasOpen = o;
      closedG.visible = !o; openG.visible = o;
      burst = Math.max(0, burst - dt * 0.4);
      glow.visible = burst > 0;
      glow.material.opacity = burst;
      glow.scale.setScalar(1.3 + (1 - burst) * 0.8);
      chest.scale.setScalar(CHEST_W * (1 + Math.max(0, burst - 0.8) * 0.5)); // เด้งเล็กน้อยตอนฝาเปิด
    });
    // ทรายและเปลือกหอย
    for (let i = 0; i < 6; i++) { const a = i * 1.1; sb.sphere(0.16, i % 2 ? '#ffccbc' : '#fff3e0', x + Math.cos(a) * 1.8, H(x + Math.cos(a) * 1.8, z + Math.sin(a) * 1.8) + 0.05, z + Math.sin(a) * 1.8, 1, 0.5, 1.3); }
    // หีบเองเป็นจุดโต้ตอบ (ไม่มีป้าย)
    const site = wildSite('treasure_cove')!;
    inter.add({
      id: 'wild_treasure_cove', tag: 'wild_treasure_cove', pos: new THREE.Vector3(x, y, z + 1.2), radius: 2.6, priority: 2,
      label: () => (opened() ? 'ดูโน้ตในหีบ' : site.action),
      onInteract: () => {
        const first = !opened();
        ctx.ui.info(site.card.title, site.card.html + (first ? `<p class="reward-line">🎁 ได้รับ +${site.reward.xp} XP • 💧 +${site.reward.coins} Water Drop Coins</p>` : ''));
        if (first) { state.setFlag('wild_treasure_cove'); ctx.ui.reward?.(site.reward.xp, site.reward.coins, 'treasure_cove'); }
      },
    });
  }

  // ---------------- 6) นิทรรศการโรงสูบน้ำเก่า ----------------
  {
    const { x, z } = lm('old_waterworks');
    const y = H(x, z);
    // อาคารอิฐเปิดด้านหน้า (ทิศเหนือ หันหาทางลัด)
    const bw = 9, bd = 6, wh = 3.6, brick = '#b5651d';
    sb.box(bw, 0.25, bd, '#bcaaa4', x, y - 0.1, z);
    sb.box(bw, wh, 0.4, brick, x, y, z + bd / 2);
    for (const s of [-1, 1]) sb.box(0.4, wh, bd, brick, x + s * bw / 2, y, z);
    for (const s of [-1, 1]) sb.box(0.5, wh, 0.5, '#8d4a14', x + s * (bw / 2 - 0.2), y, z - bd / 2);
    sb.gableRoof(bw + 0.8, bd + 1, 1.6, '#5d4037', x, y + wh, z);
    sb.cyl(0.5, 7, '#8d4a14', x + 3, y + wh - 1, z + 2.2, 10);
    col.addBox(x - bw / 2, y - 1, z + bd / 2 - 0.2, x + bw / 2, y + wh + 1.6, z + bd / 2 + 0.2);
    for (const s of [-1, 1]) col.addBox(x + s * bw / 2 - 0.2, y - 1, z - bd / 2, x + s * bw / 2 + 0.2, y + wh + 1.6, z + bd / 2);
    for (const s of [-1, 1]) col.addCyl(x + s * (bw / 2 - 0.2), z - bd / 2, 0.35, y - 1, y + wh);
    // ล้อตุนกำลัง (หมุนช้า)
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 8, 24), new THREE.MeshStandardMaterial({ color: '#455a64', metalness: 0.5, roughness: 0.5 }));
    for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 0.08), wheel.material); sp.rotation.z = (i / 6) * Math.PI; wheel.add(sp); }
    wheel.position.set(x - 2.4, y + 1.55, z + 1.2);
    group.add(wheel);
    sb.box(0.3, 1.5, 0.6, '#37474f', x - 2.4, y, z + 1.2);
    animators.push((dt) => { wheel.rotation.z -= dt * 0.5; });
    col.addBox(x - 3.7, y - 1, z + 0.8, x - 1.1, y + 2.8, z + 1.6);
    // เครื่องสูบและวาล์ว (GLB) บนแท่น
    sb.box(1.8, 0.4, 1.4, '#9e9e9e', x + 1.6, y, z + 1.2);
    col.addBox(x + 0.7, y - 1, z + 0.5, x + 2.5, y + 1.6, z + 1.9);
    void placeInstances(group, 'assets/environment/water_pump.glb', [{ x: x + 1.6, y: y + 0.4, z: z + 1.2, ry: 0, s: 1 }]);
    void placeInstances(group, 'assets/environment/pipe_valve.glb', [{ x: x + 3.4, y, z: z - 0.4, ry: -0.6, s: 1 }]);
    knowledge('old_waterworks', x - 1.5, z - bd / 2 - 2.8, 0);
  }

  // ---------------- 7) ถ้ำคริสตัล ----------------
  {
    const { x, z } = lm('crystal_cave');
    const y = H(x, z);
    // โมเดล Meshy: ปากถ้ำอยู่ด้าน +z ของไฟล์ หมุนให้หันทิศตะวันตก (หาทางเดิน) ข้างในกลวง เดินเข้าไปได้
    const S = 12;
    /** พิกัดในไฟล์ (หน่วย = ความกว้างถ้ำ, lz + = ปากถ้ำ) → พิกัดโลก */
    const cave = (lx: number, lz: number): [number, number] => [x - lz * S, z + lx * S];
    const floorY = y + 0.025 * S;
    // ผนังรอบโพรง เว้นปากถ้ำ (หนากว่าผนังจริงเล็กน้อย ให้กล้องมีที่ว่างหลังผู้เล่นเมื่อหันกลับ)
    for (const [lx, lz, r] of [[-0.37, 0.18, 0.12], [-0.35, 0.02, 0.17], [-0.28, -0.18, 0.15], [-0.13, -0.27, 0.15], [0.03, -0.28, 0.14], [0.17, -0.27, 0.15], [0.3, -0.17, 0.14], [0.34, 0.0, 0.15], [0.36, 0.14, 0.12], [0.37, 0.25, 0.08]]) {
      const [cx, cz] = cave(lx, lz);
      col.addCyl(cx, cz, r * S, y - 2, y + 0.4 * S);
    }
    // เพดาน (กันกล้องทะลุขึ้นไปในหิน)
    col.addBox(x - 0.2 * S, y + 0.3 * S, z - 0.3 * S, x + 0.35 * S, y + 0.5 * S, z + 0.3 * S);
    // พื้นหินในถ้ำสูงกว่าพื้นดินเล็กน้อย
    col.addSurface((px, pz) => {
      const lz = (x - px) / S, lx = (pz - z) / S;
      return Math.abs(lx) < 0.28 && lz > -0.35 && lz < 0.36 ? floorY : null;
    });
    // พื้นลาดลงหาดทางตะวันออกและใต้: ฐานหินใต้ถ้ำ + ก้อนหินมอสปิดรอยต่อ ไม่ให้ถ้ำลอย
    const base = new THREE.CylinderGeometry(0.93, 1.06, 2.6, 22, 3);
    const bp = base.getAttribute('position');
    for (let i = 0; i < bp.count; i++) {
      const a = Math.atan2(bp.getZ(i), bp.getX(i)), k = bp.getY(i) > 1.2 ? 1 : 1 + 0.05 * Math.sin(a * 7) + 0.04 * Math.sin(a * 11 + bp.getY(i) * 3);
      bp.setX(i, bp.getX(i) * k); bp.setZ(i, bp.getZ(i) * k);
    }
    const [bx, bz] = cave(0, -0.09);
    sb.add(base, '#45443f', bx, y + 0.1 - 1.3, bz, 0, 0, 0, 0.42 * S, 1, 0.45 * S);
    const seam: DecorPlacement[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, px = bx + Math.cos(a) * 0.45 * S, pz = bz + Math.sin(a) * 0.48 * S, gy = H(px, pz);
      if (px < x - 0.1 * S || y - gy < 0.25) continue; // เว้นปากถ้ำและด้านที่พื้นสูงพอ
      const s = 2 + (i % 3) * 0.5;
      seam.push({ x: px, y: gy - 0.25, z: pz, ry: i * 1.9, s });
      col.addCyl(px, pz, s * 0.42, gy - 1, gy + s * 0.5);
    }
    void placeDecor(group, 'mossy_boulder', seam, { name: 'wild_cave_boulders' }).then((m) => {
      if (!m) return;
      const mat = (m.material as THREE.MeshStandardMaterial).clone(); // โทนเทาให้เข้ากับหินถ้ำ (ไม่กระทบก้อนหินจุดอื่น)
      mat.color.set('#7d8a96');
      m.material = mat;
    });
    void placeModels(group, 'cave_entrance', [{ x, y: y - 0.05, z, ry: -Math.PI / 2, s: S }], { name: 'wild_crystal_cave' }).then((m) => {
      if (m) return;
      const fb = new StaticBuilder();
      for (const [lx, lz, dy, r] of [[-0.35, 0.05, 1.6, 2.2], [0.35, 0.05, 1.6, 2.2], [-0.26, -0.2, 2, 2.6], [0.26, -0.2, 2, 2.6], [0, -0.35, 2, 2.8], [0, -0.05, 5, 2.4]]) {
        const [cx, cz] = cave(lx, lz);
        fb.add(new THREE.DodecahedronGeometry(1, 0), '#7d776d', cx, y + dy, cz, lx, lz, 0, r, r * 0.9, r);
      }
      const mesh = fb.build('wild_crystal_cave_legacy');
      if (mesh) group.add(mesh);
    });
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#80deea', emissive: '#26c6da', emissiveIntensity: 0.9, roughness: 0.2, flatShading: true });
    const crystalMat2 = new THREE.MeshStandardMaterial({ color: '#ce93d8', emissive: '#ab47bc', emissiveIntensity: 0.8, roughness: 0.2, flatShading: true });
    const cg = new THREE.Group();
    // คริสตัลเรืองแสงเกาะตามผนังในถ้ำ [lx, lz, ขนาด, เอียง]
    const spots: [number, number, number, number][] = [[-0.2, 0.0, 0.9, 0.25], [-0.17, -0.06, 0.6, -0.3], [-0.05, -0.23, 1.1, 0.1], [0.02, -0.25, 0.7, -0.25], [0.13, -0.13, 0.8, -0.2], [0.17, 0.09, 0.5, 0.3]];
    spots.forEach(([lx, lz, s, lean], i) => {
      const [cx, cz] = cave(lx, lz);
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), i % 2 ? crystalMat2 : crystalMat);
      m.scale.set(s * 0.6, s * 1.8, s * 0.6);
      m.position.set(cx, floorY + s * 0.65, cz);
      m.rotation.x = lean;
      cg.add(m);
    });
    const light = new THREE.PointLight('#4dd0e1', 7, 11, 2);
    light.position.set(x + 0.14 * S, y + 3.5, z); // ใกล้เพดานด้านใน ไม่ให้ตัวผู้เล่นสว่างจ้า
    cg.add(light);
    group.add(cg);
    animators.push((_dt, t) => { crystalMat.emissiveIntensity = 0.75 + Math.sin(t * 1.7) * 0.25; crystalMat2.emissiveIntensity = 0.7 + Math.sin(t * 1.3 + 1) * 0.25; });
    // แอ่งน้ำใต้ดินเล็ก ๆ
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20), new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x + 0.12 * S, floorY + 0.12, z);
    group.add(pool);
    knowledge('crystal_cave', x - 7.5, z + 5, -Math.PI / 2 + 0.4);
  }

  // ---------------- 8) สวนอนุรักษ์น้ำ ----------------
  {
    const { x, z } = lm('conservation_garden');
    const y = H(x, z);
    // แปลงผักยกพื้น
    for (const [dx, dz] of [[-4, -3], [-4, 1.5], [1, -3], [1, 1.5]]) {
      const by = H(x + dx, z + dz);
      sb.box(3.6, 0.45, 2.2, '#8d6e63', x + dx, by - 0.05, z + dz);
      sb.box(3.3, 0.1, 1.9, '#5d4037', x + dx, by + 0.4, z + dz);
      for (let i = 0; i < 5; i++) sb.sphere(0.26, i % 2 ? '#66bb6a' : '#8bc34a', x + dx - 1.3 + i * 0.65, by + 0.62, z + dz, 1, 0.8, 1);
      col.addBox(x + dx - 1.8, by - 1, z + dz - 1.1, x + dx + 1.8, by + 0.55, z + dz + 1.1);
    }
    // ถังเก็บน้ำฝน (ฝาปิด) + รางน้ำจากซุ้มหลังคา
    for (const dz of [-2.4, 0.4]) {
      const bx = x + 5.6, bz = z + dz, by = H(bx, bz);
      sb.cyl(0.6, 1.2, '#1e88e5', bx, by, bz, 16);
      sb.cyl(0.66, 0.1, '#0d47a1', bx, by + 1.2, bz, 16);
      col.addCyl(bx, bz, 0.65, by - 1, by + 1.3);
    }
    sb.box(0.2, 2.6, 0.2, '#6d4c41', x + 6.6, y, z - 3.6); sb.box(0.2, 2.6, 0.2, '#6d4c41', x + 6.6, y, z + 1.6);
    sb.box(1.6, 0.12, 6, '#a1887f', x + 6.2, y + 2.6, z - 1);
    sb.box(0.2, 0.2, 5.2, '#90a4ae', x + 5.6, y + 2.45, z - 1);
    void placeInstances(group, 'assets/environment/flower_cluster.glb', [-5, -2, 2, 5].map((dx, i) => ({ x: x + dx, y: H(x + dx, z + 4.5), z: z + 4.5, ry: i, s: 1.1 })));
    parkBenches(group, col, [{ x: x - 2, y: H(x - 2, z - 6), z: z - 6 }], 'wild_garden_bench');
    knowledge('conservation_garden', x - 7.5, z + 1, -Math.PI / 2);
  }

  // ---------------- ทางลัดที่ปลดล็อกตามความคืบหน้า ----------------
  for (const sc of SHORTCUTS) {
    const [bx, bz] = sc.barrier;
    const by = H(bx, bz);
    const bar = new THREE.Group();
    const logMat = new THREE.MeshStandardMaterial({ color: '#795548', roughness: 0.9 });
    for (let i = 0; i < 3; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 5.2, 8), logMat); lg.rotation.z = Math.PI / 2; lg.position.set(0, 0.35 + i * 0.42, (i - 1) * 0.12); lg.castShadow = true; bar.add(lg); }
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.8, 0.25), logMat); post.position.set(s * 2.4, 0.9, 0); bar.add(post); }
    const sign = createSign(new StaticBuilder(), 'ทางลัด', sc.lockedText, 0, 0, 0, 0, { bg: '#6d4c41', w: 2.6, h: 1, postH: 1.2 });
    sign.position.set(0, 1.7, -0.6); sign.scale.setScalar(0.85);
    bar.add(sign);
    bar.position.set(bx, by, bz);
    bar.rotation.y = sc.barrierRy;
    group.add(bar);
    const c1 = col.addBox(bx - 2.6, by - 1, bz - 2.6, bx + 2.6, by + 2.2, bz + 2.6);
    const open = () => state.data.unlockedZones.includes(sc.unlock);
    animators.push(() => { const o = open(); c1.enabled = !o; bar.visible = !o; });
  }

  const mesh = sb.build('wild_static');
  if (mesh) group.add(mesh);
  signs.forEach((s) => group.add(s));
}
