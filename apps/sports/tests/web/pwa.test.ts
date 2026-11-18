import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Reads the production build: run `pnpm build` first (the test command does).
const dist = path.resolve(import.meta.dirname, '../../dist/client');

describe('pwa build', () => {
  it('index.html manifest link has crossorigin=use-credentials', () => {
    const html = readFileSync(path.join(dist, 'index.html'), 'utf8');
    expect(html).toMatch(/<link rel="manifest" href="\/manifest\.webmanifest" crossorigin="use-credentials">/);
  });

  it('manifest is standalone with dark theme and maskable icon', () => {
    const m = JSON.parse(readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
    expect(m).toMatchObject({ display: 'standalone', theme_color: '#09090b', background_color: '#09090b', start_url: '/', lang: 'pt-BR' });
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
    for (const i of m.icons) expect(existsSync(path.join(dist, i.src))).toBe(true);
  });

  it('service worker exists and does not cache /api', () => {
    const sw = readFileSync(path.join(dist, 'sw.js'), 'utf8');
    expect(sw).toMatch(/api/);
    expect(sw).toMatch(/denylist|navigateFallbackDenylist/);
  });
});
