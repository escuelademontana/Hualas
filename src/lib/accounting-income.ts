export type AccountingIncomeProvider =
  | 'MANUAL_TRANSFER'
  | 'MERCADO_PAGO'
  | 'CASH'
  | 'OTHER'
  | 'LEGACY';

export type AccountingIncomeEntry = {
  id: string;
  date: Date;
  amount: number;
  provider: AccountingIncomeProvider;
  source: string;
  category: string;
  description: string;
  participantName: string;
  activityNames: string[];
  cashboxId: string;
  cashboxName: string;
  reference: string | null;
  receiptUrl: string | null;
};

export type AccountingIncomePaymentRow = {
  id: string;
  providerPaymentId: string | null;
  provider: AccountingIncomeProvider;
  status: string;
  amount: number;
  paidAt: Date | string | null;
  updatedAt: Date | string | null;
  createdAt: Date | string;
  payerName: string | null;
  receiptUrl: string | null;
  responsibleName: string;
  orderTotal: number;
  items: Array<{
    description: string;
    conceptCode: string;
    total: number;
    activityId: string | null;
    activityName: string | null;
  }>;
};

export type AccountingIncomePaymentReference = {
  id: string;
  providerPaymentId: string | null;
};

export type AccountingSocialFeeIncomeRow = {
  id: string;
  paymentReference: string;
  amount: number;
  createdAt: Date | string;
  participantName: string;
};

export type AccountingActivityIncomeRow = {
  id: string;
  paymentReference: string;
  amount: number;
  paidAt: Date | string;
  participantName: string;
  activityId: string;
  activityName: string;
};

export type AccountingLegacyActivityReceiptRow = {
  id: string;
  receipt: string;
  amount: number;
  receiptDate: Date | string | null;
  createdAt?: Date | string | null;
  participantName: string;
  activityId: string;
  activityName: string;
};

function toDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toPaymentAmount(payment: AccountingIncomePaymentRow) {
  return payment.amount !== 0 ? payment.amount : payment.orderTotal;
}

function paymentSource(provider: AccountingIncomeProvider) {
  switch (provider) {
    case 'MANUAL_TRANSFER':
      return {
        source: 'Cobro por transferencia',
        category: 'Transferencias recibidas',
      };
    case 'MERCADO_PAGO':
      return {
        source: 'Cobro Mercado Pago',
        category: 'Cobros de Mercado Pago',
      };
    case 'CASH':
      return { source: 'Cobro en efectivo', category: 'Efectivo' };
    case 'OTHER':
      return { source: 'Otro medio de cobro', category: 'Otros ingresos' };
    default:
      return { source: 'Cobro registrado', category: 'Otros ingresos' };
  }
}

function incomeItemClassification(
  item: AccountingIncomePaymentRow['items'][number]
) {
  if (item.conceptCode === 'SOCIAL_FEE') {
    return {
      category: 'Cuotas sociales',
      cashboxId: 'club',
      cashboxName: 'Caja social / club',
    };
  }

  if (item.conceptCode === 'ACTIVITY_FEE' && item.activityId) {
    return {
      category: 'Cobros de actividades',
      cashboxId: item.activityId,
      cashboxName: item.activityName ?? 'Actividad sin identificar',
    };
  }

  if (item.conceptCode === 'DISCOUNT') {
    return {
      category: 'Descuentos y bonificaciones',
      cashboxId: 'adjustments',
      cashboxName: 'Ajustes de pago',
    };
  }

  return {
    category: 'Otros ingresos',
    cashboxId: 'unassigned',
    cashboxName: 'Caja sin asignar',
  };
}

