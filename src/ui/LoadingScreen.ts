import { el, uiRoot } from './dom';
import { t } from '../localization/i18n';
import { assetUrl } from '../assets/GLBAssets';

/** ภาพสีน้ำ "การเดินทางของน้ำ" ใช้เป็นพื้นหลังหน้าโหลด (Nano Banana 3) */
const LOADING_ART = assetUrl('assets/ui/home/loading_journey.webp');

const TIPS = [
  'น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป ต้องตรวจวิเคราะห์และฆ่าเชื้อก่อน',
  'น้ำดิบเดินทางจากแหล่งน้ำ ผ่านคลองส่งน้ำ และถูกสูบไปยังโรงงานผลิตน้ำ',
  'การไม่ทิ้งขยะลงแม่น้ำ ช่วยให้น้ำดิบมีคุณภาพดีขึ้น',
  'ปิดก๊อกน้ำทุกครั้งหลังใช้ ช่วยประหยัดน้ำได้มาก',
];

export class LoadingScreen {
  root = el('div', 'loading painted');
  private bar: HTMLDivElement;
  private label: HTMLDivElement;
  constructor() {
    this.root.style.setProperty('--loading-art', `url("${LOADING_ART}")`);
    this.root.appendChild(el('div', 'drop'));
    this.root.appendChild(el('h2', '', t('loading.title')));
    const b = el('div', 'bar'); this.bar = el('div'); b.appendChild(this.bar);
    this.root.appendChild(b);
    this.label = el('div', 'tip');
    this.root.appendChild(this.label);
    this.root.appendChild(el('div', 'tip', `💡 ${TIPS[Math.floor(Math.random() * TIPS.length)]}`));
    uiRoot().appendChild(this.root);
  }
  progress(p: number, text: string) { this.bar.style.width = `${Math.round(p * 100)}%`; this.label.textContent = text; }
  hide() { this.root.style.transition = 'opacity .4s'; this.root.style.opacity = '0'; setTimeout(() => this.root.remove(), 450); }
}

/** หน้าโหลดตอนเดินข้ามโซน: สร้างโซนข้างเคียงแบบความละเอียดต่ำ และโหลดโมเดลของโซนใหม่ให้ครบ */
export class ZoneLoadingScreen {
  root = el('div', 'loading zone-loading painted hidden');
  private title: HTMLHeadingElement;
  private bar: HTMLDivElement;
  private label: HTMLDivElement;
  private tip: HTMLDivElement;
  constructor() {
    this.root.style.setProperty('--loading-art', `url("${LOADING_ART}")`);
    this.root.appendChild(el('div', 'drop'));
    this.title = el('h2');
    this.root.appendChild(this.title);
    const b = el('div', 'bar'); this.bar = el('div'); b.appendChild(this.bar);
    this.root.appendChild(b);
    this.label = el('div', 'tip');
    this.root.appendChild(this.label);
    this.tip = el('div', 'tip');
    this.root.appendChild(this.tip);
    uiRoot().appendChild(this.root);
  }
  get visible() { return !this.root.classList.contains('hidden'); }
  show(title: string) {
    this.title.textContent = title;
    this.tip.textContent = `💡 ${TIPS[Math.floor(Math.random() * TIPS.length)]}`;
    this.progress(0, '');
    this.root.style.transition = 'none'; this.root.style.opacity = '1';
    this.root.classList.remove('hidden');
  }
  progress(p: number, text: string) { this.bar.style.width = `${Math.round(p * 100)}%`; this.label.textContent = text; }
  hide() {
    this.root.style.transition = 'opacity .35s'; this.root.style.opacity = '0';
    setTimeout(() => { if (this.root.style.opacity === '0') this.root.classList.add('hidden'); }, 380);
  }
}
