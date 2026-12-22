import { el, uiRoot } from './dom';
import { assetUrl } from '../assets/GLBAssets';

/**
 * วิดีโอ cinematic สีน้ำ (HappyWan 720p) พร้อมเสียงพากย์ไทยของ Aqua
 * ไฟล์อยู่ที่ public/assets/cinematics/<id>.mp4 (+ <id>.jpg เป็นภาพปก)
 * กดปุ่ม "ข้าม", Esc, Enter หรือ Space เพื่อข้ามได้ทุกเมื่อ ถ้าโหลดวิดีโอไม่ได้จะข้ามไปเอง
 */
export type CinematicId = 'intro' | 'zone_a' | 'zone_b' | 'zone_c' | 'zone_d' | 'zone_e' | 'zone_f' | 'ending' | 'finale';

/** คำบรรยายภาษาไทยบนจอ (วิดีโอมีแค่เพลงและเสียงบรรยากาศ ไม่มีเสียงพากย์) */
export const CINEMATIC_SUBTITLES: Record<CinematicId, string> = {
  intro: 'สวัสดีจ้ะ ฉันชื่ออควา หยดน้ำผู้ช่วยของเธอ รู้ไหม น้ำประปาที่เราดื่มทุกวัน เดินทางไกลมากเลยนะ ตั้งแต่ภูเขา แม่น้ำ โรงงานผลิตน้ำ จนถึงก๊อกที่บ้าน วันนี้เธอคือเจ้าหน้าที่ฝึกหัดคนใหม่ ไปช่วยกันดูแลสายน้ำกันเถอะ!',
  zone_a: 'นี่คือแหล่งน้ำดิบ แม่น้ำที่ทุกคนต้องช่วยกันรักษาให้สะอาด อย่าทิ้งขยะลงน้ำนะ',
  zone_b: 'น้ำดิบไหลไปตามคลองส่งน้ำ แล้วเครื่องสูบน้ำขนาดใหญ่ก็ส่งต่อไปยังโรงงานผลิตน้ำ',
  zone_c: 'ที่โรงงานผลิตน้ำ น้ำจะผ่านการตกตะกอน การกรอง และการฆ่าเชื้อ จนสะอาดใส',
  zone_d: 'ห้องปฏิบัติการคอยตรวจคุณภาพน้ำทุกวัน เพื่อให้มั่นใจว่าน้ำปลอดภัยสำหรับทุกคน',
  zone_e: 'น้ำสะอาดเดินทางผ่านท่อประปาใต้ดิน และช่างก็ช่วยกันซ่อมท่อรั่ว ไม่ให้น้ำสูญเปล่า',
  zone_f: 'และในที่สุด น้ำสะอาดก็มาถึงก๊อกที่บ้าน มาใช้น้ำอย่างรู้คุณค่ากันนะ',
  ending: 'เก่งมากเลย! เธอดูแลน้ำครบทุกขั้นตอนแล้ว ตอนนี้เธอคือผู้พิทักษ์สายน้ำตัวจริง ขอบคุณที่ช่วยกันรักษาน้ำนะ!',
  finale: 'ครบทุกภารกิจแล้ว! ทุกคนในชุมชนมาขอบคุณเธอ เพราะเธอ น้ำทุกหยดจึงสะอาดและมีคุณค่า เธอคือตำนานผู้พิทักษ์สายน้ำ!',
};

let current: { finish: () => void } | null = null;
/** มีวิดีโอเล่นอยู่ (ใช้หยุดการควบคุมตัวละคร) */
export const cinematicOpen = () => current !== null;
/** ข้ามวิดีโอที่กำลังเล่น (Esc/Enter/Space) */
export function skipCinematic() { current?.finish(); }

/** ชื่อไฟล์วิดีโอ: ฉากจบพิเศษมีตัวผู้เล่นอยู่ในภาพ จึงมีคลิปแยกสำหรับตัวละครหญิง (เพลงและความยาวเท่ากัน) */
export const cinematicFile = (id: CinematicId, playerPreset = 'player') => (id === 'finale' && playerPreset === 'player_female' ? 'finale_female' : id);

export function playCinematic(id: CinematicId, opts: { volume?: number; playerPreset?: string } = {}): Promise<void> {
  if (current) current.finish();
  return new Promise((resolve) => {
    const root = el('div', 'cinematic');
    const video = document.createElement('video');
    const file = cinematicFile(id, opts.playerPreset);
    video.src = assetUrl(`assets/cinematics/${file}.mp4`);
    video.poster = assetUrl(`assets/cinematics/${file}.jpg`);
    video.playsInline = true;
    video.preload = 'auto';
    video.volume = opts.volume ?? 1;
    const sub = el('div', 'cine-sub', CINEMATIC_SUBTITLES[id]);
    const skip = el('button', 'btn white small cine-skip', 'ข้าม ⏭');
    root.append(video, sub, skip);
    uiRoot().appendChild(root);
    requestAnimationFrame(() => root.classList.add('show'));

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      current = null;
      video.pause();
      root.classList.remove('show');
      setTimeout(() => { video.removeAttribute('src'); video.load(); root.remove(); }, 350);
      resolve();
    };
    current = { finish };
    skip.addEventListener('click', finish);
    video.addEventListener('ended', finish);
    video.addEventListener('error', finish);
    // เบราว์เซอร์บางตัวไม่ยอมเล่นพร้อมเสียงถ้าไม่มีการแตะหน้าจอก่อน: ลองแบบปิดเสียง แล้วให้แตะเพื่อเปิดเสียง
    video.play().catch(() => {
      video.muted = true;
      sub.textContent = `🔇 แตะเพื่อเปิดเสียง • ${CINEMATIC_SUBTITLES[id]}`;
      root.addEventListener('click', (e) => { if (e.target !== skip) { video.muted = false; sub.textContent = CINEMATIC_SUBTITLES[id]; } }, { once: true });
      video.play().catch(finish);
    });
  });
}
