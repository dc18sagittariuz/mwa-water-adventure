import { el, escapeHtml } from './dom';
import { preloadCertificateFonts } from './CertificateExport';
import { dateLocale, getLanguage, tr } from '../localization/runtime';

const NAME_KEY = 'mwa.certificate.name';
const readSavedName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

/**
 * ใบประกาศเกียรติคุณ Water Guardian
 *
 * หน้าตาและข้อความทั้งหมดอ่านจาก public/certificate/certificate.json
 * (รูปโลโก้ ลายเซ็น และพื้นหลังวางไว้ในโฟลเดอร์เดียวกัน) จึงแก้ได้โดยไม่ต้องแตะโค้ด
 * วิธีแก้สำหรับผู้ที่ไม่ใช่โปรแกรมเมอร์อยู่ใน public/certificate/README.md
 *
 * ชื่อผู้เล่นพิมพ์ลงบนใบประกาศ (ไม่บันทึก) และวันที่ใส่ให้อัตโนมัติเป็นวันที่ปัจจุบันแบบไทย
 * เปิดดูตัวอย่างได้โดยไม่ต้องเล่นจบเกม: เพิ่ม ?certificate ต่อท้ายที่อยู่เกม
 */

export interface CertificateApprover { heading: string; signature: string; name: string; position: string }
export interface CertificateConfig {
  logo: string;
  organization: string;
  gameName: string;
  tagline: string;
  title: string;
  subtitle: string;
  presentedTo: string;
  namePlaceholder: string;
  body: string[];
  badge: string;
  dateLabel: string;
  approvers: CertificateApprover[];
  footer: string;
  background: { style: 'waves' | 'image' | 'plain'; image: string; showBorder: boolean };
  colors: { primary: string; accent: string; text: string; border: string; innerBorder: string; wave: string };
}

/** ค่าเริ่มต้น (ใช้เมื่อโหลด certificate.json ไม่ได้ หรือในไฟล์ไม่มีบางหัวข้อ) */
export const DEFAULT_CERTIFICATE: CertificateConfig = {
  logo: 'logo.png',
  organization: 'การประปานครหลวง',
  gameName: 'MWA Water Adventure',
  tagline: 'ภารกิจพิทักษ์สายน้ำ',
  title: 'ใบประกาศเกียรติคุณ',
  subtitle: 'ผู้พิทักษ์สายน้ำ (Water Guardian)',
  presentedTo: 'มอบให้แก่',
  namePlaceholder: 'พิมพ์ชื่อของเธอ',
  body: ['ผ่านการเรียนรู้และสำเร็จภารกิจหลักครบทั้ง 12 ภารกิจ', 'ตั้งแต่ Save the River จนถึง Water for Everyone'],
  badge: 'ระดับ Water Guardian (ผู้พิทักษ์สายน้ำ)',
  dateLabel: 'ให้ไว้ ณ วันที่',
  approvers: [{ heading: 'ลายเซ็นผู้อนุมัติ', signature: '', name: '', position: '' }],
  footer: 'เกมเพื่อการศึกษา MWA Water Adventure',
  background: { style: 'waves', image: '', showBorder: true },
  colors: { primary: '#0b5fa5', accent: '#94661b', text: '#173a5e', border: '#0b5fa5', innerBorder: '#d4b062', wave: '#bfe3f7' },
};

const FOLDER = 'certificate/';
/** ชื่อไฟล์ในโฟลเดอร์ certificate → URL เต็ม (ลิงก์ http(s)/data: ใช้ได้ตามเดิม) */
export function certAsset(file: string) {
  if (!file) return '';
  if (/^(https?:|data:|blob:|\/)/.test(file)) return file;
  return `${import.meta.env.BASE_URL}${FOLDER}${file.replace(/^\.?\//, '')}`;
}

