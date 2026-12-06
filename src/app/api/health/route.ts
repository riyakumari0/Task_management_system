import { NextResponse, connection } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/health: 200 when the app is up and can reach its database, 503 when not.
// Used by the Docker HEALTHCHECK, CI and uptime monitors. Needs no login.
export async function GET() {
  await connection(); // run on every request, never at build time

  const noStore = { 'Cache-Control': 'no-store' };
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: 'ok' }, { headers: noStore });
  } catch (error) {
    console.error('HEALTH CHECK ERROR', error);
    return NextResponse.json({ status: 'error' }, { status: 503, headers: noStore });
  }
}
