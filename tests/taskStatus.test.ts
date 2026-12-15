import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PATCH } from '@/app/api/tasks/[id]/route';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

vi.mock('@/lib/auth', () => ({
  getSession: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    task: { findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
}));

describe('Repeated task status updates', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(getSession).mockResolvedValue({
      userId: 'user-1',
      role: 'TRAINEE',
    } as NonNullable<Awaited<ReturnType<typeof getSession>>>);
  });

  it.each(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'])(
    'skips redundant writes for %s',
    async (status) => {
      const task = {
        id: 'task-1',
        assigneeId: 'user-1',
        status,
        xpAwarded: status === 'DONE',
        completedAt: status === 'DONE'
          ? new Date('2026-12-10T10:00:00Z')
          : null,
      };

      vi.mocked(prisma.task.findUnique).mockResolvedValue(
        task as NonNullable<
          Awaited<ReturnType<typeof prisma.task.findUnique>>
        >
      );

      const request = new Request(
        'http://localhost/api/tasks/task-1',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }
      );

      const response = await PATCH(request, {
        params: Promise.resolve({ id: 'task-1' }),
      });

      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.task.status).toBe(status);
      expect(body.xpAwarded).toBe(0);
      expect(body.task.completedAt).toBe(
        task.completedAt?.toISOString() ?? null
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    }
  );
});
