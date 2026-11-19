import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncStatusDTO } from '../../src/shared/api-types';
import { AppShell, SyncPill } from '../../src/web/shell/AppShell';
import { DashboardPage } from '../../src/web/routes/pages';
import { validateDashboardSearch } from '../../src/web/search';

const stream = (over: Partial<SyncStatusDTO['streams'][number]>) => ({ stream: 'daily', backfillDone: true, progressPct: 100, lastRecentAt: null, lastError: null, ...over });

describe('AppShell', () => {
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => {})));
  afterEach(() => vi.unstubAllGlobals());

  it('has the four sections with the current one active', async () => {
    const root = createRootRoute({ component: () => <AppShell><Outlet /></AppShell> });
    const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>home</p> });
    const router = createRouter({ routeTree: root.addChildren([home]), history: createMemoryHistory({ initialEntries: ['/'] }) });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByText('home');
    for (const name of ['Painel', 'Composição', 'Provas', 'Configurações']) expect(screen.getAllByRole('link', { name })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Painel' })[0]).toHaveClass('active');
    // Every screen: in the sidebar (wide screens) and in the bottom bar (phones).
    expect(screen.getAllByRole('button', { name: /Mudar para o tema/ })).toHaveLength(2);  });
});

describe('Painel layout', () => {
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => {})));
  afterEach(() => vi.unstubAllGlobals());

  it('opens with the training analysis, above the race, weather and body cards', async () => {
    const root = createRootRoute({ component: () => <Outlet /> });
    const home = createRoute({ getParentRoute: () => root, path: '/', component: DashboardPage, validateSearch: validateDashboardSearch });
    const router = createRouter({ routeTree: root.addChildren([home]), history: createMemoryHistory({ initialEntries: ['/'] }) });
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    const heading = await screen.findByRole('heading', { name: 'Análise dos treinos' });
    const cardsPlaceholder = container.querySelector('.h-80')!;
    expect(cardsPlaceholder).not.toBeNull();
    expect(heading.compareDocumentPosition(cardsPlaceholder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('SyncPill', () => {
  it('shows last sync time and history progress', () => {
    render(
      <SyncPill
        sync={{
          authError: false,
          keyExpiresOn: null,
          streams: [stream({ lastRecentAt: '2026-11-18T21:51:00Z' }), stream({ stream: 'sleep', backfillDone: false, progressPct: 8, lastRecentAt: '2026-11-18T21:40:00Z' })],
        }}
      />,
    );
    expect(screen.getByText('Garmin conectado')).toBeInTheDocument();
    expect(screen.getByText(/Sincronizado às 18:51/)).toBeInTheDocument();
    expect(screen.getByText(/Histórico \d+%/)).toBeInTheDocument();
  });

  it('does not claim a connection before the status is known', () => {
    render(<SyncPill sync={undefined} />);
    expect(screen.queryByText('Garmin conectado')).not.toBeInTheDocument();
    expect(screen.getByText('Verificando a Garmin…')).toBeInTheDocument();
  });

  it('warns when the key was refused', () => {
    render(<SyncPill sync={{ authError: true, keyExpiresOn: null, streams: [stream({})] }} />);
    expect(screen.getByText('Chave da Garmin recusada')).toBeInTheDocument();
  });
});
