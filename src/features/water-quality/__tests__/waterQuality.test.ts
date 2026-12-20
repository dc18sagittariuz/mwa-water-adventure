import { describe, expect, it } from 'vitest';
import { validateDataset, sanitizeText } from '../WaterQualityValidator';
import { assess, findCriteria, isValidCriteria, registerCriteria, criteriaFor, type ParameterCriteria } from '../WaterQualityCriteria';
import { WaterQualityCache, type KeyValueStore } from '../WaterQualityCache';
import { WaterQualityService, REAL_DISABLED_MSG, REAL_UNAVAILABLE_MSG } from '../WaterQualityService';
import { ApiProvider } from '../providers/ApiProvider';
import { StaticJsonProvider, isAllowedUrl } from '../providers/StaticJsonProvider';
import { SCENARIO, resultsFor, microStatus, sampleIdFor, type SampleRecord } from '../WaterQualityScenario';
import { WQ_CONFIG, type WaterQualityRuntimeConfig } from '../WaterQualityConfig';
import type { WaterQualityProvider, WaterQualityResult } from '../WaterQualityTypes';
import simJson from '../data/water-quality-simulation.json';
import scenarioJson from '../data/community-explorer-scenario.json';

const realDataset = (over: Record<string, unknown> = {}) => ({
  schemaVersion: 1, dataMode: 'real', source: 'Test agency', publishedAt: '2027-01-01T00:00:00+07:00', dataAsOf: null, criteriaVersion: null,
  stations: [{ stationId: 'S1', stationName: 'Station 1', province: null, district: 'D1', latitude: 13.7, longitude: 100.5,
    samples: [{ sampleId: 'X1', sampledAt: '2026-12-01T08:00:00+07:00', results: [
      { parameterId: 'free_residual_chlorine', value: 0.5, unit: 'mg/L', qualifier: null, testStatus: 'completed', criteriaId: null },
    ] }] }],
  ...over,
});
const memStore = (): KeyValueStore & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };
const cfg = (o: Partial<WaterQualityRuntimeConfig> = {}): WaterQualityRuntimeConfig => ({ ...WQ_CONFIG, REAL_DATA_ENABLED: true, WATER_QUALITY_DATA_URL: 'https://example.test/wq.json', ...o });
const provider = (fn: () => Promise<unknown>): WaterQualityProvider => ({ id: 'fake', mode: 'real', load: fn });
const res = (o: Partial<WaterQualityResult>): WaterQualityResult => ({ parameterId: 'turbidity', value: null, unit: 'NTU', qualifier: null, testStatus: 'completed', criteriaId: null, ...o });

describe('validator', () => {
  it('accepts a valid real dataset and keeps values exactly', () => {
    const r = validateDataset(realDataset(), 'real');
    expect(r.ok).toBe(true);
    expect(r.dataset!.stations[0].samples[0].results[0].value).toBe(0.5);
  });
  it('rejects wrong schemaVersion, wrong mode and missing publishedAt for real data', () => {
    expect(validateDataset(realDataset({ schemaVersion: 2 }), 'real').ok).toBe(false);
    expect(validateDataset(realDataset(), 'simulation').ok).toBe(false);
    expect(validateDataset(realDataset({ publishedAt: null }), 'real').ok).toBe(false);
    expect(validateDataset({ ...simJson }, 'real').ok).toBe(false);
  });
  it('marks wrong units, negative values and bad pH as invalid', () => {
    const d = realDataset();
    d.stations[0].samples[0].results = [
      { parameterId: 'free_residual_chlorine', value: 0.5, unit: 'ppm', qualifier: null, testStatus: 'completed', criteriaId: null },
      { parameterId: 'turbidity', value: -1, unit: 'NTU', qualifier: null, testStatus: 'completed', criteriaId: null },
      { parameterId: 'ph', value: 15, unit: '', qualifier: null, testStatus: 'completed', criteriaId: null },
    ];
    const out = validateDataset(d, 'real').dataset!.stations[0].samples[0].results;
    expect(out.map((x) => x.testStatus)).toEqual(['invalid', 'invalid', 'invalid']);
  });
  it('strips game coordinates from real data, drops duplicates, sanitises text', () => {
    const d = realDataset();
    const st = { ...d.stations[0], stationName: '<img src=x onerror=alert(1)>Plant\u0007 A', game: { zone: 'F', x: 1, z: 2 } };
    d.stations = [st, { ...st }];
    const out = validateDataset(d, 'real').dataset!;
    expect(out.stations).toHaveLength(1);
    expect(out.stations[0].game ?? null).toBeNull();
    expect(out.stations[0].stationName).toBe('Plant A');
    expect(sanitizeText('<script>x</script>ok')).toBe('xok');
  });
  it('the bundled simulation dataset is valid', () => {
    const r = validateDataset(simJson, 'simulation');
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
  });
});

