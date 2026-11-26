import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncStatusDTO } from '../../src/shared/api-types';
import { AppShell, SyncPill } from '../../src/web/shell/AppShell';
import { DashboardPage } from '../../src/web/routes/pages';
import { validateDashboardSearch } from '../../src/web/search';

const stream = (over: Partial<SyncStatusDTO['streams'][number]>) => ({ stream: 'daily', backfillDone: true, progressPct: 100, reachedOn: null, lastRecentAt: null, lastError: null, ...over });

describe('AppShell', () => {
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => {})));
  afterEach(() => vi.unstubAllGlobals());

  it('has the four sections with the current one active', async () => {
    const root = createRootRoute({ component: () => <AppShell><Outlet /></AppShell> });
    const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>home</p> });
    const router = createRouter({ routeTree: root.addChildren([home]), history: createMemoryHistory({ initialEntries: ['/'] }) });
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByText('home');
    for (const name of ['Painel', 'Composição', 'Provas', 'Configurações']) expect(screen.getAllByRole('link', { name })[0]).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Painel' })[0]).toHaveClass('active');
    // Every screen: in the sidebar (wide screens) and in the bottom bar (phones).
    expect(screen.getAllByRole('button', { name: /Mudar para o tema/ })).toHaveLength(2);
    expect(container.querySelector('[data-brand-mark]')).not.toBeNull();
  });

  it('marks the current section with a solid block in the sidebar, with no side bar and no pink wash', async () => {
    const root = createRootRoute({ component: () => <AppShell><Outlet /></AppShell> });
    const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>home</p> });
    const router = createRouter({ routeTree: root.addChildren([home]), history: createMemoryHistory({ initialEntries: ['/'] }) });
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByText('home');
    const [sidebar] = screen.getAllByRole('navigation', { name: 'Seções' });
    const current = within(sidebar!).getByRole('link', { name: 'Painel' });
    expect(current.className).toContain('[&.active]:bg-ink');
    expect(current.className).toContain('[&.active]:text-on-ink');
    expect(container.innerHTML).not.toMatch(/inset_3px|bg-accent\/15/);
  });

  it('shortens the settings label on the phone bar only', async () => {
    const root = createRootRoute({ component: () => <AppShell><Outlet /></AppShell> });
    const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>home</p> });
    const router = createRouter({ routeTree: root.addChildren([home]), history: createMemoryHistory({ initialEntries: ['/'] }) });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByText('home');
    const [sidebar, bottom] = screen.getAllByRole('navigation', { name: 'Seções' });
    expect(within(bottom!).getByRole('link', { name: 'Ajustes' })).toHaveAttribute('href', '/config');
    expect(within(sidebar!).getByRole('link', { name: 'Configurações' })).toHaveAttribute('href', '/config');
    expect(screen.getAllByRole('link', { name: 'Configurações' })).toHaveLength(1);
  });

  it('draws the theme switch of the sidebar as a 40 px icon button', async () => {
    const root = createRootRoute({ component: () => <AppShell><Outlet /></AppShell> });
    const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>home</p> });
    const router = createRouter({ routeTree: root.addChildren([home]), history: createMemoryHistory({ initialEntries: ['/'] }) });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await screen.findByText('home');
    expect(screen.getAllByRole('button', { name: /Mudar para o tema/ })[0]).toHaveClass('size-10');
  });
});

describe('Painel layout', () => {
  beforeEach(() => vi.stubGlobal('fetch', () => new Promise(() => {})));
  afterEach(() => vi.unstubAllGlobals());

  it('opens with the race and today cards, above the training analysis', async () => {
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
    expect(heading.compareDocumentPosition(cardsPlaceholder) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    // hero, today and the five metric tiles: seven placeholders, so the analysis does not jump when they arrive
    const placeholders = [...container.querySelectorAll('.animate-pulse')].filter((el) => heading.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING);
    expect(placeholders).toHaveLength(7);
  });
});

describe('SyncPill', () => {
  it('shows last sync time and history progress', () => {
    render(
      <SyncPill
        sync={{
          authError: false,
          keyExpiresOn: null,
          streams: [stream({ lastRecentAt: '2026-11-18T21:51:00Z' }), stream({ stream: 'sleep', backfillDone: false, progressPct: 8, reachedOn: '2026-10-28', lastRecentAt: '2026-11-18T21:40:00Z' })],
        }}
      />,
    );
    expect(screen.getByText('Garmin conectado')).toBeInTheDocument();
    expect(screen.getByText(/Sincronizado às 18:51/)).toBeInTheDocument();
    expect(screen.getByText('Histórico: Sono desde 28/10/26')).toBeInTheDocument();
    expect(screen.getByText('etapa 2 de 2')).toBeInTheDocument();
  });

  it('names the stream being filled and how far back it reached, never a percentage', () => {
    const streams = ['activities', 'daily', 'sleep', 'hrv', 'body_battery', 'vo2max'].map((s) => stream({ stream: s, backfillDone: false, progressPct: 0 }));
    streams[0] = stream({ stream: 'activities', backfillDone: false, progressPct: 2, reachedOn: '2026-11-01' });
    const { rerender } = render(<SyncPill sync={{ authError: false, keyExpiresOn: null, streams }} />);
    expect(screen.getByText('Histórico: Atividades desde 01/11/26')).toBeInTheDocument();
    expect(screen.getByText('etapa 1 de 6')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    streams[0] = stream({ stream: 'activities', backfillDone: false, progressPct: 0, reachedOn: null });
    rerender(<SyncPill sync={{ authError: false, keyExpiresOn: null, streams }} />);
    expect(screen.getByText('Histórico: Atividades, começando')).toBeInTheDocument();
  });

  it('drops the history line once every stream is done', () => {
    render(<SyncPill sync={{ authError: false, keyExpiresOn: null, streams: [stream({ reachedOn: '2024-11-18' })] }} />);
    expect(screen.queryByText(/Histórico/)).not.toBeInTheDocument();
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
