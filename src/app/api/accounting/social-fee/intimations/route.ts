import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAccountingRole } from '@/lib/accounting';
import { prisma } from '@/lib/prisma';
import { getSocialFeeArrearsForUser } from '@/lib/social-fee-arrears';

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!isAccountingRole(session?.user?.role)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }

  const data = body as Record<string, unknown>;
  const userId = typeof data.userId === 'string' ? data.userId : '';
  const childId = typeof data.childId === 'string' ? data.childId : null;
  const deliveryMethod =
    typeof data.deliveryMethod === 'string' ? data.deliveryMethod.trim() : '';
  const deliveryEvidence =
    typeof data.deliveryEvidence === 'string'
      ? data.deliveryEvidence.trim()
      : '';
  const deliveredAt =
    typeof data.deliveredAt === 'string' ? new Date(data.deliveredAt) : null;

  if (
    !userId ||
    !deliveryMethod ||
    !deliveryEvidence ||
    !deliveredAt ||
    Number.isNaN(deliveredAt.getTime()) ||
    deliveredAt.getTime() > Date.now() ||
    deliveryEvidence.length < 5 ||
    deliveryMethod.length > 80 ||
    deliveryEvidence.length > 1000
  ) {
    return NextResponse.json(
      { error: 'Completá fecha de entrega, medio y constancia.' },
      { status: 400 }
    );
  }

  if (childId) {
    const child = await prisma.child.findFirst({
      where: { id: childId, userId },
      select: { id: true },
    });
    if (!child) {
      return NextResponse.json(
        { error: 'La persona no pertenece a esta cuenta familiar.' },
        { status: 400 }
      );
    }
  }

  const arrear = (await getSocialFeeArrearsForUser(userId)).find(
    (entry) => entry.childId === childId
  );
  if (!arrear) {
    return NextResponse.json(
      {
        error:
          'La persona ya no reúne tres cuotas impagas en los períodos evaluados.',
      },
      { status: 409 }
    );
  }

  const previous = await prisma.socialFeeIntimation.findMany({
    where: {
      userId,
      childId,
      dischargeRecordedAt: null,
    },
    select: { unpaidPeriods: true },
  });
  const previousPeriods = previous.flatMap(
    (entry) => entry.unpaidPeriods as { month: number; year: number }[]
  );
  const previouslyPaid = previousPeriods.length
    ? await prisma.socialFeePayment.findMany({
        where: {
          userId,
          childId,
          OR: previousPeriods.map(({ month, year }) => ({
            periodMonth: month,
            periodYear: year,
          })),
        },
        select: { periodMonth: true, periodYear: true },
      })
    : [];
  const duplicate = previous.some((entry) => {
    const periods = entry.unpaidPeriods as { month: number; year: number }[];
    return !periods.every((period) =>
      previouslyPaid.some(
        (payment) =>
          payment.periodMonth === period.month &&
          payment.periodYear === period.year
      )
    );
  });
  if (duplicate) {
    return NextResponse.json(
      { error: 'Ya hay una intimación registrada para estos períodos.' },
      { status: 409 }
    );
  }

  const intimation = await prisma.socialFeeIntimation.create({
    data: {
      userId,
      childId,
      unpaidPeriods: arrear.periods,
      memberNameSnapshot: arrear.memberName,
      recipientNameSnapshot: arrear.payerName,
      recipientAddressSnapshot: arrear.payerAddress,
      deliveredAt,
      deliveryMethod,
      deliveryEvidence,
      createdById: (session.user as { id: string }).id,
    },
    select: { id: true, deliveredAt: true },
  });

  return NextResponse.json(intimation, { status: 201 });
}
