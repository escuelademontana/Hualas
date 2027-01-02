import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isAccountingRole } from '@/lib/accounting';
import {
  buildAccountingReportEntries,
  buildAccountingCashboxTotals,
  buildAccountingCategoryTotals,
  filterAccountingReportEntriesByCashbox,
  type ProfessorPaymentLike,
  splitAccountingIncomeEntries,
} from '@/lib/accounting-summary';
import { getAccountingIncomeEntries } from '@/lib/accounting-income-service';

function parseDateInput(value: string, endOfDay = false) {
  const [year, month, day] = value.split('-').map((part) => Number(part));
  if (!year || !month || !day) return null;

  return endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
}

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!isAccountingRole((session?.user as any)?.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const activityId = searchParams.get('activityId');

  const fromDate = from ? parseDateInput(from) : null;
  const toDate = to ? parseDateInput(to, true) : null;
  const dateFilter: Prisma.DateTimeFilter = {};
  if (fromDate) dateFilter.gte = fromDate;
  if (toDate) dateFilter.lte = toDate;
  const hasDateFilter = Boolean(fromDate || toDate);

  const [movements, incomeEntries, paidProfessorPayments, activities] =
    await Promise.all([
      prisma.accountingMovement.findMany({
        where: hasDateFilter ? { date: dateFilter } : undefined,
        orderBy: { date: 'desc' },
        include: { activity: { select: { id: true, name: true } } },
      }),
      getAccountingIncomeEntries({
        from: fromDate ?? undefined,
        to: toDate ?? undefined,
      }),
      prisma.professorPayment.findMany({
        where: {
          status: 'PAID',
          ...(hasDateFilter ? { paidAt: dateFilter } : {}),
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
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);

  const { manualPayments, mpPayments, additionalIncome } =
    splitAccountingIncomeEntries(incomeEntries);

  const reportProfessorPayments: ProfessorPaymentLike[] =
    paidProfessorPayments.map((p) => ({
      id: p.id,
      paidAt: p.paidAt,
      amount: p.amount,
      professorName:
        `${p.professorProfile.user.name ?? ''} ${p.professorProfile.user.lastName ?? ''}`.trim() ||
        'Profesor',
      activityId: p.activityId,
      activityName: p.activity?.name ?? null,
    }));

  const allEntries = buildAccountingReportEntries({
    movements,
    manualPayments,
    mpPayments,
    professorPayments: reportProfessorPayments,
    additionalIncome,
  });
  const entries = filterAccountingReportEntriesByCashbox(
    allEntries,
    activityId
  );
  const summary = entries.reduce(
    (totals, entry) => {
      if (entry.type === 'INCOME') totals.totalIncome += entry.amount;
      else totals.totalExpense += entry.amount;
      if (entry.source === 'Cobro por transferencia') {
        totals.totalManualPayments += entry.amount;
      }
      if (entry.source === 'Cobro Mercado Pago') {
        totals.totalMp += entry.amount;
      }
      if (entry.source === 'Pago a profesor') {
        totals.totalProfessorExpense += entry.amount;
      }
      return totals;
    },
    {
      totalIncome: 0,
      totalExpense: 0,
      totalManualPayments: 0,
      totalMp: 0,
      totalProfessorExpense: 0,
    }
  );

  const byCategory = buildAccountingCategoryTotals(entries);
  const byCashbox = buildAccountingCashboxTotals(entries);
  const filteredMpPayments = activityId
    ? mpPayments.filter((payment) => payment.cashboxId === activityId)
    : mpPayments;

  return NextResponse.json({
    totalIncome: summary.totalIncome,
    totalExpense: summary.totalExpense,
    netBalance: summary.totalIncome - summary.totalExpense,
    totalManualPayments: summary.totalManualPayments,
    totalMp: summary.totalMp,
    totalProfessorExpense: summary.totalProfessorExpense,
    byCategory,
    byCashbox,
    activities,
    manualPayments,
    professorPayments: reportProfessorPayments,
    mpPayments: filteredMpPayments,
    additionalIncome,
    movements: activityId
      ? movements.filter((movement) => movement.activityId === activityId)
      : movements,
    entries,
  });
}
