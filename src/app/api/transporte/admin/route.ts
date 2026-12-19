import { NextResponse } from 'next/server';
import { z } from 'zod';
import { basePrisma, prisma } from '@/lib/prisma';
import { hasAdminCapability, isActiveAdmin } from '@/lib/roles';
import {
  getTransportUser,
  canAccessTransportPanel,
  getTransportPermissions,
} from '@/lib/transport/access';
import { isValidTransportWeek } from '@/lib/transport/schedule';
import { getFullWeekChildIds } from '@/lib/transport/pricing';
import {
  CYCLE_2027_GROUPS,
  normalizeCycle2027GroupName,
} from '@/lib/cycle-2027-groups';

const weekSchema = z.object({
  action: z.literal('saveWeek'),
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  dailyPrice: z.literal(8000),
  fourDayPrice: z.literal(25000),
  capacity: z.union([z.literal(15), z.literal(19)]).optional(),
  isPublished: z.boolean(),
  days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(4),
});
const destinationSchema = z.object({
  action: z.literal('destination'),
  weekId: z.string().min(1),
  serviceDayId: z.string().optional(),
  groupName: z.enum(
    CYCLE_2027_GROUPS.map(({ name }) => name) as [string, ...string[]]
  ),
  destination: z.string().trim().min(1).max(120),
});
const attendanceSchema = z.object({
  action: z.literal('attendance'),
  legId: z.string().min(1),
  boarded: z.boolean(),
});
const attendanceManySchema = z.object({
  action: z.literal('attendanceMany'),
  legIds: z.array(z.string().min(1)).min(1).max(2),
  boarded: z.boolean(),
});
const paymentSchema = z.object({
  action: z.literal('payment'),
  legIds: z.array(z.string().min(1)).min(1).max(80),
  amount: z.number().int().positive(),
  method: z.enum(['CASH', 'MERCADO_PAGO_IN_PERSON']),
  note: z.string().max(500).optional(),
});
const childPaymentSchema = z.object({
  action: z.literal('paymentForChild'),
  childId: z.string().min(1),
  weekId: z.string().min(1),
  serviceDayId: z.string().min(1).optional(),
  method: z.enum(['MERCADO_PAGO_IN_PERSON', 'EFT']),
});
const familyPaymentSchema = z.object({
  action: z.literal('paymentForFamily'),
  familyUserId: z.string().min(1),
  weekId: z.string().min(1),
  serviceDayId: z.string().min(1).optional(),
  method: z.enum(['CASH', 'EFT', 'MERCADO_PAGO_IN_PERSON']),
});
const undoPaymentSchema = z.union([
  z.object({
    action: z.literal('undoPayment'),
    paymentId: z.string().min(1),
  }),
  z.object({
    action: z.literal('undoPayment'),
    paymentIds: z.array(z.string().min(1)).min(1),
  }),
]);
const closeTripSchema = z.object({
  action: z.literal('closeTrip'),
  serviceDayId: z.string().min(1),
});

async function getVoidedTransportPaymentIds(paymentIds: string[]) {
  if (!paymentIds.length) return new Set<string>();
  const logs = await prisma.dbAuditLog.findMany({
    where: {
      model: 'TransportPayment',
      action: 'void_payment',
      recordId: { in: paymentIds },
    },
    select: { recordId: true },
  });
  return new Set(logs.map((item: any) => item.recordId));
}

