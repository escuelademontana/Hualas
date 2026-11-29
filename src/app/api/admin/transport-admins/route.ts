import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getActiveRole, hasAdminCapability } from '@/lib/roles';
import { basePrisma, prisma } from '@/lib/prisma';

const permissionsSchema = z
  .object({
    canManageSchedule: z.boolean(),
    canManageDestinations: z.boolean(),
    canManageAttendance: z.boolean(),
    canManagePayments: z.boolean(),
  })
  .refine((permissions) => Object.values(permissions).some(Boolean));

function isProfessorAccount(user: {
  role: string;
  isActive: boolean;
  roleAssignments: Array<{ id: string }>;
}) {
  return (
    user.isActive &&
    (user.role === 'PROFESSOR' || user.roleAssignments.length > 0)
  );
}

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
      select: {
        id: true,
        name: true,
        lastName: true,
        email: true,
        role: true,
        isActive: true,
        roleAssignments: {
          where: { role: 'PROFESSOR' },
          select: { id: true },
        },
      },
    });
    return NextResponse.json({
      user:
        user && isProfessorAccount(user)
          ? {
              id: user.id,
              name: user.name,
              lastName: user.lastName,
              email: user.email,
            }
          : null,
    });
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
    .object({
      userId: z.string().min(1),
      permissions: permissionsSchema,
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const target = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
    select: {
      id: true,
      role: true,
      isActive: true,
      roleAssignments: {
        where: { role: 'PROFESSOR' },
        select: { id: true },
      },
    },
  });
  if (!target)
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (!isProfessorAccount(target))
    return NextResponse.json({ error: 'not_a_professor' }, { status: 400 });
  try {
    await basePrisma.$transaction(async (tx) => {
      await tx.transportAdminGrant.create({
        data: {
          userId: target.id,
          grantedById: session.user.id,
          ...parsed.data.permissions,
        },
      });
      await tx.dbAuditLog.create({
        data: {
          model: 'TransportAdminGrant',
          action: 'grant',
          recordId: target.id,
          userId: session.user.id,
          after: {
            targetUserId: target.id,
            grantedById: session.user.id,
            ...parsed.data.permissions,
          },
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

export async function PATCH(request: Request) {
  const session = await canManage();
  if (!session)
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const parsed = z
    .object({ userId: z.string().min(1), permissions: permissionsSchema })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });

  const current = await prisma.transportAdminGrant.findFirst({
    where: { userId: parsed.data.userId, revokedAt: null },
    select: {
      id: true,
      canManageSchedule: true,
      canManageDestinations: true,
      canManageAttendance: true,
      canManagePayments: true,
    },
  });
  if (!current)
    return NextResponse.json({ error: 'not_found' }, { status: 404 });

  await basePrisma.$transaction(async (tx) => {
    await tx.transportAdminGrant.update({
      where: { id: current.id },
      data: parsed.data.permissions,
    });
    await tx.dbAuditLog.create({
      data: {
        model: 'TransportAdminGrant',
        action: 'update_permissions',
        recordId: parsed.data.userId,
        userId: session.user.id,
        before: {
          targetUserId: parsed.data.userId,
          canManageSchedule: current.canManageSchedule,
          canManageDestinations: current.canManageDestinations,
          canManageAttendance: current.canManageAttendance,
          canManagePayments: current.canManagePayments,
        },
        after: {
          targetUserId: parsed.data.userId,
          ...parsed.data.permissions,
        },
      },
    });
  });
  return NextResponse.json({ ok: true });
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
