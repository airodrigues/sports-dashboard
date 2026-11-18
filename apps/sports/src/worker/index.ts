import { Hono } from 'hono';
import type { Env } from './env';
import { syncRoutes } from './routes/sync';
import { weatherRoutes } from './routes/weather';
import { runOneUnit } from './sync/runner';

export const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', (c) => c.json({ ok: true }));
app.route('/api/sync', syncRoutes);
app.route('/api', weatherRoutes);

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      runOneUnit(env).then((r) => {
        if (r.error) console.warn('sync', r.task, r.error);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
