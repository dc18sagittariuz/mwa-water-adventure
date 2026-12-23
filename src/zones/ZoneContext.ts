import type { LabSample } from '../config/labCriteria';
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
  | 'lab_physical' | 'lab_chemical' | 'lab_micro' | 'lab_report' | 'clear_release'
  | 'pipe_puzzle' | 'leak_fix' | 'tap_test' | 'home_check' | 'advice_quiz' | 'solar_quiz' | 'pollution_lab';

/** คำถามเลือกตอบสั้น ๆ ที่จุดโต้ตอบ (เช่น ช่วยชาวบ้านประหยัดน้ำ) */
export interface AskDef { text: string; options: string[]; correct: number; explain: string; wrong: string }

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
    /** ฝึกเล่นมินิเกมซ้ำหลังทำภารกิจแล้ว (ไม่ตั้งค่า flag ไม่ส่งเหตุการณ์ภารกิจ ไม่ได้รางวัลซ้ำ) */
    practice: (id: MinigameId) => void;
    aqua: (text: string) => void;
    toast: (text: string, kind?: 'info' | 'success' | 'warn') => void;
    /** เปิดหน้าต่างคำถามเลือกตอบ เรียก onCorrect เมื่อตอบถูก */
    ask: (title: string, html: string, q: AskDef, onCorrect: () => void) => void;
    /** V3: รางวัลจากพื้นที่ลับ (XP + เหรียญ) */
    reward?: (xp: number, coins: number, source: string) => void;
    /** ให้ผู้เล่นเล่นท่าครั้งเดียว (เช่น inspect ตอนเก็บตัวอย่างน้ำ) */
    anim?: (a: 'inspect' | 'interact' | 'pickup' | 'celebrate') => void;
    /** แถบความคืบหน้าของงานที่ใช้เวลาสั้น ๆ (0–1) เช่น กำลังเก็บตัวอย่างน้ำ ส่ง null เมื่อเสร็จ */
    progress?: (label: string | null, ratio?: number) => void;
    /** เปิดมินิเกมห้องปฏิบัติการเดิมกับชุดตัวอย่างอื่น (ไม่ตั้ง flag ของ Quest 09) แล้วเรียก onDone เมื่อตรวจครบ */
    lab?: (room: 'physical' | 'chemical' | 'micro', samples: LabSample[], doneNote: string, onDone: () => void) => void;
  };
}
