import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BodyDTO, ImportRow } from '../../src/shared/api-types';
import { FitdaysImport, previewImport } from '../../src/web/features/body/FitdaysImport';
import { FITDAYS_HEADER, fullRow, makeXls, oldRow } from '../shared/fitdays/make-xls';

const dto = (measuredAt: string, source: 'manual' | 'fitdays'): BodyDTO => ({ id: Math.random(), measuredAt, weightKg: 71, source, extras: null, note: null } as BodyDTO);
const imp = (measuredAt: string): ImportRow => ({ measuredAt, weightKg: 71, extras: { ranges: {} } } as ImportRow);

afterEach(() => vi.unstubAllGlobals());

describe('previewImport', () => {
  it('counts fresh, enrich (manual within 30 min) and skip, plus the date span', () => {
    const existing = [dto('2026-11-01T07:00', 'fitdays'), dto('2026-11-13T08:00', 'manual')];
    const p = previewImport([imp('2026-11-01T07:00'), imp('2026-11-06T07:17'), imp('2026-11-13T08:10')], existing);
    expect(p).toEqual({ fresh: 1, enrich: 1, skip: 1, from: '2026-11-01T07:00', to: '2026-11-13T08:10' });
  });

  it('skips an imported minute even with a manual row 20 min away', () => {
    const existing = [dto('2026-11-13T08:00', 'fitdays'), dto('2026-11-13T08:20', 'manual')];
    expect(previewImport([imp('2026-11-13T08:00')], existing)).toMatchObject({ fresh: 0, enrich: 0, skip: 1 });
  });
});

describe('FitdaysImport', () => {
  const wrap = (existing: BodyDTO[] = []) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FitdaysImport existing={existing} />
      </QueryClientProvider>,
    );
  const choose = (bytes: Uint8Array, name: string) =>
    fireEvent.change(screen.getByLabelText('Escolher arquivo'), { target: { files: [new File([bytes as BlobPart], name)] } });

  it('shows the preview and posts only after the click', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ inserted: 3, enriched: 0, skipped: 0 }), { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    wrap();
    choose(makeXls([FITDAYS_HEADER, oldRow('12:01 04/11/2020', '82.9', '18.9'), oldRow('21:37 11/11/2020', '83.5', '19.0'), fullRow('08:10 13/11/2026')]), 'Fitdays.csv');
    expect(await screen.findByText(/3 medições no arquivo · 3 novas/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Importar 3 medições' }));
    expect(await screen.findByText('Importadas 3 medições.')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/body/import');
    expect(JSON.parse(String(init.body)).rows).toHaveLength(3);
  });

  it('disables the button when there is nothing new', async () => {
    vi.stubGlobal('fetch', vi.fn());
    wrap([dto('2026-11-13T08:10', 'fitdays')]);
    choose(makeXls([FITDAYS_HEADER, fullRow('08:10 13/11/2026')]), 'Fitdays.csv');
    expect(await screen.findByText(/1 medição no arquivo · 0 novas · 0 completadas · 1 já registrada /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar 0 medições' })).toBeDisabled();
  });

  it('tells a refused file apart from a connection failure', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{"error":"invalid"}', { status: 400 }))));
    wrap();
    choose(makeXls([FITDAYS_HEADER, fullRow('08:10 13/11/2026')]), 'Fitdays.csv');
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 1 medição' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('O servidor recusou os dados deste arquivo'));
  });

  it('clears an old error after a successful import', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(new Response(JSON.stringify({ inserted: 1, enriched: 0, skipped: 0 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    wrap();
    choose(makeXls([FITDAYS_HEADER, fullRow('08:10 13/11/2026')]), 'Fitdays.csv');
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 1 medição' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Verifique a conexão'));
    fireEvent.click(screen.getByRole('button', { name: 'Importar 1 medição' }));
    expect(await screen.findByText('Importada 1 medição.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the format error for a PDF and posts nothing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    wrap();
    choose(new TextEncoder().encode('%PDF-1.4\n'), 'relatorio.pdf');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('não parece ser uma exportação do Fitdays'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
