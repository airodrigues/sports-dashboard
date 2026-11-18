import { describe, expect, it } from 'vitest';
import { parseDevVars, secretsToPush, upsertDevVars } from '../../scripts/devvars';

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
