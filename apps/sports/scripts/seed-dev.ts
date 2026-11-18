/**
 * Local-only demo data for visual checks (never runs against the remote database).
 * Run: pnpm tsx scripts/seed-dev.ts && pnpm wrangler d1 execute sports-db --local --file=.wrangler/seed-dev.sql
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const between = (a: number, b: number) => a + rnd() * (b - a);
const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
const q = (v: unknown) => (v === null ? 'NULL' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : `'${String(v).replace(/'/g, "''")}'`);

const lines: string[] = ['DELETE FROM activities;', 'DELETE FROM daily_metrics;', 'DELETE FROM body_composition;', 'DELETE FROM races;', 'DELETE FROM activity_weather;'];
let id = 900000;
for (let d = -120; d <= 0; d++) {
  const date = day(d);
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const fitness = 1 + (d + 120) / 600; // slow improvement
  const sessions: [string, number][] = [];
  if ([2, 4].includes(dow)) sessions.push(['running', between(7000, 10500)]);
  if (dow === 0) sessions.push(['running', between(14000, 19000 + (d + 120) * 15)]);
  if ([1, 5].includes(dow)) sessions.push(['strength_training', 0]);
  if (dow === 6 && rnd() > 0.4) sessions.push(['road_biking', between(30000, 55000)]);
  for (const [type, dist] of sessions) {
    id++;
    const isRun = type === 'running';
    const speed = isRun ? between(2.85, 3.25) * fitness : type === 'road_biking' ? between(7.5, 8.6) : null;
    const duration = isRun || type === 'road_biking' ? dist / speed! : between(2400, 3600);
    const hr = isRun ? between(142, 158) - (fitness - 1) * 20 : type === 'road_biking' ? between(125, 140) : between(105, 120);
    const zones = [0.08, 0.35, 0.37, 0.17, 0.03].map((f) => f * duration * between(0.8, 1.2));
    const hour = 6 + Math.floor(rnd() * 2);
    const f5 = isRun && dist >= 5000 ? (5000 / (speed! * between(1.04, 1.1))) : null;
    const f10 = isRun && dist >= 10000 ? (10000 / (speed! * between(1.02, 1.06))) : null;
    lines.push(
      `INSERT INTO activities (id,type_key,name,start_local,start_utc,duration_s,moving_duration_s,distance_m,avg_speed_mps,avg_hr,max_hr,elevation_gain_m,hr_zone1_s,hr_zone2_s,hr_zone3_s,hr_zone4_s,hr_zone5_s,training_load,aerobic_te,anaerobic_te,vo2max,start_lat,start_lon,fastest_5k_s,fastest_10k_s) VALUES (${[
        id,
        type,
        isRun ? (dist > 13000 ? 'Longão' : 'Corrida') : type === 'road_biking' ? 'Pedal' : 'Musculação',
        `${date}T0${hour}:15:00`,
        `${date}T${String(hour + 3).padStart(2, '0')}:15:00Z`,
        duration,
        duration * 0.98,
        dist,
        speed,
        hr,
        hr + between(12, 22),
        isRun || type === 'road_biking' ? between(40, 320) : null,
        ...zones,
        isRun ? dist / 80 + between(-10, 20) : type === 'road_biking' ? between(90, 160) : between(30, 60),
        between(2.4, 4.2),
        between(0, 2),
        isRun ? 50 + (fitness - 1) * 12 : null,
        isRun || type === 'road_biking' ? -23.58 : null,
        isRun || type === 'road_biking' ? -46.66 : null,
        f5,
        f10,
      ]
        .map(q)
        .join(',')});`,
    );
    if (isRun && rnd() > 0.2) {
      const t = between(14, 30);
      lines.push(`INSERT INTO activity_weather (activity_id,temp_c,apparent_c,humidity,dew_point_c,wind_kmh,code,fetched_at) VALUES (${[id, t, t + 1, between(55, 90), t - 5, between(3, 15), 1, new Date().toISOString()].map(q).join(',')});`);
    }
  }
  const sleep = between(23000, 29000);
  lines.push(
    `INSERT INTO daily_metrics (date,resting_hr,stress_avg,steps,bb_min,bb_max,bb_charged,bb_drained,bb_latest,bb_latest_at,sleep_total_s,sleep_deep_s,sleep_light_s,sleep_rem_s,sleep_awake_s,sleep_score,hrv_last_night,hrv_weekly_avg,hrv_status,vo2max) VALUES (${[
      date,
      between(47, 53),
      between(20, 38),
      Math.round(between(7000, 16000)),
      Math.round(between(10, 30)),
      Math.round(between(70, 96)),
      Math.round(between(50, 75)),
      Math.round(between(55, 80)),
      Math.round(between(30, 80)),
      `${date}T12:00:00.000Z`,
      Math.round(sleep),
      Math.round(sleep * 0.2),
      Math.round(sleep * 0.53),
      Math.round(sleep * 0.27),
      Math.round(between(300, 1500)),
      Math.round(between(68, 90)),
      Math.round(between(52, 68)),
      58,
      'BALANCED',
      50 + (d + 120) / 60,
    ]
      .map(q)
      .join(',')});`,
  );
}
for (let w = 16; w >= 0; w--) {
  const kg = 76.4 - (16 - w) * 0.14 + between(-0.2, 0.2);
  lines.push(
    `INSERT INTO body_composition (measured_at,weight_kg,fat_pct,visceral_fat,bmi,muscle_kg,bone_kg,bmr_kcal,body_age,water_pct,skeletal_muscle_pct,protein_pct) VALUES (${[
      `${day(-w * 7 - 1)}T07:00:00`,
      kg,
      20.6 - (16 - w) * 0.1,
      9 - Math.floor((16 - w) / 8),
      kg / 3.1,
      56.5 + (16 - w) * 0.04,
      3.1,
      1680,
      36,
      55.2,
      49.8,
      17.6,
    ]
      .map(q)
      .join(',')});`,
  );
}
lines.push(`INSERT INTO races (name,date,distance_m,target_s,status) VALUES ('Meia Maratona de São Paulo', '${day(47)}', 21097.5, 6600, 'active');`);
lines.push(`INSERT INTO races (name,date,distance_m,target_s,status,result_s) VALUES ('Meia do Rio', '${day(-200)}', 21097.5, 6900, 'done', 6845);`);
lines.push(`INSERT OR REPLACE INTO sync_state (stream,backfill_cursor,backfill_done,last_recent_at,next_due_at,error_count) VALUES ('activities','140',1,'${new Date().toISOString()}','${new Date(Date.now() + 3600_000).toISOString()}',0);`);

const out = path.resolve(import.meta.dirname, '../.wrangler/seed-dev.sql');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, lines.join('\n'));
console.log(`wrote ${lines.length} statements to ${out}`);