describe('criteria', () => {
  const max: ParameterCriteria = { criteriaId: 'T', parameterId: 'turbidity', sampleTypes: ['tap_water'], treatmentStage: null, rule: { kind: 'max', max: 1 }, unit: 'NTU', label: '', reference: 'ref', criteriaVersion: 'v1', effectiveDate: null, verified: true, appliesTo: ['real'] };
  it('assesses max, range, min and detection rules per parameter', () => {
    expect(assess(res({ value: 0.5 }), max)).toBe('within');
    expect(assess(res({ value: 1.5 }), max)).toBe('outside');
    expect(assess(res({ value: 0.1, qualifier: '<LOD' }), max)).toBe('within');
    expect(assess(res({ value: 5, qualifier: '<' }), max)).toBe('not_assessed');
    expect(assess(res({ value: 7.2, unit: '', parameterId: 'ph' }), { ...max, parameterId: 'ph', unit: '', rule: { kind: 'range', min: 6.5, max: 8.5 } })).toBe('within');
    expect(assess(res({ value: 0.1, unit: 'mg/L' }), { ...max, unit: 'mg/L', rule: { kind: 'min', min: 0.2 } })).toBe('outside');
    expect(assess(res({ qualifier: 'not_detected', unit: 'CFU/100 mL' }), { ...max, unit: 'CFU/100 mL', rule: { kind: 'not_detected' } })).toBe('within');
    expect(assess(res({ qualifier: 'detected', unit: 'CFU/100 mL' }), { ...max, unit: 'CFU/100 mL', rule: { kind: 'not_detected' } })).toBe('outside');
  });
  it('never assesses missing, pending, unit mismatch or missing criteria as within', () => {
    expect(assess(res({ testStatus: 'not_tested' }), max)).toBe('no_data');
    expect(assess(res({ testStatus: 'pending' }), max)).toBe('pending');
    expect(assess(res({ value: 0.5, unit: 'FTU' }), max)).toBe('not_assessed');
    expect(assess(res({ value: 0.5 }), null)).toBe('not_assessed');
  });
  it('real criteria load from data/real-criteria.json and only verified, complete entries are accepted', () => {
    expect(findCriteria('real', 'turbidity', 'tap_water')?.criteriaId).toBe('MWA_1110_65_TURBIDITY');
    expect(findCriteria('real', 'turbidity', 'raw_water')).toBeNull();
    expect(isValidCriteria({ ...max, reference: '' })).toBe(false);
    expect(registerCriteria([{ ...max, criteriaId: 'U', verified: false }, { ...max, criteriaId: 'S', appliesTo: ['simulation'] }])).toBe(0);
    expect(registerCriteria([max, max])).toBe(1);
    expect(findCriteria('real', 'turbidity', 'tap_water', 'T')?.criteriaId).toBe('T');
    expect(criteriaFor('simulation').every((c) => !c.verified && c.appliesTo.includes('simulation'))).toBe(true);
  });
});

describe('cache', () => {
  it('stores only real datasets and expires by TTL', () => {
    let now = 1_000_000;
    const c = new WaterQualityCache(memStore(), () => now);
    const ds = validateDataset(realDataset(), 'real').dataset!;
    const e = c.set('k', ds);
    expect(c.isFresh(e, 30)).toBe(true);
    now += 31 * 60_000;
    expect(c.isFresh(c.get('k')!, 30)).toBe(false);
    const sim = validateDataset(simJson, 'simulation').dataset!;
    expect(() => c.set('s', sim)).toThrow();
  });
});

describe('service: simulation and real stay separate', () => {
  it('real mode disabled by default shows the disabled message, not simulation data', async () => {
    const s = new WaterQualityService(() => undefined, { ...WQ_CONFIG, REAL_DATA_ENABLED: false }, new WaterQualityCache(memStore()));
    const st = await s.load('real');
    expect(st.status).toBe('disabled');
    expect(st.dataset).toBeNull();
    expect(st.message).toBe(REAL_DISABLED_MSG);
    expect(WQ_CONFIG.REAL_DATA_ENABLED).toBe(false);
  });
  it('fetch failure without cache is unavailable; with cache it is stale; never simulation', async () => {
    let fail = true;
    const p = provider(async () => { if (fail) throw new Error('offline'); return realDataset(); });
    const cache = new WaterQualityCache(memStore());
    const s = new WaterQualityService(() => undefined, cfg(), cache, p);
    const a = await s.load('real');
    expect(a.status).toBe('unavailable');
    expect(a.message).toBe(REAL_UNAVAILABLE_MSG);
    expect(a.dataset).toBeNull();
    fail = false;
    expect((await s.load('real', true)).status).toBe('ok');
    fail = true;
    const c = await s.load('real', true);
    expect(c.status).toBe('stale');
    expect(c.dataset!.dataMode).toBe('real');
    expect((await s.load('simulation')).dataset!.dataMode).toBe('simulation');
  });
  it('a simulation file served as real data is rejected', async () => {
    const s = new WaterQualityService(() => undefined, cfg(), new WaterQualityCache(memStore()), provider(async () => simJson));
    expect((await s.load('real')).status).toBe('unavailable');
  });
});

