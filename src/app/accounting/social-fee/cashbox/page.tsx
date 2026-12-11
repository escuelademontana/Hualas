import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { formatAmount } from '@/lib/accounting';
import { calculateClubCashboxBalance } from '@/lib/accounting-cashboxes';
import { getApprovedSocialFeePaymentLines } from '@/lib/social-fee';
import { Button } from '@/components/ui/button';

type SearchParams = { month?: string; year?: string };

function parsePeriod(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number
) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
}

function periodLabel(month: number, year: number) {
  return new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export default async function ClubCashboxPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await getServerSession(authOptions);
  const now = new Date();
  const month = parsePeriod(searchParams.month, now.getUTCMonth() + 1, 1, 12);
  const year = parsePeriod(searchParams.year, now.getUTCFullYear(), 2020, 2100);
  const cutoff = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

  const [legacyPayments, movements, paymentLines, people] = await Promise.all([
    prisma.socialFeePayment.findMany({
      select: {
        userId: true,
        childId: true,
        periodMonth: true,
        periodYear: true,
        amount: true,
        createdAt: true,
      },
    }),
    prisma.accountingMovement.findMany({
      where: { date: { lte: cutoff }, activityId: null },
      select: {
        id: true,
        date: true,
        amount: true,
        type: true,
        category: true,
        description: true,
        receiptNumber: true,
      },
      orderBy: { date: 'desc' },
    }),
    getApprovedSocialFeePaymentLines(),
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        lastName: true,
        children: { select: { id: true, name: true, lastName: true } },
      },
    }),
  ]);

  const paidOrderKeys = new Set(
    paymentLines
      .filter((line) => line.date <= cutoff)
      .map(
        (line) =>
          `${line.userId}:${line.childId ?? 'self'}:${line.year}-${line.month}`
      )
  );
  const socialFees = [
    ...paymentLines
      .filter((line) => line.date <= cutoff)
      .map((line) => ({
        amount: line.amount,
        periodMonth: line.month,
        periodYear: line.year,
        date: line.date,
      })),
    ...legacyPayments
      .filter(
        (payment) =>
          !paidOrderKeys.has(
            `${payment.userId}:${payment.childId ?? 'self'}:${payment.periodYear}-${payment.periodMonth}`
          )
      )
      .map((payment) => ({
        amount: payment.amount,
        periodMonth: payment.periodMonth,
        periodYear: payment.periodYear,
        date: payment.createdAt,
      })),
  ];

  const summary = calculateClubCashboxBalance({
    socialFeePayments: socialFees,
    movements,
    month,
    year,
  });
  const names = new Map<string, string>();
  for (const person of people) {
    names.set(
      person.id,
      [person.name, person.lastName].filter(Boolean).join(' ')
    );
    for (const child of person.children) {
      names.set(
        child.id,
        [child.name, child.lastName].filter(Boolean).join(' ')
      );
    }
  }

  const chronologicalLedger = [
    ...paymentLines
      .filter((line) => line.date <= cutoff)
      .map((line, index) => ({
        id: `order-social-fee-${line.paymentId}-${index}`,
        date: line.date,
        concept: `Cuota social · ${names.get(line.childId ?? line.userId) || 'Socio/a'}`,
        detail: `Cuota de ${periodLabel(line.month, line.year)}`,
        income: line.amount,
        expense: 0,
      })),
    ...legacyPayments
      .filter(
        (payment) =>
          !paidOrderKeys.has(
            `${payment.userId}:${payment.childId ?? 'self'}:${payment.periodYear}-${payment.periodMonth}`
          ) && payment.createdAt <= cutoff
      )
      .map((payment) => ({
        id: `social-fee-${payment.userId}-${payment.childId ?? 'self'}-${payment.periodYear}-${payment.periodMonth}`,
        date: payment.createdAt,
        concept: `Cuota social · ${names.get(payment.childId ?? payment.userId) || 'Socio/a'}`,
        detail: `Cuota de ${periodLabel(payment.periodMonth, payment.periodYear)}`,
        income: payment.amount,
        expense: 0,
      })),
    ...movements.map((movement) => ({
      id: movement.id,
      date: movement.date,
      concept: movement.description || movement.category,
      detail: movement.receiptNumber
        ? `${movement.category} · Comprobante ${movement.receiptNumber}`
        : movement.category,
      income: movement.type === 'INCOME' ? movement.amount : 0,
      expense: movement.type === 'EXPENSE' ? movement.amount : 0,
    })),
  ].sort((left, right) => left.date.getTime() - right.date.getTime());
  let runningBalance = 0;
  const ledger = chronologicalLedger
    .map((entry) => {
      runningBalance += entry.income - entry.expense;
      return { ...entry, runningBalance };
    })
    .reverse();

  const monthParams = new URLSearchParams({
    month: String(month),
    year: String(year),
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button asChild variant="outline">
            <Link href={`/accounting/social-fee?${monthParams.toString()}`}>
              ← Volver a cuota social
            </Link>
          </Button>
          <h2 className="mt-4 text-2xl font-semibold">Caja del club</h2>
          <p className="text-sm text-muted-foreground">
            Composición acumulada al cierre de {periodLabel(month, year)}. Solo
            incluye cuotas sociales y movimientos sin actividad asignada.
          </p>
        </div>
        <form className="flex items-end gap-2">
          <label className="space-y-1 text-sm">
            <span className="block">Mes</span>
            <select
              name="month"
              defaultValue={String(month)}
              className="rounded-md border bg-background px-3 py-2"
            >
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {new Intl.DateTimeFormat('es-AR', {
                    month: 'long',
                    timeZone: 'UTC',
                  }).format(new Date(Date.UTC(2026, index, 1)))}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="block">Año</span>
            <input
              name="year"
              type="number"
              min="2020"
              max="2100"
              defaultValue={year}
              className="w-24 rounded-md border bg-background px-3 py-2"
            />
          </label>
          <Button type="submit" variant="outline">
            Ver
          </Button>
        </form>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Cuotas sociales cobradas', summary.socialFeeIncome],
          ['Otros ingresos del club', summary.clubIncome],
          ['Gastos del club', summary.clubExpenses],
          ['Saldo calculado', summary.balance],
        ].map(([label, amount]) => (
          <article
            key={String(label)}
            className="rounded-2xl border bg-card p-5 shadow-sm"
          >
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-bold">
              {formatAmount(Number(amount))}
            </p>
          </article>
        ))}
      </section>

      <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        El saldo se calcula desde los movimientos registrados disponibles. No
        hay un saldo inicial independiente cargado en este detalle.
      </p>

      <section className="overflow-x-auto rounded-2xl border bg-card">
        <table className="min-w-full text-sm">
          <thead className="border-b bg-muted/20 text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Fecha de movimiento</th>
              <th className="px-4 py-3 font-medium">Concepto</th>
              <th className="px-4 py-3 font-medium">Detalle</th>
              <th className="px-4 py-3 text-right font-medium">Ingreso</th>
              <th className="px-4 py-3 text-right font-medium">Egreso</th>
              <th className="px-4 py-3 text-right font-medium">
                Saldo acumulado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {ledger.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-muted-foreground"
                >
                  No hay movimientos registrados para esta caja.
                </td>
              </tr>
            ) : (
              ledger.map((entry) => (
                <tr key={entry.id}>
                  <td className="whitespace-nowrap px-4 py-3">
                    {entry.date.toLocaleDateString('es-AR')}
                  </td>
                  <td className="px-4 py-3 font-medium">{entry.concept}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {entry.detail}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {entry.income ? formatAmount(entry.income) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {entry.expense ? formatAmount(entry.expense) : '—'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium">
                    {formatAmount(entry.runningBalance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
