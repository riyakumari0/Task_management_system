import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { createSession, getSession, MIN_PASSWORD_LENGTH } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// bcrypt only uses the first 72 bytes of a password, so longer ones are refused
const MAX_PASSWORD_BYTES = 72;

const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });

// POST /api/auth/change-password  { currentPassword, newPassword }
// Changes your own password, keeps you logged in here and logs you out everywhere else.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const { currentPassword, newPassword } = await req.json().catch(() => ({}));
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
      return badRequest('Missing fields');
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return badRequest(`New password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    if (Buffer.byteLength(newPassword) > MAX_PASSWORD_BYTES) {
      return badRequest('New password is too long (72 characters at most)');
    }
    if (newPassword === currentPassword) {
      return badRequest('New password must be different from the current one');
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { passwordHash: true } });
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return badRequest('Current password is incorrect');
    }

    const updated = await prisma.user.update({
      where: { id: session.userId },
      // A new tokenVersion ends every other login; this device gets a fresh one below
      data: { passwordHash: await bcrypt.hash(newPassword, 10), tokenVersion: { increment: 1 } },
      select: { id: true, role: true, tokenVersion: true },
    });
    await createSession(updated.id, updated.role, updated.tokenVersion);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('CHANGE PASSWORD ERROR', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
