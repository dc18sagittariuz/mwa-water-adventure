import * as THREE from 'three';
import { bus } from '../../core/EventBus';
import type { GameState } from '../../core/GameState';
import { el, escapeHtml, button } from '../../ui/dom';
import { openModal } from '../../ui/Modal';
import { terrainHeight } from '../../world/Terrain';
import { createTextSprite } from '../../world/Props';
import { placeModels } from '../../world/MeshyModels';
import type { ZoneContext } from '../../zones/ZoneContext';
import { buildWaterQualityBoard } from './WaterQualityBoard';
import { ASSESSMENT_UI, assess, findCriteria } from './WaterQualityCriteria';
import { fmtDate, fmtResult } from './WaterQualityFormat';
import { LEARN_TOPICS, openWaterQualityMapUI } from './WaterQualityMapUI';
import { paramDef } from './WaterQualityParameters';
import { openWaterPassport } from './WaterQualityPassport';
import {
  FIELD_PARAMS, LAB_ROOMS, QUEST_ID, SCENARIO, emptyWQSave, labSamples, microStatus, resultsFor, sampleIdFor,
  type LabRoomId, type SampleRecord, type ScenarioLocation, type WaterQualitySave,
} from './WaterQualityScenario';
import { waterQualityService } from './WaterQualityService';

/**
 * ภารกิจ "นักสำรวจคุณภาพน้ำชุมชน" ในฉาก: บอร์ด (Zone F) ก๊อก 3 บ้าน (Zone F) และการส่งตรวจที่ห้องปฏิบัติการ (Zone D)
 * ความคืบหน้าของภารกิจใช้ Quest Engine เดิมผ่านเหตุการณ์ 'interact' ส่วนรายละเอียดตัวอย่างเก็บใน SaveData.waterQuality
 * ทุกขั้นป้องกันการทำซ้ำเพื่อรับความคืบหน้า (ตรวจจากบันทึกในเซฟ ไม่ใช่จากตัวนับ)
 */

/** ส่วนข้อมูลภารกิจในเซฟ (สร้างเมื่อใช้ครั้งแรก เซฟเก่าไม่มีฟิลด์นี้ก็โหลดได้ตามเดิม) */
export function wqSave(state: GameState): WaterQualitySave {
  const d = state.data as typeof state.data & { waterQuality?: WaterQualitySave };
  if (!d.waterQuality) d.waterQuality = emptyWQSave();
  d.waterQuality.samples ??= {};
  d.waterQuality.learned ??= [];
  return d.waterQuality;
}
const recOf = (s: WaterQualitySave, loc: ScenarioLocation): SampleRecord | undefined => s.samples[loc.locationId];
const service = (state: GameState) => waterQualityService(() => (state.data as { waterQuality?: WaterQualitySave }).waterQuality);
const save = (reason: string) => bus.emit('save', { reason });

type Ctx = ZoneContext;
const active = (ctx: Ctx) => ctx.quests.isActive(QUEST_ID);
const done = (ctx: Ctx, obj: string) => ctx.quests.isObjectiveDone(QUEST_ID, obj);

/** เปิดแผนที่เต็มจอ (ใช้ทั้งจากบอร์ดและจาก Water Passport) */
export function openMap(ctx: Ctx) {
  const s = wqSave(ctx.state);
  return openWaterQualityMapUI({
    service: service(ctx.state),
    learned: () => s.learned,
    questLearning: () => active(ctx) && !done(ctx, 'board'),
    onLearn: (id) => {
      if (!s.learned.includes(id)) s.learned.push(id);
      if (LEARN_TOPICS.every((t) => s.learned.includes(t.id)) && active(ctx) && !done(ctx, 'board')) {
        bus.emit('interact', { tag: 'wq_board_learn', id: 'board' });
        ctx.ui.aqua('อ่านครบแล้ว! ต่อไปไปเก็บตัวอย่างน้ำจากก๊อก 3 บ้านกันเลย ดูจุดบนแผนที่นะ');
      } else save('wq_learn');
    },
    openPassport: () => openWaterPassport(ctx.state),
  });
}

