import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the login check and the database with fakes
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  prisma: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    notification: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

import { POST } from '@/app/api/users/[id]/reset-password/route';
import { temporaryPassword } from '@/lib/passwords';

const reset = (id = 'trainee-1') =>
  POST(new Request(`http://localhost/api/users/${id}/reset-password`, { method: 'POST' }), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.resetAllMocks();
});

describe('temporaryPassword', () => {
  it('is 12 easy-to-read letters and digits (no 0/O, 1/l/I)', () => {
    expect(temporaryPassword()).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
  });

  it('is different every time', () => {
    const passwords = new Set(Array.from({ length: 200 }, () => temporaryPassword()));
    expect(passwords.size).toBe(200);
  });
});

describe('POST /api/users/[id]/reset-password', () => {
  it('needs a login', async () => {
    mocks.getSession.mockResolvedValue(null);
    expect((await reset()).status).toBe(401);
  });

  it('is for admins only', async () => {
    mocks.getSession.mockResolvedValue({ userId: 'trainee-2', role: 'MEMBER' });
    expect((await reset()).status).toBe(403);
    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  });

  describe('as an admin', () => {
    beforeEach(() => {
      mocks.getSession.mockResolvedValue({ userId: 'admin-1', role: 'ADMIN' });
    });

    it('answers 404 for an unknown user', async () => {
      mocks.prisma.user.findUnique.mockResolvedValue(null);
      expect((await reset('nobody')).status).toBe(404);
    });

    it("can't reset another admin's password", async () => {
      mocks.prisma.user.findUnique.mockResolvedValue({ id: 'admin-2', role: 'ADMIN' });
      expect((await reset('admin-2')).status).toBe(403);
      expect(mocks.prisma.user.update).not.toHaveBeenCalled();
    });

    it('sets a new password, logs the trainee out everywhere and tells them', async () => {
      mocks.prisma.user.findUnique.mockResolvedValue({ id: 'trainee-1', role: 'MEMBER' });

      const res = await reset('trainee-1');
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const { temporaryPassword: password } = await res.json();
      expect(password).toHaveLength(12);

      const { where, data } = mocks.prisma.user.update.mock.calls[0][0];
      expect(where).toEqual({ id: 'trainee-1' });
      expect(data.tokenVersion).toEqual({ increment: 1 });
      expect(data.passwordHash).not.toContain(password);
      expect(await bcrypt.compare(password, data.passwordHash)).toBe(true);

      expect(mocks.prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ userId: 'trainee-1', title: 'Password reset' }),
      });
      expect(mocks.prisma.$transaction).toHaveBeenCalledTimes(1);
    });
  });
});
