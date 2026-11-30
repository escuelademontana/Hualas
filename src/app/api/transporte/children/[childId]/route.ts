import { NextResponse } from 'next/server';
import { z } from 'zod';
import { basePrisma, prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { getAccessibleChildrenWhere } from '@/lib/family-access';
import {
  CYCLE_2027_GROUPS,
  resolveCycle2027Group,
} from '@/lib/cycle-2027-groups';

export async function PATCH(
  request: Request,
  { params }: { params: { childId: string } }
) {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const parsed = z
    .object({
      group: z.enum(
        CYCLE_2027_GROUPS.map(({ name }) => name) as [string, ...string[]]
      ),
      confirmation: z.boolean().optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const child = await prisma.child.findFirst({
    where: {
      AND: [
        await getAccessibleChildrenWhere(context.user.id),
        { id: params.childId },
      ],
    },
    select: {
      id: true,
      birthDate: true,
      transportGroup: true,
      cycle2027Group: true,
      cycle2027GroupManual: true,
    },
  });
  if (!child) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const groupAssignment = resolveCycle2027Group({
    birthDate: child.birthDate,
    selectedGroup: parsed.data.group,
    confirmation: parsed.data.confirmation,
    currentGroup: child.cycle2027Group ?? child.transportGroup,
    currentManual: child.cycle2027GroupManual,
  });
  if (!groupAssignment?.group)
    return NextResponse.json(
      { error: 'group_confirmation_required' },
      { status: 400 }
    );
  await basePrisma.$transaction(async (tx) => {
    await tx.child.update({
      where: { id: child.id },
      data: {
        transportGroup: groupAssignment.group,
        cycle2027Group: groupAssignment.group,
        cycle2027GroupManual: groupAssignment.manual,
      },
    });
    await tx.dbAuditLog.create({
      data: {
        model: 'Child',
        action: 'transport_group_update',
        recordId: child.id,
        userId: context.user.id,
        before: {
          transportGroup: child.transportGroup,
          cycle2027Group: child.cycle2027Group,
          cycle2027GroupManual: child.cycle2027GroupManual,
        },
        after: {
          transportGroup: groupAssignment.group,
          cycle2027Group: groupAssignment.group,
          cycle2027GroupManual: groupAssignment.manual,
        },
      },
    });
  });
  return NextResponse.json({ ok: true });
}
