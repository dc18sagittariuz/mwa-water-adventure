import { el } from '../ui/dom';
import { bus } from '../core/EventBus';

export type Sfx = (n: 'click' | 'success' | 'error' | 'motor' | 'pickup') => void;

/** กล่องข้อความตอบกลับใต้มินิเกม */
export function feedbackBox() {
  const fb = el('div', 'feedback hidden');
  fb.setAttribute('role', 'status');
  fb.setAttribute('aria-live', 'polite');
  const say = (html: string, bad = false) => {
    fb.classList.remove('hidden');
    fb.classList.toggle('bad', bad);
    fb.innerHTML = html;
  };
  return { fb, say };
}

/** คำถามแบบเลือกตอบ (ตอบผิดได้ ลองใหม่ได้) */
export function quiz(container: HTMLElement, q: { text: string; options: string[]; correct: number; explain: string; wrong: string }, sfx: Sfx, onCorrect: () => void) {
  const box = el('div', 'mg-quiz');
  box.appendChild(el('div', 'mg-q', `❓ ${q.text}`));
  const opts = el('div', 'mg-opts');
  const { fb, say } = feedbackBox();
  let done = false;
  q.options.forEach((t, i) => {
    const b = el('button', 'btn white small', t);
    b.dataset.ans = String(i);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (done) return;
      bus.emit('quiz:answer', { question: q.text, option: t, index: i, correct: i === q.correct });
      if (i === q.correct) {
        done = true;
        b.classList.add('right');
        sfx('success');
        say(`✅ ถูกต้อง! ${q.explain}`);
        onCorrect();
      } else {
        b.classList.add('wrongans');
        sfx('error');
        say(`🤔 ${q.wrong}`, true);
      }
    });
    opts.appendChild(b);
  });
  box.append(opts, fb);
  container.appendChild(box);
  return box;
}

export const lerpColor = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) + ((((pb >> s) & 255) - ((pa >> s) & 255)) * Math.max(0, Math.min(1, t))));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

/** สีน้ำตามความขุ่น (จำลอง) */
export const turbidColor = (ntu: number) => lerpColor('#dff3fb', '#a1887f', Math.min(1, Math.max(0, ntu) / 30));

export interface StepDef { text: string; icon: string; why: string }

/**
 * เรียงขั้นตอนการทำงานให้ถูกลำดับ: ปุ่มขั้นตอนถูกสลับตำแหน่ง ผู้เล่นแตะตามลำดับที่ถูก
 * ถ้าแตะผิด จะบอกเหตุผลของขั้นที่ควรทำก่อน แล้วลองต่อได้ทันที
 */
export function stepOrder(container: HTMLElement, title: string, steps: StepDef[], sfx: Sfx, say: (html: string, bad?: boolean) => void, onDone: () => void) {
  const box = el('div', 'steps-wrap');
  box.appendChild(el('div', 'steps-title', title));
  const list = el('ol', 'step-list');
  const btns = el('div', 'step-btns');
  box.append(list, btns);
  container.appendChild(box);
  let next = 0;
  const order = steps.map((_, i) => i);
  // สลับตำแหน่งแบบคงที่ (ไม่ใช้การสุ่ม เพื่อให้ทดสอบซ้ำได้)
  for (let i = order.length - 1; i > 0; i--) { const j = (i * 7 + 3) % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  if (order.every((v, i) => v === i)) order.reverse();
  steps.forEach(() => list.appendChild(el('li', '', '…')));
  for (const i of order) {
    const s = steps[i];
    const b = el('button', 'step-btn', `<span>${s.icon}</span>${s.text}`);
    b.dataset.step = String(i);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (next >= steps.length || b.disabled) return;
      if (i === next) {
        sfx('click');
        b.disabled = true;
        b.classList.add('done');
        const li = list.children[next] as HTMLElement;
        li.innerHTML = `${s.icon} ${s.text}`;
        li.classList.add('done');
        next++;
        if (next === steps.length) { sfx('success'); say(`✅ ทำครบทุกขั้นตอนถูกต้อง!`); onDone(); }
        else say(`👍 ${s.why}`);
      } else {
        sfx('error');
        say(`⚠️ ยังไม่ใช่ขั้นนี้ — ต้อง <b>${steps[next].text}</b> ก่อน: ${steps[next].why}`, true);
      }
    });
    btns.appendChild(b);
  }
  return box;
}

/** แท็บเลือกตัวอย่างน้ำ A/B/C */
export function sampleTabs(container: HTMLElement, codes: string[], onPick: (i: number) => void) {
  const row = el('div', 'sample-tabs');
  const bs = codes.map((c, i) => {
    const b = el('button', 'sample-tab', c);
    b.dataset.sample = String(i);
    b.addEventListener('click', (e) => { e.stopPropagation(); onPick(i); });
    row.appendChild(b);
    return b;
  });
  container.appendChild(row);
  return {
    row,
    set(i: number, done: Set<number>) { bs.forEach((b, k) => { b.classList.toggle('sel', k === i); b.classList.toggle('done', done.has(k)); }); },
  };
}
