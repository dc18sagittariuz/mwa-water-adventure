import { el } from '../ui/dom';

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
