import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isAccountingRole } from '@/lib/accounting';
import { prisma } from '@/lib/prisma';
import { getSocialFeeDeadline } from '@/lib/social-fee-arrears';

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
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
  const communicatedAt =
    typeof data.communicatedAt === 'string'
      ? new Date(data.communicatedAt)
      : null;
  const communicationNote =
    typeof data.communicationNote === 'string'
      ? data.communicationNote.trim()
      : '';
  const decisionReference =
    typeof data.decisionReference === 'string'
      ? data.decisionReference.trim()
      : '';
  const communicationAddress =
    typeof data.communicationAddress === 'string'
      ? data.communicationAddress.trim()
      : '';
  if (
    !communicatedAt ||
    Number.isNaN(communicatedAt.getTime()) ||
    communicatedAt.getTime() > Date.now() ||
    !communicationAddress ||
    !decisionReference ||
    !communicationNote ||
    communicationNote.length > 1000 ||
    decisionReference.length > 300 ||
    communicationAddress.length > 300
  ) {
    return NextResponse.json(
      { error: 'Indicá la fecha y constancia de comunicación fehaciente.' },
      { status: 400 }
    );
  }

  const intimation = await prisma.socialFeeIntimation.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      userId: true,
      childId: true,
      unpaidPeriods: true,
      deliveredAt: true,
      dischargeRecordedAt: true,
      dischargeCommunicatedAt: true,
      recipient: { select: { address: true } },
    },
  });
  if (!intimation) {
    return NextResponse.json(
      { error: 'Intimación inexistente.' },
      { status: 404 }
    );
  }
  if (getSocialFeeDeadline(intimation.deliveredAt).getTime() > Date.now()) {
    return NextResponse.json(
      {
        error: 'Todavía está vigente el plazo estatutario de 30 días corridos.',
      },
      { status: 409 }
    );
  }
  if (
    communicatedAt.getTime() <
    getSocialFeeDeadline(intimation.deliveredAt).getTime()
  ) {
    return NextResponse.json(
      {
        error:
          'La comunicación de la baja no puede anteceder al vencimiento del plazo.',
      },
      { status: 400 }
    );
  }
  if (
    !intimation.recipient.address?.trim() ||
    communicationAddress !== intimation.recipient.address.trim()
  ) {
    return NextResponse.json(
      {
        error:
          'La dirección debe coincidir con el domicilio real declarado en el perfil.',
      },
      { status: 409 }
    );
  }
  if (intimation.dischargeRecordedAt || intimation.dischargeCommunicatedAt) {
    return NextResponse.json(
      { error: 'La baja ya fue registrada.' },
      { status: 409 }
    );
  }

  const role = session.user?.role;
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    return NextResponse.json(
      { error: 'Solo una cuenta ADMIN puede registrar una baja estatutaria.' },
      { status: 403 }
    );
  }
  const periods = intimation.unpaidPeriods as {
    month: number;
    year: number;
  }[];
  const payments = await prisma.socialFeePayment.findMany({
    where: {
      userId: intimation.userId,
      childId: intimation.childId,
      OR: periods.map(({ month, year }) => ({
        periodMonth: month,
        periodYear: year,
      })),
    },
    select: { periodMonth: true, periodYear: true },
  });
  if (
    periods.every((period) =>
      payments.some(
        (payment) =>
          payment.periodMonth === period.month &&
          payment.periodYear === period.year
      )
    )
  ) {
    return NextResponse.json(
      {
        error:
          'Las cuotas intimadas fueron regularizadas; no corresponde registrar la baja.',
      },
      { status: 409 }
    );
  }

  const updated = await prisma.socialFeeIntimation.update({
    where: { id: params.id },
    data: {
      dischargeRecordedAt: new Date(),
      dischargeCommunicatedAt: communicatedAt,
      dischargeCommunicationAddress: communicationAddress,
      dischargeDecisionReference: decisionReference,
      dischargeCommunicationNote: communicationNote,
    },
    select: {
      id: true,
      dischargeRecordedAt: true,
      dischargeCommunicatedAt: true,
    },
  });
  return NextResponse.json(updated);
}
