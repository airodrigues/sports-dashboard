import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { LayoutChoice } from '../../src/web/features/settings/LayoutChoice';
import { layoutFor, parseLayouts } from '../../src/web/lib/layout';

afterEach(() => vi.unstubAllGlobals());

it('defaults to Gazeta and ignores invalid or unknown preferences', () => {
  for (const value of [null, '{', 'null', '{"default":"x","areas":{"fin":"bad"}}']) {
    expect(layoutFor(parseLayouts(value), '/financeiro')).toBe('gazeta');
  }
});

it('preserves explicit choices when the general layout changes', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, v: string) => store.set(key, v),
  });
  render(<LayoutChoice />);
  fireEvent.change(screen.getByLabelText('Financeiro'), { target: { value: 'zonas' } });
  fireEvent.click(screen.getByRole('radio', { name: /Órbita/ }));
  const prefs = parseLayouts(store.get('sports-layouts') ?? null);
  expect(layoutFor(prefs, '/financeiro')).toBe('zonas');
  expect(layoutFor(prefs, '/composicao')).toBe('orbita');
  expect(layoutFor(prefs, '/')).toBe('orbita');
  fireEvent.change(screen.getByLabelText('Financeiro'), { target: { value: '' } });
  expect(layoutFor(parseLayouts(store.get('sports-layouts') ?? null), '/financeiro')).toBe('orbita');
  expect(store.has('sports-theme')).toBe(false);
});

it('keeps a layout for this session when storage is blocked', () => {
  const blocked = () => {
    throw Error('unavailable');
  };
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
  render(<LayoutChoice />);
  fireEvent.click(screen.getByRole('radio', { name: 'Pista' }));
  expect(screen.getByRole('radio', { name: 'Pista' })).toBeChecked();
});
