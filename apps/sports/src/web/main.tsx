import '@fontsource-variable/archivo/standard.css';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider } from '@tanstack/react-router';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { persister, queryClient } from './query';
import { BodyPage, DashboardPage, RacesPage, SettingsPage } from './routes/pages';
import { validateDashboardSearch } from './search';

const NAV = [
  { to: '/', label: 'Painel' },
  { to: '/composicao', label: 'Composição' },
  { to: '/provas', label: 'Provas' },
  { to: '/config', label: 'Configurações' },
] as const;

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

const rootRoute = createRootRoute({
  component: () => (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-5 px-4 pt-4 pb-24 md:px-8 md:pt-6 md:pb-10">
      <nav aria-label="Seções" className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
        <span className="mr-3 font-semibold" style={{ fontVariationSettings: "'wdth' 75" }}>
          Sports
        </span>
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className="min-h-11 content-center rounded-full px-3 text-sm whitespace-nowrap text-ink-2 hover:text-ink [&.active]:bg-raised [&.active]:text-ink"
            activeOptions={{ exact: true, includeSearch: false }}
          >
            {n.label}
          </Link>
        ))}
      </nav>
      <OfflineNotice />
      <Outlet />
    </div>
  ),
});

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: DashboardPage, validateSearch: validateDashboardSearch }),
  createRoute({ getParentRoute: () => rootRoute, path: '/composicao', component: BodyPage }),
  createRoute({ getParentRoute: () => rootRoute, path: '/provas', component: RacesPage }),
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
