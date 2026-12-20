/**
 * การตั้งค่าตัวละคร (Character Config)
 *
 * แยก "โมเดลที่มองเห็น" ออกจาก "Collider/Controller" อย่างชัดเจน:
 * - modelPath / scale / rotation / offset / clips ใช้กับไฟล์ GLB ภายนอก (ถ้ามี)
 * - look ใช้สร้างตัวละครสำรองแบบ procedural ระหว่างที่ยังไม่มีไฟล์ GLB
 * - walkSpeed / runSpeed / height / collider ใช้กับระบบควบคุมและการชน
 *
 * การเปลี่ยนเป็นโมเดล GLB จริง: วางไฟล์ไว้ที่ public/assets/characters/<id>.glb
 * แล้วเพิ่มชื่อใน public/assets/characters/manifest.json (ดู docs/CHARACTERS.md)
 */

/** ชื่อแอนิเมชันเชิงตรรกะที่เกมใช้ (map ไปเป็นชื่อคลิปใน GLB ผ่าน clips) */
export type AnimName =
  | 'idle' | 'walk' | 'run'
  | 'jumpStart' | 'jumpLoop' | 'land' | 'turn'
  | 'wave' | 'talk' | 'pickup' | 'inspect' | 'celebrate' | 'interact';

export const ANIM_NAMES: AnimName[] = ['idle', 'walk', 'run', 'jumpStart', 'jumpLoop', 'land', 'turn', 'wave', 'talk', 'pickup', 'inspect', 'celebrate', 'interact'];

/** ท่าที่เล่นครั้งเดียวแล้วกลับไปท่าเคลื่อนที่ */
export type OneShot = 'wave' | 'pickup' | 'inspect' | 'celebrate' | 'interact' | 'land' | 'jumpStart';

export type HairStyle = 'short' | 'messy' | 'ponytail' | 'bun' | 'bob' | 'gray' | 'long';
export type Outfit = 'uniform' | 'labcoat' | 'vest' | 'polo' | 'casual' | 'cardigan' | 'elder' | 'coverall';
export type Headwear = 'helmet' | 'cap' | 'none' | 'sunhat' | 'flatcap';
export type HeldProp = 'none' | 'tablet' | 'radio' | 'bottle' | 'clipboard' | 'tote';

/** รูปลักษณ์ของตัวละครสำรอง (procedural) */
export interface CharacterLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  eyes: string;
  shirt: string;
  /** สีแขนเสื้อ/แผงไหล่ (เสื้อทูโทน) */
  shirtAccent: string;
  pants: string;
  shoes: string;
  outfit: Outfit;
  /** สีเสื้อกั๊ก / เสื้อกาวน์ / ลายเสื้อ */
  outer?: string;
  headwear: Headwear;
  headwearColor: string;
  /** โลโก้หยดน้ำบนหมวก */
  logo?: boolean;
  glasses?: boolean;
  backpack?: string;
  badge?: boolean;
  beltBottle?: boolean;
  /** ของที่ถือไว้ในมือซ้ายตลอดเวลา */
  held?: HeldProp;
  /** ขนาดตัว (1 = ปกติ) */
  build?: number;
  /** ผู้ใหญ่ตัวสูงกว่าเล็กน้อย */
  heightScale?: number;
  mustache?: boolean;
  /** กางเกงขาสั้น (นักเรียน ประชาชน) */
  shorts?: boolean;
  /** แถบสะท้อนแสงที่ขากางเกง/แขนเสื้อ */
  reflective?: boolean;
  /** กระเป๋าสะพายข้าง */
  shoulderBag?: string;
  /** ไฟฉายติดหมวก */
  headlamp?: boolean;
  /** เข็มขัดเครื่องมือ */
  toolBelt?: boolean;
  /** ถุงมือ (สีมือ) */
  gloves?: string;
  /** นาฬิกาข้อมือ */
  watch?: boolean;
  /** ถุงเท้า (โผล่ใต้กางเกงขาสั้น) */
  socks?: string;
}

