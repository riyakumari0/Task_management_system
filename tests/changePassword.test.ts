import bcrypt from 'bcryptjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the login helpers and the database with fakes
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  createSession: vi.fn(),
  prisma: { user: { findUnique: vi.fn(), update: vi.fn() } },
}));
vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession, createSession: mocks.createSession, MIN_PASSWORD_LENGTH: 8 }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

import { POST } from '@/app/api/auth/change-password/route';

const CURRENT = 'current-pass-1';
let currentHash = '';

const change = (body: unknown) =>
  POST(new Request('http://localhost/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));

const errorOf = async (res: Response) => (await res.json()).error as string;

beforeAll(async () => {
  currentHash = await bcrypt.hash(CURRENT, 4); // low cost keeps the test fast
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue({ userId: 'u1', role: 'MEMBER' });
  mocks.prisma.user.findUnique.mockResolvedValue({ passwordHash: currentHash });
  mocks.prisma.user.update.mockResolvedValue({ id: 'u1', role: 'MEMBER', tokenVersion: 5 });
});

describe('POST /api/auth/change-password', () => {
  it('needs a login', async () => {
    mocks.getSession.mockResolvedValue(null);
    expect((await change({ currentPassword: CURRENT, newPassword: 'brand-new-pass' })).status).toBe(401);
  });

  it.each([
    ['missing fields', {}, /missing/i],
    ['a new password under 8 characters', { currentPassword: CURRENT, newPassword: 'short' }, /at least 8/],
    ['a new password over 72 bytes', { currentPassword: CURRENT, newPassword: 'x'.repeat(73) }, /too long/],
    ['the same password again', { currentPassword: CURRENT, newPassword: CURRENT }, /different/],
    ['a wrong current password', { currentPassword: 'wrong-pass-1', newPassword: 'brand-new-pass' }, /incorrect/],
  ])('refuses %s', async (_case, body, message) => {
    const res = await change(body);
    expect(res.status).toBe(400);
    expect(await errorOf(res)).toMatch(message);
    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it('saves only a hash of the new password and logs out other devices', async () => {
    const res = await change({ currentPassword: CURRENT, newPassword: 'brand-new-pass' });
    expect(res.status).toBe(200);

    const { where, data } = mocks.prisma.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: 'u1' });
    expect(data.tokenVersion).toEqual({ increment: 1 });
    expect(data.passwordHash).not.toContain('brand-new-pass');
    expect(await bcrypt.compare('brand-new-pass', data.passwordHash)).toBe(true);
  });

  it('keeps this device logged in with the new token version', async () => {
    await change({ currentPassword: CURRENT, newPassword: 'brand-new-pass' });
    expect(mocks.createSession).toHaveBeenCalledWith('u1', 'MEMBER', 5);
  });
});
