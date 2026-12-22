import { describe, expect, it } from 'vitest';
import { QuestManager } from '../QuestManager';
import { GameState } from '../../core/GameState';
import { Progression } from '../../core/Progression';
import { Inventory } from '../../inventory/Inventory';
import { newSaveData, type SaveData } from '../../save/SaveManager';
import { NPCS } from '../../config/npcs';
import { VILLAGER_QUESTIONS } from '../../config/villagerQuestions';

function boot(d: SaveData) {
  const state = new GameState();
  state.reset(d);
  const quests = new QuestManager(state, new Progression(state), new Inventory(state));
  quests.refresh();
  return { state, quests };
}
const afterQ11 = () => { const d = newSaveData(); d.quests.q11 = { state: 'completed', progress: {} }; return d; };

describe('Water Q&A side quest', () => {
  it('every question has a different existing villager and a valid answer', () => {
    expect(new Set(VILLAGER_QUESTIONS.map((v) => v.npc)).size).toBe(VILLAGER_QUESTIONS.length);
    for (const v of VILLAGER_QUESTIONS) {
      expect(NPCS.some((n) => n.id === v.npc), v.npc).toBe(true);
      expect(v.q.options[v.q.correct], v.id).toBeTruthy();
    }
  });

  it('villagers do not ask before Quest 11 is done', () => {
    const { quests } = boot(newSaveData());
    for (const v of VILLAGER_QUESTIONS) {
      expect(quests.markerFor(v.npc)).toBe('');
      expect(quests.dialogueFor(v.npc).actions).toEqual(['close']);
    }
  });

  it('answering everyone completes the quest, counting each question once', () => {
    const { state, quests } = boot(afterQ11());
    VILLAGER_QUESTIONS.forEach((v, i) => {
      expect(quests.markerFor(v.npc)).toBe('💬');
      expect(quests.dialogueFor(v.npc).actions).toContain('answer');
      quests.answerQuestion(v);
      quests.answerQuestion(v);
      expect(quests.rt('side_questions').progress.answer).toBe(i + 1);
      expect(quests.markerFor(v.npc)).toBe('');
      expect(quests.dialogueFor(v.npc).lines[0]).toBe(v.thanks);
    });
    expect(quests.rt('side_questions').state).toBe('completed');
    expect(state.data.achievements).toContain('water_advisor');
  });

  it('progress survives save and load', () => {
    const { state, quests } = boot(afterQ11());
    quests.answerQuestion(VILLAGER_QUESTIONS[0]);
    const again = boot(JSON.parse(JSON.stringify(state.data)) as SaveData);
    expect(again.quests.openQuestion(VILLAGER_QUESTIONS[0].npc)).toBeNull();
    expect(again.quests.openQuestion(VILLAGER_QUESTIONS[1].npc)?.id).toBe(VILLAGER_QUESTIONS[1].id);
  });
});