export function mergeAccountingIncomeSources({
  payments,
  paymentReferences = [],
  socialFeePayments,
  activityPayments,
  legacyActivityReceipts,
  from,
  to,
}: {
  payments: AccountingIncomePaymentRow[];
  paymentReferences?: AccountingIncomePaymentReference[];
  socialFeePayments: AccountingSocialFeeIncomeRow[];
  activityPayments: AccountingActivityIncomeRow[];
  legacyActivityReceipts: AccountingLegacyActivityReceiptRow[];
  from?: Date;
  to?: Date;
}): AccountingIncomeEntry[] {
  const transactionReferences = new Set<string>();
  for (const payment of [...paymentReferences, ...payments]) {
    transactionReferences.add(payment.id);
    if (payment.providerPaymentId) {
      transactionReferences.add(payment.providerPaymentId);
    }
  }

  const activityReferences = new Set(
    activityPayments.map((payment) => payment.paymentReference)
  );
  const entries: AccountingIncomeEntry[] = [];
  const inRange = (date: Date) =>
    (!from || date >= from) && (!to || date <= to);

  for (const payment of payments) {
    if (payment.status !== 'APPROVED') continue;
    const date =
      toDate(payment.paidAt) ??
      toDate(payment.updatedAt) ??
      toDate(payment.createdAt);
    if (!date || !inRange(date)) continue;

    const participantName =
      payment.payerName ?? payment.responsibleName ?? 'Pago sin nombre';
    const paymentLabel = paymentSource(payment.provider);
    const amount = toPaymentAmount(payment);

    if (payment.items.length === 0) {
      entries.push({
        id: `payment:${payment.id}`,
        date,
        amount,
        provider: payment.provider,
        source: paymentLabel.source,
        category: paymentLabel.category,
        description: participantName,
        participantName,
        activityNames: [],
        cashboxId: 'unassigned',
        cashboxName: 'Caja sin asignar',
        reference: payment.providerPaymentId,
        receiptUrl: payment.receiptUrl,
      });
      continue;
    }

    let allocatedAmount = 0;
    for (const [index, item] of payment.items.entries()) {
      const classification = incomeItemClassification(item);
      allocatedAmount += item.total;
      entries.push({
        id: `payment:${payment.id}:item:${index}`,
        date,
        amount: item.total,
        provider: payment.provider,
        source: paymentLabel.source,
        category: classification.category,
        description: `${participantName} · ${item.description}`,
        participantName,
        activityNames: item.activityName ? [item.activityName] : [],
        cashboxId: classification.cashboxId,
        cashboxName: classification.cashboxName,
        reference: payment.providerPaymentId,
        receiptUrl: payment.receiptUrl,
      });
    }

    const unallocatedAmount = amount - allocatedAmount;
    if (unallocatedAmount !== 0) {
      entries.push({
        id: `payment:${payment.id}:unallocated`,
        date,
        amount: unallocatedAmount,
        provider: payment.provider,
        source: paymentLabel.source,
        category: 'Diferencia de conciliación',
        description: `${participantName} · diferencia entre el pago y el detalle de conceptos`,
        participantName,
        activityNames: [],
        cashboxId: 'unassigned',
        cashboxName: 'Caja sin asignar',
        reference: payment.providerPaymentId,
        receiptUrl: payment.receiptUrl,
      });
    }
  }

  for (const payment of socialFeePayments) {
    if (transactionReferences.has(payment.paymentReference)) continue;
    const date = toDate(payment.createdAt);
    if (!date || !inRange(date)) continue;
    entries.push({
      id: `social-fee:${payment.id}`,
      date,
      amount: payment.amount,
      provider: 'LEGACY',
      source: 'Cuota social',
      category: 'Cuotas sociales',
      description: `${payment.participantName} · Cuota social`,
      participantName: payment.participantName,
      activityNames: [],
      cashboxId: 'club',
      cashboxName: 'Caja social / club',
      reference: payment.paymentReference,
      receiptUrl: null,
    });
  }

  for (const payment of activityPayments) {
    if (transactionReferences.has(payment.paymentReference)) continue;
    const date = toDate(payment.paidAt);
    if (!date || !inRange(date)) continue;
    entries.push({
      id: `activity-payment:${payment.id}`,
      date,
      amount: payment.amount,
      provider: 'LEGACY',
      source: 'Cobro de actividad',
      category: 'Cobros de actividades',
      description: `${payment.participantName} · ${payment.activityName}`,
      participantName: payment.participantName,
      activityNames: [payment.activityName],
      cashboxId: payment.activityId,
      cashboxName: payment.activityName,
      reference: payment.paymentReference,
      receiptUrl: null,
    });
  }

  for (const receipt of legacyActivityReceipts) {
    if (
      transactionReferences.has(receipt.receipt) ||
      activityReferences.has(receipt.receipt)
    ) {
      continue;
    }
    const date = toDate(receipt.receiptDate) ?? toDate(receipt.createdAt);
    if (!date || !inRange(date)) continue;
    entries.push({
      id: `activity-receipt:${receipt.id}`,
      date,
      amount: receipt.amount,
      provider: 'LEGACY',
      source: 'Cobro de actividad',
      category: 'Cobros de actividades',
      description: `${receipt.participantName} · ${receipt.activityName}`,
      participantName: receipt.participantName,
      activityNames: [receipt.activityName],
      cashboxId: receipt.activityId,
      cashboxName: receipt.activityName,
      reference: receipt.receipt,
      receiptUrl: null,
    });
  }

  return entries.sort(
    (left, right) => right.date.getTime() - left.date.getTime()
  );
}
