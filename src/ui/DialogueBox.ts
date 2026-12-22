import { el, uiRoot, escapeHtml } from './dom';
import type { DialoguePlan, DialogueAction } from '../quests/QuestManager';
import type { QuestDef } from '../config/quests';
import { t } from '../localization/i18n';
import { hasPortrait, moodFor, portraitUrl, preloadPortraits } from './portraits';

/** กล่องบทสนทนาภาษาไทย: ข้อความทีละบรรทัด + ปุ่มรับภารกิจ/ขอคำใบ้/ส่งภารกิจ */
export class DialogueBox {
  private root = el('div', 'dialogue hidden');
  private portrait = el('div', 'dlg-portrait');
  private portraitImg: HTMLImageElement | null = null;
  private name = el('div', 'dlg-name');
  private text = el('div', 'dlg-text');
  private extra = el('div');
  private actions = el('div', 'dlg-actions');
  private plan: DialoguePlan | null = null;
  private line = 0;
  private typed = 0;
  private full = '';
  private timer = 0;
  open = false;
  onAction?: (a: DialogueAction, plan: DialoguePlan) => void;
  onClose?: () => void;
  getHint?: (plan: DialoguePlan) => string;
  getQuest?: (id: string) => QuestDef | undefined;
  sfx?: () => void;

  constructor() {
    const main = el('div', 'dlg-main');
    main.append(this.name, this.text, this.extra, this.actions);
    this.root.append(this.portrait, main);
    this.text.addEventListener('click', () => this.advance());
    uiRoot().appendChild(this.root);
  }

  show(plan: DialoguePlan) {
    this.plan = plan;
    this.line = 0;
    this.open = true;
    this.root.classList.remove('hidden');
    document.body.classList.add('dialogue-open');
    this.setPortrait(plan);
    this.name.innerHTML = `${escapeHtml(plan.name)}<small>${escapeHtml(plan.role)}</small>`;
    this.extra.innerHTML = '';
    this.startLine();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.classList.add('hidden');
    document.body.classList.remove('dialogue-open');
    clearInterval(this.timer);
    this.onClose?.();
  }

  /** ภาพสีน้ำของ NPC (ถ้ามี) ไม่งั้นใช้อีโมจิ */
  private setPortrait(plan: DialoguePlan) {
    this.portrait.textContent = '';
    this.portraitImg = null;
    this.portrait.classList.toggle('has-img', hasPortrait(plan.npcId));
    if (!hasPortrait(plan.npcId)) { this.portrait.textContent = plan.portrait; return; }
    preloadPortraits(plan.npcId);
    const img = document.createElement('img');
    img.alt = plan.name;
    img.decoding = 'async';
    img.onerror = () => { this.portrait.classList.remove('has-img'); this.portrait.textContent = plan.portrait; this.portraitImg = null; };
    this.portrait.appendChild(img);
    this.portraitImg = img;
  }

  private startLine() {
    if (!this.plan) return;
    this.full = this.plan.lines[this.line] ?? '';
    if (this.portraitImg) {
      const src = portraitUrl(this.plan.npcId, moodFor(this.full));
      if (!this.portraitImg.src.endsWith(src)) this.portraitImg.src = src;
    }
    this.typed = 0;
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      this.typed += 2;
      this.text.textContent = this.full.slice(0, this.typed);
      if (this.typed >= this.full.length) clearInterval(this.timer);
    }, 22);
    this.renderActions();
  }

  /** E / Space / คลิก: เลื่อนไปบรรทัดถัดไป */
  advance() {
    if (!this.plan) return;
    if (this.typed < this.full.length) { this.typed = this.full.length; this.text.textContent = this.full; clearInterval(this.timer); return; }
    if (this.line < this.plan.lines.length - 1) { this.line++; this.sfx?.(); this.startLine(); return; }
    // บรรทัดสุดท้าย: ถ้ามีปุ่มเดียวที่ไม่ใช่ตัวเลือก ให้กดแทน
    const acts = this.plan.actions;
    if (acts.length === 1) this.act(acts[0]);
  }

  private act(a: DialogueAction) {
    if (!this.plan) return;
    if (a === 'hint') {
      this.extra.innerHTML = `<div class="dlg-hint">💡 ${escapeHtml(this.getHint?.(this.plan) ?? '')}</div>`;
      this.onAction?.(a, this.plan);
      return;
    }
    const plan = this.plan;
    this.close();
    this.onAction?.(a, plan);
  }

  private renderActions() {
    if (!this.plan) return;
    this.actions.innerHTML = '';
    const last = this.line >= this.plan.lines.length - 1;
    if (!last) {
      const nb = el('button', 'btn small', t('dlg.next'));
      nb.addEventListener('click', () => this.advance());
      this.actions.appendChild(nb);
      const skip = el('button', 'btn white small', 'ข้าม ⏭');
      skip.addEventListener('click', () => { this.line = this.plan!.lines.length - 1; this.startLine(); });
      this.actions.appendChild(skip);
      return;
    }
    if (this.plan.questId && this.plan.actions.includes('accept')) {
      const q = this.getQuest?.(this.plan.questId);
      if (q) this.extra.innerHTML = `<div class="dlg-rewards">🎁 ${t('quest.rewards')}: +${q.rewards.xp} XP • 💧 ${q.rewards.coins} เหรียญ</div>`;
    }
    const labels: Record<DialogueAction, [string, string]> = {
      accept: [`✔ ${t('dlg.accept')}`, 'green small'],
      turnin: [`🎉 ${t('dlg.turnin')}`, 'orange small'],
      hint: [`💡 ${t('dlg.hint')}`, 'white small'],
      answer: ['💬 ตอบคำถาม', 'green small'],
      close: [t('dlg.close'), 'white small'],
    };
    for (const a of this.plan.actions) {
      const [label, cls] = labels[a];
      const b = el('button', `btn ${cls}`, label);
      b.addEventListener('click', () => this.act(a));
      this.actions.appendChild(b);
    }
  }
}
