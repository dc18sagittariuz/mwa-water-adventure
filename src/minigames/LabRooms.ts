import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { LAB_SAMPLES, COLOR_STANDARDS, criterion, fmtValue, type LabParamId, type LabSample } from '../config/labCriteria';
import { feedbackBox, stepOrder, sampleTabs, lerpColor, turbidColor, type Sfx } from './common';

/**
 * Quest 09: ห้องปฏิบัติการ 3 ห้อง (ข้อมูลจำลองทั้งหมดจาก src/config/labCriteria.ts)
 * - ห้องกายภาพ: ขั้นตอนวัดความขุ่น + เทียบสีกับหลอดมาตรฐาน
 * - ห้องเคมี: สอบเทียบเครื่องวัด pH, วัดการนำไฟฟ้า/TDS, วัดคลอรีนอิสระด้วยการเทียบสี DPD
 * - ห้องจุลชีววิทยา: ขั้นตอนปลอดเชื้อ, บ่มเชื้อ, นับโคโลนี
 */

/**
 * ชุดตัวอย่างที่กำลังตรวจ: ค่าเริ่มต้นคือขวด A–C ของ Quest 09
 * ภารกิจอื่น (เช่น นักสำรวจคุณภาพน้ำชุมชน) ส่งชุดตัวอย่างของตัวเองมาได้ผ่าน LabOptions โดยใช้มินิเกมเดิม
 */
export interface LabOptions { samples?: LabSample[]; /** ข้อความปิดท้ายเมื่อตรวจครบ */ doneNote?: string }
let S: LabSample[] = LAB_SAMPLES;
let DONE_NOTE = '';
const useSamples = (o?: LabOptions) => { S = o?.samples?.length ? o.samples : LAB_SAMPLES; DONE_NOTE = o?.doneNote ?? ''; };
const isDefaultSet = () => S === LAB_SAMPLES;

const SIM_NOTE = '<span class="sim-tag">⚠️ ค่าที่อ่านได้และเกณฑ์เป็นข้อมูลจำลองเพื่อการเรียนรู้</span>';
const colorOf = (ptco: number) => lerpColor('#f4fbff', '#c98a1e', ptco / 30);
const dpdColor = (cl: number) => lerpColor('#fbf7f9', '#b0125b', cl / 1.6);

