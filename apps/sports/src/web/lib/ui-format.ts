import { daysBetween } from '../../shared/dates';

export { formatDuration, formatPace, paceFromTarget, targetFromPace } from '../../shared/format';

const nf = (digits: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function keyExpiryWarning(expiresOn: string | null, today: string): string | null {
  if (!expiresOn) return null;
  const days = daysBetween(today, expiresOn);
  if (days < 0) return 'Sua chave da Garmin expirou. Gere uma nova no Garmin Connect.';
  if (days <= 14) return `Sua chave da Garmin expira em ${days} ${days === 1 ? 'dia' : 'dias'}. Gere uma nova no Garmin Connect.`;
  return null;
}

/** Accepts comma or dot decimals; empty or invalid → null. */
export function parseDecimal(input: string): number | null {
  const s = input.trim().replace(',', '.');
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** "h:mm:ss" or "mm:ss" → seconds. */
export function parseDurationInput(input: string): number | null {
  const parts = input.trim().split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  return nums.reduce((acc, n) => acc * 60 + n, 0);
}

/** "m:ss" per km → seconds. */
export function parsePaceInput(input: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(input.trim());
  if (!m || Number(m[2]) >= 60) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Seconds → "7h05"; rounds to whole minutes first so it never prints 60 minutes. */
export function formatHm(s: number | null): string {
  if (s === null || !Number.isFinite(s)) return '—';
  const total = Math.round(s / 60);
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
}

export function formatNumber(v: number | null | undefined, digits = 1): string {
  return v === null || v === undefined || !Number.isFinite(v) ? '—' : nf(digits).format(v);
}

export function formatDelta(v: number | null, digits = 1): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  const body = nf(digits).format(Math.abs(rounded));
  return rounded > 0 ? `+${body}` : rounded < 0 ? `−${body}` : body;
}

export function formatKm(meters: number): string {
  return `${nf(1).format(meters / 1000)} km`;
}

export function daysSinceLabel(days: number | null): string {
  if (days === null) return 'nenhuma medição';
  if (days === 0) return 'hoje';
  if (days === 1) return 'ontem';
  return `há ${days} dias`;
}

/** WMO weather interpretation codes (Open-Meteo). */
export function weatherLabel(code: number | null): string {
  if (code === null) return '—';
  if (code === 0) return 'Céu limpo';
  if (code <= 2) return 'Poucas nuvens';
  if (code === 3) return 'Nublado';
  if (code === 45 || code === 48) return 'Neblina';
  if (code >= 51 && code <= 57) return 'Garoa';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'Chuva';
  if (code >= 71 && code <= 77) return 'Neve';
  if (code >= 95) return 'Tempestade';
  return 'Instável';
}

export const LOAD_LABEL: Record<string, string> = {
  recovery: 'Recuperação',
  maintenance: 'Manutenção',
  productive: 'Produtivo',
  overload: 'Sobrecarga',
  insufficient: 'Dados insuficientes',
};

export const SPORT_LABEL: Record<string, string> = {
  running: 'Corrida',
  strength: 'Força',
  cycling: 'Ciclismo',
  other: 'Outro',
};
