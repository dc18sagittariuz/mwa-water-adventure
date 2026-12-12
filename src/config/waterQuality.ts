/**
 * ข้อมูลคุณภาพน้ำ (ข้อมูลจำลองเพื่อการเรียนรู้ทั้งหมด)
 * ผู้ดูแลระบบสามารถแก้ไขค่าในไฟล์นี้ได้ ห้ามนำไปใช้เป็นค่าควบคุมระบบผลิตน้ำจริง
 */
export const WQ_DATA_IS_SIMULATED = true;

export interface WQParam { id: string; name: string; unit: string; description: string }

export const WQ_PARAMS: WQParam[] = [
  { id: 'turbidity', name: 'ความขุ่น (Turbidity)', unit: 'NTU', description: 'บอกว่ามีอนุภาคเล็ก ๆ เช่น ดินตะกอน ลอยอยู่ในน้ำมากแค่ไหน ยิ่งค่ามาก น้ำยิ่งขุ่น' },
  { id: 'ph', name: 'ความเป็นกรด-ด่าง (pH)', unit: '', description: 'ค่า 7 คือเป็นกลาง ต่ำกว่า 7 เป็นกรด สูงกว่า 7 เป็นด่าง' },
  { id: 'tds', name: 'ของแข็งละลายน้ำ (TDS)', unit: 'mg/L', description: 'ปริมาณสารที่ละลายอยู่ในน้ำ เช่น แร่ธาตุ ซึ่งมองไม่เห็นด้วยตา การกรองทั่วไปลดค่านี้ได้น้อย' },
  { id: 'conductivity', name: 'การนำไฟฟ้า (Conductivity)', unit: 'µS/cm', description: 'น้ำที่มีเกลือแร่ละลายมากจะนำไฟฟ้าได้ดี ใช้ช่วยเฝ้าระวังน้ำเค็มรุกล้ำ' },
  { id: 'chlorine', name: 'คลอรีนอิสระคงเหลือ', unit: 'mg/L', description: 'คลอรีนที่เหลือในน้ำหลังฆ่าเชื้อ ช่วยป้องกันเชื้อโรคระหว่างส่งน้ำ น้ำดิบยังไม่มีการเติมคลอรีน' },
  { id: 'micro', name: 'สถานะจุลชีววิทยา', unit: '', description: 'น้ำดิบจากธรรมชาติอาจมีเชื้อโรค ต้องผ่านการฆ่าเชื้อก่อนจ่ายเป็นน้ำประปา น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป' },
];

export interface WQStage {
  id: string;
  name: string;
  values: Record<string, number | string>;
  note: string;
}

/** ค่าตามจุดต่าง ๆ ใน Phase 1 (แหล่งน้ำดิบ → คลอง → สถานีสูบ) */
export const WQ_STAGES: Record<string, WQStage> = {
  reservoir: {
    id: 'reservoir', name: 'น้ำในอ่างเก็บน้ำ (จำลอง)',
    values: { turbidity: 12, ph: 7.4, tds: 140, conductivity: 220, chlorine: 0, micro: 'อาจพบเชื้อ (ยังไม่ฆ่าเชื้อ)' },
    note: 'น้ำในอ่างนิ่ง ตะกอนจึงตกลงไปบ้าง แต่ยังเป็นน้ำดิบ',
  },
  river: {
    id: 'river', name: 'น้ำดิบในแม่น้ำ (จำลอง)',
    values: { turbidity: 38, ph: 7.2, tds: 168, conductivity: 262, chlorine: 0, micro: 'อาจพบเชื้อ (ยังไม่ฆ่าเชื้อ)' },
    note: 'น้ำไหลพาดินตะกอนมาด้วย จึงขุ่นกว่าน้ำในอ่าง',
  },
  canal: {
    id: 'canal', name: 'น้ำดิบในคลองส่งน้ำ (จำลอง)',
    values: { turbidity: 33, ph: 7.2, tds: 166, conductivity: 259, chlorine: 0, micro: 'อาจพบเชื้อ (ยังไม่ฆ่าเชื้อ)' },
    note: 'คลองส่งน้ำพาน้ำดิบไปยังสถานีสูบ คุณภาพน้ำยังใกล้เคียงแม่น้ำ',
  },
  pumped: {
    id: 'pumped', name: 'น้ำดิบที่สูบไปโรงงาน (จำลอง)',
    values: { turbidity: 31, ph: 7.2, tds: 166, conductivity: 259, chlorine: 0, micro: 'อาจพบเชื้อ (ยังไม่ฆ่าเชื้อ)' },
    note: 'การสูบน้ำแค่ย้ายน้ำไปโรงงาน ยังไม่ได้ทำให้น้ำสะอาด ต้องผ่านการผลิตใน Zone C ก่อน',
  },
};

/** เกณฑ์ตัวอย่างสำหรับ Phase 3 (ข้อมูลจำลอง ต้องแทนที่ด้วยมาตรฐานที่ได้รับการรับรอง) */
export const WQ_SAMPLE_CRITERIA = {
  simulated: true,
  turbidity: { max: 1, unit: 'NTU' },
  ph: { min: 6.5, max: 8.5 },
  tds: { max: 500, unit: 'mg/L' },
  chlorine: { min: 0.2, unit: 'mg/L' },
};
