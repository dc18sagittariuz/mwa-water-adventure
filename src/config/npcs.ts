/** ข้อมูล NPC และบทสนทนาทั่วไป (บทสนทนาภารกิจอยู่ใน quests.ts) */
export interface NPCLook {
  skin: string;
  shirt: string;
  pants: string;
  hat: 'helmet' | 'cap' | 'none' | 'hair';
  hatColor: string;
  accent?: string;
}

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  phase: number; // phase ที่ NPC ปรากฏตัว
  x: number;
  z: number;
  facing: number; // มุมหัน (เรเดียน)
  look: NPCLook;
  portrait: string; // อีโมจิสำหรับกรอบบทสนทนา
  idleLines: string[];
  /** บทพูดหลังจบภารกิจทั้งหมดของ Phase ปัจจุบัน */
  phaseDoneLines?: string[];
  /** ความสำเร็จที่ได้เมื่อคุยครั้งแรก */
  firstTalkAchievement?: string;
}

export const NPCS: NPCDef[] = [
  {
    id: 'chief', name: 'หัวหน้าวารี', role: 'หัวหน้าศูนย์ควบคุมการผลิตน้ำ', phase: 1, x: -86, z: 50, facing: -2.2,
    look: { skin: '#f1c27d', shirt: '#1565c0', pants: '#263238', hat: 'helmet', hatColor: '#ffffff', accent: '#ffeb3b' },
    portrait: '👩‍💼',
    firstTalkAchievement: 'first_day',
    idleLines: [
      'ยินดีต้อนรับเจ้าหน้าที่ฝึกหัดคนใหม่! วันนี้เป็นวันแรกของเธอ',
      'งานของเราคือส่งน้ำประปาที่สะอาดและปลอดภัยให้ทุกบ้าน ตั้งแต่ต้นน้ำจนถึงก๊อกน้ำ',
      'เริ่มจากไปพบพี่ธาราที่ริมแม่น้ำก่อน เดินตามถนนไปทางตะวันออกเฉียงเหนือนะ',
      'ถ้าหลงทาง กด M ดูแผนที่ หรือถาม Aqua ได้เลย (ปุ่ม H หรือปุ่มคำใบ้)',
    ],
    phaseDoneLines: [
      'ยอดเยี่ยมมาก! เธอติดตามน้ำตั้งแต่แม่น้ำ ผ่านสถานีสูบ จนผ่านการผลิตในโรงงานแล้ว',
      'น้ำที่ฆ่าเชื้อแล้วจะต้องตรวจคุณภาพในห้องปฏิบัติการก่อนส่งจ่าย ภารกิจส่วนนั้นจะเปิดใน Phase 3 นะ',
    ],
  },
  {
    id: 'tara', name: 'พี่ธารา', role: 'เจ้าหน้าที่แหล่งน้ำ', phase: 1, x: -66, z: 26, facing: 2.6,
    look: { skin: '#e0ac69', shirt: '#2e7d32', pants: '#3e2723', hat: 'cap', hatColor: '#81c784' },
    portrait: '🧑‍🌾',
    idleLines: ['แม่น้ำสวยไหมจ๊ะ? ช่วยกันรักษาไว้นะ'],
  },
  {
    id: 'boonmee', name: 'ลุงบุญมี', role: 'ประชาชนผู้ใช้น้ำ', phase: 1, x: -20, z: 9, facing: Math.PI,
    look: { skin: '#c68642', shirt: '#ff8a65', pants: '#5d4037', hat: 'cap', hatColor: '#fff176' },
    portrait: '👴',
    idleLines: [
      'ลุงมานั่งพักริมน้ำทุกเช้า เห็นน้ำไหลแล้วสบายใจ',
      'สมัยก่อนมีคนทิ้งขยะลงแม่น้ำเยอะ เดี๋ยวนี้ดีขึ้นเพราะทุกคนช่วยกัน',
      'น้ำประปาที่บ้านลุงก็มาจากแม่น้ำนี่แหละ ต้องผ่านโรงงานผลิตน้ำก่อนนะถึงจะใช้ดื่มได้',
    ],
  },
  {
    id: 'somchai', name: 'ช่างสมชาย', role: 'เจ้าหน้าที่ซ่อมบำรุง', phase: 1, x: 18, z: 15, facing: -2.5,
    look: { skin: '#d1a074', shirt: '#ef6c00', pants: '#37474f', hat: 'helmet', hatColor: '#ffca28' },
    portrait: '👷',
    idleLines: ['ประตูน้ำต้องดูแลสม่ำเสมอ ไม่งั้นน้ำจะเข้าคลองไม่สะดวก'],
  },
  {
    id: 'nathee', name: 'วิศวกรนที', role: 'วิศวกรสถานีสูบน้ำ', phase: 1, x: 92, z: 18, facing: -1.6,
    look: { skin: '#f1c27d', shirt: '#0277bd', pants: '#212121', hat: 'helmet', hatColor: '#42a5f5' },
    portrait: '👨‍🔧',
    idleLines: ['เครื่องสูบน้ำต้องตรวจเช็กทุกวันนะครับ'],
  },
  // ---------- Phase 2: โรงงานผลิตน้ำ (Zone C) ----------
  {
    id: 'scientist', name: 'ดร.ใสใจ', role: 'นักวิทยาศาสตร์ห้องปฏิบัติการ', phase: 2, x: 132.5, z: 38.5, facing: Math.PI,
    look: { skin: '#f1c27d', shirt: '#fafafa', pants: '#455a64', hat: 'hair', hatColor: '#3e2723', accent: '#26c6da' },
    portrait: '👩‍🔬',
    idleLines: ['การตรวจวิเคราะห์ช่วยบอกว่าน้ำปลอดภัยจริงไหม ดูด้วยตาอย่างเดียวไม่พอ'],
  },
  {
    id: 'kamon', name: 'พี่กมล', role: 'เจ้าหน้าที่ควบคุมการผลิตน้ำ', phase: 2, x: 188, z: 27.5, facing: 0,
    look: { skin: '#e0ac69', shirt: '#00897b', pants: '#263238', hat: 'helmet', hatColor: '#ffffff', accent: '#ffeb3b' },
    portrait: '🧑‍🏭',
    idleLines: ['โรงงานผลิตน้ำทำงานตลอด 24 ชั่วโมง เราต้องคอยปรับให้เหมาะกับน้ำดิบที่เปลี่ยนไปทุกวัน'],
  },
  {
    id: 'kaew', name: 'ช่างแก้ว', role: 'ช่างซ่อมบำรุงระบบกรอง', phase: 2, x: 207, z: 28, facing: 0,
    look: { skin: '#c68642', shirt: '#f57c00', pants: '#37474f', hat: 'helmet', hatColor: '#ffca28' },
    portrait: '👷‍♀️',
    idleLines: ['ถังกรองต้องล้างย้อนเป็นระยะ ไม่งั้นจะอุดตันและกรองได้ไม่ดี'],
  },
  { id: 'distribution', name: 'พี่ประสิทธิ์', role: 'เจ้าหน้าที่สถานีสูบจ่ายน้ำ', phase: 4, x: 0, z: 0, facing: 0, look: { skin: '#e0ac69', shirt: '#00838f', pants: '#263238', hat: 'helmet', hatColor: '#ffffff' }, portrait: '🧑‍🔧', idleLines: ['สถานีสูบจ่ายช่วยดันน้ำไปถึงบ้านทุกหลัง'] },
];

