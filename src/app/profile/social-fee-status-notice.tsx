import {
  getSocialFeeDeadline,
  type SocialFeeArrear,
} from '@/lib/social-fee-arrears';

type Intimation = {
  id: string;
  childId: string | null;
  memberNameSnapshot: string;
  unpaidPeriods: unknown;
  deliveredAt: Date;
  deliveryMethod: string;
  dischargeRecordedAt: Date | null;
  dischargeCommunicatedAt: Date | null;
  dischargeDecisionReference?: string | null;
  dischargeCommunicationNote?: string | null;
};

type Payment = {
  childId: string | null;
  periodMonth: number;
  periodYear: number;
};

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

export default function SocialFeeStatusNotice({
  arrears,
  intimations,
  payments,
}: {
  arrears: SocialFeeArrear[];
  intimations: Intimation[];
  payments: Payment[];
}) {
  const noticeIsUnpaid = (intimation: Intimation) => {
    const periods = intimation.unpaidPeriods as {
      month: number;
      year: number;
    }[];
    return !periods.every((period) =>
      payments.some(
        (payment) =>
          payment.childId === intimation.childId &&
          payment.periodMonth === period.month &&
          payment.periodYear === period.year
      )
    );
  };
  const activeIntimations = intimations.filter(
    (intimation) =>
      intimation.dischargeRecordedAt === null && noticeIsUnpaid(intimation)
  );
  const visible = [
    ...activeIntimations.map((intimation) => ({
      intimation,
      arrear:
        arrears.find((item) => item.childId === intimation.childId) ?? null,
    })),
    ...arrears
      .filter(
        (arrear) =>
          !activeIntimations.some(
            (intimation) => intimation.childId === arrear.childId
          )
      )
      .map((arrear) => ({ arrear, intimation: null })),
    ...intimations
      .filter((intimation) => intimation.dischargeRecordedAt !== null)
      .slice(0, 3)
      .map((intimation) => ({ arrear: null, intimation })),
  ];

  if (!visible.length) return null;

  return (
    <section className="space-y-3" aria-label="Estado de cuota social">
      {visible.map(({ arrear, intimation }, index) => {
        const deadline = intimation
          ? getSocialFeeDeadline(intimation.deliveredAt)
          : null;
        const expired = deadline ? deadline.getTime() < Date.now() : false;
        return (
          <article
            key={
              intimation?.id ?? `${arrear?.userId}:${arrear?.childId ?? index}`
            }
            className={`rounded-xl border p-4 text-sm ${
              intimation && intimation.dischargeRecordedAt
                ? 'border-slate-300 bg-slate-50 text-slate-950'
                : intimation
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
            }`}
          >
            <h2 className="font-semibold">
              {arrear?.childId || intimation?.childId
                ? `${arrear?.memberName ?? intimation?.memberNameSnapshot}: `
                : ''}
              {intimation?.dischargeRecordedAt
                ? 'Baja estatutaria registrada'
                : intimation
                  ? expired
                    ? 'El plazo de regularización venció'
                    : 'Intimación de pago registrada'
                  : 'Registramos tres cuotas sociales impagas'}
            </h2>
            <p className="mt-1">
              Períodos:{' '}
              {formatPeriods(
                intimation
                  ? (intimation.unpaidPeriods as {
                      month: number;
                      year: number;
                    }[])
                  : (arrear?.periods ?? [])
              )}
              .
            </p>
            {intimation?.dischargeRecordedAt ? (
              <p className="mt-1">
                La baja se registró el{' '}
                {new Intl.DateTimeFormat('es-AR', {
                  dateStyle: 'medium',
                }).format(intimation.dischargeRecordedAt)}
                {intimation.dischargeCommunicatedAt &&
                  ` y se comunicó al domicilio declarado el ${new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' }).format(intimation.dischargeCommunicatedAt)}.`}
              </p>
            ) : intimation ? (
              <p className="mt-1">
                La entrega quedó registrada el{' '}
                {new Intl.DateTimeFormat('es-AR', {
                  dateStyle: 'medium',
                }).format(intimation.deliveredAt)}{' '}
                por {intimation.deliveryMethod}. El plazo estatutario de 30 días
                corridos vence el{' '}
                {new Intl.DateTimeFormat('es-AR', {
                  dateStyle: 'medium',
                }).format(deadline!)}
                .
                {expired &&
                  ' Consultá con administración: la web no desactiva tu cuenta por este vencimiento.'}
              </p>
            ) : (
              <p className="mt-1">
                El artículo 12 del Estatuto prevé una intimación individual y 30
                días corridos para regularizar. Este aviso informa la deuda; no
                es la intimación formal ni inicia ese plazo. Contactá a
                administración para revisar el detalle o registrar el pago.
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}