export interface CharacterConfig {
  id: string;
  /** ชื่อโมเดลใน manifest ถ้าไม่ใช้ id (ดู CharacterRef.model) */
  modelKey?: string;
  /** path ของไฟล์ GLB (relative กับ base ของเว็บ) */
  modelPath: string;
  /** ปรับขนาด/หมุน/เลื่อนโมเดล GLB ให้เท้าอยู่ที่พื้นและหันไปทาง +Z */
  scale: number;
  /** ปรับขนาดโมเดล GLB ให้สูงเท่า height อัตโนมัติ (ใช้แทน scale) */
  fitHeight?: boolean;
  rotation: [number, number, number];
  offset: [number, number, number];
  /** ชื่อคลิปใน GLB สำหรับแต่ละท่า (ถ้าไม่มีคลิปนั้น ระบบจะใช้ท่าใกล้เคียง) */
  clips: Partial<Record<AnimName, string>>;
  /** ความเร็ว (m/s) ที่คลิป walk/run ถูกทำมา ใช้ปรับ timeScale ให้เท้าไม่ไถล */
  clipSpeeds: { walk: number; run: number };
  /** ชื่อกระดูกหัว (สำหรับหันมองผู้เล่น) และกระดูกราก (ลบ root motion) */
  headBone?: string;
  rootBone?: string;
  /** morph target สำหรับกะพริบตา (ถ้ามี) */
  blinkMorph?: string;
  walkSpeed: number;
  runSpeed: number;
  /** ความสูงของตัวละคร (เมตร) ใช้วางป้ายชื่อและจุดโฟกัสกล้อง */
  height: number;
  collider: { radius: number; height: number };
  /** รูปลักษณ์ตัวละครสำรอง */
  look: CharacterLook;
  /** ป้ายกำกับว่าเป็นตัวละครชั่วคราว */
  fallbackLabel: string;
}

/** คลิปมาตรฐาน (ตั้งชื่อตามนี้ใน Blender จะไม่ต้องแก้ config) */
const DEFAULT_CLIPS: CharacterConfig['clips'] = {
  idle: 'Idle', walk: 'Walk', run: 'Run', jumpStart: 'JumpStart', jumpLoop: 'JumpLoop', land: 'Land', turn: 'Turn',
  wave: 'Wave', talk: 'Talking', pickup: 'PickUp', inspect: 'InspectSample', celebrate: 'Celebrate', interact: 'Interact',
};

function base(id: string, look: CharacterLook, extra: Partial<CharacterConfig> = {}): CharacterConfig {
  return {
    id,
    modelPath: `assets/characters/${id}.glb`,
    scale: 1, fitHeight: true, rotation: [0, 0, 0], offset: [0, 0, 0],
    clips: { ...DEFAULT_CLIPS },
    clipSpeeds: { walk: 1.6, run: 4.5 },
    headBone: 'Head', rootBone: 'Hips', blinkMorph: 'Blink',
    walkSpeed: 5, runSpeed: 9,
    height: 2.0,
    collider: { radius: 0.42, height: 2.2 },
    look,
    fallbackLabel: 'ตัวละครชั่วคราว (procedural) รอไฟล์ GLB',
    ...extra,
  };
}

/**
 * ตัวละครหลัก (preset) ตามภาพอ้างอิง Character Lineup ของผู้ใช้
 * 5 แบบแรกมี path GLB เตรียมไว้ (player, scientist, engineer, operator, villager)
 * แบบที่เหลือเป็นรูปแบบเพิ่มเติมที่ใช้ตัวละครสำรองได้ทันที
 */
