import { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { registerActivityParticipantPayment } from '@/lib/activity-payments';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { MercadoPagoConfig, Payment } from 'mercadopago';
import { getMercadoPagoCredentials } from '@/lib/mercadopago';
import {
  parseSocialFeeParticipants,
  parseSocialFeePaymentLines,
  registerSocialFeePayment,
  type SocialFeeParticipant,
} from '@/lib/social-fee';
import {
  parseMercadoPagoReferences,
  syncMercadoPagoApprovedPayment,
} from '@/lib/services/mercado-pago-accounting-service';
import { parseActivityMonthlyPaymentLines } from '@/lib/cart-checkout';
import {
  getMercadoPagoWebhookSecret,
  verifyMercadoPagoWebhookSignature,
} from '@/lib/mercadopago-webhooks';
import {
  notifyOrderPaymentApproved,
  notifyActivityPaymentApproved,
  notifyActivityCapacityFull,
} from '@/lib/notifications/notification-service';
import { finalizePaidActivityEnrollment } from '@/lib/services/activity-enrollment-finalization';
import { normalizeMercadoPagoMetadata } from '@/lib/mercadopago-metadata';

export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const dataId = url.searchParams.get('data.id') || url.searchParams.get('id');
  const signatureIsValid = verifyMercadoPagoWebhookSignature({
    signatureHeader: req.headers.get('x-signature'),
    requestId: req.headers.get('x-request-id'),
    dataId,
    secret: getMercadoPagoWebhookSecret(),
  });
  if (!signatureIsValid) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let body: Prisma.InputJsonValue | null = null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }

  const topic =
    (body as { type?: string } | null)?.type ||
    url.searchParams.get('type') ||
    url.searchParams.get('topic');
  const id =
    (body as { data?: { id?: string } } | null)?.data?.id ||
    url.searchParams.get('data.id') ||
    url.searchParams.get('id');

  await prisma.mercadoPagoNotification.create({
    data: {
      topic: topic ?? undefined,
      data: body === null ? Prisma.JsonNull : body,
    },
  });

  if (topic !== 'payment' || !id) {
    return NextResponse.json({ received: true });
  }

  const existingPayment = await prisma.payment.findUnique({
    where: { id: `mp-payment:${id}` },
    select: { id: true },
  });
  if (existingPayment) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  const { accessToken } = getMercadoPagoCredentials();
  if (!accessToken) {
    console.error('[mercadopago] Missing access token', { paymentId: id });
    return NextResponse.json(
      { error: 'Payment processing unavailable' },
      { status: 503 }
    );
  }

  const client = new MercadoPagoConfig({
    accessToken,
  });

  try {
    const payment = await new Payment(client).get({ id });

    if (payment.status !== 'approved' || !payment.external_reference) {
      return NextResponse.json({ received: true });
    }

    const metadata = normalizeMercadoPagoMetadata(payment.metadata);
    const references = parseMercadoPagoReferences(
      payment.external_reference,
      metadata.refs
    );

    for (const reference of references) {
      const { activityId, userId, childId, groupId, activityDayId } = reference;

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });

      if (!user || user.role !== 'MEMBER') {
        console.warn(
          `[mercadopago] User ${userId} is not MEMBER (role: ${user?.role}), skipping activity participant creation`
        );
        continue;
      }

      const participantChildId = childId || null;
      const receipt = payment.id?.toString();
      const date = payment.date_approved || payment.date_created || new Date();
      const enrollment = await finalizePaidActivityEnrollment({
        activityId,
        userId,
        childId: participantChildId,
        groupId,
        activityDayId,
        activityDayIds: reference.activityDayIds,
        amount: reference.amount,
        paymentReference: payment.id?.toString() ?? id.toString(),
        paidAt: date,
        receipt,
        receiptDate: date,
      });

      if (enrollment.status === 'skipped') {
        console.warn(
          `[mercadopago] Skipping participant upsert for activity ${activityId}: ${enrollment.reason}`
        );
        continue;
      }

      if (enrollment.created) {
        notifyActivityPaymentApproved(enrollment.participant.id).catch((err) =>
          console.error(
            '[notifications] notifyActivityPaymentApproved failed',
            err
          )
        );
        if (
          enrollment.activityCapacity != null &&
          enrollment.activeParticipantCountBefore + 1 >=
            enrollment.activityCapacity
        ) {
          notifyActivityCapacityFull(activityId).catch((err) =>
            console.error(
              '[notifications] notifyActivityCapacityFull failed',
              err
            )
          );
        }
      }
    }

    const socialFeeAmount = Number(metadata.socialFeeAmount ?? 0);
    const activityMonthlyPaymentLines = parseActivityMonthlyPaymentLines(
      metadata.activityMonthlyPaymentLines
    );
    const socialFeePaymentLines = parseSocialFeePaymentLines(
      metadata.socialFeePaymentLines
    );
    const participants = parseSocialFeeParticipants(
      metadata.socialFeeParticipants
    );
    const legacyShouldChargeSocialFee =
      metadata.shouldChargeSocialFee === true ||
      metadata.shouldChargeSocialFee === 'true';

    const participantsToRegister: SocialFeeParticipant[] =
      participants.length > 0
        ? participants
        : legacyShouldChargeSocialFee
          ? references.map(
              (reference): SocialFeeParticipant => ({
                userId: reference.userId,
                childId: reference.childId,
              })
            )
          : [];

    const paidAt = new Date(
      payment.date_approved || payment.date_created || new Date()
    );
    for (const line of activityMonthlyPaymentLines) {
      await registerActivityParticipantPayment({
        activityParticipantId: line.activityParticipantId,
        activityId: line.activityId,
        userId: line.userId,
        childId: line.childId,
        amount: line.amount,
        paymentReference: payment.id?.toString() ?? id.toString(),
        paidAt,
        periodMonth: line.periodMonth,
        periodYear: line.periodYear,
      });
    }

    if (socialFeePaymentLines.length > 0) {
      for (const line of socialFeePaymentLines) {
        await registerSocialFeePayment({
          userId: line.userId,
          childId: line.childId,
          amount: line.amount,
          mercadoPagoPaymentId: payment.id?.toString() ?? id.toString(),
          periodMonth: line.month,
          periodYear: line.year,
        });
      }
    } else if (socialFeeAmount > 0 && participantsToRegister.length > 0) {
      const uniqueParticipants = new Map(
        participantsToRegister.map((participant) => [
          `${participant.userId}:${participant.childId ?? 'self'}`,
          participant,
        ])
      );

      for (const participant of uniqueParticipants.values()) {
        await registerSocialFeePayment({
          userId: participant.userId,
          childId: participant.childId,
          amount: socialFeeAmount,
          mercadoPagoPaymentId: payment.id?.toString() ?? id.toString(),
        });
      }
    }

    const settlement = await syncMercadoPagoApprovedPayment({
      payment,
      references,
      userId: references[0]?.userId ?? String(metadata.userId ?? ''),
      socialFeeAmount,
      socialFeeParticipantCount:
        socialFeePaymentLines.length || participantsToRegister.length,
      activityMonthlyPaymentLines,
      socialFeePaymentLines,
      chargedSocialFeePaymentLines:
        metadata.chargedSocialFeePaymentLines == null
          ? undefined
          : parseSocialFeePaymentLines(metadata.chargedSocialFeePaymentLines),
      familyDiscountAmount: Number(metadata.familyDiscountAmount ?? 0),
    });

    if (!settlement && payment.external_reference.startsWith('cart|')) {
      throw new Error(
        'Approved cart payment could not be recorded in accounting'
      );
    }

    if (settlement?.created) {
      await notifyOrderPaymentApproved(settlement.paymentId).catch((error) => {
        console.error('[mercadopago] Payment notification failed', {
          paymentId: id,
          error,
        });
      });
    }
  } catch (error) {
    console.error('[mercadopago] Payment processing failed', {
      paymentId: id,
      error,
    });
    return NextResponse.json(
      { error: 'Payment processing failed' },
      { status: 503 }
    );
  }

  return NextResponse.json({ received: true });
}

export async function OPTIONS() {
  return NextResponse.json({});
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const notifications = await prisma.mercadoPagoNotification.findMany({
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json(notifications);
}
