import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { openModal } from './Modal';
import { button, el, escapeHtml } from './dom';
import { SHOP_ITEMS, SHOP_SLOTS, shopItem, type ShopSlot } from '../config/shop';
import type { Outfit, Wardrobe } from '../core/Wardrobe';
import type { Progression } from '../core/Progression';
import { Character } from '../characters/Character';
import { CHARACTER_CONFIGS } from '../characters/CharacterConfig';
import { cosmeticMesh, dressAqua, undress } from '../characters/Cosmetics';
import { loadGLB } from '../assets/GLBAssets';

interface ShopOptions {
  wardrobe: Wardrobe;
  prog: Progression;
  /** id ของตัวละครผู้เล่นที่ใช้อยู่ (ชาย/หญิง) */
  playerPreset: string;
  sfx: (n: 'ui' | 'quest' | 'click') => void;
}

/** รูปของสวมบนการ์ด วาดจากโมเดลจริงครั้งเดียวแล้วเก็บไว้ใช้ซ้ำ */
let thumbs: Record<string, string> | null = null;
function itemThumbs(): Record<string, string> {
  if (thumbs) return thumbs;
  const out: Record<string, string> = {};
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(156, 120, false);
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#fff6e0', 2.4);
    sun.position.set(1, 3, 4);
    scene.add(new THREE.HemisphereLight('#ffffff', '#9fb8a8', 2), sun);
    const cam = new THREE.OrthographicCamera();
    for (const it of SHOP_ITEMS) {
      const m = cosmeticMesh(it.id);
      if (!m) continue;
      m.rotation.set(0.3, it.slot === 'back' ? 0 : 0.35, 0);
      scene.add(m);
      const b = new THREE.Box3().setFromObject(m);
      if (it.id === 'back_balloon') b.set(b.min.setY(b.max.y - 0.3), b.max); // เชือกยาว: วาดเฉพาะตัวลูกโป่ง
      const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
      const h = Math.max(s.y, s.x / 1.3) * 0.56;
      cam.left = -h * 1.3; cam.right = h * 1.3; cam.top = h; cam.bottom = -h; cam.near = 0.01; cam.far = 10;
      cam.position.set(c.x, c.y, c.z + 4);
      cam.updateProjectionMatrix();
      r.render(scene, cam);
      out[it.id] = r.domElement.toDataURL();
      m.removeFromParent();
      m.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    r.dispose();
    r.forceContextLoss();
  } catch { /* วาดรูปไม่ได้: ใช้อีโมจิแทน */ }
  return (thumbs = out);
}

/** ตัวอย่าง 3 มิติในหน้าร้าน: ผู้เล่นหรือ Aqua หมุนดูได้ */
class ShopPreview {
  readonly canvas = el('canvas', 'shop-canvas');
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  private player: Character;
  private aquaRoot = new THREE.Group();
  private aqua: THREE.Object3D | null = null;
  private outfit: Outfit = {};
  private yaw = 0.4;
  private wantYaw = 0.4;
  private who: 'player' | 'aqua' = 'player';
  private raf = 0;
  private last = performance.now();
  private closed = false;

  constructor(preset: string) {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    } catch { this.canvas.classList.add('hidden'); /* เครื่องสร้างจอ 3 มิติเพิ่มไม่ได้: ร้านยังซื้อได้ตามปกติ */ }
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#9fb8a8', 2));
    const sun = new THREE.DirectionalLight('#fff6e0', 2.2);
    sun.position.set(2, 4, 5);
    this.scene.add(sun, this.aquaRoot);
    this.player = new Character(CHARACTER_CONFIGS[preset] ?? CHARACTER_CONFIGS.player);
    this.scene.add(this.player.root);
    void loadGLB('assets/characters/aqua_meshy.glb').then((g) => {
      if (this.closed) return;
      const m = SkeletonUtils.clone(g.scene);
      const box = new THREE.Box3().setFromObject(m), k = 1.2 / Math.max(0.01, box.max.y - box.min.y);
      m.scale.setScalar(k);
      m.position.y = -box.min.y * k;
      this.aqua = m;
      this.aquaRoot.add(m);
      dressAqua(m, this.outfit);
    }).catch(() => { /* ไม่มีโมเดล Aqua: ไม่แสดงตัวอย่าง */ });
    let drag: number | null = null;
    this.canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener('pointermove', (e) => { if (drag === null) return; this.yaw += (e.clientX - drag) * 0.012; this.wantYaw = this.yaw; drag = e.clientX; });
    for (const ev of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(ev, () => { drag = null; });
    this.raf = requestAnimationFrame(this.frame);
  }

  setOutfit(o: Outfit) {
    this.outfit = o;
    this.player.setOutfit(o);
    if (this.aqua) dressAqua(this.aqua, o);
  }

  /** เลือกตัวที่แสดงและหันด้านที่เห็นของชิ้นนั้น */
  focus(slot: ShopSlot) {
    this.who = SHOP_SLOTS.find((s) => s.id === slot)!.who;
    this.yaw %= Math.PI * 2;
    this.wantYaw = slot === 'back' ? Math.PI - 0.5 : 0.4;
  }

