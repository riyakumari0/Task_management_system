import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

// GET /api/reports             -> summary numbers for the Reports page
// GET /api/reports?format=csv  -> the same report as a CSV download
// Admins get the whole team; trainees get only their own tasks.

const STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'] as const;
type Status = (typeof STATUSES)[number];
type Counts = Record<Status, number> & { total: number };

const STATUS_LABEL: Record<string, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  REVIEW: 'Review',
  DONE: 'Done',
};

function emptyCounts(): Counts {
  return { total: 0, TODO: 0, IN_PROGRESS: 0, REVIEW: 0, DONE: 0 };
}

function addTo(counts: Counts, status: string, n = 1) {
  counts.total += n;
  if ((STATUSES as readonly string[]).includes(status)) counts[status as Status] += n;
}

function percent(done: number, total: number) {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

function day(date: Date | null) {
  return date ? date.toISOString().slice(0, 10) : '';
}

// Quote every cell, and stop spreadsheet apps from running a cell as a formula.
function csvCell(value: unknown) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function csvResponse(name: string, rows: unknown[][]) {
  const body = rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}-${day(new Date())}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}

async function teamReport(asCsv: boolean) {
  const [trainees, grouped, pendingApprovals] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'MEMBER', isApproved: true },
      select: { id: true, name: true, email: true, xp: true, level: true },
      orderBy: { xp: 'desc' },
    }),
    prisma.task.groupBy({ by: ['assigneeId', 'status'], _count: { _all: true } }),
    prisma.user.count({ where: { isApproved: false } }),
  ]);

  const tasks = emptyCounts();
  const byTrainee = new Map<string, Counts>();
  for (const row of grouped) {
    addTo(tasks, row.status, row._count._all);
    if (!row.assigneeId) continue;
    const counts = byTrainee.get(row.assigneeId) ?? emptyCounts();
    addTo(counts, row.status, row._count._all);
    byTrainee.set(row.assigneeId, counts);
  }

  if (asCsv) {
    return csvResponse('astrotask-team-report', [
      ['Name', 'Email', 'Level', 'XP', 'Tasks assigned', 'To do', 'In progress', 'Review', 'Done', 'Completion %'],
      ...trainees.map(t => {
        const c = byTrainee.get(t.id) ?? emptyCounts();
        return [t.name, t.email, t.level, t.xp, c.total, c.TODO, c.IN_PROGRESS, c.REVIEW, c.DONE, percent(c.DONE, c.total)];
      }),
    ]);
  }

  return NextResponse.json({
    role: 'ADMIN',
    trainees: trainees.length,
    pendingApprovals,
    tasks,
    completionRate: percent(tasks.DONE, tasks.total),
  });
}

async function myReport(userId: string, asCsv: boolean) {
  const [me, myTasks] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { xp: true, level: true } }),
    prisma.task.findMany({
      where: { assigneeId: userId },
      select: { title: true, status: true, dueDate: true, updatedAt: true, project: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  if (asCsv) {
    return csvResponse('astrotask-my-report', [
      ['Project', 'Task', 'Status', 'Due date', 'Last updated'],
      ...myTasks.map(t => [t.project.name, t.title, STATUS_LABEL[t.status] ?? t.status, day(t.dueDate), day(t.updatedAt)]),
    ]);
  }

  const tasks = emptyCounts();
  for (const t of myTasks) addTo(tasks, t.status);

  return NextResponse.json({
    role: 'MEMBER',
    xp: me?.xp ?? 0,
    level: me?.level ?? 1,
    tasks,
    completionRate: percent(tasks.DONE, tasks.total),
  });
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const asCsv = new URL(req.url).searchParams.get('format') === 'csv';

  try {
    return session.role === 'ADMIN' ? await teamReport(asCsv) : await myReport(session.userId, asCsv);
  } catch (error) {
    console.error('REPORT ERROR', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
