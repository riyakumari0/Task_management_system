import { beforeEach, describe, expect, it, vi } from 'vitest';

// Replace the login check and the database (including its transaction) with fakes
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  tx: {
    task: { updateMany: vi.fn(), update: vi.fn() },
    user: { update: vi.fn() },
  },
  prisma: { task: { findUnique: vi.fn(), create: vi.fn(), createMany: vi.fn() }, $transaction: vi.fn() },
}));
vi.mock('@/lib/auth', () => ({ getSession: mocks.getSession }));
vi.mock('@/lib/prisma', () => ({ prisma: mocks.prisma }));

import { PATCH } from '@/app/api/tasks/[id]/route';
import { POST } from '@/app/api/tasks/route';

const move = (status: unknown, id = 'task-1') =>
  PATCH(
    new Request(`http://localhost/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id }) },
  );

// What the route saved on the task
const savedTask = () => mocks.tx.task.update.mock.calls[0][0].data;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue({ userId: 'trainee-1', role: 'MEMBER' });
  mocks.prisma.task.findUnique.mockResolvedValue({ id: 'task-1', status: 'IN_PROGRESS', assigneeId: 'trainee-1', xpAwarded: false });
  mocks.prisma.$transaction.mockImplementation(async (work: (tx: unknown) => unknown) => work(mocks.tx));
  mocks.tx.task.updateMany.mockResolvedValue({ count: 1 });
  mocks.tx.user.update.mockResolvedValue({ xp: 150 });
  mocks.tx.task.update.mockResolvedValue({ id: 'task-1' });
});

describe('PATCH /api/tasks/[id]', () => {
  it('needs a login', async () => {
    mocks.getSession.mockResolvedValue(null);
    expect((await move('DONE')).status).toBe(401);
  });

  it('refuses an unknown status', async () => {
    expect((await move('FINISHED')).status).toBe(400);
  });

  it('answers 404 for an unknown task', async () => {
    mocks.prisma.task.findUnique.mockResolvedValue(null);
    expect((await move('DONE')).status).toBe(404);
  });

  it("stops a trainee from moving someone else's task", async () => {
    mocks.prisma.task.findUnique.mockResolvedValue({ id: 'task-1', status: 'TODO', assigneeId: 'trainee-2', xpAwarded: false });
    expect((await move('DONE')).status).toBe(403);
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('gives 50 XP, updates the level and records the finish time when the assignee finishes a task', async () => {
    expect(await (await move('DONE')).json()).toMatchObject({ xpAwarded: 50 });
    expect(mocks.tx.user.update).toHaveBeenCalledWith({ where: { id: 'trainee-1' }, data: { xp: { increment: 50 } } });
    expect(mocks.tx.user.update).toHaveBeenLastCalledWith({ where: { id: 'trainee-1' }, data: { level: 2 } });
    expect(savedTask().status).toBe('DONE');
    expect(savedTask().completedAt).toBeInstanceOf(Date);
  });

  it('gives no XP when the task already earned it', async () => {
    mocks.tx.task.updateMany.mockResolvedValue({ count: 0 });
    expect(await (await move('DONE')).json()).toMatchObject({ xpAwarded: 0 });
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
  });

  it('clears the finish time and locks XP when a task leaves DONE', async () => {
    mocks.prisma.task.findUnique.mockResolvedValue({ id: 'task-1', status: 'DONE', assigneeId: 'trainee-1', xpAwarded: true });
    await move('IN_PROGRESS');
    expect(savedTask()).toEqual({ status: 'IN_PROGRESS', xpAwarded: true, completedAt: null });
  });

  it('lets an admin finish any task without earning XP', async () => {
    mocks.getSession.mockResolvedValue({ userId: 'admin-1', role: 'ADMIN' });
    mocks.prisma.task.findUnique.mockResolvedValue({ id: 'task-1', status: 'REVIEW', assigneeId: 'trainee-1', xpAwarded: false });
    expect(await (await move('DONE')).json()).toMatchObject({ xpAwarded: 0 });
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
    expect(savedTask().completedAt).toBeInstanceOf(Date);
  });
});

describe('POST /api/tasks', () => {
  const create = (body: unknown) =>
    POST(new Request('http://localhost/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }));

  beforeEach(() => {
    mocks.getSession.mockResolvedValue({ userId: 'admin-1', role: 'ADMIN' });
    mocks.prisma.task.create.mockResolvedValue({ id: 'new-task' });
    mocks.prisma.task.createMany.mockResolvedValue({ count: 2 });
  });

  it('is for admins only', async () => {
    mocks.getSession.mockResolvedValue({ userId: 'trainee-1', role: 'MEMBER' });
    expect((await create({ title: 'A', projectId: 'p1' })).status).toBe(401);
    expect(mocks.prisma.task.create).not.toHaveBeenCalled();
  });

  it('saves the due date as that calendar day, and an empty one as none', async () => {
    await create({ title: 'A', projectId: 'p1', dueDate: '2026-12-20', assigneeId: '' });
    const { data } = mocks.prisma.task.create.mock.calls[0][0];
    expect(data.dueDate.toISOString()).toBe('2026-12-20T00:00:00.000Z');
    expect(data.assigneeId).toBeNull();

    await create({ title: 'B', projectId: 'p1', dueDate: '' });
    expect(mocks.prisma.task.create.mock.calls[1][0].data.dueDate).toBeNull();
  });

  it('refuses an invalid due date', async () => {
    const res = await create({ title: 'A', projectId: 'p1', dueDate: 'next friday-ish' });
    expect(res.status).toBe(400);
    expect(mocks.prisma.task.create).not.toHaveBeenCalled();
  });

  it('refuses a bulk upload if any due date is invalid', async () => {
    const res = await create([
      { title: 'A', projectId: 'p1', dueDate: '2026-12-20' },
      { title: 'B', projectId: 'p1', dueDate: 'soon' },
    ]);
    expect(res.status).toBe(400);
    expect(mocks.prisma.task.createMany).not.toHaveBeenCalled();
  });

  it('saves due dates in a bulk upload', async () => {
    await create([
      { title: 'A', projectId: 'p1', dueDate: '2026-12-20' },
      { title: 'B', projectId: 'p1' },
    ]);
    const { data } = mocks.prisma.task.createMany.mock.calls[0][0];
    expect(data[0].dueDate.toISOString()).toBe('2026-12-20T00:00:00.000Z');
    expect(data[1].dueDate).toBeNull();
  });
});
