import { describe, expect, it } from 'vitest';
import { deployPlan, parseDevVars, passwordChange, publishBlockers, secretsToPush, upsertDevVars } from '../../scripts/devvars';

describe('password change policy', () => {
  it('rotates the session secret by default so old sessions end', () => {
    const u = passwordChange({ SESSION_SECRET: 'old' }, { length: 16 });
    expect(u.SESSION_SECRET).toBeDefined();
    expect(u.SESSION_SECRET).not.toBe('old');
    expect(u.APP_PASSWORD_WEAK).toBe('0');
    expect(u.APP_PASSWORD_INITIAL).toBe('0');
  });

  it('keeps sessions only when asked, and flags short or initial passwords', () => {
    expect(passwordChange({ SESSION_SECRET: 'old' }, { length: 16, keepSessions: true }).SESSION_SECRET).toBeUndefined();
    expect(passwordChange({}, { length: 16, keepSessions: true }).SESSION_SECRET).toBeDefined();
    expect(passwordChange({}, { length: 9 }).APP_PASSWORD_WEAK).toBe('1');
    expect(passwordChange({}, { length: 9, initial: true }).APP_PASSWORD_INITIAL).toBe('1');
  });
});

describe('publishing', () => {
  const ok = { APP_PASSWORD_HASH: 'h', SESSION_SECRET: 's', APP_PASSWORD_WEAK: '0', APP_PASSWORD_INITIAL: '0' };
  it('refuses the initial password, a weak one (unless allowed), or a missing one', () => {
    expect(publishBlockers(ok, {})).toEqual([]);
    expect(publishBlockers({ ...ok, APP_PASSWORD_INITIAL: '1' }, { allowWeak: true })).toEqual(['initial']);
    expect(publishBlockers({ ...ok, APP_PASSWORD_WEAK: '1' }, {})).toEqual(['weak']);
    expect(publishBlockers({ ...ok, APP_PASSWORD_WEAK: '1' }, { allowWeak: true })).toEqual([]);
    expect(publishBlockers({}, {})).toEqual(['missing']);
  });

  it('applies remote migrations before deploying', () => {
    const plan = deployPlan(ok).map((s) => s.cmd);
    expect(plan[0]).toBe('pnpm exec vite build');
    const migrate = plan.indexOf('pnpm exec wrangler d1 migrations apply sports-db --remote');
    expect(migrate).toBeGreaterThan(0);
    expect(plan.at(-1)).toBe('pnpm exec wrangler deploy');
    expect(migrate).toBeLessThan(plan.length - 1);
    expect(plan).toContain('pnpm exec wrangler secret put APP_PASSWORD_HASH');
  });
});

describe('.dev.vars helpers', () => {
  const text = '# comentário\nGARMIN_PERSONAL_API_KEY=abc\nAPP_PASSWORD_HASH=old\n';

  it('parses KEY=value lines and ignores comments', () => {
    expect(parseDevVars(text)).toEqual({ GARMIN_PERSONAL_API_KEY: 'abc', APP_PASSWORD_HASH: 'old' });
  });

  it('replaces existing keys in place and appends new ones, keeping the rest', () => {
    const out = upsertDevVars(text, { APP_PASSWORD_HASH: 'pbkdf2$30000$a$b', SESSION_SECRET: 'xyz' });
    expect(out).toBe('# comentário\nGARMIN_PERSONAL_API_KEY=abc\nAPP_PASSWORD_HASH=pbkdf2$30000$a$b\nSESSION_SECRET=xyz\n');
  });

  it('pushes only production secrets that are set, never the test bypass', () => {
    expect(secretsToPush({ GARMIN_PERSONAL_API_KEY: 'k', APP_PASSWORD_HASH: 'h', SESSION_SECRET: 's', AUTH_BYPASS: 'true', OTHER: 'x' })).toEqual([
      'GARMIN_PERSONAL_API_KEY',
      'APP_PASSWORD_HASH',
      'SESSION_SECRET',
    ]);
    expect(secretsToPush({ APP_PASSWORD_HASH: 'h' })).toEqual(['APP_PASSWORD_HASH']);
  });
});
