export interface LevelDef { level: number; xp: number; title: string; titleTh: string }

/** ระดับผู้เล่นและ XP ขั้นต่ำของแต่ละระดับ (Water Guardian ตั้งใจให้ได้เมื่อจบเกมครบทุก Phase) */
export const LEVELS: LevelDef[] = [
  { level: 1, xp: 0, title: 'Water Trainee', titleTh: 'ผู้ฝึกหัดด้านน้ำ' },
  { level: 2, xp: 100, title: 'River Explorer', titleTh: 'นักสำรวจสายน้ำ' },
  { level: 3, xp: 300, title: 'Water Operator', titleTh: 'ผู้ควบคุมระบบน้ำ' },
  { level: 4, xp: 700, title: 'Water Scientist', titleTh: 'นักวิทยาศาสตร์ด้านน้ำ' },
  { level: 5, xp: 1200, title: 'Water Engineer', titleTh: 'วิศวกรด้านน้ำ' },
  { level: 6, xp: 2400, title: 'Water Guardian', titleTh: 'ผู้พิทักษ์สายน้ำ' },
];
