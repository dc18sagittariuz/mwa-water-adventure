import { el, uiRoot, escapeHtml } from './dom';
import { buildStaticMap, drawDynamic, MAP_SCALE, toMap, mapW, mapH, type MapDynamic } from './MapRenderer';
import { ITEMS } from '../config/items';
import type { WQStage } from '../config/waterQuality';
import type { QuestDef } from '../config/quests';
import { t } from '../localization/i18n';
import { joinTitle, mainTitle, subTitle } from '../localization/runtime';
import { itemArt } from './gameArt';
import { ICON } from './icons';

export interface HUDData {
  level: number; levelTitle: string; levelTitleTh: string; xp: number; nextXp: number | null; progress: number; coins: number;
  quest: QuestDef | null;
  objectives: { text: string; cur: number; max: number; done: boolean; isReturn: boolean }[];
  questReady: boolean;
  hotbar: { id: string; count: number }[];
  selected: number;
  prompt: string | null;
  /** จำนวนจุดโต้ตอบอื่นในระยะ (> 0 = แสดงปุ่มสลับเป้าหมาย) */
  promptAlt?: number;
  wq: WQStage;
  zoneName: string;
  map: MapDynamic;
  /** จุดหมายที่กำลังนำทาง: ชื่อ ระยะที่เหลือ (m) และถึงแล้วหรือยัง */
  nav?: { label: string; dist: number; arrived: boolean } | null;
}

/** HUD ในเกม: เลเวล XP เหรียญ ภารกิจ มินิแมพ ฮอตบาร์ คุณภาพน้ำ */
export class HUD {
  root = el('div', 'hud');
  private lvBadge: HTMLDivElement;
  private pcTitle: HTMLDivElement;
  private xpFill: HTMLDivElement;
  private pcSub: HTMLDivElement;
  private tracker: HTMLDivElement;
  private wqCard: HTMLDivElement;
  private coin: HTMLButtonElement;
  private mapCanvas: HTMLCanvasElement;
  private staticMap: HTMLCanvasElement;
  private hotbar: HTMLDivElement;
  private slotName = el('div', 'slot-name hidden');
  private slotNameTimer = 0;
  private prompt: HTMLDivElement;
  private navChip: HTMLDivElement;
  private busyBar = el('div', 'busy-bar hidden');
  private busyLabel = el('span', 'busy-label');
  private busyFill = el('div');
  private toasts: HTMLDivElement;
  private hint: HTMLDivElement;
  private mmRotBtn!: HTMLButtonElement;
  private cache: Record<string, string> = {};
  onButton?: (b: 'quest' | 'map' | 'inv' | 'hint' | 'pause' | 'wq' | 'interact' | 'cycle' | 'shop') => void;
  /** คลิก/แตะช่องในแถบไอเทม = เลือกและใช้ไอเทมนั้นทันที */
  onUseSlot?: (i: number) => void;
  /** มินิแมป: ระยะที่แสดง (เมตร) และโหมดหมุนตามกล้อง */
  mmRange = 80;
  mmRotate = false;
  onMinimapChange?: (range: number, rotate: boolean) => void;
  /** ชั้นหมอกของแผนที่ (null = ไม่แสดง) */
  fogLayer: () => HTMLCanvasElement | null = () => null;

