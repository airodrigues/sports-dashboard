import { describe, expect, it } from 'vitest';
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
