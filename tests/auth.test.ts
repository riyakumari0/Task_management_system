import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the cookie store and the database with fakes
const mocks = vi.hoisted(() => ({ cookieGet: vi.fn(), cookieSet: vi.fn(), findUnique: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: mocks.cookieGet, set: mocks.cookieSet }) }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));

import { createSession, decrypt, encrypt, getSession } from '@/lib/auth';

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('JWT_SECRET', 'a'.repeat(32));
});

describe('session tokens', () => {
  it('carry the user id and role', async () => {
    const token = await encrypt({ userId: 'u1', role: 'MEMBER' });
    await expect(decrypt(token)).resolves.toMatchObject({ userId: 'u1', role: 'MEMBER' });
  });

  it('refuse to work without a strong JWT_SECRET', async () => {
    vi.stubEnv('JWT_SECRET', 'too-short');
    await expect(encrypt({ userId: 'u1', role: 'MEMBER' })).rejects.toThrow(/JWT_SECRET/);
    vi.stubEnv('JWT_SECRET', '');
    await expect(encrypt({ userId: 'u1', role: 'MEMBER' })).rejects.toThrow(/JWT_SECRET/);
  });

  it('are rejected when someone edits the role inside', async () => {
    const [header, , signature] = (await encrypt({ userId: 'u1', role: 'MEMBER' })).split('.');
    const forged = [header, b64({ userId: 'u1', role: 'ADMIN' }), signature].join('.');
    await expect(decrypt(forged)).rejects.toThrow();
  });

  it('are rejected when signed with a different secret', async () => {
    const token = await encrypt({ userId: 'u1', role: 'ADMIN' });
    vi.stubEnv('JWT_SECRET', 'b'.repeat(32));
    await expect(decrypt(token)).rejects.toThrow();
  });

  it('are rejected when unsigned (alg "none")', async () => {
    const unsigned = [b64({ alg: 'none', typ: 'JWT' }), b64({ userId: 'u1', role: 'ADMIN' }), ''].join('.');
    await expect(decrypt(unsigned)).rejects.toThrow();
  });
});

describe('createSession', () => {
  it('sets an HTTP-only cookie that records the token version', async () => {
    await createSession('u1', 'MEMBER', 3);
    const [name, token, options] = mocks.cookieSet.mock.calls[0];
    expect(name).toBe('session');
    expect(options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' });
    await expect(decrypt(token)).resolves.toMatchObject({ userId: 'u1', role: 'MEMBER', ver: 3 });
  });
});

describe('getSession', () => {
  const loginAs = async (role: string, ver?: number) => {
    mocks.cookieGet.mockReturnValue({ value: await encrypt({ userId: 'u1', role, ver }) });
  };

  it('returns null without a session cookie', async () => {
    await expect(getSession()).resolves.toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it('returns null for a broken cookie', async () => {
    mocks.cookieGet.mockReturnValue({ value: 'not-a-token' });
    await expect(getSession()).resolves.toBeNull();
  });

  it('takes the role from the database, so a demoted admin loses access at once', async () => {
    await loginAs('ADMIN');
    mocks.findUnique.mockResolvedValue({ id: 'u1', role: 'MEMBER', isApproved: true, tokenVersion: 0 });
    await expect(getSession()).resolves.toEqual({ userId: 'u1', role: 'MEMBER' });
  });

  it('returns null once the user is removed', async () => {
    await loginAs('MEMBER');
    mocks.findUnique.mockResolvedValue(null);
    await expect(getSession()).resolves.toBeNull();
  });

  it('returns null while the account waits for approval', async () => {
    await loginAs('MEMBER');
    mocks.findUnique.mockResolvedValue({ id: 'u1', role: 'MEMBER', isApproved: false, tokenVersion: 0 });
    await expect(getSession()).resolves.toBeNull();
  });

  it('ends every older login after a password reset', async () => {
    await loginAs('MEMBER');
    mocks.findUnique.mockResolvedValue({ id: 'u1', role: 'MEMBER', isApproved: true, tokenVersion: 1 });
    await expect(getSession()).resolves.toBeNull();
  });

  it('accepts a login made after the reset', async () => {
    await loginAs('MEMBER', 1);
    mocks.findUnique.mockResolvedValue({ id: 'u1', role: 'MEMBER', isApproved: true, tokenVersion: 1 });
    await expect(getSession()).resolves.toEqual({ userId: 'u1', role: 'MEMBER' });
  });
});
