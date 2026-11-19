import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeChoice, ThemeToggle } from '../../src/web/features/settings/ThemeChoice';
import { applyTheme, readTheme, saveTheme } from '../../src/web/lib/theme';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe('theme choice', () => {
  it('defaults to dark and remembers the choice on this device', () => {
    expect(readTheme()).toBe('dark');
    saveTheme('light');
    expect(readTheme()).toBe('light');
  });

  it('falls back to dark when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(() => saveTheme('light')).not.toThrow();
    expect(readTheme()).toBe('dark');
  });

  it('applies the light theme to the page and the browser bar', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
    applyTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(meta.content).toBe('#e3e8ed');
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(meta.content).toBe('#18131f');
    meta.remove();
  });
});

describe('appearance setting', () => {
  it('switches to Gelo and back, and remembers it', async () => {
    render(<ThemeChoice />);
    fireEvent.click(screen.getByRole('radio', { name: 'Gelo (claro)' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(readTheme()).toBe('light');
    expect(screen.getByRole('radio', { name: 'Gelo (claro)' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readTheme()).toBe('dark');
  });
});

describe('theme button', () => {
  it('toggles between dark and Gelo, and the setting follows', () => {
    render(
      <>
        <ThemeToggle />
        <ThemeChoice />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mudar para o tema claro' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(screen.getByRole('radio', { name: 'Gelo (claro)' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Mudar para o tema escuro' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(readTheme()).toBe('dark');
  });
});

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });
}

describe('screens follow the theme', () => {
  it('use tokens instead of colors that only work on dark', () => {
    const offenders = files(path.resolve(import.meta.dirname, '../../src/web'))
      .filter((f) => !f.includes(`${path.sep}pulse${path.sep}`))
      .filter((f) => /#5fd393|#fb7185|#a7f3d0|rgb\(255 255 255/i.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
