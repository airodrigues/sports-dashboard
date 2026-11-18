import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ActivityDetailDTO,
  ActivityListItem,
  AnalysisDTO,
  BodyDTO,
  OverviewDTO,
  Period,
  RaceDTO,
  SettingsDTO,
  SportFilter,
  WeatherDTO,
} from '../shared/api-types';

export class ApiError extends Error {
  constructor(public status: number) {
    super(status === 401 ? 'Sessão expirada. Recarregue a página para entrar de novo.' : `Erro ${status} ao falar com o servidor.`);
  }
}

const REAUTH_KEY = 'sports-reauth-at';

/**
 * Behind Cloudflare Access an expired session turns API calls into a cross-origin login redirect, which fetch
 * reports as a TypeError. While online, navigate once to /api/login (network-only) so Access can show its login.
 */
function reauthenticate() {
  try {
    const last = Number(sessionStorage.getItem(REAUTH_KEY) ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(REAUTH_KEY, String(Date.now()));
  } catch {
    /* storage unavailable: still try once */
  }
  location.assign('/api/login');
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  } catch (e) {
    if (e instanceof TypeError && navigator.onLine) reauthenticate();
    throw e;
  }
  if (res.status === 401 && navigator.onLine) reauthenticate();
  if (!res.ok) throw new ApiError(res.status);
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

export type BodyInput = Omit<BodyDTO, 'id'>;
export type RaceInput = { name: string; date: string; distanceM: number; targetS: number; location?: string | null; resultS?: number | null };

export const useCreateBody = () => useSaver<BodyInput>('POST', '/api/body', [['body'], ['overview']]);
export const useUpdateBody = () => useSaver<BodyInput>('PUT', '/api/body', [['body'], ['overview']]);
export const useDeleteBody = () => useSaver<never>('DELETE', '/api/body', [['body'], ['overview']]);
export const useCreateRace = () => useSaver<RaceInput>('POST', '/api/races', [['races'], ['overview']]);
export const useUpdateRace = () => useSaver<RaceInput>('PUT', '/api/races', [['races'], ['overview']]);
export const useDeleteRace = () => useSaver<never>('DELETE', '/api/races', [['races'], ['overview']]);
export const useSaveSettings = () => useSaver<SettingsDTO>('PUT', '/api/settings', [['settings'], ['weather'], ['overview']]);
export const useSyncNow = () => useSaver<never>('POST', '/api/sync/run', [['overview'], ['analysis'], ['activities']]);
