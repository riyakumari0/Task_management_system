import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { parseDueDate } from '@/lib/calendar';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('projectId');
  
  const tasks = await prisma.task.findMany({
    where: {
      ...(projectId ? { projectId } : {}),
      ...(session.role !== 'ADMIN' ? {
        project: { members: { some: { userId: session.userId } } }
      } : {})
    },
    include: { assignee: { select: { id: true, name: true, xp: true, level: true } } }
  });
  
  return NextResponse.json(tasks);
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'ADMIN') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  
  const body = await req.json();
  const invalidDueDate = () => NextResponse.json({ error: 'Invalid due date' }, { status: 400 });

  if (Array.isArray(body)) {
    const dueDates = body.map((t: any) => parseDueDate(t?.dueDate));
    if (dueDates.some(d => d === undefined)) return invalidDueDate();

    const result = await prisma.task.createMany({
      data: body.map((t: any, i: number) => ({
        title: t.title,
        description: t.description || null,
        dueDate: dueDates[i],
        projectId: t.projectId,
        assigneeId: t.assigneeId || null
      }))
    });
    return NextResponse.json({ success: true, count: result.count });
  }

  const { title, description, projectId, assigneeId } = body;
  const dueDate = parseDueDate(body.dueDate);
  if (dueDate === undefined) return invalidDueDate();

  const task = await prisma.task.create({
    data: {
      title, description, dueDate, projectId, assigneeId: assigneeId || null
    }
  });
  return NextResponse.json(task);
}
