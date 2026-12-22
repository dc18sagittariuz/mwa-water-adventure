import type { CharacterRef } from '../characters/CharacterConfig';

/** ข้อมูล NPC และบทสนทนาทั่วไป (บทสนทนาภารกิจอยู่ใน quests.ts) */

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  phase: number; // phase ที่ NPC ปรากฏตัว
  x: number;
  z: number;
  facing: number; // มุมหัน (เรเดียน)
  /** ตัวละคร: preset หลัก + รายละเอียดเฉพาะตัว (ดู src/characters/CharacterConfig.ts) */
  character: CharacterRef;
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
    character: { preset: 'engineer', model: 'technician_female', look: { hairStyle: 'bob', hair: '#2a1810', skin: '#f3c9a0', outer: '#ffd21f', held: 'clipboard', eyes: '#4a2a14' } },
    portrait: '👩‍💼',
    firstTalkAchievement: 'first_day',
    idleLines: [
      'ยินดีต้อนรับเจ้าหน้าที่ฝึกหัดคนใหม่! วันนี้เป็นวันแรกของเธอ',
      'งานของเราคือส่งน้ำประปาที่สะอาดและปลอดภัยให้ทุกบ้าน ตั้งแต่ต้นน้ำจนถึงก๊อกน้ำ',
      'เริ่มจากไปพบพี่ธาราที่ริมแม่น้ำก่อน เดินตามถนนไปทางตะวันออกเฉียงเหนือนะ',
      'ถ้าหลงทาง กด M ดูแผนที่ หรือถาม Aqua ได้เลย (ปุ่ม H หรือปุ่มคำใบ้)',
    ],
    phaseDoneLines: [
      'ยินดีด้วย ผู้พิทักษ์สายน้ำ! เธอติดตามน้ำตั้งแต่แม่น้ำ โรงงานผลิต ห้องปฏิบัติการ ระบบท่อ จนถึงก๊อกบ้าน',
      'จำไว้นะ น้ำสะอาดต้องอาศัยทุกคน ตั้งแต่ปกป้องแหล่งน้ำ ผลิตอย่างถูกต้อง ตรวจคุณภาพ จนถึงใช้น้ำอย่างรู้คุณค่า',
      'ยังมีภารกิจย่อยและหยดน้ำลับรอเธออยู่ เดินสำรวจต่อได้ตามสบายเลย',
    ],
  },
  {
    id: 'tara', name: 'พี่ธารา', role: 'เจ้าหน้าที่แหล่งน้ำ', phase: 1, x: -66, z: 26, facing: 2.6,
    character: { preset: 'source_officer' },
    portrait: '🧑‍🌾',
    idleLines: ['แม่น้ำสวยไหมจ๊ะ? ช่วยกันรักษาไว้นะ'],
  },
  {
    id: 'boonmee', name: 'ลุงบุญมี', role: 'ประชาชนผู้ใช้น้ำ', phase: 1, x: -20, z: 9, facing: Math.PI,
    character: { preset: 'villager' },
    portrait: '👴',
    idleLines: [
      'ลุงมานั่งพักริมน้ำทุกเช้า เห็นน้ำไหลแล้วสบายใจ',
      'สมัยก่อนมีคนทิ้งขยะลงแม่น้ำเยอะ เดี๋ยวนี้ดีขึ้นเพราะทุกคนช่วยกัน',
      'น้ำประปาที่บ้านลุงก็มาจากแม่น้ำนี่แหละ ต้องผ่านโรงงานผลิตน้ำก่อนนะถึงจะใช้ดื่มได้',
    ],
  },
  {
    id: 'somchai', name: 'ช่างสมชาย', role: 'เจ้าหน้าที่ซ่อมบำรุง', phase: 1, x: 18, z: 15, facing: -2.5,
    character: { preset: 'technician', look: { mustache: true, skin: '#d9a679' } },
    portrait: '👷',
    idleLines: ['ประตูน้ำต้องดูแลสม่ำเสมอ ไม่งั้นน้ำจะเข้าคลองไม่สะดวก'],
  },
  {
    id: 'nathee', name: 'วิศวกรนที', role: 'วิศวกรสถานีสูบน้ำ', phase: 1, x: 92, z: 18, facing: -1.6,
    character: { preset: 'engineer' },
    portrait: '👨‍🔧',
    idleLines: ['เครื่องสูบน้ำต้องตรวจเช็กทุกวันนะครับ'],
  },
  // ---------- ชาวชุมชน (คุยได้ ไม่มีภารกิจ) ----------
  {
    id: 'fon', name: 'ป้าฝน', role: 'ประชาชนผู้ใช้น้ำ', phase: 1, x: -76, z: 39, facing: 2.4,
    character: { preset: 'citizen', model: 'citizen_jug' },
    portrait: '👩',
    idleLines: [
      'ป้าใช้ถุงผ้าไปตลาดทุกวัน ขยะพลาสติกจะได้ไม่ไหลลงแม่น้ำ',
      'ปิดก๊อกตอนแปรงฟัน ประหยัดน้ำได้เยอะเลยนะ',
      'ถ้าเห็นท่อประปารั่ว แจ้งการประปาได้ ช่วยกันไม่ให้น้ำสูญเปล่า',
    ],
  },
  {
    id: 'phu', name: 'น้องภู', role: 'นักเรียนผู้เรียนรู้เรื่องน้ำ', phase: 1, x: -46, z: 16, facing: -2.6,
    character: { preset: 'student' },
    portrait: '🧒',
    idleLines: [
      'ครูบอกว่าน้ำประปาต้องผ่านหลายขั้นตอนกว่าจะมาถึงบ้าน ผมอยากดูโรงงานผลิตน้ำจัง!',
      'ผมกำลังทำรายงานเรื่องแม่น้ำ น้ำดิบดูใส ๆ แต่อาจมีเชื้อโรคที่มองไม่เห็นนะ',
    ],
  },
  // ---------- Phase 2: โรงงานผลิตน้ำ (Zone C) ----------
  {
    id: 'scientist', name: 'ดร.ใสใจ', role: 'นักวิทยาศาสตร์ห้องปฏิบัติการ', phase: 2, x: 132.5, z: 38.5, facing: Math.PI,
    character: { preset: 'scientist' },
    portrait: '👩‍🔬',
    idleLines: ['การตรวจวิเคราะห์ช่วยบอกว่าน้ำปลอดภัยจริงไหม ดูด้วยตาอย่างเดียวไม่พอ'],
  },
  {
    id: 'kamon', name: 'พี่กมล', role: 'เจ้าหน้าที่ควบคุมการผลิตน้ำ', phase: 2, x: 188, z: 27.5, facing: 0,
    character: { preset: 'operator' },
    portrait: '🧑‍🏭',
    idleLines: ['โรงงานผลิตน้ำทำงานตลอด 24 ชั่วโมง เราต้องคอยปรับให้เหมาะกับน้ำดิบที่เปลี่ยนไปทุกวัน'],
  },
  {
    id: 'kaew', name: 'ช่างแก้ว', role: 'ช่างซ่อมบำรุงระบบกรอง', phase: 2, x: 207, z: 28, facing: 0,
    character: { preset: 'technician', model: 'technician_female', look: { hairStyle: 'ponytail', hair: '#2a1810', skin: '#f0c39a', headlamp: true } },
    portrait: '👷‍♀️',
    idleLines: ['ถังกรองต้องล้างย้อนเป็นระยะ ไม่งั้นจะอุดตันและกรองได้ไม่ดี'],
  },
  // ---------- Phase 3: ศูนย์ห้องปฏิบัติการ (Zone D) ----------
  {
    id: 'pim', name: 'ดร.พิมพ์', role: 'หัวหน้าห้องปฏิบัติการคุณภาพน้ำ', phase: 3, x: 262, z: 26.5, facing: 0.25,
    character: { preset: 'scientist', look: { hairStyle: 'bun', hair: '#1c120c', skin: '#e8b48a', held: 'clipboard', glasses: true, eyes: '#3a2210' } },
    portrait: '👩‍🔬',
    idleLines: ['ทุกผลตรวจต้องมีบันทึก ใครตรวจ ตรวจเมื่อไร ใช้เครื่องมือไหน จะได้ตรวจสอบย้อนกลับได้'],
  },
  {
    id: 'ton', name: 'คุณต้น', role: 'นักจุลชีววิทยา', phase: 3, x: 293.5, z: 18, facing: -2.6,
    character: { preset: 'scientist', model: 'scientist_male', look: { hairStyle: 'short', hair: '#2a1a10', skin: '#d9a679', glasses: false, held: 'none' } },
    portrait: '🧑‍🔬',
    idleLines: [
      'ห้องนี้ต้องสะอาดมาก ถ้าเชื้อจากมือเราปนลงไป ผลตรวจจะผิดได้',
      'เชื้อแบคทีเรียตัวเล็กมาก มองไม่เห็นด้วยตา เราจึงเลี้ยงให้มันโตเป็นโคโลนีที่มองเห็นได้ก่อน',
    ],
  },
  {
    id: 'mali', name: 'น้องมะลิ', role: 'นักเรียนฝึกงานห้องเคมี', phase: 3, x: 284, z: 27, facing: 0.6,
    character: { preset: 'student', model: 'student_female', look: { hairStyle: 'ponytail', hair: '#2a1810', skin: '#f0c39a' } },
    portrait: '👧',
    idleLines: ['หนูเพิ่งรู้ว่าเครื่องวัด pH ต้องสอบเทียบกับน้ำยามาตรฐานก่อนใช้ทุกวันเลย', 'ทำไมน้ำบางขวดใสแต่ไม่ผ่านนะ? ต้องรอดูผลห้องจุลชีววิทยา'],
  },
  // ---------- Phase 4: ระบบจ่ายน้ำ (Zone E) และชุมชน (Zone F) ----------
  {
    id: 'distribution', name: 'พี่ประสิทธิ์', role: 'เจ้าหน้าที่สถานีสูบจ่ายน้ำ', phase: 4, x: 330, z: 26.5, facing: 0,
    character: { preset: 'distribution_officer' },
    portrait: '🧑‍🔧',
    idleLines: ['สถานีสูบจ่ายช่วยดันน้ำไปถึงบ้านทุกหลัง', 'หอถังสูงเก็บน้ำไว้บนที่สูง แรงโน้มถ่วงช่วยรักษาแรงดันน้ำในท่อ'],
  },
  {
    id: 'nok', name: 'ช่างนก', role: 'ช่างซ่อมท่อประปา', phase: 4, x: 352, z: 41.2, facing: 0.4,
    character: { preset: 'technician', model: 'technician_young', look: { hairStyle: 'short', hair: '#1d120c', skin: '#d9a679' } },
    portrait: '👷',
    idleLines: ['ท่อแตกเพราะแรงดันกระชาก ดินทรุด หรือท่อเก่า ถ้าเห็นน้ำผุดจากพื้นถนน แจ้งการประปาได้เลย', 'ก่อนซ่อมต้องปิดวาล์วตัดน้ำก่อนเสมอ ไม่งั้นน้ำพุ่งใส่หน้าเลยล่ะ'],
  },
  {
    id: 'somsri', name: 'ป้าสมศรี', role: 'ประธานชุมชน', phase: 4, x: 400, z: 26.5, facing: 0,
    character: { preset: 'citizen', look: { hairStyle: 'gray', hair: '#d9d9d9', skin: '#e9b98c', outer: '#7cb342', headwear: 'none' } },
    portrait: '👵',
    idleLines: ['ชุมชนเราใช้น้ำประปากันทุกบ้าน ต้องช่วยกันดูแลและใช้อย่างประหยัดนะจ๊ะ'],
  },
  {
    id: 'kru_dao', name: 'ครูดาว', role: 'ครูโรงเรียนชุมชน', phase: 4, x: 426, z: 20, facing: 0.3,
    character: { preset: 'citizen', model: 'civil_servant_female', look: { hairStyle: 'bob', hair: '#2a1810', skin: '#f0c39a', outer: '#5c6bc0', headwear: 'none', held: 'clipboard' } },
    portrait: '👩‍🏫',
    idleLines: ['ครูสอนเด็ก ๆ ให้ล้างมือด้วยสบู่ 20 วินาที และปิดก๊อกระหว่างถูสบู่', 'โรงเรียนมีถังเก็บน้ำสำรอง ต้องล้างถังเป็นประจำ'],
  },
  {
    id: 'nurse_jan', name: 'พยาบาลจันทร์', role: 'พยาบาลโรงพยาบาลชุมชน', phase: 4, x: 438.5, z: 42, facing: -0.4,
    character: { preset: 'scientist', model: 'nurse', look: { hairStyle: 'bun', hair: '#1c120c', skin: '#ecbf94', outer: '#e3f2fd', glasses: false, held: 'clipboard' } },
    portrait: '🧑‍⚕️',
    idleLines: ['โรงพยาบาลใช้น้ำสะอาดตลอด 24 ชั่วโมง ทั้งล้างมือ ทำความสะอาดเครื่องมือ และดูแลผู้ป่วย'],
  },
  {
    id: 'lung_sak', name: 'ลุงศักดิ์', role: 'ชาวบ้าน', phase: 4, x: 386.4, z: 38.6, facing: 0,
    character: { preset: 'villager', look: { hairStyle: 'gray', skin: '#d9a679' } },
    portrait: '👴',
    idleLines: ['รถลุงต้องเงาวับทุกวันเลย! เอ๊ะ แต่น้ำไหลทิ้งเยอะไปไหมนะ'],
  },
  {
    id: 'pa_noi', name: 'ป้าน้อย', role: 'ชาวบ้านผู้ดูแลสวน', phase: 4, x: 426.4, z: 57.6, facing: 0,
    character: { preset: 'citizen', model: 'farmer', look: { hairStyle: 'bun', hair: '#3b2416', skin: '#e2ae80', outer: '#ffb74d' } },
    portrait: '👩‍🌾',
    idleLines: ['ป้าชอบดูแลสวนสาธารณะของชุมชน ต้นไม้ช่วยให้อากาศเย็นสบาย'],
  },
  {
    id: 'nong_mew', name: 'น้องเหมียว', role: 'นักเรียน', phase: 4, x: 412.5, z: 44, facing: 2.6,
    character: { preset: 'student', model: 'student_female', look: { hairStyle: 'ponytail', hair: '#3b2416', skin: '#f6cfa5' } },
    portrait: '🧒',
    idleLines: ['หนูปิดก๊อกตอนแปรงฟันแล้วนะ! แม่บอกว่าประหยัดน้ำได้เป็นถังเลย'],
  },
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
  phaseDoneHint: 'เธอทำภารกิจหลักครบทุกภารกิจแล้ว! ลองเล่นภารกิจย่อยที่เหลือ ตามหาหยดน้ำลับ หรือเดินชมชุมชนดูนะ ทำครบทุกภารกิจจะได้ดูฉากจบพิเศษด้วย',
  allDoneHint: 'เธอทำครบทุกภารกิจแล้ว! เปิดภาพอวดเพื่อนได้ทุกเมื่อที่แผงภารกิจ (J)',
  tips: [
    'รู้ไหม? น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป ต้องตรวจวิเคราะห์และฆ่าเชื้อก่อน',
    'ลูกศรสีขาวบนผิวน้ำบอกทิศทางการไหลของน้ำ',
    'แตะแผ่นวงกลมสีฟ้า (Checkpoint) เพื่อบันทึกเกมอัตโนมัติ',
    'กด Shift ค้างไว้เพื่อวิ่ง กด Space เพื่อกระโดด',
  ],
};
