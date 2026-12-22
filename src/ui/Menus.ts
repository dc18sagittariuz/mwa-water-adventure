import { openModal, type ModalHandle } from './Modal';
import { DEFAULT_LIVE_CONFIG, activeEvent, type LiveConfig } from '../analytics/liveConfig';
import { el, button, uiRoot, LOGO_SVG } from './dom';
import type { GameSettings, GraphicsQuality } from '../config/settings';
import { t, setLanguage, getLanguage } from '../localization/i18n';
import { th } from '../localization/th';
import { ZONE_DEFS } from '../world/config/zoneDefinitions';
import './pause.css';

/* ---------------------------- วิธีเล่น ---------------------------- */
export function openHowToPlay() {
  const m = openModal(`❓ ${t('menu.howto')}`, { wide: true });
  m.body.innerHTML = `
  <p>เธอคือ <b>เจ้าหน้าที่การประปาฝึกหัด</b> ในวันแรกของการทำงาน ภารกิจคือเรียนรู้เส้นทางของน้ำตั้งแต่ต้นน้ำจนถึงบ้านของทุกคน และกลายเป็น <b>Water Guardian</b></p>
  <h4>🖥️ คอมพิวเตอร์</h4>
  <div class="howto-grid">
    <div><b>W A S D</b> / ลูกศร — เดิน</div><div><b>Shift</b> (ค้าง) — วิ่ง</div><div><b>Space</b> — กระโดด</div>
    <div><b>เมาส์</b> — คลิกฉากแล้วขยับเพื่อหมุนกล้อง (หรือคลิกค้างแล้วลาก)</div><div><b>ล้อเมาส์</b> — ซูมกล้อง</div>
    <div><b>E</b> — คุย / โต้ตอบ / เก็บของ</div><div><b>F</b> — ใช้ไอเทมที่เลือก</div><div><b>1–6</b> — เลือกช่องไอเทม</div><div><b>คลิกช่องไอเทม</b> — ใช้ไอเทมนั้นทันที</div>
    <div><b>M</b> — แผนที่</div><div><b>I</b> — กระเป๋า</div><div><b>J</b> — ภารกิจ</div><div><b>B</b> — ร้านแต่งตัว</div><div><b>H</b> — ถาม Aqua (คำใบ้)</div><div><b>Esc</b> — หยุดเกม</div>
  </div>
  <h4>📱 มือถือ / แท็บเล็ต (แนวนอน)</h4>
  <div class="howto-grid">
    <div>จอยสติ๊กด้านซ้าย — เดิน</div><div>ลากนิ้วด้านขวาของจอ — หมุนกล้อง</div><div>ปุ่ม <b>กระโดด</b> / <b>วิ่ง</b> / <b>E</b> โต้ตอบ</div><div>ปุ่ม 🗺️ แผนที่ และ 🎒 กระเป๋า มุมขวาบน</div><div>แตะ <b>ช่องไอเทม</b> — ใช้ไอเทมนั้นทันที</div><div>แตะ <b>ช่องเหรียญ 💧</b> — ร้านแต่งตัว</div>
  </div>
  <h4>🎯 เคล็ดลับ</h4>
  <ul>
    <li>คนที่มีเครื่องหมาย <b>!</b> มีภารกิจให้ ส่วน <b>?</b> แปลว่าส่งภารกิจได้แล้ว</li>
    <li>จุดสีเหลืองบนแผนที่คือเป้าหมายของภารกิจที่กำลังทำ</li>
    <li>แตะแผ่น <b>Checkpoint</b> สีฟ้าเพื่อบันทึกเกมอัตโนมัติ เกมยังบันทึกเมื่อทำภารกิจสำเร็จด้วย</li>
    <li>ใช้ <b>Water Drop Coins</b> ซื้อของแต่งตัวให้ตัวเองและ Aqua ได้ในร้านแต่งตัว ลองใส่ดูก่อนซื้อได้ฟรี</li>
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
    toggle('🎬 คัตซีนวิดีโอ <small>(ปิดเพื่อประหยัดเน็ต)</small>', () => s.cinematics !== false, (v) => (s.cinematics = v));
    toggle('📈 แสดง FPS มุมจอ', () => !!s.showFps, (v) => (s.showFps = v));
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

/* ---------------------------- เมนูหลัก (หน้าแรก) ---------------------------- */
// หน้าแรกแบบเว็บแลนดิ้ง: แถบนำทาง, Hero (ฉาก 3D ของเกมเป็นพื้นหลัง), จุดเด่น 4 ข้อ, การ์ด 6 โซน และ Aqua ชวนเล่น
// ภาพตัวละครตัดจากภาพ concept ของโปรเจกต์ ภาพการ์ดโซนวาดสีน้ำด้วย Nano Banana 3 ส่วน Aqua เรนเดอร์จากโมเดล GLB ของเกม (public/assets/ui/home)
const homeImg = (f: string) => `${import.meta.env.BASE_URL}assets/ui/home/${f}`;
const hi = (body: string, vb = '0 0 24 24') => `<svg class="hi" viewBox="${vb}" aria-hidden="true">${body}</svg>`;
const HOME_ICON = {
  home: hi('<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="currentColor"/>'),
  pad: hi('<path d="M7 7h10a5 5 0 0 1 4.9 6l-.8 3.6a2.6 2.6 0 0 1-4.5 1.1L14.4 15H9.6l-2.2 2.7a2.6 2.6 0 0 1-4.5-1.1L2.1 13A5 5 0 0 1 7 7z" fill="currentColor"/><path d="M7.5 9.5v4M5.5 11.5h4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="10.5" r="1.2" fill="#fff"/><circle cx="18" cy="12.6" r="1.2" fill="#fff"/>'),
  book: hi('<path d="M2.5 5.5C5 4.5 8.5 4.4 11.2 6v13.5C8.5 18 5 18.1 2.5 19.2zM21.5 5.5C19 4.5 15.5 4.4 12.8 6v13.5c2.7-1.5 6.2-1.4 8.7-.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'),
  people: hi('<circle cx="9" cy="8" r="3.4" fill="currentColor"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0z" fill="currentColor"/><circle cx="17" cy="9" r="2.6" fill="currentColor" opacity=".7"/><path d="M16.5 13.2a5.4 5.4 0 0 1 5.5 6.3h-4.6a8 8 0 0 0-2.4-5.6z" fill="currentColor" opacity=".7"/>'),
  map: hi('<path d="M3 6.5 8.5 4.5l7 2 5.5-2v13l-5.5 2-7-2-5.5 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9.2a2.2 2.2 0 0 1 2.2 2.2c0 1.6-2.2 3.8-2.2 3.8s-2.2-2.2-2.2-3.8A2.2 2.2 0 0 1 12 9.2z" fill="currentColor"/>'),
  gear: hi('<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 5-.1-3 2-1.6-2-3.4-2.4.9a8 8 0 0 0-2.6-1.5L15 2.5h-4l-.4 2.4A8 8 0 0 0 8 6.4L5.6 5.5l-2 3.4 2 1.6a8 8 0 0 0 0 3L3.6 15l2 3.4 2.4-.9a8 8 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a8 8 0 0 0 2.6-1.5l2.4.9 2-3.4z" fill="currentColor" fill-rule="evenodd"/>'),
  play: hi('<path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor"/>'),
  burger: hi('<path d="M4 6.5h16M4 12h16M4 17.5h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  close: hi('<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
  arrow: hi('<path d="M5 12h12M12 6.5 17.5 12 12 17.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  drop: hi('<path d="M12 2.5C8.5 8 5.5 11.4 5.5 15a6.5 6.5 0 0 0 13 0c0-3.6-3-7-6.5-12.5z" fill="#29b6f6"/><path d="M9 15.5a3 3 0 0 0 3 3" stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"/>'),
  leaf: hi('<path d="M20.5 3.5C11 3.5 4.5 8 4.5 15a5.5 5.5 0 0 0 1.6 3.9C13.5 19 20 13.5 20.5 3.5z" fill="#66bb6a"/><path d="M3.5 21c3-5 7-9 12-12" stroke="#2e7d32" stroke-width="1.8" stroke-linecap="round" fill="none"/>'),
  star: hi('<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z" fill="#ffb74d" stroke="#f59e0b" stroke-width="1" stroke-linejoin="round"/>'),
  padColor: hi('<path d="M7 7h10a5 5 0 0 1 4.9 6l-.8 3.6a2.6 2.6 0 0 1-4.5 1.1L14.4 15H9.6l-2.2 2.7a2.6 2.6 0 0 1-4.5-1.1L2.1 13A5 5 0 0 1 7 7z" fill="#0a74d1"/><path d="M7.5 9.5v4M5.5 11.5h4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="10.5" r="1.2" fill="#ffe082"/><circle cx="18" cy="12.6" r="1.2" fill="#4dd0e1"/>'),
};
const ZONE_CARD_COLORS: Record<string, string> = { A: '#43a047', B: '#1e88e5', C: '#26a69a', D: '#7e57c2', E: '#0a74d1', F: '#fb8c00' };

export class MainMenu {
  root = el('div', 'menu home hidden');
  onNew?: () => void;
  onContinue?: () => void;
  onSettings?: () => void;
  hasSave: () => boolean = () => false;
  settings!: GameSettings;
  onLangChange?: () => void;
  /** ค่าจากหน้าหลังบ้าน: ประกาศ และโหมดปิดปรับปรุง */
  live: LiveConfig = DEFAULT_LIVE_CONFIG;

  constructor() { uiRoot().appendChild(this.root); }

  show() { this.render(); this.root.classList.remove('hidden'); this.root.scrollTop = 0; }
  hide() { this.root.classList.add('hidden'); }

  /** เล่นเกมเลย: มีเซฟ = เล่นต่อ, ไม่มี = เริ่มเกมใหม่ */
  private play() { if (this.hasSave()) this.onContinue?.(); else this.onNew?.(); }

  private newGame() {
    if (this.hasSave()) {
      const m: ModalHandle = openModal(t('menu.new'));
      m.body.textContent = t('menu.confirmNew');
      m.foot.append(button(t('common.no'), 'white', () => m.close()), button(t('common.yes'), 'orange', () => { m.close(); this.onNew?.(); }));
    } else this.onNew?.();
  }

  private setLang(l: 'th' | 'en') {
    if (getLanguage() === l) return;
    this.settings.language = l; setLanguage(l); this.onLangChange?.(); this.render();
  }

  private scrollTo(sel: string) {
    const target = sel === 'top' ? null : this.root.querySelector<HTMLElement>(sel);
    this.root.scrollTo({ top: target ? target.offsetTop - 70 : 0, behavior: 'smooth' });
  }

  render() {
    this.root.innerHTML = '';
    const has = this.hasSave();
    const en = getLanguage() === 'en';

    /* ---------- แถบนำทาง ---------- */
    const nav = el('header', 'home-nav');
    const brand = el('a', 'home-brand', `${LOGO_SVG}<span><b>MWA</b><b>Water Adventure</b><small>${th['game.subtitle']}</small></span>`);
    brand.setAttribute('href', '#'); brand.addEventListener('click', (e) => { e.preventDefault(); this.scrollTo('top'); });
    const links = el('nav', 'home-links');
    const navBtn = (icon: string, label: string, fn: () => void, cls = '') => {
      const b = el('button', `home-link ${cls}`, `${icon}<span>${label}</span>`);
      b.addEventListener('click', () => { nav.classList.remove('open'); fn(); });
      return b;
    };
    links.append(
      navBtn(HOME_ICON.home, t('home.nav.home'), () => this.scrollTo('top'), 'on'),
      navBtn(HOME_ICON.pad, t('home.nav.about'), () => this.scrollTo('.home-features')),
      navBtn(HOME_ICON.book, t('menu.howto'), () => openHowToPlay()),
      navBtn(HOME_ICON.people, en ? t('menu.characters') : 'ตัวละคร', () => { window.location.href = './preview.html'; }),
      navBtn(HOME_ICON.map, t('home.nav.zones'), () => this.scrollTo('.home-zones')),
      navBtn(HOME_ICON.gear, t('menu.settings'), () => this.onSettings?.(), 'only-compact'),
    );
    const tools = el('div', 'home-tools');
    const lang = el('div', 'home-lang');
    lang.setAttribute('role', 'group'); lang.setAttribute('aria-label', t('menu.language'));
    for (const l of ['th', 'en'] as const) {
      const b = el('button', getLanguage() === l ? 'on' : '', l.toUpperCase());
      b.setAttribute('aria-pressed', String(getLanguage() === l));
      b.addEventListener('click', () => this.setLang(l));
      lang.appendChild(b);
    }
    const gear = el('button', 'home-icon-btn home-gear', HOME_ICON.gear);
    gear.setAttribute('aria-label', t('menu.settings')); gear.title = t('menu.settings');
    gear.addEventListener('click', () => this.onSettings?.());
    const burger = el('button', 'home-icon-btn home-burger', HOME_ICON.burger);
    burger.setAttribute('aria-label', t('home.menu'));
    burger.addEventListener('click', () => { const o = nav.classList.toggle('open'); burger.innerHTML = o ? HOME_ICON.close : HOME_ICON.burger; });
    tools.append(lang, gear, burger);
    nav.append(brand, links, tools);

    /* ---------- Hero ---------- */
    const hero = el('section', 'home-hero');
    const copy = el('div', 'home-copy');
    copy.appendChild(el('h1', 'home-title', `<span class="t1">MWA</span><span class="t2">Water Adventure</span><span class="ribbon">${th['game.subtitle']}</span>`));
    copy.appendChild(el('p', 'home-tagline', t('home.tagline')));
    const ann = this.live.announcement;
    if (ann.enabled && ann.text) {
      const box = el('div', `home-announce ${ann.style}`);
      box.setAttribute('role', 'status');
      box.textContent = `${ann.style === 'warn' ? '⚠️' : ann.style === 'event' ? '🎉' : '📢'} ${ann.text}`;
      copy.appendChild(box);
    }
    const ev = activeEvent(this.live);
    if (ev) {
      const parts = [ev.xpMultiplier > 1 ? `XP x${ev.xpMultiplier}` : '', ev.coinMultiplier > 1 ? `เหรียญ x${ev.coinMultiplier}` : ''].filter(Boolean).join(' • ');
      const box = el('div', 'home-announce event');
      box.textContent = `🎉 ${ev.name || 'กิจกรรมพิเศษ'}: ${parts}${ev.end ? ` ถึง ${ev.end}` : ''}`;
      copy.appendChild(box);
    }
    const cta = el('div', 'home-cta-buttons');
    const play = el('button', 'home-btn play', `${HOME_ICON.play}<span>${t('home.play')}</span>`);
    play.addEventListener('click', () => this.play());
    const newBtn = el('button', 'home-btn ghost', `${HOME_ICON.pad}<span>${t('menu.new')}</span>`);
    newBtn.addEventListener('click', () => this.newGame());
    const howBtn = el('button', 'home-btn ghost', `${HOME_ICON.book}<span>${t('menu.howto')}</span>`);
    howBtn.addEventListener('click', () => openHowToPlay());
    cta.append(play, newBtn, howBtn);
    const closed = this.live.maintenance.enabled;
    if (closed) {
      const box = el('div', 'home-announce warn home-maint');
      box.setAttribute('role', 'alert');
      box.textContent = `🛠️ ${this.live.maintenance.text || 'ขณะนี้เกมปิดปรับปรุงชั่วคราว กรุณากลับมาใหม่ภายหลัง'}`;
      copy.appendChild(box);
    } else {
      copy.appendChild(cta);
      copy.appendChild(el('p', 'home-save-hint', `${has ? '💾' : '✨'} ${t(has ? 'home.playContinue' : 'home.playNew')}`));
    }
    const art = el('div', 'home-art');
    // Aqua อยู่ใน .art-stack เดียวกับภาพทีม (วางเป็น % ของภาพทีม) และอยู่ด้านหลัง แอบโผล่จากหลังหมวกเหลือง
    art.innerHTML = `<div class="art-stack"><img class="aqua" src="${homeImg('aqua_hd.webp')}" alt="Aqua" draggable="false"><img class="team" src="${homeImg('team.webp')}" alt="" draggable="false"><img class="trainee" src="${homeImg('trainee.webp')}" alt="" draggable="false"></div>`;
    hero.append(copy, art);

    /* ---------- จุดเด่น ---------- */
    const feats = el('div', 'home-features');
    for (const [icon, k] of [[HOME_ICON.padColor, 'f1'], [HOME_ICON.drop, 'f2'], [HOME_ICON.leaf, 'f3'], [HOME_ICON.star, 'f4']] as const) {
      feats.appendChild(el('div', 'home-feature', `<span class="fi">${icon}</span><span><b>${t(`home.${k}.t` as 'home.f1.t')}</b><small>${t(`home.${k}.d` as 'home.f1.d')}</small></span>`));
    }
    hero.appendChild(feats);

    /* ---------- 6 โซน ---------- */
    const zones = el('section', 'home-zones');
    zones.appendChild(el('h2', 'home-h2', `<i></i>${t('home.zones.title')}<i></i>`));
    const track = el('div', 'home-zone-track');
    ZONE_DEFS.forEach((z, i) => {
      const card = el('div', 'home-zone');
      card.style.setProperty('--zc', ZONE_CARD_COLORS[z.id] ?? z.color);
      card.title = en ? z.name : z.description;
      card.innerHTML = `<div class="zimg"><img src="${homeImg(`zone_${z.id.toLowerCase()}.webp`)}" alt="" loading="lazy" draggable="false"></div><div class="zlabel"><b>Zone ${z.id}</b><span>${en ? z.name : z.shortTh}</span></div>`;
      track.appendChild(card);
      if (i < ZONE_DEFS.length - 1) track.appendChild(el('span', 'home-zone-arrow', HOME_ICON.arrow));
    });
    const dots = el('div', 'home-dots');
    ZONE_DEFS.forEach(() => dots.appendChild(el('i')));
    const syncDots = () => {
      const cards = [...track.querySelectorAll<HTMLElement>('.home-zone')];
      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0; cards.forEach((c, i) => { if (Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - mid)) best = i; });
      [...dots.children].forEach((d, i) => d.classList.toggle('on', i === best));
    };
    track.addEventListener('scroll', syncDots, { passive: true });
    requestAnimationFrame(syncDots);
    zones.append(track, dots);

    /* ---------- Aqua ชวนเล่น ---------- */
    const ctaBand = el('section', 'home-aqua');
    ctaBand.innerHTML = `<img class="aqua-big" src="${homeImg('aqua_hd.webp')}" alt="" loading="lazy" draggable="false"><div class="bubble"><b>${t('home.cta.title')}</b><span>${t('home.cta.text')}</span></div>`;
    const play2 = el('button', 'home-btn play small', `${HOME_ICON.play}<span>${t('home.play')}</span>`);
    play2.addEventListener('click', () => this.play());
    if (!closed) ctaBand.appendChild(play2);

    const foot = el('footer', 'home-foot', `<span>${t('menu.phase')}</span><span>${t('home.footer')}</span>`);

    this.root.append(nav, hero, zones, ctaBand, foot);
  }
}

/* ---------------------------- Pause ---------------------------- */
// การ์ดสีขาวขอบฟ้า มี Aqua โผล่จากขอบบนจับการ์ดไว้ คลื่นน้ำที่มุมล่าง ปุ่มเล่นต่อสีเขียวใหญ่ ปุ่มย่อย 2x2 และปุ่มกลับหน้าหลักขอบส้ม
const PAUSE_ICON = {
  play: HOME_ICON.play,
  save: hi('<path d="M4 3.5h12.5L20.5 7.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z" fill="currentColor"/><rect x="7" y="3.5" width="8.5" height="5.5" rx=".8" fill="#fff"/><rect x="12.3" y="4.6" width="2" height="3.2" rx=".4" fill="currentColor"/><rect x="6.5" y="12.5" width="11" height="6" rx="1" fill="#fff"/>'),
  flag: hi('<ellipse cx="11" cy="19.6" rx="7.5" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 19.5V3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M11.8 3.2 20 7.2l-8.2 4z" fill="currentColor"/>'),
  sound: hi('<path d="M3.5 9.2h3.6L12 5v14l-4.9-4.2H3.5a1 1 0 0 1-1-1V10.2a1 1 0 0 1 1-1z" fill="currentColor"/><path d="M15.2 8.8a4.6 4.6 0 0 1 0 6.4M18 6.2a8.4 8.4 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  pad: HOME_ICON.pad,
  home: HOME_ICON.home,
};
const PAUSE_WAVE = `<svg viewBox="0 0 160 70" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14C30 4 60 30 96 40S146 66 160 70H0z" fill="#bfe6fb"/><path d="M0 34C26 26 54 44 86 52S140 68 160 70H0z" fill="#7cc8f2"/><path d="M0 50C28 46 56 58 90 62S140 70 160 70H0z" fill="#3aa6e8"/><path d="M10 22c12-6 24-6 36-1" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"/></svg>`;

export function openPauseMenu(h: { resume: () => void; save: () => void; checkpoint: () => void; settings: () => void; controls: () => void; mainMenu: () => void }) {
  const m = openModal(t('pause.title'), { onClose: h.resume });
  m.root.classList.add('pause-back');
  const card = m.root.querySelector('.modal') as HTMLDivElement;
  card.classList.add('pause-card');

  // ลายคลื่นมุมล่าง (อยู่ในชั้นที่ตัดตามขอบมน) + Aqua โผล่จากขอบบน
  const deco = el('div', 'pz-deco', `<i class="pz-wave l">${PAUSE_WAVE}</i><i class="pz-wave r">${PAUSE_WAVE}</i>`);
  const aqua = el('div', 'pz-aqua', `<img src="${homeImg('aqua_peek.webp')}" alt="" draggable="false"><svg class="pz-spark" viewBox="0 0 40 40" aria-hidden="true"><path d="M8 20 4 9M19 15l3-12M28 21l9-7" stroke="#ffd23f" stroke-width="4.5" stroke-linecap="round"/></svg><i class="pz-hand l"></i><i class="pz-hand r"></i>`);
  card.prepend(deco);
  card.append(aqua);

  const btn = (cls: string, html: string, onClick: () => void, label?: string) => {
    const b = el('button', cls, html) as HTMLButtonElement;
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
  };

  const top = el('div', 'pz-top');
  top.append(
    el('div', 'pz-brand', '<span>MWA Water Adventure</span>'),
    el('h2', 'pz-title', t('pause.title')),
    btn('pz-esc', 'Esc', () => m.close(), t('pause.resume')),
  );
  const resume = btn('pz-resume', `${PAUSE_ICON.play}<span>${t('pause.resume')}</span>`, () => m.close());
  const grid = el('div', 'pz-grid');
  grid.append(
    btn('pz-tile', `${PAUSE_ICON.save}<span>${t('pause.save')}</span>`, () => h.save()),
    btn('pz-tile', `${PAUSE_ICON.flag}<span>${t('pause.checkpoint').replace('ไปจุด', 'ไป\u2060จุด')}</span>`, () => { m.close(); h.checkpoint(); }),
    btn('pz-tile', `${PAUSE_ICON.sound}<span>${t('pause.settings').replace('และ', '<wbr>และ')}</span>`, () => h.settings()),
    btn('pz-tile', `${PAUSE_ICON.pad}<span>${t('pause.controls')}</span>`, () => h.controls()),
  );
  const home = btn('pz-home', `${PAUSE_ICON.home}<span>${t('pause.mainmenu')}</span>`, () => { m.close(); h.mainMenu(); });
  m.body.append(top, resume, grid, home);
  requestAnimationFrame(() => resume.focus({ preventScroll: true }));
  return m;
}
