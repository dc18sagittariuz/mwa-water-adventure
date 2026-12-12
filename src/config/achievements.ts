export interface AchievementDef { id: string; name: string; icon: string; description: string }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_day', name: 'วันแรกของการทำงาน', icon: '👷', description: 'พูดคุยกับหัวหน้าศูนย์ควบคุมการผลิตน้ำ' },
  { id: 'river_saver', name: 'ผู้รักษ์แม่น้ำ', icon: '🌿', description: 'สำเร็จภารกิจ Save the River' },
  { id: 'flow_master', name: 'นักนำทางสายน้ำ', icon: '🧭', description: 'สำเร็จภารกิจ Follow the Water' },
  { id: 'pump_operator', name: 'ผู้ควบคุมเครื่องสูบน้ำ', icon: '⚙️', description: 'สำเร็จภารกิจ Start the Pump' },
  { id: 'sampler', name: 'นักเก็บตัวอย่าง', icon: '🧪', description: 'เก็บตัวอย่างน้ำดิบได้สำเร็จ' },
  { id: 'drop_hunter', name: 'นักล่าหยดน้ำ', icon: '💧', description: 'ค้นพบหยดน้ำลับครบทุกหยดใน Zone A และ B' },
  { id: 'explorer', name: 'นักเดินทาง', icon: '🚩', description: 'ไปถึง Checkpoint ครบทุกจุดใน Phase 1' },
];
