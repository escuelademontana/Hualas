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
        {reservations.map((reservation) => (
          <article key={reservation.id} className="rounded-xl border p-4">
            <h2 className="font-semibold">
              {reservation.child.name} {reservation.child.lastName}
            </h2>
            <ul className="mt-2 space-y-2 text-sm">
              {reservation.legs.map((leg: any) => (
                <li
                  key={leg.id}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  {new Date(
                    `${leg.serviceDay.date.slice(0, 10)}T12:00:00`
                  ).toLocaleDateString('es-AR')}{' '}
                  · {leg.direction === 'OUTBOUND' ? 'Ida' : 'Vuelta'} · $
                  {leg.price.toLocaleString('es-AR')}
                  {' · '}
                  {leg.boardedAt
                    ? 'Presente'
                    : 'Asistencia pendiente de confirmar'}
                  {' · '}
                  {(() => {
                    const paid = (leg.paymentParts ?? []).reduce(
                      (sum: number, part: any) => sum + Number(part.amount),
                      0
                    );
                    if (paid >= leg.price) return 'Pagado';
                    if (paid > 0)
                      return `Pago parcial: $${paid.toLocaleString('es-AR')} · pendiente $${(leg.price - paid).toLocaleString('es-AR')}`;
                    return 'Pendiente de pago';
                  })()}
                  {(() => {
                    const sameDayLegs = reservation.legs.filter(
                      (item: any) => item.serviceDayId === leg.serviceDayId
                    );
                    const roundTrip = sameDayLegs.length === 2;
                    if (roundTrip && leg.direction !== 'OUTBOUND') return null;
                    return (
                      <button
                        className="text-xs underline"
                        onClick={() => cancelLeg(leg.id, roundTrip)}
                      >
                        {roundTrip ? 'Quitar ida y vuelta' : 'Quitar tramo'}
                      </button>
                    );
                  })()}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Cada día cuesta $8.000 por chico, ya sea solo ida, solo vuelta o
              ida y vuelta. Los cuatro días cuestan $25.000. Para corregir una
              reserva con pago registrado, contactá al equipo de transporte.
            </p>
          </article>
        ))}
      </div>
    </main>
  );
}
