import { openModal } from './Modal';
import { button, el, escapeHtml } from './dom';
import { QUESTS, CURRENT_PHASE } from '../config/quests';
import { NPCS } from '../config/npcs';
import type { QuestManager } from '../quests/QuestManager';
import { t } from '../localization/i18n';
import { mainTitle, subTitle } from '../localization/runtime';

/** แผงภารกิจ: ภารกิจหลัก ภารกิจย่อย เป้าหมาย รางวัล คำใบ้ */
export function openQuestPanel(qm: QuestManager, onTrack: (id: string) => void, onFinale: () => void, onCertificate?: () => void, onPrize?: () => void) {
  const m = openModal(`📜 ${t('quest.title')}`, { wide: true });
  const tabs = el('div', 'tabs');
  const list = el('div', 'qlist');
  const { done, total } = qm.totals();
  const goal = el('div', 'qgoal');
  goal.innerHTML = done === total
    ? `<span>🏆 ครบทั้ง <b>${total}</b> ภารกิจแล้ว!</span>`
    : `<span>สำเร็จแล้ว <b>${done}/${total}</b> ภารกิจ ครบเมื่อไหร่จะได้ดูฉากจบพิเศษและภาพอวดเพื่อน</span><i><b style="width:${(done / total) * 100}%"></b></i>`;
  // จบภารกิจหลักครบแล้ว: เปิดใบประกาศ Water Guardian ได้ทุกเมื่อ (เช่น ออกจากเกมแล้วกลับมาบันทึก PDF ใหม่)
  if (qm.allMainDone() && onCertificate) {
    if (done !== total) goal.innerHTML += '<span>🏆 ได้รับใบประกาศ Water Guardian แล้ว</span>';
    goal.appendChild(button('🏆 ใบประกาศ', 'small white', () => { m.close(); onCertificate(); }));
  }
  if (done === total) goal.appendChild(button('📸 ภาพอวดเพื่อน', 'small green', () => { m.close(); onFinale(); }));
  if (done === total && onPrize) goal.appendChild(button('🎁 ลุ้นรางวัล', 'small orange', () => { m.close(); onPrize(); }));
  m.body.append(goal, tabs, list);
  let tab: 'main' | 'side' = 'main';
  const render = () => {
    tabs.innerHTML = '';
    for (const [id, label] of [['main', t('quest.main')], ['side', t('quest.side')]] as const) {
      const b = el('button', `tab${tab === id ? ' active' : ''}`, label);
      b.addEventListener('click', () => { tab = id; render(); });
      tabs.appendChild(b);
    }
    list.innerHTML = '';
    const tracked = qm.tracked();
    for (const q of QUESTS.filter((x) => x.kind === tab)) {
      const r = qm.rt(q.id);
      const future = q.phase > CURRENT_PHASE || !q.objectives.length;
      const stLabel = future ? `${t('quest.comingPhase')} ${q.phase}` : r.state === 'completed' ? `✅ ${t('quest.done')}` : r.state === 'active' ? `▶ ${t('quest.active')}` : r.state === 'ready' ? '🎉 พร้อมส่ง' : r.state === 'available' ? `❗ ${t('quest.available')}` : `🔒 ${t('quest.locked')}`;
      const cls = future || r.state === 'locked' ? 'locked' : r.state === 'completed' ? 'done' : r.state === 'available' ? 'available' : 'active';
      const item = el('div', `qitem ${tracked?.id === q.id ? 'active' : ''} ${cls === 'locked' ? 'locked' : cls === 'done' ? 'done' : ''}`);
      const num = q.kind === 'main' ? `Quest ${String(q.number).padStart(2, '0')}: ` : '';
      let html = `<h3><span>${num}${escapeHtml(mainTitle(q))}${subTitle(q) ? ` <small style="font-weight:400">— ${escapeHtml(subTitle(q))}</small>` : ''}</span><span class="tag ${cls}">${stLabel}</span></h3><p>${escapeHtml(q.summary)}</p>`;
      if (!future && (r.state === 'active' || r.state === 'ready')) {
        html += '<ul>' + q.objectives.map((o) => {
          const done = qm.objectiveDone(q, o) || (o.type === 'return' && false);
          const cur = qm.objectiveProgress(q, o);
          return `<li>${done ? '✅' : '⬜'} ${escapeHtml(o.text)}${(o.count ?? 1) > 1 ? ` (${cur}/${o.count})` : ''}</li>`;
        }).join('') + '</ul>';
        const cur = qm.currentObjective(q);
        if (cur) html += `<p>💡 <b>คำใบ้:</b> ${escapeHtml(cur.hint)}</p>`;
      }
      if (!future && r.state === 'available' && q.giver) {
        const g = NPCS.find((n) => n.id === q.giver);
        html += `<p>👉 ไปคุยกับ <b>${escapeHtml(g?.name ?? '')}</b> (${escapeHtml(g?.role ?? '')}) เพื่อรับภารกิจ</p>`;
      }
      html += `<p>🎁 ${t('quest.rewards')}: +${q.rewards.xp} XP • 💧 ${q.rewards.coins}${q.rewards.unlockZone ? ` • 🔓 ปลดล็อก Zone ${q.rewards.unlockZone}` : ''}</p>`;
      item.innerHTML = html;
      if (!future && (r.state === 'active' || r.state === 'ready') && tracked?.id !== q.id && q.kind === 'main') {
        const b = el('button', 'btn small', '📌 ติดตามภารกิจนี้');
        b.addEventListener('click', () => { onTrack(q.id); render(); });
        item.appendChild(b);
      }
      list.appendChild(item);
    }
  };
  render();
}
