import { bus } from '../core/EventBus';
import type { QuestManager } from '../quests/QuestManager';
import { analytics, textHash } from './Analytics';

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** ต่อเหตุการณ์ในเกมเข้ากับระบบสถิติ (ไม่ส่งอะไรถ้าไม่ได้ตั้ง URL หลังบ้าน) */
export function connectAnalytics(quests: QuestManager, activeQuest: () => string | null) {
  bus.on('quest:accepted', (e) => analytics.track('accept', e.quest));
  bus.on('quest:completed', (e) => analytics.track('quest', e.quest));
  // ขั้นตอนย่อยในภารกิจ: ใช้หาว่าผู้เล่นค้างอยู่ที่ขั้นไหน
  const onProgress = (e: { quest: string }) => {
    const q = quests.def(e.quest);
    for (const o of q?.objectives ?? []) if (quests.isObjectiveDone(q.id, o.id)) analytics.trackOnce('step', `${q.id}:${o.id}`);
  };
  bus.on('quest:updated', onProgress);
  bus.on('quest:ready', onProgress);
  bus.on('quiz:answer', (e) => {
    const question = plain(e.question);
    const id = textHash(question);
    const quest = activeQuest() ?? 'none';
    const detail = `${quest}:${id}:${e.index}:${e.correct ? 1 : 0}`;
    // ส่งครั้งเดียวต่อ (คำถาม, ตัวเลือก) ต่อรอบการเล่น กันกดรัว
    analytics.trackOnce('answer', detail, `${question.slice(0, 140)} \u27EB ${plain(e.option).slice(0, 55)}`);
  });
}
