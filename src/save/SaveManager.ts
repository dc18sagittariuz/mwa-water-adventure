import type { GameSettings } from '../config/settings';
import { defaultSettings } from '../config/settings';

/** โครงสร้างข้อมูลที่บันทึกใน LocalStorage (ไม่มีข้อมูลส่วนบุคคล) */
export interface QuestRuntime { state: 'locked' | 'available' | 'active' | 'ready' | 'completed'; progress: Record<string, number> }

export interface SaveData {
  version: 1;
  player: { xp: number; coins: number };
  quests: Record<string, QuestRuntime>;
  activeQuest: string | null;
  inventory: { id: string; count: number }[];
  unlockedZones: string[];
  achievements: string[];
  checkpoint: string;
  visitedCheckpoints: string[];
  collected: string[];
  flags: Record<string, boolean>;
  talked: string[];
  playTime: number;
  savedAt: number;
}

const SAVE_KEY = 'mwa_water_adventure_save_v1';
const SETTINGS_KEY = 'mwa_water_adventure_settings_v1';

export function newSaveData(): SaveData {
  return {
    version: 1,
    player: { xp: 0, coins: 0 },
    quests: {},
    activeQuest: null,
    inventory: [{ id: 'field_guide', count: 1 }],
    unlockedZones: ['A'],
    achievements: [],
    checkpoint: 'cp_start',
    visitedCheckpoints: [],
    collected: [],
    flags: {},
    talked: [],
    playTime: 0,
    savedAt: 0,
  };
}

function storageAvailable() {
  try { const k = '__mwa_test__'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch { return false; }
}
const canStore = storageAvailable();

export const SaveManager = {
  available: canStore,
  hasSave(): boolean {
    if (!canStore) return false;
    return !!localStorage.getItem(SAVE_KEY);
  },
  load(): SaveData | null {
    if (!canStore) return null;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw) as SaveData;
      if (d.version !== 1) return null;
      // เติมฟิลด์ที่อาจขาด (รองรับข้อมูลเวอร์ชันเก่า)
      return { ...newSaveData(), ...d };
    } catch (e) {
      console.warn('โหลดข้อมูลไม่สำเร็จ', e);
      return null;
    }
  },
  save(d: SaveData): boolean {
    if (!canStore) return false;
    try {
      d.savedAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(d));
      return true;
    } catch (e) {
      console.warn('บันทึกไม่สำเร็จ', e);
      return false;
    }
  },
  clear() { if (canStore) localStorage.removeItem(SAVE_KEY); },
  loadSettings(): GameSettings {
    const def = defaultSettings();
    if (!canStore) return def;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...def, ...JSON.parse(raw) } : def;
    } catch { return def; }
  },
  saveSettings(s: GameSettings) {
    if (canStore) try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  },
};
