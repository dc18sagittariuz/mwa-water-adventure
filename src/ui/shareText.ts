/** ข้อความและลิงก์ที่ใช้ตอนแชร์ภาพฉากจบ (แยกจากส่วนวาดภาพ จึงทดสอบได้โดยไม่ต้องมีเบราว์เซอร์) */

/** ที่อยู่เกมสำหรับแนบไปกับโพสต์ (ตัด index.html และ query เช่น ?finale ออก) */
export function gameUrl(href: string) {
  const u = new URL(href);
  return `${u.origin}${u.pathname.replace(/index\.html$/, '')}`;
}

export const shareCaption = (quests: number, url: string) =>
  `ฉันพิชิต MWA Water Adventure ครบทั้ง ${quests} ภารกิจแล้ว! 💧🏆 มาเป็นผู้พิทักษ์สายน้ำด้วยกันนะ ${url} #MWAWaterAdventure #ภารกิจพิทักษ์สายน้ำ`;

/** หน้าโพสต์ของแต่ละแอปบนคอมพิวเตอร์ (รับได้แค่ลิงก์/ข้อความ ผู้เล่นแนบภาพที่บันทึกไว้เอง) */
export function socialLinks(caption: string, url: string) {
  const c = encodeURIComponent(caption), u = encodeURIComponent(url);
  return [
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { name: 'LINE', href: `https://social-plugins.line.me/lineit/share?url=${u}` },
    { name: 'X', href: `https://twitter.com/intent/tweet?text=${c}` },
  ];
}
