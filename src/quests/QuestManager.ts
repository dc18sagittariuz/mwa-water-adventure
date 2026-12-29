import { QUESTS, CURRENT_PHASE, type QuestDef, type ObjectiveDef } from '../config/quests';
import { legacyToWorld } from '../world/config/zoneDefinitions';
import { NPCS, AQUA } from '../config/npcs';
import { VILLAGER_QUESTIONS, questionFlag, type VillagerQuestion } from '../config/villagerQuestions';
import { ITEMS } from '../config/items';
import type { GameState } from '../core/GameState';
import type { Progression } from '../core/Progression';
import type { Inventory } from '../inventory/Inventory';
import type { QuestRuntime } from '../save/SaveManager';
import { bus } from '../core/EventBus';
import { joinTitle, mainTitle } from '../localization/runtime';

export type DialogueAction = 'accept' | 'turnin' | 'hint' | 'answer' | 'close';
export interface DialoguePlan {
  npcId: string;
  name: string;
  role: string;
  portrait: string;
  lines: string[];
  actions: DialogueAction[];
  questId?: string;
  /** คำถามของชาวบ้าน (ภารกิจย่อย Water Q&A) */
  question?: VillagerQuestion;
}

/** ระบบภารกิจแบบขับเคลื่อนด้วยข้อมูล (data-driven) */
export class QuestManager {
  constructor(private state: GameState, private prog: Progression, private inv: Inventory) {
    bus.on('item:collected', (e) => this.progressType('collect', e.item, e.count));
    bus.on('interact', (e) => this.progressType('interact', e.tag, 1));
    bus.on('minigame:complete', (e) => this.progressType('minigame', e.id, 1));
  }

  def(id: string) { return QUESTS.find((q) => q.id === id)!; }
  /** ตัวคูณรางวัลจากกิจกรรมพิเศษ (ตั้งค่าจากหน้าหลังบ้าน) */
  rewardMultiplier: () => { xp: number; coins: number } = () => ({ xp: 1, coins: 1 });
  /** XP และเหรียญที่ได้จริงเมื่อจบภารกิจ (รวมกิจกรรมพิเศษ) */
  reward(id: string) {
    const rw = this.def(id).rewards, m = this.rewardMultiplier();
    return { xp: Math.round(rw.xp * m.xp), coins: Math.round(rw.coins * m.coins) };
  }
  /** ภารกิจหลักทั้งหมดที่เปิดใน Phase ปัจจุบันสำเร็จแล้ว */
  allMainDone() {
    return QUESTS.filter((x) => x.kind === 'main' && x.phase <= CURRENT_PHASE && x.objectives.length).every((x) => this.rt(x.id).state === 'completed');
  }
  /** ภารกิจทั้งหมดที่เล่นได้ (หลัก + ย่อย) และจำนวนที่สำเร็จแล้ว */
  totals() {
    const all = QUESTS.filter((x) => x.phase <= CURRENT_PHASE && x.objectives.length);
    return { done: all.filter((x) => this.rt(x.id).state === 'completed').length, total: all.length };
  }
  /** สำเร็จครบทั้งภารกิจหลักและภารกิจย่อย */
  allDone() { const t = this.totals(); return t.done === t.total; }
  rt(id: string): QuestRuntime {
    let r = this.state.data.quests[id];
    if (!r) { r = { state: 'locked', progress: {} }; this.state.data.quests[id] = r; }
    return r;
  }

