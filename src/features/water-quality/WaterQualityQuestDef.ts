import type { QuestDef } from '../../config/quests';
import type { GameState } from '../../core/GameState';
import { assess, findCriteria } from './WaterQualityCriteria';
import { paramDef } from './WaterQualityParameters';
import { BOARD_CONFIG } from './WaterQualityConfig';
import { LEARN_TOPIC_IDS, QUEST_ID, SCENARIO, resultsFor, scenarioOutcome, type SampleRecord } from './WaterQualityScenario';

/** ผลประเมินของฉาก (คำนวณจากค่าในไฟล์ scenario + เกณฑ์ กปน. 2565 ไม่ได้เขียนคำตอบไว้ตายตัว) */
const fullRecord = (locationId: string): SampleRecord => ({
  sampleId: '', locationId, collectedAt: '', sampleType: SCENARIO.sampleType, status: 'lab_done', fieldTestedAt: 'x',
  lab: { physical: 'x', chemical: 'x', micro: 'x' },
});
export const OUTCOME = scenarioOutcome((loc, pid) => {
  const r = resultsFor(loc, fullRecord(loc.locationId)).find((x) => x.parameterId === pid);
  return assess(r, findCriteria('simulation', pid, SCENARIO.sampleType));
});
const issues = OUTCOME.filter((o) => o.outside.length);

function readyLines(): string[] {
  const lines = ['กลับมาแล้วเหรอจ๊ะ! ผลตรวจทั้ง 3 บ้านเป็นยังไงบ้าง ป้าอยากรู้มากเลย'];
  if (!issues.length) {
    lines.push('ตัวอย่างที่ตรวจทั้ง 3 จุด มีผลอยู่ในเกณฑ์ที่กำหนดสำหรับพารามิเตอร์ที่ตรวจแล้ว (เกณฑ์น้ำประปาของ กปน.)');
  } else {
    const ok = OUTCOME.filter((o) => !o.outside.length).map((o) => o.loc.name);
    if (ok.length) lines.push(`${ok.join(' และ ')} มีผลอยู่ในเกณฑ์ที่กำหนดสำหรับพารามิเตอร์ที่ตรวจแล้ว (เกณฑ์น้ำประปาของ กปน.)`);
    for (const o of issues) {
      const names = o.outside.map((p) => paramDef(p)!.nameTh).join(', ');
      lines.push(`แต่ตัวอย่างจาก${o.loc.name} ค่า${names} ไม่อยู่ในเกณฑ์ที่กำหนด`);
    }
    lines.push('หนูอธิบายให้ป้าฟังว่า แบบนี้ต้องแจ้งเจ้าหน้าที่การประปาก่อน ให้เจ้าหน้าที่ตรวจหาสาเหตุ เช่น น้ำค้างในท่อปลายสายนานเกินไป หรือท่อในบ้านมีปัญหา');
    lines.push('แล้วต้องเก็บตัวอย่างซ้ำอย่างถูกวิธี เช่น ปล่อยน้ำทิ้งสักครู่ก่อนเก็บ เพื่อยืนยันผลอีกครั้ง ไม่ด่วนสรุปจากการตรวจครั้งเดียว');
  }
  lines.push('และป้าจำไว้แล้วนะ ผลที่อยู่ในเกณฑ์ของบางพารามิเตอร์ ยังบอกไม่ได้ว่าน้ำปลอดภัยสำหรับดื่มทุกด้าน ต้องดูผลการตรวจหลายพารามิเตอร์ร่วมกัน');
  lines.push('ขอบใจมากนะจ๊ะ หนูเป็นผู้พิทักษ์คุณภาพน้ำของชุมชนเราแล้ว! (ค่าผลตรวจทั้งหมดเป็นข้อมูลจำลองในเกม)');
  return lines;
}

const taps = SCENARIO.locations.map((l) => [l.tap.x, l.tap.z] as [number, number]);
/** ตัวอย่างของบ้านที่ i (ลำดับเดียวกับ markers ของก๊อก) */
const sampleAt = (st: GameState, i: number) =>
  (st.data as { waterQuality?: { samples?: Record<string, SampleRecord> } }).waterQuality?.samples?.[SCENARIO.locations[i]?.locationId ?? ''];
/** ห้องปฏิบัติการตามลำดับ markers ของขั้น lab */
const LAB_ORDER = ['physical', 'chemical', 'micro'] as const;
const boardFront: [number, number] = [BOARD_CONFIG.position.x, BOARD_CONFIG.position.z + 2];

