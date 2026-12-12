import { openModal } from './Modal';
import { el } from './dom';
import { drawDynamic, mapW, mapH, toMap, type MapDynamic } from './MapRenderer';
import { t } from '../localization/i18n';

/** แผนที่เต็มจอ (กด M) */
export function openMapPanel(staticMap: HTMLCanvasElement, getData: () => MapDynamic) {
  let raf = 0;
  const m = openModal(`🗺️ ${t('map.title')}`, { wide: true, onClose: () => cancelAnimationFrame(raf) });
  const d0 = getData();
  const wrap = el('div', 'map-wrap');
  const cv = el('canvas');
  cv.width = mapW; cv.height = mapH;
  const legend = el('div', 'map-legend', `
    <div><span class="dot" style="background:#e53935"></span> ตำแหน่งของเธอ</div>
    <div><span class="dot" style="background:#ffeb3b;border:2px solid #e65100"></span> เป้าหมายภารกิจ</div>
    <div><b style="color:#f9a825">!</b>&nbsp;มีภารกิจใหม่ &nbsp;<b style="color:#f9a825">?</b>&nbsp;ส่งภารกิจได้</div>
    <div><span class="dot" style="background:#29b6f6"></span> Checkpoint (<span style="color:#43a047">เขียว</span> = จุดล่าสุด)</div>
    <div><span class="dot" style="background:#42a5f5"></span> แม่น้ำ / คลองส่งน้ำดิบ</div>
    <hr><b>พื้นที่ทั้งหมด</b>
    <div>✅ Zone A: แหล่งน้ำดิบ</div>
    <div>${d0.zoneBUnlocked ? '✅' : '🔒'} Zone B: การส่งน้ำดิบ</div>
    <div>${d0.zoneCUnlocked ? '✅' : '🔒'} Zone C: โรงงานผลิตน้ำ</div>
    <div>${d0.zoneDUnlocked ? '✅' : '🔒'} Zone D: ห้องปฏิบัติการ</div>
    <div>${d0.zoneEUnlocked ? '✅' : '🔒'} Zone E: ระบบจ่ายน้ำ</div>
    <div>${d0.zoneFUnlocked ? '✅' : '🔒'} Zone F: ชุมชนผู้ใช้น้ำ</div>
    <p style="font-size:12px;color:#607d8b">แผนที่นี้เป็นแบบจำลองเพื่อการศึกษา ไม่ได้แสดงตำแหน่งหรือผังโครงสร้างพื้นฐานจริง</p>`);
  wrap.append(cv, legend);
  m.body.appendChild(wrap);
  const c = cv.getContext('2d')!;
  const draw = () => {
    c.drawImage(staticMap, 0, 0);
    drawDynamic(c, getData(), (x, z) => toMap(x, z), 2.2);
    raf = requestAnimationFrame(draw);
  };
  draw();
  return m;
}
