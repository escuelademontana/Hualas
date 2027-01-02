'use client';

import { useEffect, useMemo, useState } from 'react';
import ManualPaymentDetail from '@/components/accounting/manual-payment-detail';
import PersonLink from '@/components/accounting/person-link';
import { Button } from '@/components/ui/button';
import {
  formatCurrencyFromCents,
  getAccountingUserProfileHref,
} from '@/lib/accounting';
import {
  formatManualPaymentStatus,
  type ManualPaymentSummary,
} from '@/lib/manual-payment-ui';
import { useToast } from '@/hooks/use-toast';

type ManualPaymentsDashboardProps = {
  payments: ManualPaymentSummary[];
  total: number;
  page: number;
  pageSize: number;
  status: string | null;
};

export default function ManualPaymentsDashboard({
  payments,
  total,
  page,
  pageSize,
  status,
}: ManualPaymentsDashboardProps) {
  const { toast } = useToast();
  const [items, setItems] = useState(payments);
  const [visibleTotal, setVisibleTotal] = useState(total);
  const [selectedId, setSelectedId] = useState<string | null>(
    payments[0]?.id ?? null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setItems(payments);
    setVisibleTotal(total);
    setSelectedId((current) => {
      if (current && payments.some((payment) => payment.id === current)) {
        return current;
      }
      return payments[0]?.id ?? null;
    });
  }, [payments]);

  const selectedPayment = useMemo(
    () => items.find((payment) => payment.id === selectedId) ?? null,
    [items, selectedId]
  );

  const updatePayment = (
    paymentId: string,
    updater: (payment: ManualPaymentSummary) => ManualPaymentSummary | null
  ) => {
    setItems((current) =>
      current
        .map((payment) =>
          payment.id === paymentId ? updater(payment) : payment
        )
        .filter((payment): payment is ManualPaymentSummary => Boolean(payment))
    );
  };

  const handleApprove = async (paymentId: string) => {
    setBusyId(paymentId);
    try {
      const response = await fetch(
        `/api/accounting/manual-payments/${paymentId}/approve`,
        {
          method: 'POST',
        }
      );
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
        status?: ManualPaymentSummary['status'];
        paidAt?: string | null;
      };

      if (!response.ok) {
        throw new Error(body.error || 'No se pudo aprobar el cobro.');
      }

      updatePayment(paymentId, (payment) => ({
        ...payment,
        status: body.status ?? 'APPROVED',
        paidAt: body.paidAt ? new Date(body.paidAt) : new Date(),
        accountantComments: payment.accountantComments,
      }));
      toast({
        title: 'Cobro aprobado',
        description: 'La transferencia quedó registrada como ingreso del club.',
      });

      if (status === 'PENDING') {
        setItems((current) =>
          current.filter((payment) => payment.id !== paymentId)
        );
        setVisibleTotal((current) => Math.max(current - 1, 0));
        setSelectedId((current) => (current === paymentId ? null : current));
      }
    } catch (error) {
      toast({
        title: 'Error',
        description:
          error instanceof Error
            ? error.message
            : 'No se pudo aprobar el cobro.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (paymentId: string, comment: string) => {
    setBusyId(paymentId);
    try {
      const response = await fetch(
        `/api/accounting/manual-payments/${paymentId}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ comment }),
        }
      );
      const body = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(body.error || 'No se pudo rechazar la transferencia.');
      }

      updatePayment(paymentId, (payment) => ({
        ...payment,
        status: 'REJECTED',
        accountantComments: comment || payment.accountantComments,
      }));
      toast({
        title: 'Transferencia rechazada',
        description: 'El comentario quedó registrado en el historial.',
      });

      if (status === 'PENDING') {
        setItems((current) =>
          current.filter((payment) => payment.id !== paymentId)
        );
        setVisibleTotal((current) => Math.max(current - 1, 0));
        setSelectedId((current) => (current === paymentId ? null : current));
      }
    } catch (error) {
      toast({
        title: 'Error',
        description:
          error instanceof Error
            ? error.message
            : 'No se pudo rechazar la transferencia.',
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = Math.max(Math.ceil(visibleTotal / pageSize), 1);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(384px,1.08fr)_minmax(0,1.42fr)]">
      <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold">Transferencias informadas</h2>
          <p className="text-sm text-muted-foreground">
            {visibleTotal} transferencia
            {visibleTotal === 1 ? '' : 's'}
            {status ? ` · filtro ${status}` : ''}
          </p>
        </div>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
            No hay transferencias para mostrar con este filtro.
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((payment) => {
              const statusInfo = formatManualPaymentStatus(payment.status);
              const active = payment.id === selectedId;

              return (
                <div
                  key={payment.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(payment.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelectedId(payment.id);
                    }
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-background hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-medium">
                        <PersonLink
                          href={
                            payment.responsibleUserId
                              ? getAccountingUserProfileHref(
                                  payment.responsibleUserId
                                )
                              : null
                          }
                          className="text-link hover:underline"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {payment.customerName}
                        </PersonLink>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {payment.activities[0]?.name ?? 'Sin actividad'}
                        {payment.activities.length > 1
                          ? ` +${payment.activities.length - 1}`
                          : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {payment.customerEmail}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">
                        {formatCurrencyFromCents(
                          payment.amount,
                          payment.currency
                        )}
                      </p>
                      <span
                        className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${statusInfo.className}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t pt-4 text-sm text-muted-foreground">
          <span>
            Página {page} de {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1}
              onClick={() => {
                const next = new URL(window.location.href);
                next.searchParams.set('page', String(page - 1));
                window.location.href = next.toString();
              }}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => {
                const next = new URL(window.location.href);
                next.searchParams.set('page', String(page + 1));
                window.location.href = next.toString();
              }}
            >
              Siguiente
            </Button>
          </div>
        </div>
      </section>

      <ManualPaymentDetail
        payment={selectedPayment}
        onApprove={handleApprove}
        onReject={handleReject}
        busy={busyId === selectedPayment?.id}
      />
    </div>
  );
}