describe('providers', () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  it('only allows HTTPS or same-origin URLs', () => {
    expect(isAllowedUrl('https://a.test/x.json')).toBe(true);
    expect(isAllowedUrl('assets/data/x.json')).toBe(true);
    expect(isAllowedUrl('http://a.test/x.json')).toBe(false);
    expect(isAllowedUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedUrl('//evil.test/x')).toBe(false);
    expect(() => new ApiProvider('http://a.test')).toThrow();
    expect(() => new StaticJsonProvider('http://a.test/x.json', 'real')).toThrow();
  });
  it('retries 5xx with bounded backoff, then succeeds', async () => {
    const delays: number[] = [];
    let n = 0;
    const api = new ApiProvider('https://a.test/wq', { fetcher: (async () => (++n < 3 ? new Response('', { status: 503 }) : ok(realDataset()))) as typeof fetch, sleep: async (ms) => { delays.push(ms); } });
    const out = await api.load() as { stations: unknown[] };
    expect(out.stations).toHaveLength(1);
    expect(n).toBe(3);
    expect(delays.every((d) => d <= 8000)).toBe(true);
  });
  it('does not retry 4xx and gives up after max retries', async () => {
    let n = 0;
    const api = new ApiProvider('https://a.test/wq', { fetcher: (async () => { n++; return new Response('', { status: 404 }); }) as typeof fetch, sleep: async () => {} });
    await expect(api.load()).rejects.toThrow();
    expect(n).toBe(1);
    let m = 0;
    const api2 = new ApiProvider('https://a.test/wq', { maxRetries: 2, fetcher: (async () => { m++; throw new TypeError('network'); }) as typeof fetch, sleep: async () => {} });
    await expect(api2.load()).rejects.toThrow();
    expect(m).toBe(3);
  });
  it('times out a hanging request', async () => {
    const hang = ((_u: string, init?: RequestInit) => new Promise<Response>((_r, rej) => init?.signal?.addEventListener('abort', () => rej(new Error('aborted'))))) as typeof fetch;
    const api = new ApiProvider('https://a.test/wq', { timeoutMs: 20, maxRetries: 0, fetcher: hang, sleep: async () => {} });
    await expect(api.load()).rejects.toThrow();
  });
  it('follows nextPage pagination and merges stations', async () => {
    const d = realDataset();
    const st2 = { ...d.stations[0], stationId: 'S2' };
    const api = new ApiProvider('https://a.test/wq', { fetcher: (async (u: string) => (String(u).includes('page=2') ? ok({ stations: [st2], nextPage: null }) : ok({ ...d, nextPage: 'https://a.test/wq?page=2' }))) as typeof fetch, sleep: async () => {} });
    const out = await api.load() as Record<string, unknown>;
    expect((out.stations as unknown[]).length).toBe(2);
    expect('nextPage' in out).toBe(false);
    expect(validateDataset(out, 'real').ok).toBe(true);
  });
});

describe('quest scenario', () => {
  it('uses fixed values from the scenario file and never shows 0 for untested parameters', () => {
    const loc = SCENARIO.locations[0];
    const none = resultsFor(loc, undefined);
    expect(none.every((r) => r.value === null && r.testStatus === 'not_tested')).toBe(true);
    const collected: SampleRecord = { sampleId: sampleIdFor(loc), locationId: loc.locationId, collectedAt: '2026-12-14T03:00:00Z', sampleType: 'tap_water', status: 'collected' };
    expect(resultsFor(loc, collected).every((r) => r.value === null)).toBe(true);
    const field: SampleRecord = { ...collected, status: 'field_tested', fieldTestedAt: '2026-12-14T03:05:00Z' };
    const f = resultsFor(loc, field);
    expect(f.find((r) => r.parameterId === 'free_residual_chlorine')!.value).toBe((scenarioJson.locations[0].results as Record<string, number>).free_residual_chlorine);
    expect(f.find((r) => r.parameterId === 'total_coliform')!.value).toBeNull();
    expect(microStatus(field, loc)).not.toBe('not_detected');
    const lab: SampleRecord = { ...field, status: 'lab_done', lab: { physical: 'x', chemical: 'x', micro: 'x' } };
    expect(microStatus(lab, loc)).toBe('not_detected');
    expect(resultsFor(loc, lab).every((r) => r.testStatus === 'completed')).toBe(true);
  });
  it('sample IDs are stable and unique', () => {
    const ids = SCENARIO.locations.map(sampleIdFor);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe('WQX-F1-HOME_SOMSRI-01');
  });
});
