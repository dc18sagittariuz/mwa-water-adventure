import { loadCharacterManifest } from '../characters/Character';
import { ACHIEVEMENTS } from '../config/achievements';
import { QUESTS } from '../config/quests';
import { playCinematic } from './Cinematic';
import { openFinaleScreen } from './FinaleScreen';

/**
 * ดูฉากจบและภาพแชร์โดยไม่ต้องเล่นครบทุกภารกิจ (เปิดด้วย index.html?finale)
 * ตัวเลขบนภาพเป็นค่าตัวอย่าง
 */
export async function showFinalePreview() {
  await loadCharacterManifest();
  const n = QUESTS.length;
  const run = async () => {
    await playCinematic('finale');
    openFinaleScreen({
      stats: { quests: n, questTotal: n, score: 45600, badges: 22, badgeTotal: ACHIEVEMENTS.length, playTime: 7500 },
      playerPreset: 'player', outfit: {}, onReplay: () => void run(),
    });
  };
  await run();
}
