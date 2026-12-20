import { openModal } from '../ui/Modal';
import { el, button } from '../ui/dom';
import { LAB_CRITERIA, LAB_SAMPLES, CLEAR_TANK_SIM, failedParams, fmtValue, criterion, meets, type LabParamId } from '../config/labCriteria';
import { feedbackBox, quiz, type Sfx } from './common';

/**
 * Quest 09 (ขั้นสุดท้าย): จอแสดงผลหน้าอาคาร
 * ผู้เล่นแตะช่องค่าที่ "ไม่ผ่านเกณฑ์" ของแต่ละขวด ระบบตรวจคำตอบจากเกณฑ์ใน config (ไม่ได้ฝังคำตอบไว้)
 */
export function openLabReport(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const m = openModal('📊 จอแสดงผล: แปลผลคุณภาพน้ำ', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> เทียบค่าที่ตรวจได้กับ <b>เกณฑ์คุณภาพน้ำประปา กปน.</b> แล้ว <b>แตะช่องที่ไม่ผ่านเกณฑ์</b> ให้เป็นสีแดง แถวล่างสุดจะสรุปว่าแต่ละขวดผ่านหรือไม่ผ่าน จากนั้นกด "ส่งผลการแปลผล"<br><span class="sim-tag">⚠️ เกณฑ์ตามประกาศ กปน. 11 ต.ค. 2565 ส่วนค่าในขวดตัวอย่างเป็นข้อมูลจำลองเพื่อการเรียนรู้</span>'));
  const marks = new Map<string, boolean>();
  const tbl = el('table', 'lab-table report');
  const { fb, say: say0 } = feedbackBox();
  const say = (html: string, bad = false) => { say0(html, bad); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const quizArea = el('div');
  m.body.append(tbl, fb, quizArea);
  let locked = false;

  function render() {
    const head = `<thead><tr><th>ค่าที่ตรวจ</th><th>เกณฑ์ กปน.</th>${LAB_SAMPLES.map((s) => `<th>ขวด ${s.code}<br><small>${s.name}</small></th>`).join('')}</tr></thead>`;
    tbl.innerHTML = head;
    const body = el('tbody');
    for (const c of LAB_CRITERIA) {
      const tr = el('tr');
      tr.appendChild(el('th', '', `${c.name}${c.unit ? ` <small>(${c.unit})</small>` : ''}`));
      tr.appendChild(el('td', 'crit', c.label));
      for (const s of LAB_SAMPLES) {
        const k = `${s.id}:${c.id}`;
        const td = el('td', `pick${marks.get(k) ? ' fail' : ''}`);
        const b = el('button', 'cell-btn', `${fmtValue(c.id, s.values[c.id])}`);
        b.dataset.cell = k;
        b.setAttribute('aria-pressed', marks.get(k) ? 'true' : 'false');
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (locked) return;
          marks.set(k, !marks.get(k));
          sfx('click');
          render();
        });
        td.appendChild(b);
        tr.appendChild(td);
      }
      body.appendChild(tr);
    }
    const sum = el('tr', 'sum');
    sum.appendChild(el('th', '', 'สรุปผล'));
    sum.appendChild(el('td', 'crit', 'ผ่านทุกค่า = ผ่าน'));
    for (const s of LAB_SAMPLES) {
      const anyFail = LAB_CRITERIA.some((c) => marks.get(`${s.id}:${c.id}`));
      sum.appendChild(el('td', anyFail ? 'bad' : 'good', anyFail ? '❌ ไม่ผ่าน' : '✅ ผ่าน'));
    }
    body.appendChild(sum);
    tbl.appendChild(body);
  }

  function submit() {
    if (locked) return;
    for (const s of LAB_SAMPLES) {
      const truth = new Set<LabParamId>(failedParams(s));
      for (const c of LAB_CRITERIA) {
        const marked = !!marks.get(`${s.id}:${c.id}`);
        if (marked && !truth.has(c.id)) {
          sfx('error');
          say(`🤔 ขวด ${s.code}: ${c.name} = ${fmtValue(c.id, s.values[c.id])} ยังอยู่ในเกณฑ์ (${c.label}) ไม่ควรเป็นสีแดง`, true);
          return;
        }
        if (!marked && truth.has(c.id)) {
          sfx('error');
          say(`🤔 ขวด ${s.code} ยังมีค่าที่ไม่ผ่านเกณฑ์ที่ยังไม่ได้แตะ ลองเทียบทีละแถวอีกครั้ง (ดูแถว "${c.short}")`, true);
          return;
        }
      }
    }
    locked = true;
    sfx('success');
    const lines = LAB_SAMPLES.map((s) => {
      const f = failedParams(s);
      return `<li><b>ขวด ${s.code}</b> ${f.length ? `❌ ไม่ผ่าน (${f.map((id) => criterion(id).short).join(', ')})` : '✅ ผ่านทุกค่า'} — ${s.lesson}</li>`;
    }).join('');
    say(`🎉 แปลผลถูกต้องทั้งหมด!<ul>${lines}</ul>`);
    submitBtn.classList.add('hidden');
    const b = LAB_SAMPLES[1];
    quiz(quizArea, {
      text: `ขวด ${b.code} (${b.name}) ใสมาก ความขุ่นแค่ ${fmtValue('turbidity', b.values.turbidity)} NTU ทำไมจึงไม่ผ่าน?`,
      options: ['เพราะสีของน้ำเข้มเกินไป', 'เพราะยังพบเชื้อแบคทีเรียและไม่มีคลอรีนอิสระคงเหลือ', 'เพราะ pH เป็นกรดมาก'],
      correct: 1,
      explain: 'น้ำใสไม่ได้แปลว่าปลอดภัย น้ำต้องผ่านการฆ่าเชื้อ และต้องมีคลอรีนอิสระคงเหลือไว้ปกป้องน้ำระหว่างทาง',
      wrong: 'ลองดูแถวโคลิฟอร์ม E. coli และคลอรีนของขวดนี้อีกครั้ง',
    }, sfx, () => {
      hintBtn.classList.add('hidden');
      finishBtn.classList.remove('hidden');
    });
  }

  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    for (const s of LAB_SAMPLES) {
      const f = failedParams(s).find((id) => !marks.get(`${s.id}:${id}`));
      if (f) { onHint(`ลองดูขวด ${s.code} แถว "${criterion(f).short}" เทียบกับเกณฑ์ ${criterion(f).label}`); return; }
    }
    onHint('ถ้าทุกช่องที่ไม่ผ่านเป็นสีแดงแล้ว กด "ส่งผลการแปลผล" ได้เลย');
  });
  const submitBtn = button('📨 ส่งผลการแปลผล', '', submit);
  submitBtn.dataset.submit = '1';
  const finishBtn = button('✔ บันทึกรายงานผล', 'green', () => { m.close(); onComplete(); });
  finishBtn.classList.add('hidden');
  finishBtn.dataset.finish = '1';
  m.foot.append(hintBtn, submitBtn, finishBtn);
  render();
}

