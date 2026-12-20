import { describe, expect, it } from 'vitest';
import { QuestManager } from '../QuestManager';
import { GameState } from '../../core/GameState';
import { Progression } from '../../core/Progression';
import { Inventory } from '../../inventory/Inventory';
import { bus } from '../../core/EventBus';
import { QUESTS, CURRENT_PHASE } from '../../config/quests';
import { newSaveData, type SaveData } from '../../save/SaveManager';
import { legacyToWorld } from '../../world/config/zoneDefinitions';
import { SCENARIO } from '../../features/water-quality/WaterQualityScenario';

function boot(d: SaveData) {
  const state = new GameState();
  state.reset(d);
  const quests = new QuestManager(state, new Progression(state), new Inventory(state));
  quests.refresh();
  return { state, quests };
}

/** เซฟที่จบภารกิจหลักก่อน q12 แล้ว และ q12 อยู่ในสถานะที่กำหนด */
function saveAtQ12(st: 'available' | 'active', progress: Record<string, number> = {}, flags: string[] = []): SaveData {
  const d = newSaveData();
  for (const q of QUESTS) {
    if (q.id === 'q12') break;
    if (q.kind === 'main' && q.phase <= CURRENT_PHASE) d.quests[q.id] = { state: 'completed', progress: {} };
  }
  d.quests.q12 = { state: st, progress };
  d.activeQuest = st === 'active' ? 'q12' : null;
  d.unlockedZones = ['A', 'B', 'C', 'D', 'E', 'F'];
  for (const f of flags) d.flags[f] = true;
  return d;
}

const tapMarker = (i: number) => {
  const [x, z] = QUESTS.find((q) => q.id === 'q12')!.objectives.find((o) => o.id === 'taps')!.markers![i];
  const w = legacyToWorld(x, z);
  return { x: w.x, z: w.z, kind: 'objective' as const };
};

describe('multi-spot objectives use per-spot flags', () => {
  it('every flags list lines up with its markers', () => {
    for (const q of QUESTS) for (const o of q.objectives) {
      if (!o.flags) continue;
      expect(o.markers?.length, `${q.id}.${o.id}`).toBe(o.flags.length);
      expect(o.flags.length, `${q.id}.${o.id}`).toBeGreaterThanOrEqual(o.count ?? 1);
    }
  });

  it('Quest 12: a save stuck at 2/3 taps (school tap closed before the quest) can finish after loading', () => {
    // ก๊อกโรงเรียนถูกปิดไปก่อนรับภารกิจ จึงหายไปจากฉากแต่ไม่ถูกนับ
    const { quests } = boot(saveAtQ12('active', { taptest: 1, home: 1, taps: 2, hospital: 1, advice: 1 },
      ['tap_closed_school', 'tap_closed_park', 'tap_closed_house']));
    expect(quests.isObjectiveDone('q12', 'taps')).toBe(true);
    expect(quests.rt('q12').state).toBe('ready');
    expect(quests.dialogueFor('somsri').actions).toContain('turnin');
  });

  it('Quest 12: taps closed before accepting count once the quest is accepted', () => {
    const { quests } = boot(saveAtQ12('available', {}, ['tap_closed_school']));
    quests.accept('q12');
    expect(quests.objectiveProgress(quests.def('q12'), quests.def('q12').objectives.find((o) => o.id === 'taps')!)).toBe(1);
  });

  it('Quest 12: closing taps during the quest does not double count', () => {
    const { state, quests } = boot(saveAtQ12('active'));
    for (const id of ['school', 'park']) {
      state.setFlag(`tap_closed_${id}`);
      bus.emit('interact', { tag: 'open_tap', id });
    }
    const o = quests.def('q12').objectives.find((x) => x.id === 'taps')!;
    expect(quests.objectiveProgress(quests.def('q12'), o)).toBe(2);
    expect(quests.isObjectiveDone('q12', 'taps')).toBe(false);
  });

  it('done spots disappear from the map, unfinished ones stay', () => {
    const { state, quests } = boot(saveAtQ12('active', { taptest: 1, home: 1 }));
    expect(quests.markers()).toEqual(expect.arrayContaining([tapMarker(0), tapMarker(1), tapMarker(2)]));
    state.setFlag('tap_closed_park');
    bus.emit('interact', { tag: 'open_tap', id: 'park' });
    const ms = quests.markers();
    expect(ms).toEqual(expect.arrayContaining([tapMarker(0), tapMarker(2)]));
    expect(ms).not.toContainEqual(tapMarker(1));
  });
});

describe('Water Quality Explorer: steps done before accepting', () => {
  const WQ = 'community_water_quality_explorer';
  function saveWithWQ(st: 'available' | 'active', learned: string[]): SaveData {
    const d = saveAtQ12('available');
    d.quests.q12 = { state: 'completed', progress: {} };
    d.quests[WQ] = { state: st, progress: {} };
    (d as SaveData & { waterQuality?: unknown }).waterQuality = { samples: {}, learned };
    return d;
  }
  const ALL = ['sampling', 'turbidity', 'ph', 'chlorine', 'micro', 'clear'];

  it('reading every board topic before accepting counts once the quest is accepted', () => {
    const { quests } = boot(saveWithWQ('available', ALL));
    quests.accept(WQ);
    expect(quests.isObjectiveDone(WQ, 'board')).toBe(true);
    expect(quests.currentObjective(quests.def(WQ))?.id).toBe('samples');
  });

  it('a save already stuck at 0 after accepting is repaired on load', () => {
    const { quests } = boot(saveWithWQ('active', ALL));
    expect(quests.isObjectiveDone(WQ, 'board')).toBe(true);
  });

  it('reading only some topics does not count', () => {
    const { quests } = boot(saveWithWQ('available', ALL.slice(0, 3)));
    quests.accept(WQ);
    expect(quests.isObjectiveDone(WQ, 'board')).toBe(false);
  });

  it('each lab room disappears from the map once checked, before the other rooms are done', () => {
    const d = saveWithWQ('active', ALL);
    d.activeQuest = WQ;
    d.quests[WQ].progress = { board: 1, samples: 3, field: 3, deliver: 1, lab: 1 };
    const rec = (id: string) => ({ sampleId: id, locationId: id, collectedAt: 'x', sampleType: 'tap', status: 'delivered' as const, fieldTestedAt: 'x', lab: { chemical: 'x' } });
    const wq = (d as SaveData & { waterQuality: { samples: Record<string, unknown> } }).waterQuality;
    const def = QUESTS.find((q) => q.id === WQ)!;
    const lab = def.objectives.find((o) => o.id === 'lab')!;
    // ทุกบ้านตรวจห้องเคมีแล้ว (ห้องกายภาพและจุลชีวฯ ยังไม่ได้ตรวจ)
    for (const l of SCENARIO.locations) wq.samples[l.locationId] = rec(l.locationId);
    const { quests } = boot(d);
    const w = (i: number) => { const [x, z] = lab.markers![i]; const p = legacyToWorld(x, z); return { x: p.x, z: p.z, kind: 'objective' as const }; };
    const ms = quests.markers();
    expect(ms).toContainEqual(w(0));
    expect(ms).not.toContainEqual(w(1));
    expect(ms).toContainEqual(w(2));
  });

  it('the board topic list matches the ids the quest checks', async () => {
    const { LEARN_TOPICS } = await import('../../features/water-quality/WaterQualityMapUI');
    const { LEARN_TOPIC_IDS } = await import('../../features/water-quality/WaterQualityScenario');
    expect(LEARN_TOPICS.map((t) => t.id)).toEqual([...LEARN_TOPIC_IDS]);
  });
});
