import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { basePrisma, prisma } from '@/lib/prisma';
import {
  getTransportUser,
  hasTransportAdminAccess,
} from '@/lib/transport/access';

const weekSchema = z.object({
  action: z.literal('saveWeek'),
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  dailyPrice: z.number().int().min(0),
  fourDayPrice: z.number().int().min(0),
  capacity: z.union([z.literal(15), z.literal(19)]),
  isPublished: z.boolean(),
  days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(14),
});
const destinationSchema = z.object({
  action: z.literal('destination'),
  weekId: z.string().min(1),
  serviceDayId: z.string().optional(),
  groupName: z.string().trim().min(1).max(80),
  destination: z.string().trim().min(1).max(120),
});
const attendanceSchema = z.object({
  action: z.literal('attendance'),
  legId: z.string().min(1),
  boarded: z.boolean(),
});
const paymentSchema = z.object({
  action: z.literal('payment'),
  legIds: z.array(z.string().min(1)).min(1).max(80),
  amount: z.number().int().positive(),
  method: z.enum(['CASH', 'MERCADO_PAGO_IN_PERSON']),
  note: z.string().max(500).optional(),
});

export async function GET() {
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  if (!(await hasTransportAdminAccess(context.user.id)))
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const weeks = await prisma.transportWeek.findMany({
    include: {
      days: {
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
                    },
                  },
                  user: { select: { name: true, email: true, phone: true } },
                },
              },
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
      },
    },
    orderBy: { startsAt: 'desc' },
  });
  return NextResponse.json({ weeks });
}

export async function POST(request: Request) {
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const session = await getServerSession(authOptions);
  if (!(await hasTransportAdminAccess(context.user.id)))
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const action = (body as { action?: string } | null)?.action;
  const parsed =
    action === 'saveWeek'
      ? weekSchema.safeParse(body)
      : action === 'destination'
        ? destinationSchema.safeParse(body)
        : action === 'attendance'
          ? attendanceSchema.safeParse(body)
          : action === 'payment'
            ? paymentSchema.safeParse(body)
            : { success: false as const, error: null };
  if (!parsed.success)
    return NextResponse.json({ error: 'invalid_data' }, { status: 400 });
  const data = parsed.data as any;
  if (data.action === 'saveWeek') {
    if (new Date(data.endsAt) < new Date(data.startsAt))
      return NextResponse.json(
        { error: 'invalid_date_range' },
        { status: 400 }
      );
    const validDays = data.days.every((date: string) => {
      const parsedDate = new Date(`${date}T00:00:00.000Z`);
      return (
        parsedDate.toISOString().slice(0, 10) === date &&
        date >= data.startsAt.slice(0, 10) &&
        date <= data.endsAt.slice(0, 10)
      );
    });
    if (!validDays)
      return NextResponse.json(
        { error: 'invalid_service_day' },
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
              capacity: data.capacity,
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
              capacity: data.capacity,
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
            capacity: data.capacity,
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
    const day = data.serviceDayId
      ? await prisma.transportServiceDay.findFirst({
          where: { id: data.serviceDayId, weekId: data.weekId },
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
