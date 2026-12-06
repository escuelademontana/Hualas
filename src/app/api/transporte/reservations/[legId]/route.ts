import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { basePrisma, prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';
import { isTransportReservationOpen } from '@/lib/transport/schedule';

export async function DELETE(
  _request: Request,
  { params }: { params: { legId: string } }
) {
  if (!transportRegistrationEnabled())
    return NextResponse.json(
      { error: 'registration_unavailable' },
      { status: 503 }
    );
  const context = await getTransportUser();
  if (!context)
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const leg = await prisma.transportReservationLeg.findFirst({
    where: {
      id: params.legId,
      reservation: { userId: context.user.id, status: 'ACTIVE' },
    },
    include: { serviceDay: { select: { date: true } } },
  });
  if (!leg) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (!isTransportReservationOpen(leg.serviceDay.date))
    return NextResponse.json(
      { error: 'change_window_closed' },
      { status: 409 }
    );
  const result = await basePrisma
    .$transaction(
      async (tx) => {
        const pair = await tx.transportReservationLeg.findMany({
          where: {
            reservationId: leg.reservationId,
            serviceDayId: leg.serviceDayId,
          },
          select: {
            id: true,
            direction: true,
            paymentParts: { select: { paymentId: true } },
          },
        });
        const isRoundTrip =
          pair.length === 2 &&
          pair.some((item) => item.direction === 'OUTBOUND') &&
          pair.some((item) => item.direction === 'RETURN');
        if (pair.length !== 1 && !isRoundTrip) throw new Error('invalid_trip');
        if (pair.some((item) => item.paymentParts.length))
          throw new Error('paid_trip_requires_staff');
        return tx.transportReservationLeg.deleteMany({
          where: {
            id: { in: (isRoundTrip ? pair : [leg]).map((item) => item.id) },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
    .catch((error) => error);
  if (result instanceof Error) {
    return NextResponse.json({ error: result.message }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}
