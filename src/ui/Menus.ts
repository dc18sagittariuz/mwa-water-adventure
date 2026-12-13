import { openModal, type ModalHandle } from './Modal';
import { el, button, uiRoot, LOGO_SVG } from './dom';
import type { GameSettings, GraphicsQuality } from '../config/settings';
import { t, setLanguage, getLanguage } from '../localization/i18n';

/* ---------------------------- วิธีเล่น ---------------------------- */
export function openHowToPlay() {
  const m = openModal(`❓ ${t('menu.howto')}`, { wide: true });
  m.body.innerHTML = `
  <p>เธอคือ <b>เจ้าหน้าที่การประปาฝึกหัด</b> ในวันแรกของการทำงาน ภารกิจคือเรียนรู้เส้นทางของน้ำตั้งแต่ต้นน้ำจนถึงบ้านของทุกคน และกลายเป็น <b>Water Guardian</b></p>
  <h4>🖥️ คอมพิวเตอร์</h4>
  <div class="howto-grid">
    <div><b>W A S D</b> / ลูกศร — เดิน</div><div><b>Shift</b> (ค้าง) — วิ่ง</div><div><b>Space</b> — กระโดด</div>
    <div><b>เมาส์</b> — คลิกฉากแล้วขยับเพื่อหมุนกล้อง (หรือคลิกค้างแล้วลาก)</div><div><b>ล้อเมาส์</b> — ซูมกล้อง</div>
    <div><b>E</b> — คุย / โต้ตอบ / เก็บของ</div><div><b>F</b> — ใช้ไอเทมที่เลือก</div><div><b>1–6</b> — เลือกช่องไอเทม</div>
    <div><b>M</b> — แผนที่</div><div><b>I</b> — กระเป๋า</div><div><b>J</b> — ภารกิจ</div><div><b>H</b> — ถาม Aqua (คำใบ้)</div><div><b>Esc</b> — หยุดเกม</div>
  </div>
  <h4>📱 มือถือ / แท็บเล็ต (แนวนอน)</h4>
  <div class="howto-grid">
    <div>จอยสติ๊กด้านซ้าย — เดิน</div><div>ลากนิ้วด้านขวาของจอ — หมุนกล้อง</div><div>ปุ่ม <b>กระโดด</b> / <b>วิ่ง</b> / <b>E</b> โต้ตอบ</div><div>ปุ่ม 🗺️ แผนที่ และ 🎒 กระเป๋า มุมขวาบน</div>
  </div>
  <h4>🎯 เคล็ดลับ</h4>
  <ul>
    <li>คนที่มีเครื่องหมาย <b>!</b> มีภารกิจให้ ส่วน <b>?</b> แปลว่าส่งภารกิจได้แล้ว</li>
    <li>จุดสีเหลืองบนแผนที่คือเป้าหมายของภารกิจที่กำลังทำ</li>
    <li>แตะแผ่น <b>Checkpoint</b> สีฟ้าเพื่อบันทึกเกมอัตโนมัติ เกมยังบันทึกเมื่อทำภารกิจสำเร็จด้วย</li>
    <li>ถ้าเผลอตกน้ำ จะกลับไปที่ Checkpoint ล่าสุดอย่างปลอดภัย</li>
    <li>ค่าคุณภาพน้ำในเกมเป็น <b>ข้อมูลจำลอง</b> เพื่อการเรียนรู้ และแยกจากคะแนนของเกม</li>
  </ul>`;
  return m;
}

