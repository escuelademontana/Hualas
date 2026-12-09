import { prisma } from '@/lib/prisma';
import {
  mergeAccountingIncomeSources,
  type AccountingIncomeEntry,
  type AccountingIncomeProvider,
} from './accounting-income';

function buildDateFilter(from?: Date, to?: Date) {
  return {
    ...(from ? { gte: from } : {}),
    ...(to ? { lte: to } : {}),
  };
}

function fullName(person: { name?: string | null; lastName?: string | null }) {
  return `${person.name ?? ''} ${person.lastName ?? ''}`.trim() || 'Sin nombre';
}

function isPaymentProvider(value: string): value is AccountingIncomeProvider {
  return ['MANUAL_TRANSFER', 'MERCADO_PAGO', 'CASH', 'OTHER'].includes(value);
}

export async function getAccountingIncomeEntries({
  from,
  to,
}: {
  from?: Date;
  to?: Date;
} = {}): Promise<AccountingIncomeEntry[]> {
  const dateFilter = buildDateFilter(from, to);
  const hasDateFilter = Boolean(from || to);
  const [
    payments,
    paymentReferences,
    socialFeePayments,
    activityPayments,
    legacyActivityReceipts,
  ] = await Promise.all([
    prisma.payment.findMany({
      where: {
        status: 'APPROVED',
        ...(hasDateFilter
          ? {
              OR: [
                { paidAt: dateFilter },
                { paidAt: null, updatedAt: dateFilter },
                { paidAt: null, createdAt: dateFilter },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        providerPaymentId: true,
        provider: true,
        status: true,
        amount: true,
        paidAt: true,
        updatedAt: true,
        createdAt: true,
        payerName: true,
        receiptUrl: true,
        order: {
          select: {
            responsibleName: true,
            total: true,
            items: {
              select: {
                description: true,
                total: true,
                billableConcept: { select: { code: true } },
                activity: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    }),
    prisma.payment.findMany({
      select: { id: true, providerPaymentId: true },
    }),
    prisma.socialFeePayment.findMany({
      where: hasDateFilter ? { createdAt: dateFilter } : undefined,
      select: {
        id: true,
        mercadoPagoPaymentId: true,
        amount: true,
        createdAt: true,
        user: { select: { name: true, lastName: true } },
        child: { select: { name: true, lastName: true } },
      },
    }),
    prisma.activityParticipantPayment.findMany({
      where: hasDateFilter ? { paidAt: dateFilter } : undefined,
      select: {
        id: true,
        paymentReference: true,
        amount: true,
        paidAt: true,
        user: { select: { name: true, lastName: true } },
        child: { select: { name: true, lastName: true } },
        activity: { select: { id: true, name: true } },
      },
    }),
    prisma.activityParticipant.findMany({
      where: {
        receipt: { not: null },
        ...(hasDateFilter ? { receiptDate: dateFilter } : {}),
      },
      select: {
        id: true,
        receipt: true,
        receiptDate: true,
        activity: { select: { id: true, name: true, price: true } },
        user: { select: { name: true, lastName: true } },
        child: { select: { name: true, lastName: true } },
      },
    }),
  ]);

  return mergeAccountingIncomeSources({
    paymentReferences,
    payments: payments.map((payment) => ({
      id: payment.id,
      providerPaymentId: payment.providerPaymentId,
      provider: isPaymentProvider(payment.provider)
        ? payment.provider
        : 'OTHER',
      status: payment.status,
      amount: payment.amount,
      paidAt: payment.paidAt,
      updatedAt: payment.updatedAt,
      createdAt: payment.createdAt,
      payerName: payment.payerName,
      receiptUrl: payment.receiptUrl,
      responsibleName: payment.order.responsibleName,
      orderTotal: payment.order.total,
      items: payment.order.items.map((item) => ({
        description: item.description,
        conceptCode: item.billableConcept.code,
        total: item.total,
        activityId: item.activity?.id ?? null,
        activityName: item.activity?.name ?? null,
      })),
    })),
    socialFeePayments: socialFeePayments.map((payment) => ({
      id: payment.id,
      paymentReference: payment.mercadoPagoPaymentId,
      amount: payment.amount,
      createdAt: payment.createdAt,
      participantName: payment.child
        ? fullName(payment.child)
        : fullName(payment.user),
    })),
    activityPayments: activityPayments.map((payment) => ({
      id: payment.id,
      paymentReference: payment.paymentReference,
      amount: payment.amount,
      paidAt: payment.paidAt,
      participantName: payment.child
        ? `${fullName(payment.child)} · Responsable: ${fullName(payment.user)}`
        : fullName(payment.user),
      activityId: payment.activity.id,
      activityName: payment.activity.name,
    })),
    legacyActivityReceipts: legacyActivityReceipts.flatMap((payment) =>
      payment.receipt
        ? [
            {
              id: payment.id,
              receipt: payment.receipt,
              amount: payment.activity.price,
              receiptDate: payment.receiptDate,
              createdAt: null,
              participantName: payment.child
                ? `${fullName(payment.child)} · Responsable: ${fullName(payment.user)}`
                : fullName(payment.user),
              activityId: payment.activity.id,
              activityName: payment.activity.name,
            },
          ]
        : []
    ),
    from,
    to,
  });
}
