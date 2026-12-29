import { openModal } from './Modal';
import { button, el, escapeHtml } from './dom';
import { tr } from '../localization/runtime';
import { DEFAULT_LIVE_CONFIG, type LiveConfig } from '../analytics/liveConfig';
import { randomId } from '../analytics/Analytics';
import { DEFAULT_CONSENT } from '../prize/consent';
import { submitPrize, type PrizeResult } from '../prize/submitPrize';

export interface PrizeFormOptions {
  endpoint: string;
  config: LiveConfig['prize'];
  rid: string;
  /** เคยลงทะเบียนแล้ว: ส่งอีกครั้ง = แก้ไขข้อมูลเดิม */
  registered: boolean;
  /** วินาทีที่เล่น */
  playTime: number;
  onDone: () => void;
  submit?: typeof submitPrize;
}

const ORG_KEY = 'mwa_cert_org'; // ช่องเดียวกับหน้าใบประกาศ จะได้ไม่ต้องพิมพ์ซ้ำ

/** ฟอร์มลงทะเบียนลุ้นรางวัลเมื่อทำครบทุกภารกิจ บังคับแค่ชื่อกับโรงเรียน/หน่วยงาน (และช่องยินยอม) */
export function openPrizeForm(o: PrizeFormOptions) {
  // ปิดด้วยปุ่มเท่านั้น กันแตะพื้นหลังแล้วข้อมูลที่พิมพ์หาย
  const m = openModal('🎁 ลงทะเบียนลุ้นรางวัล', { closable: false });
  const consent = o.config.consent ? tr(o.config.consent) : DEFAULT_CONSENT;
  const form = el('form', 'prize-form');
  form.noValidate = true;
  form.appendChild(el('p', '', o.registered
    ? '✅ เธอลงทะเบียนไว้แล้ว ถ้าอยากแก้ไขข้อมูล กรอกใหม่แล้วกดส่งได้เลย'
    : 'เก่งมาก! เธอทำครบทุกภารกิจแล้ว กรอกข้อมูลเพื่อรับสิทธิ์ลุ้นรางวัลได้เลย'));
  if (o.config.name) form.appendChild(el('p', 'prize-name', `🏆 ${escapeHtml(tr(o.config.name))}`));

  const field = (label: string, note: string, max: number, placeholder: string, required: boolean) => {
    const wrap = el('label', 'prize-field', `<span>${label} <small>${note}</small></span>`);
    const input = el('input');
    input.maxLength = max;
    input.placeholder = placeholder;
    input.required = required;
    // เกมฟังแป้นพิมพ์ทั้งหน้า: กันไม่ให้ตัวอักษรที่พิมพ์ไปสั่งเกม
    input.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
    wrap.appendChild(input);
    form.appendChild(wrap);
    return input;
  };
  const name = field('ชื่อผู้เล่น', '(จำเป็น)', 80, 'ชื่อ-นามสกุลจริง เช่น สายน้ำ ใจดี', true);
  name.autocomplete = 'name';
  const org = field('โรงเรียน / หน่วยงาน', '(จำเป็น)', 80, 'เช่น โรงเรียนวัดสุทธิวราราม', true);
  org.autocomplete = 'organization';
  try { org.value = localStorage.getItem(ORG_KEY) ?? ''; } catch { /* ข้าม */ }
  const contact = field('ช่องทางติดต่อ', '(ไม่บังคับ)', 100, 'เบอร์โทรหรืออีเมลของครูหรือผู้ปกครองก็ได้', false);

  const agreeRow = el('label', 'prize-agree');
  const agree = el('input');
  agree.type = 'checkbox';
  agree.addEventListener('change', () => agree.removeAttribute('aria-invalid'));
  agreeRow.append(agree, el('span', '', escapeHtml(consent)));
  const note = el('p', 'prize-note');
  note.setAttribute('role', 'status');
  form.append(agreeRow, note);
  m.body.appendChild(form);

  const later = button('ไว้ทีหลัง', 'white', () => m.close());
  const send = button('ส่งลงทะเบียน', 'green', () => void submit());
  m.foot.append(later, send);

  let busy = false;
  const submit = async () => {
    if (busy) return;
    const bad = [name, org].filter((i) => i.value.trim().length < 2);
    for (const i of bad) i.setAttribute('aria-invalid', 'true');
    if (!agree.checked) agree.setAttribute('aria-invalid', 'true');
    if (bad.length || !agree.checked) {
      note.textContent = bad.length ? '⚠️ กรอกชื่อและโรงเรียน/หน่วยงานก่อนนะ' : '⚠️ แตะช่องยินยอมก่อนส่ง';
      (bad[0] ?? agree).focus();
      return;
    }
    busy = true;
    send.disabled = later.disabled = true;
    note.textContent = '⏳ กำลังส่ง อาจใช้เวลาสักครู่ อย่าเพิ่งปิดหน้านี้';
    const orgName = org.value.trim();
    const result: PrizeResult = await (o.submit ?? submitPrize)(o.endpoint, {
      rid: o.rid, name: name.value.trim(), org: orgName, contact: contact.value.trim(), minutes: Math.round(o.playTime / 60), agree: true, consent,
    });
    busy = false;
    send.disabled = later.disabled = false;
    if (result === 'saved') {
      try { localStorage.setItem(ORG_KEY, orgName); } catch { /* ข้าม */ }
      o.onDone();
      m.body.innerHTML = '';
      const ok = el('div', 'prize-done', '<b>🎉 ลงทะเบียนสำเร็จ!</b><p>เธอมีสิทธิ์ลุ้นรางวัลแล้ว ขอให้โชคดีนะ</p>');
      ok.setAttribute('role', 'status');
      m.body.appendChild(ok);
      send.remove();
      later.textContent = 'ปิด';
      return;
    }
    note.textContent = result === 'closed' ? '⚠️ ขณะนี้ไม่ได้เปิดรับลงทะเบียน' : '⚠️ ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดส่งอีกครั้ง ข้อมูลที่กรอกยังอยู่';
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); void submit(); });
  // ให้กด Enter ในช่องกรอกแล้วส่งได้ (ปุ่มส่งอยู่นอกฟอร์ม)
  const enter = el('button', 'prize-enter');
  enter.type = 'submit'; enter.tabIndex = -1; enter.setAttribute('aria-hidden', 'true');
  form.appendChild(enter);
  return m;
}

/** ดูหน้าตาฟอร์มโดยไม่ต้องเล่นครบ: index.html?prize (ไม่ส่งข้อมูลจริง) */
export function showPrizePreview() {
  openPrizeForm({
    endpoint: '', config: DEFAULT_LIVE_CONFIG.prize, rid: randomId(20), registered: false, playTime: 0, onDone: () => undefined,
    submit: () => new Promise((r) => setTimeout(() => r('saved'), 800)),
  });
}
