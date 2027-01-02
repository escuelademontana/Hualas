import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  formatAccountingDate,
  formatCurrencyFromCents,
} from '@/lib/accounting';
import { Button } from '@/components/ui/button';
import ManualPaymentDetail from '@/components/accounting/manual-payment-detail';
import { getManualPaymentById } from '@/lib/services/manual-payment-service';

export default async function AccountingIncomeDetailPage({
  params,
}: {
  params: { paymentId: string };
}) {
  await getServerSession(authOptions);

  const manualPayment = await getManualPaymentById(params.paymentId);
  if (manualPayment) {
    if (manualPayment.status !== 'APPROVED') notFound();

    return (
      <div className="space-y-5">
        <Button asChild variant="outline">
          <Link href="/accounting">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a contaduría
          </Link>
        </Button>
        <header>
          <h2 className="text-2xl font-bold tracking-tight">
            Detalle del ingreso
          </h2>
          <p className="text-sm text-muted-foreground">
            Cobro por transferencia aprobado
          </p>
        </header>
        <ManualPaymentDetail
          payment={manualPayment}
          onApprove={async () => undefined}
          onReject={async () => undefined}
        />
      </div>
    );
  }

  const payment = await prisma.payment.findFirst({
    where: {
      id: params.paymentId,
      provider: 'MERCADO_PAGO',
      status: 'APPROVED',
    },
    select: {
      id: true,
      providerPaymentId: true,
      amount: true,
      currency: true,
      paidAt: true,
      createdAt: true,
      payerName: true,
      payerEmail: true,
      receiptUrl: true,
      order: {
        select: {
          responsibleName: true,
          responsibleEmail: true,
          periodMonth: true,
          periodYear: true,
          items: {
            orderBy: { createdAt: 'asc' },
            select: {
              description: true,
              quantity: true,
              total: true,
              periodMonth: true,
              periodYear: true,
              billableConcept: { select: { code: true } },
              activity: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  if (!payment) notFound();

  const incomeDate = payment.paidAt ?? payment.createdAt;

  return (
    <div className="space-y-5">
      <Button asChild variant="outline">
        <Link href="/accounting">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Volver a contaduría
        </Link>
      </Button>

      <header className="space-y-1">
        <h2 className="text-2xl font-bold tracking-tight">
          Detalle del ingreso
        </h2>
        <p className="text-sm text-muted-foreground">
          Cobro recibido por Mercado Pago aprobado
        </p>
      </header>

      <section className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm sm:grid-cols-2 xl:grid-cols-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Importe
          </p>
          <p className="mt-1 text-lg font-semibold">
            {formatCurrencyFromCents(payment.amount, payment.currency)}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Fecha
          </p>
          <p className="mt-1 text-lg font-semibold">
            {formatAccountingDate(incomeDate)}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Pagador
          </p>
          <p className="mt-1 font-medium">
            {payment.payerName ?? payment.order.responsibleName}
          </p>
          <p className="text-sm text-muted-foreground">
            {payment.payerEmail ?? payment.order.responsibleEmail}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Estado
          </p>
          <span className="mt-1 inline-flex rounded-full border border-emerald-200 bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
            Aprobado
          </span>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
        <div>
          <h3 className="text-lg font-semibold">Conceptos cobrados</h3>
          <p className="text-sm text-muted-foreground">
            Pedido {payment.id} · Período del pedido{' '}
            {String(payment.order.periodMonth).padStart(2, '0')}/
            {payment.order.periodYear}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b text-left text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">Concepto</th>
                <th className="py-2 pr-4 font-medium">Período</th>
                <th className="py-2 pr-4 text-right font-medium">Cantidad</th>
                <th className="py-2 text-right font-medium">Importe</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payment.order.items.map((item, index) => (
                <tr key={`${item.description}:${index}`}>
                  <td className="py-3 pr-4">
                    <p className="font-medium">
                      {item.activity?.name ?? item.description}
                    </p>
                    {item.activity &&
                    item.description !== item.activity.name ? (
                      <p className="text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                    {item.billableConcept.code === 'SOCIAL_FEE' ? (
                      <p className="text-xs text-muted-foreground">
                        Cuota social
                      </p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-4">
                    {String(item.periodMonth).padStart(2, '0')}/
                    {item.periodYear}
                  </td>
                  <td className="py-3 pr-4 text-right">{item.quantity}</td>
                  <td className="py-3 text-right font-medium">
                    {formatCurrencyFromCents(item.total, payment.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm">
          <span className="text-muted-foreground">
            Referencia de Mercado Pago
          </span>
          <span className="font-mono">{payment.providerPaymentId ?? '—'}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Fecha de acreditación</span>
          <span>{formatAccountingDate(incomeDate)}</span>
        </div>
        {payment.receiptUrl ? (
          <a
            href={payment.receiptUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center text-sm font-medium text-link hover:underline"
          >
            Abrir comprobante
            <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        ) : null}
      </section>
    </div>
  );
}
