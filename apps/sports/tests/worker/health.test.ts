import { exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';

it('GET /api/health', async () => {
  const r = await exports.default.fetch('http://x/api/health');
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: true });
});
