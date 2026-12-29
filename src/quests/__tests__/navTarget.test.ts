import { describe, expect, it } from 'vitest';
import { QuestManager } from '../QuestManager';
import { GameState } from '../../core/GameState';
import { Progression } from '../../core/Progression';
import { Inventory } from '../../inventory/Inventory';
import { QUESTS } from '../../config/quests';
import { newSaveData } from '../../save/SaveManager';
import { legacyToWorld } from '../../world/config/zoneDefinitions';

const WQ = 'community_water_quality_explorer';

/** ภารกิจ id กำลังทำ โดยเป้าหมายใน done เสร็จแล้ว */
function at(id: string, done: string[]) {
  const d = newSaveData();
  const q = QUESTS.find((x) => x.id === id)!;
  d.quests[id] = { state: 'active', progress: Object.fromEntries(q.objectives.filter((o) => done.includes(o.id)).map((o) => [o.id, o.count ?? 1])) };
  d.activeQuest = id;
  const state = new GameState();
  state.reset(d);
  return new QuestManager(state, new Progression(state), new Inventory(state));
}
const worldOf = (id: string, obj: string) => QUESTS.find((q) => q.id === id)!.objectives.find((o) => o.id === obj)!.markers!.map(([x, z]) => { const w = legacyToWorld(x, z); return { x: w.x, z: w.z }; });

describe('quest navigation target', () => {
  it('delivering samples points to the Zone D lab, not back to the Zone F board', () => {
    const quests = at(WQ, ['board', 'samples', 'field']);
    expect(quests.navSpots().map(({ x, z }) => ({ x, z }))).toEqual(worldOf(WQ, 'deliver'));
    // แผนที่และมินิแมปก็ไม่แสดงขั้นที่ยังทำไม่ได้ (ห้องตรวจ และป้ายแผนที่)
    expect(quests.markers().filter((m) => m.kind === 'objective').map(({ x, z }) => ({ x, z }))).toEqual(worldOf(WQ, 'deliver'));
  });

  it('at every step of every quest, navigation follows the objective shown on the HUD', () => {
    for (const q of QUESTS) {
      const steps = q.objectives.filter((o) => o.type !== 'return');
      steps.forEach((o, i) => {
        if (!o.markers) return;
        const spots = at(q.id, steps.slice(0, i).map((s) => s.id)).navSpots();
        expect(spots.length, `${q.id}.${o.id}`).toBeGreaterThan(0);
        expect(spots.every((s) => s.objective === o.id && s.text === o.text), `${q.id}.${o.id}`).toBe(true);
      });
    }
  });

  it('after only names earlier objectives of the same quest', () => {
    for (const q of QUESTS) q.objectives.forEach((o, i) => {
      for (const id of o.after ?? []) expect(q.objectives.slice(0, i).map((x) => x.id), `${q.id}.${o.id}`).toContain(id);
    });
  });
});
