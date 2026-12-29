import { openModal } from './Modal';
import { button, el } from './dom';
import { drawShareCard, loadImage, SHARE_FORMATS, type ShareArt, type ShareFormat, type ShareStats } from './ShareCard';
import { renderHero } from './shareHero';
import { gameUrl, shareCaption, socialLinks } from './shareText';
import type { Outfit } from '../core/Wardrobe';

export interface FinaleOptions {
  stats: ShareStats;
  playerPreset: string;
  outfit: Outfit;
  onReplay: () => void;
  /** เปิดฟอร์มลงทะเบียนลุ้นรางวัล (ไม่มี = ไม่ได้เปิดรับ) */
  onPrize?: () => void;
  onClose?: () => void;
}

const canShareFile = (f: File) => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };

/**
 * หน้าจบเกมแบบครบทุกภารกิจ: ภาพของผู้เล่นพร้อมปุ่มแชร์/บันทึก
 * ภาพสร้างในเครื่องผู้เล่นทั้งหมด ชื่อที่พิมพ์ไม่ถูกบันทึกหรือส่งไปที่ใด
 */
export function openFinaleScreen(o: FinaleOptions) {
  const url = gameUrl(location.href), caption = shareCaption(o.stats.questTotal, url);
  let format: ShareFormat = 'post';
  let art: ShareArt | null = null;
  let file: File | null = null;
  let src = '';
  let closed = false;

  const m = openModal('🏆 พิชิตครบทุกภารกิจ!', { wide: true, onClose: () => { closed = true; clearTimeout(timer); URL.revokeObjectURL(src); o.onClose?.(); } });
  m.root.classList.add('finale-back');
  m.body.classList.add('finale-body');
  const stage = el('div', 'finale-stage', '<span class="finale-wait">กำลังวาดภาพของเธอ...</span>');
  const img = el('img', 'finale-img hidden');
  img.alt = 'ภาพอวดเพื่อน: พิชิตครบทุกภารกิจใน MWA Water Adventure';
  stage.appendChild(img);
  const side = el('div', 'finale-side');
  m.body.append(stage, side);

  side.appendChild(el('p', '', `สุดยอดไปเลย! เธอทำภารกิจหลักและภารกิจย่อยครบทั้ง <b>${o.stats.questTotal}</b> ภารกิจแล้ว เอาภาพนี้ไปอวดเพื่อนกัน`));
  const field = el('label', 'finale-name', '<span>ชื่อบนภาพ <small>(ไม่บังคับ ใช้ชื่อเล่นก็พอ)</small></span>');
  const name = el('input');
  name.maxLength = 24;
  name.placeholder = 'เช่น น้องน้ำ';
  field.appendChild(name);
  const tabs = el('div', 'tabs');
  const note = el('p', 'finale-note');
  note.setAttribute('role', 'status');
  const links = el('div', 'finale-links hidden');
  for (const s of socialLinks(caption, url)) {
    const a = el('a', 'btn small white', s.name);
    a.href = s.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
    links.appendChild(a);
  }
  side.append(field, tabs, note, links);

  const save = () => {
    if (!file) return;
    const a = el('a');
    a.href = src; a.download = file.name;
    a.click();
    note.textContent = '✅ บันทึกภาพแล้ว ถ้าไม่เห็นไฟล์ ให้แตะค้างที่ภาพแล้วเลือกบันทึก';
  };
  const share = async () => {
    if (!file) return;
    if (canShareFile(file)) {
      try { await navigator.share({ files: [file], title: 'MWA Water Adventure', text: caption }); return; } catch (e) {
        if ((e as Error).name === 'AbortError') return; // ผู้เล่นกดยกเลิกเอง
      }
    }
    // เบราว์เซอร์ส่งไฟล์ภาพให้แอปอื่นไม่ได้ (ส่วนใหญ่คือคอมพิวเตอร์): บันทึกภาพ แล้วให้เลือกหน้าโพสต์
    save();
    const copied = await navigator.clipboard?.writeText(caption).then(() => true, () => false);
    note.textContent = `✅ บันทึกภาพ${copied ? 'และคัดลอกข้อความ' : ''}แล้ว เลือกแอปด้านล่าง แล้วแนบภาพลงในโพสต์ได้เลย`;
    links.classList.remove('hidden');
  };
  const shareBtn = button('📤 แชร์อวดเพื่อน', 'green', () => void share());
  const saveBtn = button('💾 บันทึกภาพ', 'white', save);
  if (o.onPrize) side.insertBefore(button('🎁 ลงทะเบียนลุ้นรางวัล', 'orange', o.onPrize), field);
  m.foot.append(button('🎬 ดูฉากจบอีกครั้ง', 'white', () => { m.close(); o.onReplay(); }), saveBtn, shareBtn);
  shareBtn.disabled = saveBtn.disabled = true;

  const draw = () => {
    if (!art || closed) return;
    const cv = document.createElement('canvas');
    drawShareCard(cv, format, name.value, o.stats, art);
    // แปลงเป็นไฟล์ทันที ไม่ใช้ toBlob เพราะเบราว์เซอร์รอช่วงว่างก่อนทำ ภาพจึงค้างเป็นแบบเก่าได้หลายวินาที
    // และ iOS ยอมให้แชร์เฉพาะทันทีที่แตะปุ่ม ไฟล์จึงต้องพร้อมไว้ก่อน
    const bytes = Uint8Array.from(atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), (ch) => ch.charCodeAt(0));
    file = new File([bytes], `mwa-water-guardian-${format}.jpg`, { type: 'image/jpeg' });
    URL.revokeObjectURL(src);
    src = URL.createObjectURL(file);
    img.src = src;
    img.classList.remove('hidden');
    stage.querySelector('.finale-wait')?.remove();
    shareBtn.disabled = saveBtn.disabled = false;
  };
  const renderTabs = () => {
    tabs.innerHTML = '';
    for (const f of Object.keys(SHARE_FORMATS) as ShareFormat[]) {
      const b = el('button', `tab${f === format ? ' active' : ''}`, SHARE_FORMATS[f].label);
      b.addEventListener('click', () => { format = f; renderTabs(); draw(); });
      tabs.appendChild(b);
    }
  };
  let timer = 0;
  name.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(draw, 250); });
  // เกมฟังแป้นพิมพ์ทั้งหน้า: กันไม่ให้ตัวอักษรที่พิมพ์ชื่อไปสั่งเกม
  name.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  renderTabs();

  const fonts = Promise.all(['500 40px Kanit', '700 40px Kanit'].map((f) => document.fonts.load(f, 'พิชิตครบ MWA 0'))).catch(() => undefined);
  void Promise.all([
    loadImage('assets/ui/share/finale_bg.webp'),
    loadImage('assets/ui/badges/water_guardian.webp'),
    renderHero(o.playerPreset, o.outfit),
    Promise.race([fonts, new Promise((r) => setTimeout(r, 3000))]),
  ]).then(([background, badge, hero]) => { art = { background, badge, hero }; draw(); });
  return m;
}
