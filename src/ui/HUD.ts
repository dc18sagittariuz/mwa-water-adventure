import { el, uiRoot, escapeHtml } from './dom';
import { buildStaticMap, drawDynamic, MAP_SCALE, toMap, type MapDynamic } from './MapRenderer';
import { ITEMS } from '../config/items';
import type { WQStage } from '../config/waterQuality';
import type { QuestDef } from '../config/quests';
import { t } from '../localization/i18n';

export interface HUDData {
  level: number; levelTitle: string; levelTitleTh: string; xp: number; nextXp: number | null; progress: number; coins: number;
  quest: QuestDef | null;
  objectives: { text: string; cur: number; max: number; done: boolean; isReturn: boolean }[];
  questReady: boolean;
  hotbar: { id: string; count: number }[];
  selected: number;
  prompt: string | null;
  wq: WQStage;
  zoneName: string;
  map: MapDynamic;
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
  private coin: HTMLDivElement;
  private mapCanvas: HTMLCanvasElement;
  private staticMap: HTMLCanvasElement;
  private hotbar: HTMLDivElement;
  private prompt: HTMLDivElement;
  private toasts: HTMLDivElement;
  private hint: HTMLDivElement;
  private cache: Record<string, string> = {};
  onButton?: (b: 'quest' | 'map' | 'inv' | 'hint' | 'pause' | 'wq' | 'interact') => void;
  onSelectSlot?: (i: number) => void;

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
    this.wqCard = el('div', 'wq-card');
    this.wqCard.addEventListener('click', () => this.onButton?.('wq'));
    tl.append(card, this.tracker, this.wqCard);

    const tr = el('div', 'hud-top-right');
    const mm = el('div', 'minimap');
    mm.title = 'เปิดแผนที่ (M)';
    this.mapCanvas = el('canvas');
    this.mapCanvas.width = 220; this.mapCanvas.height = 220;
    mm.appendChild(this.mapCanvas);
    mm.addEventListener('click', () => this.onButton?.('map'));
    this.coin = el('div', 'coin-pill');
    const btns = el('div', 'hud-buttons');
    const mk = (icon: string, key: string, id: 'quest' | 'map' | 'inv' | 'hint' | 'pause', title: string) => {
      const b = el('button', 'icon-btn', `${icon}<span class="key">${key}</span>`);
      b.title = title; b.setAttribute('aria-label', title);
      b.addEventListener('click', (e) => { e.stopPropagation(); this.onButton?.(id); });
      btns.appendChild(b);
    };
    mk('📜', 'J', 'quest', 'ภารกิจ (J)');
    mk('🗺️', 'M', 'map', 'แผนที่ (M)');
    mk('🎒', 'I', 'inv', 'กระเป๋า (I)');
    mk('💡', 'H', 'hint', 'ถาม Aqua (H)');
    mk('⏸️', 'Esc', 'pause', 'หยุดเกม (Esc)');
    tr.append(mm, this.coin, btns);

    this.hotbar = el('div', 'hotbar');
    this.prompt = el('div', 'prompt hidden');
    this.prompt.addEventListener('click', () => this.onButton?.('interact'));
    this.toasts = el('div', 'toasts');
    this.hint = el('div', 'crosshair-hint', 'คลิกที่ฉากเพื่อหมุนกล้องด้วยเมาส์ • กด Esc เพื่อปล่อยเมาส์/หยุดเกม');
    this.root.append(tl, tr, this.hotbar, this.prompt, this.toasts, this.hint);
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

