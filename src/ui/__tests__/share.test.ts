import { describe, expect, it } from 'vitest';
import { gameUrl, shareCaption, socialLinks } from '../shareText';

describe('share text', () => {
  it('game link drops index.html, query and hash', () => {
    expect(gameUrl('https://a.github.io/game/index.html?finale#x')).toBe('https://a.github.io/game/');
    expect(gameUrl('https://a.github.io/game/')).toBe('https://a.github.io/game/');
  });
  it('social links carry the encoded game link', () => {
    const url = 'https://a.github.io/game/';
    for (const l of socialLinks(shareCaption(20, url), url)) {
      expect(new URL(l.href).protocol).toBe('https:');
      expect(l.href).toContain(encodeURIComponent(url));
    }
  });
});
