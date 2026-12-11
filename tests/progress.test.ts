import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the login check and the database with fakes
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  prisma: { user: { findUnique: vi.fn() }, task: { findMany: vi.fn() } },
}));
vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

import { GET } from '@/app/api/me/progress/route';
import { changeLabel, chartMax, dailyCounts, tasksToShow } from '@/lib/progress';

describe('dailyCounts', () => {
  // Local times, so the test passes in any time zone
  const today = new Date(2026, 11, 10, 9, 0);

  it('counts dates per day, oldest first, ending today', () => {
    const dates = [
      new Date(2026, 11, 10, 23, 59),
      new Date(2026, 11, 10, 0, 1),
      new Date(2026, 11, 9, 12, 0),
      new Date(2026, 11, 4, 8, 0),
    ];
    expect(dailyCounts(dates, 7, today)).toEqual([1, 0, 0, 0, 0, 1, 2]);
  });

  it('ignores dates outside the window', () => {
    const dates = [new Date(2026, 11, 3, 12, 0), new Date(2026, 11, 11, 9, 0)];
    expect(dailyCounts(dates, 7, today)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('works across the end of a month', () => {
    expect(dailyCounts([new Date(2026, 10, 30, 10, 0)], 3, new Date(2026, 11, 2, 10, 0))).toEqual([1, 0, 0]);
  });
});

describe('changeLabel', () => {
  it.each([
    [3, 2, '+50%'],
    [1, 2, '-50%'],
    [2, 2, '0%'],
    [0, 3, '-100%'],
    [0, 0, '0%'],
    [2, 0, 'New'],
  ])('%i this week vs %i before is %s', (now, before, label) => {
    expect(changeLabel(now, before)).toBe(label);
  });
});

describe('chartMax', () => {
  it.each([
    [[], 5],
    [[0, 0], 5],
    [[3, 1], 5],
    [[6], 10],
    [[10, 2], 10],
    [[11], 15],
  ])('%j gives an axis up to %i', (counts, max) => {
    expect(chartMax(counts as number[])).toBe(max);
  });
});

describe('tasksToShow', () => {
  const task = (id: string, status: string, dueDate: Date | null = null, completedAt: Date | null = null) =>
    ({ id, status, dueDate, completedAt });

  it('shows open tasks by due date (no date last), then the latest finished, up to 4', () => {
    const list = [
      task('done-old', 'DONE', null, new Date('2026-12-01')),
      task('no-date', 'TODO'),
      task('due-later', 'IN_PROGRESS', new Date('2026-12-20')),
      task('done-new', 'DONE', null, new Date('2026-12-09')),
      task('due-soon', 'REVIEW', new Date('2026-12-12')),
    ];
    expect(tasksToShow(list).map(t => t.id)).toEqual(['due-soon', 'due-later', 'no-date', 'done-new']);
  });
});

describe('GET /api/me/progress', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSession.mockResolvedValue({ userId: 'trainee-1', role: 'MEMBER' });
    mocks.prisma.user.findUnique.mockResolvedValue({ xp: 100, level: 2 });
    mocks.prisma.task.findMany.mockResolvedValue([]);
  });

  it('needs a login', async () => {
    mocks.getSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('reads only your own tasks', async () => {
    await GET();
    expect(mocks.prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { assigneeId: 'trainee-1' } }));
  });

  it('counts tasks and sends recent finish times, using the last update for tasks finished before completedAt existed', async () => {
    const now = Date.now();
    const daysAgo = (n: number) => new Date(now - n * 24 * 60 * 60 * 1000);
    const base = { dueDate: null, projectId: 'p1', project: { name: 'RLHF' } };
    mocks.prisma.task.findMany.mockResolvedValue([
      { ...base, id: 'a', title: 'A', status: 'DONE', completedAt: daysAgo(1), updatedAt: daysAgo(1) },
      { ...base, id: 'b', title: 'B', status: 'DONE', completedAt: null, updatedAt: daysAgo(2) },
      { ...base, id: 'c', title: 'C', status: 'DONE', completedAt: daysAgo(30), updatedAt: daysAgo(30) },
      { ...base, id: 'd', title: 'D', status: 'IN_PROGRESS', completedAt: null, updatedAt: daysAgo(0) },
    ]);

    const body = await (await GET()).json();
    expect(body).toMatchObject({ xp: 100, level: 2, total: 4, counts: { TODO: 0, IN_PROGRESS: 1, REVIEW: 0, DONE: 3 } });
    expect(body.completedAt).toEqual([daysAgo(1).toISOString(), daysAgo(2).toISOString()]);
    expect(body.tasks.map((t: { id: string }) => t.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(body.tasks[0]).toEqual({ id: 'd', title: 'D', status: 'IN_PROGRESS', dueDate: null, projectId: 'p1', projectName: 'RLHF' });
  });
});