  constructor() {
    const tl = el('div', 'hud-top-left');
    const card = el('div', 'player-card');
    this.lvBadge = el('div', 'lv-badge');
    const main = el('div', 'pc-main');
    this.pcTitle = el('div', 'pc-title');
    const bar = el('div', 'xp-bar'); this.xpFill = el('div'); bar.appendChild(this.xpFill);
    this.pcSub = el('div', 'pc-sub');
    main.append(this.pcTitle, bar, this.pcSub);
    card.append(this.lvBadge, main);
    this.tracker = el('div', 'quest-tracker');
    this.tracker.addEventListener('click', () => this.onButton?.('quest'));
    // V2: Water Scanner แบบพับได้ (เริ่มแบบพับ ลดความรกของจอ) กดหัวข้อเพื่อกาง/พับ กด "รายละเอียด" เพื่อเปิดหน้าข้อมูลเต็ม
    this.wqCard = el('div', 'wq-card collapsed');
    this.wqCard.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.wq-more')) { this.onButton?.('wq'); return; }
      this.wqCard.classList.toggle('collapsed');
    });
    tl.append(card, this.tracker, this.wqCard);

    const tr = el('div', 'hud-top-right');
    const mm = el('div', 'minimap');
    mm.title = 'เปิดแผนที่ (M)';
    this.mapCanvas = el('canvas');
    this.mapCanvas.width = 220; this.mapCanvas.height = 220;
    mm.appendChild(this.mapCanvas);
    mm.addEventListener('click', () => this.onButton?.('map'));
    // ปุ่มซูมและโหมดหมุนของมินิแมป
    const mmWrap = el('div', 'minimap-wrap');
    const mmBtns = el('div', 'mm-btns');
    const mmBtn = (t: string, title: string, f: () => void) => {
      const b = el('button', 'mm-btn', t);
      b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
      b.addEventListener('click', (e) => { e.stopPropagation(); f(); this.onMinimapChange?.(this.mmRange, this.mmRotate); });
      mmBtns.appendChild(b);
      return b;
    };
    mmBtn('＋', 'ซูมมินิแมปเข้า', () => (this.mmRange = Math.max(40, this.mmRange / 1.4)));
    mmBtn('－', 'ซูมมินิแมปออก', () => (this.mmRange = Math.min(220, this.mmRange * 1.4)));
    this.mmRotBtn = mmBtn('🧭', 'สลับ: ทิศเหนือด้านบน / หมุนตามกล้อง', () => (this.mmRotate = !this.mmRotate));
    mmWrap.append(mm, mmBtns);
    this.coin = el('button', 'coin-pill');
    this.coin.type = 'button';
    this.coin.title = 'ร้านแต่งตัว (B)';
    this.coin.addEventListener('click', (e) => { e.stopPropagation(); this.coin.blur(); this.onButton?.('shop'); });
    const btns = el('div', 'hud-buttons');
    const mk = (icon: string, key: string, id: 'quest' | 'map' | 'inv' | 'hint' | 'pause', title: string) => {
      const b = el('button', 'icon-btn', `${icon}<span class="key">${key}</span>`);
      b.title = title; b.setAttribute('aria-label', title);
      b.dataset.btn = id;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.onButton?.(id); });
      btns.appendChild(b);
    };
    mk(ICON.quest, 'J', 'quest', 'ภารกิจ (J)');
    mk(ICON.map, 'M', 'map', 'แผนที่ (M)');
    mk(ICON.bag, 'I', 'inv', 'กระเป๋า (I)');
    mk(ICON.hint, 'H', 'hint', 'ถาม Aqua (H)');
    mk(ICON.pause, 'Esc', 'pause', 'หยุดเกม (Esc)');
    tr.append(mmWrap, this.coin, btns);

    this.hotbar = el('div', 'hotbar');
    this.navChip = el('div', 'nav-chip hidden');
    this.prompt = el('div', 'prompt hidden');
    this.prompt.addEventListener('click', () => this.onButton?.('interact'));
    this.toasts = el('div', 'toasts');
    this.hint = el('div', 'crosshair-hint', 'คลิกที่ฉากเพื่อหมุนกล้องด้วยเมาส์ • กด Esc เพื่อปล่อยเมาส์/หยุดเกม');
    const busyTrack = el('div', 'busy-track'); busyTrack.appendChild(this.busyFill);
    this.busyBar.setAttribute('role', 'status');
    this.busyBar.append(this.busyLabel, busyTrack);
    this.root.append(tl, tr, this.hotbar, this.navChip, this.prompt, this.busyBar, this.toasts, this.hint);
    uiRoot().appendChild(this.root);
    this.staticMap = buildStaticMap();
    setTimeout(() => this.hint.classList.add('hidden'), 12000);
  }

  show(v: boolean) { this.root.classList.toggle('hidden', !v); }

  private set(key: string, value: string, apply: () => void) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    apply();
  }

  toast(text: string, kind: 'info' | 'success' | 'warn' | 'hint' = 'info') {
    const tEl = el('div', `toast ${kind}`, escapeHtml(text));
    this.toasts.appendChild(tEl);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove();
    // คำใบ้มักยาว ให้ค้างนานพอจะอ่านจบ (ประมาณตามความยาวข้อความ)
    const ms = kind === 'hint' ? Math.min(10000, Math.max(5500, text.length * 90)) : 3800;
    setTimeout(() => tEl.remove(), ms);
  }

  /** แถบ "กำลังทำ..." แทนป้ายกด E ระหว่างรอ (ratio 0–1) ส่ง null เพื่อซ่อน */
  progress(label: string | null, ratio = 0) {
    this.set('busy', label ?? '', () => {
      this.busyLabel.textContent = label ?? '';
      this.busyBar.classList.toggle('hidden', !label);
      this.root.classList.toggle('is-busy', !!label);
    });
    this.busyFill.style.transform = `scaleX(${Math.min(1, Math.max(0, ratio))})`;
  }

  /** ขึ้นชื่อไอเทมเหนือแถบไอเทมชั่วครู่ */
  showItemName(id: string) {
    const def = ITEMS[id];
    if (!def) return;
    this.slotName.textContent = def.name;
    this.slotName.classList.remove('hidden');
    this.root.classList.add('has-slot-name'); // ขยับข้อความอื่นให้พ้นชื่อไอเทม
    clearTimeout(this.slotNameTimer);
    this.slotNameTimer = window.setTimeout(() => {
      this.slotName.classList.add('hidden');
      this.root.classList.remove('has-slot-name');
    }, 2500);
  }

  private bannerQueue: [string, string][] = [];
  private bannerBusy = false;
  /** ป้ายประกาศกลางจอ แสดงทีละอันตามลำดับ */
  banner(title: string, sub = '') {
    this.bannerQueue.push([title, sub]);
    if (!this.bannerBusy) this.nextBanner();
  }
  private nextBanner() {
    const n = this.bannerQueue.shift();
    if (!n) { this.bannerBusy = false; return; }
    this.bannerBusy = true;
    const b = el('div', 'banner', `${escapeHtml(n[0])}${n[1] ? `<small>${escapeHtml(n[1])}</small>` : ''}`);
    uiRoot().appendChild(b);
    setTimeout(() => { b.remove(); this.nextBanner(); }, 2400);
  }

  update(d: HUDData) {
    this.set('lv', `${d.level}`, () => (this.lvBadge.innerHTML = `${d.level}<small>${t('hud.level')}</small>`));
    this.set('title', d.levelTitle, () => (this.pcTitle.textContent = joinTitle({ title: d.levelTitle, titleTh: d.levelTitleTh }, ' • ')));
    this.set('xp', `${d.xp}/${d.nextXp}/${d.zoneName}`, () => {
      this.xpFill.style.width = `${Math.round(d.progress * 100)}%`;
      // XP ถึงเลเวลสุดท้ายแล้วแต่ยังไม่ได้ดูฉากจบ (Water Guardian ได้หลังฉากจบ) ไม่แสดงเกินเพดาน เช่น 2640/2400
      const xpText = d.nextXp === null ? `XP ${d.xp} (สูงสุด)` : d.xp >= d.nextXp ? `XP ${d.nextXp} / ${d.nextXp} ✨` : `XP ${d.xp} / ${d.nextXp}`;
      this.pcSub.innerHTML = `<span>${xpText}</span><span>${escapeHtml(d.zoneName)}</span>`;
    });
    this.set('coins', `${d.coins}`, () => (this.coin.innerHTML = `${ICON.drop}<b>${d.coins}</b> <small>Water Drop Coins</small><span class="coin-shop">👕<i> ร้าน</i></span>`));
    const qKey = d.quest ? `${d.quest.id}|${d.questReady}|${d.objectives.map((o) => `${o.cur}/${o.max}${o.done}`).join(',')}` : 'none';
    this.set('quest', qKey, () => {
      if (!d.quest) { this.tracker.innerHTML = `<div class="qt-title">${ICON.quest}<span>${t('hud.quest')}</span></div><div class="qt-sub">${t('hud.noQuest')}</div>`; return; }
      const items = d.objectives
        .filter((o) => !o.isReturn || d.questReady)
        .map((o) => `<li class="${o.done ? 'done' : ''}">${o.done ? ICON.check : ICON.todo}<span>${escapeHtml(o.text)}${o.max > 1 ? ` <b class="qt-count">${o.cur}/${o.max}</b>` : ''}</span></li>`).join('');
      this.tracker.innerHTML = `<div class="qt-title">${ICON.quest}<span>${d.quest.kind === 'main' ? `Quest ${String(d.quest.number).padStart(2, '0')}: ` : 'Side Quest: '}${escapeHtml(mainTitle(d.quest))}</span></div>${subTitle(d.quest) ? `<div class="qt-sub">${escapeHtml(subTitle(d.quest))}</div>` : ''}<ul>${items}</ul>`;
    });
    this.set('wq', d.wq.id, () => {
      const v = d.wq.values;
      this.wqCard.innerHTML = `<div class="wq-head">${ICON.scanner}<b>Water Scanner</b><span class="wq-stage">${escapeHtml(d.wq.name)}</span>${ICON.caret}</div><div class="wq-body"><div class="wq-sim">${t('hud.wq')}</div><div class="wq-grid"><span>ความขุ่น ${v.turbidity} NTU</span><span>pH ${v.ph}</span><span>TDS ${v.tds} mg/L</span><span>EC ${v.conductivity} µS/cm</span><span>คลอรีน ${v.chlorine} mg/L</span><span>จุลชีวะ: ⚠️ ต้องตรวจในห้องแล็บ</span></div><button class="wq-more" type="button">รายละเอียด ›</button></div>`;
    });
    const hb = d.hotbar.map((i) => `${i.id}:${i.count}`).join(',');
    this.set('hotbar', hb, () => {
      this.hotbar.innerHTML = '';
      d.hotbar.forEach((it, i) => {
        const def = ITEMS[it.id];
        const s = el('div', 'slot', `<span class="k">${i + 1}</span>${itemArt(def.id, def.icon)}${it.count > 1 ? `<span class="n">${it.count}</span>` : ''}`);
        s.title = `${def.name} — ${def.description}`;
        s.addEventListener('click', () => this.onUseSlot?.(i));
        s.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.showItemName(it.id); });
        this.hotbar.appendChild(s);
      });
      this.hotbar.appendChild(this.slotName);
      this.hotbar.classList.toggle('hidden', d.hotbar.length === 0);
    });
    // เปลี่ยนแค่กรอบที่เลือก ไม่สร้างช่องใหม่ (ถ้าสร้างใหม่ใต้เมาส์ pointerenter จะยิงซ้ำและขึ้นชื่อผิดช่อง)
    this.set('hotbarSel', `${hb}|${d.selected}`, () => {
      this.hotbar.querySelectorAll('.slot').forEach((s, i) => s.classList.toggle('sel', i === d.selected));
    });
    const nav = d.nav ?? null;
    // ระยะปัดเป็นเมตร (ระยะไกลปัดทีละ 5 m) เพื่อไม่ต้องวาด DOM ใหม่ทุกเฟรม
    const navDist = nav ? (nav.dist < 30 ? Math.round(nav.dist) : Math.round(nav.dist / 5) * 5) : 0;
    this.set('nav', nav ? `${nav.label}|${navDist}|${nav.arrived}|${!!d.prompt}` : '', () => {
      this.navChip.classList.toggle('hidden', !nav);
      if (!nav) return;
      this.navChip.classList.toggle('arrived', nav.arrived);
      const touch = document.body.classList.contains('touch');
      this.navChip.innerHTML = nav.arrived
        ? `🎯 <b>ถึงแล้ว</b> ${d.prompt ? (touch ? '• แตะปุ่มด้านล่าง' : '• กด <span class="kbd">E</span>') : '• เดินเข้าใกล้อีกนิด'}<span class="nav-label">${escapeHtml(nav.label)}</span>`
        : `🧭 <b>${navDist} ม.</b><span class="nav-label">${escapeHtml(nav.label)}</span>`;
    });
    const alt = d.promptAlt ?? 0;
    this.set('prompt', `${d.prompt ?? ''}|${alt}`, () => {
      this.prompt.classList.toggle('hidden', !d.prompt);
      // ให้ป้ายระยะทาง (nav-chip) ขยับขึ้นเหนือป้ายแตะ/กด E เมื่อป้ายนี้แสดง ไม่ให้ทับกัน
      this.root.classList.toggle('has-prompt', !!d.prompt);
      const touch = document.body.classList.contains('touch');
      if (!d.prompt) return;
      this.prompt.innerHTML = touch ? `👆 แตะ: ${escapeHtml(d.prompt)}` : `${t('hud.press')} <span class="kbd">E</span> ${escapeHtml(d.prompt)}`;
      if (alt > 0) {
        // อยู่ใกล้หลายจุด: ปุ่มสลับเป้าหมาย (คอมกด Tab มือถือแตะปุ่ม)
        const sw = el('button', 'prompt-alt', touch ? `⇄ สลับ (${alt + 1})` : `<span class="kbd">Tab</span> สลับ (${alt + 1})`);
        sw.title = 'สลับไปจุดโต้ตอบอื่นที่อยู่ใกล้ ๆ';
        sw.addEventListener('click', (e) => { e.stopPropagation(); this.onButton?.('cycle'); });
        this.prompt.appendChild(sw);
      }
    });
    // มินิแมปวาดด้วย canvas 2D ทุกเฟรมหนักสำหรับมือถือ: จำกัดที่ ~15 ครั้ง/วินาที (คอม ~30)
    const now = performance.now();
    if (now - this.mmLast >= (document.body.classList.contains('touch') ? 66 : 33)) { this.mmLast = now; this.drawMinimap(d.map); }
  }
  private mmLast = -1e9;

  private drawMinimap(d: MapDynamic) {
    const c = this.mapCanvas.getContext('2d')!;
    const W = this.mapCanvas.width;
    const s = W / (this.mmRange * MAP_SCALE);
    const r = this.mmRotate ? d.camYaw : 0;
    this.mmRotBtn.classList.toggle('on', this.mmRotate);
    const [pmx, pmz] = toMap(d.player.x, d.player.z);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#a9d0d6'; c.fillRect(0, 0, W, W);
    c.save();
    c.translate(W / 2, W / 2); c.rotate(r); c.scale(s, s); c.translate(-pmx, -pmz);
    c.drawImage(this.staticMap, 0, 0, mapW, mapH);
    const fog = d.fog ? this.fogLayer() : null;
    if (fog) c.drawImage(fog, 0, 0, mapW, mapH);
    c.restore();
    const cr = Math.cos(r), sr = Math.sin(r);
    const toScreen = (x: number, z: number): [number, number] => {
      const [mx, mz] = toMap(x, z);
      const dx = (mx - pmx) * s, dy = (mz - pmz) * s;
      return [dx * cr - dy * sr + W / 2, dx * sr + dy * cr + W / 2];
    };
    drawDynamic(c, { ...d, player: { ...d.player, facing: d.player.facing - r } }, toScreen, { icon: 0.95, labels: false });
    // ลูกศรชี้เป้าหมาย/จุดหมายที่อยู่นอกจอ
    const edgeArrow = (x: number, z: number, fill: string) => {
      const [sx, sy] = toScreen(x, z);
      const dx = sx - W / 2, dy = sy - W / 2;
      if (Math.hypot(dx, dy) <= W / 2 - 10) return;
      const a = Math.atan2(dy, dx);
      c.save(); c.translate(W / 2 + Math.cos(a) * (W / 2 - 14), W / 2 + Math.sin(a) * (W / 2 - 14)); c.rotate(a);
      c.fillStyle = fill; c.strokeStyle = '#4a3423'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -8); c.lineTo(-6, 8); c.closePath(); c.fill(); c.stroke();
      c.restore();
    };
    const obj = d.markers.find((m) => m.kind === 'objective');
    if (obj) edgeArrow(obj.x, obj.z, '#ffeb3b');
    if (d.waypoint) edgeArrow(d.waypoint.x, d.waypoint.z, '#ffc107');
    // ทิศเหนือ (หมุนตามโหมด)
    const nx = W / 2 + sr * (W / 2 - 16), ny = W / 2 - cr * (W / 2 - 16);
    c.fillStyle = 'rgba(241,228,195,0.95)'; c.beginPath(); c.arc(nx, ny, 12, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c0392b'; c.font = '800 15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 1);
    c.textBaseline = 'alphabetic';
  }

  get staticMapCanvas() { return this.staticMap; }
}