/* ================================ Zone F ================================ */
export function installWaterQualityZoneF(ctx: Ctx) {
  const svc = service(ctx.state);
  const s = wqSave(ctx.state);
  const board = buildWaterQualityBoard(ctx, svc, () => {
    if (active(ctx) && done(ctx, 'lab') && !done(ctx, 'map')) { openMapUpdate(ctx, () => board.redraw()); return; }
    openMap(ctx);
  });

  bus.on('quest:completed', (e) => { if (e.quest === QUEST_ID && !s.completedAt) { s.completedAt = new Date().toISOString(); save('wq_done'); } });
  // Aqua นำทางหลังรับภารกิจ
  bus.on('quest:accepted', (e) => {
    if (e.quest !== QUEST_ID) return;
    setTimeout(() => ctx.ui.aqua('การตรวจสอบคุณภาพน้ำไม่ได้ดูจากความใสเพียงอย่างเดียวนะ เราต้องเก็บตัวอย่างและตรวจวิเคราะห์ตามพารามิเตอร์ต่าง ๆ ด้วย!'), 60);
  });

  /* ---------- ก๊อกเก็บตัวอย่าง 3 บ้าน ---------- */
  const bottleMat = new THREE.MeshStandardMaterial({ color: '#e1f5fe', transparent: true, opacity: 0.7, roughness: 0.1 });
  const streamMat = new THREE.MeshStandardMaterial({ color: '#81d4fa', transparent: true, opacity: 0.8, roughness: 0.05 });
  for (const loc of SCENARIO.locations) {
    const { x, z } = loc.tap;
    const y = terrainHeight(x, z);
    // บ้านป้าสมศรีใช้ก๊อกเดิมหน้าบ้าน บ้านอื่นวางก๊อกเก็บตัวอย่างใหม่ (ไม่ทับของเดิม)
    if (loc.locationId !== 'home_somsri') {
      // เสาก๊อกหิน (โมเดล Meshy) ถ้าโหลดไม่ได้ใช้เสาและก๊อกแบบเดิม
      const tapG = new THREE.Group();
      tapG.name = `wq_tap_${loc.locationId}`;
      ctx.scene.add(tapG);
      void placeModels(tapG, 'stone_tap', [{ x, y: y + 0.02, z, s: 0.47 }]).then((m) => {
        if (m) return;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.28), new THREE.MeshStandardMaterial({ color: '#bcaaa4', roughness: 0.8 }));
        post.position.set(x, y + 0.45, z); post.castShadow = true; post.receiveShadow = true;
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 10), new THREE.MeshStandardMaterial({ color: '#cfd8dc', metalness: 0.6, roughness: 0.3 }));
        spout.rotation.x = Math.PI / 2; spout.position.set(x, y + 0.8, z + 0.25);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), new THREE.MeshStandardMaterial({ color: '#1e88e5' }));
        knob.position.set(x, y + 0.97, z + 0.12);
        tapG.add(post, spout, knob);
      });
      ctx.col.addBox(x - 0.25, -1, z - 0.2, x + 0.25, y + 1, z + 0.2);
      const label = createTextSprite(`ก๊อก${loc.name}`, { color: '#ffffff', bg: '#1565c0', size: 34, scale: 0.55 });
      label.position.set(x, y + 1.45, z);
      ctx.scene.add(label);
    }
    // ขวดเก็บตัวอย่าง + สายน้ำ (แสดงตอนเก็บ)
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 12), bottleMat);
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.4, 6), streamMat);
    bottle.visible = stream.visible = false;
    ctx.scene.add(bottle, stream);
    const pos = new THREE.Vector3(x, y, z + 1.1);
    ctx.inter.add({
      id: `wq_tap_${loc.locationId}`, tag: 'wq_house_sample', pos, radius: 1.8, priority: 2,
      enabled: () => {
        if (!active(ctx) || !done(ctx, 'board')) return false;
        const r = recOf(s, loc);
        return !r || r.status === 'collected';
      },
      label: () => (recOf(s, loc) ? `ตรวจภาคสนาม (Water Scanner): ${loc.name}` : `เก็บตัวอย่างน้ำ: ${loc.name}`),
      onInteract: () => {
        if (!active(ctx) || !done(ctx, 'board')) return;
        const r = recOf(s, loc);
        if (!r) collect(loc, bottle, stream);
        else if (r.status === 'collected') fieldTest(ctx, loc, r);
      },
    });
  }

  let busy = false;
  function collect(loc: ScenarioLocation, bottle: THREE.Mesh, stream: THREE.Mesh) {
    if (busy || recOf(s, loc)) return;
    if (!ctx.inv.has('sample_bottle')) {
      ctx.ui.toast('🧪 ไม่มีขวดเก็บตัวอย่างในกระเป๋า หยิบขวดสำรองจากกล่องอุปกรณ์ชุมชนข้างก๊อก 1 ขวด', 'warn');
      ctx.inv.add('sample_bottle', 1);
    }
    busy = true;
    ctx.ui.anim?.('inspect');
    const { x, z } = loc.tap;
    const y = terrainHeight(x, z);
    const spoutZ = loc.locationId === 'home_somsri' ? z - 0.1 : z + 0.38;
    bottle.position.set(x, y + 0.42, spoutZ); stream.position.set(x, y + 0.66, spoutZ);
    bottle.visible = stream.visible = true;
    const label = `🧪 กำลังเก็บตัวอย่างน้ำ: ${loc.name}`;
    ctx.ui.progress?.(label, 0);
    let t = 0;
    const anim = (dt: number) => {
      t += dt;
      ctx.ui.progress?.(label, t / 2.2);
      stream.scale.x = stream.scale.z = 1 + Math.sin(t * 30) * 0.15;
      if (t > 1.6) {
        stream.visible = false;
        if (t > 2.2) {
          bottle.visible = false;
          const i = ctx.animators.indexOf(anim); if (i >= 0) ctx.animators.splice(i, 1);
          ctx.ui.progress?.(null);
          finishCollect(loc);
        }
      }
    };
    ctx.animators.push(anim);
  }
  function finishCollect(loc: ScenarioLocation) {
    busy = false;
    if (recOf(s, loc)) return; // ป้องกันเก็บซ้ำ
    ctx.inv.remove('sample_bottle', 1);
    const rec: SampleRecord = {
      sampleId: sampleIdFor(loc), locationId: loc.locationId, collectedAt: new Date().toISOString(),
      sampleType: SCENARIO.sampleType, status: 'collected',
    };
    s.samples[loc.locationId] = rec;
    bus.emit('interact', { tag: 'wq_house_sample', id: loc.locationId });
    const n = Object.keys(s.samples).length;
    ctx.ui.toast(`🧪 เก็บตัวอย่างน้ำ ${n}/3`, 'success');
    ctx.ui.info(`🏷️ ฉลากตัวอย่าง: ${loc.name}`, `
      <table class="wq-table">
        <tr><th>Sample ID</th><td><b>${escapeHtml(rec.sampleId)}</b></td></tr>
        <tr><th>Location ID</th><td>${escapeHtml(loc.locationId)}</td></tr>
        <tr><th>เวลาเก็บตัวอย่าง</th><td>${fmtDate(rec.collectedAt, true)}</td></tr>
        <tr><th>ประเภทตัวอย่าง</th><td>น้ำประปาจากก๊อก (tap water)</td></tr>
        <tr><th>สถานะ</th><td>เก็บแล้ว ✔ รอตรวจภาคสนาม</td></tr>
      </table>
      <h4>ขั้นตอนเก็บตัวอย่างที่ถูกต้อง</h4>
      <ol><li>ปล่อยน้ำทิ้งสักครู่ ให้ได้น้ำจากท่อจริง ไม่ใช่น้ำที่ค้างในก๊อก</li><li>เปิดฝาขวดโดยไม่แตะด้านในฝาและปากขวด</li><li>เติมน้ำตามระดับ ปิดฝา แล้วติดฉลากทันที</li><li>เก็บขวดในที่เย็นและส่งตรวจโดยเร็ว</li></ol>
      <p>ต่อไป: กด E ที่ก๊อกเดิมอีกครั้งเพื่อ <b>ตรวจภาคสนาม</b> ด้วย Water Scanner</p>
      <p class="sim-tag">ภารกิจนี้ใช้ข้อมูลจำลองเพื่อการเรียนรู้</p>`);
  }
}