const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
/** ข้อความตามภาษาของเกม: ใช้หัวข้อที่ลงท้ายด้วย _en/_ja ก่อน (เช่น position_en) ถ้าไม่มีใช้คำแปลของเกม แล้วจึงใช้ข้อความไทยเดิม */
const pick = (r: Record<string, unknown>, k: string) => { const v = r[`${k}_${getLanguage()}`] ?? r[k]; return typeof v === 'string' ? tr(v) : v; };
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** รวมค่าจากไฟล์กับค่าเริ่มต้น ค่าที่พิมพ์ผิดชนิดจะถูกข้ามไปโดยไม่ทำให้เกมพัง */
export function normalizeCertificate(raw: unknown): CertificateConfig {
  const D = DEFAULT_CERTIFICATE;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bg = (r.background && typeof r.background === 'object' ? r.background : {}) as Record<string, unknown>;
  const col = (r.colors && typeof r.colors === 'object' ? r.colors : {}) as Record<string, unknown>;
  const rawBody = r[`body_${getLanguage()}`] ?? r.body;
  const body = Array.isArray(rawBody) ? rawBody.filter((x): x is string => typeof x === 'string').map((x) => tr(x)) : typeof rawBody === 'string' ? [tr(rawBody)] : D.body;
  const appr = Array.isArray(r.approvers) ? r.approvers : r.approver ? [r.approver] : D.approvers;
  const style = str(bg.style, D.background.style);
  return {
    logo: str(r.logo, D.logo),
    organization: str(pick(r, 'organization'), D.organization),
    gameName: str(pick(r, 'gameName'), D.gameName),
    tagline: str(pick(r, 'tagline'), D.tagline),
    title: str(pick(r, 'title'), D.title),
    subtitle: str(pick(r, 'subtitle'), D.subtitle),
    presentedTo: str(pick(r, 'presentedTo'), D.presentedTo),
    namePlaceholder: str(pick(r, 'namePlaceholder'), D.namePlaceholder),
    body,
    badge: str(pick(r, 'badge'), D.badge),
    dateLabel: str(pick(r, 'dateLabel'), D.dateLabel),
    approvers: appr.slice(0, 3).map((a) => {
      const o = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
      return { heading: str(pick(o, 'heading'), 'ลายเซ็นผู้อนุมัติ'), signature: str(o.signature, ''), name: str(pick(o, 'name'), ''), position: str(pick(o, 'position'), '') };
    }),
    footer: str(pick(r, 'footer'), D.footer),
    background: {
      style: style === 'image' || style === 'plain' ? style : 'waves',
      image: str(bg.image, ''),
      showBorder: bool(bg.showBorder, D.background.showBorder),
    },
    colors: {
      primary: str(col.primary, D.colors.primary),
      accent: str(col.accent, D.colors.accent),
      text: str(col.text, D.colors.text),
      border: str(col.border, D.colors.border),
      innerBorder: str(col.innerBorder, D.colors.innerBorder),
      wave: str(col.wave, D.colors.wave),
    },
  };
}