export async function GET() {
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const permissions = await getTransportPermissions(
    context.user.id,
    context.session
  );
  if (!canAccessTransportPanel(permissions))
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const isGlobalAdmin =
    hasAdminCapability(context.session) && isActiveAdmin(context.session);
  const weeks = isGlobalAdmin
    ? await prisma.transportWeek.findMany({
        include: {
          destinations: true,
          days: {
            where: { hasService: true },
            orderBy: { date: 'asc' },
            include: {
              destinations: true,
              trips: {
                where: { reservation: { status: 'ACTIVE' } },
                include: {
                  reservation: {
                    include: {
                      child: {
                        select: {
                          id: true,
                          name: true,
                          lastName: true,
                          transportGroup: true,
                          cycle2027Group: true,
                        },
                      },
                      user: { select: { id: true, name: true } },
                    },
                  },
                  paymentParts: {
                    include: {
                      payment: {
                        select: {
                          id: true,
                          amount: true,
                          method: true,
                          createdAt: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { startsAt: 'desc' },
      })
    : await prisma.transportWeek.findMany({
        select: {
          id: true,
          name: true,
          capacity: true,
          ...(permissions.manageSchedule
            ? {
                startsAt: true,
                endsAt: true,
                dailyPrice: true,
                fourDayPrice: true,
                capacity: true,
                isPublished: true,
              }
            : {}),
          days: {
            where: { hasService: true },
            orderBy: { date: 'asc' },
            select: {
              id: true,
              date: true,
              capacity: true,
              hasService: true,
              destinations: {
                select: { id: true, groupName: true, destination: true },
              },
              ...(permissions.manageAttendance || permissions.managePayments
                ? {
                    trips: {
                      where: { reservation: { status: 'ACTIVE' } },
                      select: {
                        id: true,
                        serviceDayId: true,
                        direction: true,
                        ...(permissions.managePayments ? { price: true } : {}),
                        ...(permissions.manageAttendance
                          ? { boardedAt: true }
                          : {}),
                        reservation: {
                          select: {
                            userId: true,
                            child: {
                              select: {
                                id: true,
                                name: true,
                                lastName: true,
                                transportGroup: true,
                                cycle2027Group: true,
                              },
                            },
                          },
                        },
                        ...(permissions.managePayments
                          ? {
                              paymentParts: {
                                select: {
                                  amount: true,
                                  payment: {
                                    select: {
                                      id: true,
                                      amount: true,
                                      method: true,
                                      createdAt: true,
                                    },
                                  },
                                },
                              },
                            }
                          : {}),
                      },
                    },
                  }
                : {}),
            },
          },
          destinations: {
            select: { id: true, groupName: true, destination: true },
          },
        },
        orderBy: { startsAt: 'desc' },
      });
  const serviceDayIds = weeks.flatMap((week: any) =>
    week.days.map((day: any) => day.id)
  );
  const closures =
    permissions.manageAttendance && serviceDayIds.length
      ? await prisma.dbAuditLog.findMany({
          where: {
            model: 'TransportServiceDay',
            action: 'close_trip',
            recordId: { in: serviceDayIds },
          },
          orderBy: { createdAt: 'desc' },
          select: { recordId: true, after: true },
        })
      : [];
  const closureByDay = new Map<string, unknown>();
  for (const closure of closures) {
    if (closure.recordId && !closureByDay.has(closure.recordId))
      closureByDay.set(closure.recordId, closure.after);
  }
  for (const week of weeks as any[]) {
    for (const day of week.days) {
      if (closureByDay.has(day.id)) day.closedTrip = closureByDay.get(day.id);
    }
  }
  if (permissions.managePayments) {
    const paymentIds = Array.from(
      new Set(
        (weeks as any[]).flatMap((week) =>
          week.days.flatMap((day: any) =>
            day.trips.flatMap((trip: any) =>
              (trip.paymentParts ?? []).map((part: any) => part.payment.id)
            )
          )
        )
      )
    );
    if (paymentIds.length) {
      const voidedPaymentIds = await getVoidedTransportPaymentIds(paymentIds);
      for (const week of weeks as any[]) {
        for (const day of week.days) {
          for (const trip of day.trips) {
            if (trip.paymentParts)
              trip.paymentParts = trip.paymentParts.filter(
                (part: any) => !voidedPaymentIds.has(part.payment.id)
              );
          }
        }
      }
    }
  }
  return NextResponse.json({
    weeks,
    permissions,
    isAdmin: isGlobalAdmin,
  });
}

export async function POST(request: Request) {
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const session = context.session;
  const permissions = await getTransportPermissions(
    context.user.id,
    context.session
  );
  if (!canAccessTransportPanel(permissions))
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const action = (body as { action?: string } | null)?.action;
  const actionAllowed = {
    saveWeek: permissions.manageSchedule,
    destination: permissions.manageDestinations,
    attendance: permissions.manageAttendance,
    attendanceMany: permissions.manageAttendance,
    payment: permissions.managePayments,
    paymentForChild: permissions.managePayments,
    paymentForFamily: permissions.managePayments,
    undoPayment: permissions.managePayments,
    closeTrip: permissions.manageAttendance,
  }[
    action as
      | 'saveWeek'
      | 'destination'
      | 'attendance'
      | 'attendanceMany'
      | 'payment'
      | 'paymentForChild'
      | 'paymentForFamily'
      | 'undoPayment'
      | 'closeTrip'
  ];
  if (!actionAllowed)
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const parsed =
    action === 'saveWeek'
      ? weekSchema.safeParse(body)
      : action === 'destination'
        ? destinationSchema.safeParse(body)
        : action === 'attendance'
          ? attendanceSchema.safeParse(body)
          : action === 'attendanceMany'
            ? attendanceManySchema.safeParse(body)
            : action === 'payment'
              ? paymentSchema.safeParse(body)
              : action === 'paymentForChild'
                ? childPaymentSchema.safeParse(body)
                : action === 'paymentForFamily'
                  ? familyPaymentSchema.safeParse(body)
                  : action === 'undoPayment'
                    ? undoPaymentSchema.safeParse(body)
                    : action === 'closeTrip'
                      ? closeTripSchema.safeParse(body)
                      : { success: false as const, error: null };
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const data = parsed.data as any;
  if (data.action === 'saveWeek') {
    if (
      !isValidTransportWeek(data.startsAt, data.endsAt, data.days) ||
      data.days.some(
        (date: string) =>
          new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
      )
    )
      return NextResponse.json(
        { error: 'invalid_service_week' },
        { status: 400 }
      );
    if (data.id) {
      const removalDates = await prisma.transportServiceDay.findMany({
        where: {
          weekId: data.id,
          hasService: true,
          date: {
            notIn: data.days.map(
              (date: string) => new Date(`${date}T00:00:00.000Z`)
            ),
          },
          trips: { some: { reservation: { status: 'ACTIVE' } } },
        },
        select: { id: true },
      });
      if (removalDates.length)
        return NextResponse.json(
          { error: 'service_day_has_reservations' },
          { status: 409 }
        );
    }
    const saved = await basePrisma.$transaction(async (tx) => {
      const week = data.id
        ? await tx.transportWeek.update({
            where: { id: data.id },
            data: {
              name: data.name,
              startsAt: new Date(data.startsAt),
              endsAt: new Date(data.endsAt),
              dailyPrice: data.dailyPrice,
              fourDayPrice: data.fourDayPrice,
              capacity: data.capacity ?? 15,
              isPublished: data.isPublished,
            },
          })
        : await tx.transportWeek.create({
            data: {
              name: data.name,
              startsAt: new Date(data.startsAt),
              endsAt: new Date(data.endsAt),
              dailyPrice: data.dailyPrice,
              fourDayPrice: data.fourDayPrice,
              capacity: data.capacity ?? 15,
              isPublished: data.isPublished,
            },
          });
      for (const date of data.days) {
        const day = new Date(`${date}T00:00:00.000Z`);
        await tx.transportServiceDay.upsert({
          where: { weekId_date: { weekId: week.id, date: day } },
          create: { weekId: week.id, date: day },
          update: { hasService: true },
        });
      }
      if (data.id)
        await tx.transportServiceDay.updateMany({
          where: {
            weekId: week.id,
            date: {
              notIn: data.days.map(
                (date: string) => new Date(`${date}T00:00:00.000Z`)
              ),
            },
          },
          data: { hasService: false },
        });
      await tx.dbAuditLog.create({
        data: {
          model: 'TransportWeek',
          action: data.id ? 'update' : 'create',
          recordId: week.id,
          userId: session!.user.id,
          after: {
            weekId: week.id,
            days: data.days,
            capacityMode: 'automatic',
            dailyPrice: data.dailyPrice,
            fourDayPrice: data.fourDayPrice,
          },
        },
      });
      return week;
    });
    return NextResponse.json({ week: saved });
  }
  if (data.action === 'destination') {
    const week = await prisma.transportWeek.findUnique({
      where: { id: data.weekId },
      select: { id: true },
    });
    if (!week)
      return NextResponse.json({ error: 'invalid_week' }, { status: 400 });
    const day = data.serviceDayId
      ? await prisma.transportServiceDay.findFirst({
          where: {
            id: data.serviceDayId,
            weekId: data.weekId,
            hasService: true,
          },
          select: { id: true },
        })
      : null;
    if (data.serviceDayId && !day)
      return NextResponse.json({ error: 'invalid_day' }, { status: 400 });
    await basePrisma.$transaction(async (tx) => {
      await tx.transportGroupDestination.deleteMany({
        where: {
          weekId: data.weekId,
          serviceDayId: day?.id ?? null,
          groupName: data.groupName,
        },
      });
      await tx.transportGroupDestination.create({
        data: {
          weekId: data.weekId,
          serviceDayId: day?.id,
          groupName: data.groupName,
          destination: data.destination,
        },
      });
      await tx.dbAuditLog.create({
        data: {
          model: 'TransportGroupDestination',
          action: 'set',
          recordId: data.weekId,
          userId: session!.user.id,
          after: {
            weekId: data.weekId,
            serviceDayId: day?.id ?? null,
            groupName: data.groupName,
            destination: data.destination,
          },
        },
      });
    });
    return NextResponse.json({ ok: true });
  }
  if (data.action === 'attendance') {
    const leg = await prisma.transportReservationLeg.findFirst({
      where: { id: data.legId, reservation: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!leg) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    await prisma.transportReservationLeg.update({
      where: { id: leg.id },
      data: { boardedAt: data.boarded ? new Date() : null },
    });
    return NextResponse.json({ ok: true });
  }
  if (data.action === 'attendanceMany') {
    const legIds = Array.from(new Set<string>(data.legIds));
    if (legIds.length !== data.legIds.length)
      return NextResponse.json({ error: 'duplicate_leg' }, { status: 400 });
    const activeLegs = await prisma.transportReservationLeg.findMany({
      where: {
        id: { in: legIds },
        reservation: { status: 'ACTIVE' },
      },
      select: { id: true },
    });
    if (activeLegs.length !== legIds.length)
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    await prisma.transportReservationLeg.updateMany({
      where: { id: { in: legIds } },
      data: { boardedAt: data.boarded ? new Date() : null },
    });
    return NextResponse.json({ ok: true });
  }
  if (data.action === 'closeTrip') {
    const day = await prisma.transportServiceDay.findFirst({
      where: { id: data.serviceDayId, hasService: true },
      include: {
        week: { select: { destinations: { where: { serviceDayId: null } } } },
        destinations: true,
        trips: {
          where: {
            boardedAt: { not: null },
            reservation: { status: 'ACTIVE' },
          },
          include: {
            reservation: {
              include: {
                child: {
                  select: {
                    id: true,
                    name: true,
                    lastName: true,
                    transportGroup: true,
                    cycle2027Group: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!day) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const destinations = [...day.destinations, ...day.week.destinations];
    const groups = new Map<string, any>();
    for (const trip of day.trips) {
      const child = trip.reservation.child;
      const groupName =
        normalizeCycle2027GroupName(
          child.cycle2027Group ?? child.transportGroup
        ) ?? 'SIN_GRUPO';
      const destination =
        destinations.find(
          (item) => normalizeCycle2027GroupName(item.groupName) === groupName
        )?.destination ?? 'Destino sin cargar';
      if (!groups.has(groupName))
        groups.set(groupName, { groupName, destination, participants: [] });
      const group = groups.get(groupName);
      let participant = group.participants.find(
        (item: any) => item.childId === child.id
      );
      if (!participant) {
        participant = {
          childId: child.id,
          name: `${child.name} ${child.lastName}`.trim(),
          directions: [],
        };
        group.participants.push(participant);
      }
      participant.directions.push(trip.direction);
    }
    const manifest = {
      serviceDayId: day.id,
      date: day.date.toISOString(),
      closedAt: new Date().toISOString(),
      groups: Array.from(groups.values())
        .map((group) => ({
          ...group,
          participants: group.participants
            .map((participant: any) => ({
              ...participant,
              directions: Array.from(new Set(participant.directions)).sort(),
            }))
            .sort((a: any, b: any) => a.name.localeCompare(b.name, 'es')),
        }))
        .sort((a, b) => a.groupName.localeCompare(b.groupName, 'es')),
    };
    await prisma.dbAuditLog.create({
      data: {
        model: 'TransportServiceDay',
        action: 'close_trip',
        recordId: day.id,
        userId: session!.user.id,
        after: manifest,
      },
    });
    return NextResponse.json({ manifest }, { status: 201 });
  }
  if (data.action === 'paymentForChild') {
    const day = data.serviceDayId
      ? await prisma.transportServiceDay.findFirst({
          where: {
            id: data.serviceDayId,
            weekId: data.weekId,
            hasService: true,
          },
          select: { id: true },
        })
      : null;
    if (data.serviceDayId && !day)
      return NextResponse.json({ error: 'invalid_day' }, { status: 400 });
    const detailedLegs = await prisma.transportReservationLeg.findMany({
      where: {
        reservation: { childId: data.childId, status: 'ACTIVE' },
        serviceDay: {
          weekId: data.weekId,
          ...(day ? { id: day.id } : { hasService: true }),
        },
      },
      select: {
        id: true,
        price: true,
        paymentParts: { select: { amount: true } },
      },
    });
    const parts = detailedLegs
      .map((leg: any) => ({
        legId: leg.id,
        amount: Math.max(
          0,
          leg.price -
            leg.paymentParts.reduce(
              (sum: number, part: any) => sum + part.amount,
              0
            )
        ),
      }))
      .filter((part: any) => part.amount > 0);
    const amount = parts.reduce(
      (sum: number, part: any) => sum + part.amount,
      0
    );
    if (!amount)
      return NextResponse.json({ error: 'nothing_to_pay' }, { status: 409 });
    await prisma.transportPayment.create({
      data: {
        amount,
        method: data.method,
        recordedById: session!.user.id,
        parts: { create: parts },
      },
    });
    return NextResponse.json({ ok: true, amount }, { status: 201 });
  }
  if (data.action === 'undoPayment') {
    const requestedPaymentIds = (data.paymentIds ?? [
      data.paymentId,
    ]) as string[];
    const paymentIds = Array.from(new Set<string>(requestedPaymentIds));
    if (paymentIds.length !== requestedPaymentIds.length)
      return NextResponse.json({ error: 'duplicate_payment' }, { status: 400 });
    const payments = await prisma.transportPayment.findMany({
      where: { id: { in: paymentIds } },
      select: {
        id: true,
        amount: true,
        method: true,
        createdAt: true,
        parts: {
          select: {
            legId: true,
            amount: true,
            leg: { select: { reservation: { select: { userId: true } } } },
          },
        },
      },
    });
    if (
      payments.length !== paymentIds.length ||
      payments.some((payment: any) => !payment.parts.length)
    )
      return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const familyIds = new Set(
      payments.flatMap((payment: any) =>
        payment.parts.map((part: any) => part.leg.reservation.userId)
      )
    );
    if (familyIds.size !== 1)
      return NextResponse.json(
        { error: 'mixed_family_payment_not_reversible' },
        { status: 409 }
      );
    const voidedPaymentIds = await getVoidedTransportPaymentIds(paymentIds);
    if (voidedPaymentIds.size)
      return NextResponse.json(
        { error: 'payment_already_voided' },
        { status: 409 }
      );
    const voidedAt = new Date();
    await basePrisma.$transaction(async (tx) => {
      for (const payment of payments) {
        await tx.dbAuditLog.create({
          data: {
            model: 'TransportPayment',
            action: 'void_payment',
            recordId: payment.id,
            userId: session!.user.id,
            before: {
              amount: payment.amount,
              method: payment.method,
              createdAt: payment.createdAt.toISOString(),
              parts: payment.parts.map((part: any) => ({
                legId: part.legId,
                amount: part.amount,
              })),
            },
            after: { voidedAt: voidedAt.toISOString() },
          },
        });
      }
    });
    return NextResponse.json({ ok: true });
  }
  if (data.action === 'paymentForFamily') {
    const day = data.serviceDayId
      ? await prisma.transportServiceDay.findFirst({
          where: {
            id: data.serviceDayId,
            weekId: data.weekId,
            hasService: true,
          },
          select: { id: true },
        })
      : null;
    if (data.serviceDayId && !day)
      return NextResponse.json({ error: 'invalid_day' }, { status: 400 });
    const [serviceDays, allFamilyLegs] = await Promise.all([
      prisma.transportServiceDay.findMany({
        where: { weekId: data.weekId, hasService: true },
        select: { id: true },
      }),
      prisma.transportReservationLeg.findMany({
        where: {
          reservation: { userId: data.familyUserId, status: 'ACTIVE' },
          serviceDay: { weekId: data.weekId, hasService: true },
        },
        select: {
          id: true,
          serviceDayId: true,
          price: true,
          reservation: { select: { childId: true } },
          paymentParts: {
            select: { paymentId: true, amount: true },
          },
        },
      }),
    ]);
    const fullWeekChildIds = getFullWeekChildIds(
      serviceDays.map((item: any) => item.id),
      allFamilyLegs.map((leg: any) => ({
        childId: leg.reservation.childId,
        serviceDayId: leg.serviceDayId,
      }))
    );
    const familyLegs = allFamilyLegs.filter((leg: any) =>
      day
        ? !fullWeekChildIds.has(leg.reservation.childId) &&
          leg.serviceDayId === day.id
        : fullWeekChildIds.has(leg.reservation.childId)
    );
    if (!familyLegs.length)
      return NextResponse.json(
        { error: 'no_family_reservations' },
        { status: 404 }
      );
    const paymentIds = Array.from(
      new Set(
        familyLegs.flatMap((leg: any) =>
          leg.paymentParts.map((part: any) => part.paymentId)
        )
      )
    );
    const voidedPaymentIds = await getVoidedTransportPaymentIds(paymentIds);
    const parts = familyLegs
      .map((leg: any) => ({
        legId: leg.id,
        amount: Math.max(
          0,
          leg.price -
            leg.paymentParts.reduce(
              (sum: number, part: any) =>
                sum + (voidedPaymentIds.has(part.paymentId) ? 0 : part.amount),
              0
            )
        ),
      }))
      .filter((part: any) => part.amount > 0);
    const amount = parts.reduce(
      (sum: number, part: any) => sum + part.amount,
      0
    );
    if (!amount)
      return NextResponse.json({ error: 'nothing_to_pay' }, { status: 409 });
    const fixedFare = day ? 8000 : 25000;
    const expectedAmount =
      new Set(familyLegs.map((leg: any) => leg.reservation.childId)).size *
      fixedFare;
    if (amount !== expectedAmount)
      return NextResponse.json(
        { error: 'fixed_fare_requires_full_payment' },
        { status: 409 }
      );
    await prisma.transportPayment.create({
      data: {
        amount,
        method: data.method,
        recordedById: session!.user.id,
        parts: { create: parts },
      },
    });
    return NextResponse.json({ ok: true, amount }, { status: 201 });
  }
  const legs = await prisma.transportReservationLeg.findMany({
    where: { id: { in: data.legIds }, reservation: { status: 'ACTIVE' } },
    select: { id: true },
  });
  if (legs.length !== new Set(data.legIds).size)
    return NextResponse.json({ error: 'invalid_legs' }, { status: 400 });
  const detailedLegs = await prisma.transportReservationLeg.findMany({
    where: { id: { in: data.legIds } },
    include: { paymentParts: { select: { amount: true } } },
  });
  const outstanding = detailedLegs.reduce(
    (total, leg) =>
      total +
      Math.max(
        0,
        leg.price - leg.paymentParts.reduce((sum, part) => sum + part.amount, 0)
      ),
    0
  );
  if (data.amount > outstanding)
    return NextResponse.json(
      { error: 'amount_exceeds_outstanding' },
      { status: 400 }
    );
  const allocations = detailedLegs.map((leg) =>
    Math.max(
      0,
      leg.price - leg.paymentParts.reduce((sum, part) => sum + part.amount, 0)
    )
  );
  let remaining = data.amount;
  const parts = detailedLegs
    .map((leg, index) => {
      const amount = Math.min(allocations[index], remaining);
      remaining -= amount;
      return { legId: leg.id, amount };
    })
    .filter((part) => part.amount > 0);
  await prisma.transportPayment.create({
    data: {
      amount: data.amount,
      method: data.method,
      note: data.note,
      recordedById: session!.user.id,
      parts: { create: parts },
    },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