/** ตรวจภาคสนามด้วย Water Scanner (เครื่องมือสมมติ) ค่าคงที่จากไฟล์ scenario */
function fieldTest(ctx: Ctx, loc: ScenarioLocation, rec: SampleRecord) {
  if (document.pointerLockElement) document.exitPointerLock();
  const m = openModal(`📟 ตรวจภาคสนาม: ${loc.name} (${rec.sampleId})`, { wide: true });
  m.body.innerHTML = `<p><b>Water Scanner</b> เป็น <b>เครื่องมือสมมติเพื่อการศึกษา</b> ในความจริงต้องใช้เครื่องมือแยกตามพารามิเตอร์ (เช่น เครื่องวัดความขุ่น pH meter ชุดวัดคลอรีน เครื่องวัดการนำไฟฟ้า) ไม่มีเครื่องเดียวที่ตรวจทุกค่าพร้อมกันได้</p>`;
  const grid = el('div', 'wq-field');
  const got = new Set<string>();
  const finish = button('✔ บันทึกผลภาคสนาม', 'green', () => {
    if (rec.status !== 'collected') { m.close(); return; }
    rec.fieldTestedAt = new Date().toISOString();
    rec.status = 'field_tested';
    bus.emit('interact', { tag: 'wq_field_test', id: loc.locationId });
    const n = Object.values(wqSave(ctx.state).samples).filter((r) => r.fieldTestedAt).length;
    ctx.ui.toast(`📟 ตรวจภาคสนาม ${n}/3`, 'success');
    m.close();
    if (n >= 3) ctx.ui.aqua('ตรวจภาคสนามครบแล้ว! การตรวจเชื้อโรคต้องใช้ห้องปฏิบัติการ ไปส่งตัวอย่างให้คุณต้นที่ Zone D กัน');
  });
  finish.disabled = true;
  for (const pid of FIELD_PARAMS) {
    const p = paramDef(pid)!;
    const cell = el('div', 'cell', `<small>${p.icon} ${escapeHtml(p.nameTh)}</small><b>---</b><small>${escapeHtml(p.units[0] || 'ไม่มีหน่วย')}</small>`);
    const go = button('วัด', 'small', () => {
      go.disabled = true;
      const v = loc.results[pid];
      const out = cell.querySelector('b')!;
      let t = 0;
      const iv = setInterval(() => {
        t = Math.min(1, t + 0.25);
        out.textContent = t < 1 ? '…' : String(v);
        if (t >= 1) {
          clearInterval(iv);
          got.add(pid);
          if (got.size === FIELD_PARAMS.length) finish.disabled = false;
        }
      }, 120);
    });
    cell.appendChild(go);
    grid.appendChild(cell);
  }
  m.body.appendChild(grid);
  m.body.insertAdjacentHTML('beforeend', '<p class="sim-tag">ค่าจำลองที่กำหนดไว้ล่วงหน้าในฉากภารกิจ (ไม่สุ่ม) ผลเท่าเดิมทุกครั้ง</p>');
  m.foot.appendChild(finish);
}