  toast(text: string, kind: 'info' | 'success' | 'warn' = 'info') {
    const tEl = el('div', `toast ${kind}`, escapeHtml(text));
    this.toasts.appendChild(tEl);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild!.remove();
    setTimeout(() => tEl.remove(), 3800);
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
    this.set('title', d.levelTitle, () => (this.pcTitle.textContent = `${d.levelTitle} • ${d.levelTitleTh}`));
    this.set('xp', `${d.xp}/${d.nextXp}/${d.zoneName}`, () => {
      this.xpFill.style.width = `${Math.round(d.progress * 100)}%`;
      this.pcSub.innerHTML = `<span>XP ${d.xp}${d.nextXp ? ` / ${d.nextXp}` : ' (สูงสุด)'}</span><span>${escapeHtml(d.zoneName)}</span>`;
    });
    this.set('coins', `${d.coins}`, () => (this.coin.innerHTML = `💧 ${d.coins} <small>Water Drop Coins</small>`));
    const qKey = d.quest ? `${d.quest.id}|${d.questReady}|${d.objectives.map((o) => `${o.cur}/${o.max}${o.done}`).join(',')}` : 'none';
    this.set('quest', qKey, () => {
      if (!d.quest) { this.tracker.innerHTML = `<div class="qt-title">📜 ${t('hud.quest')}</div><div>${t('hud.noQuest')}</div>`; return; }
      const items = d.objectives
        .filter((o) => !o.isReturn || d.questReady)
        .map((o) => `<li class="${o.done ? 'done' : ''}">${o.done ? '✅' : '⬜'} <span>${escapeHtml(o.text)}${o.max > 1 ? ` (${o.cur}/${o.max})` : ''}</span></li>`).join('');
      this.tracker.innerHTML = `<div class="qt-title">📜 Quest ${String(d.quest.number).padStart(2, '0')}: ${escapeHtml(d.quest.title)}</div><div style="font-size:12px;color:#546e7a">${escapeHtml(d.quest.titleTh)}</div><ul>${items}</ul>`;
    });
    this.set('wq', d.wq.id, () => {
      const v = d.wq.values;
      this.wqCard.innerHTML = `<div>💧 <b>${t('hud.wq')}</b></div><div style="font-size:11px">${escapeHtml(d.wq.name)}</div><div class="wq-grid"><span>ความขุ่น ${v.turbidity} NTU</span><span>pH ${v.ph}</span><span>TDS ${v.tds} mg/L</span><span>EC ${v.conductivity} µS/cm</span><span>คลอรีน ${v.chlorine} mg/L</span><span>จุลชีวะ: ⚠️</span></div>`;
    });
    const hb = d.hotbar.map((i) => `${i.id}:${i.count}`).join(',') + `|${d.selected}`;
    this.set('hotbar', hb, () => {
      this.hotbar.innerHTML = '';
      d.hotbar.forEach((it, i) => {
        const def = ITEMS[it.id];
        const s = el('div', `slot${i === d.selected ? ' sel' : ''}`, `<span class="k">${i + 1}</span>${def.icon}${it.count > 1 ? `<span class="n">${it.count}</span>` : ''}`);
        s.title = `${def.name} — ${def.description}`;
        s.addEventListener('click', () => this.onSelectSlot?.(i));
        this.hotbar.appendChild(s);
      });
      this.hotbar.classList.toggle('hidden', d.hotbar.length === 0);
    });
    this.set('prompt', d.prompt ?? '', () => {
      this.prompt.classList.toggle('hidden', !d.prompt);
      const touch = document.body.classList.contains('touch');
      if (d.prompt) this.prompt.innerHTML = touch ? `👆 แตะ: ${escapeHtml(d.prompt)}` : `${t('hud.press')} <span class="kbd">E</span> ${escapeHtml(d.prompt)}`;
    });
    this.drawMinimap(d.map);
  }

  private drawMinimap(d: MapDynamic) {
    const c = this.mapCanvas.getContext('2d')!;
    const W = this.mapCanvas.width;
    const viewM = 70; // เมตรที่มองเห็นตามแนวกว้าง
    const s = W / (viewM * MAP_SCALE);
    const [pmx, pmz] = toMap(d.player.x, d.player.z);
    c.fillStyle = '#7cb342'; c.fillRect(0, 0, W, W);
    c.save();
    c.translate(W / 2, W / 2); c.scale(s, s); c.translate(-pmx, -pmz);
    c.drawImage(this.staticMap, 0, 0);
    c.restore();
    const toScreen = (x: number, z: number): [number, number] => { const [mx, mz] = toMap(x, z); return [(mx - pmx) * s + W / 2, (mz - pmz) * s + W / 2]; };
    drawDynamic(c, d, toScreen, 1.1);
    // ลูกศรชี้เป้าหมายที่อยู่นอกจอ
    const obj = d.markers.find((m) => m.kind === 'objective');
    if (obj) {
      const [sx, sy] = toScreen(obj.x, obj.z);
      const dx = sx - W / 2, dy = sy - W / 2;
      const r = Math.hypot(dx, dy);
      if (r > W / 2 - 10) {
        const a = Math.atan2(dy, dx);
        const ex = W / 2 + Math.cos(a) * (W / 2 - 14), ey = W / 2 + Math.sin(a) * (W / 2 - 14);
        c.save(); c.translate(ex, ey); c.rotate(a);
        c.fillStyle = '#ffeb3b'; c.strokeStyle = '#e65100'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(10, 0); c.lineTo(-6, -8); c.lineTo(-6, 8); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
    }
    c.fillStyle = '#0d47a1'; c.font = '700 16px sans-serif'; c.textAlign = 'center'; c.fillText('N', W / 2, 18);
  }

  get staticMapCanvas() { return this.staticMap; }
}
