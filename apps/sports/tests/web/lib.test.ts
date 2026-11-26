import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { request } from '../../src/web/api';
import { onUnauthorized } from '../../src/web/auth/session';
import { formatHm } from '../../src/web/lib/ui-format';

describe('hours and minutes', () => {
  it('never prints 60 minutes', () => {
    expect(formatHm(25170)).toBe('7h00');
    expect(formatHm(3599)).toBe('1h00');
    expect(formatHm(5400)).toBe('1h30');
    expect(formatHm(null)).toBe('—');
  });
});

describe('session handling in the API client', () => {
  it('a 401 tells the gate to show the login; a network error does not', async () => {
    const seen = vi.fn();
    const off = onUnauthorized(seen);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(request('/api/overview')).rejects.toThrow();
    expect(seen).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await expect(request('/api/overview')).rejects.toThrow('Sessão expirada');
    expect(seen).toHaveBeenCalledTimes(1);
    off();
    vi.unstubAllGlobals();
  });

  it('a 204 resolves without parsing a body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(request('/api/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
    vi.unstubAllGlobals();
  });
});
import { daysSinceLabel, formatDelta, formatKm, greeting, keyExpiryWarning, parseDecimal, parseDurationInput, parsePaceInput, weatherLabel } from '../../src/web/lib/ui-format';

describe('ui formatting', () => {
  it("greeting is 'Bom dia' at 07:00, 'Boa tarde' at 14:00, 'Boa noite' at 21:00", () => {
    expect(greeting(7)).toBe('Bom dia');
    expect(greeting(14)).toBe('Boa tarde');
    expect(greeting(21)).toBe('Boa noite');
    expect(greeting(3)).toBe('Boa noite');
  });

  it('shows expiry warning when key expires in 10 days, not in 30', () => {
    expect(keyExpiryWarning('2026-11-28', '2026-11-18')).toBe('Sua chave da Garmin expira em 10 dias. Gere uma nova no Garmin Connect.');
    expect(keyExpiryWarning('2026-12-18', '2026-11-18')).toBeNull();
    expect(keyExpiryWarning(null, '2026-11-18')).toBeNull();
    expect(keyExpiryWarning('2026-11-10', '2026-11-18')).toBe('Sua chave da Garmin expirou. Gere uma nova no Garmin Connect.');
  });

  it("parses '74,2' and '74.2' as 74.2, empty as null", () => {
    expect(parseDecimal('74,2')).toBe(74.2);
    expect(parseDecimal('74.2')).toBe(74.2);
    expect(parseDecimal(' ')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });

  it('parses durations and paces typed by hand', () => {
    expect(parseDurationInput('1:50:00')).toBe(6600);
    expect(parseDurationInput('50:30')).toBe(3030);
    expect(parseDurationInput('1:5x')).toBeNull();
    expect(parsePaceInput('5:13')).toBe(313);
    expect(parsePaceInput('5:73')).toBeNull();
  });

  it('formats deltas with sign and dash for null', () => {
    expect(formatDelta(-0.4, 1)).toBe('−0,4');
    expect(formatDelta(1.25, 1)).toBe('+1,3');
    expect(formatDelta(0, 1)).toBe('0,0');
    expect(formatDelta(null, 1)).toBe('—');
  });

  it('formats km and days-since labels', () => {
    expect(formatKm(12034)).toBe('12,0 km');
    expect(daysSinceLabel(0)).toBe('hoje');
    expect(daysSinceLabel(1)).toBe('ontem');
    expect(daysSinceLabel(3)).toBe('há 3 dias');
    expect(daysSinceLabel(null)).toBe('nenhuma medição');
  });

  it('describes WMO weather codes', () => {
    expect(weatherLabel(0)).toBe('Céu limpo');
    expect(weatherLabel(63)).toBe('Chuva');
    expect(weatherLabel(95)).toBe('Tempestade');
  });
});

describe('source hygiene', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const tsxUnder = (dir: string) =>
    (readdirSync(path.join(root, dir), { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => path.join(root, dir, f));
  const files = [...tsxUnder('src/web'), ...tsxUnder('../../packages/ui/src')];

  it('finds the components to scan', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('no component writes status text with a mark color', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/\btext-(good|warn|bad|calm)(?![-\w])/);
  });

  it('no component hard-codes a zone gradient stop', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/#4c8df6|#2ead6b|#e6a23c|#e0457b/i);
  });
});