/** ขั้นที่ 6: บันทึกผลลงแผนที่จำลอง (เฉพาะชุดข้อมูลจำลอง ไม่แตะข้อมูลจริง) */
function openMapUpdate(ctx: Ctx, redraw: () => void) {
  if (document.pointerLockElement) document.exitPointerLock();
  const s = wqSave(ctx.state);
  const m = openModal('🗺️ อัปเดตผลลงแผนที่คุณภาพน้ำจำลอง', { wide: true });
  m.body.innerHTML = `<p>ผลตรวจของตัวอย่างทั้ง 3 จุดพร้อมแล้ว ตรวจทานก่อนบันทึกลง <b>แผนที่ข้อมูลจำลองในเกม</b> (ไม่ส่งไปที่ระบบข้อมูลจริง)</p>${resultsTableHtml(s)}`;
  const ok = button('💾 บันทึกลงแผนที่จำลอง', 'green', () => {
    if (!s.mapUpdatedAt) {
      s.mapUpdatedAt = new Date().toISOString();
      bus.emit('interact', { tag: 'wq_map_update', id: 'board' });
      void service(ctx.state).load('simulation').then(redraw);
      ctx.ui.aqua('แผนที่อัปเดตแล้ว! เปิดป้ายแล้วดูแท็บข้อมูลจำลองในเกม จะเห็นหยดน้ำของแต่ละบ้าน แล้วกลับไปรายงานป้าสมศรีกันนะ');
    }
    m.close();
  });
  m.foot.append(button('ปิด', 'white', () => m.close()), ok);
}

