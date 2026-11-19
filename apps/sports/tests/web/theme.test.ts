import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.resolve(import.meta.dirname, '../../../../packages/ui/src/styles/tokens.css'), 'utf8');
const theme = css.slice(css.indexOf('@theme'), css.indexOf('}', css.indexOf('@theme')));

const light = css.slice(css.indexOf("[data-theme='light']"), css.indexOf('}', css.indexOf("[data-theme='light']")));

function token(name: string, block = theme): string {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  if (!m) throw new Error(`token ${name} not found`);
  return m[1]!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe('Zonas theme tokens', () => {
  it('uses the Zonas palette', () => {
    expect(token('--color-bg')).toBe('#18131f');
    expect(token('--color-surface')).toBe('#221c2c');
    expect(token('--color-raised')).toBe('#2a2336');
    expect(token('--color-ink-2')).toBe('#c2b8cf');
    expect(token('--color-accent')).toBe('#ff6a8d');
  });

  it('defines the zone gradient and the tile top line', () => {
    expect(css).toMatch(/--gradient-zones:\s*linear-gradient\(90deg,\s*#4c8df6,\s*#2ead6b 35%,\s*#e6a23c 68%,\s*#e0457b\)/);
    expect(css).toMatch(/\.tile::before\s*\{[^}]*var\(--gradient-zones\)/);
  });

  it('defines the brand gradient, purple to blue', () => {
    expect(css).toMatch(/--gradient-brand:\s*linear-gradient\(135deg,\s*#7c3aed,\s*#2563eb\)/);
  });

  it('keeps text readable', () => {
    const surface = token('--color-surface');
    expect(contrast(token('--color-ink'), surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(token('--color-ink-2'), surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('--color-ink-3'), surface)).toBeGreaterThanOrEqual(3);
  });

  it('staggers grid cards by 60 ms each, capped at 600 ms', () => {
    expect(css).toMatch(/\[data-animate='on'\] \.stagger > \*,\s*\[data-animate='on'\]\.stagger > \*\s*\{[^}]*animation: rise/);
    expect(css).toMatch(/\.stagger > :nth-child\(4\)\s*\{\s*animation-delay: 180ms/);
    expect(css).toMatch(/\.stagger > :nth-child\(n \+ 11\)\s*\{\s*animation-delay: 600ms/);
  });

  it('gates animations behind data-animate and reduced motion', () => {
    expect(css).toContain("[data-animate='on'] .anim-rise");
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{[^@]*animation: none/);
  });

  it('defines theme-aware text and track tokens in both themes', () => {
    for (const name of ['--color-good-ink', '--color-bad-ink', '--color-good-soft']) {
      expect(contrast(token(name), token('--color-surface'))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(name, light), token('--color-surface', light))).toBeGreaterThanOrEqual(4.5);
    }
    expect(theme).toMatch(/--color-track:/);
    expect(light).toMatch(/--color-track:/);
  });
});

describe('Gelo (light) theme', () => {
  it('uses soft ice grays, never pure white', () => {
    expect(token('--color-bg', light)).toBe('#e3e8ed');
    expect(token('--color-surface', light)).toBe('#f3f5f7');
    expect(token('--color-raised', light)).toBe('#eaeef2');
    expect(light).not.toMatch(/#fff(fff)?\b/i);
  });

  it('keeps text readable on the ice surface and background', () => {
    for (const bg of [token('--color-surface', light), token('--color-bg', light)]) {
      expect(contrast(token('--color-ink', light), bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(token('--color-ink-2', light), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token('--color-ink-3', light), bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(token('--color-accent', light), bg)).toBeGreaterThanOrEqual(3);
    }
  });
});
