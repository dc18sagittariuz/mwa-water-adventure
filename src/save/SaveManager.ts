import type { WardrobeSave } from '../core/Wardrobe';
import type { WaterQualitySave } from '../features/water-quality/WaterQualityScenario';
import type { GameSettings } from '../config/settings';
import { defaultSettings } from '../config/settings';
import { WORLD_LAYOUT_VERSION } from '../world/config/worldLayout';
import { checkpointById, SAFE_CHECKPOINT } from '../world/config/checkpointLocations';

/** โครงสร้างข้อมูลที่บันทึกใน LocalStorage (ไม่มีข้อมูลส่วนบุคคล) */
export interface QuestRuntime { state: 'locked' | 'available' | 'active' | 'ready' | 'completed'; progress: Record<string, number> }

export interface SaveData {
  version: 1;
  /** coins = เหรียญที่เหลือ, spent = เหรียญที่ใช้ในร้านแต่งตัวไปแล้ว (เซฟเก่าไม่มี = 0) */
  player: { xp: number; coins: number; spent?: number };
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
  /** เวอร์ชันผังโลก (แยกจาก version ของโครงสร้างเซฟ) — V3 = เกาะผจญภัย */
  worldLayoutVersion?: number;
  /** โซน/สถานที่ที่ค้นพบแล้ว (ใช้กับหมอกบนแผนที่) */
  discovered?: string[];
  /** ตารางพื้นที่ที่เดินสำรวจแล้ว (bitset ฐาน 32, ดู world/Discovery.ts) */
  explored?: string;
  /** จุดหมายที่เลือกจากแผนที่ (ถ้ามี) */
  waypoint?: { x: number; z: number; label: string; kind: string } | null;
  /** Water Quality Explorer: ตัวอย่างน้ำและผลตรวจจำลองของผู้เล่น (ไม่มีข้อมูลจริงหรือข้อมูลส่วนบุคคล) */
  waterQuality?: WaterQualitySave;
  /** ของจากร้านแต่งตัว: ที่ซื้อแล้ว และที่สวมอยู่ */
  wardrobe?: WardrobeSave;
  /** ลงทะเบียนลุ้นรางวัล: รหัสสุ่มของรายการ (เริ่มเกมใหม่ = คนใหม่) ไม่เก็บชื่อหรือช่องทางติดต่อในเซฟ */
  prize?: { rid: string; done: boolean };
}

/**
 * ย้ายเซฟจากผังโลกเดิม (v1/v2 แนวเส้นตรง) ไปผังเกาะ V3
 * เซฟเก็บเฉพาะ id ของ checkpoint (ไม่เก็บพิกัดผู้เล่น) จึงไม่มีพิกัดที่ต้องแปลง:
 * - คงค่า XP เหรียญ ภารกิจ ไอเท็ม เหรียญรางวัล โซนที่ปลดล็อก และ flag ทั้งหมดไว้ตามเดิม
 * - ถ้า checkpoint ไม่มีอยู่ในผังใหม่ ย้ายไป checkpoint ที่ปลอดภัยของโซนล่าสุดที่ปลดล็อก
 * - โซนที่ปลดล็อกแล้วและ checkpoint ที่เคยไป นับเป็นพื้นที่ที่ค้นพบแล้วบนแผนที่
 */
export function migrateWorldLayout(d: SaveData): SaveData {
  const from = d.worldLayoutVersion ?? 1;
  if (from >= WORLD_LAYOUT_VERSION) return d;
  if (!checkpointById(d.checkpoint)) {
    const last = [...d.unlockedZones].reverse().find((z) => SAFE_CHECKPOINT[z]) ?? 'A';
    d.checkpoint = SAFE_CHECKPOINT[last];
  }
  d.visitedCheckpoints = d.visitedCheckpoints.filter((id) => checkpointById(id));
  const disc = new Set<string>(d.discovered ?? []);
  for (const z of d.unlockedZones) disc.add(z);
  for (const id of d.visitedCheckpoints) { const c = checkpointById(id); if (c) disc.add(c.zone); }
  disc.add('A');
  d.discovered = [...disc];
  d.worldLayoutVersion = WORLD_LAYOUT_VERSION;
  console.info(`[Save] ย้ายเซฟจากผังโลก v${from} → v${WORLD_LAYOUT_VERSION} (checkpoint: ${d.checkpoint})`);
  return d;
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
    worldLayoutVersion: WORLD_LAYOUT_VERSION,
    discovered: ['A'],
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
      return migrateWorldLayout({ ...newSaveData(), ...d, worldLayoutVersion: d.worldLayoutVersion ?? 1 });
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