export const CHARACTER_CONFIGS: Record<string, CharacterConfig> = {
  // เจ้าหน้าที่ฝึกหัด (ผู้เล่น): หมวกนิรภัยเหลือง เสื้อฟ้า กางเกงคาร์โกกรมท่าแถบสะท้อนแสง กระเป๋าสะพายข้าง ขวดเก็บตัวอย่างน้ำ
  player: base('player', {
    skin: '#f6cfa5', hair: '#3b2416', hairStyle: 'messy', eyes: '#6b3b1e',
    shirt: '#5b9ee6', shirtAccent: '#78b2ee', pants: '#1f2c52', shoes: '#4a3022',
    outfit: 'uniform', headwear: 'helmet', headwearColor: '#ffc62e', logo: true,
    shoulderBag: '#2e3440', badge: true, beltBottle: true, reflective: true, watch: true,
  }, {
    // โมเดล Thai Engineer (SkinnedMesh) มีคลิป Walking/Running ส่วนท่ายืนและกระโดดสร้างจากคลิปเดิน/วิ่ง (GLBCharacter.synthesizeMissing)
    clips: { ...DEFAULT_CLIPS, walk: 'Walking', run: 'Running' },
    clipSpeeds: { walk: 2.6, run: 5.2 },
    // SkinnedMesh: กล่องขอบเขตตอนโหลดคำนวณจากกระดูกไม่ได้ จึงกำหนดสเกลเอง (โมเดลสูง 1.4 m → 2.0 m เท่าตัวละครอื่น)
    fitHeight: false, scale: 2.0 / 1.4,
  }),
  // เจ้าหน้าที่ฝึกหัด (ผู้เล่นหญิง): ตัวเลือกตัวละครผู้เล่น
  player_female: base('player_female', {
    skin: '#f6cfa5', hair: '#4a2a18', hairStyle: 'ponytail', eyes: '#6b3b1e',
    shirt: '#5b9ee6', shirtAccent: '#78b2ee', pants: '#1f2c52', shoes: '#4a3022',
    outfit: 'uniform', headwear: 'helmet', headwearColor: '#ffc62e', logo: true,
    shoulderBag: '#2e3440', badge: true, beltBottle: true, reflective: true, watch: true,
  }, {
    // โมเดล Thai Engineer Female (SkinnedMesh) มีคลิป Walking/Running แบบเดียวกับผู้เล่นชาย ท่ายืนและกระโดดสร้างจากคลิปเดิน/วิ่ง
    clips: { ...DEFAULT_CLIPS, walk: 'Walking', run: 'Running' },
    clipSpeeds: { walk: 2.6, run: 5.2 },
    // SkinnedMesh: วัดความสูงตอนโหลดไม่ได้ จึงกำหนดสเกลเอง (โมเดลสูง 1.4 m → 2.0 m)
    fitHeight: false, scale: 2.0 / 1.4,
  }),
  // เจ้าหน้าที่แหล่งน้ำดิบ (Zone A)
  source_officer: base('source_officer', {
    skin: '#e9b98c', hair: '#3a2416', hairStyle: 'ponytail', eyes: '#3d2412',
    shirt: '#4f8fd6', shirtAccent: '#6aa6e6', pants: '#1f2c52', shoes: '#3a2a22',
    outfit: 'uniform', headwear: 'cap', headwearColor: '#2d8a4e', logo: true, held: 'clipboard', badge: true, reflective: true,
  }, { height: 2.05 }),
  // เจ้าหน้าที่ระบบจ่ายน้ำ (Zone E)
  distribution_officer: base('distribution_officer', {
    skin: '#e9b98c', hair: '#1d120c', hairStyle: 'short', eyes: '#3d2412',
    shirt: '#22336b', shirtAccent: '#2b3f80', pants: '#1f2c52', shoes: '#3a2a22',
    outfit: 'uniform', headwear: 'cap', headwearColor: '#2d55b8', logo: true, held: 'tablet', badge: true, reflective: true,
  }, { height: 2.05 }),
  // นักวิทยาศาสตร์: ผมหางม้า แว่นตา เสื้อกาวน์ เสื้อฟ้า ถือขวดตัวอย่าง
  scientist: base('scientist', {
    skin: '#f6d0ab', hair: '#4a2a18', hairStyle: 'ponytail', eyes: '#5a3018',
    shirt: '#5b9ee6', shirtAccent: '#f5f7fa', pants: '#2a356a', shoes: '#eef1f6',
    outfit: 'labcoat', outer: '#f5f7fa', headwear: 'none', headwearColor: '#ffffff', glasses: true, badge: true, held: 'bottle', watch: true,
  }, { height: 2.05 }),
  // วิศวกร: หมวกนิรภัยขาว เสื้อกั๊กสะท้อนแสงเหลือง ถือแท็บเล็ต
  engineer: base('engineer', {
    skin: '#f0c39a', hair: '#2a1a10', hairStyle: 'short', eyes: '#4a2a14',
    shirt: '#25356b', shirtAccent: '#2e4180', pants: '#1f2c52', shoes: '#4a3022',
    outfit: 'vest', outer: '#ffd21f', headwear: 'helmet', headwearColor: '#f4f6f8', logo: true, held: 'tablet', badge: true, reflective: true,
  }, { height: 2.05 }),
  // เจ้าหน้าที่ผลิตน้ำ: หมวกแก๊ปน้ำเงิน ชุดกรมท่าแถบสะท้อนแสง ถุงมือ วิทยุสื่อสาร
  operator: base('operator', {
    skin: '#e2ae80', hair: '#1d120c', hairStyle: 'short', eyes: '#3d2412',
    shirt: '#22336b', shirtAccent: '#2b3f80', pants: '#1f2c52', shoes: '#3a2a22',
    outfit: 'uniform', headwear: 'cap', headwearColor: '#2d55b8', logo: true, held: 'radio', badge: true, reflective: true, gloves: '#b8bec8', mustache: true,
  }, { height: 2.05 }),
  // ช่างซ่อมบำรุง: หมวกเหลืองติดไฟฉาย ชุดหมีสีน้ำเงิน เข็มขัดเครื่องมือ
  technician: base('technician', {
    skin: '#ecbf94', hair: '#2a1a10', hairStyle: 'messy', eyes: '#4a2a14',
    shirt: '#2f57b0', shirtAccent: '#3a66c4', pants: '#2f57b0', shoes: '#3a2a22',
    outfit: 'coverall', headwear: 'helmet', headwearColor: '#ffc62e', logo: false, headlamp: true, toolBelt: true, reflective: true,
  }, { height: 2.0 }),
  // ประชาชนผู้ใช้น้ำ: หมวกปีกกว้าง เสื้อคลุมชมพู กางเกงยีนส์ขาสั้น ถุงผ้า
  citizen: base('citizen', {
    skin: '#f6d0ab', hair: '#5a3420', hairStyle: 'long', eyes: '#5a3018',
    shirt: '#fbfbf7', shirtAccent: '#f6b8c8', pants: '#7fa6d6', shoes: '#f4a6bd',
    outfit: 'cardigan', outer: '#f6b8c8', headwear: 'sunhat', headwearColor: '#ecd6a6', held: 'tote', shorts: true, socks: '#ffffff',
  }, { height: 1.95 }),
  // นักเรียน: เสื้อนักเรียนขาว กางเกงขาสั้นกรมท่า เป้
  student: base('student', {
    skin: '#f0c39a', hair: '#24160e', hairStyle: 'messy', eyes: '#3d2412',
    shirt: '#f3f6fb', shirtAccent: '#f3f6fb', pants: '#24306a', shoes: '#22252b',
    outfit: 'polo', headwear: 'none', headwearColor: '#ffffff', backpack: '#2d4f9a', shorts: true, socks: '#ffffff',
  }, { height: 1.85 }),
  // ชุมชน/ผู้สูงอายุ: หมวกแก๊ปแบน แว่นกลม หนวดขาว เสื้อกั๊กน้ำตาลทับเสื้อลายสก็อต
  villager: base('villager', {
    skin: '#e6b48a', hair: '#e8e8e8', hairStyle: 'gray', eyes: '#3d2412',
    shirt: '#d9c6a8', shirtAccent: '#b9a27c', pants: '#7a7266', shoes: '#4e342e',
    outfit: 'elder', outer: '#6d4a2e', headwear: 'flatcap', headwearColor: '#cdbb98', glasses: true, mustache: true,
  }, { height: 1.95 }),
};

