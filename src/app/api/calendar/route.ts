import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const DAY_MS = 24 * 60 * 60 * 1000;

// GET /api/calendar: unfinished tasks due between 30 days ago and 8 days ahead,
// for the dashboard calendar. Trainees get their own tasks; admins get the team's.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const now = Date.now();
  try {
    const tasks = await prisma.task.findMany({
      where: {
        status: { not: 'DONE' },
        dueDate: { gte: new Date(now - 30 * DAY_MS), lte: new Date(now + 8 * DAY_MS) },
        ...(session.role === 'ADMIN' ? {} : { assigneeId: session.userId }),
      },
      select: {
        id: true, title: true, status: true, dueDate: true, projectId: true,
        project: { select: { name: true } },
        assignee: { select: { name: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 200,
    });

    return NextResponse.json(tasks.map(t => ({
      id: t.id,
      title: t.title,
      status: t.status,
      dueDate: t.dueDate,
      projectId: t.projectId,
      projectName: t.project.name,
      assigneeName: t.assignee?.name ?? null,
    })));
  } catch (error) {
    console.error('CALENDAR ERROR', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
