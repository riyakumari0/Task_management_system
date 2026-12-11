import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { temporaryPassword } from '@/lib/passwords';
import { prisma } from '@/lib/prisma';

// POST /api/users/[id]/reset-password (admins only)
// Gives a trainee a new random password, shown once to the admin, and logs
// the trainee out on every device.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'ADMIN') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { id } = await params;

  try {
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    // Only trainees: one admin can't take over another admin's account this way
    if (user.role !== 'MEMBER') {
      return NextResponse.json({ error: 'Only trainee passwords can be reset here' }, { status: 403 });
    }

    const password = temporaryPassword();
    const passwordHash = await bcrypt.hash(password, 10);

    await prisma.$transaction([
      prisma.user.update({
        where: { id },
        // A new tokenVersion makes every existing login for this user invalid
        data: { passwordHash, tokenVersion: { increment: 1 } },
      }),
      prisma.notification.create({
        data: {
          userId: id,
          title: 'Password reset',
          message: 'A Lead Evaluator reset your password. Change it on the Account page. If you did not ask for this, contact them.',
        },
      }),
    ]);

    return NextResponse.json({ temporaryPassword: password }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('RESET PASSWORD ERROR', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