/** ตารางรายงานผล (ใช้ทั้งไอเทมรายงานและจอแสดงผลในฉาก) */
export function reportHtml() {
  const head = `<tr><th>ค่าที่ตรวจ</th><th>เกณฑ์ กปน.</th>${LAB_SAMPLES.map((s) => `<th>ขวด ${s.code}</th>`).join('')}</tr>`;
  const rows = LAB_CRITERIA.map((c) => `<tr><th>${c.name}</th><td class="crit">${c.label}</td>${LAB_SAMPLES.map((s) => `<td class="${meets(c, s.values[c.id]) ? '' : 'fail'}">${fmtValue(c.id, s.values[c.id])}</td>`).join('')}</tr>`).join('');
  const sum = `<tr class="sum"><th>สรุป</th><td></td>${LAB_SAMPLES.map((s) => (failedParams(s).length ? '<td class="bad">❌ ไม่ผ่าน</td>' : '<td class="good">✅ ผ่าน</td>')).join('')}</tr>`;
  return `<table class="lab-table report">${head}${rows}${sum}</table><p>${LAB_SAMPLES.map((s) => `<b>ขวด ${s.code}</b> ${s.name}: ${s.lesson}`).join('<br>')}</p><p class="sim-tag">ข้อมูลจำลองเพื่อการเรียนรู้ ไม่ใช่ผลตรวจหรือมาตรฐานจริง</p>`;
}

