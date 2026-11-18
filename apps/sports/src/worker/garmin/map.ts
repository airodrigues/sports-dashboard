import { sql } from 'drizzle-orm';
import type { DB } from '../db/client';
import { type ActivityRow, type DailyRow, dailyMetrics } from '../db/schema';

export type DailyPatch = { date: string } & Partial<Omit<DailyRow, 'date'>>;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);

/** "yyyy-MM-dd HH:mm:ss" → "yyyy-MM-ddTHH:mm:ss". */
const localIso = (s: unknown) => (str(s) ?? '').replace(' ', 'T');

export function mapActivity(dto: unknown): ActivityRow {
  const d = isObj(dto) ? dto : {};
  const type = isObj(d.activityType) ? d.activityType : {};
  const gmt = localIso(d.startTimeGMT);
  const splits = Array.isArray(d.splitSummaries)
    ? list(d.splitSummaries).map((s) => ({ splitType: str(s.splitType) ?? '', distance: num(s.distance), duration: num(s.duration) }))
    : null;
  return {
    id: Number(d.activityId),
    typeKey: str(type.typeKey) ?? 'other',
    name: str(d.activityName),
    startLocal: localIso(d.startTimeLocal),
    startUtc: gmt ? `${gmt}Z` : '',
    durationS: num(d.duration) ?? 0,
    movingDurationS: num(d.movingDuration),
    distanceM: num(d.distance) ?? 0,
    avgSpeedMps: num(d.averageSpeed),
    avgHr: num(d.averageHR),
    maxHr: num(d.maxHR),
    elevationGainM: num(d.elevationGain),
    hrZone1S: num(d.hrTimeInZone_1),
    hrZone2S: num(d.hrTimeInZone_2),
    hrZone3S: num(d.hrTimeInZone_3),
    hrZone4S: num(d.hrTimeInZone_4),
    hrZone5S: num(d.hrTimeInZone_5),
    trainingLoad: num(d.activityTrainingLoad),
    aerobicTe: num(d.aerobicTrainingEffect),
    anaerobicTe: num(d.anaerobicTrainingEffect),
    vo2max: num(d.vO2MaxValue),
    startLat: num(d.startLatitude),
    startLon: num(d.startLongitude),
    fastest1kS: num(d.fastestSplit_1000),
    fastest5kS: num(d.fastestSplit_5000),
    fastest10kS: num(d.fastestSplit_10000),
    fastest21kS: num(d.fastestSplit_21098),
    splitSummaries: splits,
    raw: d,
  };
}

export function mapDailySummaries(json: unknown): DailyPatch[] {
  const data = isObj(json) ? list(json.data) : list(json);
  return data
    .filter((d) => str(d.calendarDate))
    .map((d) => {
      const hr = isObj(d.heartRate) ? d.heartRate : {};
      const stress = isObj(d.stress) ? d.stress : {};
      const bb = isObj(d.bodyBattery) ? d.bodyBattery : {};
      const movement = isObj(d.movement) ? d.movement : {};
      const steps = isObj(movement.steps) ? num(movement.steps.value) : num(movement.steps);
      return {
        date: str(d.calendarDate)!,
        restingHr: num(hr.restingValue),
        stressAvg: num(stress.avgLevel),
        steps,
        bbMin: num(bb.minValue),
        bbMax: num(bb.maxValue),
        bbCharged: num(bb.chargedValue),
        bbDrained: num(bb.drainedValue),
      };
    });
}

export function mapSleep(json: unknown): DailyPatch[] {
  return list(json)
    .filter((d) => str(d.calendarDate))
    .map((d) => {
      const scores = isObj(d.sleepScores) ? d.sleepScores : {};
      const overall = isObj(scores.overall) ? scores.overall : {};
      return {
        date: str(d.calendarDate)!,
        sleepTotalS: num(d.sleepTimeSeconds),
        sleepDeepS: num(d.deepSleepSeconds),
        sleepLightS: num(d.lightSleepSeconds),
        sleepRemS: num(d.remSleepSeconds),
        sleepAwakeS: num(d.awakeSleepSeconds),
        sleepScore: num(overall.value),
      };
    });
}

export function mapHrv(json: unknown): DailyPatch[] {
  const summaries = isObj(json) ? list(json.hrvSummaries) : list(json);
  return summaries
    .filter((d) => str(d.calendarDate))
    .map((d) => ({
      date: str(d.calendarDate)!,
      hrvLastNight: num(d.lastNightAvg),
      hrvWeeklyAvg: num(d.weeklyAvg),
      hrvStatus: str(d.status),
    }));
}

export function mapBodyBattery(json: unknown): DailyPatch[] {
  return list(json)
    .filter((d) => str(d.date))
    .map((d) => {
      const descriptors = list(d.bodyBatteryValueDescriptorDTOList);
      const idx = (key: string, fallback: number) => {
        const found = descriptors.find((x) => x.bodyBatteryValueDescriptorKey === key);
        return found ? Number(found.bodyBatteryValueDescriptorIndex) : fallback;
      };
      const tsIdx = idx('timestamp', 0);
      const levelIdx = idx('bodyBatteryLevel', 1);
      const readings = (Array.isArray(d.bodyBatteryValuesArray) ? d.bodyBatteryValuesArray : [])
        .filter((r): r is unknown[] => Array.isArray(r))
        .map((r) => ({ ts: num(r[tsIdx]), level: num(r[levelIdx]) }))
        .filter((r): r is { ts: number; level: number } => r.ts !== null && r.level !== null)
        .sort((a, b) => a.ts - b.ts);
      const last = readings.at(-1);
      return {
        date: str(d.date)!,
        bbCharged: num(d.charged),
        bbDrained: num(d.drained),
        bbLatest: last ? last.level : null,
        bbLatestAt: last ? new Date(last.ts).toISOString() : null,
      };
    });
}

export function mapVo2max(json: unknown): DailyPatch[] {
  return list(json)
    .map((d) => (isObj(d.generic) ? d.generic : null))
    .filter((g): g is Obj => g !== null && str(g.calendarDate) !== null)
    .map((g) => ({ date: str(g.calendarDate)!, vo2max: num(g.vo2MaxPreciseValue) ?? num(g.vo2MaxValue) }));
}

/** Upserts each patch, touching only the columns it carries. */
export async function upsertDailyPatches(db: DB, patches: DailyPatch[]): Promise<void> {
  const statements = patches.map((p) => {
    const { date, ...cols } = p;
    const set = Object.fromEntries(
      Object.keys(cols).map((k) => [k, sql.raw(`excluded.${(dailyMetrics as unknown as Record<string, { name: string }>)[k]!.name}`)]),
    );
    const insert = db.insert(dailyMetrics).values(p);
    return Object.keys(set).length ? insert.onConflictDoUpdate({ target: dailyMetrics.date, set }) : insert.onConflictDoNothing();
  });
  if (statements.length === 0) return;
  await db.batch(statements as [(typeof statements)[number], ...(typeof statements)[number][]]);
}
