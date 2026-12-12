/**
 * ข้อมูลภารกิจ (แยกจาก Game Logic)
 * Phase 1 เล่นได้จริง: Quest 01–03 และภารกิจย่อย "Hidden Water Drops"
 */
export type ObjectiveType = 'collect' | 'interact' | 'minigame' | 'return';

export interface ObjectiveDef {
  id: string;
  type: ObjectiveType;
  text: string;
  /** item id (collect), interactable tag (interact), minigame id (minigame), npc id (return) */
  target: string;
  count?: number;
  hint: string;
  /** ตำแหน่ง [x, z] สำหรับแสดงบนแผนที่ */
  markers?: [number, number][];
}

export interface QuestRewards {
  xp: number;
  coins: number;
  items?: { id: string; count: number }[];
  achievement?: string;
  unlockZone?: string;
}

export interface QuestDef {
  id: string;
  number: number;
  title: string;
  titleTh: string;
  phase: number;
  kind: 'main' | 'side';
  giver?: string;
  requires?: string[];
  summary: string;
  objectives: ObjectiveDef[];
  rewards: QuestRewards;
  dialogue?: { offer: string[]; progress: string[]; ready: string[]; done: string[] };
  /** ความรู้ที่ได้รับ (แสดงในหน้าสรุป) */
  knowledge?: string[];
}