/* ---------------------------- ตั้งค่า ---------------------------- */
export function openSettings(s: GameSettings, onChange: (s: GameSettings) => void) {
  const m = openModal(`⚙️ ${t('settings.title')}`);
  const render = () => {
    m.body.innerHTML = '';
    const slider = (label: string, key: 'master' | 'music' | 'sfx' | 'mouseSensitivity', min = 0, max = 1, step = 0.05) => {
      const row = el('div', 'settings-row');
      const lab = el('label', '', `${label} <b>${Math.round((s[key] / (key === 'mouseSensitivity' ? 1 : 1)) * 100)}%</b>`);
      const inp = el('input') as HTMLInputElement;
      inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(step); inp.value = String(s[key]);
      inp.setAttribute('aria-label', label);
      inp.addEventListener('input', () => { s[key] = Number(inp.value); lab.innerHTML = `${label} <b>${Math.round(s[key] * 100)}%</b>`; onChange(s); });
      row.append(lab, inp);
      m.body.appendChild(row);
    };
    slider(`🔊 ${t('settings.master')}`, 'master');
    slider(`🎵 ${t('settings.music')}`, 'music');
    slider(`🔔 ${t('settings.sfx')}`, 'sfx');
    const mute = el('div', 'settings-row', `<span>🔇 ${t('settings.mute')}</span>`);
    const sw = el('button', `switch${s.muted ? ' on' : ''}`);
    sw.setAttribute('aria-label', t('settings.mute'));
    sw.addEventListener('click', () => { s.muted = !s.muted; sw.classList.toggle('on', s.muted); onChange(s); });
    mute.appendChild(sw);
    m.body.appendChild(mute);

    const g = el('div', 'settings-row', `<span>🖼️ ${t('settings.graphics')}</span>`);
    const seg = el('div', 'seg');
    for (const q of ['low', 'medium', 'high'] as GraphicsQuality[]) {
      const b = el('button', s.graphics === q ? 'on' : '', t(`settings.${q}` as 'settings.low'));
      b.addEventListener('click', () => { s.graphics = q; onChange(s); render(); });
      seg.appendChild(b);
    }
    g.appendChild(seg);
    m.body.appendChild(g);
    m.body.appendChild(el('p', '', '<small>กราฟิก "ต่ำ" เหมาะกับมือถือ ลดเงา ต้นไม้ และความละเอียด การเปลี่ยนจำนวนต้นไม้/หญ้าจะมีผลเมื่อโหลดเกมครั้งถัดไป</small>'));
    const pm = el('div', 'settings-row', '<span>👷 ตัวละครผู้เล่น</span>');
    const pseg = el('div', 'seg');
    for (const [id, label] of [['male', 'ชาย'], ['female', 'หญิง']] as const) {
      const b = el('button', (s.playerModel ?? 'male') === id ? 'on' : '', label);
      b.dataset.playerModel = id;
      b.addEventListener('click', () => { s.playerModel = id; onChange(s); render(); });
      pseg.appendChild(b);
    }
    pm.appendChild(pseg);
    m.body.appendChild(pm);
    slider(`🖱️ ${t('settings.sensitivity')}`, 'mouseSensitivity', 0.3, 2.5, 0.1);
    const inv = el('div', 'settings-row', `<span>↕️ ${t('settings.invertY')}</span>`);
    const sw2 = el('button', `switch${s.invertY ? ' on' : ''}`);
    sw2.addEventListener('click', () => { s.invertY = !s.invertY; sw2.classList.toggle('on', s.invertY); onChange(s); });
    inv.appendChild(sw2);
    m.body.appendChild(inv);
    // World Map V3: หมอกบนแผนที่ / มินิแมปหมุนตามกล้อง
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const row = el('div', 'settings-row', `<span>${label}</span>`);
      const b = el('button', `switch${get() ? ' on' : ''}`);
      b.setAttribute('aria-label', label.replace(/<[^>]+>/g, ''));
      b.addEventListener('click', () => { set(!get()); b.classList.toggle('on', get()); onChange(s); });
      row.appendChild(b);
      m.body.appendChild(row);
    };
    toggle('🌫️ หมอกบนแผนที่ <small>(ปิด = โหมดสำรวจอิสระ)</small>', () => s.mapFog !== false, (v) => (s.mapFog = v));
    toggle('🧭 มินิแมปหมุนตามกล้อง', () => !!s.minimapRotate, (v) => (s.minimapRotate = v));
    const lang = el('div', 'settings-row', `<span>🌐 ${t('settings.language')}</span>`);
    lang.appendChild(languageButtons(s, () => { onChange(s); render(); }));
    m.body.appendChild(lang);
  };
  render();
  return m;
}

