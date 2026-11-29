import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { basePrisma, prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { priceSelectedDays } from '@/lib/transport/pricing';
import { getAccessibleChildrenWhere } from '@/lib/family-access';
import { isTransportReservationOpen } from '@/lib/transport/schedule';
import { CYCLE_2027_GROUPS } from '@/lib/cycle-2027-groups';

const legsSchema = z.object({
  legs: z
    .array(
      z.object({
        childId: z.string().min(1),
        serviceDayId: z.string().min(1),
        direction: z.enum(['OUTBOUND', 'RETURN']),
      })
    )
    .min(1)
    .max(80),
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
  const reservations = await prisma.transportReservation.findMany({
    where: { userId: context.user.id, status: 'ACTIVE' },
    include: {
      child: {
        select: { id: true, name: true, lastName: true, transportGroup: true },
      },
      legs: {
        include: {
          serviceDay: { include: { week: true } },
          paymentParts: {
            include: {
              payment: {
                select: { amount: true, method: true, createdAt: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ reservations });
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
  const parsed = legsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const unique = new Set(
    parsed.data.legs.map(
      (leg) => `${leg.childId}:${leg.serviceDayId}:${leg.direction}`
    )
  );
  if (unique.size !== parsed.data.legs.length)
    return NextResponse.json({ error: 'duplicate_leg' }, { status: 400 });

  const legsByChildDay = new Map<string, Set<string>>();
  for (const leg of parsed.data.legs) {
    const key = `${leg.childId}:${leg.serviceDayId}`;
    const directions = legsByChildDay.get(key) ?? new Set<string>();
    directions.add(leg.direction);
    legsByChildDay.set(key, directions);
  }
  if (
    Array.from(legsByChildDay.values()).some(
      (directions) =>
        directions.size !== 2 ||
        !directions.has('OUTBOUND') ||
        !directions.has('RETURN')
    )
  )
    return NextResponse.json({ error: 'round_trip_required' }, { status: 400 });

  try {
    const result = await basePrisma.$transaction(
      async (tx) => {
        const childIds = Array.from(
          new Set(parsed.data.legs.map((leg) => leg.childId))
        );
        const authorizedChildren = await getAccessibleChildrenWhere(
          context.user.id
        );
        const children = await tx.child.findMany({
          where: { AND: [authorizedChildren, { id: { in: childIds } }] },
          select: {
            id: true,
            transportGroup: true,
            cycle2027Group: true,
          },
        });
        if (children.length !== childIds.length)
          throw new Error('child_forbidden');
        const validGroups = new Set<string>(
          CYCLE_2027_GROUPS.map(({ name }) => name)
        );
        if (
          children.some(
            (child) =>
              !validGroups.has(
                child.cycle2027Group ?? child.transportGroup ?? ''
              )
          )
        )
          throw new Error('child_group_required');
        const dayIds = Array.from(
          new Set(parsed.data.legs.map((leg) => leg.serviceDayId))
        );
        const days = await tx.transportServiceDay.findMany({
          where: {
            id: { in: dayIds },
            hasService: true,
            week: { isPublished: true },
          },
          include: {
            week: {
              select: { dailyPrice: true, fourDayPrice: true, capacity: true },
            },
          },
        });
        if (days.length !== dayIds.length)
          throw new Error('service_unavailable');
        if (days.some((day) => !isTransportReservationOpen(day.date)))
          throw new Error('reservation_closed');
        const dateById = new Map(days.map((day) => [day.id, day]));

        const demand = new Map<
          string,
          {
            serviceDayId: string;
            direction: 'OUTBOUND' | 'RETURN';
            count: number;
          }
        >();
        for (const leg of parsed.data.legs) {
          const key = `${leg.serviceDayId}:${leg.direction}`;
          const entry = demand.get(key) ?? {
            serviceDayId: leg.serviceDayId,
            direction: leg.direction,
            count: 0,
          };
          entry.count += 1;
          demand.set(key, entry);
          const existing = await tx.transportReservationLeg.findFirst({
            where: {
              reservation: {
                userId: context.user.id,
                childId: leg.childId,
                status: 'ACTIVE',
              },
              serviceDayId: leg.serviceDayId,
              direction: leg.direction,
            },
            select: { id: true },
          });
          if (existing) throw new Error('leg_exists');
        }
        for (const requested of demand.values()) {
          const day = dateById.get(requested.serviceDayId)!;
          const capacity = day.capacity ?? day.week.capacity;
          const count = await tx.transportReservationLeg.count({
            where: {
              serviceDayId: requested.serviceDayId,
              direction: requested.direction,
              reservation: { status: 'ACTIVE' },
            },
          });
          if (count + requested.count > capacity)
            throw new Error('capacity_full');
        }

        const perChild = new Map<string, typeof parsed.data.legs>();
        for (const leg of parsed.data.legs) {
          const list = perChild.get(leg.childId) ?? [];
          list.push(leg);
          perChild.set(leg.childId, list);
        }
        const createdIds: string[] = [];
        for (const [childId, childLegs] of perChild) {
          const reservation = await tx.transportReservation.upsert({
            where: { userId_childId: { userId: context.user.id, childId } },
            create: { userId: context.user.id, childId },
            update: { status: 'ACTIVE' },
            select: { id: true },
          });
          const counts = new Map<string, number>();
          childLegs.forEach((leg) =>
            counts.set(
              leg.serviceDayId,
              (counts.get(leg.serviceDayId) ?? 0) + 1
            )
          );
          const priced = priceSelectedDays(
            childLegs.reduce(
              (all, leg) => {
                if (!all.some((day) => day.id === leg.serviceDayId)) {
                  const day = dateById.get(leg.serviceDayId)!;
                  all.push({
                    id: day.id,
                    date: day.date.toISOString().slice(0, 10),
                    dailyPrice: day.dailyPrice ?? day.week.dailyPrice,
                    fourDayPrice: day.week.fourDayPrice,
                    periodId: day.weekId,
                  });
                }
                return all;
              },
              [] as Array<{
                id: string;
                date: string;
                dailyPrice: number;
                fourDayPrice: number;
                periodId: string;
              }>
            ),
            counts
          );
          const priceQueue = new Map<string, number[]>();
          priced.forEach((item) =>
            priceQueue.set(item.serviceDayId, [
              ...(priceQueue.get(item.serviceDayId) ?? []),
              item.price,
            ])
          );
          for (const leg of childLegs) {
            const price = priceQueue.get(leg.serviceDayId)?.shift() ?? 0;
            const created = await tx.transportReservationLeg.create({
              data: {
                reservationId: reservation.id,
                serviceDayId: leg.serviceDayId,
                direction: leg.direction,
                price,
              },
              select: { id: true },
            });
            createdIds.push(created.id);
          }
        }
        await tx.dbAuditLog.create({
          data: {
            model: 'TransportReservation',
            action: 'reserve',
            recordId: context.user.id,
            userId: context.user.id,
            after: { userId: context.user.id, legs: parsed.data.legs },
          },
        });
        return { added: createdIds.length };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '';
    const code = (error as { code?: string })?.code;
    const status =
      reason === 'capacity_full' ||
      reason === 'leg_exists' ||
      reason === 'reservation_closed' ||
      reason === 'child_group_required' ||
      code === 'P2034'
        ? 409
        : reason === 'child_forbidden'
          ? 403
          : 400;
    return NextResponse.json(
      {
        error:
          code === 'P2034'
            ? 'capacity_conflict'
            : reason || 'reservation_failed',
      },
      { status }
    );
  }
}
