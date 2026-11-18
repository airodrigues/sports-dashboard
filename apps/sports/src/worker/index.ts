import { Hono } from 'hono';
import { accessMiddleware } from './auth/access';
import type { Env } from './env';
import { activityRoutes } from './routes/activities';
import { analysisRoutes } from './routes/analysis';
import { crudRoutes } from './routes/crud';
import { overviewRoutes } from './routes/overview';
import { syncRoutes } from './routes/sync';
import { weatherRoutes } from './routes/weather';
import { runOneUnit } from './sync/runner';

export const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', (c) => c.json({ ok: true }));
app.use('/api/*', accessMiddleware);
// Top-level navigation target for the PWA when the Access session expired: Access shows its login, then we go home.
app.get('/api/login', (c) => c.redirect('/', 302));
app.route('/api/sync', syncRoutes);
app.route('/api', weatherRoutes);
app.route('/api', overviewRoutes);
app.route('/api', analysisRoutes);
app.route('/api', activityRoutes);
app.route('/api', crudRoutes);
app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'internal' }, 500);
});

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