export function languageButtons(s: GameSettings, after: () => void) {
  const row = el('div', 'seg');
  for (const [id, key] of [['th', 'lang.th'], ['en', 'lang.en']] as const) {
    const b = el('button', getLanguage() === id ? 'on' : '', t(key));
    b.addEventListener('click', () => { s.language = id; setLanguage(id); after(); });
    row.appendChild(b);
  }
  return row;
}

/* ---------------------------- เมนูหลัก ---------------------------- */
export class MainMenu {
  root = el('div', 'menu hidden');
  onNew?: () => void;
  onContinue?: () => void;
  onSettings?: () => void;
  hasSave: () => boolean = () => false;
  settings!: GameSettings;
  onLangChange?: () => void;

  constructor() { uiRoot().appendChild(this.root); }

  show() { this.render(); this.root.classList.remove('hidden'); }
  hide() { this.root.classList.add('hidden'); }

  render() {
    this.root.innerHTML = '';
    const card = el('div', 'menu-card');
    card.appendChild(el('div', 'logo', `${LOGO_SVG}<h1>MWA Water Adventure<small>${t('game.subtitle')}</small></h1>`));
    card.appendChild(el('div', 'menu-foot', t('menu.phase')));
    const btns = el('div', 'menu-buttons');
    const has = this.hasSave();
    const cont = button(`▶ ${t('menu.continue')}`, 'green', () => this.onContinue?.());
    cont.disabled = !has;
    if (!has) cont.title = t('menu.noSave');
    btns.append(
      cont,
      button(`✨ ${t('menu.new')}`, '', () => {
        if (has) {
          const m: ModalHandle = openModal(t('menu.new'));
          m.body.textContent = t('menu.confirmNew');
          m.foot.append(button(t('common.no'), 'white', () => m.close()), button(t('common.yes'), 'orange', () => { m.close(); this.onNew?.(); }));
        } else this.onNew?.();
      }),
      button(`❓ ${t('menu.howto')}`, 'white', () => openHowToPlay()),
      button(`⚙️ ${t('menu.settings')}`, 'white', () => this.onSettings?.()),
      button(`🧑‍🔧 ${t('menu.characters')}`, 'white', () => { window.location.href = './preview.html'; }),
    );
    card.appendChild(btns);
    const lang = el('div', 'menu-foot');
    lang.appendChild(el('div', '', `🌐 ${t('menu.language')}`));
    lang.appendChild(languageButtons(this.settings, () => { this.onLangChange?.(); this.render(); }));
    card.appendChild(lang);
    card.appendChild(el('div', 'menu-foot', 'เกมเพื่อการศึกษา • กราฟิกและเสียงสร้างขึ้นใหม่ทั้งหมด • ข้อมูลคุณภาพน้ำเป็นข้อมูลจำลอง'));
    this.root.appendChild(card);
  }
}

/* ---------------------------- Pause ---------------------------- */
export function openPauseMenu(h: { resume: () => void; save: () => void; checkpoint: () => void; settings: () => void; controls: () => void; mainMenu: () => void }) {
  const m = openModal(`⏸️ ${t('pause.title')}`, { onClose: h.resume });
  const col = el('div', 'pause-buttons');
  col.append(
    button(`▶ ${t('pause.resume')}`, 'green', () => m.close()),
    button(`💾 ${t('pause.save')}`, '', () => h.save()),
    button(`🚩 ${t('pause.checkpoint')}`, 'white', () => { m.close(); h.checkpoint(); }),
    button(`🔊 ${t('pause.settings')}`, 'white', () => h.settings()),
    button(`🎮 ${t('pause.controls')}`, 'white', () => h.controls()),
    button(`🏠 ${t('pause.mainmenu')}`, 'orange', () => { m.close(); h.mainMenu(); }),
  );
  m.body.appendChild(col);
  return m;
}
