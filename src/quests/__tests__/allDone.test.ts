import { describe, expect, it } from 'vitest';
import { QuestManager } from '../QuestManager';
import { QUESTS } from '../../config/quests';
import { GameState } from '../../core/GameState';
import { Progression } from '../../core/Progression';
import { Inventory } from '../../inventory/Inventory';
import { newSaveData } from '../../save/SaveManager';

function boot(done: string[]) {
  const d = newSaveData();
  for (const id of done) d.quests[id] = { state: 'completed', progress: {} };
  const state = new GameState();
  state.reset(d);
  return new QuestManager(state, new Progression(state), new Inventory(state));
}

describe('finale unlocks only when every quest is done', () => {
  const ids = QUESTS.map((q) => q.id);
  it('main quests alone are not enough', () => {
    const q = boot(QUESTS.filter((x) => x.kind === 'main').map((x) => x.id));
    expect(q.allMainDone()).toBe(true);
    expect(q.allDone()).toBe(false);
  });
  it('any single missing quest blocks it', () => {
    for (const miss of ids) expect(boot(ids.filter((i) => i !== miss)).allDone(), miss).toBe(false);
  });
  it('main + side quests complete it', () => {
    const q = boot(ids);
    expect(q.allDone()).toBe(true);
    expect(q.totals()).toEqual({ done: ids.length, total: ids.length });
  });
});
