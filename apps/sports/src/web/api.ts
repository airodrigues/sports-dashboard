import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ActivityDetailDTO,
  ActivityListItem,
  AnalysisDTO,
  BodyDTO,
  FormField,
  ImportRow,
  OverviewDTO,
  Period,
  RaceDTO,
  SettingsDTO,
  SportFilter,
  WeatherDTO,
} from '../shared/api-types';
import type { FinanceDTO } from '../shared/finance/types';
import { notifyUnauthorized } from './auth/session';

export class ApiError extends Error {
  constructor(public status: number) {
    super(status === 401 ? 'Sessão expirada. Entre de novo.' : `Erro ${status} ao falar com o servidor.`);
  }
}

/** A 401 means the session ended: the AuthGate shows the login again (no reload, cached data kept off screen). */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (res.status === 401) notifyUnauthorized();
  if (!res.ok) throw new ApiError(res.status);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const MIN = 60_000;

export const useOverview = () => useQuery({ queryKey: ['overview'], queryFn: () => request<OverviewDTO>('/api/overview'), staleTime: 5 * MIN });

export const useAnalysis = (period: Period, sport: SportFilter) =>
  useQuery({
    queryKey: ['analysis', period, sport],
    queryFn: () => request<AnalysisDTO>(`/api/analysis?period=${period}&sport=${sport}`),
    staleTime: 5 * MIN,
    placeholderData: keepPreviousData,
  });

export const useWeather = () => useQuery({ queryKey: ['weather'], queryFn: () => request<WeatherDTO>('/api/weather'), staleTime: 15 * MIN });

export const useActivities = (period: Period, sport: SportFilter) =>
  useInfiniteQuery({
    queryKey: ['activities', period, sport],
    queryFn: ({ pageParam }) =>
      request<{ items: ActivityListItem[]; nextCursor: string | null }>(`/api/activities?period=${period}&sport=${sport}&cursor=${pageParam}`),
    initialPageParam: '0',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 5 * MIN,
  });

export const useActivity = (id: number | null) =>
  useQuery({ queryKey: ['activity', id], queryFn: () => request<ActivityDetailDTO>(`/api/activities/${id}`), enabled: id !== null });

export const useBody = () => useQuery({ queryKey: ['body'], queryFn: () => request<BodyDTO[]>('/api/body') });
/** Data cached by an older version (persisted query cache) may lack the newer fields: fill them in. */
const normalizeFinance = (d: Partial<FinanceDTO>): FinanceDTO => ({ statements: d.statements ?? [], balances: d.balances ?? [], accountMonths: d.accountMonths ?? [], limitTotal: d.limitTotal ?? null });
export const useFinance = () => useQuery({ queryKey: ['finance'], queryFn: () => request<FinanceDTO>('/api/finance'), select: normalizeFinance });
export const useRaces = () => useQuery({ queryKey: ['races'], queryFn: () => request<RaceDTO[]>('/api/races') });
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => request<SettingsDTO>('/api/settings') });

export const useGeocode = (q: string) =>
  useQuery({
    queryKey: ['geocode', q],
    queryFn: () => request<{ name: string; admin1: string; country: string; lat: number; lon: number }[]>(`/api/geocode?q=${encodeURIComponent(q)}`),
    enabled: q.trim().length >= 2,
    staleTime: 60 * MIN,
  });

function useSaver<TBody>(method: 'POST' | 'PUT' | 'DELETE', base: string, invalidate: string[][]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body?: TBody }) =>
      request<unknown>(id === undefined ? base : `${base}/${id}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }),
    onSuccess: () => Promise.all(invalidate.map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

/** What the manual form sends: the 11 fields, the time and a note (imported columns are never sent). */
export type BodyInput = Pick<BodyDTO, 'measuredAt' | 'note' | FormField>;
export type RaceInput = { name: string; date: string; distanceM: number; targetS: number; location?: string | null; resultS?: number | null };

export const useCreateBody = () => useSaver<BodyInput>('POST', '/api/body', [['body'], ['overview']]);
export const useUpdateBody = () => useSaver<BodyInput>('PUT', '/api/body', [['body'], ['overview']]);
export const useDeleteBody = () => useSaver<never>('DELETE', '/api/body', [['body'], ['overview']]);
export type ImportResult = { inserted: number; enriched: number; skipped: number };
export function useImportBody() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rows: ImportRow[]) => request<ImportResult>('/api/body/import', { method: 'POST', body: JSON.stringify({ rows }) }),
    onSuccess: () => Promise.all([['body'], ['overview']].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
export const useCreateRace = () => useSaver<RaceInput>('POST', '/api/races', [['races'], ['overview']]);
export const useUpdateRace = () => useSaver<RaceInput>('PUT', '/api/races', [['races'], ['overview']]);
export const useDeleteRace = () => useSaver<never>('DELETE', '/api/races', [['races'], ['overview']]);
export const useSaveSettings = () => useSaver<SettingsDTO>('PUT', '/api/settings', [['settings'], ['weather'], ['overview']]);
export const useSyncNow = () => useSaver<never>('POST', '/api/sync/run', [['overview'], ['analysis'], ['activities']]);