export const QUESTS: QuestDef[] = [
  {
    id: 'q01', number: 1, title: 'Save the River', titleTh: 'ปกป้องแม่น้ำ', phase: 1, kind: 'main',
    giver: 'tara',
    summary: 'เก็บขยะริมแม่น้ำ 5 ชิ้น ตรวจจุดเฝ้าระวังมลพิษ แล้วกลับไปรายงานพี่ธารา',
    objectives: [
      { id: 'trash', type: 'collect', target: 'trash', count: 5, text: 'เก็บขยะริมแม่น้ำ', hint: 'ขยะมีแสงสีเหลืองกระพริบ ดูจุดสีเหลืองบนแผนที่ (กด M) มีทั้งสองฝั่งแม่น้ำ ข้ามสะพานไม้ได้นะ',
        markers: [[-82, -45], [-76, -18], [-54, -1], [-30, 7], [-55, -33]] },
      { id: 'monitor', type: 'interact', target: 'pollution_station', count: 1, text: 'ตรวจจุดเฝ้าระวังมลพิษ', hint: 'จุดเฝ้าระวังมลพิษเป็นตู้สีส้มริมแม่น้ำ อยู่ทางเหนือของจุด Checkpoint ริมแม่น้ำ', markers: [[-50, 4]] },
      { id: 'return', type: 'return', target: 'tara', text: 'กลับไปรายงานพี่ธารา', hint: 'พี่ธารายืนอยู่ใกล้ป้าย "แหล่งน้ำดิบ" มีเครื่องหมาย ? บนหัว', markers: [[-66, 26]] },
    ],
    rewards: { xp: 120, coins: 30, achievement: 'river_saver', unlockZone: 'B', items: [{ id: 'sample_bottle', count: 1 }] },
    dialogue: {
      offer: [
        'สวัสดีจ้ะ ยินดีต้อนรับสู่แหล่งน้ำดิบ! พี่ชื่อธารา ดูแลแม่น้ำสายนี้',
        'แม่น้ำนี้คือ "น้ำดิบ" ที่จะถูกส่งไปผลิตเป็นน้ำประปาให้ทุกบ้าน',
        'แต่มีคนทิ้งขยะไว้ริมตลิ่ง ถ้าขยะไหลลงน้ำ น้ำจะสกปรกขึ้นและสัตว์น้ำก็เดือดร้อน',
        'ช่วยพี่เก็บขยะ 5 ชิ้น และไปดูตู้เฝ้าระวังมลพิษหน่อยได้ไหมจ๊ะ? เก็บบนฝั่งเท่านั้นนะ ไม่ต้องลงน้ำ',
      ],
      progress: ['เก็บขยะได้กี่ชิ้นแล้วจ๊ะ? อย่าลืมไปดูตู้เฝ้าระวังมลพิษด้วยนะ', 'ระวังอย่าเดินลงไปในแม่น้ำนะ ปลอดภัยไว้ก่อน'],
      ready: [
        'เก่งมาก! ริมแม่น้ำสะอาดขึ้นเยอะเลย',
        'ขยะและน้ำเสียทำให้น้ำดิบมีสิ่งปนเปื้อนมากขึ้น โรงงานผลิตน้ำต้องทำงานหนักขึ้นและใช้สารเคมีมากขึ้น',
        'แต่จำไว้นะ แม้ริมน้ำจะสะอาด น้ำดิบก็ยังต้องผ่านการผลิตและฆ่าเชื้อก่อนดื่มได้',
        'พี่ให้ขวดเก็บตัวอย่างน้ำไว้ใช้ ลองไปเก็บน้ำที่ "จุดเก็บตัวอย่างน้ำ" ดูนะ ตอนนี้ประตูไป Zone B เปิดแล้ว!',
      ],
      done: ['ขอบคุณที่ช่วยดูแลแม่น้ำนะ เดินทางไปตามคลองส่งน้ำทางทิศตะวันออกได้เลย'],
    },
    knowledge: [
      'น้ำดิบ คือ น้ำจากแหล่งธรรมชาติที่ยังไม่ผ่านการผลิต',
      'ขยะและน้ำเสียทำให้คุณภาพน้ำดิบแย่ลง การรักษาแหล่งน้ำจึงเป็นหน้าที่ของทุกคน',
      'การเก็บขยะช่วยแหล่งน้ำ แต่ไม่ได้ทำให้น้ำดิบดื่มได้ทันที',
    ],
  },
  {
    id: 'q02', number: 2, title: 'Follow the Water', titleTh: 'ตามรอยสายน้ำ', phase: 1, kind: 'main',
    giver: 'somchai', requires: ['q01'],
    summary: 'ใช้แผงควบคุมประตูน้ำจำลอง จัดเรียงเส้นทางให้น้ำไหลจากแม่น้ำเข้าสู่คลองส่งน้ำ',
    objectives: [
      { id: 'puzzle', type: 'minigame', target: 'flow_puzzle', count: 1, text: 'แก้ปริศนาเส้นทางน้ำที่แผงควบคุมประตูน้ำ', hint: 'แผงควบคุมอยู่หน้าอาคารควบคุมประตูน้ำ คลิกที่ช่องเพื่อหมุน ให้เส้นทางต่อจากแม่น้ำ (ซ้าย) ไปถึงคลอง (ขวา) โดยไม่ขาดตอน', markers: [[11, 11]] },
      { id: 'return', type: 'return', target: 'somchai', text: 'กลับไปคุยกับช่างสมชาย', hint: 'ช่างสมชายยืนอยู่ข้างอาคารควบคุมประตูน้ำ', markers: [[18, 15]] },
    ],
    rewards: { xp: 150, coins: 40, achievement: 'flow_master', items: [{ id: 'pump_pass', count: 1 }] },
    dialogue: {
      offer: [
        'โอ้ เด็กฝึกงานคนใหม่ใช่ไหม? ลุงชื่อสมชาย เป็นช่างซ่อมบำรุงที่นี่',
        'น้ำจากแม่น้ำต้องไหลผ่านประตูน้ำเข้าสู่ "คลองส่งน้ำดิบ" เพื่อไปยังสถานีสูบน้ำ',
        'แต่เมื่อเช้าเส้นทางในระบบจำลองถูกสลับไปหมด ช่วยลุงจัดเส้นทางใหม่ที่แผงควบคุมได้ไหม?',
      ],
      progress: ['แผงควบคุมอยู่หน้าอาคารเลย ลองหมุนช่องให้เส้นทางต่อกันนะ'],
      ready: [
        'ยอดเยี่ยม! น้ำไหลเข้าคลองแล้ว ดูลูกศรบนน้ำสิ น้ำไหลไปทางตะวันออก',
        'ประตูน้ำช่วยควบคุมปริมาณน้ำที่เข้าคลอง ไม่ให้มากหรือน้อยเกินไป',
        'นี่บัตรผ่านสถานีสูบน้ำ เอาไปให้วิศวกรนทีที่ปลายคลองนะ',
      ],
      done: ['เดินตามคลองไปทางตะวันออก จะเจอสถานีสูบน้ำดิบ'],
    },
    knowledge: [
      'คลองส่งน้ำดิบใช้ลำเลียงน้ำจากแหล่งน้ำไปยังสถานีสูบน้ำและโรงงานผลิตน้ำ',
      'ประตูน้ำช่วยควบคุมปริมาณและทิศทางของน้ำ',
    ],
  },
  {
    id: 'q03', number: 3, title: 'Start the Pump', titleTh: 'เดินเครื่องสูบน้ำ', phase: 1, kind: 'main',
    giver: 'nathee', requires: ['q02'],
    summary: 'สำรวจสถานีสูบน้ำดิบ เรียนรู้หน้าที่ของปั๊ม และเปิดระบบสูบน้ำผ่านแผงควบคุมจำลอง',
    objectives: [
      { id: 'explore', type: 'interact', target: 'pump_info', count: 3, text: 'สำรวจจุดความรู้ในสถานีสูบน้ำ', hint: 'มีป้ายความรู้สีฟ้า 3 จุด: ตะแกรงดักขยะ บ่อสูบ และเครื่องสูบน้ำ เดินไปใกล้แล้วกด E',
        markers: [[97.5, 9.2], [106, 9.2], [102.5, 11.2]] },
      { id: 'panel', type: 'minigame', target: 'pump_panel', count: 1, text: 'เปิดระบบสูบน้ำที่แผงควบคุม', hint: 'ทำตามลำดับ: ตรวจระดับน้ำ → เปิดวาล์วด้านดูด → เดินเครื่อง → ค่อย ๆ เปิดวาล์วด้านจ่าย → ตรวจแรงดัน', markers: [[108, 19.6]] },
      { id: 'return', type: 'return', target: 'nathee', text: 'รายงานผลกับวิศวกรนที', hint: 'วิศวกรนทียืนอยู่หน้าสถานีสูบน้ำ', markers: [[92, 18]] },
    ],
    rewards: { xp: 180, coins: 50, achievement: 'pump_operator' },
    dialogue: {
      offer: [
        'สวัสดีครับ ผมนที วิศวกรสถานีสูบน้ำดิบ ได้บัตรผ่านจากลุงสมชายแล้วใช่ไหม?',
        'ปั๊มน้ำหรือเครื่องสูบน้ำ ทำหน้าที่เพิ่มแรงดันให้น้ำ เพื่อส่งน้ำดิบไปยังโรงงานผลิตน้ำที่อยู่ไกลออกไป',
        'ลองสำรวจจุดความรู้ 3 จุดในสถานี แล้วไปเปิดระบบที่แผงควบคุมจำลองนะครับ',
      ],
      progress: ['สำรวจจุดความรู้ให้ครบก่อน แล้วค่อยไปที่แผงควบคุมนะครับ', 'ถ้าเปิดผิดลำดับไม่เป็นไร ลองใหม่ได้เสมอ'],
      ready: [
        'เยี่ยมมาก! ปั๊มทำงานแล้ว ได้ยินเสียงเครื่องไหม?',
        'น้ำดิบกำลังถูกส่งไปยังโรงงานผลิตน้ำ แต่ตอนนี้ยังเป็นน้ำดิบอยู่นะ ยังดื่มไม่ได้',
        'ขั้นต่อไป น้ำจะไปผ่านการตกตะกอน กรอง และฆ่าเชื้อที่โรงงานผลิตน้ำ (Zone C) ซึ่งจะเปิดใน Phase 2',
      ],
      done: ['ขอบคุณมากครับ คุณพร้อมสำหรับงานที่โรงงานผลิตน้ำแล้ว!'],
    },
    knowledge: [
      'เครื่องสูบน้ำเพิ่มแรงดันเพื่อส่งน้ำไปได้ไกล',
      'ตะแกรงดักขยะช่วยกันเศษไม้และขยะไม่ให้เข้าไปทำให้ปั๊มเสียหาย',
      'การเดินเครื่องต้องทำตามลำดับเพื่อความปลอดภัยของเครื่องจักร (ลำดับในเกมเป็นแบบจำลองเพื่อการเรียนรู้)',
      'การสูบน้ำไม่ได้ทำให้น้ำสะอาด น้ำดิบต้องผ่านกระบวนการผลิตก่อน',
    ],
  },
  // ---------- ภารกิจที่จะเปิดใน Phase ถัดไป (ข้อมูลไว้แสดงในแผงภารกิจ) ----------
  { id: 'q04', number: 4, title: 'Raw Water Detective', titleTh: 'นักสืบน้ำดิบ', phase: 2, kind: 'main', requires: ['q03'], summary: 'เก็บตัวอย่างน้ำดิบและตรวจ Turbidity, pH, Conductivity, Salinity', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q05', number: 5, title: 'Jar Test Challenge', titleTh: 'ท้าทายจาร์เทสต์', phase: 2, kind: 'main', requires: ['q04'], summary: 'ทดลอง Jar Test 6 บีกเกอร์ เรียนรู้ Coagulation และ Flocculation', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q06', number: 6, title: 'Sedimentation Master', titleTh: 'เซียนการตกตะกอน', phase: 2, kind: 'main', requires: ['q05'], summary: 'สังเกตการรวมตัวของ Floc และจัดลำดับกระบวนการตกตะกอน', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q07', number: 7, title: 'Filter Builder', titleTh: 'นักสร้างบ่อกรอง', phase: 2, kind: 'main', requires: ['q06'], summary: 'ประกอบชั้นวัสดุกรองแอนทราไซต์ ทราย และชั้นรองรับ', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q08', number: 8, title: 'Germ Defender', titleTh: 'ผู้พิชิตเชื้อโรค', phase: 2, kind: 'main', requires: ['q07'], summary: 'เรียนรู้การฆ่าเชื้อด้วยคลอรีน ระยะเวลาสัมผัส และคลอรีนอิสระคงเหลือ', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q09', number: 9, title: 'Water Quality Scientist', titleTh: 'นักวิทยาศาสตร์คุณภาพน้ำ', phase: 3, kind: 'main', requires: ['q08'], summary: 'ตรวจวิเคราะห์ตัวอย่างน้ำในห้องปฏิบัติการ', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q10', number: 10, title: 'Clear Water Ready', titleTh: 'น้ำใสพร้อมส่ง', phase: 3, kind: 'main', requires: ['q09'], summary: 'ตรวจถังเก็บน้ำใสก่อนส่งเข้าระบบจ่ายน้ำ', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q11', number: 11, title: 'Pipeline Hero', titleTh: 'ฮีโร่ท่อประปา', phase: 4, kind: 'main', requires: ['q10'], summary: 'ต่อท่อ ซ่อมจุดรั่ว และส่งน้ำไปยังพื้นที่เป้าหมาย', objectives: [], rewards: { xp: 150, coins: 40 } },
  { id: 'q12', number: 12, title: 'Water for Everyone', titleTh: 'น้ำเพื่อทุกคน', phase: 4, kind: 'main', requires: ['q11'], summary: 'ส่งมอบน้ำประปาคุณภาพให้บ้าน โรงเรียน และโรงพยาบาล', objectives: [], rewards: { xp: 200, coins: 60 } },

  // ---------- ภารกิจย่อย ----------
  {
    id: 'side_drops', number: 0, title: 'Hidden Water Drops', titleTh: 'ตามหาหยดน้ำลับ', phase: 1, kind: 'side',
    summary: 'ค้นหาหยดน้ำลับ 5 หยดที่ซ่อนอยู่ใน Zone A และ Zone B (ไม่บังคับ)',
    objectives: [
      { id: 'drops', type: 'collect', target: 'water_drop', count: 5, text: 'ค้นหาหยดน้ำลับ', hint: 'หยดน้ำลับชอบซ่อนในป่า หลังอาคาร และอีกฝั่งของสะพาน ลองสำรวจดูทุกมุม' },
    ],
    rewards: { xp: 80, coins: 25, achievement: 'drop_hunter' },
  },
  { id: 'side_energy', number: 0, title: 'Green Energy', titleTh: 'พลังงานสีเขียว', phase: 5, kind: 'side', summary: 'ติดตั้งแผงโซลาร์เซลล์จำลองเพื่อลดการใช้พลังงาน', objectives: [], rewards: { xp: 60, coins: 20 } },
  { id: 'side_drop_save', number: 0, title: 'Save Every Drop', titleTh: 'ประหยัดทุกหยด', phase: 4, kind: 'side', summary: 'สำรวจและแก้ปัญหาการสูญเสียน้ำ', objectives: [], rewards: { xp: 60, coins: 20 } },
  { id: 'side_pollution', number: 0, title: 'Pollution Detective', titleTh: 'นักสืบมลพิษ', phase: 2, kind: 'side', summary: 'เฝ้าระวังสารปนเปื้อน เช่น สารหนูและโลหะหนัก และเรียนรู้ข้อจำกัดของการกำจัดแต่ละชนิด', objectives: [], rewards: { xp: 60, coins: 20 } },
  { id: 'side_scientist', number: 0, title: 'Smart Scientist', titleTh: 'นักวิทย์ช่างสังเกต', phase: 3, kind: 'side', summary: 'ค้นหาเครื่องมือวิทยาศาสตร์ที่ซ่อนอยู่', objectives: [], rewards: { xp: 60, coins: 20 } },
  { id: 'side_conserve', number: 0, title: 'Water Conservation', titleTh: 'ใช้น้ำอย่างรู้คุณค่า', phase: 4, kind: 'side', summary: 'ช่วยประชาชนลดการใช้น้ำอย่างสิ้นเปลือง', objectives: [], rewards: { xp: 60, coins: 20 } },
];

export const CURRENT_PHASE = 1;
export const PHASE1_FINAL_QUEST = 'q03';

/** ตำแหน่งหยดน้ำลับ [x, z] */
export const HIDDEN_DROPS: [number, number][] = [
  [-104, -32], [-52, -44], [-112, 64], [38, -24], [119, 10],
];
