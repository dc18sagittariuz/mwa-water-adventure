import { el, escapeHtml } from '../../ui/dom';
import { openModal, type ModalHandle } from '../../ui/Modal';
import { BOARD_CONFIG, WQ_CONFIG } from './WaterQualityConfig';
import { assetUrl } from '../../assets/GLBAssets';
import { ASSESSMENT_UI } from './WaterQualityCriteria';
import { dayKey, fmtDate, fmtResult, unitOf, viewStation, type StationView } from './WaterQualityFormat';
import { WaterQualityMap, geoLayerFrom, onVillageArt, type GeoLayer } from './WaterQualityMap';
import { GENERAL_TOPICS, PARAMETERS, paramDef } from './WaterQualityParameters';
import type { WaterQualityService } from './WaterQualityService';
import type { DataMode, DatasetState, ParameterId } from './WaterQualityTypes';
import './water-quality.css';

/**
 * หน้าดูแผนที่คุณภาพน้ำแบบเต็มจอ (เปิดจากบอร์ด Zone F ด้วยปุ่ม E หรือแตะ)
 * แท็บ: ① ข้อมูลจำลองในเกม ② ข้อมูลคุณภาพน้ำจริง (สองชุดไม่ปนกัน)
 * เดสก์ท็อป: แผนที่ซ้าย แผงข้อมูลขวา / มือถือ: แผนที่เต็มกว้าง รายละเอียดเป็น Bottom Sheet
 */
export const LEARN_TOPICS: { id: string; title: string; body: () => string }[] = [
  { id: 'sampling', title: `📍 ${GENERAL_TOPICS.sampling.title}`, body: () => `<p>${GENERAL_TOPICS.sampling.body}</p>` },
  { id: 'turbidity', title: '💧 ความขุ่น', body: () => paramHtml('turbidity') },
  { id: 'ph', title: '⚗️ pH', body: () => paramHtml('ph') },
  { id: 'chlorine', title: '🧪 คลอรีนอิสระ', body: () => paramHtml('free_residual_chlorine') },
  { id: 'micro', title: '🦠 การตรวจทางจุลชีววิทยา', body: () => paramHtml('total_coliform') + paramHtml('e_coli', false) },
  { id: 'clear', title: `🔍 ${GENERAL_TOPICS.clear.title}`, body: () => `<p>${GENERAL_TOPICS.clear.body}</p><p>${GENERAL_TOPICS.multi.body}</p>` },
];
function paramHtml(id: ParameterId, title = true) {
  const p = paramDef(id)!;
  return `${title ? `<h5>${escapeHtml(p.explainTitle)}</h5>` : ''}${p.explain.map((x) => `<p>${escapeHtml(x)}</p>`).join('')}`;
}

export interface MapUIOptions {
  service: WaterQualityService;
  learned: () => string[];
  onLearn?: (topicId: string) => void;
  /** ภารกิจกำลังให้ผู้เล่นอ่านความรู้บนป้าย */
  questLearning?: () => boolean;
  openPassport?: () => void;
  onClose?: () => void;
}

let layersCache: Promise<GeoLayer[]> | null = null;
/** โหลดชั้น GeoJSON ที่ผู้ดูแลระบบกำหนด (ข้อมูลจริงเท่านั้น โหลดเมื่อเปิดแท็บข้อมูลจริง) */
function loadLayers(): Promise<GeoLayer[]> {
  if (layersCache) return layersCache;
  const list: [string | null, string, GeoLayer['kind']][] = [
    [WQ_CONFIG.SERVICE_AREA_URL, 'พื้นที่ให้บริการ', 'service_area'], [WQ_CONFIG.DISTRICTS_URL, 'เขต/อำเภอ', 'boundary'],
  ];
  layersCache = Promise.all(list.filter(([u]) => u && /^https:\/\//.test(u)).map(async ([u, n, k]) => {
    try { const r = await fetch(u!, { credentials: 'omit' }); return r.ok ? geoLayerFrom(n, k, await r.json()) : null; } catch { return null; }
  })).then((a) => a.filter((x): x is GeoLayer => !!x));
  return layersCache;
}

