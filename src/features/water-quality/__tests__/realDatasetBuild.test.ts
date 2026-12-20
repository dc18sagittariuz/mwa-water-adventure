import { describe, expect, it } from 'vitest';
import { validateDataset } from '../WaterQualityValidator';
import { buildDataset, parseCsv, toIso } from '../../../../scripts/water-quality/build-real-dataset.mjs';
import stationsDoc from '../../../../scripts/water-quality/twq-stations.json';

const CSV = `"data_time","logged_at","code","name","Cl2","Turb","pH","Cond","Salt","Temp","levels"
"2026-12-19 08:00","2026-12-19 08:05","S001","x","0.40","0.5","7.2","400","0.2","30",""
"2026-12-20 08:00","2026-12-20 08:05","S001","x","0.42","0.58","7.15","410","0.2","30","Cl2:W"
"2026-12-20 07:00","2026-12-20 08:05","S001","x","0.30","0.50","7.10","405","0.2","30",""
"2026-12-20 08:00","2026-12-20 08:05","SP06","x","0.97","0.27","0","394.53","0.19","",""
"2026-12-20 08:00","2026-12-20 08:05","S002","x","0.5","","7.3","0","0.2","",""
"2026-12-20 08:00","2026-12-20 08:05","ZZZ9","unknown","1","1","7","1","","",""`;

describe('real dataset builder (sheet → schemaVersion 1)', () => {
  const ds = buildDataset(parseCsv(CSV), stationsDoc, new Date('2026-12-20T01:10:00Z'));
  const rep = validateDataset(ds, 'real');
  const st = (id: string) => rep.dataset!.stations.find((s) => s.stationId === id)!;

  it('passes the game validator with official coordinates for every station', () => {
    expect(rep.ok).toBe(true);
    expect(rep.dataset!.stations).toHaveLength(62);
    expect(rep.dataset!.stations.every((s) => s.latitude !== null && s.longitude !== null)).toBe(true);
    expect(rep.dataset!.dataAsOf).toBe('2026-12-20T08:00:00+07:00');
  });
  it('keeps the latest reading per station per day, values unchanged', () => {
    const s = st('S001');
    expect(s.samples.map((x) => x.sampledAt)).toEqual(['2026-12-20T08:00:00+07:00', '2026-12-19T08:00:00+07:00']);
    expect(s.samples[0].results.find((r) => r.parameterId === 'free_residual_chlorine')).toMatchObject({ value: 0.42, testStatus: 'completed' });
  });
  it('marks sensor faults invalid and skips empty values and unknown stations', () => {
    expect(st('SP06').samples[0].results.every((r) => r.testStatus === 'invalid')).toBe(true);
    const s2 = st('S002').samples[0].results;
    expect(s2.find((r) => r.parameterId === 'conductivity')?.testStatus).toBe('invalid');
    expect(s2.find((r) => r.parameterId === 'turbidity')).toBeUndefined();
    expect(rep.dataset!.stations.some((s) => s.stationId === 'ZZZ9')).toBe(false);
  });
  it('reads sheet times as Thai time', () => {
    expect(toIso('2026-12-09 08:30')).toBe('2026-12-09T08:30:00+07:00');
    expect(toIso('bad')).toBeNull();
  });
});

describe('MWA tap water criteria (11 Oct 2565) on real data', () => {
  it('assesses chlorine, turbidity and pH; leaves conductivity not assessed', async () => {
    const { assess, findCriteria } = await import('../WaterQualityCriteria');
    const r = (parameterId: string, value: number, unit: string) => ({ parameterId, value, unit, qualifier: null, testStatus: 'completed', criteriaId: null }) as never;
    const a = (pid: 'free_residual_chlorine' | 'turbidity' | 'ph' | 'conductivity', v: number, unit: string, type = 'tap_water') => assess(r(pid, v, unit), findCriteria('real', pid, type));
    expect(a('free_residual_chlorine', 0.42, 'mg/L')).toBe('within');
    expect(a('free_residual_chlorine', 0.1, 'mg/L')).toBe('outside');
    expect(a('free_residual_chlorine', 2.33, 'mg/L', 'treated_water')).toBe('outside');
    expect(a('turbidity', 1.0, 'NTU')).toBe('within');
    expect(a('turbidity', 1.2, 'NTU', 'distribution')).toBe('outside');
    expect(a('ph', 9.02, '')).toBe('outside');
    expect(a('ph', 7.2, '')).toBe('within');
    expect(a('conductivity', 400, 'µS/cm')).toBe('not_assessed');
    expect(findCriteria('real', 'ph', 'raw_water')).toBeNull();
  });
});
