import type { MovementType } from './accounting';
import type { AccountingIncomeEntry } from './accounting-income';

export type AccountingMovementLike = {
  id: string;
  date: Date | string;
  amount: number;
  type: MovementType;
  category: string;
  description: string;
  receiptNumber?: string | null;
  activityId?: string | null;
  activityName?: string | null;
  activity?: { id: string; name: string } | null;
};

export type ManualPaymentLike = {
  id: string;
  paidAt: Date | string | null;
  amount: number;
  customerName: string;
  activities: string[];
  receiptUrl?: string | null;
  cashboxId?: string;
  cashboxName?: string;
  category?: string;
};

export type MercadoPagoLike = {
  id: string;
  receiptDate: Date | string | null;
  amount: number;
  participantName: string;
  activityName: string;
  receipt?: string | null;
  cashboxId?: string;
  cashboxName?: string;
  category?: string;
};

export type ProfessorPaymentLike = {
  id: string;
  paidAt: Date | string | null;
  amount: number;
  professorName: string;
  activityId?: string | null;
  activityName?: string | null;
  activity?: { id: string; name: string } | null;
};

export type AdditionalAccountingIncomeLike = {
  id: string;
  date: Date | string;
  source: string;
  category: string;
  description: string;
  amount: number;
  reference?: string | null;
  cashboxId?: string;
  cashboxName?: string;
};

export type AccountingReportEntry = {
  id: string;
  date: string;
  source: string;
  type: MovementType;
  category: string;
  description: string;
  amount: number;
  reference: string | null;
  cashboxId: string;
  cashboxName: string;
};

export type AccountingSummaryInput = {
  movements: AccountingMovementLike[];
  manualPayments: ManualPaymentLike[];
  mpPayments: MercadoPagoLike[];
  professorPayments?: ProfessorPaymentLike[];
  additionalIncome?: AdditionalAccountingIncomeLike[];
};

export function splitAccountingIncomeEntries(entries: AccountingIncomeEntry[]) {
  return {
    manualPayments: entries
      .filter((entry) => entry.provider === 'MANUAL_TRANSFER')
      .map((entry) => ({
        id: entry.id,
        paidAt: entry.date,
        amount: entry.amount,
        customerName: entry.participantName,
        activities: entry.activityNames,
        receiptUrl: entry.receiptUrl,
        cashboxId: entry.cashboxId,
        cashboxName: entry.cashboxName,
        category: entry.category,
      })),
    mpPayments: entries
      .filter((entry) => entry.provider === 'MERCADO_PAGO')
      .map((entry) => ({
        id: entry.id,
        receiptDate: entry.date,
        amount: entry.amount,
        participantName: entry.participantName,
        activityName: entry.activityNames.join(' / ') || entry.category,
        receipt: entry.reference,
        cashboxId: entry.cashboxId,
        cashboxName: entry.cashboxName,
        category: entry.category,
      })),
    additionalIncome: entries
      .filter(
        (entry) =>
          entry.provider !== 'MANUAL_TRANSFER' &&
          entry.provider !== 'MERCADO_PAGO'
      )
      .map((entry) => ({
        id: entry.id,
        date: entry.date,
        source: entry.source,
        category: entry.category,
        description: entry.description,
        amount: entry.amount,
        reference: entry.reference,
        cashboxId: entry.cashboxId,
        cashboxName: entry.cashboxName,
      })),
  };
}

export type AccountingSummary = {
  movementIncome: number;
  movementExpense: number;
  manualIncome: number;
  mpIncome: number;
  professorExpense: number;
  additionalIncome: number;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
};

export type AccountingCategoryTotals = Record<
  string,
  {
    income: number;
    expense: number;
  }
>;

export type AccountingCashboxTotals = Record<
  string,
  {
    name: string;
    income: number;
    expense: number;
  }
>;

function toIsoDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function sumAmounts(items: Array<{ amount: number }>) {
  return items.reduce((sum, item) => sum + item.amount, 0);
}

export function buildAccountingCategoryTotals(
  entries: Array<Pick<AccountingReportEntry, 'category' | 'type' | 'amount'>>
): AccountingCategoryTotals {
  const totals: AccountingCategoryTotals = {};

  for (const entry of entries) {
    if (!totals[entry.category]) {
      totals[entry.category] = { income: 0, expense: 0 };
    }

    if (entry.type === 'INCOME') {
      totals[entry.category].income += entry.amount;
    } else {
      totals[entry.category].expense += entry.amount;
    }
  }

  return totals;
}