/* ===================== Quest 10: แผงควบคุมถังเก็บน้ำใส ===================== */
export function openClearRelease(onComplete: () => void, onHint: (t: string) => void, sfx: Sfx) {
  const S = CLEAR_TANK_SIM;
  const m = openModal('🚰 แผงควบคุมถังเก็บน้ำใส (จำลอง)', { wide: true });
  m.body.appendChild(el('div', 'mg-intro', '<b>เป้าหมาย:</b> กด "ตรวจ" ทุกรายการก่อนส่งน้ำเข้าระบบจ่าย ถ้าพบค่าที่ไม่ผ่าน ต้องเลือกวิธีแก้ไขที่ถูกต้องและตรวจซ้ำ<br><span class="sim-tag">⚠️ แผงควบคุมออกแบบเพื่อเกม ไม่ใช่หน้าจอหรือขั้นตอนของระบบจริง ค่าทั้งหมดเป็นข้อมูลจำลอง</span>'));
  const grid = el('div', 'release-grid');
  const tank = el('div', 'release-tank', `<div class="rt-water" style="height:${S.levelPct}%"></div><div class="rt-label">ระดับน้ำ ${S.levelPct}%</div>`);
  const list = el('div', 'release-list');
  grid.append(tank, list);
  const { fb, say: say0 } = feedbackBox();
  const say = (html: string, bad = false) => { say0(html, bad); fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const quizArea = el('div');
  m.body.append(grid, fb, quizArea);

  let fixed = false;
  const cl = criterion('chlorine'), tb = criterion('turbidity'), ph = criterion('ph');
  const vals = () => (fixed ? S.after : S.first);
  interface Item { id: string; name: string; read: () => { text: string; ok: boolean } }
  const items: Item[] = [
    { id: 'level', name: 'ระดับน้ำในถัง', read: () => ({ text: `${S.levelPct}% (ช่วงทำงานปกติในเกม 30–95%)`, ok: true }) },
    { id: 'hatch', name: 'ฝาตรวจและช่องระบายอากาศ', read: () => ({ text: 'ปิดล็อก มีตะแกรงกันสัตว์และสิ่งสกปรก', ok: true }) },
    { id: 'lab', name: 'ผลแล็บขวด A (ถังเก็บน้ำใส)', read: () => { const f = failedParams(LAB_SAMPLES[0]); return { text: f.length ? `ไม่ผ่าน: ${f.join(', ')}` : 'ผ่านทุกค่า (จากภารกิจที่ 9)', ok: !f.length }; } },
    { id: 'turb', name: 'ความขุ่นที่ท่อน้ำออก', read: () => ({ text: `${vals().turbidity} NTU (เกณฑ์ ${tb.label})`, ok: meets(tb, vals().turbidity) }) },
    { id: 'ph', name: 'pH ที่ท่อน้ำออก', read: () => ({ text: `${vals().ph.toFixed(1)} (เกณฑ์ ${ph.label})`, ok: meets(ph, vals().ph) }) },
    { id: 'cl', name: 'คลอรีนอิสระคงเหลือที่ท่อน้ำออก', read: () => ({ text: `${vals().chlorine} mg/L (เกณฑ์ ${cl.label})`, ok: meets(cl, vals().chlorine) }) },
  ];
  const checked = new Set<string>();
  let decided = false;

  function render() {
    list.innerHTML = '';
    for (const it of items) {
      const row = el('div', 'release-row');
      const r = it.read();
      const has = checked.has(it.id);
      row.classList.toggle('ok', has && r.ok);
      row.classList.toggle('bad', has && !r.ok);
      row.appendChild(el('div', 'rr-name', `${has ? (r.ok ? '🟢' : '🔴') : '⚪'} ${it.name}`));
      row.appendChild(el('div', 'rr-val', has ? r.text : 'ยังไม่ตรวจ'));
      if (!has) {
        const b = button('ตรวจ', 'white small', () => { checked.add(it.id); sfx(r.ok ? 'click' : 'error'); render(); afterCheck(it, r.ok); });
        b.dataset.check = it.id;
        row.appendChild(b);
      }
      list.appendChild(row);
    }
  }

  function afterCheck(it: Item, ok: boolean) {
    if (!ok) say(`🔴 ${it.name} ไม่ผ่านเกณฑ์! ยังส่งน้ำออกไม่ได้`, true);
    else say(`🟢 ${it.name}: ปกติ`);
    if (checked.size === items.length && !fixed && !decided) {
      decided = true;
      quiz(quizArea, {
        text: 'คลอรีนอิสระคงเหลือที่ท่อน้ำออกต่ำกว่าเกณฑ์ ควรทำอย่างไร?',
        options: ['ส่งน้ำออกไปเลย เพราะน้ำใสและผลแล็บผ่าน', 'แจ้งฝ่ายผลิตปรับการเติมคลอรีน แล้วตรวจซ้ำก่อนส่ง', 'ระบายน้ำทิ้งทั้งถังทันที'],
        correct: 1,
        explain: 'แก้ที่ต้นเหตุแล้วตรวจซ้ำ ถ้าคลอรีนเหลือน้อย น้ำจะไม่มีตัวช่วยป้องกันเชื้อระหว่างเดินทางในท่อ',
        wrong: 'ลองคิดใหม่: ส่งไปเลยเสี่ยงต่อเชื้อในท่อ ส่วนระบายทิ้งทั้งถังสิ้นเปลืองมาก ทั้งที่ปัญหาแก้ไขได้',
      }, sfx, () => {
        const re = button('🔁 ตรวจคลอรีนซ้ำ (หลังปรับ 30 นาที จำลอง)', 'small', () => {
          if (fixed) return;
          fixed = true;
          checked.delete('cl');
          sfx('motor');
          render();
          setTimeout(() => { checked.add('cl'); render(); sfx('success'); say(`🟢 ตรวจซ้ำแล้ว คลอรีนอิสระคงเหลือ ${S.after.chlorine} mg/L อยู่ในเกณฑ์ ทุกค่าผ่าน พร้อมอนุมัติส่งน้ำ`); }, 900);
          re.disabled = true;
        });
        re.dataset.recheck = '1';
        quizArea.appendChild(re);
      });
    }
  }

  const approve = button('✅ อนุมัติส่งน้ำเข้าระบบจ่าย', 'green', () => {
    if (checked.size < items.length) { sfx('error'); say('ต้องตรวจให้ครบทุกรายการก่อนอนุมัติ', true); return; }
    const bad = items.filter((it) => !it.read().ok);
    if (bad.length) { sfx('error'); say(`⛔ ยังอนุมัติไม่ได้ ${bad.map((b) => b.name).join(', ')} ยังไม่ผ่านเกณฑ์`, true); return; }
    sfx('success');
    m.close();
    onComplete();
  });
  approve.dataset.approve = '1';
  const hintBtn = button('💡 ขอคำใบ้', 'white small', () => {
    if (checked.size < items.length) onHint('กดปุ่ม "ตรวจ" ให้ครบทุกแถว');
    else if (!fixed) onHint('ค่าที่ไม่ผ่านต้องแก้ที่ต้นเหตุ แล้วตรวจซ้ำก่อนอนุมัติ');
    else onHint('ทุกค่าผ่านแล้ว กดอนุมัติส่งน้ำได้เลย');
  });
  m.foot.append(hintBtn, approve);
  render();
}