export const AQUA = {
  name: 'Aqua',
  portrait: '💧',
  greeting: [
    'สวัสดี! ฉันชื่อ Aqua เป็นหยดน้ำผู้ช่วยของเธอ',
    'เดินด้วย W A S D (หรือจอยสติ๊กบนมือถือ) หมุนกล้องด้วยเมาส์ กด E เพื่อคุยหรือโต้ตอบนะ',
    'คนที่มีเครื่องหมาย ! บนหัว มีภารกิจให้เธอ ไปคุยกับหัวหน้าวารีก่อนเลย!',
  ],
  noQuestHint: 'ตอนนี้ลองตามหาคนที่มีเครื่องหมาย ! บนหัว หรือเดินสำรวจหาหยดน้ำลับดูสิ',
  phaseDoneHint: 'เธอทำภารกิจของ Phase 2 ครบแล้ว! ลองเดินดูกระบวนการผลิตน้ำทีละขั้น หรือตามหาหยดน้ำลับที่เหลือดูนะ',
  tips: [
    'รู้ไหม? น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป ต้องตรวจวิเคราะห์และฆ่าเชื้อก่อน',
    'ลูกศรสีขาวบนผิวน้ำบอกทิศทางการไหลของน้ำ',
    'แตะแผ่นวงกลมสีฟ้า (Checkpoint) เพื่อบันทึกเกมอัตโนมัติ',
    'กด Shift ค้างไว้เพื่อวิ่ง กด Space เพื่อกระโดด',
  ],
};
