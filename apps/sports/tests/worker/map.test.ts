import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { getDb } from '../../src/worker/db/client';
import { dailyMetrics } from '../../src/worker/db/schema';
import { mapActivity, mapBodyBattery, mapDailySummaries, mapHrv, mapSleep, mapVo2max, upsertDailyPatches } from '../../src/worker/garmin/map';
import activities from '../fixtures/garmin/activities.json';
import bodyBattery from '../fixtures/garmin/body-battery.json';
import dailySummaries from '../fixtures/garmin/daily-summaries.json';
import hrv from '../fixtures/garmin/hrv.json';
import sleep from '../fixtures/garmin/sleep.json';
import vo2max from '../fixtures/garmin/vo2max.json';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

describe('mapActivity', () => {
  const dto = (activities as Any[])[0];

  it('keeps hr zones, load and fastest splits', () => {
    const row = mapActivity(dto);
    expect(row.id).toBe(dto.activityId);
    expect(row.typeKey).toBe(dto.activityType.typeKey);
    expect(row.startLocal).toBe(dto.startTimeLocal.replace(' ', 'T'));
    expect(row.startUtc).toBe(`${dto.startTimeGMT.replace(' ', 'T')}Z`);
    expect(row.distanceM).toBe(dto.distance);
    expect(row.hrZone3S).toBe(dto.hrTimeInZone_3);
    expect(row.trainingLoad).toBe(dto.activityTrainingLoad);
    expect(row.fastest5kS).toBe(dto.fastestSplit_5000 ?? null);
    expect(row.fastest21kS).toBe(dto.fastestSplit_21098 ?? null);
    expect(row.startLat).toBe(dto.startLatitude);
  });

  it('returns nulls for strength activity without GPS/HR', () => {
    const strength = { ...dto, activityType: { typeKey: 'strength_training' }, distance: undefined };
    for (const k of ['startLatitude', 'startLongitude', 'averageHR', 'averageSpeed', 'fastestSplit_5000', 'fastestSplit_10000', 'splitSummaries']) delete strength[k];
    const row = mapActivity(strength);
    expect(row.startLat).toBeNull();
    expect(row.avgHr).toBeNull();
    expect(row.fastest5kS).toBeNull();
    expect(row.distanceM).toBe(0);
    expect(row.splitSummaries).toBeNull();
  });
});

describe('daily mappers', () => {
  it('mapDailySummaries reads resting HR, stress, steps and body battery', () => {
    const src = (dailySummaries as Any).data[0];
    const [p] = mapDailySummaries(dailySummaries);
    expect(p).toMatchObject({
      date: src.calendarDate,
      restingHr: src.heartRate.restingValue,
      stressAvg: src.stress.avgLevel,
      steps: src.movement.steps.value,
      bbMin: src.bodyBattery.minValue,
      bbMax: src.bodyBattery.maxValue,
    });
  });

  it('mapBodyBattery sets bbLatest to the last reading of the day', () => {
    const src = (bodyBattery as Any[])[0];
    const last = src.bodyBatteryValuesArray.at(-1);
    const [p] = mapBodyBattery(bodyBattery);
    expect(p!.date).toBe(src.date);
    expect(p!.bbLatest).toBe(last[1]);
    expect(p!.bbLatestAt).toBe(new Date(last[0]).toISOString());
  });

  it('mapSleep stage seconds sum within 60 s of total', () => {
    const [p] = mapSleep(sleep);
    const sum = p!.sleepDeepS! + p!.sleepLightS! + p!.sleepRemS! + p!.sleepAwakeS!;
    expect(Math.abs(sum - p!.sleepTotalS! - p!.sleepAwakeS!)).toBeLessThanOrEqual(60);
    expect(p!.sleepScore).toBe((sleep as Any[])[0].sleepScores.overall.value);
  });

  it('mapHrv and mapVo2max read their values', () => {
    expect(mapHrv(hrv)[0]).toMatchObject({ hrvLastNight: (hrv as Any).hrvSummaries[0].lastNightAvg, hrvStatus: (hrv as Any).hrvSummaries[0].status });
    expect(mapVo2max(vo2max)[0]).toMatchObject({ vo2max: (vo2max as Any[])[0].generic.vo2MaxPreciseValue });
  });

  it('mappers return empty arrays for null (204) responses', () => {
    expect(mapDailySummaries(null)).toEqual([]);
    expect(mapSleep(null)).toEqual([]);
    expect(mapHrv(null)).toEqual([]);
    expect(mapBodyBattery(null)).toEqual([]);
    expect(mapVo2max(null)).toEqual([]);
  });
});

describe('upsertDailyPatches', () => {
  it('does not wipe columns from other streams', async () => {
    const db = getDb(env.DB);
    await upsertDailyPatches(db, [{ date: '2026-01-01', sleepTotalS: 25000, sleepScore: 80 }]);
    await upsertDailyPatches(db, [{ date: '2026-01-01', hrvLastNight: 60 }]);
    const [row] = await db.select().from(dailyMetrics).where(eq(dailyMetrics.date, '2026-01-01'));
    expect(row).toMatchObject({ sleepTotalS: 25000, sleepScore: 80, hrvLastNight: 60 });
  });
});
