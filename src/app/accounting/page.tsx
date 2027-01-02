import Link from 'next/link';
import { Prisma } from '@prisma/client';
import { getServerSession } from 'next-auth';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/auth';
import {
  formatAccountingDate,
  formatAmount,
  getAccountingManualPaymentAmount,
  getAccountingUserProfileHref,
  getAccountingPaymentDate,
  movementTypeClass,
  movementTypeLabel,
} from '@/lib/accounting';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';
import PersonLink from '@/components/accounting/person-link';
import {
  buildAccountingMovementReceiptUrl,
  buildManualPaymentReceiptUrl,
} from '@/lib/blob-urls';
import { matchesAccountingSearch } from '@/lib/accounting-search';
import {
  buildManualPaymentHistoryActionHref,
  manualPaymentHistoryStatusLabel,
} from '@/lib/accounting-manual-payment-history';
import {
  buildProfessorPaymentDashboardEntries,
  type RecentAccountingEntry,
} from '@/lib/accounting-dashboard';
import MonthCloseButton from './month-close-button';
import { getAccountingIncomeEntries } from '@/lib/accounting-income-service';

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

function formatDateForQuery(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isPendingAccountingDashboardMigrationError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    ['P2021', 'P2022'].includes(error.code)
  );
}

export default async function AccountingDashboardPage({
  searchParams,
}: {
  searchParams?: { q?: string };
}) {
  // Auth gating happens in the parent /accounting layout.
  await getServerSession(authOptions);

  const now = new Date();
  const monthStart = startOfMonth(now);
  const monthEnd = endOfMonth(now);
  let professorPaymentsUnavailable = false;
  let monthCloseUnavailable = false;

  const [
    monthMovements,
    recentMovements,
    monthIncomeEntries,
    recentManualPayments,
    verifiedManualPaymentsCount,
    pendingManualPaymentsCount,
    monthProfessorPayments,
    recentProfessorPayments,
    currentMonthClose,
  ] = await Promise.all([
    prisma.accountingMovement.findMany({
      where: {
        date: {
          gte: monthStart,
          lte: monthEnd,
        },
      },
    }),
    prisma.accountingMovement.findMany({
      orderBy: { date: 'desc' },
      take: 10,
      include: {
        createdBy: {
          select: { name: true, lastName: true },
        },
      },
    }),
    getAccountingIncomeEntries({ from: monthStart, to: monthEnd }),
    prisma.payment.findMany({
      where: {
        provider: 'MANUAL_TRANSFER',
        status: 'PENDING',
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        amount: true,
        status: true,
        payerName: true,
        payerEmail: true,
        receiptUrl: true,
        order: {
          select: {
            responsibleUserId: true,
            responsibleName: true,
            total: true,
          },
        },
        paidAt: true,
        updatedAt: true,
        createdAt: true,
      },
    }),
    prisma.payment.count({
      where: {
        provider: 'MANUAL_TRANSFER',
        status: 'APPROVED',
      },
    }),
    prisma.payment.count({
      where: {
        provider: 'MANUAL_TRANSFER',
        status: 'PENDING',
      },
    }),
    prisma.professorPayment
      .findMany({
        where: {
          status: 'PAID',
          paidAt: {
            gte: monthStart,
            lte: monthEnd,
          },
        },
      })
      .catch((error) => {
        if (isPendingAccountingDashboardMigrationError(error)) {
          professorPaymentsUnavailable = true;
          console.error(
            'Professor payment totals are unavailable. Run the pending Prisma migrations.',
            error
          );
          return [];
        }

        throw error;
      }),
    prisma.professorPayment
      .findMany({
        where: {
          status: 'PAID',
          paidAt: { not: null },
          invoice: { is: { status: 'TRANSFERRED' } },
        },
        orderBy: [{ paidAt: 'desc' }, { updatedAt: 'desc' }],
        take: 10,
        include: {
          professorProfile: {
            include: {
              user: { select: { id: true, name: true, lastName: true } },
            },
          },
          invoice: { select: { id: true, originalName: true } },
          activity: { select: { name: true } },
        },
      })
      .catch((error) => {
        if (isPendingAccountingDashboardMigrationError(error)) {
          professorPaymentsUnavailable = true;
          console.error(
            'Recent professor payment movements are unavailable. Run the pending Prisma migrations.',
            error
          );
          return [];
        }

        throw error;
      }),
    prisma.accountingMonthClose
      .findUnique({
        where: {
          periodYear_periodMonth: {
            periodYear: now.getFullYear(),
            periodMonth: now.getMonth() + 1,
          },
        },
      })
      .catch((error) => {
        if (isPendingAccountingDashboardMigrationError(error)) {
          monthCloseUnavailable = true;
          console.error(
            'Accounting month close data is unavailable. Run the pending Prisma migrations.',
            error
          );
          return null;
        }

        throw error;
      }),
  ]);

  const manualIncome = monthIncomeEntries
    .filter((entry) => entry.provider === 'MANUAL_TRANSFER')
    .reduce((sum, entry) => sum + entry.amount, 0);
  const totalMp = monthIncomeEntries
    .filter((entry) => entry.provider === 'MERCADO_PAGO')
    .reduce((sum, entry) => sum + entry.amount, 0);
  const otherCollectedIncome = monthIncomeEntries
    .filter(
      (entry) =>
        entry.provider !== 'MANUAL_TRANSFER' &&
        entry.provider !== 'MERCADO_PAGO'
    )
    .reduce((sum, entry) => sum + entry.amount, 0);
  const collectedIncome = monthIncomeEntries.reduce(
    (sum, entry) => sum + entry.amount,
    0
  );
  const totalMovementIncome = monthMovements
    .filter((movement) => movement.type === 'INCOME')
    .reduce((sum, movement) => sum + movement.amount, 0);
  const totalMovementExpense = monthMovements
    .filter((movement) => movement.type === 'EXPENSE')
    .reduce((sum, movement) => sum + movement.amount, 0);
  const totalProfessorExpense = monthProfessorPayments.reduce(
    (sum, p) => sum + p.amount,
    0
  );
  const totalExpense = totalMovementExpense + totalProfessorExpense;
  const totalIncome = totalMovementIncome + collectedIncome;
  const netBalance = totalIncome - totalExpense;
  const monthReportHref = (filter?: { type?: string; source?: string }) => {
    const params = new URLSearchParams({
      from: formatDateForQuery(monthStart),
      to: formatDateForQuery(monthEnd),
    });
    if (filter?.type) params.set('type', filter.type);
    if (filter?.source) params.set('source', filter.source);
    return `/accounting/reports?${params.toString()}`;
  };
  const recentMovementEntries: RecentAccountingEntry[] = recentMovements.map(
    (movement) => ({
      id: movement.id,
      date: movement.date,
      origin: 'MOVEMENT',
      type: movement.type,
      category: movement.category,
      description: movement.description,
      amount: movement.amount,
      receiptLabel: movement.receiptImage ? 'Ver' : null,
      receiptHref: movement.receiptImage
        ? buildAccountingMovementReceiptUrl(movement.id)
        : null,
      actionLabel: 'Editar',
      actionHref: `/accounting/movements/${movement.id}/edit`,
    })
  );
  const recentPendingManualPaymentEntries = recentManualPayments.reduce<
    RecentAccountingEntry[]
  >((entries, payment) => {
    const paymentDate = getAccountingPaymentDate(payment);
    if (!paymentDate) return entries;

    entries.push({
      id: payment.id,
      date: paymentDate,
      origin: 'MANUAL_PAYMENT',
      type: 'INCOME',
      category: 'Transferencias recibidas',
      description:
        payment.payerName ??
        payment.order.responsibleName ??
        'Cobro por transferencia',
      amount: getAccountingManualPaymentAmount(payment),
      receiptLabel: payment.receiptUrl ? 'Ver' : null,
      receiptHref: payment.receiptUrl
        ? buildManualPaymentReceiptUrl(payment.id)
        : null,
      actionLabel: 'Revisar',
      actionHref: buildManualPaymentHistoryActionHref({
        status: payment.status,
        search:
          payment.payerEmail ??
          payment.payerName ??
          payment.order.responsibleName ??
          '',
      }),
      personHref: payment.order.responsibleUserId
        ? getAccountingUserProfileHref(payment.order.responsibleUserId)
        : null,
      paymentStatus: payment.status,
    });

    return entries;
  }, []);
  const recentCollectedIncomeEntries: RecentAccountingEntry[] =
    monthIncomeEntries.map((entry) => {
      const origin =
        entry.provider === 'MANUAL_TRANSFER'
          ? 'MANUAL_PAYMENT'
          : entry.provider === 'MERCADO_PAGO'
            ? 'MP_PAYMENT'
            : 'OTHER_INCOME';
      const paymentId = entry.id.match(/^payment:([^:]+)/)?.[1] ?? null;
      const receiptHref =
        entry.provider === 'MANUAL_TRANSFER' && entry.receiptUrl && paymentId
          ? buildManualPaymentReceiptUrl(paymentId)
          : null;

      return {
        id: entry.id,
        date: entry.date,
        origin,
        type: 'INCOME',
        category: entry.category,
        description: entry.description,
        amount: entry.amount,
        receiptLabel: receiptHref
          ? 'Ver'
          : entry.reference
            ? 'Con referencia'
            : null,
        receiptHref,
        actionLabel: 'Ver',
        actionHref:
          paymentId &&
          (entry.provider === 'MANUAL_TRANSFER' ||
            entry.provider === 'MERCADO_PAGO')
            ? `/accounting/income/${encodeURIComponent(paymentId)}`
            : '/accounting/reports',
      };
    });
  const recentProfessorPaymentEntries = buildProfessorPaymentDashboardEntries(
    recentProfessorPayments
  );
  const searchTerm = searchParams?.q?.trim() ?? '';
  const recentAccountingEntries: RecentAccountingEntry[] = [
    ...recentMovementEntries,
    ...recentPendingManualPaymentEntries,
    ...recentCollectedIncomeEntries,
    ...recentProfessorPaymentEntries,
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .filter((entry) =>
      searchTerm
        ? matchesAccountingSearch(searchTerm, [
            entry.description,
            entry.category,
          ])
        : true
    )
    .slice(0, 10);
  return (
    <div className="space-y-6">
      {(professorPaymentsUnavailable || monthCloseUnavailable) && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Algunos datos nuevos de contaduria todavia no estan disponibles en
          esta base de datos. El resumen se muestra sin{' '}
          {professorPaymentsUnavailable
            ? 'honorarios de profesores'
            : 'cierres mensuales'}
          {professorPaymentsUnavailable && monthCloseUnavailable
            ? ' ni cierres mensuales'
            : ''}
          . Aplica las migraciones pendientes para habilitar el calculo
          completo.
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Ingresos del mes',
            value: formatAmount(totalIncome),
            helper: 'Incluye cobros, cuotas y otros ingresos registrados',
            href: monthReportHref({ type: 'INCOME' }),
          },
          {
            label: 'Egresos del mes',
            value: formatAmount(totalExpense),
            helper: professorPaymentsUnavailable
              ? 'Movimientos manuales; honorarios no disponibles'
              : 'Movimientos manuales y honorarios de profesores',
            href: monthReportHref({ type: 'EXPENSE' }),
          },
          {
            label: 'Balance neto',
            value: formatAmount(netBalance),
            helper: 'Ingresos menos egresos',
            href: monthReportHref(),
          },
          {
            label: 'Cobros por transferencia aprobados',
            value: formatAmount(manualIncome),
            helper: 'Ingresos confirmados del mes',
            href: monthReportHref({ source: 'manualPayments' }),
          },
          {
            label: 'Cobros por Mercado Pago',
            value: formatAmount(totalMp),
            helper: 'Ingresos confirmados del mes',
            href: monthReportHref({ source: 'mpPayments' }),
          },
          {
            label: 'Cuotas y otros ingresos',
            value: formatAmount(otherCollectedIncome),
            helper: 'Cuotas sociales y otros medios de cobro',
            href: monthReportHref({ source: 'additionalIncome' }),
          },
          {
            label: 'Transferencias por revisar',
            value: String(pendingManualPaymentsCount),
            helper: 'Comprobantes informados por socios',
            href: '/accounting/manual-payments?status=PENDING',
          },
        ].map((card) => (
          <Link
            key={card.label}
            href={card.href}
            aria-label={`Ver detalle: ${card.label}`}
            className="group rounded-2xl border bg-card p-5 shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <p className="text-sm text-muted-foreground">{card.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{card.helper}</p>
            <span className="mt-3 inline-flex items-center text-sm font-semibold text-primary">
              Ver detalle
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </section>

      <MonthCloseButton
        month={now.getMonth() + 1}
        year={now.getFullYear()}
        initialClose={
          currentMonthClose
            ? {
                id: currentMonthClose.id,
                periodMonth: currentMonthClose.periodMonth,
                periodYear: currentMonthClose.periodYear,
                totalIncome: currentMonthClose.totalIncome,
                totalExpense: currentMonthClose.totalExpense,
                netBalance: currentMonthClose.netBalance,
                positiveBalance: currentMonthClose.positiveBalance,
                updatedAt: currentMonthClose.updatedAt,
                activitySnapshot: currentMonthClose.activitySnapshot as any,
              }
            : null
        }
      />

      <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <form className="xl:col-span-2 rounded-2xl border bg-card p-4 shadow-sm">
          <input
            type="text"
            name="q"
            defaultValue={searchParams?.q ?? ''}
            placeholder="Buscar por nombre, apellido, actividad o mail"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </form>
        <article
          id="movimientos"
          className="rounded-2xl border bg-card p-5 shadow-sm xl:col-span-2"
        >
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                Movimientos
              </h2>
              <p className="text-sm text-muted-foreground">
                Movimientos manuales, cobros por transferencia y Mercado Pago, y
                pagos de profesores en una sola vista.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/accounting/movements/new" prefetch={true}>
                  Nuevo movimiento
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link
                  href="/accounting/manual-payments?status=PENDING"
                  prefetch={true}
                >
                  Revisar transferencias
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild>
                <Link href="/accounting/movements" prefetch={true}>
                  Ver movimientos
                </Link>
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">Fecha</th>
                  <th className="py-2 pr-4 font-medium">Origen</th>
                  <th className="py-2 pr-4 font-medium">Tipo</th>
                  <th className="py-2 pr-4 font-medium">Categoría</th>
                  <th className="py-2 pr-4 font-medium">Descripción</th>
                  <th className="py-2 pr-4 font-medium">Monto</th>
                  <th className="py-2 pr-4 font-medium">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {recentAccountingEntries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-muted-foreground"
                    >
                      No hay movimientos cargados.
                    </td>
                  </tr>
                ) : (
                  recentAccountingEntries.map((entry) => (
                    <tr key={`${entry.origin}:${entry.id}`}>
                      <td className="py-3 pr-4">
                        {formatAccountingDate(entry.date)}
                      </td>
                      <td className="py-3 pr-4">
                        {entry.origin === 'MOVEMENT'
                          ? 'Movimiento manual'
                          : entry.origin === 'MANUAL_PAYMENT'
                            ? 'Cobro por transferencia'
                            : entry.origin === 'MP_PAYMENT'
                              ? 'Cobro Mercado Pago'
                              : entry.origin === 'OTHER_INCOME'
                                ? entry.category
                                : 'Factura profesor'}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${movementTypeClass(entry.type)}`}
                        >
                          {movementTypeLabel(entry.type)}
                        </span>
                      </td>
                      <td className="py-3 pr-4">{entry.category}</td>
                      <td className="py-3 pr-4">
                        <div className="space-y-1">
                          <PersonLink
                            href={entry.personHref}
                            className="text-link hover:underline"
                          >
                            {entry.description}
                          </PersonLink>
                          {entry.origin === 'MANUAL_PAYMENT' &&
                            entry.paymentStatus && (
                              <p className="text-xs text-muted-foreground">
                                Estado:{' '}
                                {manualPaymentHistoryStatusLabel(
                                  entry.paymentStatus
                                )}
                              </p>
                            )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-medium">
                        {formatAmount(entry.amount)}
                      </td>
                      <td className="py-3 pr-4">
                        <Button asChild variant="outline" className="px-3 py-2">
                          <Link href={entry.actionHref} prefetch={true}>
                            {entry.actionLabel}
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  );
}