export function openWaterQualityMapUI(o: MapUIOptions): ModalHandle {
  if (document.pointerLockElement) document.exitPointerLock();
  const cleanups: (() => void)[] = [];
  const m = openModal('🗺️ แผนที่คุณภาพน้ำ', { wide: true, onClose: () => { cleanups.forEach((f) => f()); o.onClose?.(); } });
  m.root.classList.add('wq-modal');
  m.foot.remove();
  const head = m.root.querySelector('.modal-head') as HTMLDivElement;
  const tabs = el('div', 'wq-tabs');
  tabs.setAttribute('role', 'tablist');
  const tabBtn = (mode: DataMode, label: string) => {
    const b = el('button', 'wq-tab', label);
    b.setAttribute('role', 'tab'); b.dataset.mode = mode;
    b.addEventListener('click', () => switchMode(mode));
    return b;
  };
  const tSim = tabBtn('simulation', '🎮 ข้อมูลจำลองในเกม');
  const tReal = tabBtn('real', '🏛️ ข้อมูลคุณภาพน้ำจริง');
  tabs.append(tSim, tReal);
  head.querySelector('h2')!.after(tabs);
  if (o.openPassport) {
    const pb = el('button', 'wq-headbtn', '📗 <span>Water Passport</span>');
    pb.title = 'เปิด Water Passport';
    pb.addEventListener('click', () => o.openPassport!());
    tabs.after(pb);
  }

  /* ---------- โครงหน้า ---------- */
  const wrap = el('div', 'wq-wrap');
  const tools = el('div', 'wq-tools');
  const selParam = el('select', 'wq-select'); selParam.setAttribute('aria-label', 'เลือกพารามิเตอร์');
  const selDate = el('select', 'wq-select'); selDate.setAttribute('aria-label', 'กรองตามวันที่เก็บตัวอย่าง');
  const selDist = el('select', 'wq-select'); selDist.setAttribute('aria-label', 'กรองตามเขตหรืออำเภอ');
  const search = el('input', 'wq-search'); search.type = 'search'; search.placeholder = '🔎 ค้นหาจุดตรวจ'; search.setAttribute('aria-label', 'ค้นหาจุดตรวจ');
  const dl = el('datalist'); dl.id = `wq-dl-${Math.random().toString(36).slice(2, 7)}`; search.setAttribute('list', dl.id);
  const refresh = el('button', 'atlas-btn wq-refresh', '⟳ <span>รีเฟรช</span>'); refresh.title = 'ดึงข้อมูลใหม่';
  tools.append(selParam, selDate, selDist, search, dl, refresh);

  const mapPane = el('div', 'wq-map');
  const canvas = el('canvas', 'wq-canvas');
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'แผนที่จุดตรวจคุณภาพน้ำ');
  const msg = el('div', 'wq-msg hidden');
  const zoom = el('div', 'atlas-zoom wq-zoom');
  const zbtn = (t: string, a: string, f: () => void) => { const b = el('button', 'atlas-btn', t); b.setAttribute('aria-label', a); b.title = a; b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); return b; };
  const legend = el('div', 'wq-legend');
  legend.innerHTML = `<button class="wq-legend-btn" aria-expanded="true">สัญลักษณ์ ▾</button><div class="wq-legend-body">${(['within', 'outside', 'pending', 'not_assessed', 'no_data'] as const).map((k) => `<div><i style="background:${ASSESSMENT_UI[k].color}">${ASSESSMENT_UI[k].icon}</i>${ASSESSMENT_UI[k].label}</div>`).join('')}<div><i class="cl">n</i>กลุ่มจุดตรวจ (แตะเพื่อซูม)</div></div>`;
  // จอเล็ก: เริ่มแบบพับไว้ ไม่ให้บังแผนที่
  if (window.matchMedia('(max-width: 760px), (max-height: 520px)').matches) { legend.classList.add('collapsed'); legend.querySelector('button')!.setAttribute('aria-expanded', 'false'); }
  legend.querySelector('button')!.addEventListener('click', (e) => { e.stopPropagation(); const c = legend.classList.toggle('collapsed'); (e.currentTarget as HTMLElement).setAttribute('aria-expanded', String(!c)); });
  // เครดิตแผนที่ฐาน (เงื่อนไขของ OpenStreetMap: ต้องเห็นได้ชัดเมื่อแสดงแผนที่)
  const attrib = el('div', 'wq-attrib', '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors');
  attrib.addEventListener('pointerdown', (e) => e.stopPropagation());
  mapPane.append(canvas, msg, zoom, legend, attrib);

  const panel = el('aside', 'wq-panel');
  const grip = el('button', 'wq-grip', '<span></span>รายละเอียด');
  grip.setAttribute('aria-label', 'ย่อหรือขยายแผงรายละเอียด');
  grip.addEventListener('click', () => { panel.classList.toggle('collapsed'); requestAnimationFrame(layout); });
  const status = el('div', 'wq-status');
  const detail = el('div', 'wq-detail');
  const learn = el('div', 'wq-learn');
  panel.append(grip, status, detail, learn);
  wrap.append(tools, el('div', 'wq-main'));
  (wrap.lastChild as HTMLElement).append(mapPane, panel);
  m.body.appendChild(wrap);
  if (window.innerWidth < 760) panel.classList.add('collapsed');

  /* ---------- สถานะ ---------- */
  const map = new WaterQualityMap(canvas, { cluster: true, basemap: true });
  let tileRaf = 0;
  map.onBasemap = () => { if (!tileRaf) tileRaf = requestAnimationFrame(() => { tileRaf = 0; map.draw(); }); };
  cleanups.push(() => { map.onBasemap = null; cancelAnimationFrame(tileRaf); });
  let mode: DataMode = 'simulation';
  let pid: ParameterId = 'free_residual_chlorine';
  let day: string | 'latest' = 'latest';
  let district = 'all';
  let fitted = false;

  const st = () => o.service.state(mode);
  zoom.append(zbtn('+', 'ซูมเข้า', () => { map.zoomAt(1.4, map.w / 2, map.h / 2); map.draw(); }), zbtn('−', 'ซูมออก', () => { map.zoomAt(1 / 1.4, map.w / 2, map.h / 2); map.draw(); }), zbtn('⤢', 'รีเซ็ตมุมมอง', () => { map.fit(); map.draw(); }));

  function layout() {
    const r = mapPane.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    map.resize(r.width, r.height, Math.min(2, window.devicePixelRatio || 1));
    if (!fitted) { map.fit(); fitted = true; }
    map.draw();
  }
  const ro = new ResizeObserver(() => layout());
  ro.observe(mapPane);
  cleanups.push(() => ro.disconnect());
  cleanups.push(onVillageArt(() => map.draw()));

  function availableParams(s: DatasetState): ParameterId[] {
    const have = new Set<string>();
    for (const x of s.dataset?.stations ?? []) for (const sm of x.samples) for (const r of sm.results) have.add(r.parameterId);
    // โหมดจำลอง: แสดงพารามิเตอร์ที่บ้านในภารกิจจะมีผลด้วย แม้ยังไม่ได้ตรวจ / โหมดจริง: เฉพาะที่มีในข้อมูล
    const list = PARAMETERS.filter((p) => have.has(p.id) || (mode === 'simulation' && ['turbidity', 'ph', 'free_residual_chlorine', 'tds', 'conductivity', 'total_coliform'].includes(p.id)));
    return list.map((p) => p.id);
  }

  function fillSelects() {
    const s = st();
    const ps = availableParams(s);
    if (!ps.includes(pid)) pid = ps[0] ?? 'free_residual_chlorine';
    selParam.innerHTML = ps.length ? ps.map((id) => { const p = paramDef(id)!; return `<option value="${id}"${id === pid ? ' selected' : ''}>${p.icon} ${escapeHtml(p.nameTh)}${p.units[0] ? ` (${escapeHtml(p.units[0])})` : ''}</option>`; }).join('') : '<option>— ไม่มีพารามิเตอร์ —</option>';
    selParam.disabled = !ps.length;
    const days = new Set<string>();
    const dists = new Set<string>();
    for (const x of s.dataset?.stations ?? []) { if (x.district) dists.add(x.district); for (const sm of x.samples) { const d = dayKey(sm.sampledAt); if (d) days.add(d); } }
    if (day !== 'latest' && !days.has(day)) day = 'latest';
    selDate.innerHTML = `<option value="latest">📅 ผลล่าสุดของแต่ละจุด</option>${[...days].sort().reverse().map((d) => `<option value="${d}"${d === day ? ' selected' : ''}>📅 เก็บตัวอย่าง ${fmtDate(d)}</option>`).join('')}`;
    selDate.disabled = !days.size;
    if (district !== 'all' && !dists.has(district)) district = 'all';
    selDist.innerHTML = `<option value="all">🏘️ ทุกเขต/อำเภอ</option>${[...dists].sort().map((d) => `<option value="${escapeHtml(d)}"${d === district ? ' selected' : ''}>${escapeHtml(d)}</option>`).join('')}`;
    selDist.disabled = dists.size < 2;
    dl.innerHTML = (s.dataset?.stations ?? []).map((x) => `<option value="${escapeHtml(x.stationName)}"></option>`).join('');
    refresh.classList.toggle('hidden', mode !== 'real' || !o.service.realEnabled);
  }

  function apply() {
    const s = st();
    const q = search.value.trim().toLowerCase();
    map.setData(s.dataset, mode, pid, day, (v) => (district === 'all' || v.station.district === district) && (!q || v.station.stationName.toLowerCase().includes(q) || (v.station.district ?? '').toLowerCase().includes(q)));
    layout();
    renderStatus(); renderDetail();
    const empty = s.status === 'disabled' || s.status === 'unavailable' || s.status === 'loading' || !map.stations.length;
    msg.classList.toggle('hidden', !empty);
    msg.innerHTML = s.status === 'loading' ? '⏳ กำลังโหลดข้อมูล…'
      : s.status === 'disabled' || s.status === 'unavailable' ? `<b>${escapeHtml(s.message ?? '')}</b>${s.status === 'unavailable' ? '<br><button class="atlas-btn" data-retry>⟳ ลองอีกครั้ง</button>' : ''}`
        : 'ไม่พบจุดตรวจที่ตรงกับตัวกรอง';
    msg.querySelector('[data-retry]')?.addEventListener('click', () => void reload(true));
  }

  function renderStatus() {
    const s = st();
    const ds = s.dataset;
    const badge = mode === 'simulation' ? '<span class="wq-badge sim">ข้อมูลจำลองเพื่อการศึกษา</span>' : s.status === 'stale' ? '<span class="wq-badge stale">ข้อมูลจริง (ชุดเก่า)</span>' : s.status === 'ok' ? '<span class="wq-badge real">ข้อมูลจริงที่เผยแพร่</span>' : '<span class="wq-badge off">ไม่มีข้อมูลจริง</span>';
    const rows: string[] = [];
    if (ds) {
      rows.push(`<div><b>แหล่งข้อมูล:</b> ${escapeHtml(ds.source)}</div>`);
      if (mode === 'real') {
        rows.push(`<div><b>ข้อมูล ณ:</b> ${fmtDate(ds.dataAsOf, true)} • <b>เผยแพร่:</b> ${fmtDate(ds.publishedAt, true)}</div>`);
        rows.push(`<div><b>ดึงข้อมูลล่าสุด:</b> ${s.fetchedAt ? fmtDate(new Date(s.fetchedAt).toISOString(), true) : '—'} <small>(ข้อมูลผลตรวจเผยแพร่เป็นรอบ ไม่ใช่เวลาจริง)</small></div>`);
      } else rows.push('<div><small>ค่าทั้งหมดในแท็บนี้เป็นค่าจำลองในเกม ไม่ใช่ผลตรวจจริงของการประปา และไม่ถูกส่งออกไปที่ใด</small></div>');
    }
    if (s.message && ds) rows.push(`<div class="wq-warn">⚠️ ${escapeHtml(s.message)}</div>`);
    const official = WQ_CONFIG.OFFICIAL_INFO_URL ? `<a class="wq-official" href="${escapeHtml(WQ_CONFIG.OFFICIAL_INFO_URL)}" target="_blank" rel="noopener noreferrer">🔗 ข้อมูลเพิ่มเติมจากเว็บไซต์ กปน.</a>` : '';
    // แท็บข้อมูลจริงที่ยังไม่เปิดใช้: แสดงภาพหน้าจอจากเว็บไซต์ กปน. พร้อมระบุชัดว่าไม่ใช่ข้อมูลปัจจุบัน
    const D = BOARD_CONFIG.display;
    const snap = mode === 'real' && !ds && D.image ? `<figure class="wq-snap"><img src="${escapeHtml(assetUrl(D.image))}" alt="${escapeHtml(D.imageTag)}" loading="lazy"><figcaption><b>${escapeHtml(D.imageTag)}</b> • ${escapeHtml(D.imageNote)} (ไม่ทราบวันที่ของข้อมูลในภาพ) ดูค่าล่าสุดได้ที่เว็บไซต์โดยตรง<br><small>${escapeHtml(D.imageCredit)}</small></figcaption></figure>` : '';
    status.innerHTML = `${badge}${rows.join('')}${snap}${official}`;
  }

  function stationHtml(v: StationView) {
    const p = paramDef(pid)!;
    const ui = ASSESSMENT_UI[v.assessment];
    const x = v.station;
    const loc = [x.district, x.province].filter(Boolean).map((t) => escapeHtml(t!)).join(' • ') || (mode === 'simulation' ? 'ในเกม (Zone F)' : '—');
    const val = `${escapeHtml(fmtResult(v.result))}${v.result?.testStatus === 'completed' && v.result.value !== null ? ` ${escapeHtml(unitOf(v.result, pid))}` : ''}`;
    const all = v.sample ? v.sample.results.map((r) => {
      const sv = viewStation({ ...x, samples: [v.sample!] }, mode, r.parameterId, 'latest');
      const u = ASSESSMENT_UI[sv.assessment];
      return `<tr><th>${escapeHtml(paramDef(r.parameterId)!.nameTh)}</th><td>${escapeHtml(fmtResult(r))}${r.testStatus === 'completed' && r.value !== null ? ` <small>${escapeHtml(unitOf(r, r.parameterId))}</small>` : ''}</td><td><span class="wq-chip" style="--c:${u.color}">${u.icon} ${u.cls === 'within' ? 'ในเกณฑ์' : u.cls === 'outside' ? 'นอกเกณฑ์' : u.cls === 'pending' ? 'รอผล' : u.cls === 'na' ? 'ไม่ประเมิน' : 'ไม่มีข้อมูล'}</span></td></tr>`;
    }).join('') : '';
    return `<h4>${escapeHtml(x.stationName)}</h4>
      <div class="wq-kv"><span>เขต/อำเภอ • จังหวัด</span><b>${loc}</b></div>
      <div class="wq-kv"><span>พารามิเตอร์</span><b>${p.icon} ${escapeHtml(p.nameTh)}</b></div>
      <div class="wq-kv big"><span>ผลตรวจ</span><b>${val}</b></div>
      <div class="wq-kv"><span>สถานะ</span><b class="wq-chip" style="--c:${ui.color}">${ui.icon} ${escapeHtml(ui.label)}</b></div>
      <div class="wq-kv"><span>เกณฑ์ที่ใช้อ้างอิง</span><b>${v.criteria ? `${escapeHtml(v.criteria.label)}<br><small>${escapeHtml(v.criteria.reference)}${v.criteria.criteriaVersion ? ` • ${escapeHtml(v.criteria.criteriaVersion)}` : ''}</small>` : 'ไม่มีเกณฑ์ที่ยืนยัน (ไม่ประเมินผล)'}</b></div>
      <div class="wq-kv"><span>รหัสตัวอย่าง</span><b>${escapeHtml(v.sample?.sampleId ?? '—')}</b></div>
      <div class="wq-kv"><span>วันที่เก็บตัวอย่าง</span><b>${fmtDate(v.sample?.sampledAt, true)}</b></div>
      ${v.sample?.analyzedAt ? `<div class="wq-kv"><span>วันที่ตรวจวิเคราะห์</span><b>${fmtDate(v.sample.analyzedAt, true)}</b></div>` : ''}
      ${mode === 'real' ? `<div class="wq-kv"><span>วันที่เผยแพร่</span><b>${fmtDate(st().dataset?.publishedAt, true)}</b></div>` : ''}
      <div class="wq-kv"><span>แหล่งที่มา</span><b>${escapeHtml(st().dataset?.source ?? '—')}</b></div>
      ${all ? `<table class="wq-table"><caption>ทุกพารามิเตอร์ของตัวอย่างนี้</caption>${all}</table>` : '<p class="wq-note">จุดนี้ยังไม่มีผลตรวจในชุดข้อมูล</p>'}
      <p class="wq-note">ผลประเมินเป็นรายพารามิเตอร์ ผลดีของบางพารามิเตอร์ยังสรุปไม่ได้ว่าน้ำปลอดภัยสำหรับดื่มทุกด้าน</p>`;
  }

  function renderDetail() {
    const sel = map.stations.find((v) => v.station.stationId === map.selected);
    const p = paramDef(pid)!;
    const explain = `<div class="wq-explain"><h5>${escapeHtml(p.explainTitle)}</h5>${p.explain.map((x) => `<p>${escapeHtml(x)}</p>`).join('')}<small>คำอธิบายเพื่อการเรียนรู้ แยกจากผลตรวจ</small></div>`;
    detail.innerHTML = sel ? stationHtml(sel) + explain : `<p class="wq-hint">แตะหยดน้ำบนแผนที่เพื่อดูรายละเอียดของจุดตรวจ</p>${explain}`;
  }

  function renderLearn() {
    const done = new Set(o.learned());
    const quest = o.questLearning?.() ?? false;
    learn.innerHTML = `<h4>📘 ความรู้บนป้ายแผนที่ <small>${LEARN_TOPICS.filter((t) => done.has(t.id)).length}/${LEARN_TOPICS.length}</small></h4>${quest ? '<p class="wq-quest">🎯 ภารกิจ: อ่านหัวข้อให้ครบทุกหัวข้อ</p>' : ''}`;
    for (const t of LEARN_TOPICS) {
      const d = el('details', `wq-topic${done.has(t.id) ? ' read' : ''}`);
      d.innerHTML = `<summary>${done.has(t.id) ? '✅' : '⬜'} ${escapeHtml(t.title)}</summary><div>${t.body()}</div>`;
      d.addEventListener('toggle', () => {
        if (!d.open || done.has(t.id)) return;
        done.add(t.id);
        o.onLearn?.(t.id);
        d.classList.add('read');
        d.querySelector('summary')!.innerHTML = `✅ ${escapeHtml(t.title)}`;
        learn.querySelector('h4 small')!.textContent = `${LEARN_TOPICS.filter((x) => done.has(x.id)).length}/${LEARN_TOPICS.length}`;
      });
      learn.appendChild(d);
    }
  }

  async function reload(force = false) {
    if (mode === 'real') { const ls = await loadLayers(); map.setLayers(ls); }
    const p = o.service.load(mode, force);
    apply();
    await p;
    fitted = false;
    fillSelects(); apply();
  }

  function switchMode(next: DataMode) {
    mode = next;
    map.selected = null;
    tSim.classList.toggle('on', mode === 'simulation'); tReal.classList.toggle('on', mode === 'real');
    tSim.setAttribute('aria-selected', String(mode === 'simulation')); tReal.setAttribute('aria-selected', String(mode === 'real'));
    m.root.classList.toggle('real', mode === 'real');
    fitted = false;
    fillSelects(); void reload();
  }

  const off = o.service.onChange((s) => { if (s.mode === mode) { fillSelects(); apply(); } });
  cleanups.push(() => { off(); });
  selParam.addEventListener('change', () => { pid = selParam.value as ParameterId; apply(); });
  selDate.addEventListener('change', () => { day = selDate.value; apply(); });
  selDist.addEventListener('change', () => { district = selDist.value; fitted = false; apply(); });
  search.addEventListener('input', () => {
    apply();
    const exact = map.stations.find((v) => v.station.stationName === search.value);
    if (exact) { map.selected = exact.station.stationId; map.focus(exact.station.stationId); map.draw(); renderDetail(); panel.classList.remove('collapsed'); }
  });
  refresh.addEventListener('click', () => void reload(true));

  /* ---------- ซูม / เลื่อน / แตะ ---------- */
  const pts = new Map<number, { x: number; y: number }>();
  let pinch0 = 0, moved = 0, lastTap = 0;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  canvas.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const r = canvas.getBoundingClientRect();
    if (pts.size >= 2) {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) map.zoomAt(d / pinch0, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      pinch0 = d; moved = 99; map.draw(); return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    moved += Math.abs(dx) + Math.abs(dy);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (moved > 4) { map.pan(dx, dy); map.draw(); canvas.classList.add('dragging'); }
  });
  const end = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    pinch0 = 0; canvas.classList.remove('dragging');
    if (moved > 6 || pts.size) return;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const now = performance.now();
    const c = map.hit(x, y);
    if (c && c.items.length > 1) { map.zoomAt(2, c.x, c.y); map.draw(); return; }
    if (c) { map.selected = c.items[0].v.station.stationId; map.draw(); renderDetail(); panel.classList.remove('collapsed'); requestAnimationFrame(layout); return; }
    if (now - lastTap < 320) { map.zoomAt(2, x, y); map.draw(); lastTap = 0; } else lastTap = now;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch0 = 0; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); map.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); map.draw(); }, { passive: false });
  const stopGesture = (e: Event) => e.preventDefault();
  canvas.addEventListener('gesturestart', stopGesture);
  canvas.addEventListener('gesturechange', stopGesture);
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
    const s = 60;
    switch (e.key) {
      case '+': case '=': map.zoomAt(1.25, map.w / 2, map.h / 2); break;
      case '-': map.zoomAt(0.8, map.w / 2, map.h / 2); break;
      case '0': map.fit(); break;
      case 'ArrowLeft': map.pan(s, 0); break;
      case 'ArrowRight': map.pan(-s, 0); break;
      case 'ArrowUp': map.pan(0, s); break;
      case 'ArrowDown': map.pan(0, -s); break;
      default: return;
    }
    e.preventDefault(); map.draw();
  };
  window.addEventListener('keydown', onKey);
  cleanups.push(() => window.removeEventListener('keydown', onKey));

  renderLearn();
  switchMode('simulation');
  // ฟอนต์ไทยโหลดเสร็จทีหลัง → วาดป้ายชื่อใหม่
  document.fonts?.ready.then(() => map.draw()).catch(() => undefined);
  return m;
}
