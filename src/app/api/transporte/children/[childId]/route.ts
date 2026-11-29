import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { getAccessibleChildrenWhere } from '@/lib/family-access';
import { CYCLE_2027_GROUPS } from '@/lib/cycle-2027-groups';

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
    select: { id: true },
  });
  if (!child) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  await prisma.child.update({
    where: { id: child.id },
    data: { transportGroup: parsed.data.group },
  });
  return NextResponse.json({ ok: true });
}