/** ตารางผลตรวจ 3 จุด (ใช้ใน Passport และหน้าอัปเดตแผนที่) */
export function resultsTableHtml(s: WaterQualitySave) {
  const params = [...LAB_ROOMS.physical, ...LAB_ROOMS.chemical, ...LAB_ROOMS.micro];
  const head = `<tr><th>พารามิเตอร์</th>${SCENARIO.locations.map((l) => `<th>${escapeHtml(l.name)}<br><small>${escapeHtml(s.samples[l.locationId]?.sampleId ?? l.code)}</small></th>`).join('')}<th>เกณฑ์ กปน.</th></tr>`;
  const rows = params.map((pid) => {
    const p = paramDef(pid)!;
    const c = findCriteria('simulation', pid, SCENARIO.sampleType);
    return `<tr><th>${escapeHtml(p.nameTh)} <small>${escapeHtml(p.units[0])}</small></th>${SCENARIO.locations.map((l) => {
      const r = resultsFor(l, s.samples[l.locationId]).find((x) => x.parameterId === pid);
      const a = ASSESSMENT_UI[assess(r, c)];
      return `<td><b>${escapeHtml(fmtResult(r))}</b> <span class="wq-chip" style="--c:${a.color}">${a.icon}</span></td>`;
    }).join('')}<td><small>${escapeHtml(c?.label ?? '—')}</small></td></tr>`;
  }).join('');
  const micro = `<tr><th>สถานะจุลชีววิทยา</th>${SCENARIO.locations.map((l) => {
    const st = microStatus(s.samples[l.locationId], l);
    return `<td>${{ not_tested: 'ยังไม่ได้ตรวจ', pending: '⏳ รอผล', detected: '⚠️ พบ', not_detected: '✔ ไม่พบ' }[st]}</td>`;
  }).join('')}<td></td></tr>`;
  return `<div style="overflow-x:auto"><table class="wq-table">${head}${rows}${micro}</table></div>
    <p class="sim-tag">ค่าผลตรวจเป็นข้อมูลจำลองเพื่อการเรียนรู้ • เกณฑ์ตามเกณฑ์กำหนดคุณภาพน้ำประปา กปน. (11 ต.ค. 2565) • ผลประเมินเป็นรายพารามิเตอร์ ไม่สรุปความปลอดภัยของน้ำจากบางค่า</p>`;
}

/* ================================ Zone D ================================ */
export function installWaterQualityZoneD(ctx: Ctx) {
  const s = wqSave(ctx.state);
  const all = () => SCENARIO.locations.map((l) => s.samples[l.locationId]).filter((r): r is SampleRecord => !!r);
  ctx.inter.add({
    id: 'wq_lab_deliver', tag: 'wq_lab_deliver', pos: new THREE.Vector3(292.6, 0, 16.5), radius: 2.2, priority: 3,
    enabled: () => active(ctx) && done(ctx, 'field') && !done(ctx, 'deliver'),
    label: () => 'ส่งตัวอย่างน้ำชุมชนให้คุณต้น',
    onInteract: () => {
      if (!active(ctx) || !done(ctx, 'field') || done(ctx, 'deliver')) return;
      const now = new Date().toISOString();
      for (const r of all()) { if (r.status === 'field_tested') { r.status = 'delivered'; r.deliveredAt = now; } }
      bus.emit('interact', { tag: 'wq_lab_deliver', id: 'ton' });
      ctx.ui.info('🧑‍🔬 คุณต้นรับตัวอย่างแล้ว', `
        <p>"ขอบคุณนะ ตัวอย่าง F1–F3 มีฉลากครบ เวลาเก็บชัดเจน ใช้ได้เลย"</p>
        <p>"ผลภาคสนามช่วยคัดกรองเบื้องต้น แต่ต้องยืนยันในห้องปฏิบัติการ ตรวจให้ครบทั้ง <b>ห้องกายภาพ</b> (ความขุ่น สี) <b>ห้องเคมี</b> (pH การนำไฟฟ้า TDS คลอรีนอิสระ) และ <b>ห้องจุลชีววิทยา</b> (Total coliform, E. coli)"</p>
        <p>"การตรวจเชื้อต้องกรองตัวอย่าง วางบนอาหารเลี้ยงเชื้อ และ <b>บ่มประมาณหนึ่งวัน</b> ระหว่างนี้ผลจะเป็น <b>รอผล (Pending)</b> ในเกมเราจะ <b>ย่นเวลาเพื่อการศึกษา</b> แต่ของจริงต้องรอนะ"</p>
        <p class="sim-tag">ข้อมูลจำลองเพื่อการเรียนรู้</p>`);
    },
  });
}

