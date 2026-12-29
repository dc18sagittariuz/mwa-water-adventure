import { openModal } from './Modal';
import { el, escapeHtml } from './dom';
import { drawDynamic, toMap, mapW, mapH, landmarkVisible, checkpointVisible, zoneKnown, npcWorldPos, type MapDynamic } from './MapRenderer';
import { ZONE_DEFS, ZONE_WORLD_RECTS, distToRect, zoneDef, legacyZoneOf, type ZoneId } from '../world/config/zoneDefinitions';
import { LANDMARKS, type Landmark } from '../world/config/landmarks';
import { CHECKPOINTS, type WorldCheckpoint } from '../world/config/checkpointLocations';
import { MAP_WORLD, MAP_PX_PER_M } from '../world/config/mapProjection';
import { NPCS } from '../config/npcs';
import { QUESTS, CURRENT_PHASE, type QuestDef } from '../config/quests';
import { hasPortrait, portraitUrl } from './portraits';
import type { WaypointTarget } from '../world/Waypoint';

/** ภารกิจที่ต้องสำเร็จก่อนเข้าโซน (ใช้ทั้งข้อความของ Aqua และแผนที่) */
export const ZONE_UNLOCK_QUEST: Record<ZoneId, string | null> = { A: null, B: 'Save the River', C: 'Start the Pump', D: 'Germ Defender', E: 'Clear Water Ready', F: 'Pipeline Hero' };

const CATEGORY_TH: Record<string, string> = { facility: 'สถานที่ปฏิบัติงาน', nature: 'ธรรมชาติ', viewpoint: 'จุดชมวิว', community: 'ชุมชน', secret: 'พื้นที่ลับ', junction: 'ทางแยก' };

export interface AtlasHost {
  art: HTMLCanvasElement;
  /** ชั้นหมอก (null = ปิดหมอก) */
  fog: () => HTMLCanvasElement | null;
  data: () => MapDynamic;
  zoneName: () => string;
  objective: () => { quest: string; text: string } | null;
  questState: (id: string) => string;
  landmarkInfo: (id: string) => string | null;
  canFastTravel: (cpId: string) => string | null;
  fastTravel: (cpId: string) => void;
  setWaypoint: (t: WaypointTarget | null) => void;
  questWaypoint: () => WaypointTarget | null;
  /** ข้อความของเป้าหมายภารกิจที่หมุดตำแหน่งนี้ */
  objectiveTextAt: (x: number, z: number) => string | null;
  setFog: (on: boolean) => void;
}

/** โซนของภารกิจ (ดูจากผู้มอบภารกิจ หรือเป้าหมายแรก) */
export function questZone(q: QuestDef): string {
  const n = q.giver ? NPCS.find((x) => x.id === q.giver) : null;
  if (n) return legacyZoneOf(n.x).id;
  const m = q.objectives.find((o) => o.markers?.length)?.markers?.[0];
  return m ? legacyZoneOf(m[0]).id : 'A';
}

type Hit =
  | { kind: 'landmark'; l: Landmark }
  | { kind: 'cp'; c: WorldCheckpoint }
  | { kind: 'npc'; id: string }
  | { kind: 'objective'; x: number; z: number }
  | { kind: 'zone'; id: ZoneId };

/**
 * แผนที่ผจญภัยเต็มจอ (กด M): ภาพวาด + หมอก + เครื่องหมายแบบโต้ตอบ
 * ซูม (ล้อเมาส์/ปุ่ม/สองนิ้ว) เลื่อน (ลาก) รีเซ็ต คลิกโซน/สถานที่/Checkpoint เพื่อดูข้อมูล ตั้งจุดหมาย หรือเดินทางด่วน
 */
