import { describe, it, expect, afterEach } from 'vitest';
import { isAuthed, passwordEnabled } from '../src/server/auth';

const req = (cookie?: string) => ({ headers: cookie ? { cookie } : {} }) as any;

describe('password protection', () => {
  afterEach(() => { delete process.env.P100_PASSWORD; });
  it('is open when no password is set', () => {
    delete process.env.P100_PASSWORD;
    expect(passwordEnabled()).toBe(false);
    expect(isAuthed(req())).toBe(true);
  });
  it('rejects missing and forged cookies when a password is set', () => {
    process.env.P100_AUTH_SECRET = 'test-secret';
    process.env.P100_PASSWORD = 'correct-horse';
    expect(isAuthed(req())).toBe(false);
    expect(isAuthed(req('p100auth=deadbeef'))).toBe(false);
    expect(isAuthed(req('other=1; p100auth=' + 'a'.repeat(64)))).toBe(false);
  });
});
