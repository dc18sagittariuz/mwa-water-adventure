/**
 * ชุดไอคอนต้นฉบับของเกม (SVG เส้น 2px สไตล์เดียวกันทั้งหมด) ใช้แทนอีโมจิบน HUD
 * สีเส้นใช้ currentColor จึงเปลี่ยนสีตาม CSS ได้
 */
const svg = (body: string, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  /** ม้วนกระดาษภารกิจ */
  quest: svg('<path d="M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8"/><path d="M7 4a2 2 0 0 0-2 2v1h4V6a2 2 0 0 0-2-2z"/><path d="M8 20a2 2 0 0 1-2-2V7"/><path d="M11 9h5M11 13h5M11 17h3"/>'),
  /** แผนที่พับ */
  map: svg('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>'),
  /** กระเป๋าเป้ */
  bag: svg('<path d="M6 8a6 6 0 0 1 12 0v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M9 13h6v4H9z"/>'),
  /** หลอดไฟ (ถาม Aqua) */
  hint: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.9V16h5v-.2c0-.8.4-1.5 1-1.9A6 6 0 0 0 12 3z"/>'),
  /** หยุดเกม */
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'),
  /** หยดน้ำ (เหรียญ) */
  drop: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>', 'drop'),
  /** เครื่องสแกนคุณภาพน้ำ */
  scanner: svg('<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8v5H8z"/><path d="M12 15.2s1.6 1.6 1.6 2.6a1.6 1.6 0 0 1-3.2 0c0-1 1.6-2.6 1.6-2.6z"/>'),
  /** ติ๊กถูก / วงกลมว่าง */
  check: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>', 'ok'),
  todo: svg('<circle cx="12" cy="12" r="9"/>', 'todo'),
  caret: svg('<path d="M7 10l5 5 5-5"/>', 'caret'),
} as const;
