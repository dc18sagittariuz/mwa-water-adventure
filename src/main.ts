import './ui/styles.css';
import { loadLanguage } from './localization/runtime';

// โหลดคำแปลให้เสร็จก่อน แล้วจึงโหลดตัวเกม (app.ts) เพราะข้อความหลายส่วนถูกสร้างตั้งแต่ตอน import
void loadLanguage().then(() => {
  document.title = 'MWA Water Adventure — ภารกิจพิทักษ์สายน้ำ';
  return import('./app');
}).catch((e) => {
  console.error(e);
  const ui = document.getElementById('ui');
  if (ui) ui.innerHTML = '<div class="loading"><h2>ขออภัย เกิดข้อผิดพลาดในการโหลดเกม</h2><p>ลองรีเฟรชหน้า หรือเปิดด้วยเบราว์เซอร์ที่รองรับ WebGL</p></div>';
});