  /** ปรับสถานะภารกิจที่ปลดล็อกได้ */
  refresh() {
    this.syncFlagProgress();
    this.repairStuck();
    for (const q of QUESTS) {
      const r = this.rt(q.id);
      if (r.state !== 'locked') continue;
      if (q.phase > CURRENT_PHASE || !q.objectives.length) continue;
      const ok = (q.requires ?? []).every((id) => this.rt(id).state === 'completed');
      if (!ok) continue;
      if (q.giver) r.state = 'available';
      else { r.state = 'active'; } // ภารกิจย่อยที่ไม่มีผู้มอบ เริ่มทันที
    }
    // เซฟจากเวอร์ชันก่อนหน้า: ปลดล็อกโซนที่ควรได้จากภารกิจที่สำเร็จแล้ว
    for (const q of QUESTS) {
      const z = q.rewards.unlockZone;
      if (z && this.rt(q.id).state === 'completed' && !this.state.data.unlockedZones.includes(z)) this.state.data.unlockedZones.push(z);
    }
    if (!this.state.data.activeQuest || this.rt(this.state.data.activeQuest).state === 'completed') {
      this.state.data.activeQuest = this.firstActiveMain()?.id ?? null;
    }
  }

  /**
   * ซ่อมเซฟที่ค้าง: ภารกิจ 'active' ที่ทำเป้าหมายครบแล้ว (เซฟจากเวอร์ชันก่อนที่บันทึกก่อนเปลี่ยนเป็น 'ready')
   * - ภารกิจที่ต้องกลับไปรายงาน → เปลี่ยนเป็น 'ready' ให้ส่งกับ NPC ได้
   * - ภารกิจที่ไม่มีขั้นรายงาน → จบภารกิจและรับรางวัลที่ยังไม่ได้
   */
  /** จำนวนที่ทำไปแล้วตามข้อมูลในเซฟ: ธงของแต่ละจุด หรือ credit ของเป้าหมาย (ไม่มีทั้งสองอย่างได้ 0) */
  private flaggedCount(o: ObjectiveDef) {
    const flags = o.flags?.filter((f) => this.state.flag(f)).length ?? 0;
    return Math.max(flags, o.credit?.(this.state) ?? 0);
  }

  /**
   * ปรับความคืบหน้าของเป้าหมายแบบหลายจุดให้ไม่น้อยกว่าจำนวนธงที่ตั้งแล้ว
   * เช่น ปิดก๊อกที่โรงเรียนไปก่อนรับ Quest 12 ก๊อกนั้นหายไปแล้ว แต่ยังไม่ถูกนับ ทำให้ค้างที่ 2/3
   */
  private syncFlagProgress(only?: QuestDef) {
    for (const q of only ? [only] : QUESTS) {
      const r = this.state.data.quests[q.id];
      if (!r || r.state !== 'active') continue;
      for (const o of q.objectives) {
        if (!o.flags && !o.credit) continue;
        const n = Math.min(o.count ?? 1, this.flaggedCount(o));
        if (n > (r.progress[o.id] ?? 0)) r.progress[o.id] = n;
      }
    }
  }

  private repairStuck() {
    for (const q of QUESTS) {
      const r = this.state.data.quests[q.id];
      if (!r || r.state !== 'active' || !q.objectives.length) continue;
      if (q.objectives.some((o) => o.type !== 'return' && !this.objectiveDone(q, o))) continue;
      if (q.objectives.some((o) => o.type === 'return')) r.state = 'ready';
      else this.complete(q.id);
    }
  }

  firstActiveMain(): QuestDef | undefined {
    return QUESTS.find((q) => q.kind === 'main' && ['active', 'ready'].includes(this.rt(q.id).state));
  }
  /** ภารกิจที่แสดงบน HUD */
  tracked(): QuestDef | null {
    const id = this.state.data.activeQuest;
    if (id && ['active', 'ready'].includes(this.rt(id).state)) return this.def(id);
    return this.firstActiveMain() ?? null;
  }
  nextAvailableMain(): QuestDef | undefined {
    return QUESTS.find((q) => q.kind === 'main' && this.rt(q.id).state === 'available');
  }

  objectiveProgress(q: QuestDef, o: ObjectiveDef) { return this.rt(q.id).progress[o.id] ?? 0; }
  objectiveDone(q: QuestDef, o: ObjectiveDef) {
    if (o.type === 'return') return this.rt(q.id).state === 'completed';
    return this.objectiveProgress(q, o) >= (o.count ?? 1);
  }
  isObjectiveDone(questId: string, objId: string) {
    const q = this.def(questId); const o = q.objectives.find((x) => x.id === objId);
    return !!o && this.objectiveDone(q, o);
  }
  currentObjective(q: QuestDef): ObjectiveDef | null {
    return q.objectives.find((o) => !this.objectiveDone(q, o)) ?? null;
  }
  isActive(id: string) { return this.rt(id).state === 'active'; }

