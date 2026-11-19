import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BodyDTO, ImportRow } from '../../src/shared/api-types';
import { getDb } from '../../src/worker/db/client';
import { bodyComposition } from '../../src/worker/db/schema';

const call = (path: string, init?: RequestInit) => exports.default.fetch(`http://x${path}`, init);
const send = (path: string, body: unknown, method = 'POST') => call(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const NULLS = {
  fatPct: null, visceralFat: null, bmi: null, muscleKg: null, boneKg: null, bmrKcal: null, bodyAge: null, waterPct: null, skeletalMusclePct: null, proteinPct: null,
  subcutaneousFatPct: null, fatMassKg: null, fatFreeMassKg: null, skeletalMuscleKg: null, muscleRatePct: null, proteinMassKg: null, waterKg: null, asmi: null,
  bodyScore: null, obesityPct: null, targetWeightKg: null, weightControlKg: null, fatControlKg: null, muscleControlKg: null,
};
const row = (measuredAt: string, over: Partial<ImportRow> = {}): ImportRow => ({
  ...NULLS,
  measuredAt,
  weightKg: 71,
  extras: { ranges: { weightKg: [56, 75.7] }, fatSegments: { trunk: { kg: 3.8, pct: 90, label: 'Padrão' } }, raw: { Data: measuredAt, Peso: '71.0kg' } },
  ...over,
});
const rows = [row('2026-11-01T07:00'), row('2026-11-06T07:17', { weightKg: 71.6, fatPct: 9.4 }), row('2026-11-13T08:10', { fatPct: 8.8, bodyScore: 85 })];

describe('body import', () => {
  beforeEach(async () => {
    await getDb(env.DB).delete(bodyComposition);
  });

  it('imports new rows and returns counts', async () => {
    const r = await send('/api/body/import', { rows });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ inserted: 3, enriched: 0, skipped: 0 });
  });

  it('re-importing the same rows changes nothing', async () => {
    await send('/api/body/import', { rows });
    expect(await (await send('/api/body/import', { rows })).json()).toEqual({ inserted: 0, enriched: 0, skipped: 3 });
    expect(await getDb(env.DB).select().from(bodyComposition)).toHaveLength(3);
  });

  it('enriches a manual row within 30 min without overwriting typed values', async () => {
    expect((await send('/api/body', { measuredAt: '2026-11-13T08:00', weightKg: 70.9 })).status).toBe(201);
    const r = await send('/api/body/import', { rows: [row('2026-11-13T08:10', { weightKg: 71, fatPct: 8.8, bodyScore: 85 })] });
    expect(await r.json()).toEqual({ inserted: 0, enriched: 1, skipped: 0 });
    const all = (await (await call('/api/body')).json()) as BodyDTO[];
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ measuredAt: '2026-11-13T08:10', weightKg: 70.9, fatPct: 8.8, bodyScore: 85, source: 'fitdays' });
  });

  it('re-importing after an enrich changes nothing (no duplicate weigh-in)', async () => {
    await send('/api/body', { measuredAt: '2026-11-13T08:00', weightKg: 70.9 });
    const file = [row('2026-11-13T08:10', { fatPct: 8.8 })];
    await send('/api/body/import', { rows: file });
    expect(await (await send('/api/body/import', { rows: file })).json()).toEqual({ inserted: 0, enriched: 0, skipped: 1 });
    expect(await getDb(env.DB).select().from(bodyComposition)).toHaveLength(1);
  });

  it('re-importing skips an already imported minute before looking for a nearby manual row', async () => {
    await send('/api/body/import', { rows: [row('2026-11-13T08:00')] });
    await send('/api/body', { measuredAt: '2026-11-13T08:20', weightKg: 70.5 });
    expect(await (await send('/api/body/import', { rows: [row('2026-11-13T08:00')] })).json()).toEqual({ inserted: 0, enriched: 0, skipped: 1 });
    const manual = (await getDb(env.DB).select().from(bodyComposition)).find((r) => r.measuredAt === '2026-11-13T08:20');
    expect(manual).toMatchObject({ source: 'manual', fatPct: null });
  });

  it('enriches a manual row typed at the exact same minute', async () => {
    await send('/api/body', { measuredAt: '2026-11-13T08:10', weightKg: 70.9 });
    expect(await (await send('/api/body/import', { rows: [row('2026-11-13T08:10', { fatPct: 8.8 })] })).json()).toEqual({ inserted: 0, enriched: 1, skipped: 0 });
  });

  it('does not enrich a manual row more than 30 min away', async () => {
    await send('/api/body', { measuredAt: '2026-11-13T07:00', weightKg: 70.9 });
    expect(await (await send('/api/body/import', { rows: [row('2026-11-13T08:10')] })).json()).toEqual({ inserted: 1, enriched: 0, skipped: 0 });
  });

  it('GET /api/body returns the new fields and extras without raw', async () => {
    await send('/api/body/import', { rows });
    const all = (await (await call('/api/body')).json()) as BodyDTO[];
    expect(all[0]).toMatchObject({ measuredAt: '2026-11-13T08:10', bodyScore: 85, source: 'fitdays' });
    expect(all[0]!.extras?.ranges.weightKg).toEqual([56, 75.7]);
    expect(all[0]!.extras).not.toHaveProperty('raw');
  });

  it('stores the raw row in the database', async () => {
    await send('/api/body/import', { rows: [rows[0]] });
    const [stored] = await getDb(env.DB).select().from(bodyComposition);
    expect(JSON.parse(stored!.extras!).raw).toEqual({ Data: '2026-11-01T07:00', Peso: '71.0kg' });
  });

  it('PUT keeps imported columns and extras', async () => {
    await send('/api/body/import', { rows: [rows[2]] });
    const [stored] = await getDb(env.DB).select().from(bodyComposition);
    const r = await send(`/api/body/${stored!.id}`, { measuredAt: '2026-11-13T08:10', weightKg: 70.5, fatPct: 9 }, 'PUT');
    expect(r.status).toBe(200);
    const [after] = await getDb(env.DB).select().from(bodyComposition);
    expect(after).toMatchObject({ weightKg: 70.5, fatPct: 9, bodyScore: 85 });
    expect(JSON.parse(after!.extras!).fatSegments.trunk.kg).toBe(3.8);
  });

  it('POST /api/body truncates seconds and rejects a duplicate minute with 409', async () => {
    expect((await send('/api/body', { measuredAt: '2026-11-13T08:10:42', weightKg: 71 })).status).toBe(201);
    const [stored] = await getDb(env.DB).select().from(bodyComposition);
    expect(stored!.measuredAt).toBe('2026-11-13T08:10');
    expect((await send('/api/body', { measuredAt: '2026-11-13T08:10', weightKg: 72 })).status).toBe(409);
  });

  it('imports more rows than fit in one statement (chunking)', async () => {
    const many = Array.from({ length: 150 }, (_, i) => row(`2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}T0${i % 10}:${String(i % 60).padStart(2, '0')}`));
    const unique = new Set(many.map((m) => m.measuredAt)).size;
    expect(await (await send('/api/body/import', { rows: many })).json()).toMatchObject({ inserted: unique });
  });

  it('rejects an invalid payload', async () => {
    expect((await send('/api/body/import', { rows: [{ measuredAt: 'ontem', weightKg: 71 }] })).status).toBe(400);
  });
});
