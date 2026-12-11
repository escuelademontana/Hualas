import { prisma } from '@/lib/prisma';
import {
  getLastThreeCompletedSocialFeePeriods,
  getSocialFeeArrearsForAllActiveUsers,
  getSocialFeeDeadline,
} from '@/lib/social-fee-arrears';
import SocialFeeIntimationActions from './social-fee-intimation-actions';

function name(person: { name: string | null; lastName: string | null }) {
  return (
    [person.name, person.lastName].filter(Boolean).join(' ') || 'Sin nombre'
  );
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' }).format(date);
}

function formatPeriods(periods: { month: number; year: number }[]) {
  return periods
    .map(({ month, year }) =>
      new Intl.DateTimeFormat('es-AR', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(year, month - 1, 1)))
    )
    .join(', ');
}

export default async function SocialFeeIntimationsPage() {
  const [arrears, intimations] = await Promise.all([
    getSocialFeeArrearsForAllActiveUsers(),
    prisma.socialFeeIntimation.findMany({
      orderBy: { deliveredAt: 'desc' },
      take: 150,
      include: {
        recipient: {
          select: { name: true, lastName: true, email: true, address: true },
        },
        child: { select: { name: true, lastName: true, address: true } },
        createdBy: { select: { name: true, lastName: true, email: true } },
      },
    }),
  ]);
  const historyPeriods = intimations.flatMap((intimation) =>
    (intimation.unpaidPeriods as { month: number; year: number }[]).map(
      ({ month, year }) => ({ periodMonth: month, periodYear: year })
    )
  );
  const periodFilters = [
    ...getLastThreeCompletedSocialFeePeriods().map(({ month, year }) => ({
      periodMonth: month,
      periodYear: year,
    })),
    ...historyPeriods,
  ].filter(
    (period, index, all) =>
      all.findIndex(
        (candidate) =>
          candidate.periodMonth === period.periodMonth &&
          candidate.periodYear === period.periodYear
      ) === index
  );
  const paidRows = await prisma.socialFeePayment.findMany({
    where: { OR: periodFilters },
    select: {
      userId: true,
      childId: true,
      periodMonth: true,
      periodYear: true,
    },
  });
  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-xl font-semibold">Mora de cuota social</h2>
        <p className="mt-2 max-w-4xl text-sm text-muted-foreground">
          Se consideran tres meses completos sin pago individual registrado,
          desde el alta de la persona en la cuenta. “Cuota activa/inactiva” es
          un indicador técnico y no determina la condición de asociado. Esta
          lista señala casos para revisar: antes de intimar, confirmá que la
          categoría estatutaria de esa persona debía abonar esas cuotas.
          Registrar una intimación acá solo deja constancia de una entrega que
          ya ocurrió; no la envía.
        </p>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">
          Casos para revisar ({arrears.length})
        </h3>
        {arrears.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            No hay personas con tres cuotas impagas en los períodos evaluados.
          </p>
        ) : (
          arrears.map((arrear) => {
            const matchingIntimation = intimations.find((intimation) => {
              if (
                intimation.userId !== arrear.userId ||
                intimation.childId !== arrear.childId ||
                intimation.dischargeRecordedAt !== null
              ) {
                return false;
              }
              const periods = intimation.unpaidPeriods as {
                month: number;
                year: number;
              }[];
              return !periods.every((period) =>
                paidRows.some(
                  (payment) =>
                    payment.userId === intimation.userId &&
                    payment.childId === intimation.childId &&
                    payment.periodMonth === period.month &&
                    payment.periodYear === period.year
                )
              );
            });
            return (
              <article
                key={`${arrear.userId}:${arrear.childId ?? 'self'}`}
                className="rounded-xl border bg-card p-5"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h4 className="font-semibold">{arrear.memberName}</h4>
                    {arrear.childId && (
                      <p className="text-sm text-muted-foreground">
                        Responsable de pago: {arrear.payerName}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      {arrear.email} ·{' '}
                      {arrear.address || 'Sin domicilio declarado'}
                    </p>
                    <p className="mt-2 text-sm">
                      Períodos sin pago: {formatPeriods(arrear.periods)}
                    </p>
                  </div>
                  {matchingIntimation ? (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                      <p className="font-semibold">
                        Intimación entregada el{' '}
                        {formatDate(matchingIntimation.deliveredAt)}
                      </p>
                      <p>
                        Vence el{' '}
                        {formatDate(
                          getSocialFeeDeadline(matchingIntimation.deliveredAt)
                        )}
                      </p>
                    </div>
                  ) : (
                    <SocialFeeIntimationActions
                      userId={arrear.userId}
                      childId={arrear.childId}
                    />
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold">Historial de intimaciones</h3>
        {intimations.length === 0 ? (
          <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
            Todavía no se registraron intimaciones.
          </p>
        ) : (
          intimations.map((intimation) => {
            const member = intimation.child ?? intimation.recipient;
            const deadline = getSocialFeeDeadline(intimation.deliveredAt);
            const discharged = Boolean(intimation.dischargeRecordedAt);
            const periods = intimation.unpaidPeriods as {
              month: number;
              year: number;
            }[];
            const paidSet = new Set(
              paidRows
                .filter((row) => row.userId === intimation.userId)
                .map(
                  (row) =>
                    `${row.childId ?? 'self'}:${row.periodYear}-${row.periodMonth}`
                )
            );
            const regularized = periods.every((period) =>
              paidSet.has(
                `${intimation.childId ?? 'self'}:${period.year}-${period.month}`
              )
            );
            const expired = deadline.getTime() < Date.now();

            return (
              <article
                key={intimation.id}
                className="rounded-xl border bg-card p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold">
                      {name(member)} — {intimation.recipient.email}
                    </p>
                    <p>
                      {intimation.memberNameSnapshot} · Destinatario:{' '}
                      {intimation.recipientNameSnapshot} · Domicilio registrado:{' '}
                      {intimation.recipientAddressSnapshot ||
                        'Sin domicilio declarado'}
                    </p>
                    <p>
                      Entrega: {formatDate(intimation.deliveredAt)} por{' '}
                      {intimation.deliveryMethod}
                    </p>
                    <p>Constancia: {intimation.deliveryEvidence}</p>
                    <p>
                      Plazo: hasta {formatDate(deadline)} (30 días corridos)
                    </p>
                    <p>Períodos: {formatPeriods(periods)}</p>
                    <p>
                      Registró: {name(intimation.createdBy)} · Estado:{' '}
                      {discharged
                        ? `baja comunicada el ${formatDate(intimation.dischargeCommunicatedAt!)}`
                        : regularized
                          ? 'regularizada'
                          : expired
                            ? 'plazo vencido; requiere actuación de Comisión Directiva'
                            : 'plazo vigente'}
                    </p>
                    {intimation.dischargeCommunicationNote && (
                      <p>
                        Decisión CD: {intimation.dischargeDecisionReference} ·
                        Domicilio notificado:{' '}
                        {intimation.dischargeCommunicationAddress} · Constancia
                        de comunicación: {intimation.dischargeCommunicationNote}
                      </p>
                    )}
                  </div>
                  {expired && !regularized && !discharged && (
                    <SocialFeeIntimationActions
                      intimationId={intimation.id}
                      discharge
                      communicationAddress={intimation.recipient.address ?? ''}
                    />
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
