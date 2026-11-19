import { Hono } from 'hono';
import { noStore, sessionMiddleware } from './auth/middleware';
import type { Env } from './env';
import { activityRoutes } from './routes/activities';
import { analysisRoutes } from './routes/analysis';
import { loginRoutes, sessionRoutes } from './routes/auth';
import { passkeyLoginRoutes, passkeySessionRoutes } from './routes/passkey';
import { crudRoutes } from './routes/crud';
import { financeRoutes } from './routes/finance';
import { overviewRoutes } from './routes/overview';
import { syncRoutes } from './routes/sync';
import { weatherRoutes } from './routes/weather';
import { runOneUnit } from './sync/runner';

export const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', noStore);
app.get('/api/health', (c) => c.json({ ok: true }));
// Public: health and the login itself. Everything registered after the middleware needs a session.
app.route('/api/auth', loginRoutes);
app.route('/api/auth/passkey', passkeyLoginRoutes);
app.use('/api/*', sessionMiddleware);
app.route('/api/auth', sessionRoutes);
app.route('/api/auth', passkeySessionRoutes);
app.route('/api/sync', syncRoutes);
app.route('/api', weatherRoutes);
app.route('/api', overviewRoutes);
app.route('/api', analysisRoutes);
app.route('/api', activityRoutes);
app.route('/api', crudRoutes);
app.route('/api', financeRoutes);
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