  accept(id: string) {
    const r = this.rt(id);
    if (r.state !== 'available') return;
    r.state = 'active';
    this.state.data.activeQuest = id;
    const q = this.def(id);
    if (id === 'q01' && !this.inv.has('trash_bag')) this.inv.add('trash_bag', 1);
    q.startItems?.forEach((it) => this.inv.add(it.id, it.count));
    this.syncFlagProgress(q);
    bus.emit('quest:accepted', { quest: id });
    bus.emit('toast', { text: `รับภารกิจ: ${joinTitle(q, ' — ')}`, kind: 'info' });
    this.checkReady(q);
  }

  private progressType(type: ObjectiveDef['type'], target: string, n: number) {
    for (const q of QUESTS) {
      const r = this.rt(q.id);
      if (r.state !== 'active') continue;
      let changed = false;
      for (const o of q.objectives) {
        if (o.type !== type || o.target !== target) continue;
        const cur = r.progress[o.id] ?? 0;
        const max = o.count ?? 1;
        if (cur >= max) continue;
        r.progress[o.id] = Math.min(max, Math.max(cur + n, this.flaggedCount(o)));
        changed = true;
        if (r.progress[o.id] >= max) bus.emit('toast', { text: `✔ ${o.text} สำเร็จ`, kind: 'success' });
      }
      if (changed) {
        // ตรวจสถานะ "พร้อมส่ง" ก่อน แล้วค่อยแจ้ง quest:updated (ซึ่งทำให้บันทึกเกม)
        // ถ้าสลับลำดับ เซฟจะเก็บสถานะ 'active' ที่ทำครบแล้ว และหลังโหลดเกมจะค้างส่งภารกิจไม่ได้
        this.checkReady(q);
        bus.emit('quest:updated', { quest: q.id });
      }
    }
  }

  private checkReady(q: QuestDef) {
    const r = this.rt(q.id);
    if (r.state !== 'active') return;
    const pending = q.objectives.filter((o) => o.type !== 'return' && !this.objectiveDone(q, o));
    if (pending.length) return;
    if (q.objectives.some((o) => o.type === 'return')) {
      r.state = 'ready';
      bus.emit('quest:ready', { quest: q.id });
      const ret = q.objectives.find((o) => o.type === 'return')!;
      bus.emit('toast', { text: `ภารกิจพร้อมส่ง: ${ret.text}`, kind: 'info' });
    } else {
      this.complete(q.id);
    }
  }

  turnIn(id: string) {
    if (this.rt(id).state !== 'ready') return;
    this.complete(id);
  }

  private complete(id: string) {
    const q = this.def(id);
    const r = this.rt(id);
    r.state = 'completed';
    const rw = q.rewards;
    const got = this.reward(id);
    this.prog.addXP(got.xp);
    this.prog.addCoins(got.coins);
    rw.items?.forEach((it) => this.inv.add(it.id, it.count));
    if (id === 'q01' && this.inv.has('trash')) this.inv.remove('trash', this.inv.count('trash'));
    if (rw.achievement) this.prog.unlock(rw.achievement);
    if (rw.unlockZone && !this.state.data.unlockedZones.includes(rw.unlockZone)) {
      this.state.data.unlockedZones.push(rw.unlockZone);
      bus.emit('zone:unlocked', { zone: rw.unlockZone });
    }
    this.refresh();
    const next = this.nextAvailableMain();
    if (this.state.data.activeQuest === id || !this.state.data.activeQuest) this.state.data.activeQuest = this.firstActiveMain()?.id ?? null;
    bus.emit('quest:completed', { quest: id });
    if (next) bus.emit('toast', { text: `ภารกิจใหม่พร้อมแล้ว: ${mainTitle(next)} (ดูเครื่องหมาย ! )`, kind: 'info' });
  }

