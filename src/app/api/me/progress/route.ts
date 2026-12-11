import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { tasksToShow } from '@/lib/progress';

const DAY_MS = 24 * 60 * 60 * 1000;
// This week and last week, plus a day of room for any time zone
const HISTORY_DAYS = 15;

// GET /api/me/progress: the logged-in user's own tasks, for the dashboard.
// The browser groups `completedAt` into days in the user's own time zone.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const [me, myTasks] = await Promise.all([
      prisma.user.findUnique({ where: { id: session.userId }, select: { xp: true, level: true } }),
      prisma.task.findMany({
        where: { assigneeId: session.userId },
        select: {
          id: true, title: true, status: true, dueDate: true, completedAt: true, updatedAt: true,
          projectId: true, project: { select: { name: true } },
        },
      }),
    ]);

    // Tasks finished before completedAt existed use their last update time instead
    const tasks = myTasks.map(t => ({ ...t, completedAt: t.status === 'DONE' ? (t.completedAt ?? t.updatedAt) : null }));

    const counts = { TODO: 0, IN_PROGRESS: 0, REVIEW: 0, DONE: 0 };
    for (const t of tasks) {
      if (Object.hasOwn(counts, t.status)) counts[t.status as keyof typeof counts] += 1;
    }

    const since = Date.now() - HISTORY_DAYS * DAY_MS;
    const completedAt = tasks.flatMap(t => (t.completedAt && t.completedAt.getTime() >= since ? [t.completedAt] : []));

    return NextResponse.json({
      xp: me?.xp ?? 0,
      level: me?.level ?? 1,
      total: tasks.length,
      counts,
      completedAt,
      tasks: tasksToShow(tasks).map(t => ({
        id: t.id,
        title: t.title,
        status: t.status,
        dueDate: t.dueDate,
        projectId: t.projectId,
        projectName: t.project.name,
      })),
    });
  } catch (error) {
    console.error('PROGRESS ERROR', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
