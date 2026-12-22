import { describe, expect, it } from 'vitest';
import { GameState } from '../GameState';
import { Progression } from '../Progression';
import { Wardrobe } from '../Wardrobe';
import { QUESTS } from '../../config/quests';
import { WILD_SITES } from '../../world/config/wildAreas';
import { HIDDEN_DROPS } from '../../config/quests';
import { DROP_COINS } from '../../world/Collectibles';
import { SHOP_ITEMS, SHOP_SLOTS } from '../../config/shop';
import { newSaveData } from '../../save/SaveManager';

function boot(coins: number) {
  const state = new GameState();
  state.data.player.coins = coins;
  const prog = new Progression(state);
  return { state, prog, shop: new Wardrobe(state, prog) };
}

describe('ร้านแต่งตัว', () => {
  it('ซื้อแล้วหักเหรียญ สวมให้ทันที และคะแนนไม่ลด', () => {
    const { prog, shop } = boot(100);
    const score = prog.score();
    expect(shop.buy('helmet_white')).toBe(true);
    expect(prog.coins).toBe(70);
    expect(prog.coinsEarned).toBe(100);
    expect(prog.score()).toBe(score);
    expect(shop.outfit).toEqual({ helmet: 'helmet_white' });
  });

  it('เหรียญไม่พอหรือซื้อซ้ำ: ไม่หักเหรียญ', () => {
    const { prog, shop } = boot(60);
    expect(shop.buy('top_crown')).toBe(false);
    expect(prog.coins).toBe(60);
    expect(shop.buy('helmet_white')).toBe(true);
    expect(shop.buy('helmet_white')).toBe(false);
    expect(prog.coins).toBe(30);
  });

  it('ช่องละ 1 ชิ้น ถอดแล้วยังเป็นเจ้าของ และสวมของที่ไม่ได้ซื้อไม่ได้', () => {
    const { shop } = boot(100);
    shop.buy('helmet_white'); shop.buy('helmet_pink');
    expect(shop.outfit).toEqual({ helmet: 'helmet_pink' });
    shop.unequip('helmet');
    expect(shop.outfit).toEqual({});
    expect(shop.owns('helmet_pink')).toBe(true);
    shop.equip('top_crown');
    expect(shop.outfit).toEqual({});
  });

  it('เซฟเก่าที่ไม่มีข้อมูลร้านใช้ได้ และเซฟใหม่จำของที่ซื้อ', () => {
    const { state, shop } = boot(100);
    expect(newSaveData().wardrobe).toBeUndefined();
    expect(shop.outfit).toEqual({});
    shop.buy('aqua_bow');
    const again = new GameState();
    again.reset(JSON.parse(JSON.stringify(state.data)));
    expect(new Wardrobe(again, new Progression(again)).outfit).toEqual({ aquaHat: 'aqua_bow' });
  });

  it('เหรียญที่หาได้ทั้งเกมพอซื้อของได้ครบทุกชิ้น', () => {
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    const earnable = sum(QUESTS.map((q) => q.rewards.coins)) + sum(WILD_SITES.map((w) => w.reward.coins)) + HIDDEN_DROPS.length * DROP_COINS;
    expect(sum(SHOP_ITEMS.map((i) => i.price))).toBeLessThanOrEqual(earnable);
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length);
    for (const s of SHOP_SLOTS) expect(SHOP_ITEMS.some((i) => i.slot === s.id)).toBe(true);
  });
});
