import { describe, expect, it } from 'vitest';
import { fitSize, limitLoads } from '../liteTextures';

describe('ลดหน่วยความจำ texture บนมือถือ', () => {
  it('ย่อเฉพาะภาพที่ใหญ่เกิน และคงสัดส่วน', () => {
    expect(fitSize(2048, 2048, 1024)).toEqual([1024, 1024]);
    expect(fitSize(2048, 1024, 512)).toEqual([512, 256]);
    expect(fitSize(256, 256, 1024)).toEqual([256, 256]);
    expect(fitSize(4096, 1, 256)).toEqual([256, 1]);
  });

  it('โหลดพร้อมกันไม่เกิน 3 ไฟล์ และทำต่อได้แม้บางไฟล์ล้มเหลว', async () => {
    let now = 0, peak = 0;
    const job = (i: number) => limitLoads(async () => {
      peak = Math.max(peak, ++now);
      await new Promise((r) => setTimeout(r, 2));
      now--;
      if (i % 4 === 0) throw new Error('x');
      return i;
    });
    const res = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => job(i)));
    expect(peak).toBe(3);
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(9);
    await expect(job(1)).resolves.toBe(1);
  });
});
