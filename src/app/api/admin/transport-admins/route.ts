import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getActiveRole, hasAdminCapability } from '@/lib/roles';
import { basePrisma, prisma } from '@/lib/prisma';

async function canManage() {
  const session = await getServerSession(authOptions);
  return session?.user?.id &&
    getActiveRole(session) === 'ADMIN' &&
    hasAdminCapability(session)
    ? session
    : null;
}

export async function GET(request: Request) {
  const session = await canManage();
  if (!session)
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const email = new URL(request.url).searchParams
    .get('email')
    ?.trim()
    .toLowerCase();
  if (email) {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, lastName: true, email: true },
    });
    return NextResponse.json({ user });
  }
  const grants = await prisma.transportAdminGrant.findMany({
    where: { revokedAt: null },
    include: {
      user: { select: { id: true, name: true, lastName: true, email: true } },
      grantedBy: { select: { name: true, email: true } },
    },
    orderBy: { grantedAt: 'desc' },
  });
  return NextResponse.json({ grants });
}

export async function POST(request: Request) {
  const session = await canManage();
  if (!session)
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const parsed = z
    .object({ userId: z.string().min(1) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const target = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
    select: { id: true },
  });
  if (!target)
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  try {
    await basePrisma.$transaction(async (tx) => {
      await tx.transportAdminGrant.create({
        data: { userId: target.id, grantedById: session.user.id },
      });
      await tx.dbAuditLog.create({
        data: {
          model: 'TransportAdminGrant',
          action: 'grant',
          recordId: target.id,
          userId: session.user.id,
          after: { targetUserId: target.id, grantedById: session.user.id },
        },
      });
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002')
      return NextResponse.json({ error: 'already_granted' }, { status: 409 });
    throw error;
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const session = await canManage();
  if (!session)
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const parsed = z
    .object({ userId: z.string().min(1) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const now = new Date();
  await basePrisma.$transaction(async (tx) => {
    await tx.transportAdminGrant.updateMany({
      where: { userId: parsed.data.userId, revokedAt: null },
      data: { revokedAt: now, revokedById: session.user.id },
    });
    await tx.dbAuditLog.create({
      data: {
        model: 'TransportAdminGrant',
        action: 'revoke',
        recordId: parsed.data.userId,
        userId: session.user.id,
        after: {
          targetUserId: parsed.data.userId,
          revokedById: session.user.id,
          revokedAt: now.toISOString(),
        },
      },
    });
  });
  return NextResponse.json({ ok: true });
}
