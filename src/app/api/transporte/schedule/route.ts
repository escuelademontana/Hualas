import { NextResponse } from 'next/server';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { prisma } from '@/lib/prisma';

export async function GET() {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const weeks = await prisma.transportWeek.findMany({
    where: { isPublished: true },
    include: {
      destinations: true,
      days: {
        where: { hasService: true },
        orderBy: { date: 'asc' },
        include: {
          destinations: { select: { groupName: true, destination: true } },
        },
      },
    },
    orderBy: { startsAt: 'asc' },
  });
  return NextResponse.json({ weeks });
}
