import { el, button, uiRoot } from './dom';
import { loadCertificateConfig, buildCertificate, printCertificate } from './Certificate';
import { saveCertificatePdf } from './CertificateExport';

/**
 * หน้าดูตัวอย่างใบประกาศ (เปิดด้วย index.html?certificate)
 * ใช้ตรวจหน้าตาหลังแก้ public/certificate/certificate.json โดยไม่ต้องเล่นเกมจนจบ
 */
export async function showCertificatePreview() {
  const wrap = el('div', 'cert-preview');
  const inner = el('div', 'cert-preview-inner');
  wrap.appendChild(inner);
  uiRoot().appendChild(wrap);
  const cfg = await loadCertificateConfig();
  const c = buildCertificate(cfg, { name: new URLSearchParams(location.search).get('name') ?? 'ชื่อผู้เล่น (ตัวอย่าง)' });
  const bar = el('div', 'cert-preview-bar no-print', '<span>ตัวอย่างใบประกาศ • แก้ได้ที่ <b>public/certificate/certificate.json</b> แล้วรีเฟรชหน้านี้</span>');
  const btns = el('div');
  btns.append(button('📄 บันทึก PDF', 'white', () => void saveCertificatePdf(c.page, c.bgImage)), button('🖨️ พิมพ์', 'white', () => printCertificate(c.page)));
  bar.appendChild(btns);
  inner.append(bar, c.root);
}