  /** คำถามเรื่องน้ำที่ NPC คนนี้ยังรอคำตอบ (เฉพาะตอนภารกิจ Water Q&A เปิดอยู่) */
  openQuestion(npcId: string): VillagerQuestion | null {
    if (!this.isActive('side_questions')) return null;
    return VILLAGER_QUESTIONS.find((v) => v.npc === npcId && !this.state.flag(questionFlag(v.id))) ?? null;
  }

  /** ตอบคำถามชาวบ้านถูกแล้ว (นับครั้งเดียวต่อคำถาม) */
  answerQuestion(v: VillagerQuestion) {
    if (this.state.flag(questionFlag(v.id))) return;
    this.state.setFlag(questionFlag(v.id));
    bus.emit('interact', { tag: 'villager_question', id: v.id });
  }

  /** สร้างบทสนทนาตามสถานะภารกิจ */
  dialogueFor(npcId: string): DialoguePlan {
    const npc = NPCS.find((n) => n.id === npcId)!;
    const base = { npcId, name: npc.name, role: npc.role, portrait: npc.portrait };
    const quests = QUESTS.filter((q) => q.giver === npcId && q.dialogue);
    const pick = (st: QuestRuntime['state']) => quests.find((q) => this.rt(q.id).state === st);
    let q = pick('ready');
    if (q) return { ...base, lines: q.dialogue!.ready, actions: ['turnin'], questId: q.id };
    q = pick('available');
    if (q) return { ...base, lines: q.dialogue!.offer, actions: ['accept', 'close'], questId: q.id };
    const ask = this.openQuestion(npcId);
    if (ask) return { ...base, lines: ask.lines, actions: ['answer', 'close'], question: ask };
    q = pick('active');
    if (q) return { ...base, lines: q.dialogue!.progress, actions: ['hint', 'close'], questId: q.id };
    const allDone = this.allMainDone();
    if (allDone && npc.phaseDoneLines) return { ...base, lines: npc.phaseDoneLines, actions: ['close'] };
    q = pick('completed');
    if (q) return { ...base, lines: q.dialogue!.done, actions: ['close'] };
    if (quests.length) {
      return { ...base, lines: [...npc.idleLines, 'ตอนนี้พี่ยังไม่มีงานให้ ลองไปช่วยคนอื่นที่มีเครื่องหมาย ! ก่อนนะ'], actions: ['close'] };
    }
    const thanks = VILLAGER_QUESTIONS.filter((v) => v.npc === npcId && this.state.flag(questionFlag(v.id))).map((v) => v.thanks);
    return { ...base, lines: [...thanks, ...npc.idleLines], actions: ['close'] };
  }

  /** สัญลักษณ์เหนือหัว NPC */
  markerFor(npcId: string): '!' | '?' | '💬' | '' {
    const quests = QUESTS.filter((q) => q.giver === npcId);
    if (quests.some((q) => this.rt(q.id).state === 'ready')) return '?';
    if (quests.some((q) => this.rt(q.id).state === 'available')) return '!';
    if (npcId === 'chief' && this.needsChiefIntro()) return '!';
    if (this.openQuestion(npcId)) return '💬';
    return '';
  }

  /**
   * ผู้เล่นใหม่ที่ยังไม่ได้คุยกับหัวหน้าวารีและยังไม่เคยรับภารกิจใดเลย
   * (ภารกิจ 1 รับจากพี่ธาราได้โดยตรง เมื่อเริ่มภารกิจแล้วจึงไม่ต้องย้อนกลับไปหาหัวหน้าวารีอีก)
   */
  needsChiefIntro(): boolean {
    if (this.state.data.talked.includes('chief')) return false;
    // ภารกิจย่อยบางภารกิจ (เช่น หยดน้ำลับ) เริ่มอัตโนมัติ จึงดูเฉพาะภารกิจหลัก
    return !QUESTS.some((q) => q.kind === 'main' && ['active', 'ready', 'completed'].includes(this.rt(q.id).state));
  }

