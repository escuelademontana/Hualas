import { NextResponse } from 'next/server';
import { z } from 'zod';
import { basePrisma, prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { getAccessibleChildrenWhere } from '@/lib/family-access';
import { CYCLE_2027_GROUPS } from '@/lib/cycle-2027-groups';

const childSchema = z.object({
  name: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(100),
  group: z.enum(
    CYCLE_2027_GROUPS.map(({ name }) => name) as [string, ...string[]]
  ),
});

export async function GET() {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  if (
    context.user.accessScope === 'TRANSPORT_ONLY' ||
    context.user.accessScope === 'HUALAS'
  ) {
    const children = await prisma.child.findMany({
      where: await getAccessibleChildrenWhere(context.user.id),
      select: {
        id: true,
        name: true,
        lastName: true,
        transportGroup: true,
        cycle2027Group: true,
      },
      orderBy: [{ lastName: 'asc' }, { name: 'asc' }],
    });
    const adult = await prisma.user.findUnique({
      where: { id: context.user.id },
      select: { name: true, lastName: true, email: true, phone: true },
    });
    return NextResponse.json({ children, adult });
  }
  return NextResponse.json({ error: 'forbidden' }, { status: 403 });
}

export async function POST(request: Request) {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const parsed = childSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  try {
    const owners = await getAccessibleChildrenWhere(context.user.id);
    const child = await basePrisma.$transaction(
      async (tx) => {
        const duplicate = await tx.child.findFirst({
          where: {
            AND: [
              owners,
              {
                name: { equals: parsed.data.name, mode: 'insensitive' },
                lastName: {
                  equals: parsed.data.lastName,
                  mode: 'insensitive',
                },
              },
            ],
          },
          select: { id: true },
        });
        if (duplicate) throw new Error('child_already_exists');
        const created = await tx.child.create({
          data: {
            userId: context.user.id,
            name: parsed.data.name,
            lastName: parsed.data.lastName,
            transportGroup: parsed.data.group,
          },
          select: {
            id: true,
            name: true,
            lastName: true,
            transportGroup: true,
            cycle2027Group: true,
          },
        });
        await tx.dbAuditLog.create({
          data: {
            model: 'Child',
            action: 'transport_create',
            recordId: created.id,
            userId: context.user.id,
            after: {
              id: created.id,
              userId: context.user.id,
              transportGroup: created.transportGroup,
            },
          },
        });
        return created;
      },
      { isolationLevel: 'Serializable' }
    );
    return NextResponse.json({ child }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'child_already_exists') {
      return NextResponse.json(
        { error: 'child_already_exists' },
        { status: 409 }
      );
    }
    if ((error as { code?: string }).code === 'P2034') {
      return NextResponse.json(
        { error: 'child_already_exists' },
        { status: 409 }
      );
    }
    throw error;
  }
}