/** ห้องปฏิบัติการ Zone D เรียกก่อนแสดงข้อมูลห้องปกติ: คืน true ถ้าภารกิจนี้ใช้ห้องนั้น */
export function wqLabRoom(ctx: Ctx, room: LabRoomId): boolean {
  if (!active(ctx) || !done(ctx, 'deliver') || done(ctx, 'lab')) return false;
  const s = wqSave(ctx.state);
  const recs = SCENARIO.locations.map((l) => s.samples[l.locationId]).filter((r): r is SampleRecord => !!r);
  if (recs.every((r) => r.lab?.[room])) { ctx.ui.toast('ห้องนี้ตรวจตัวอย่างชุมชนครบแล้ว ไปห้องที่ยังไม่ได้ตรวจนะ', 'info'); return true; }
  if (!ctx.ui.lab) return false;
  ctx.ui.lab(room, labSamples(), 'บันทึกผลตัวอย่างชุมชนแล้ว', () => {
    const t = new Date().toISOString();
    let changed = false;
    for (const r of recs) { if (!r.lab?.[room]) { r.lab = { ...(r.lab ?? {}), [room]: t }; changed = true; } if (r.lab.physical && r.lab.chemical && r.lab.micro) r.status = 'lab_done'; }
    if (changed) bus.emit('interact', { tag: 'wq_lab_room', id: room });
    if (room === 'micro') ctx.ui.aqua('ในเกมเราย่นเวลาบ่มเชื้อ 24 ชั่วโมงให้เหลือไม่กี่วินาที ของจริงต้องรอผลประมาณหนึ่งวันนะ');
    if (done(ctx, 'lab')) ctx.ui.aqua('ตรวจครบทุกห้องแล้ว! กลับไปที่ป้ายแผนที่กลางลานชุมชน Zone F เพื่ออัปเดตผลกัน');
  });
  return true;
}
export function wqLabLabel(ctx: Ctx, room: LabRoomId): string | null {
  if (!active(ctx) || !done(ctx, 'deliver') || done(ctx, 'lab')) return null;
  const recs = Object.values(wqSave(ctx.state).samples);
  if (recs.length && recs.every((r) => r.lab?.[room])) return null;
  return `ตรวจตัวอย่างชุมชน F1–F3 (${room === 'physical' ? 'กายภาพ' : room === 'chemical' ? 'เคมี' : 'จุลชีววิทยา'})`;
}

/** บัตรความรู้ (รางวัล) */
export function knowledgeCardHtml() {
  return `<p>🃏 <b>Community Water Quality Knowledge Card</b></p>
    <ul>
      <li>📍 เก็บตัวอย่างตลอดเส้นทางน้ำ ตั้งแต่แหล่งน้ำดิบจนถึงก๊อกบ้าน</li>
      <li>💧 ความขุ่น • ⚗️ pH • 🧪 คลอรีนอิสระ • ⚡ การนำไฟฟ้า • 🧂 TDS • 🦠 โคลิฟอร์ม/E. coli แต่ละค่าบอกเรื่องต่างกัน</li>
      <li>🔍 น้ำใสไม่ได้แปลว่าปลอดภัยเสมอไป ต้องตรวจวิเคราะห์หลายพารามิเตอร์</li>
      <li>⏳ การตรวจเชื้อต้องเพาะและบ่มเชื้อประมาณหนึ่งวัน ผลจึงไม่ออกทันที</li>
      <li>📣 ผลไม่อยู่ในเกณฑ์: แจ้งเจ้าหน้าที่ → ตรวจหาสาเหตุ → เก็บตัวอย่างซ้ำอย่างถูกวิธี</li>
    </ul><p class="sim-tag">สรุปเพื่อการเรียนรู้ในเกม</p>`;
}
