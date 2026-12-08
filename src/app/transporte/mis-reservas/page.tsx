'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';

const formatMoney = (amount: number) => `$${amount.toLocaleString('es-AR')}`;

function groupByWeek(reservation: any) {
  const weeks = new Map<string, any[]>();
  for (const leg of reservation.legs ?? []) {
    const weekId = leg.serviceDay.weekId;
    const legs = weeks.get(weekId) ?? [];
    legs.push(leg);
    weeks.set(weekId, legs);
  }
  return Array.from(weeks.entries());
}

function getPaidAmount(legs: any[]) {
  return legs.reduce(
    (total, leg) =>
      total +
      (leg.paymentParts ?? []).reduce(
        (paid: number, part: any) => paid + Number(part.amount),
        0
      ),
    0
  );
}

export default function MyTransportReservationsPage() {
  const { status } = useSession();
  const [reservations, setReservations] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadReservations = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch('/api/transporte/reservations');
      const data = await response.json();
      if (!response.ok) throw new Error('reservations_unavailable');
      setReservations(
        Array.isArray(data.reservations) ? data.reservations : []
      );
    } catch {
      setError('No pudimos cargar tus reservas. Volvé a intentarlo.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated') void loadReservations();
  }, [loadReservations, status]);

  const cancelLeg = async (legId: string, roundTrip: boolean) => {
    const response = await fetch(`/api/transporte/reservations/${legId}`, {
      method: 'DELETE',
    });
    setNotice(
      response.ok
        ? roundTrip
          ? 'Se quitaron la ida y la vuelta de ese día.'
          : 'Se quitó ese tramo.'
        : 'Ese viaje ya no se puede corregir desde la cuenta. Contactá al equipo de transporte.'
    );
    if (response.ok) await loadReservations();
  };

  const totals = reservations.reduce(
    (result, reservation) => {
      for (const [, legs] of groupByWeek(reservation)) {
        const week = legs[0].serviceDay.week;
        const bookedDays = new Set(legs.map((leg: any) => leg.serviceDayId));
        const isFullWeek =
          week.days.length === 4 && bookedDays.size === week.days.length;
        result.reserved += isFullWeek
          ? week.fourDayPrice
          : bookedDays.size * 8000;
        result.paid += getPaidAmount(legs);
      }
      return result;
    },
    { reserved: 0, paid: 0 }
  );
  const owed = Math.max(0, totals.reserved - totals.paid);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <Link href="/transporte" className="text-sm underline">
        Volver a transporte
      </Link>
      <h1 className="mt-4 text-3xl font-bold">Mis reservas</h1>
      {status === 'unauthenticated' && (
        <p className="mt-4">
          Para ver tus reservas,{' '}
          <Link
            href="/login?returnTo=%2Ftransporte%2Fmis-reservas"
            className="underline"
          >
            iniciá sesión
          </Link>
          .
        </p>
      )}
      {error && (
        <div className="mt-4 space-y-2">
          <p role="alert">{error}</p>
          <button className="text-sm underline" onClick={loadReservations}>
            Volver a intentar
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm">
          {notice}
        </p>
      )}
      {status === 'authenticated' && isLoading && (
        <p className="mt-4 text-muted-foreground">Cargando tus reservas…</p>
      )}
      {status === 'authenticated' && !isLoading && !error && (
        <>
          <section
            aria-label="Resumen de transporte"
            className="mt-6 grid gap-3 sm:grid-cols-3"
          >
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">Total reservado</p>
              <p className="mt-1 text-xl font-semibold">
                {formatMoney(totals.reserved)}
              </p>
            </article>
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">Pagado</p>
              <p className="mt-1 text-xl font-semibold">
                {formatMoney(totals.paid)}
              </p>
            </article>
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">Pendiente</p>
              <p className="mt-1 text-xl font-semibold">{formatMoney(owed)}</p>
            </article>
          </section>
          {reservations.length === 0 ? (
            <p className="mt-6 text-muted-foreground">
              Todavía no hay reservas. Cuando confirmes un viaje, va a aparecer
              acá.
            </p>
          ) : (
            <div className="mt-6 space-y-4">
              {reservations.map((reservation) => (
                <article key={reservation.id} className="rounded-xl border p-4">
                  <h2 className="font-semibold">
                    {reservation.child.name} {reservation.child.lastName}
                  </h2>
                  <div className="mt-3 space-y-5">
                    {groupByWeek(reservation).map(([weekId, legs]) => {
                      const week = legs[0].serviceDay.week;
                      const days = Array.from(
                        new Map(
                          legs.map((leg: any) => [
                            leg.serviceDayId,
                            leg.serviceDay,
                          ])
                        ).values()
                      ).sort((a: any, b: any) => a.date.localeCompare(b.date));
                      const isFullWeek =
                        week.days.length === 4 &&
                        days.length === week.days.length;
                      const weekPrice = isFullWeek
                        ? week.fourDayPrice
                        : days.length * 8000;
                      const weekPaid = getPaidAmount(legs);
                      const previousDays: any[] = [];
                      const upcomingDays: any[] = [];
                      for (const day of days) {
                        const dayLegs = legs.filter(
                          (leg: any) => leg.serviceDayId === day.id
                        );
                        const date = new Date(
                          `${day.date.slice(0, 10)}T00:00:00`
                        );
                        if (
                          date < today ||
                          dayLegs.some((leg: any) => leg.boardedAt)
                        )
                          previousDays.push({ day, dayLegs });
                        else upcomingDays.push({ day, dayLegs });
                      }
                      const renderDays = (
                        title: string,
                        entries: Array<{ day: any; dayLegs: any[] }>
                      ) =>
                        entries.length > 0 ? (
                          <section className="space-y-2" key={title}>
                            <h3 className="text-sm font-semibold">{title}</h3>
                            {entries.map(({ day, dayLegs }) => {
                              const dayPaid = getPaidAmount(dayLegs);
                              const alreadyTraveled = dayLegs.some(
                                (leg: any) => leg.boardedAt
                              );
                              const dayDate = new Date(
                                `${day.date.slice(0, 10)}T00:00:00`
                              );
                              const dateLabel = dayDate.toLocaleDateString(
                                'es-AR',
                                {
                                  weekday: 'long',
                                  day: 'numeric',
                                  month: 'long',
                                }
                              );
                              return (
                                <div
                                  key={day.id}
                                  className="rounded-md bg-muted/40 p-3"
                                >
                                  <p className="text-sm font-medium capitalize">
                                    {dateLabel}
                                    {alreadyTraveled
                                      ? ' · viaje realizado'
                                      : ''}
                                  </p>
                                  <div className="mt-1 space-y-1 text-sm">
                                    {dayLegs.map((leg: any) => (
                                      <div
                                        key={leg.id}
                                        className="flex flex-wrap items-center justify-between gap-2"
                                      >
                                        <span>
                                          {leg.direction === 'OUTBOUND'
                                            ? 'Ida'
                                            : 'Vuelta'}{' '}
                                          ·{' '}
                                          {leg.boardedAt
                                            ? 'Subió'
                                            : 'Asistencia pendiente'}
                                        </span>
                                        {dayDate >= today &&
                                          (!isFullWeek ||
                                            dayLegs.length === 1 ||
                                            leg.direction === 'OUTBOUND') && (
                                            <button
                                              className="text-xs underline"
                                              onClick={() =>
                                                cancelLeg(
                                                  leg.id,
                                                  dayLegs.length === 2
                                                )
                                              }
                                            >
                                              {dayLegs.length === 2
                                                ? 'Quitar ida y vuelta'
                                                : 'Quitar tramo'}
                                            </button>
                                          )}
                                      </div>
                                    ))}
                                  </div>
                                  {!isFullWeek && (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      $8.000 por el día ·{' '}
                                      {dayPaid >= 8000 ? 'pagado' : 'pendiente'}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </section>
                        ) : null;
                      return (
                        <section key={weekId} className="space-y-3">
                          <h3 className="font-medium">{week.name}</h3>
                          {renderDays('Viajes anteriores', previousDays)}
                          {renderDays('Próximos viajes', upcomingDays)}
                          <p className="text-sm font-medium">
                            {isFullWeek
                              ? `Semana completa · ${formatMoney(weekPrice)} · pago único`
                              : `Total de la semana · ${formatMoney(weekPrice)}`}{' '}
                            · {weekPaid >= weekPrice ? 'Pagado' : 'Pendiente'}
                          </p>
                        </section>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}
          <p className="mt-5 text-xs text-muted-foreground">
            Cada día cuesta $8.000 por chica/o, sea ida, vuelta o ida y vuelta.
            Los cuatro días cuestan $25.000 por chica/o y se pagan juntos en un
            único pago.
          </p>
        </>
      )}
    </main>
  );
}
