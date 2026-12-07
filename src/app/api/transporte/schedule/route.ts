import { NextResponse } from 'next/server';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { prisma } from '@/lib/prisma';
import {
  getTransportReservationDeadline,
  isTransportReservationOpen,
  TRANSPORT_DEPARTURE_HOUR,
} from '@/lib/transport/schedule';
import { getAccessibleChildrenWhere } from '@/lib/family-access';

export async function GET() {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const children = await prisma.child.findMany({
    where: await getAccessibleChildrenWhere(context.user.id),
    select: { transportGroup: true, cycle2027Group: true },
  });
  const accessibleGroups = new Set(
    children
      .map((child) => child.cycle2027Group ?? child.transportGroup)
      .filter((group): group is string => Boolean(group))
  );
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
  return NextResponse.json({
    weeks: weeks.map((week) => ({
      ...week,
      destinations: week.destinations.filter((item) =>
        accessibleGroups.has(item.groupName)
      ),
      days: week.days.map((day) => ({
        ...day,
        destinations: day.destinations.filter((item) =>
          accessibleGroups.has(item.groupName)
        ),
        departureHour: TRANSPORT_DEPARTURE_HOUR,
        reservationDeadline: getTransportReservationDeadline(day.date),
        reservationOpen: isTransportReservationOpen(day.date),
      })),
    })),
  });
}