/**
 * ตัวละครต่อ NPC: ใช้แบบหลัก (preset) แล้วปรับรายละเอียดหน้าตา/ทรงผม/สีชุด
 * NPC ทุกตัวจึงมีสไตล์เดียวกัน แต่แยกกันได้ด้วยทรงผม ใบหน้า ชุด และอุปกรณ์
 */
export interface CharacterRef {
  preset: keyof typeof CHARACTER_CONFIGS | string;
  look?: Partial<CharacterLook>;
  /** ชื่อโมเดลใน manifest.json ที่จะใช้แทนโมเดลของ preset (เช่น NPC หญิงที่ใช้ preset ช่างเดียวกัน) */
  model?: string;
}

export function resolveConfig(ref: CharacterRef): CharacterConfig {
  const c = CHARACTER_CONFIGS[ref.preset] ?? CHARACTER_CONFIGS.villager;
  return { ...c, look: { ...c.look, ...(ref.look ?? {}) }, ...(ref.model ? { modelKey: ref.model } : {}) };
}

/** รายการตัวละครที่หน้า Character Preview แสดง */
export const PREVIEW_CHARACTERS: { label: string; ref: CharacterRef }[] = [
  { label: 'เจ้าหน้าที่ฝึกหัด (ผู้เล่น)', ref: { preset: 'player' } },
  { label: 'เจ้าหน้าที่ฝึกหัด (ผู้เล่นหญิง)', ref: { preset: 'player_female' } },
  { label: 'เจ้าหน้าที่แหล่งน้ำ (พี่ธารา)', ref: { preset: 'source_officer' } },
  { label: 'เจ้าหน้าที่ระบบจ่ายน้ำ (พี่ประสิทธิ์)', ref: { preset: 'distribution_officer' } },
  { label: 'นักวิทยาศาสตร์ (ดร.ใสใจ)', ref: { preset: 'scientist' } },
  { label: 'วิศวกร (วิศวกรนที)', ref: { preset: 'engineer' } },
  { label: 'เจ้าหน้าที่ผลิตน้ำ (พี่กมล)', ref: { preset: 'operator' } },
  { label: 'ช่างซ่อมบำรุง (ช่างสมชาย)', ref: { preset: 'technician' } },
  { label: 'ช่างซ่อมบำรุงระบบกรอง (ช่างแก้ว)', ref: { preset: 'technician', model: 'technician_female' } },
  { label: 'ประชาชน (ป้าฝน)', ref: { preset: 'citizen' } },
  { label: 'นักเรียน (น้องภู)', ref: { preset: 'student' } },
  { label: 'ชุมชน (ลุงบุญมี)', ref: { preset: 'villager' } },
];
