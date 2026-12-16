import './ui/styles.css';
import { Game } from './core/Game';
import { showCertificatePreview } from './ui/CertificatePreview';

// เปิดดูตัวอย่างใบประกาศโดยไม่ต้องเล่นจบเกม: index.html?certificate
if (new URLSearchParams(location.search).has('certificate')) {
  showCertificatePreview();
} else {
  const game = new Game();
  game.start().catch((e) => {
    console.error(e);
    const ui = document.getElementById('ui');
    if (ui) ui.innerHTML = `<div class="loading"><h2>ขออภัย เกิดข้อผิดพลาดในการโหลดเกม</h2><p>${String(e?.message ?? e)}</p><p>ลองรีเฟรชหน้า หรือเปิดด้วยเบราว์เซอร์ที่รองรับ WebGL</p></div>`;
  });
}
