import { describe, it, expect } from 'vitest';
import raw from '../../../public/certificate/certificate.json';
import { normalizeCertificate, DEFAULT_CERTIFICATE } from '../Certificate';

describe('certificate config', () => {
  it('public/certificate/certificate.json อ่านได้และครบทุกหัวข้อ', () => {
    const cfg = normalizeCertificate(raw);
    for (const k of Object.keys(DEFAULT_CERTIFICATE)) expect(raw, `ไม่มีหัวข้อ ${k}`).toHaveProperty(k);
    expect(cfg.approvers.length).toBeGreaterThan(0);
  });

  it('ค่าที่ขาดหรือผิดชนิดใช้ค่าเริ่มต้นแทน', () => {
    const cfg = normalizeCertificate({ title: 123, body: 'บรรทัดเดียว', approver: { name: 'นาย ก' }, background: { style: 'xx' }, colors: { primary: '#000' } });
    expect(cfg.title).toBe(DEFAULT_CERTIFICATE.title);
    expect(cfg.body).toEqual(['บรรทัดเดียว']);
    expect(cfg.approvers[0]).toMatchObject({ name: 'นาย ก', heading: 'ลายเซ็นผู้อนุมัติ', signature: '' });
    expect(cfg.background.style).toBe('waves');
    expect(cfg.colors.primary).toBe('#000');
    expect(cfg.colors.accent).toBe(DEFAULT_CERTIFICATE.colors.accent);
  });

  it('ผู้อนุมัติสูงสุด 3 คน', () => {
    const a = { name: 'x' };
    expect(normalizeCertificate({ approvers: [a, a, a, a] }).approvers).toHaveLength(3);
  });
});
