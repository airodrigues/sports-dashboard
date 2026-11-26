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

/** A token as a theme block sees it: its own value, or the one from @theme when both themes share it. */
function resolve(name: string, block: string): string {
  return new RegExp(`${name}:\\s*#[0-9a-fA-F]{6}`).test(block) ? token(name, block) : token(name);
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

const GROUNDS = ['--color-bg', '--color-surface', '--color-raised'];
const TEXT = ['--color-ink', '--color-ink-2', '--color-ink-3', '--color-accent', '--color-good-ink', '--color-warn-ink', '--color-bad-ink', '--color-calm-ink'];
const TONES = ['blue', 'green', 'amber', 'violet', 'pink', 'calm'] as const;
type ThemeName = 'dark' | 'light';
const blockOf = (t: ThemeName) => (t === 'light' ? light : theme);

/** The background of a colored tile: `--tone-mix` of the tone over the surface, mixed in sRGB like color-mix(in srgb, …). */
function wash(tone: (typeof TONES)[number], t: ThemeName): string {
  const rule = new RegExp(`^\\.tone-${tone}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  if (!rule) throw new Error(`.tone-${tone} not found`);
  const toneVar = /--tone:\s*var\((--color-[a-z0-9-]+)\)/.exec(rule[1]!)?.[1];
  if (!toneVar) throw new Error(`.tone-${tone} has no --tone`);
  const base = /--tone-mix:\s*(\d+)%/.exec(/^\.tile-tone\s*\{([^}]*)\}/m.exec(css)?.[1] ?? '')?.[1];
  const own = /--tone-mix:\s*(\d+)%/.exec(rule[1]!)?.[1];
  const inLight = new RegExp(`^\\[data-theme='light'\\] \\.tone-${tone}\\s*\\{[^}]*--tone-mix:\\s*(\\d+)%`, 'm').exec(css)?.[1];
  const mix = Number((t === 'light' ? inLight : undefined) ?? own ?? base) / 100;
  const fg = resolve(toneVar, blockOf(t));
  const bg = resolve('--color-surface', blockOf(t));
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(ch(fg, i) * mix + ch(bg, i) * (1 - mix)).toString(16).padStart(2, '0')).join('')}`;
}

describe('Zonas theme tokens', () => {
  it('uses the Zonas palette', () => {
    expect(token('--color-bg')).toBe('#18131f');
    expect(token('--color-surface')).toBe('#221c2c');
    expect(token('--color-raised')).toBe('#2a2336');
    expect(token('--color-ink-2')).toBe('#c2b8cf');
    expect(token('--color-accent')).toBe('#ff6a8d');
  });

  it('builds the zone gradient from tokens and drops the tile line and the purple brand', () => {
    expect(css).toMatch(/--zone-stops:\s*var\(--color-z2\),\s*var\(--color-z3\) 35%,\s*var\(--color-zone-amber\) 68%,\s*var\(--color-z5\)/);
    expect(css).toMatch(/--gradient-zones:\s*linear-gradient\(90deg,\s*var\(--zone-stops\)\)/);
    expect(css).not.toMatch(/\.tile::before/);
    expect(css).not.toMatch(/--gradient-brand/);
  });

  it('leaves no screen pointing at the removed brand gradient', () => {
    const shell = readFileSync(path.resolve(import.meta.dirname, '../../src/web/shell/AppShell.tsx'), 'utf8');
    expect(shell).not.toContain('gradient-brand');
    expect(shell).toContain('linear-gradient(135deg, var(--zone-stops))');
  });

  it('keeps every text token at 4.5:1 on the three grounds, in both themes', () => {
    for (const block of [theme, light]) for (const t of TEXT) for (const g of GROUNDS) expect(contrast(resolve(t, block), resolve(g, block)), `${t} on ${g}`).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the focus ring at 3:1 and the hero ink at 4.5:1 on every zone stop', () => {
    for (const block of [theme, light]) for (const g of GROUNDS) expect(contrast(resolve('--color-focus', block), resolve(g, block))).toBeGreaterThanOrEqual(3);
    for (const z of ['--color-z2', '--color-z3', '--color-zone-amber', '--color-z5']) expect(contrast(token('--color-on-zones'), token(z))).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps status text at 4.5:1 on every colored tile, in both themes', () => {
    for (const t of ['dark', 'light'] as const)
      for (const tone of TONES)
        for (const ink of ['--color-ink-2', '--color-good-ink', '--color-warn-ink', '--color-bad-ink', '--color-calm-ink'])
          expect(contrast(resolve(ink, blockOf(t)), wash(tone, t)), `${ink} on ${tone} (${t})`).toBeGreaterThanOrEqual(4.5);
  });

  it('sizes the big numbers and the page title for phone and desktop', () => {
    for (const cls of ['num-hero', 'num-tone', 'num-kpi', 'page-title']) expect(css).toMatch(new RegExp(`^\\.${cls}\\s*\\{`, 'm'));
    const desktop = css.slice(css.indexOf('@media (width >= 64rem)'));
    expect(desktop).toMatch(/\.num-hero\s*\{\s*font-size: 72px/);
    expect(desktop).toMatch(/\.num-tone\s*\{\s*font-size: 60px/);
    // A KPI number never outgrows its tile: 44 px at most, less in a narrow tile (15% of the tile's width).
    expect(desktop).toMatch(/\.num-kpi\s*\{\s*font-size: min\(44px, 15cqi\)/);
    expect(desktop).toMatch(/\.page-title\s*\{\s*font-size: 64px/);
  });

  it('paints the hero with the zone gradient and one dark ink', () => {
    expect(css).toMatch(/\.tile-hero,\s*\.hero-band\s*\{[^}]*linear-gradient\(120deg,\s*var\(--zone-stops\)\)[^}]*color: var\(--color-on-zones\)/);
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
  it('softens Gelo', () => {
    expect(token('--color-bg', light)).toBe('#d2d8df');
    expect(token('--color-surface', light)).toBe('#e4e8ec');
    expect(token('--color-raised', light)).toBe('#dbe0e6');
  });

  it('keeps text readable on the ice surface and background', () => {
    for (const bg of [token('--color-surface', light), token('--color-bg', light)]) {
      expect(contrast(token('--color-ink', light), bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(token('--color-ink-2', light), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token('--color-ink-3', light), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token('--color-accent', light), bg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
