'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  getCycle2027GroupLabel,
  normalizeCycle2027GroupName,
} from '@/lib/cycle-2027-groups';

const formatMoney = (amount: number) => `$${amount.toLocaleString('es-AR')}`;

const groupId = (trip: any) => trip.reservation.userId;

export default function TransportReport() {
  const [weeks, setWeeks] = useState<any[]>([]);
  const [weekId, setWeekId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/transporte/admin')
      .then(async (response) => {
        if (!response.ok) throw new Error('No pudimos cargar el informe.');
        return response.json();
      })
      .then((result) => {
        if (!result.isAdmin)
          throw new Error(
            'El informe está disponible solo para administración.'
          );
        const nextWeeks = Array.isArray(result.weeks) ? result.weeks : [];
        setWeeks(nextWeeks);
        setWeekId(nextWeeks[0]?.id ?? '');
      })
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : 'Error al cargar.')
      );
  }, []);

  const week = weeks.find((item) => item.id === weekId);
  const trips = (week?.days ?? []).flatMap((day: any) =>
    (day.trips ?? []).map((trip: any) => ({ ...trip, serviceDay: day }))
  );
  const totals = { cash: 0, mercadoPago: 0, transfer: 0 };
  for (const trip of trips) {
    for (const part of trip.paymentParts ?? []) {
      if (part.payment.method === 'MERCADO_PAGO_IN_PERSON')
        totals.mercadoPago += part.amount;
      else if (part.payment.method === 'CASH') totals.cash += part.amount;
      else if (part.payment.method === 'EFT') totals.transfer += part.amount;
    }
  }

  const families = new Map<string, any>();
  for (const trip of trips) {
    const familyId = groupId(trip);
    const family = families.get(familyId) ?? {
      id: familyId,
      name: trip.reservation.user?.name || 'Adulto responsable',
      children: new Set<string>(),
      due: 0,
    };
    const child = trip.reservation.child;
    family.children.add(`${child.name} ${child.lastName ?? ''}`.trim());
    const paid = (trip.paymentParts ?? []).reduce(
      (sum: number, part: any) => sum + part.amount,
      0
    );
    family.due += Math.max(0, trip.price - paid);
    families.set(familyId, family);
  }
  const owingFamilies = Array.from(families.values())
    .filter((family) => family.due > 0)
    .sort((a, b) => b.due - a.due);
  const totalDue = owingFamilies.reduce((sum, family) => sum + family.due, 0);

  const traveled = (week?.days ?? []).flatMap((day: any) => {
    const participants = new Map<string, any>();
    for (const trip of day.trips ?? []) {
      if (!trip.boardedAt) continue;
      const child = trip.reservation.child;
      const groupName = normalizeCycle2027GroupName(
        child.cycle2027Group ?? child.transportGroup
      );
      const destination =
        day.destinations?.find(
          (item: any) =>
            normalizeCycle2027GroupName(item.groupName) === groupName
        )?.destination ??
        week.destinations?.find(
          (item: any) =>
            normalizeCycle2027GroupName(item.groupName) === groupName
        )?.destination ??
        'Destino sin cargar';
      const participant = participants.get(child.id) ?? {
        id: `${day.id}:${child.id}`,
        date: day.date,
        name: `${child.name} ${child.lastName ?? ''}`.trim(),
        groupName: getGroupLabel(groupName),
        destination,
        directions: new Set<string>(),
      };
      participant.directions.add(
        trip.direction === 'OUTBOUND' ? 'ida' : 'vuelta'
      );
      participants.set(child.id, participant);
    }
    return Array.from(participants.values()).map((participant: any) => ({
      ...participant,
      directions: Array.from(participant.directions).join(' y '),
    }));
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/transporte/admin" className="text-sm underline">
        ← Volver a gestión de transporte
      </Link>
      <h1 className="mt-3 text-3xl font-bold">Informe de transporte</h1>
      <label className="mt-4 block max-w-md text-sm font-medium">
        Semana
        <select
          className="mt-1 block w-full rounded border p-2"
          value={weekId}
          onChange={(event) => setWeekId(event.target.value)}
        >
          {weeks.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {!error && !week && (
        <p className="mt-4 text-sm text-muted-foreground">
          No hay semanas de transporte para mostrar.
        </p>
      )}
      {week && (
        <>
          <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">Recaudado por MP</p>
              <p className="mt-1 text-2xl font-semibold">
                {formatMoney(totals.mercadoPago)}
              </p>
            </article>
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">
                Recaudado en efectivo
              </p>
              <p className="mt-1 text-2xl font-semibold">
                {formatMoney(totals.cash)}
              </p>
            </article>
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">
                Transferencias registradas
              </p>
              <p className="mt-1 text-2xl font-semibold">
                {formatMoney(totals.transfer)}
              </p>
            </article>
            <article className="rounded-xl border p-4">
              <p className="text-sm text-muted-foreground">Deuda pendiente</p>
              <p className="mt-1 text-2xl font-semibold">
                {formatMoney(totalDue)}
              </p>
            </article>
          </section>

          <section className="mt-8 rounded-xl border p-5">
            <h2 className="text-xl font-semibold">Quiénes viajaron</h2>
            {traveled.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="p-2">Día</th>
                      <th className="p-2">Nombre</th>
                      <th className="p-2">Grupo</th>
                      <th className="p-2">Destino</th>
                      <th className="p-2">Tramo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {traveled.map((participant: any) => (
                      <tr
                        key={participant.id}
                        className="border-b last:border-0"
                      >
                        <td className="p-2">
                          {new Date(participant.date).toLocaleDateString(
                            'es-AR',
                            {
                              timeZone: 'UTC',
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                            }
                          )}
                        </td>
                        <td className="p-2">{participant.name}</td>
                        <td className="p-2">{participant.groupName}</td>
                        <td className="p-2">{participant.destination}</td>
                        <td className="p-2">{participant.directions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Todavía no hay pasajeros marcados como “Subió”.
              </p>
            )}
          </section>

          <section className="mt-6 rounded-xl border p-5">
            <h2 className="text-xl font-semibold">Familias con deuda</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Se calcula sobre los tramos reservados activos de la semana.
            </p>
            {owingFamilies.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="p-2">Adulto responsable</th>
                      <th className="p-2">Hijas/os</th>
                      <th className="p-2">Debe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {owingFamilies.map((family) => (
                      <tr key={family.id} className="border-b last:border-0">
                        <td className="p-2">{family.name}</td>
                        <td className="p-2">
                          {Array.from(family.children).join(', ')}
                        </td>
                        <td className="p-2 font-medium">
                          {formatMoney(family.due)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No hay familias con saldo pendiente en esta semana.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function getGroupLabel(groupName: string | null | undefined) {
  if (!groupName) return 'Sin grupo';
  return getCycle2027GroupLabel(groupName) ?? 'Sin grupo';
}
