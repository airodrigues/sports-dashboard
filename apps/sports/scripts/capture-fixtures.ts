/**
 * Captures one real response per Garmin endpoint the app uses, stores raw copies in
 * fixtures-raw/ (git-ignored) and anonymized copies in tests/fixtures/garmin/.
 * Run: pnpm tsx scripts/capture-fixtures.ts   (reads GARMIN_PERSONAL_API_KEY from .dev.vars)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const BASE = 'https://personal.connectapi.garmin.com';
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
const RAW = path.join(ROOT, 'fixtures-raw');
const OUT = path.resolve(ROOT, process.env.FIXTURES_OUT ?? 'tests/fixtures/garmin');
const SAFE_LAT = -23.5505;
const SAFE_LON = -46.6333;

const vars = Object.fromEntries(
  readFileSync(path.join(ROOT, '.dev.vars'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const key = vars.GARMIN_PERSONAL_API_KEY;
if (!key || key === 'cole-sua-chave-aqui') throw new Error('Set GARMIN_PERSONAL_API_KEY in apps/sports/.dev.vars');

const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
const today = day(0);
const weekAgo = day(-6);

const DROP_KEYS = /^(owner|userProfile|userId|displayName|fullName|ownerDisplayName|ownerFullName|.*ImageUrl.*|profileImage.*|userPro.*|activityLike.*|deviceId|.*[Ss]erial.*)$/;
const LAT_KEYS = /lat(itude)?$/i;
const LON_KEYS = /lon(g|gitude)?$/i;

function anonymize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(anonymize);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (DROP_KEYS.test(k)) continue;
      if (typeof v === 'number' && LAT_KEYS.test(k)) out[k] = SAFE_LAT;
      else if (typeof v === 'number' && LON_KEYS.test(k)) out[k] = SAFE_LON;
      else if (k === 'locationName') out[k] = 'São Paulo';
      else out[k] = anonymize(v);
    }
    return out;
  }
  return value;
}

async function main() {
  mkdirSync(RAW, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  const tokenRes = await fetch(BASE + TOKEN_PATH, { method: 'POST', headers: { Authorization: `ApiKey ${key}` } });
  if (!tokenRes.ok) throw new Error(`Token exchange failed: ${tokenRes.status}`);
  const tokenText = (await tokenRes.text()).trim();
  const tokenBody: Record<string, unknown> = tokenText.startsWith('{') ? JSON.parse(tokenText) : { token: tokenText.replace(/^"|"$/g, ''), _format: 'plain-text JWT' };
  const token = [tokenBody.access_token, tokenBody.accessToken, tokenBody.token].find((v) => typeof v === 'string') as string;
  const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString() || '{}');
  const notes: string[] = [
    `Token response fields: ${Object.keys(tokenBody).join(', ')}`,
    `Token JWT exp present: ${typeof payload.exp === 'number'} (lifetime ${typeof payload.exp === 'number' ? ((payload.exp * 1000 - Date.now()) / 3600_000).toFixed(1) + 'h' : '?'})`,
  ];

  const get = async (name: string, p: string, q: Record<string, string | number> = {}) => {
    const url = new URL(p, BASE);
    for (const [k, v] of Object.entries(q)) url.searchParams.set(k, String(v));
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    const text = res.status === 204 ? 'null' : await res.text();
    const t0 = performance.now();
    const data = JSON.parse(text);
    const parseMs = performance.now() - t0;
    writeFileSync(path.join(RAW, `${name}.json`), text);
    writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(anonymize(data), null, 2));
    console.log(`${name.padEnd(22)} ${res.status}  ${(text.length / 1024).toFixed(1).padStart(7)} KB  parse ${parseMs.toFixed(2)} ms`);
    notes.push(`${name}: HTTP ${res.status}, ${(text.length / 1024).toFixed(1)} KB, parse ${parseMs.toFixed(2)} ms${parseMs > 5 ? '  ⚠ > 5 ms' : ''}`);
    return data;
  };

  const acts = (await get('activities', '/activitylist-service/activities/search/activities', { start: 0, limit: 5 })) as Array<Record<string, unknown>>;
  const first = acts?.[0];
  if (first) {
    await get('activity-detail', `/activity-service/activity/${first.activityId}`);
    const fs = Object.entries(first).filter(([k]) => k.startsWith('fastestSplit_'));
    notes.push(`fastestSplit fields on first activity: ${fs.map(([k, v]) => `${k}=${v}`).join(', ') || 'none'} (duration=${first.duration})`);
  }
  await get('activity-types', '/activity-service/activity/activityTypes/simple');
  await get('daily-summaries', '/usersummary-service/v2/dailysummaries', { startDate: weekAgo, endDate: today });
  await get('sleep', '/sleep-service/sleep/dailySleepSummariesByDate', { startDate: weekAgo, endDate: today });
  await get('hrv', `/hrv-service/hrv/daily/${weekAgo}/${today}`);
  await get('body-battery', '/wellness-service/wellness/bodyBattery/reports/daily', { startDate: weekAgo, endDate: today });
  await get('vo2max', `/metrics-service/metrics/maxmet/daily/${day(-30)}/${today}`);
  await get('hr-zones', '/biometric-service/heartRateZones/v2');
  await get('profile', '/userprofile-service/userprofile/settings');

  writeFileSync(path.join(OUT, 'README.md'), `# Garmin fixtures\n\nCaptured ${new Date().toISOString()} (anonymized).\n\n${notes.map((n) => `- ${n}`).join('\n')}\n`);
  console.log('\n' + notes.join('\n'));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
