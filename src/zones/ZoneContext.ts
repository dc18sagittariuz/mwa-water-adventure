import type * as THREE from 'three';
import type { CollisionWorld } from '../physics/Collision';
import type { WaterSystem } from '../world/Water';
import type { InteractionSystem } from '../core/Interactions';
import type { GameState } from '../core/GameState';
import type { NPCManager } from '../npc/NPCManager';
import type { QuestManager } from '../quests/QuestManager';
import type { Inventory } from '../inventory/Inventory';
import type { CollectibleSystem } from '../world/Collectibles';
import type { GraphicsQuality } from '../config/settings';

export type MinigameId = 'flow_puzzle' | 'pump_panel' | 'raw_lab' | 'jar_test' | 'sed_lab' | 'filter_build' | 'chlorine_lab'
  | 'lab_physical' | 'lab_chemical' | 'lab_micro' | 'lab_report' | 'clear_release';

/** สิ่งที่แต่ละ Zone ต้องใช้ตอนสร้างฉาก */
export interface ZoneContext {
  scene: THREE.Scene;
  col: CollisionWorld;
  water: WaterSystem;
  inter: InteractionSystem;
  state: GameState;
  npcs: NPCManager;
  quests: QuestManager;
  inv: Inventory;
  collectibles: CollectibleSystem;
  quality: GraphicsQuality;
  /** ตำแหน่งผู้เล่นปัจจุบัน (ใช้ซ่อนหลังคาเมื่อเดินเข้าห้อง) */
  playerPos?: () => { x: number; z: number };
  /** ฟังก์ชัน animation ที่เรียกทุกเฟรม */
  animators: ((dt: number, t: number) => void)[];
  /** UI callbacks */
  ui: {
    info: (title: string, html: string) => void;
    minigame: (id: MinigameId) => void;
    aqua: (text: string) => void;
    toast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
  };
}