  /** คำใบ้จาก Aqua */
  hint(): string {
    const q = this.tracked();
    if (q) {
      const o = this.currentObjective(q);
      if (o) return `${mainTitle(q)}: ${o.hint}`;
    }
    if (this.needsChiefIntro()) return 'ไปคุยกับหัวหน้าวารีที่มีเครื่องหมาย ! ใกล้จุดเริ่มต้นก่อนนะ';
    const n = this.nextAvailableMain();
    if (n) {
      const giver = NPCS.find((x) => x.id === n.giver);
      return `ภารกิจถัดไป "${mainTitle(n)}" ไปคุยกับ${giver?.name ?? ''} (${giver?.role ?? ''}) ได้เลย ดูตำแหน่งบนแผนที่ (M)`;
    }
    if (this.allDone()) return AQUA.allDoneHint;
    const drops = this.inv.count('water_drop');
    if (this.allMainDone()) return drops < 5 ? `${AQUA.phaseDoneHint} (หยดน้ำลับ ${drops}/5)` : AQUA.phaseDoneHint;
    return AQUA.noQuestHint;
  }

  /** จุดของเป้าหมายที่ทำได้ตอนนี้ในภารกิจที่ติดตามอยู่ (พิกัดโลก) เรียงตามลำดับเป้าหมาย */
  objectiveSpots(): { x: number; z: number; objective: string; text: string }[] {
    const out: { x: number; z: number; objective: string; text: string }[] = [];
    const q = this.tracked();
    if (q) {
      for (const o of q.objectives) {
        if (this.objectiveDone(q, o)) continue;
        if (o.type === 'return' && this.rt(q.id).state !== 'ready') continue;
        // ขั้นที่ยังทำไม่ได้ (ต้องทำข้ออื่นก่อน) ไม่ต้องแสดง ไม่งั้นหมุดจะพาไปผิดที่
        if (o.after?.some((id) => !this.isObjectiveDone(q.id, id))) continue;
        o.markers?.forEach(([x, z], i) => {
          if (o.type === 'collect' && this.state.isCollected(`${o.target}_${i}`)) return;
          // จุดที่ทำแล้วไม่ต้องแสดงบนแผนที่ ให้เห็นชัดว่าเหลือจุดไหน
          const f = o.flags?.[i];
          if (f && this.state.flag(f)) return;
          if (o.markerDone?.(this.state, i)) return;
          const w = legacyToWorld(x, z);
          out.push({ x: w.x, z: w.z, objective: o.id, text: o.text });
        });
      }
    }
    return out;
  }

  /** จุดที่ควรนำทางไป: ของเป้าหมายที่แสดงบน HUD ก่อน ถ้าข้อนั้นไม่มีจุดบนแผนที่จึงใช้ข้ออื่นที่ทำได้ตอนนี้ */
  navSpots() {
    const q = this.tracked();
    const cur = q ? this.currentObjective(q)?.id : undefined;
    const spots = this.objectiveSpots();
    const own = spots.filter((s) => s.objective === cur);
    return own.length ? own : spots;
  }

  /** เป้าหมายภารกิจและ NPC ที่มีภารกิจ (พิกัดโลก V3 — ข้อมูลใน config เป็นพิกัดเดิมของโซน) */
  markers(): { x: number; z: number; kind: 'objective' | 'giver' }[] {
    const out: { x: number; z: number; kind: 'objective' | 'giver' }[] = this.objectiveSpots().map((s) => ({ x: s.x, z: s.z, kind: 'objective' }));
    for (const n of NPCS) {
      if (n.phase > CURRENT_PHASE) continue;
      if (this.markerFor(n.id) === '!') { const w = legacyToWorld(n.x, n.z); out.push({ x: w.x, z: w.z, kind: 'giver' }); }
    }
    return out;
  }

  itemName(id: string) { return ITEMS[id]?.name ?? id; }
}
