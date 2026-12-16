import { afterEach, describe, expect, it } from 'vitest';
import { QuestManager } from '../QuestManager';
import { GameState } from '../../core/GameState';
import { Progression } from '../../core/Progression';
import { Inventory } from '../../inventory/Inventory';
import { bus } from '../../core/EventBus';
import { QUESTS, CURRENT_PHASE } from '../../config/quests';
import { newSaveData, type SaveData } from '../../save/SaveManager';

const clone = (d: SaveData): SaveData => JSON.parse(JSON.stringify(d));

/** สร้างระบบภารกิจจากเซฟ (เหมือน Game.continueGame) */
function boot(d: SaveData = newSaveData()) {
  const state = new GameState();
  state.reset(d);
  const quests = new QuestManager(state, new Progression(state), new Inventory(state));
  quests.refresh();
  return { state, quests };
}

/** จำลองตัวบันทึกของ Game: บันทึกเมื่อมี quest:updated / quest:completed (quest:ready ก็บันทึกด้วย แต่ไม่พึ่งพาในเทสต์นี้) */
const unsubs: (() => void)[] = [];
function recordSaves(state: GameState) {
  const saves: SaveData[] = [];
  const snap = () => saves.push(clone(state.data));
  unsubs.push(bus.on('quest:updated', snap), bus.on('quest:completed', snap));
  return saves;
}
afterEach(() => { while (unsubs.length) unsubs.pop()!(); });

/** เซฟที่ทำภารกิจก่อนหน้า q03 เสร็จแล้ว และรับ q03 แล้ว */
function saveAtQ03Active(): SaveData {
  const d = newSaveData();
  for (const q of QUESTS) {
    if (q.id === 'q03') break;
    if (q.kind === 'main' && q.phase <= CURRENT_PHASE) d.quests[q.id] = { state: 'completed', progress: {} };
  }
  d.quests.q03 = { state: 'active', progress: {} };
  d.activeQuest = 'q03';
  d.unlockedZones = ['A', 'B'];
  return d;
}

describe('quest progress survives save/load', () => {
  it('Quest 03: finishing the pump panel, then quitting and reloading, lets you report to Nathee', () => {
    const { state } = boot(saveAtQ03Active());
    const saves = recordSaves(state);
    for (const id of ['rack', 'sump', 'pump']) bus.emit('interact', { tag: 'pump_info', id });
    bus.emit('minigame:complete', { id: 'pump_panel' });
    expect(state.data.quests.q03.state).toBe('ready');

    // ออกเกมแล้วเข้าใหม่ ด้วยเซฟล่าสุด
    const last = saves[saves.length - 1];
    expect(last.quests.q03.state).toBe('ready');
    const reloaded = boot(clone(last)).quests;
    const plan = reloaded.dialogueFor('nathee');
    expect(plan.actions).toContain('turnin');
    reloaded.turnIn('q03');
    expect(reloaded.rt('q03').state).toBe('completed');
    expect(reloaded.rt('q04').state).toBe('available');
  });

  it('repairs an old stuck save (Quest 03 all done but still "active")', () => {
    const d = saveAtQ03Active();
    d.quests.q03.progress = { explore: 3, panel: 1 };
    d.flags.pump_running = true;
    const { state, quests } = boot(d);
    expect(quests.rt('q03').state).toBe('ready');
    expect(quests.dialogueFor('nathee').actions).toEqual(['turnin']);
    quests.turnIn('q03');
    expect(quests.rt('q03').state).toBe('completed');
    expect(state.data.unlockedZones).toContain('C');
    expect(quests.rt('q04').state).toBe('available');
  });

  it('does not touch a quest that is still in progress', () => {
    const d = saveAtQ03Active();
    d.quests.q03.progress = { explore: 3 };
    const { quests } = boot(d);
    expect(quests.rt('q03').state).toBe('active');
  });

  // ทุกภารกิจ: ทำเป้าหมายครบ → เซฟล่าสุดต้องอยู่ในสถานะส่งได้ (ready/completed) ไม่ใช่ active
  const playable = QUESTS.filter((q) => q.objectives.length && q.objectives.some((o) => o.type !== 'return'));
  for (const q of playable) {
    it(`${q.id}: saved state after finishing all objectives is never stuck "active"`, () => {
      const d = newSaveData();
      d.quests[q.id] = { state: 'active', progress: {} };
      const { state } = boot(d);
      // refresh() อาจปลดล็อกภารกิจอื่น ให้คงเฉพาะภารกิจที่ทดสอบ
      const saves = recordSaves(state);
      for (const o of q.objectives) {
        if (o.type === 'return') continue;
        const n = o.count ?? 1;
        for (let i = 0; i < n; i++) {
          if (o.type === 'collect') bus.emit('item:collected', { item: o.target, count: 1 });
          else if (o.type === 'interact') bus.emit('interact', { tag: o.target, id: `t${i}` });
          else if (o.type === 'minigame') bus.emit('minigame:complete', { id: o.target });
        }
      }
      expect(saves.length).toBeGreaterThan(0);
      const st = saves[saves.length - 1].quests[q.id].state;
      expect(['ready', 'completed']).toContain(st);
    });
  }
});