export function buildAccountingCashboxTotals(
  entries: Array<
    Pick<AccountingReportEntry, 'cashboxId' | 'cashboxName' | 'type' | 'amount'>
  >
): AccountingCashboxTotals {
  const totals: AccountingCashboxTotals = {};

  for (const entry of entries) {
    const cashbox = (totals[entry.cashboxId] ??= {
      name: entry.cashboxName,
      income: 0,
      expense: 0,
    });

    if (entry.type === 'INCOME') {
      cashbox.income += entry.amount;
    } else {
      cashbox.expense += entry.amount;
    }
  }

  return totals;
}

export function summarizeAccounting({
  movements,
  manualPayments,
  mpPayments,
  professorPayments = [],
  additionalIncome = [],
}: AccountingSummaryInput): AccountingSummary {
  const movementIncome = sumAmounts(
    movements.filter((movement) => movement.type === 'INCOME')
  );
  const movementExpense = sumAmounts(
    movements.filter((movement) => movement.type === 'EXPENSE')
  );
  const manualIncome = sumAmounts(manualPayments);
  const mpIncome = sumAmounts(mpPayments);
  const professorExpense = sumAmounts(professorPayments);
  const additionalIncomeTotal = sumAmounts(additionalIncome);

  return {
    movementIncome,
    movementExpense,
    manualIncome,
    mpIncome,
    professorExpense,
    additionalIncome: additionalIncomeTotal,
    totalIncome:
      movementIncome + manualIncome + mpIncome + additionalIncomeTotal,
    totalExpense: movementExpense + professorExpense,
    netBalance:
      movementIncome +
      manualIncome +
      mpIncome -
      movementExpense -
      professorExpense +
      additionalIncomeTotal,
  };
}

export function buildAccountingReportEntries({
  movements,
  manualPayments,
  mpPayments,
  professorPayments = [],
  additionalIncome = [],
}: AccountingSummaryInput): AccountingReportEntry[] {
  const entries: AccountingReportEntry[] = [
    ...movements.map((movement) => ({
      id: `movement:${movement.id}`,
      date: toIsoDate(movement.date) ?? new Date(0).toISOString(),
      source: 'Movimiento manual' as const,
      type: movement.type,
      category: movement.category,
      description: movement.description,
      amount: movement.amount,
      reference: movement.receiptNumber ?? null,
      cashboxId: movement.activityId ?? movement.activity?.id ?? 'club',
      cashboxName:
        movement.activityName ??
        movement.activity?.name ??
        'Caja social / club',
    })),
    ...manualPayments.map((payment) => ({
      id: `manual:${payment.id}`,
      date: toIsoDate(payment.paidAt) ?? new Date(0).toISOString(),
      source: 'Cobro por transferencia' as const,
      type: 'INCOME' as const,
      category: payment.category ?? 'Transferencias recibidas',
      description: `${payment.customerName} · ${
        payment.activities.length > 0
          ? payment.activities.join(' / ')
          : (payment.category ?? 'Pago')
      }`,
      amount: payment.amount,
      reference: payment.receiptUrl ?? null,
      cashboxId: payment.cashboxId ?? 'unassigned',
      cashboxName: payment.cashboxName ?? 'Caja sin asignar',
    })),
    ...mpPayments.map((payment) => ({
      id: `mp:${payment.id}`,
      date: toIsoDate(payment.receiptDate) ?? new Date(0).toISOString(),
      source: 'Cobro Mercado Pago' as const,
      type: 'INCOME' as const,
      category: payment.category ?? 'Cobros de Mercado Pago',
      description: `${payment.activityName} · ${payment.participantName}`,
      amount: payment.amount,
      reference: payment.receipt ?? null,
      cashboxId: payment.cashboxId ?? 'unassigned',
      cashboxName: payment.cashboxName ?? 'Caja sin asignar',
    })),
    ...professorPayments.map((payment) => ({
      id: `professor:${payment.id}`,
      date: toIsoDate(payment.paidAt) ?? new Date(0).toISOString(),
      source: 'Pago a profesor' as const,
      type: 'EXPENSE' as const,
      category: 'Honorarios profesores',
      description: payment.professorName,
      amount: payment.amount,
      reference: null,
      cashboxId: payment.activityId ?? payment.activity?.id ?? 'club',
      cashboxName:
        payment.activityName ?? payment.activity?.name ?? 'Caja social / club',
    })),
    ...additionalIncome.map((income) => ({
      id: `income:${income.id}`,
      date: toIsoDate(income.date) ?? new Date(0).toISOString(),
      source: income.source,
      type: 'INCOME' as const,
      category: income.category,
      description: income.description,
      amount: income.amount,
      reference: income.reference ?? null,
      cashboxId: income.cashboxId ?? 'unassigned',
      cashboxName: income.cashboxName ?? 'Caja sin asignar',
    })),
  ];

  return entries.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export function filterAccountingReportEntriesByCashbox(
  entries: AccountingReportEntry[],
  cashboxId?: string | null
) {
  if (!cashboxId) return entries;
  return entries.filter((entry) => entry.cashboxId === cashboxId);
}
