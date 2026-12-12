export interface AchievementDef { id: string; name: string; icon: string; description: string }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_day', name: 'วันแรกของการทำงาน', icon: '👷', description: 'พูดคุยกับหัวหน้าศูนย์ควบคุมการผลิตน้ำ' },
  { id: 'river_saver', name: 'ผู้รักษ์แม่น้ำ', icon: '🌿', description: 'สำเร็จภารกิจ Save the River' },
  { id: 'flow_master', name: 'นักนำทางสายน้ำ', icon: '🧭', description: 'สำเร็จภารกิจ Follow the Water' },
  { id: 'pump_operator', name: 'ผู้ควบคุมเครื่องสูบน้ำ', icon: '⚙️', description: 'สำเร็จภารกิจ Start the Pump' },
  { id: 'sampler', name: 'นักเก็บตัวอย่าง', icon: '🧪', description: 'เก็บตัวอย่างน้ำดิบได้สำเร็จ' },
  { id: 'drop_hunter', name: 'นักล่าหยดน้ำ', icon: '💧', description: 'ค้นพบหยดน้ำลับครบทุกหยดใน Zone A และ B' },
  { id: 'explorer', name: 'นักเดินทาง', icon: '🚩', description: 'ไปถึง Checkpoint ครบทุกจุด' },
  { id: 'lab_detective', name: 'นักสืบน้ำดิบ', icon: '🔬', description: 'สำเร็จภารกิจ Raw Water Detective' },
  { id: 'jar_master', name: 'มือหนึ่งจาร์เทสต์', icon: '⚗️', description: 'สำเร็จภารกิจ Jar Test Challenge' },
  { id: 'sed_master', name: 'เซียนการตกตะกอน', icon: '🌀', description: 'สำเร็จภารกิจ Sedimentation Master' },
  { id: 'filter_builder', name: 'นักสร้างถังกรอง', icon: '🧱', description: 'สำเร็จภารกิจ Filter Builder' },
  { id: 'germ_defender', name: 'ผู้พิชิตเชื้อโรค', icon: '🛡️', description: 'สำเร็จภารกิจ Germ Defender' },
  { id: 'lab_scientist', name: 'นักวิทยาศาสตร์คุณภาพน้ำ', icon: '🧫', description: 'สำเร็จภารกิจ Water Quality Scientist' },
  { id: 'clear_ready', name: 'ผู้ตรวจน้ำใสพร้อมส่ง', icon: '🚰', description: 'สำเร็จภารกิจ Clear Water Ready' },
  { id: 'smart_scientist', name: 'นักวิทย์ช่างสังเกต', icon: '🔭', description: 'ค้นพบเครื่องมือวิทยาศาสตร์ที่ซ่อนอยู่ครบ 5 ชิ้น' },
];
