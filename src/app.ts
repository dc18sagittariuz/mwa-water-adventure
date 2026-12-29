import { Game } from './core/Game';
import { showCertificatePreview } from './ui/CertificatePreview';
import { showFinalePreview } from './ui/FinalePreview';
import { showPrizePreview } from './ui/PrizeForm';

// เปิดดูตัวอย่างโดยไม่ต้องเล่นจบเกม: index.html?certificate (ใบประกาศ) หรือ ?finale (ฉากจบครบทุกภารกิจ + ภาพแชร์)
// หรือ ?prize (ฟอร์มลงทะเบียนลุ้นรางวัล ไม่ส่งข้อมูลจริง)
const query = new URLSearchParams(location.search);
if (query.has('certificate')) {
  showCertificatePreview();
} else if (query.has('finale')) {
  void showFinalePreview();
} else if (query.has('prize')) {
  showPrizePreview();
} else {
  const game = new Game();
  game.start().catch((e) => {
    console.error(e);
    const ui = document.getElementById('ui');
    if (ui) ui.innerHTML = `<div class="loading"><h2>ขออภัย เกิดข้อผิดพลาดในการโหลดเกม</h2><p>${String(e?.message ?? e)}</p><p>ลองรีเฟรชหน้า หรือเปิดด้วยเบราว์เซอร์ที่รองรับ WebGL</p></div>`;
  });
}
