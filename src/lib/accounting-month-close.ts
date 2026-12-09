import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  buildAccountingReportEntries,
  buildAccountingCategoryTotals,
  splitAccountingIncomeEntries,
  summarizeAccounting,
  type ProfessorPaymentLike,
} from '@/lib/accounting-summary';
import { isActivityParticipantBillableForPeriod } from '@/lib/activity-withdrawal';
import { getAccountingIncomeEntries } from '@/lib/accounting-income-service';

export type AccountingMonthCloseActivity = {
  activityId: string;
  activityName: string;
  totalParticipants: number;
  paidParticipants: number;
  pendingParticipants: number;
  paidAmount: number;
};

export type AccountingMonthCloseSnapshot = {
  period: {
    month: number;
    year: number;
    from: string;
    to: string;
  };
  balances: {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    positiveBalance: number;
    movementIncome: number;
    movementExpense: number;
    manualIncome: number;
    mercadoPagoIncome: number;
    additionalIncome: number;
    professorExpense: number;
  };
  activityReports: AccountingMonthCloseActivity[];
  categoryTotals: Record<string, { income: number; expense: number }>;
  entriesCount: number;
};

export function getAccountingPeriodBounds(month: number, year: number) {
  return {
    periodStart: new Date(year, month - 1, 1, 0, 0, 0, 0),
    periodEnd: new Date(year, month, 0, 23, 59, 59, 999),
  };
}

function parsePersonName(person: {
  name?: string | null;
  lastName?: string | null;
}) {
  return `${person.name ?? ''} ${person.lastName ?? ''}`.trim() || 'Sin nombre';
}

function isDateInRange(
  value: Date | string | null | undefined,
  from: Date,
  to: Date
) {
  if (!value) return false;
  const date = value instanceof Date ? value : new Date(value);
  return !Number.isNaN(date.getTime()) && date >= from && date <= to;
}

export async function buildAccountingMonthCloseSnapshot({
  month,
  year,
}: {
  month: number;
  year: number;
}): Promise<AccountingMonthCloseSnapshot> {
  const { periodStart, periodEnd } = getAccountingPeriodBounds(month, year);
  const dateFilter: Prisma.DateTimeFilter = {
    gte: periodStart,
    lte: periodEnd,
  };

  const [movements, incomeEntries, paidProfessorPayments, activities] =
    await Promise.all([
      prisma.accountingMovement.findMany({
        where: { date: dateFilter },
        orderBy: { date: 'desc' },
        include: { activity: { select: { id: true, name: true } } },
      }),
      getAccountingIncomeEntries({ from: periodStart, to: periodEnd }),
      prisma.professorPayment.findMany({
        where: {
          status: 'PAID',
          paidAt: dateFilter,
        },
        orderBy: { paidAt: 'desc' },
        include: {
          activity: { select: { id: true, name: true } },
          professorProfile: {
            include: { user: { select: { name: true, lastName: true } } },
          },
        },
      }),
      prisma.activity.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          price: true,
          participants: {
            select: {
              id: true,
              status: true,
              withdrawnAt: true,
              receipt: true,
              receiptDate: true,
              payments: {
                where: { paidAt: dateFilter },
                select: { id: true, amount: true },
              },
            },
          },
        },
      }),
    ]);

  const { manualPayments, mpPayments, additionalIncome } =
    splitAccountingIncomeEntries(incomeEntries);

  const reportProfessorPayments: ProfessorPaymentLike[] =
    paidProfessorPayments.map((payment) => ({
      id: payment.id,
      paidAt: payment.paidAt,
      amount: payment.amount,
      professorName: parsePersonName(payment.professorProfile.user),
      activityId: payment.activityId,
      activityName: payment.activity?.name ?? null,
    }));

  const summary = summarizeAccounting({
    movements,
    manualPayments,
    mpPayments,
    professorPayments: reportProfessorPayments,
    additionalIncome,
  });
  const entries = buildAccountingReportEntries({
    movements,
    manualPayments,
    mpPayments,
    professorPayments: reportProfessorPayments,
    additionalIncome,
  });

  const movementIncome = movements
    .filter((movement) => movement.type === 'INCOME')
    .reduce((sum, movement) => sum + movement.amount, 0);
  const movementExpense = movements
    .filter((movement) => movement.type === 'EXPENSE')
    .reduce((sum, movement) => sum + movement.amount, 0);

  const activityReports = activities.map((activity) => {
    const billableParticipants = activity.participants.filter((participant) =>
      isActivityParticipantBillableForPeriod(participant, periodStart)
    );
    const paidParticipants = billableParticipants.filter(
      (participant) =>
        participant.payments.length > 0 ||
        (Boolean(participant.receipt) &&
          isDateInRange(participant.receiptDate, periodStart, periodEnd))
    );
    const paidAmount = billableParticipants.reduce((sum, participant) => {
      const registeredPaymentsAmount = participant.payments.reduce(
        (paymentSum, payment) => paymentSum + payment.amount,
        0
      );

      if (registeredPaymentsAmount > 0) return sum + registeredPaymentsAmount;
      if (
        participant.receipt &&
        isDateInRange(participant.receiptDate, periodStart, periodEnd)
      ) {
        return sum + activity.price;
      }

      return sum;
    }, 0);

    return {
      activityId: activity.id,
      activityName: activity.name,
      totalParticipants: billableParticipants.length,
      paidParticipants: paidParticipants.length,
      pendingParticipants: Math.max(
        billableParticipants.length - paidParticipants.length,
        0
      ),
      paidAmount,
    };
  });

  return {
    period: {
      month,
      year,
      from: periodStart.toISOString(),
      to: periodEnd.toISOString(),
    },
    balances: {
      totalIncome: summary.totalIncome,
      totalExpense: summary.totalExpense,
      netBalance: summary.netBalance,
      positiveBalance: Math.max(summary.netBalance, 0),
      movementIncome,
      movementExpense,
      manualIncome: summary.manualIncome,
      mercadoPagoIncome: summary.mpIncome,
      additionalIncome: summary.additionalIncome,
      professorExpense: summary.professorExpense,
    },
    activityReports,
    categoryTotals: buildAccountingCategoryTotals(entries),
    entriesCount: entries.length,
  };
}
