import { openModal } from './Modal';
import { button, el, escapeHtml } from './dom';
import { ITEMS } from '../config/items';
import { ACHIEVEMENTS } from '../config/achievements';
import type { Inventory } from '../inventory/Inventory';
import type { Progression } from '../core/Progression';
import { badgeArt, itemArt } from './gameArt';
import { t } from '../localization/i18n';

/** กระเป๋า + เหรียญรางวัล */
export function openInventoryPanel(inv: Inventory, prog: Progression, onUse: (id: string) => void, onShop: () => void) {
  const m = openModal(`🎒 ${t('inv.title')}`, { wide: true });
  const tabs = el('div', 'tabs');
  const content = el('div');
  m.body.append(tabs, content);
  let tab: 'items' | 'badges' = 'items';
  let sel: string | null = null;
  const render = () => {
    tabs.innerHTML = '';
    for (const [id, label] of [['items', t('inv.title')], ['badges', `🏅 ${t('inv.badges')}`]] as const) {
      const b = el('button', `tab${tab === id ? ' active' : ''}`, label);
      b.addEventListener('click', () => { tab = id; render(); });
      tabs.appendChild(b);
    }
    content.innerHTML = '';
    if (tab === 'items') {
      if (!inv.items.length) { content.textContent = t('inv.empty'); return; }
      const grid = el('div', 'inv-grid');
      for (const it of inv.items) {
        const def = ITEMS[it.id];
        if (!def) continue;
        const c = el('div', `inv-item${sel === it.id ? ' sel' : ''}`, `<div class="ic">${itemArt(def.id, def.icon)}</div><div class="nm">${escapeHtml(def.name)}</div><div>x${it.count}</div>`);
        c.addEventListener('click', () => { sel = it.id; render(); });
        grid.appendChild(c);
      }
      content.appendChild(grid);
      const def = sel ? ITEMS[sel] : null;
      if (def && inv.has(def.id)) {
        const det = el('div', 'inv-detail', `<b>${def.icon} ${escapeHtml(def.name)}</b><br>${escapeHtml(def.description)}`);
        if (def.usable) {
          const b = el('button', 'btn small', `✋ ${t('inv.use')} (F)`);
          b.style.marginTop = '6px';
          b.addEventListener('click', () => { m.close(); onUse(def.id); });
          det.appendChild(el('br'));
          det.appendChild(b);
        }
        content.appendChild(det);
      }
      content.appendChild(el('p', '', `💧 Water Drop Coins: <b>${prog.coins}</b> • หยดน้ำลับ: <b>${inv.count('water_drop')}/5</b>`));
      content.appendChild(button('👕 ร้านแต่งตัว', 'small', () => { m.close(); onShop(); }));
    } else {
      const grid = el('div', 'badges');
      for (const a of ACHIEVEMENTS) {
        const got = prog.hasAchievement(a.id);
        grid.appendChild(el('div', `badge${got ? ' got' : ''}`, `<div class="ic">${badgeArt(a.id, a.icon)}</div><b>${escapeHtml(a.name)}</b><div>${escapeHtml(a.description)}</div>`));
      }
      content.appendChild(grid);
    }
  };
  render();
}
