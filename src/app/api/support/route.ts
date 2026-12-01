import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { getBotReply } from '@/lib/supportBot';

const MESSAGES_PER_HOUR = 20; // AI replies cost money, so each person gets a limit
const ESCALATION_LABEL = '🚨 ADMIN ESCALATION';

export async function GET() {
  const payload = await getSession();
  if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (payload.role === 'ADMIN') {
    // Admin sees all messages, grouped by user (or just all messages ordered by time)
    const messages = await prisma.supportMessage.findMany({
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'asc' }
    });
    return NextResponse.json({ messages });
  } else {
    // Member sees only their messages
    const messages = await prisma.supportMessage.findMany({
      where: { userId: payload.userId as string },
      orderBy: { createdAt: 'asc' }
    });
    return NextResponse.json({ messages });
  }
}

export async function POST(req: NextRequest) {
  const payload = await getSession();
  if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = payload.userId;

  const body = await req.json().catch(() => null);
  const message = body?.message;
  if (typeof message !== 'string' || !message.trim()) return NextResponse.json({ error: 'Message required' }, { status: 400 });
  if (message.length > 2000) return NextResponse.json({ error: 'Message is too long' }, { status: 400 });

  const sentLastHour = await prisma.supportMessage.count({
    where: { userId, isBot: false, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } }
  });
  if (sentLastHour >= MESSAGES_PER_HOUR) {
    return NextResponse.json({ error: 'You have sent a lot of messages. Please try again in an hour.' }, { status: 429 });
  }

  // What the bot may see: this person's own recent chat and own tasks, nothing else.
  // No names or emails are added.
  const [user, recent, tasks] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.supportMessage.findMany({
      where: { userId, NOT: { isBot: true, message: { startsWith: ESCALATION_LABEL } } },
      orderBy: { createdAt: 'desc' },
      take: 10
    }),
    prisma.task.findMany({
      where: { assigneeId: userId },
      select: { title: true, status: true, project: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 20
    })
  ]);

  // Save the user's message before asking the bot, so it's never lost
  await prisma.supportMessage.create({ data: { userId, message, isBot: false } });

  const { reply, escalate } = await getBotReply({
    message,
    history: recent.reverse().map((m) => ({ from: m.isBot ? 'Bot' as const : 'Trainee' as const, text: m.message })),
    tasks: tasks.map((t) => ({ title: t.title.slice(0, 200), status: t.status, project: t.project.name }))
  });

  const botMessage = await prisma.supportMessage.create({ data: { userId, message: reply, isBot: true } });

  if (escalate) {
    // Generate an Escalation Alert for the Admin
    await prisma.supportMessage.create({
      data: {
        userId,
        message: `${ESCALATION_LABEL}: Trainee ${user?.name}\nProblem Overview: "${message}"\nStatus: Needs Review`,
        isBot: true
      }
    });
  }

  return NextResponse.json({ success: true, botMessage });
}
