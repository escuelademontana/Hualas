'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';

export default function MyTransportReservationsPage() {
  const { status } = useSession();
  const [reservations, setReservations] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (status !== 'authenticated') return;
    fetch('/api/transporte/reservations')
      .then(async (response) => {
        const data = await response.json();
        if (response.ok) setReservations(data.reservations);
        else setError('Las reservas no están disponibles todavía.');
      })
      .catch(() => setError('No pudimos cargar las reservas.'));
  }, [status]);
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
    if (response.ok) {
      const data = await fetch('/api/transporte/reservations').then((value) =>
        value.json()
      );
      setReservations(data.reservations ?? []);
    }
  };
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
      {error && <p className="mt-4">{error}</p>}
      {notice && (
        <p role="status" className="mt-4 text-sm">
          {notice}
        </p>
      )}
      {status === 'authenticated' && !error && reservations.length === 0 && (
        <p className="mt-4 text-muted-foreground">No hay viajes reservados.</p>
      )}
      <div className="mt-6 space-y-4">
        {reservations.map((reservation) => {
          const periods = new Map<string, any[]>();
          for (const leg of reservation.legs) {
            const periodId = leg.serviceDay.weekId;
            const periodLegs = periods.get(periodId) ?? [];
            periodLegs.push(leg);
            periods.set(periodId, periodLegs);
          }
          return (
            <article key={reservation.id} className="rounded-xl border p-4">
              <h2 className="font-semibold">
                {reservation.child.name} {reservation.child.lastName}
              </h2>
              <div className="mt-3 space-y-4">
                {Array.from(periods.entries()).map(([periodId, periodLegs]) => {
                  const week = periodLegs[0].serviceDay.week;
                  const days = Array.from(
                    new Map(
                      periodLegs.map((leg: any) => [
                        leg.serviceDayId,
                        leg.serviceDay,
                      ])
                    ).values()
                  ).sort((a: any, b: any) => a.date.localeCompare(b.date));
                  const isFullWeek =
                    week.days.filter((day: any) => day.hasService).length ===
                      4 && days.length === 4;
                  const weeklyPrice = week.fourDayPrice;
                  const weekPaid = periodLegs.reduce(
                    (sum: number, leg: any) =>
                      sum +
                      (leg.paymentParts ?? []).reduce(
                        (paid: number, part: any) => paid + Number(part.amount),
                        0
                      ),
                    0
                  );
                  return (
                    <section key={periodId} className="space-y-2">
                      <h3 className="text-sm font-medium">{week.name}</h3>
                      {days.map((day: any) => {
                        const dayLegs = periodLegs.filter(
                          (leg: any) => leg.serviceDayId === day.id
                        );
                        const dayPaid = dayLegs.reduce(
                          (sum: number, leg: any) =>
                            sum +
                            (leg.paymentParts ?? []).reduce(
                              (paid: number, part: any) =>
                                paid + Number(part.amount),
                              0
                            ),
                          0
                        );
                        const date = new Date(
                          `${day.date.slice(0, 10)}T12:00:00`
                        ).toLocaleDateString('es-AR', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                        });
                        return (
                          <div
                            key={day.id}
                            className="rounded-md bg-muted/40 p-3"
                          >
                            <p className="text-sm font-medium capitalize">
                              {date}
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
                                      ? 'Presente'
                                      : 'Asistencia pendiente'}
                                  </span>
                                  {(!isFullWeek ||
                                    dayLegs.length === 1 ||
                                    leg.direction === 'OUTBOUND') && (
                                    <button
                                      className="text-xs underline"
                                      onClick={() =>
                                        cancelLeg(leg.id, dayLegs.length === 2)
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
                                {dayPaid >= 8000
                                  ? 'Pagado'
                                  : 'Pendiente de pago'}
                              </p>
                            )}
                          </div>
                        );
                      })}
                      {isFullWeek && (
                        <p className="text-sm font-medium">
                          Semana completa · $
                          {weeklyPrice.toLocaleString('es-AR')} · pago único ·{' '}
                          {weekPaid >= weeklyPrice
                            ? 'Pagado'
                            : 'Pendiente de pago'}
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Si reservás los cuatro días, el valor es $25.000 por chica/o y
                se paga en un único pago. Los viajes de menos días cuestan
                $8.000 por día, tanto para ida, vuelta o ida y vuelta. El pago
                se realiza en el lugar.
              </p>
            </article>
          );
        })}
      </div>
    </main>
  );
}