/** ภารกิจย่อย "นักสำรวจคุณภาพน้ำชุมชน" — ใช้ Quest Engine เดิม (src/quests/QuestManager.ts) */
export const COMMUNITY_WQ_QUEST: QuestDef = {
  id: QUEST_ID, number: 0, title: 'Water Quality Explorer', titleTh: 'นักสำรวจคุณภาพน้ำชุมชน', phase: 4, kind: 'side',
  giver: 'somsri', requires: ['q12'],
  summary: 'ช่วยป้าสมศรีตรวจคุณภาพน้ำ 3 บ้านในชุมชน ตั้งแต่เรียนรู้ที่ป้ายแผนที่ เก็บตัวอย่าง ตรวจภาคสนาม ส่งห้องปฏิบัติการ อัปเดตแผนที่จำลอง และรายงานผล (ไม่บังคับ • ข้อมูลจำลอง)',
  startItems: [{ id: 'sample_bottle', count: 3 }, { id: 'water_passport', count: 1 }],
  objectives: [
    { id: 'board', type: 'interact', target: 'wq_board_learn', count: 1, text: 'อ่านความรู้บนป้ายแผนที่คุณภาพน้ำให้ครบ', hint: 'ป้ายแผนที่คุณภาพน้ำตั้งอยู่กลางลานชุมชน กด E (หรือแตะ) แล้วเปิดอ่านหัวข้อความรู้ให้ครบทุกหัวข้อ', markers: [boardFront],
      // อ่านครบไปก่อนรับภารกิจก็นับ (ไม่เช่นนั้นจะค้าง เพราะหัวข้อที่อ่านแล้วกดซ้ำไม่ได้)
      credit: (st) => {
        const learned = (st.data as { waterQuality?: { learned?: string[] } }).waterQuality?.learned ?? [];
        return LEARN_TOPIC_IDS.every((id) => learned.includes(id)) ? 1 : 0;
      } },
    { id: 'samples', type: 'interact', target: 'wq_house_sample', after: ['board'], count: 3, text: 'เก็บตัวอย่างน้ำจากก๊อก', hint: 'ใช้ขวดเก็บตัวอย่างที่ก๊อกหน้าบ้านป้าสมศรี บ้านป้าฝน และบ้านป้าน้อย (ดูจุดบนแผนที่)', markers: taps,
      markerDone: (st, i) => !!sampleAt(st, i) },
    { id: 'field', type: 'interact', target: 'wq_field_test', after: ['board'], count: 3, text: 'ตรวจภาคสนามด้วย Water Scanner', hint: 'หลังเก็บตัวอย่าง ตรวจภาคสนามที่ก๊อกเดิมด้วย Water Scanner (เครื่องมือสมมติในเกม)', markers: taps,
      markerDone: (st, i) => !!sampleAt(st, i)?.fieldTestedAt },
    { id: 'deliver', type: 'interact', target: 'wq_lab_deliver', after: ['field'], count: 1, text: 'ส่งตัวอย่างให้คุณต้นที่ห้องปฏิบัติการ (Zone D)', hint: 'คุณต้นอยู่ในห้องจุลชีววิทยา ฝั่งขวาสุดของศูนย์ห้องปฏิบัติการ Zone D', markers: [[292.6, 16.5]] },
    { id: 'lab', type: 'interact', target: 'wq_lab_room', after: ['deliver'], count: 3, text: 'ตรวจวิเคราะห์ในห้องกายภาพ เคมี และจุลชีววิทยา', hint: 'ใช้โต๊ะตรวจทั้ง 3 ห้องในศูนย์ห้องปฏิบัติการ Zone D กับตัวอย่าง F1–F3', markers: [[257, 14.4], [273, 14.4], [290, 14.4]],
      // แต่ละห้องตรวจตัวอย่างทั้ง 3 บ้านพร้อมกัน: ห้องที่ตรวจแล้วหายจากแผนที่ทันที
      markerDone: (st, i) => {
        const recs = SCENARIO.locations.map((_, k) => sampleAt(st, k)).filter((r): r is SampleRecord => !!r);
        return recs.length > 0 && recs.every((r) => !!r.lab?.[LAB_ORDER[i]]);
      } },
    { id: 'map', type: 'interact', target: 'wq_map_update', after: ['lab'], count: 1, text: 'อัปเดตผลลงแผนที่จำลองที่ป้ายแผนที่', hint: 'กลับไปที่ป้ายแผนที่คุณภาพน้ำกลางลานชุมชน Zone F แล้วบันทึกผลลงแผนที่จำลอง', markers: [boardFront] },
    { id: 'return', type: 'return', target: 'somsri', text: 'รายงานผลให้ป้าสมศรี', hint: 'ป้าสมศรียืนอยู่หน้าบ้านริมลานชุมชน', markers: [[400, 26.5]] },
  ],
  rewards: { xp: 150, coins: 100, achievement: 'community_water_guardian', items: [{ id: 'wq_knowledge_card', count: 1 }] },
  dialogue: {
    offer: [
      'น้ำประปาที่บ้านป้าดูใสสะอาดดี แต่ป้าอยากรู้ว่าคุณภาพน้ำเป็นอย่างไรจริง ๆ หนูช่วยตรวจสอบให้หน่อยได้ไหมจ๊ะ?',
      'ป้าเตรียมขวดเก็บตัวอย่างไว้ให้ 3 ขวด สำหรับบ้านป้า บ้านป้าฝน และบ้านป้าน้อย',
      'เริ่มจากไปดูป้ายแผนที่คุณภาพน้ำกลางลานก่อนนะ ที่นั่นมีความรู้ที่ต้องใช้',
    ],
    progress: ['เป็นยังไงบ้างจ๊ะ? ทำตามขั้นตอนทีละอย่างนะ เก็บตัวอย่าง ตรวจภาคสนาม แล้วส่งห้องปฏิบัติการ', 'ผลตรวจจริงต้องมาจากการตรวจวิเคราะห์ ดูด้วยตาอย่างเดียวไม่ได้นะ'],
    ready: readyLines(),
    done: ['ป้าเล่าเรื่องการตรวจคุณภาพน้ำให้เพื่อนบ้านฟังแล้ว ทุกคนตื่นเต้นกันใหญ่เลย', 'ดูผลบนป้ายแผนที่กลางลานได้เสมอนะจ๊ะ'],
  },
  knowledge: [
    'การรู้คุณภาพน้ำต้องเก็บตัวอย่างและตรวจวิเคราะห์หลายพารามิเตอร์ น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป',
    'การตรวจเชื้อโคลิฟอร์มและ E. coli ต้องเพาะเชื้อและบ่ม ใช้เวลาประมาณหนึ่งวันขึ้นไป',
    'ถ้าผลตรวจไม่อยู่ในเกณฑ์ ต้องแจ้งเจ้าหน้าที่ ตรวจหาสาเหตุ และเก็บตัวอย่างซ้ำอย่างเหมาะสม',
  ],
};