  private frame = (now: number) => {
    if (this.closed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!this.renderer || !w || !h) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h) this.renderer.setSize(w, h, false);
    this.yaw += (this.wantYaw - this.yaw) * (1 - Math.exp(-dt * 6));
    const isPlayer = this.who === 'player';
    this.player.root.visible = isPlayer;
    this.aquaRoot.visible = !isPlayer;
    this.player.root.rotation.y = this.aquaRoot.rotation.y = this.yaw;
    this.player.update(dt, { speed: 0, vy: 0, grounded: true, turnRate: 0, groundGap: 0 });
    // จัดกล้องให้เห็นทั้งตัวรวมของสวม (ลูกโป่งอยู่สูงกว่าหัว)
    const tall = this.outfit.back === 'back_balloon' ? 3.15 : 2.6;
    const [vh, vw] = isPlayer ? [tall, 1.9] : [1.6, 1.3];
    const aspect = w / h, tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const d = Math.max(vh / (2 * tan), vw / (2 * tan * aspect));
    this.camera.aspect = aspect;
    this.camera.position.set(0, vh / 2 + 0.15, d);
    this.camera.lookAt(0, vh / 2 - 0.1, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.closed = true;
    cancelAnimationFrame(this.raf);
    undress(this.scene);
    this.player.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
  }
}

/** ร้านแต่งตัว: เลือกเพื่อลองใส่ แล้วจึงซื้อด้วย Water Drop Coins */
export function openShop(o: ShopOptions) {
  const { wardrobe, prog } = o;
  const preview = new ShopPreview(o.playerPreset);
  const m = openModal('👕 ร้านแต่งตัว', { wide: true, onClose: () => preview.dispose() });
  m.root.classList.add('shop-back');
  const wallet = el('div', 'shop-wallet');
  m.root.querySelector('.modal-head h2')!.after(wallet);
  const stage = el('div', 'shop-stage');
  stage.append(preview.canvas, el('small', '', 'ลากเพื่อหมุนดู'));
  const side = el('div', 'shop-side');
  const tabs = el('div', 'tabs'), grid = el('div', 'shop-grid');
  side.append(tabs, grid);
  m.body.classList.add('shop-body');
  m.body.append(stage, side);

  let slot: ShopSlot = 'helmet';
  let sel: string | null = null;

  const render = () => {
    wallet.innerHTML = `💧 <b>${prog.coins}</b>`;
    const item = shopItem(sel ?? undefined);
    preview.setOutfit(item ? { ...wardrobe.outfit, [item.slot]: item.id } : wardrobe.outfit);
    tabs.innerHTML = '';
    for (const s of SHOP_SLOTS) {
      const b = el('button', `tab${s.id === slot ? ' active' : ''}`, s.name);
      b.addEventListener('click', () => { slot = s.id; sel = wardrobe.outfit[slot] ?? null; preview.focus(slot); o.sfx('ui'); render(); });
      tabs.appendChild(b);
    }
    grid.innerHTML = '';
    for (const it of SHOP_ITEMS.filter((i) => i.slot === slot)) {
      const own = wardrobe.owns(it.id), on = wardrobe.isEquipped(it.id);
      const state = on ? 'ใส่อยู่' : own ? 'มีแล้ว' : `💧 ${it.price}`;
      const pic = it.swatch ? `<i class="shop-swatch" style="background:${it.swatch}"></i>` : itemThumbs()[it.id] ? `<img class="shop-thumb" src="${itemThumbs()[it.id]}" alt="">` : `<span class="shop-ic">${it.icon}</span>`;
      const c = el('button', `shop-item${sel === it.id ? ' sel' : ''}${own ? ' own' : ''}`, `${pic}<b>${escapeHtml(it.name)}</b><span class="shop-state${!own && prog.coins < it.price ? ' poor' : ''}">${state}</span>`);
      c.setAttribute('aria-pressed', String(sel === it.id));
      c.addEventListener('click', () => { sel = it.id; preview.focus(slot); o.sfx('ui'); render(); });
      grid.appendChild(c);
    }
    m.foot.innerHTML = '';
    const note = el('div', 'shop-note');
    m.foot.appendChild(note);
    if (!item) { note.textContent = 'แตะของที่ชอบเพื่อลองใส่ดูก่อนได้ฟรี'; return; }
    if (wardrobe.isEquipped(item.id)) {
      note.innerHTML = `<b>${escapeHtml(item.name)}</b> ใส่อยู่`;
      m.foot.appendChild(button('ถอดออก', 'white', () => { wardrobe.unequip(item.slot); sel = null; o.sfx('click'); render(); }));
    } else if (wardrobe.owns(item.id)) {
      note.innerHTML = `<b>${escapeHtml(item.name)}</b> เป็นของเธอแล้ว`;
      m.foot.appendChild(button('ใส่เลย', 'green', () => { wardrobe.equip(item.id); o.sfx('click'); render(); }));
    } else {
      const lack = item.price - prog.coins;
      note.innerHTML = lack > 0 ? `กำลังลอง <b>${escapeHtml(item.name)}</b> ขาดอีก ${lack} เหรียญ ทำภารกิจหรือสำรวจเกาะเพิ่มได้นะ` : `กำลังลอง <b>${escapeHtml(item.name)}</b>`;
      const b = button(`ซื้อ 💧 ${item.price}`, 'green', () => { if (wardrobe.buy(item.id)) { o.sfx('quest'); render(); } });
      b.disabled = lack > 0;
      m.foot.appendChild(b);
    }
  };
  sel = wardrobe.outfit[slot] ?? null;
  preview.focus(slot);
  render();
  return m;
}