let cached: Promise<CertificateConfig> | null = null;
/** โหลด certificate.json ครั้งเดียวต่อการเปิดเกม */
export function loadCertificateConfig(): Promise<CertificateConfig> {
  cached ??= fetch(certAsset('certificate.json'), { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then(normalizeCertificate)
    .catch((e) => {
      console.warn('[certificate] อ่าน certificate.json ไม่ได้ ใช้ค่าเริ่มต้นแทน:', e);
      return DEFAULT_CERTIFICATE;
    });
  return cached;
}

/** วันที่แบบเต็มตามภาษาของเกม (ภาษาไทยเป็นปี พ.ศ.) */
export const thaiDate = (d = new Date()) => d.toLocaleDateString(dateLocale(), { dateStyle: 'long' });

/** พื้นหลังคลื่นน้ำ (แบบเริ่มต้น) วาดด้วย SVG จึงคมทั้งบนจอและตอนพิมพ์ */
function wavesSvg(c: string) {
  return `<svg class="cert-waves" viewBox="0 0 1123 794" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 0H430C330 20 250 40 140 70C80 88 30 100 0 104Z" fill="${c}" opacity=".55"/>
    <path d="M0 0H300C220 30 120 70 0 80Z" fill="${c}" opacity=".7"/>
    <path d="M700 0H1123V104C1060 82 1000 50 930 34C860 18 780 8 700 0Z" fill="${c}" opacity=".55"/>
    <path d="M900 0H1123V70C1060 40 990 14 900 0Z" fill="${c}" opacity=".7"/>
    <path d="M0 690C120 660 230 670 340 700C450 730 560 740 700 724C840 708 960 668 1123 676V794H0Z" fill="${c}" opacity=".45"/>
    <path d="M0 724C140 700 250 712 370 744C470 770 560 790 640 794H0Z" fill="${c}" opacity=".7"/>
    <path d="M760 794C880 770 1000 736 1123 734V794Z" fill="${c}" opacity=".7"/>
  </svg>`;
}

const esc = (s: string) => escapeHtml(s);

/**
 * สร้างใบประกาศ (ขนาด A4 แนวนอน 1123×794 px) ภายใน wrapper ที่ย่อขยายให้พอดีพื้นที่
 * คืนค่า root (ใส่ลงหน้าเว็บ) และ page (ใช้ตอนพิมพ์)
 */
export function buildCertificate(cfg: CertificateConfig, opts: { name?: string; date?: Date } = {}) {
  const C = cfg.colors;
  const root = el('div', 'cert-wrap');
  const page = el('div', `cert-page bg-${cfg.background.style}${cfg.background.showBorder ? ' bordered' : ''}`);
  page.style.setProperty('--c-primary', C.primary);
  page.style.setProperty('--c-accent', C.accent);
  page.style.setProperty('--c-text', C.text);
  page.style.setProperty('--c-border', C.border);
  page.style.setProperty('--c-inner', C.innerBorder);
  let bgImage: HTMLImageElement | null = null;
  if (cfg.background.style === 'image' && cfg.background.image) {
    page.style.backgroundImage = `url("${certAsset(cfg.background.image)}")`;
    bgImage = new Image(); // ใช้ตอนสร้างไฟล์ PDF
    bgImage.src = certAsset(cfg.background.image);
  }
  void preloadCertificateFonts();

  const approvers = cfg.approvers.map((a) => `
    <div class="cert-approver">
      <div class="cert-sig">${a.signature ? `<img src="${esc(certAsset(a.signature))}" alt="ลายเซ็น">` : ''}</div>
      <div class="cert-line"></div>
      <div class="cert-ap-head">${esc(a.heading)}</div>
      <div class="cert-field"><span>ชื่อ</span><b>${esc(a.name)}</b></div>
      <div class="cert-field"><span>ตำแหน่ง</span><b>${esc(a.position)}</b></div>
    </div>`).join('');

  page.innerHTML = `
    ${cfg.background.style === 'waves' ? wavesSvg(C.wave) : ''}
    <div class="cert-frame"></div>
    <div class="cert-content">
      ${cfg.logo ? `<img class="cert-logo" src="${esc(certAsset(cfg.logo))}" alt="">` : ''}
      <div class="cert-org">${esc(cfg.organization)}</div>
      <div class="cert-game">${esc(cfg.gameName)}</div>
      <div class="cert-tagline">${esc(cfg.tagline)}</div>
      <h3 class="cert-title">${esc(cfg.title)}</h3>
      <div class="cert-subtitle">${esc(cfg.subtitle)}</div>
      <div class="cert-to">${esc(cfg.presentedTo)}</div>
      <div class="cert-name"></div>
      <div class="cert-body">${cfg.body.map((l) => `<div>${esc(l)}</div>`).join('')}</div>
      ${cfg.badge ? `<div class="cert-badge">${esc(cfg.badge)}</div>` : ''}
      <div class="cert-sign-row">
        <div class="cert-date"><div class="cert-date-val">${esc(thaiDate(opts.date))}</div><div class="cert-line"></div><div>${esc(cfg.dateLabel)}</div></div>
        <div class="cert-approvers n${cfg.approvers.length}">${approvers}</div>
      </div>
      <div class="cert-footer">${esc(cfg.footer)}</div>
    </div>`;

  const name = el('input', 'cert-name-input') as HTMLInputElement;
  name.placeholder = cfg.namePlaceholder;
  name.maxLength = 40;
  // จำชื่อไว้ในเครื่องนี้เท่านั้น (ไม่ส่งไปที่ใด) เพื่อให้เปิดใบประกาศอีกครั้งแล้วไม่ต้องพิมพ์ใหม่
  name.value = opts.name ?? readSavedName();
  name.setAttribute('aria-label', 'ชื่อบนใบประกาศ');
  if (opts.name === undefined) name.addEventListener('input', () => { try { localStorage.setItem(NAME_KEY, name.value.trim()); } catch { /* ข้าม */ } });
  // เกมฟังแป้นพิมพ์ทั้งหน้า: กันไม่ให้ตัวอักษรที่พิมพ์ชื่อไปสั่งเกม
  name.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  page.querySelector('.cert-name')!.appendChild(name);

  root.appendChild(page);
  // ย่อใบประกาศให้พอดีความกว้างของพื้นที่ (ทั้งจอใหญ่และมือถือ)
  const fit = () => {
    const w = root.clientWidth;
    if (!w) return;
    const s = Math.min(1, w / 1123);
    page.style.transform = `scale(${s})`;
    root.style.height = `${Math.ceil(794 * s)}px`;
  };
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(root);
  requestAnimationFrame(fit);
  return { root, page, nameInput: name, bgImage };
}

/**
 * พิมพ์เฉพาะใบประกาศ (A4 แนวนอน) ผู้ใช้เลือก "บันทึกเป็น PDF" ในหน้าต่างพิมพ์ได้
 *
 * ต้องเรียก window.print() ทันทีในจังหวะที่ผู้ใช้กดปุ่ม (ห้ามรอ Promise/โหลดรูปก่อน)
 * เพราะ Safari (Mac/iPhone/iPad) จะไม่ยอมเปิดหน้าต่างพิมพ์ หรือถามซ้ำ/ช้ามาก
 * ถ้า print ถูกเรียกหลังจังหวะกดปุ่มไปแล้ว รูปโลโก้/ลายเซ็นแสดงบนจออยู่แล้วจึงอยู่ในแคช
 */
export function printCertificate(page: HTMLElement) {
  cleanupCertificatePrint();
  const holder = el('div');
  holder.id = 'cert-print';
  const copy = page.cloneNode(true) as HTMLElement;
  copy.style.transform = 'none';
  // ช่องชื่อที่โคลนมาไม่มีค่าที่พิมพ์ไว้ จึงแทนด้วยข้อความ
  const src = page.querySelector<HTMLInputElement>('.cert-name-input');
  const dst = copy.querySelector('.cert-name');
  if (dst) dst.innerHTML = `<div class="cert-name-text">${esc(src?.value.trim() ?? '')}</div>`;
  holder.appendChild(copy);
  document.body.appendChild(holder);
  document.body.classList.add('printing-cert');
  window.print();
  // ไม่ล้างตอน afterprint: Safari บางรุ่นส่ง afterprint ทันทีก่อนหน้าต่างพิมพ์วาดเสร็จ ทำให้พิมพ์ออกมาว่าง
  // สำเนานี้ซ่อนอยู่บนจอ (มีผลเฉพาะตอนพิมพ์) และถูกล้างเมื่อปิดหน้าใบประกาศหรือกดพิมพ์ครั้งถัดไป
}

/** ล้างสำเนาสำหรับพิมพ์ (เรียกเมื่อปิดหน้าใบประกาศ) */
export function cleanupCertificatePrint() {
  document.body.classList.remove('printing-cert');
  document.getElementById('cert-print')?.remove();
}
