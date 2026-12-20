import { describe, expect, it } from 'vitest';
import { QuestManager } from '../QuestManager';
import { GameState } from '../../core/GameState';
import { Progression } from '../../core/Progression';
import { Inventory } from '../../inventory/Inventory';
import { QUESTS } from '../../config/quests';
import { newSaveData, type SaveData } from '../../save/SaveManager';

function boot(d: SaveData) {
  const state = new GameState();
  state.reset(d);
  const quests = new QuestManager(state, new Progression(state), new Inventory(state));
  quests.refresh();
  return quests;
}

/** เซฟที่จบภารกิจหลัก n ภารกิจแรก โดยไม่เคยคุยกับหัวหน้าวารี */
function saveAfter(n: number): SaveData {
  const d = newSaveData();
  QUESTS.filter((q) => q.kind === 'main').slice(0, n).forEach((q) => { d.quests[q.id] = { state: 'completed', progress: {} }; });
  d.unlockedZones = ['A', 'B', 'C', 'D', 'E', 'F'];
  return d;
}

describe('Aqua hint follows the current quest', () => {
  it('new players are sent to the chief first', () => {
    const q = boot(newSaveData());
    expect(q.hint()).toContain('หัวหน้าวารี');
    expect(q.markerFor('chief')).toBe('!');
  });

  it('after any quest, never points back to the chief even if never talked to', () => {
    for (const n of [1, 4, 8, 11]) {
      const q = boot(saveAfter(n));
      const next = QUESTS.filter((x) => x.kind === 'main')[n];
      expect(q.hint()).not.toContain('หัวหน้าวารี');
      expect(q.hint()).toContain(next.title);
      expect(q.markerFor('chief')).toBe('');
    }
  });
});
