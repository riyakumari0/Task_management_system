import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the login check and the database with fakes
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  prisma: {
    user: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    task: { groupBy: vi.fn(), findMany: vi.fn() },
  },
}));
vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

import { GET } from '@/app/api/reports/route';

const get = (query = '') => GET(new Request(`http://localhost/api/reports${query}`));
const csvLines = async (res: Response) => (await res.text()).trim().split('\r\n');

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/reports', () => {
  it('needs a login', async () => {
    mocks.getSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  describe('as a trainee', () => {
    beforeEach(() => {
      mocks.getSession.mockResolvedValue({ userId: 'trainee-1', role: 'MEMBER' });
      mocks.prisma.user.findUnique.mockResolvedValue({ xp: 150, level: 2 });
      mocks.prisma.task.findMany.mockResolvedValue([
        { title: 'Rate answers', status: 'DONE', dueDate: null, updatedAt: new Date('2026-12-01T10:00:00Z'), project: { name: 'RLHF' } },
        { title: 'Label images', status: 'IN_PROGRESS', dueDate: new Date('2026-12-20T00:00:00Z'), updatedAt: new Date('2026-12-02T10:00:00Z'), project: { name: 'Vision' } },
        { title: 'Check summaries', status: 'TODO', dueDate: null, updatedAt: new Date('2026-12-03T10:00:00Z'), project: { name: 'RLHF' } },
      ]);
    });

    it('reads only their own tasks, never the team data', async () => {
      await get();
      expect(mocks.prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { assigneeId: 'trainee-1' } }));
      expect(mocks.prisma.task.groupBy).not.toHaveBeenCalled();
      expect(mocks.prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('counts their tasks and completion rate', async () => {
      await expect((await get()).json()).resolves.toEqual({
        role: 'MEMBER',
        xp: 150,
        level: 2,
        tasks: { total: 3, TODO: 1, IN_PROGRESS: 1, REVIEW: 0, DONE: 1 },
        completionRate: 33,
      });
    });

    it('downloads their tasks as a CSV file', async () => {
      const res = await get('?format=csv');
      expect(res.headers.get('Content-Type')).toContain('text/csv');
      expect(res.headers.get('Content-Disposition')).toMatch(/^attachment; filename="astrotask-my-report-\d{4}-\d{2}-\d{2}\.csv"$/);
      const lines = await csvLines(res);
      expect(lines[0]).toBe('"Project","Task","Status","Due date","Last updated"');
      expect(lines[2]).toBe('"Vision","Label images","In progress","2026-12-20","2026-12-02"');
    });
  });

  describe('as an admin', () => {
    beforeEach(() => {
      mocks.getSession.mockResolvedValue({ userId: 'admin-1', role: 'ADMIN' });
      mocks.prisma.user.findMany.mockResolvedValue([
        { id: 't1', name: 'Asha', email: 'asha@example.com', xp: 200, level: 3 },
        { id: 't2', name: '=HYPERLINK("http://evil.example")', email: 'eve@example.com', xp: 0, level: 1 },
      ]);
      mocks.prisma.task.groupBy.mockResolvedValue([
        { assigneeId: 't1', status: 'DONE', _count: { _all: 4 } },
        { assigneeId: 't1', status: 'REVIEW', _count: { _all: 1 } },
        { assigneeId: null, status: 'TODO', _count: { _all: 3 } },
      ]);
      mocks.prisma.user.count.mockResolvedValue(2);
    });

    it('sums the whole team, including unassigned tasks', async () => {
      await expect((await get()).json()).resolves.toEqual({
        role: 'ADMIN',
        trainees: 2,
        pendingApprovals: 2,
        tasks: { total: 8, TODO: 3, IN_PROGRESS: 0, REVIEW: 1, DONE: 4 },
        completionRate: 50,
      });
    });

    it('downloads one CSV row per trainee, with formulas made harmless', async () => {
      expect(await csvLines(await get('?format=csv'))).toEqual([
        '"Name","Email","Level","XP","Tasks assigned","To do","In progress","Review","Done","Completion %"',
        '"Asha","asha@example.com","3","200","5","0","0","1","4","80"',
        `"'=HYPERLINK(""http://evil.example"")","eve@example.com","1","0","0","0","0","0","0","0"`,
      ]);
    });
  });
});
