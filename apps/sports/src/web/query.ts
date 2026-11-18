import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { del, get, set } from 'idb-keyval';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { gcTime: 7 * 24 * 3600_000, retry: 1, refetchOnWindowFocus: true } },
});

/** Last-seen API data survives reloads and offline starts (spec §10.5). */
export const persister = createAsyncStoragePersister({
  storage: { getItem: (k) => get(k), setItem: (k, v) => set(k, v), removeItem: (k) => del(k) },
  key: 'sports-query-cache',
});
