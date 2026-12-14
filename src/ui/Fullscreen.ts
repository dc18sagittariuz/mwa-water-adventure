/**
 * มือถือ: พยายามเล่นแบบเต็มจอ
 * - Android/Chrome: ขอ Fullscreen API ตอนผู้เล่นกดเริ่มเกม (ต้องเกิดจากการแตะ)
 * - iPhone Safari: ไม่รองรับ Fullscreen API กับหน้าเว็บ → แนะนำ "เพิ่มไปยังหน้าจอโฮม" ครั้งเดียว
 *   (เปิดจากไอคอนบนหน้าจอโฮมจะไม่มีแถบ Safari ด้านบน)
 */
const HINT_KEY = 'mwa_fullscreen_hint_v1';

const standalone = () =>
  matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIOS = () => /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** เรียกจาก handler ของการแตะปุ่มเริ่มเกม */
export function requestGameFullscreen() {
  if (!document.body.classList.contains('touch') || standalone() || document.fullscreenElement) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
    else el.webkitRequestFullscreen?.();
  } catch { /* เบราว์เซอร์ไม่รองรับ */ }
}

/** ข้อความแนะนำสำหรับ iPhone (แสดงครั้งเดียว) หรือ null */
export function fullscreenHint(): string | null {
  if (!document.body.classList.contains('touch') || standalone() || !isIOS()) return null;
  try {
    if (localStorage.getItem(HINT_KEY)) return null;
    localStorage.setItem(HINT_KEY, '1');
  } catch { /* โหมดส่วนตัว */ }
  return 'เล่นเต็มจอ: กดปุ่มแชร์ ⬆️ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" จากนั้นเปิดเกมจากไอคอน';
}
