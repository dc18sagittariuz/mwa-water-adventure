import { el, uiRoot } from './dom';
import { t } from '../localization/i18n';

const TIPS = [
  'น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป ต้องตรวจวิเคราะห์และฆ่าเชื้อก่อน',
  'น้ำดิบเดินทางจากแหล่งน้ำ ผ่านคลองส่งน้ำ และถูกสูบไปยังโรงงานผลิตน้ำ',
  'การไม่ทิ้งขยะลงแม่น้ำ ช่วยให้น้ำดิบมีคุณภาพดีขึ้น',
  'ปิดก๊อกน้ำทุกครั้งหลังใช้ ช่วยประหยัดน้ำได้มาก',
];

export class LoadingScreen {
  root = el('div', 'loading');
  private bar: HTMLDivElement;
  private label: HTMLDivElement;
  constructor() {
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