function readingTable(ids: LabParamId[], filled: Set<string>) {
  const rows = ids.map((id) => {
    const c = criterion(id);
    const cells = S.map((s) => {
      const k = `${id}:${s.id}`;
      return `<td data-cell="${k}">${filled.has(k) ? `<b>${fmtValue(id, s.values[id])}</b>` : '—'}</td>`;
    }).join('');
    return `<tr><th>${c.name}${c.unit ? ` <small>(${c.unit})</small>` : ''}</th>${cells}<td class="crit">${c.label}</td></tr>`;
  }).join('');
  return `<table class="lab-table"><thead><tr><th>ค่าที่ตรวจ</th>${S.map((s) => `<th>ขวด ${s.code}</th>`).join('')}<th>เกณฑ์ตัวอย่าง</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function samplesLegend() {
  return `<div class="sample-legend">${S.map((s) => `<span><i style="background:${s.tint}"></i><b>ขวด ${s.code}</b> ${s.name}</span>`).join('')}</div>`;
}

/* ===================== ห้องกายภาพ ===================== */
export function openLabPhysical(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx, opts?: LabOptions) {
  useSamples(opts);
  const m = openModal('🔦 ห้องตรวจวิเคราะห์ทางกายภาพ: ความขุ่นและสี', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', `<b>เป้าหมาย:</b> วัด <b>ความขุ่น</b> ด้วยเครื่องวัดความขุ่น และ <b>เทียบสี</b> ของน้ำกับหลอดสีมาตรฐาน ให้ครบทั้ง 3 ขวด<br>${SIM_NOTE}`));
  m.body.insertAdjacentHTML('beforeend', samplesLegend());
  const table = el('div');
  const filled = new Set<string>();
  const redraw = () => { table.innerHTML = readingTable(['turbidity', 'color'], filled); };
  const area = el('div');
  const { fb, say: say0 } = feedbackBox();
  const say = (html: string, bad = false) => { say0(html, bad); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  m.body.append(area, fb, table);
  redraw();
  let stage: 'turb' | 'measure' | 'color' | 'done' = 'turb';

  stepOrder(area, '① วัดความขุ่น: แตะขั้นตอนตามลำดับที่ถูกต้อง', [
    { icon: '🔄', text: 'กลับขวดตัวอย่างเบา ๆ ให้ตะกอนกระจาย', why: 'ถ้าไม่ผสมให้ทั่ว ตะกอนที่นอนก้นขวดจะไม่ถูกวัด ค่าจะต่ำกว่าความจริง' },
    { icon: '🧪', text: 'รินน้ำตัวอย่างใส่หลอดวัด (Vial)', why: 'หลอดวัดเป็นแก้วใสพิเศษ ให้แสงผ่านได้สม่ำเสมอ' },
    { icon: '🧻', text: 'เช็ดหลอดให้สะอาด ไม่มีรอยนิ้วมือ', why: 'รอยนิ้วมือหรือหยดน้ำทำให้แสงกระเจิง ค่าความขุ่นจะสูงเกินจริง' },
    { icon: '🔦', text: 'ใส่หลอดในเครื่องแล้วกดอ่านค่า', why: 'เครื่องส่องแสงผ่านน้ำแล้ววัดแสงที่กระเจิงจากอนุภาค' },
  ], sfx, say, () => { stage = 'measure'; measureTurbidity(); });

  function measureTurbidity() {
    const box = el('div', 'meter-row');
    area.appendChild(box);
    S.forEach((s, i) => {
      const v = s.values.turbidity;
      const card = el('div', 'meter-card', `<div class="vial" style="background:${turbidColor(v * 4)}"></div><div class="meter-lcd" data-lcd="${s.id}">---</div><small>ขวด ${s.code}</small>`);
      box.appendChild(card);
      setTimeout(() => {
        const lcd = card.querySelector('.meter-lcd')!;
        let t = 0;
        const iv = setInterval(() => {
          t = Math.min(1, t + 0.2);
          lcd.textContent = `${(v * t).toFixed(2)} NTU`;
          if (t >= 1) {
            clearInterval(iv);
            filled.add(`turbidity:${s.id}`);
            redraw();
            sfx('pickup');
            if (i === S.length - 1) {
              say(isDefaultSet() ? '📋 บันทึกความขุ่นครบแล้ว ขวด C ขุ่นกว่าขวดอื่นชัดเจน ต่อไปเทียบสีของน้ำ' : '📋 บันทึกความขุ่นครบแล้ว ต่อไปเทียบสีของน้ำ');
              stage = 'color';
              startColor();
            }
          }
        }, 90);
      }, 350 + i * 650);
    });
  }

  function startColor() {
    const wrap = el('div', 'color-wrap');
    wrap.appendChild(el('div', 'steps-title', '② เทียบสี: เลือกหลอดมาตรฐานที่สีใกล้เคียงกับตัวอย่างที่สุด'));
    const done = new Set<number>();
    let cur = 0;
    const tabs = sampleTabs(wrap, S.map((s) => `ขวด ${s.code}`), (i) => { cur = i; render(); sfx('click'); });
    const view = el('div', 'color-view');
    wrap.appendChild(view);
    area.appendChild(wrap);
    function render() {
      tabs.set(cur, done);
      const s = S[cur];
      view.innerHTML = '';
      view.appendChild(el('div', 'color-sample', `<div class="tube big" style="background:${colorOf(s.values.color)}"></div><small>ขวด ${s.code}</small>`));
      const stds = el('div', 'color-stds');
      for (const v of COLOR_STANDARDS) {
        const b = el('button', 'color-std', `<div class="tube" style="background:${colorOf(v)}"></div><small>${v}</small>`);
        b.dataset.std = String(v);
        b.addEventListener('click', (e) => { e.stopPropagation(); pick(v); });
        stds.appendChild(b);
      }
      view.appendChild(stds);
    }
    function pick(v: number) {
      const s = S[cur];
      if (done.has(cur)) { say(`ขวด ${s.code} บันทึกแล้ว เลือกขวดอื่นได้เลย`); return; }
      const best = COLOR_STANDARDS.reduce((a, b) => (Math.abs(b - s.values.color) < Math.abs(a - s.values.color) ? b : a));
      if (v !== best) {
        sfx('error');
        say(`🤔 หลอด ${v} สี${v > best ? 'เข้ม' : 'อ่อน'}กว่าตัวอย่าง ลองดูหลอดที่สี${v > best ? 'อ่อน' : 'เข้ม'}กว่านี้`, true);
        return;
      }
      sfx('pickup');
      done.add(cur);
      filled.add(`color:${s.id}`);
      redraw();
      if (done.size === S.length) {
        stage = 'done';
        say(`🎉 ตรวจทางกายภาพครบทั้ง ${S.length} ขวดแล้ว! ${DONE_NOTE || 'ผลจะถูกส่งไปที่จอแสดงผลหน้าอาคาร'}`);
        hintBtn.classList.add('hidden');
        finishBtn.classList.remove('hidden');
      } else {
        say(`✅ ขวด ${s.code} สีประมาณ ${v} หน่วย Pt-Co บันทึกแล้ว ต่อไปเลือกขวดถัดไป`);
        cur = [0, 1, 2].find((k) => !done.has(k)) ?? cur;
      }
      render();
    }
    render();
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    if (stage === 'turb') onHint('เริ่มจากผสมตัวอย่างให้ทั่ว แล้วรินใส่หลอด เช็ดหลอด และอ่านค่าเป็นขั้นสุดท้าย');
    else if (stage === 'color') onHint('มองสีหลอดตัวอย่างทางซ้าย แล้วเลือกหลอดมาตรฐานที่สีเหมือนที่สุด ตัวเลขยิ่งมากสียิ่งเข้ม');
    else onHint('รอเครื่องอ่านค่าสักครู่นะ');
  });
  const finishBtn = button('✔ บันทึกผลห้องกายภาพ', 'green', () => { m.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  m.foot.append(hintBtn, finishBtn);
}

/* ===================== ห้องเคมี ===================== */
export function openLabChemical(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx, opts?: LabOptions) {
  useSamples(opts);
  const m = openModal('⚗️ ห้องตรวจวิเคราะห์ทางเคมี: pH การนำไฟฟ้า TDS และคลอรีน', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', `<b>เป้าหมาย:</b> ① สอบเทียบเครื่องวัด pH แล้ววัด ② วัดการนำไฟฟ้าและ TDS ③ วัดคลอรีนอิสระคงเหลือด้วยการเทียบสี ให้ครบทั้ง 3 ขวด<br>${SIM_NOTE}`));
  m.body.insertAdjacentHTML('beforeend', samplesLegend());
  const filled = new Set<string>();
  const table = el('div');
  const redraw = () => { table.innerHTML = readingTable(['ph', 'conductivity', 'tds', 'chlorine'], filled); };
  const area = el('div');
  const { fb, say: say0 } = feedbackBox();
  const say = (html: string, bad = false) => { say0(html, bad); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  m.body.append(area, fb, table);
  redraw();
  let stage: 'cal' | 'ec' | 'cl' | 'done' = 'cal';

  stepOrder(area, '① สอบเทียบเครื่องวัด pH (Calibration) แล้ววัดตัวอย่าง', [
    { icon: '💧', text: 'ล้างหัววัดด้วยน้ำกลั่น แล้วซับเบา ๆ', why: 'ล้างเพื่อไม่ให้น้ำยาหรือตัวอย่างก่อนหน้าปนเปื้อน' },
    { icon: '🟢', text: 'จุ่มในน้ำยามาตรฐาน pH 7.00 กดสอบเทียบ', why: 'เริ่มสอบเทียบที่จุดกลาง pH 7 ก่อนเสมอ' },
    { icon: '🔴', text: 'ล้างหัววัด แล้วสอบเทียบกับ pH 4.00', why: 'จุดที่สองช่วยให้เครื่องอ่านค่าช่วงกรดได้แม่นยำ' },
    { icon: '📟', text: 'ล้างหัววัด จุ่มตัวอย่าง รอค่านิ่งแล้วอ่าน', why: 'ต้องรอให้ตัวเลขนิ่งก่อนอ่าน ไม่งั้นค่าจะคลาดเคลื่อน' },
  ], sfx, say, () => {
    S.forEach((s, i) => setTimeout(() => { filled.add(`ph:${s.id}`); redraw(); sfx('pickup'); if (i === 2) { say('📋 บันทึกค่า pH ครบแล้ว ต่อไปวัดการนำไฟฟ้าและ TDS'); stage = 'ec'; startEC(); } }, 300 + i * 500));
  });

  function startEC() {
    const wrap = el('div', 'ec-wrap');
    wrap.appendChild(el('div', 'steps-title', '② แตะบีกเกอร์แต่ละใบเพื่อจุ่มหัววัดการนำไฟฟ้า (เครื่องคำนวณ TDS ให้ด้วย)'));
    const row = el('div', 'meter-row');
    const done = new Set<string>();
    for (const s of S) {
      const b = el('button', 'beaker-btn', `<div class="beaker" style="background:${s.tint}"></div><div class="meter-lcd">แตะเพื่อวัด</div><small>ขวด ${s.code}</small>`);
      b.dataset.beaker = s.id;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (done.has(s.id)) return;
        done.add(s.id);
        sfx('click');
        b.querySelector('.meter-lcd')!.textContent = '⏳ รอค่านิ่ง...';
        setTimeout(() => {
          b.querySelector('.meter-lcd')!.innerHTML = `${s.values.conductivity} µS/cm<br>TDS ${s.values.tds} mg/L`;
          b.classList.add('done');
          filled.add(`conductivity:${s.id}`); filled.add(`tds:${s.id}`);
          redraw();
          sfx('pickup');
          if (done.size === S.length && stage === 'ec') {
            say('📋 สังเกตไหม? TDS ของทั้ง 3 ขวดใกล้กันมาก เพราะการตกตะกอนและกรองไม่ได้ลดสารที่ละลายน้ำ ต่อไปวัดคลอรีนอิสระคงเหลือ');
            stage = 'cl';
            startCl();
          }
        }, 600);
      });
      row.appendChild(b);
    }
    wrap.appendChild(row);
    area.appendChild(wrap);
  }

  function startCl() {
    const wrap = el('div', 'cl-wrap');
    wrap.appendChild(el('div', 'steps-title', '③ คลอรีนอิสระคงเหลือ (DPD): เติมผงน้ำยา น้ำจะเป็นสีชมพูตามปริมาณคลอรีน แล้วเลื่อนแถบเทียบสีให้ตรง'));
    const done = new Set<number>();
    let cur = 0;
    let reagent = false;
    const tabs = sampleTabs(wrap, S.map((s) => `ขวด ${s.code}`), (i) => { cur = i; reagent = done.has(i); render(); sfx('click'); });
    const view = el('div', 'dpd-view');
    wrap.appendChild(view);
    area.appendChild(wrap);
    function render() {
      tabs.set(cur, done);
      const s = S[cur];
      const v = s.values.chlorine;
      view.innerHTML = `
        <div class="dpd-cells">
          <div><div class="cuvette" data-cuv style="background:${reagent ? dpdColor(v) : s.tint}"></div><small>ตัวอย่างขวด ${s.code}</small></div>
          <div><div class="cuvette" data-ref style="background:${dpdColor(done.has(cur) ? v : 0)}"></div><small>แถบเทียบสี</small></div>
        </div>
        <label class="dpd-slider">เลื่อนแถบเทียบ: <b data-val>${done.has(cur) ? v.toFixed(2) : '0.00'}</b> mg/L<input type="range" min="0" max="2" step="0.05" value="${done.has(cur) ? v : 0}" aria-label="ค่าคลอรีนบนแถบเทียบสี"></label>`;
      const add = button(reagent ? '✔ เติมน้ำยาแล้ว' : '🧂 เติมผงน้ำยา DPD', 'white small', () => {
        if (reagent) return;
        reagent = true;
        sfx('click');
        (view.querySelector('[data-cuv]') as HTMLElement).style.background = dpdColor(v);
        say(v < 0.05 ? 'น้ำไม่เปลี่ยนสีเลย ลองเทียบดูว่าตรงกับค่าไหน' : 'น้ำเปลี่ยนเป็นสีชมพูแล้ว เลื่อนแถบเทียบให้สีเหมือนกันที่สุด');
      });
      add.dataset.reagent = '1';
      const read = button('📏 อ่านค่า', 'small', () => {
        if (done.has(cur)) { say(`ขวด ${s.code} บันทึกแล้ว`); return; }
        if (!reagent) { sfx('error'); say('ต้องเติมผงน้ำยา DPD ก่อน น้ำจึงจะเปลี่ยนสีตามปริมาณคลอรีน', true); return; }
        const val = Number(range.value);
        if (Math.abs(val - v) > 0.1 + 1e-6) {
          sfx('error');
          say(`🤔 สีบนแถบเทียบ${val > v ? 'เข้ม' : 'อ่อน'}กว่าตัวอย่าง ลอง${val > v ? 'ลด' : 'เพิ่ม'}ค่าลงอีกนิด`, true);
          return;
        }
        sfx('pickup');
        done.add(cur);
        filled.add(`chlorine:${s.id}`);
        redraw();
        if (done.size === S.length) {
          stage = 'done';
          say('🎉 ตรวจทางเคมีครบทั้ง 3 ขวดแล้ว! ลองดูตารางว่าขวดไหนมีคลอรีนอิสระคงเหลือน้อยเกินไป');
          hintBtn.classList.add('hidden');
          finishBtn.classList.remove('hidden');
        } else {
          say(`✅ ขวด ${s.code} คลอรีนอิสระคงเหลือ ≈ ${fmtValue('chlorine', v)} mg/L บันทึกแล้ว`);
          cur = [0, 1, 2].find((k) => !done.has(k)) ?? cur;
          reagent = false;
        }
        render();
      });
      read.dataset.read = '1';
      const btns = el('div', 'dpd-btns');
      btns.append(add, read);
      view.appendChild(btns);
      const range = view.querySelector('input') as HTMLInputElement;
      const ref = view.querySelector('[data-ref]') as HTMLElement;
      const out = view.querySelector('[data-val]') as HTMLElement;
      range.addEventListener('input', () => { ref.style.background = dpdColor(Number(range.value)); out.textContent = Number(range.value).toFixed(2); });
    }
    render();
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    if (stage === 'cal') onHint('ล้างหัววัดก่อน แล้วสอบเทียบ pH 7 ก่อน pH 4 จากนั้นจึงวัดตัวอย่าง');
    else if (stage === 'ec') onHint('แตะบีกเกอร์ทั้ง 3 ใบให้ครบ');
    else onHint('กดเติมผงน้ำยา DPD แล้วเลื่อนแถบให้สีทั้งสองช่องเหมือนกัน ถ้าน้ำไม่เปลี่ยนสีเลย แปลว่าแทบไม่มีคลอรีน');
  });
  const finishBtn = button('✔ บันทึกผลห้องเคมี', 'green', () => { m.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  m.foot.append(hintBtn, finishBtn);
}

/* ===================== ห้องจุลชีววิทยา ===================== */
type ColonyKind = 'coli' | 'ecoli' | 'other';
interface Colony { x: number; y: number; r: number; kind: ColonyKind }

/** สร้างโคโลนีบนจานเพาะเชื้อจากค่าใน config (ตำแหน่งคงที่) */
function colonies(sampleIndex: number): Colony[] {
  const s = S[sampleIndex];
  const ec = Math.round(s.values.ecoli), tc = Math.round(s.values.coliform);
  const kinds: ColonyKind[] = [...Array(ec).fill('ecoli'), ...Array(Math.max(0, tc - ec)).fill('coli'), ...Array(sampleIndex).fill('other')];
  const out: Colony[] = [];
  let seed = 17 + sampleIndex * 31;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (const kind of kinds) {
    for (let tries = 0; tries < 60; tries++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 38;
      const x = 50 + Math.cos(a) * d, y = 50 + Math.sin(a) * d;
      if (out.every((c) => Math.hypot(c.x - x, c.y - y) > 11)) { out.push({ x, y, r: kind === 'other' ? 4.2 : 3.4 + rnd() * 1.2, kind }); break; }
    }
  }
  return out;
}

export function openLabMicro(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx, opts?: LabOptions) {
  useSamples(opts);
  const m = openModal('🧫 ห้องตรวจวิเคราะห์ทางจุลชีววิทยา: โคลิฟอร์มและ E. coli', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', `<b>เป้าหมาย:</b> ทำงานแบบปลอดเชื้อ กรองตัวอย่าง บ่มเชื้อ แล้ว <b>นับโคโลนี</b> บนจานเพาะเชื้อของทั้ง 3 ขวด<br>${SIM_NOTE}`));
  m.body.insertAdjacentHTML('beforeend', samplesLegend());
  const filled = new Set<string>();
  const table = el('div');
  const redraw = () => { table.innerHTML = readingTable(['coliform', 'ecoli'], filled); };
  const area = el('div');
  const { fb, say: say0 } = feedbackBox();
  const say = (html: string, bad = false) => { say0(html, bad); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  m.body.append(area, fb, table);
  redraw();
  let stage: 'steps' | 'incubate' | 'count' | 'done' = 'steps';

  stepOrder(area, '① ขั้นตอนตรวจเชื้อแบบปลอดเชื้อ (เรียงให้ถูก)', [
    { icon: '🧤', text: 'ล้างมือ สวมถุงมือและเสื้อกาวน์', why: 'ป้องกันเชื้อจากมือเราปนลงไปในตัวอย่าง' },
    { icon: '🧴', text: 'เช็ดโต๊ะและตู้ปลอดเชื้อด้วยแอลกอฮอล์', why: 'พื้นที่ทำงานต้องสะอาด ผลตรวจจึงเชื่อถือได้' },
    { icon: '🫙', text: 'กรองตัวอย่าง 100 mL ผ่านแผ่นกรองเมมเบรน', why: 'แบคทีเรียตัวเล็กมาก แผ่นกรองช่วยดักเชื้อทั้งหมดใน 100 mL ไว้บนแผ่นเดียว' },
    { icon: '🧫', text: 'วางแผ่นกรองบนอาหารเลี้ยงเชื้อ ปิดฝาจาน', why: 'อาหารเลี้ยงเชื้อให้แบคทีเรียโตจนเห็นเป็นจุด (โคโลนี)' },
    { icon: '🌡️', text: 'นำเข้าตู้บ่มเชื้อ', why: 'ต้องบ่มที่อุณหภูมิเหมาะสมประมาณ 1 วัน เชื้อจึงโตพอให้มองเห็น' },
  ], sfx, say, () => { stage = 'incubate'; startIncubate(); });

  function startIncubate() {
    const wrap = el('div', 'incubate');
    const clock = el('div', 'inc-clock', '⏱️ 0 ชม.');
    const go = button('⏩ บ่มเชื้อ (เร่งเวลาในเกม)', 'small', () => {
      if (stage !== 'incubate') return;
      go.disabled = true;
      sfx('motor');
      let h = 0;
      const iv = setInterval(() => {
        h += 2;
        clock.textContent = `⏱️ ${h} ชม.`;
        if (h >= 24) { clearInterval(iv); sfx('success'); stage = 'count'; say('⏰ ครบ 24 ชั่วโมงแล้ว! นำจานออกมานับโคโลนี'); startCount(); }
      }, 110);
    });
    go.dataset.incubate = '1';
    wrap.append(el('div', 'steps-title', '② บ่มเชื้อประมาณ 24 ชั่วโมง'), clock, go);
    area.appendChild(wrap);
  }

  function startCount() {
    const wrap = el('div', 'count-wrap');
    wrap.appendChild(el('div', 'steps-title', '③ แตะโคโลนีที่ต้องนับบนจาน แล้วกด "บันทึกผลจานนี้"'));
    wrap.appendChild(el('div', 'colony-legend', '<span><i class="coli"></i>สีชมพูแดง = โคลิฟอร์ม</span><span><i class="ecoli"></i>สีน้ำเงินม่วง = E. coli (นับเป็นโคลิฟอร์มด้วย)</span><span><i class="other"></i>สีขาว = แบคทีเรียอื่น ไม่ต้องนับ</span><small>(สีโคโลนีเป็นแบบจำลองของอาหารเลี้ยงเชื้อชนิดเปลี่ยนสี)</small>'));
    const done = new Set<number>();
    let cur = 0;
    const marked = new Map<number, Set<number>>();
    const tabs = sampleTabs(wrap, S.map((s) => `จาน ${s.code}`), (i) => { cur = i; render(); sfx('click'); });
    const view = el('div', 'plate-view');
    wrap.appendChild(view);
    area.appendChild(wrap);
    function render() {
      tabs.set(cur, done);
      const cols = colonies(cur);
      const mk = marked.get(cur) ?? new Set<number>();
      marked.set(cur, mk);
      view.innerHTML = '';
      const plate = el('div', 'plate');
      cols.forEach((c, i) => {
        const b = el('button', `colony ${c.kind}${mk.has(i) ? ' marked' : ''}`);
        b.style.left = `${c.x}%`; b.style.top = `${c.y}%`;
        b.style.width = b.style.height = `${c.r * 2}%`;
        b.dataset.colony = c.kind;
        b.setAttribute('aria-label', 'โคโลนี');
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (done.has(cur)) return;
          if (mk.has(i)) mk.delete(i); else mk.add(i);
          b.classList.toggle('marked');
          sfx('click');
          counter.textContent = `แตะแล้ว ${mk.size} โคโลนี`;
        });
        plate.appendChild(b);
      });
      const side = el('div', 'plate-side');
      const counter = el('div', 'meter-lcd', done.has(cur) ? 'บันทึกแล้ว ✔' : `แตะแล้ว ${mk.size} โคโลนี`);
      const save = button(cols.some((c) => c.kind !== 'other') ? '📝 บันทึกผลจานนี้' : '📝 บันทึกผลจานนี้ (ไม่พบโคโลนีเป้าหมาย = แตะ 0)', 'small', () => check());
      save.dataset.save = '1';
      side.append(el('div', '', `<b>จาน ${S[cur].code}</b>`), counter, save);
      view.append(plate, side);
    }
    function check() {
      if (done.has(cur)) return;
      const cols = colonies(cur);
      const mk = marked.get(cur)!;
      const wrongOther = [...mk].some((i) => cols[i].kind === 'other');
      const missed = cols.some((c, i) => c.kind !== 'other' && !mk.has(i));
      if (wrongOther) { sfx('error'); say('⚠️ โคโลนีสีขาวไม่ใช่กลุ่มโคลิฟอร์มบนอาหารชนิดนี้ ไม่ต้องนับ แตะซ้ำเพื่อยกเลิก', true); return; }
      if (missed) { sfx('error'); say('🤔 ยังนับไม่ครบ ลองมองให้ทั่วจาน รวมถึงขอบจานด้วย', true); return; }
      const s = S[cur];
      done.add(cur);
      filled.add(`coliform:${s.id}`); filled.add(`ecoli:${s.id}`);
      redraw();
      sfx('pickup');
      if (done.size === S.length) {
        stage = 'done';
        say(`🎉 นับโคโลนีครบทั้ง ${S.length} จาน! ขวดไหนพบเชื้อ? ลองดูตารางด้านล่าง ${DONE_NOTE || 'แล้วไปแปลผลที่จอหน้าอาคาร'}`);
        hintBtn.classList.add('hidden');
        finishBtn.classList.remove('hidden');
      } else {
        const tc = s.values.coliform, ec = s.values.ecoli;
        say(tc ? `✅ จาน ${s.code}: โคลิฟอร์ม ${tc} โคโลนี (เป็น E. coli ${ec}) ต่อ 100 mL บันทึกแล้ว` : `✅ จาน ${s.code}: ไม่พบโคลิฟอร์มใน 100 mL บันทึกแล้ว`);
        cur = [0, 1, 2].find((k) => !done.has(k)) ?? cur;
      }
      render();
    }
    render();
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    if (stage === 'steps') onHint('เตรียมตัวและพื้นที่ให้สะอาดก่อน แล้วกรอง วางบนอาหารเลี้ยงเชื้อ และบ่มเป็นขั้นสุดท้าย');
    else if (stage === 'incubate') onHint('กดปุ่มบ่มเชื้อเพื่อเร่งเวลา 24 ชั่วโมงในเกม');
    else onHint('นับเฉพาะโคโลนีสีชมพูแดงและสีน้ำเงินม่วง ไม่นับสีขาว ถ้าไม่มีโคโลนีเป้าหมายก็กดบันทึกได้เลย');
  });
  const finishBtn = button('✔ บันทึกผลห้องจุลชีววิทยา', 'green', () => { m.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  m.foot.append(hintBtn, finishBtn);
}