export function openWorldAtlas(host: AtlasHost) {
  let raf = 0;
  const m = openModal('🗺️ แผนที่เกาะผจญภัย', { wide: true, onClose: () => { cancelAnimationFrame(raf); ro.disconnect(); } });
  m.root.classList.add('atlas-modal');
  m.foot.remove();

  const status = el('div', 'atlas-status');
  const actions = el('div', 'atlas-actions');
  const head = m.root.querySelector('.modal-head')!;
  head.insertBefore(status, head.lastElementChild);
  head.insertBefore(actions, head.lastElementChild);

  const view = el('div', 'atlas-view');
  const layer = el('div', 'atlas-layer');
  layer.style.width = `${mapW}px`; layer.style.height = `${mapH}px`;
  // ใช้ภาพเดียวกับมินิแมป (ไม่คัดลอก) — ยังใช้ drawImage ได้ตามปกติแม้อยู่ใน DOM
  const artCopy = host.art;
  artCopy.className = 'atlas-art';
  const fogCv = el('canvas', 'atlas-fog');
  layer.append(artCopy, fogCv);
  const overlay = el('canvas', 'atlas-overlay');
  const tip = el('div', 'atlas-tip hidden');
  const zoomBox = el('div', 'atlas-zoom');
  const stats = el('div', 'atlas-stats');
  const legend = el('div', 'atlas-legend collapsed', `<button class="atlas-legend-btn" type="button">คำอธิบายสัญลักษณ์ ▾</button><div class="atlas-legend-body">
    <div><span class="lg-arrow"></span> ตำแหน่งของเธอ</div>
    <div><span class="lg-dot" style="background:#ffeb3b;border-color:#e65100"></span> เป้าหมายภารกิจ</div>
    <div><b style="color:#f9a825">!</b> มีภารกิจใหม่ &nbsp;<b style="color:#f9a825">?</b> ส่งภารกิจได้ &nbsp;💬 มีคำถามเรื่องน้ำ</div>
    <div><span class="lg-diamond" style="background:#29b6f6"></span> Checkpoint (<span style="color:#2e7d32">เขียว</span> = ล่าสุด, ขาว = ยังไม่เคยไป)</div>
    <div><span class="lg-pin"></span> จุดหมายที่เลือก + เส้นทาง</div>
    <div>✨ พื้นที่ลับ (แสดงเมื่อค้นพบ) &nbsp;🔒 พื้นที่ที่ยังไม่เปิด</div>
    <div><span class="lg-line" style="background:#1565c0"></span> ท่อประปาหลัก (จำลอง)</div>
    <p>แผนที่จำลองเพื่อการศึกษา ไม่ได้แสดงผังโครงสร้างพื้นฐานจริง</p></div>`);
  legend.querySelector('button')!.addEventListener('click', () => legend.classList.toggle('collapsed'));
  view.append(layer, overlay, tip, zoomBox, stats, legend);
  const card = el('aside', 'atlas-card hidden');
  const wrap = el('div', 'atlas-wrap');
  wrap.append(view, card);
  m.body.appendChild(wrap);

  // ---------------- มุมมอง: ซูม/เลื่อน ----------------
  let k = 1, tx = 0, ty = 0, fitK = 1;
  const vw = () => view.clientWidth, vh = () => view.clientHeight;
  // เลื่อนได้แค่ถึงขอบภาพ (ไม่ให้เห็นพื้นที่ว่างนอกเกาะ)
  // ซูมออกได้สุดแค่ให้ภาพแผนที่เต็มกรอบพอดี (ไม่เห็นพื้นสีฟ้ารอบแผนที่)
  const coverK = () => Math.max(vw() / mapW, vh() / mapH);
  const clampView = () => {
    k = Math.min(Math.max(4, coverK()), Math.max(coverK(), k));
    const w = mapW * k, h = mapH * k, mx = 0, my = 0;
    tx = Math.min(mx, Math.max(vw() - w - mx, tx));
    ty = Math.min(my, Math.max(vh() - h - my, ty));
    if (w < vw()) tx = (vw() - w) / 2;
    if (h < vh()) ty = (vh() - h) / 2;
  };
  const apply = () => { clampView(); layer.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`; };
  const zoomAt = (f: number, sx: number, sy: number) => {
    const nk = Math.min(Math.max(4, coverK()), Math.max(coverK(), k * f));
    tx = sx - ((sx - tx) * nk) / k; ty = sy - ((sy - ty) * nk) / k; k = nk; apply();
  };
  const centerOn = (x: number, z: number, nk = k) => { const [mx, my] = toMap(x, z); k = nk; tx = vw() / 2 - mx * k; ty = vh() / 2 - my * k; apply(); };
  const reset = () => { fitK = Math.min(vw() / mapW, vh() / mapH); k = coverK(); tx = (vw() - mapW * k) / 2; ty = (vh() - mapH * k) / 2; apply(); };
  const btn = (html: string, title: string, f: () => void, parent: HTMLElement = zoomBox) => {
    const b = el('button', 'atlas-btn', html);
    b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
    b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
    parent.appendChild(b);
    return b;
  };
  btn('＋', 'ซูมเข้า', () => zoomAt(1.35, vw() / 2, vh() / 2));
  btn('－', 'ซูมออก', () => zoomAt(1 / 1.35, vw() / 2, vh() / 2));
  btn('⟲', 'รีเซ็ตมุมมอง (ซูมออกสุด)', reset);
  btn('◎', 'ไปที่ตำแหน่งของฉัน', () => { const p = host.data().player; centerOn(p.x, p.z, Math.max(k, fitK * 2)); });

  // ปุ่มบนหัวแผนที่
  btn('🎯 <span>นำทางไปภารกิจ</span>', 'ตั้งเป้าหมายภารกิจปัจจุบันเป็นจุดหมาย', () => {
    const w = host.questWaypoint();
    if (w) { host.setWaypoint(w); centerOn(w.x, w.z); } else showToast('ตอนนี้ยังไม่มีเป้าหมายภารกิจ ลองคุยกับคนที่มีเครื่องหมาย ! ก่อนนะ');
  }, actions);
  btn('⚡ <span>เดินทางด่วน</span>', 'เดินทางด่วนไป Checkpoint ที่เคยไปแล้ว', () => showTravelList(), actions);
  const clearBtn = btn('✖ <span>ยกเลิกจุดหมาย</span>', 'ยกเลิกจุดหมาย', () => { host.setWaypoint(null); }, actions);
  const fogBtn = btn('', 'เปิด/ปิดหมอก (โหมดสำรวจอิสระ)', () => { host.setFog(!host.data().fog); fogVersion = -1; }, actions);

  /** มุมมองเริ่มต้น: ภาพเต็มจอ (ไม่มีขอบว่าง) และอยู่กึ่งกลางที่ตัวผู้เล่น */
  const openView = () => { fitK = Math.min(vw() / mapW, vh() / mapH); const p = host.data().player; centerOn(p.x, p.z, Math.min(4, Math.max(coverK(), fitK * 1.6))); };
  let opened = false;
  const ro = new ResizeObserver(() => {
    if (vw() < 2 || vh() < 2) return;
    // ครั้งแรกที่รู้ขนาดจริง (บน iPhone อาจยังเป็น 0 ตอนเฟรมแรก) หรือหมุนจอ → จัดมุมมองใหม่ให้เต็มจอ
    if (!opened) { opened = true; openView(); return; }
    const c = viewCenter(); fitK = Math.min(vw() / mapW, vh() / mapH); centerOn(c.x, c.z, Math.max(k, coverK()));
  });
  const viewCenter = () => toWorld(vw() / 2, vh() / 2);
  ro.observe(view);

  // ลาก/บีบนิ้ว/ล้อเมาส์
  const pts = new Map<number, { x: number; y: number }>();
  let moved = 0, pinch0 = 0;
  view.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.atlas-btn, .atlas-legend')) return;
    view.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  view.addEventListener('pointermove', (e) => {
    const r = view.getBoundingClientRect();
    const p = pts.get(e.pointerId);
    if (!p) { hover(e.clientX - r.left, e.clientY - r.top); return; }
    if (pts.size === 2) {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) zoomAt(d / pinch0, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      pinch0 = d; moved = 99;
      return;
    }
    tx += e.clientX - p.x; ty += e.clientY - p.y;
    moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    apply();
  });
  const up = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    pinch0 = 0;
    if (moved < 6 && pts.size === 0) { const r = view.getBoundingClientRect(); select(hitTest(e.clientX - r.left, e.clientY - r.top)); }
  };
  view.addEventListener('pointerup', up);
  view.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch0 = 0; });
  view.addEventListener('wheel', (e) => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });

  const toScreen = (x: number, z: number): [number, number] => { const [mx, my] = toMap(x, z); return [mx * k + tx, my * k + ty]; };
  const toWorld = (sx: number, sy: number) => ({ x: MAP_WORLD.minX + (sx - tx) / k / MAP_PX_PER_M, z: MAP_WORLD.minZ + (sy - ty) / k / MAP_PX_PER_M });

  // ---------------- การเลือก ----------------
  const hitTest = (sx: number, sy: number): Hit | null => {
    const d = host.data();
    const R = 15;
    let best: Hit | null = null, bd = R;
    const tryHit = (x: number, z: number, h: Hit, bonus = 0) => { const [px, py] = toScreen(x, z); const dd = Math.hypot(px - sx, py - sy) - bonus; if (dd < bd) { bd = dd; best = h; } };
    for (const mk of d.markers) if (mk.kind === 'objective') tryHit(mk.x, mk.z, { kind: 'objective', x: mk.x, z: mk.z }, 3);
    for (const n of NPCS) { if (n.phase > CURRENT_PHASE) continue; const w = npcWorldPos(n.id); if (zoneKnown(d, w.zone)) tryHit(w.x, w.z, { kind: 'npc', id: n.id }, d.npcMarks[n.id] ? 2 : 0); }
    for (const c of CHECKPOINTS) if (checkpointVisible(d, c)) tryHit(c.x, c.z, { kind: 'cp', c });
    for (const l of LANDMARKS) if (landmarkVisible(d, l)) tryHit(l.x, l.z, { kind: 'landmark', l });
    if (best) return best;
    const w = toWorld(sx, sy);
    for (const zd of ZONE_DEFS) if (distToRect(ZONE_WORLD_RECTS[zd.id], w.x, w.z) < 6) return { kind: 'zone', id: zd.id };
    return null;
  };
  let selected: Hit | null = null;
  const hiKey = (h: Hit | null) => !h ? null : h.kind === 'landmark' ? `lm:${h.l.id}` : h.kind === 'cp' ? `cp:${h.c.id}` : null;
  const hover = (sx: number, sy: number) => {
    const h = hitTest(sx, sy);
    view.style.cursor = h ? 'pointer' : 'grab';
    if (!h) { tip.classList.add('hidden'); return; }
    const t = h.kind === 'landmark' ? `${h.l.icon} ${h.l.name}` : h.kind === 'cp' ? `🚩 ${h.c.name}` : h.kind === 'npc' ? `🧑 ${NPCS.find((n) => n.id === h.id)!.name}` : h.kind === 'objective' ? '🎯 เป้าหมายภารกิจ' : `${zoneDef(h.id).nameTh}`;
    tip.textContent = t;
    tip.style.left = `${sx + 14}px`; tip.style.top = `${sy + 10}px`;
    tip.classList.remove('hidden');
  };

  const waypointBtn = (t: WaypointTarget) => {
    const b = el('button', 'btn primary', '📍 ตั้งเป็นจุดหมาย');
    b.addEventListener('click', () => { host.setWaypoint(t); showToast(`ตั้งจุดหมาย: ${t.label} • เดินตามลูกศรสีเหลืองบนพื้นได้เลย`); });
    return b;
  };
  const travelBtn = (c: WorldCheckpoint) => {
    const why = host.canFastTravel(c.id);
    const b = el('button', `btn${why ? '' : ' secondary'}`, `⚡ เดินทางด่วน`);
    if (why) { b.setAttribute('disabled', ''); b.title = why; }
    b.addEventListener('click', () => { if (!host.canFastTravel(c.id)) { m.close(); host.fastTravel(c.id); } });
    return { b, why };
  };

  /** รายการ Checkpoint ทั้งหมดสำหรับเดินทางด่วน (แนะนำจุดที่ใกล้เป้าหมายภารกิจที่สุด) */
  const showTravelList = () => {
    selected = null;
    const d = host.data();
    card.innerHTML = '';
    card.classList.remove('hidden');
    const close = el('button', 'atlas-card-close', '✕');
    close.setAttribute('aria-label', 'ปิด');
    close.addEventListener('click', () => select(null));
    const body = el('div', 'atlas-card-body');
    card.append(close, body);
    const goal = host.questWaypoint();
    const usable = CHECKPOINTS.filter((c) => !host.canFastTravel(c.id));
    const best = goal ? usable.slice().sort((a, b) => Math.hypot(a.x - goal.x, a.z - goal.z) - Math.hypot(b.x - goal.x, b.z - goal.z))[0] : undefined;
    body.innerHTML = `<div class="atlas-card-band" style="background:#0277bd">⚡ เดินทางด่วน</div>
      <p class="atlas-card-sub">เดินไปแตะ Checkpoint (แผ่นวงกลมสีฟ้า) ครั้งแรก แล้วจะเดินทางด่วนกลับมาที่นั่นได้ทุกเมื่อ ภารกิจและของในกระเป๋ายังอยู่ครบ</p>`;
    const ul = el('ul', 'atlas-list atlas-cps');
    for (const c of CHECKPOINTS) {
      const isBest = c === best;
      const li = el('li', isBest ? 'atlas-cp-best' : '', `${d.visited.includes(c.id) ? '🚩' : '⚪'} ${escapeHtml(c.name)}${isBest ? ' <b class="atlas-cp-tag">ใกล้ภารกิจ</b>' : ''} `);
      const { b, why } = travelBtn(c);
      b.classList.add('small');
      li.appendChild(b);
      if (why) li.title = why;
      ul.appendChild(li);
    }
    body.appendChild(ul);
  };

  const select = (h: Hit | null) => {
    selected = h;
    if (!h) { card.classList.add('hidden'); return; }
    const d = host.data();
    card.innerHTML = '';
    card.classList.remove('hidden');
    const close = el('button', 'atlas-card-close', '✕');
    close.setAttribute('aria-label', 'ปิด');
    close.addEventListener('click', () => select(null));
    card.appendChild(close);
    const body = el('div', 'atlas-card-body');
    const btns = el('div', 'atlas-card-btns');
    card.append(body, btns);
    if (h.kind === 'zone') {
      const zd = zoneDef(h.id);
      const unlocked = d.unlocked.includes(zd.id);
      const qs = QUESTS.filter((q) => q.phase <= CURRENT_PHASE && questZone(q) === zd.id);
      const done = qs.filter((q) => host.questState(q.id) === 'completed').length;
      const cps = CHECKPOINTS.filter((c) => c.zone === zd.id);
      const stateIcon = (s: string) => (s === 'completed' ? '✅' : s === 'active' || s === 'ready' ? '▶️' : s === 'available' ? '❗' : '🔒');
      body.innerHTML = `<div class="atlas-card-band" style="background:${zd.color}">${escapeHtml(zd.nameTh)}</div>
        <p class="atlas-card-sub">${escapeHtml(zd.region)} • ${unlocked ? '<b style="color:#2e7d32">เปิดแล้ว</b>' : `<b style="color:#b71c1c">🔒 ยังไม่เปิด</b>${ZONE_UNLOCK_QUEST[zd.id] ? ` — ทำภารกิจ “${escapeHtml(ZONE_UNLOCK_QUEST[zd.id]!)}” ก่อน` : ''}`}</p>
        <p>${escapeHtml(zd.description)}</p>
        <h4>กิจกรรม</h4><div class="atlas-chips">${zd.activities.map((a) => `<span>${escapeHtml(a)}</span>`).join('')}</div>
        <h4>ภารกิจในพื้นที่ ${done}/${qs.length}</h4><div class="atlas-progress"><i style="width:${qs.length ? (done / qs.length) * 100 : 0}%"></i></div>
        <ul class="atlas-list">${qs.map((q) => `<li>${stateIcon(host.questState(q.id))} ${String(q.number).padStart(2, '0')} ${escapeHtml(q.titleTh)}</li>`).join('')}</ul>
        <h4>Checkpoint</h4>`;
      const ul = el('ul', 'atlas-list atlas-cps');
      for (const c of cps) {
        const li = el('li', '', `${d.visited.includes(c.id) ? '🚩' : '⚪'} ${escapeHtml(c.name)} `);
        const { b, why } = travelBtn(c);
        b.classList.add('small');
        li.appendChild(b);
        if (why) li.title = why;
        ul.appendChild(li);
      }
      body.appendChild(ul);
      const r = ZONE_WORLD_RECTS[zd.id];
      const target = cps.find((c) => d.visited.includes(c.id)) ?? cps[0];
      btns.appendChild(waypointBtn({ x: target?.x ?? (r.x0 + r.x1) / 2, z: target?.z ?? (r.z0 + r.z1) / 2, label: zd.nameTh, kind: 'zone' }));
    } else if (h.kind === 'landmark') {
      const l = h.l;
      const found = d.discovered.has(`lm:${l.id}`);
      const info = host.landmarkInfo(l.id);
      body.innerHTML = `<div class="atlas-card-band" style="background:${l.category === 'secret' ? '#b8860b' : '#1565c0'}">${l.icon} ${escapeHtml(l.name)}</div>
        <p class="atlas-card-sub">${CATEGORY_TH[l.category]} • ${l.zone === 'wild' ? 'นอกเขตโซน' : escapeHtml(zoneDef(l.zone).nameTh)} • ${found ? '<b style="color:#2e7d32">ค้นพบแล้ว</b>' : 'ยังไม่ได้ไป'}</p>
        ${info ? `<p>${escapeHtml(info)}</p>` : ''}`;
      if (!l.unlock || d.unlocked.includes(l.unlock)) btns.appendChild(waypointBtn({ x: l.x, z: l.z, label: l.name, kind: 'landmark' }));
      else body.insertAdjacentHTML('beforeend', `<p>🔒 ต้องเปิด ${escapeHtml(zoneDef(l.unlock).nameTh)} ก่อน</p>`);
    } else if (h.kind === 'cp') {
      const c = h.c;
      const { b, why } = travelBtn(c);
      body.innerHTML = `<div class="atlas-card-band" style="background:#0277bd">🚩 ${escapeHtml(c.name)}</div>
        <p class="atlas-card-sub">${escapeHtml(zoneDef(c.zone).nameTh)} • ${c.id === d.checkpoint ? 'Checkpoint ล่าสุด' : d.visited.includes(c.id) ? 'เคยมาแล้ว' : 'ยังไม่เคยมา'}</p>
        <p>${why ? `เดินทางด่วนไม่ได้: ${escapeHtml(why)}` : 'เดินทางด่วนมาที่นี่ได้ ความคืบหน้าและภารกิจทั้งหมดยังอยู่ครบ'}</p>`;
      btns.append(b, waypointBtn({ x: c.x, z: c.z, label: c.name, kind: 'checkpoint' }));
    } else if (h.kind === 'npc') {
      const n = NPCS.find((x) => x.id === h.id)!;
      const w = npcWorldPos(n.id);
      const mk = d.npcMarks[n.id];
      body.innerHTML = `<div class="atlas-card-band" style="background:#6a1b9a">${hasPortrait(n.id) ? `<img class="atlas-portrait" src="${portraitUrl(n.id)}" alt="">` : n.portrait} ${escapeHtml(n.name)}</div>
        <p class="atlas-card-sub">${escapeHtml(n.role)} • ${escapeHtml(zoneDef(w.zone).nameTh)}</p>
        <p>${mk === '!' ? '❗ มีภารกิจใหม่ให้เธอ' : mk === '?' ? '❓ ส่งภารกิจได้แล้ว' : mk === '💬' ? '💬 มีคำถามเรื่องน้ำอยากถามเธอ' : 'แวะไปคุยได้ทุกเมื่อ'}</p>`;
      btns.appendChild(waypointBtn({ x: w.x, z: w.z, label: n.name, kind: 'npc' }));
    } else if (h.kind === 'objective') {
      const o = host.objective();
      const text = host.objectiveTextAt(h.x, h.z) ?? o?.text ?? 'เป้าหมายภารกิจ';
      body.innerHTML = `<div class="atlas-card-band" style="background:#ef6c00">🎯 เป้าหมายภารกิจ</div>${o ? `<p class="atlas-card-sub">${escapeHtml(o.quest)}</p><p>${escapeHtml(text)}</p>` : ''}`;
      btns.appendChild(waypointBtn({ x: h.x, z: h.z, label: text, kind: 'quest' }));
    }
  };

  let toastT = 0;
  const toastEl = el('div', 'atlas-toast hidden');
  view.appendChild(toastEl);
  const showToast = (t: string) => { toastEl.textContent = t; toastEl.classList.remove('hidden'); clearTimeout(toastT); toastT = window.setTimeout(() => toastEl.classList.add('hidden'), 3200); };

  // ---------------- วาดทุกเฟรม ----------------
  let fogVersion = -1, lastStatus = '';
  const draw = () => {
    const d = host.data();
    // หมอก
    const fog = d.fog ? host.fog() : null;
    const fv = fog ? (fog as HTMLCanvasElement & { _v?: number })._v ?? 0 : -2;
    if (fv !== fogVersion) {
      fogVersion = fv;
      if (fog) { fogCv.width = fog.width; fogCv.height = fog.height; fogCv.getContext('2d')!.drawImage(fog, 0, 0); fogCv.style.display = ''; }
      else fogCv.style.display = 'none';
    }
    // สถานะ
    const o = host.objective();
    const st = `${host.zoneName()}|${o?.text ?? ''}|${d.waypoint?.label ?? ''}|${d.fog}`;
    if (st !== lastStatus) {
      lastStatus = st;
      status.innerHTML = `<span>📍 ${escapeHtml(host.zoneName())}</span>${o ? `<span>🎯 ${escapeHtml(o.text)}</span>` : ''}${d.waypoint ? `<span class="wp">🧭 ${escapeHtml(d.waypoint.label)}</span>` : ''}`;
      clearBtn.classList.toggle('hidden', !d.waypoint);
      fogBtn.innerHTML = d.fog ? '🌫️ <span>หมอก: เปิด</span>' : '🌤️ <span>สำรวจอิสระ</span>';
      const qs = QUESTS.filter((q) => q.phase <= CURRENT_PHASE);
      const done = qs.filter((q) => host.questState(q.id) === 'completed').length;
      const avail = qs.filter((q) => ['available', 'active', 'ready'].includes(host.questState(q.id))).length;
      const lms = LANDMARKS.filter((l) => l.category !== 'junction');
      const found = lms.filter((l) => d.discovered.has(`lm:${l.id}`)).length;
      stats.innerHTML = `<span>✅ ภารกิจสำเร็จ ${done}/${qs.length}</span><span>❗ ทำได้ตอนนี้ ${avail}</span><span>✨ สถานที่ที่ค้นพบ ${found}/${lms.length}</span><span>🚩 Checkpoint ${d.visited.length}/${CHECKPOINTS.length}</span>`;
    }
    // overlay
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = vw(), H = vh();
    if (overlay.width !== Math.round(W * dpr) || overlay.height !== Math.round(H * dpr)) { overlay.width = Math.round(W * dpr); overlay.height = Math.round(H * dpr); }
    const c = overlay.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const iconScale = Math.max(0.85, Math.min(1.35, 0.7 + k * 0.4));
    drawDynamic(c, d, toScreen, { icon: iconScale, labels: k > fitK * 1.7, locks: true, highlight: hiKey(selected) });
    raf = requestAnimationFrame(draw);
  };
  draw();
  return m;
}
