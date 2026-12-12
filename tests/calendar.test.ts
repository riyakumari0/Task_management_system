import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the login check and the database with fakes
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  prisma: { task: { findMany: vi.fn() } },
}));
vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

import { GET } from '@/app/api/calendar/route';
import { dayKey, dueKey, formatDueDate, isOverdue, parseDueDate, tasksForDay, upcomingDays } from '@/lib/calendar';

// Local times, so these pass in any time zone
const today = new Date(2026, 11, 12, 15, 30);
const due = (day: string) => `${day}T00:00:00.000Z`; // how a due date from <input type="date"> is saved

describe('date keys', () => {
  it('dayKey uses the local calendar day', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('dueKey and formatDueDate keep the saved calendar day', () => {
    expect(dueKey(due('2026-12-20'))).toBe('2026-12-20');
    expect(formatDueDate(due('2026-12-20'))).toBe('20 Dec');
  });

  it('isOverdue is true only for days before today', () => {
    expect(isOverdue(due('2026-12-11'), today)).toBe(true);
    expect(isOverdue(due('2026-12-12'), today)).toBe(false);
    expect(isOverdue(due('2026-12-13'), today)).toBe(false);
  });
});

describe('upcomingDays', () => {
  it('starts today and runs into the next month and year', () => {
    expect(upcomingDays(3, new Date(2026, 11, 30, 18, 0)).map(dayKey)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});

describe('tasksForDay', () => {
  const tasks = [
    { id: 'late', dueDate: due('2026-12-10') },
    { id: 'today', dueDate: due('2026-12-12') },
    { id: 'monday', dueDate: due('2026-12-14') },
  ];

  it('lists overdue tasks first, then those due today', () => {
    expect(tasksForDay(tasks, today, today).map(t => t.id)).toEqual(['late', 'today']);
  });

  it('lists only that day for other days', () => {
    expect(tasksForDay(tasks, new Date(2026, 11, 14), today).map(t => t.id)).toEqual(['monday']);
    expect(tasksForDay(tasks, new Date(2026, 11, 13), today)).toEqual([]);
  });
});

describe('parseDueDate', () => {
  it.each([undefined, null, ''])('treats %j as no due date', (value) => {
    expect(parseDueDate(value)).toBeNull();
  });

  it('reads a date from a date picker as that calendar day', () => {
    expect(parseDueDate('2026-12-20')?.toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });

  it.each(['not-a-date', '2026-13-45', 20261220, {}])('refuses %j', (value) => {
    expect(parseDueDate(value)).toBeUndefined();
  });
});

describe('GET /api/calendar', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.prisma.task.findMany.mockResolvedValue([]);
  });

  it('needs a login', async () => {
    mocks.getSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it("gives a trainee only their own unfinished tasks", async () => {
    mocks.getSession.mockResolvedValue({ userId: 'trainee-1', role: 'MEMBER' });
    await GET();
    const { where } = mocks.prisma.task.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ assigneeId: 'trainee-1', status: { not: 'DONE' } });
  });

  it("gives an admin the whole team's tasks, with who they are assigned to", async () => {
    mocks.getSession.mockResolvedValue({ userId: 'admin-1', role: 'ADMIN' });
    mocks.prisma.task.findMany.mockResolvedValue([
      { id: 't1', title: 'Rate answers', status: 'TODO', dueDate: new Date(due('2026-12-14')), projectId: 'p1', project: { name: 'RLHF' }, assignee: { name: 'Asha' } },
      { id: 't2', title: 'Label images', status: 'REVIEW', dueDate: new Date(due('2026-12-15')), projectId: 'p2', project: { name: 'Vision' }, assignee: null },
    ]);

    const res = await GET();
    expect(mocks.prisma.task.findMany.mock.calls[0][0].where).not.toHaveProperty('assigneeId');
    expect(await res.json()).toEqual([
      { id: 't1', title: 'Rate answers', status: 'TODO', dueDate: due('2026-12-14'), projectId: 'p1', projectName: 'RLHF', assigneeName: 'Asha' },
      { id: 't2', title: 'Label images', status: 'REVIEW', dueDate: due('2026-12-15'), projectId: 'p2', projectName: 'Vision', assigneeName: null },
    ]);
  });
});
