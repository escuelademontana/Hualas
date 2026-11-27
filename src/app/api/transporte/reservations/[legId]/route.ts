import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  getTransportUser,
  transportRegistrationEnabled,
} from '@/lib/transport/access';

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
    include: {
      serviceDay: { select: { date: true } },
      paymentParts: { select: { amount: true } },
    },
  });
  if (!leg) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (leg.serviceDay.date <= new Date())
    return NextResponse.json(
      { error: 'change_window_closed' },
      { status: 409 }
    );
  if (leg.paymentParts.length)
    return NextResponse.json(
      { error: 'paid_trip_requires_staff' },
      { status: 409 }
    );
  await prisma.transportReservationLeg.delete({ where: { id: leg.id } });
  return NextResponse.json({ ok: true });
}
