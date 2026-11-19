import '@fontsource-variable/archivo/standard.css';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { persister, queryClient } from './query';
import { BodyPage, DashboardPage, FinancePage, RacesPage, SettingsPage } from './routes/pages';
import { validateDashboardSearch } from './search';
import { AuthGate } from './auth/AuthGate';
import { AppShell } from './shell/AppShell';

function OfflineNotice() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    addEventListener('online', on);
    addEventListener('offline', off);
    return () => {
      removeEventListener('online', on);
      removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  const at = queryClient.getQueryState(['overview'])?.dataUpdatedAt;
  const hhmm = at ? new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(at) : null;
  return (
    <p role="status" className="rounded-[var(--radius-control)] border border-line-strong bg-raised px-4 py-2 text-sm text-ink-2">
      Sem conexão. {hhmm ? `Mostrando dados de ${hhmm}.` : 'Mostrando os últimos dados salvos.'}
    </p>
  );
}

/** Session gone (sign-out, expiry, password change): health data must not stay on this device. */
function wipeLocalData() {
  queryClient.clear();
  void persister.removeClient();
  try {
    localStorage.removeItem('sports-rhr');
  } catch {
    /* storage unavailable */
  }
}

const rootRoute = createRootRoute({
  component: () => (
    <AuthGate onSignedIn={() => void queryClient.invalidateQueries()} onSignedOut={wipeLocalData}>
      <AppShell>
        <OfflineNotice />
        <Outlet />
      </AppShell>
    </AuthGate>
  ),
});

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: DashboardPage, validateSearch: validateDashboardSearch }),
  createRoute({ getParentRoute: () => rootRoute, path: '/composicao', component: BodyPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/provas', component: RacesPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/financeiro', component: FinancePage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/config', component: SettingsPage }),
]);

const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 7 * 24 * 3600_000 }}>
      <RouterProvider router={router} />
    </PersistQueryClientProvider>
  </StrictMode>,
);
