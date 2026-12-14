export interface ItemDef {
  id: string;
  name: string;
  icon: string; // อีโมจิแทนไอคอน (ไม่ต้องใช้ไฟล์ภาพภายนอก)
  description: string;
  stackable: boolean;
  usable?: boolean;
}

export const ITEMS: Record<string, ItemDef> = {
  trash_bag: { id: 'trash_bag', name: 'ถุงเก็บขยะ', icon: '🛍️', description: 'ถุงสำหรับเก็บขยะริมแม่น้ำ กด F เพื่อดูจำนวนขยะที่เก็บแล้ว', stackable: false, usable: true },
  trash: { id: 'trash', name: 'ขยะที่เก็บได้', icon: '🗑️', description: 'ขยะที่เก็บจากริมแม่น้ำ ต้องนำไปทิ้งให้ถูกที่', stackable: true },
  sample_bottle: { id: 'sample_bottle', name: 'ขวดเก็บตัวอย่างน้ำ', icon: '🧪', description: 'ใช้ที่ "จุดเก็บตัวอย่างน้ำ" เพื่อเก็บน้ำดิบ (กด F เมื่ออยู่ใกล้จุด)', stackable: true, usable: true },
  raw_sample: { id: 'raw_sample', name: 'ตัวอย่างน้ำดิบ', icon: '🫙', description: 'ตัวอย่างน้ำดิบจากแม่น้ำ จะใช้ตรวจวิเคราะห์ในห้องปฏิบัติการ', stackable: true, usable: true },
  water_drop: { id: 'water_drop', name: 'หยดน้ำลับ', icon: '💧', description: 'ของสะสมที่ซ่อนอยู่ตามพื้นที่ต่าง ๆ', stackable: true },
  field_guide: { id: 'field_guide', name: 'คู่มือนักสำรวจ', icon: '📘', description: 'กด F เพื่อเปิดดูความรู้ที่สะสมไว้', stackable: false, usable: true },
  raw_report: { id: 'raw_report', name: 'รายงานผลน้ำดิบ', icon: '📋', description: 'ผลตรวจน้ำดิบที่เข้าโรงงาน (ข้อมูลจำลอง) กด F เพื่อเปิดดู', stackable: false, usable: true },
  jar_card: { id: 'jar_card', name: 'บัตรผลจาร์เทสต์', icon: '⚗️', description: 'บันทึกปริมาณสารสร้างตะกอนที่เหมาะสมจากการทดลอง (จำลอง) กด F เพื่อเปิดดู', stackable: false, usable: true },
  filter_key: { id: 'filter_key', name: 'กุญแจห้องควบคุมถังกรอง', icon: '🔑', description: 'ได้จากช่างแก้ว เป็นของที่ระลึกว่าเธอประกอบถังกรองสำเร็จ', stackable: false },
  wq_report: { id: 'wq_report', name: 'รายงานผลตรวจคุณภาพน้ำ', icon: '📑', description: 'ผลตรวจตัวอย่างน้ำ 3 ขวดจากห้องปฏิบัติการ (ข้อมูลจำลอง) กด F เพื่อเปิดดู', stackable: false, usable: true },
  lab_tool: { id: 'lab_tool', name: 'เครื่องมือวิทยาศาสตร์', icon: '🔭', description: 'เครื่องมือที่วางลืมไว้รอบศูนย์ห้องปฏิบัติการ', stackable: true },
  wq_knowledge_card: { id: 'wq_knowledge_card', name: 'บัตรความรู้คุณภาพน้ำชุมชน', icon: '🃏', description: 'Community Water Quality Knowledge Card: สรุปความรู้การตรวจคุณภาพน้ำ กด F เพื่อเปิดดู', stackable: false, usable: true },
  water_passport: { id: 'water_passport', name: 'Water Passport', icon: '📗', description: 'สมุดบันทึกการเดินทางของน้ำและผลตรวจจำลองของเธอ กด F เพื่อเปิดดู', stackable: false, usable: true },
  pump_pass: { id: 'pump_pass', name: 'บัตรผ่านสถานีสูบน้ำ', icon: '🪪', description: 'บัตรที่ได้จากช่างซ่อมบำรุง ใช้แสดงตัวที่สถานีสูบน้ำดิบ', stackable: false, usable: true },
};
