import { loadCharacterManifest } from '../characters/Character';
import { ACHIEVEMENTS } from '../config/achievements';
import { QUESTS } from '../config/quests';
import { playCinematic } from './Cinematic';
import { openFinaleScreen } from './FinaleScreen';

/**
 * ดูฉากจบและภาพแชร์โดยไม่ต้องเล่นครบทุกภารกิจ (เปิดด้วย index.html?finale หรือ ?finale=female สำหรับตัวละครหญิง)
 * ตัวเลขบนภาพเป็นค่าตัวอย่าง
 */
export async function showFinalePreview() {
  await loadCharacterManifest();
  const n = QUESTS.length;
  const playerPreset = new URLSearchParams(location.search).get('finale') === 'female' ? 'player_female' : 'player';
  const run = async () => {
    await playCinematic('finale', { playerPreset });
    openFinaleScreen({
      stats: { quests: n, questTotal: n, score: 45600, badges: 22, badgeTotal: ACHIEVEMENTS.length, playTime: 7500 },
      playerPreset, outfit: {}, onReplay: () => void run(),
    });
  };
  await run();
}
