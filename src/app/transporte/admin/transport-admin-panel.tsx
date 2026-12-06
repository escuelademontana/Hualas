'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  CYCLE_2027_GROUPS,
  getCycle2027GroupLabel,
} from '@/lib/cycle-2027-groups';
import { getTransportFleetPlan } from '@/lib/transport/fleet';

export default function TransportAdminPanel() {
  const [data, setData] = useState<any>({ weeks: [], permissions: {} });
  const [message, setMessage] = useState('');
  const [dailyPrice, setDailyPrice] = useState(8000);
  const [fourDayPrice, setFourDayPrice] = useState(25000);
  const [weekName, setWeekName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [days, setDays] = useState('');
  const [groupName, setGroupName] = useState('');
  const [destination, setDestination] = useState('');
  const [weekId, setWeekId] = useState('');
  const [editingWeekId, setEditingWeekId] = useState('');
  const [serviceDayId, setServiceDayId] = useState('');
  const [passengerSearch, setPassengerSearch] = useState('');
  const [savingAction, setSavingAction] = useState('');

  const refresh = () =>
    fetch('/api/transporte/admin')
      .then(async (response) => {
        if (!response.ok) throw new Error('panel_unavailable');
        return response.json();
      })
      .then((result) =>
        setData({
          weeks: Array.isArray(result.weeks) ? result.weeks : [],
          permissions: result.permissions ?? {},
        })
      )
      .catch(() => setMessage('No pudimos cargar el panel.'));
  useEffect(() => {
    void refresh();
  }, []);
  const post = async (body: unknown, method = 'POST') => {
    setSavingAction((body as { action?: string })?.action ?? 'saving');
    const response = await fetch('/api/transporte/admin', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? 'Cambios guardados.'
        : 'No se pudo guardar. Revisá los datos y probá otra vez.'
    );
    if (response.ok) await refresh();
    setSavingAction('');
    return { ok: response.ok, result };
  };

  const saveWeek = () => {
    if (!start || !end || !weekName) {
      setMessage('Completá el nombre y las fechas de la semana.');
      return;
    }
    const serviceDays = days
      .split(',')
      .map((date) => date.trim())
      .filter(Boolean);
    if (serviceDays.length !== 4) {
      setMessage('La semana debe incluir los cuatro días, de lunes a jueves.');
      return;
    }
    post({
      action: 'saveWeek',
      id: editingWeekId || undefined,
      name: weekName,
      startsAt: new Date(`${start}T00:00:00`).toISOString(),
      endsAt: new Date(`${end}T23:59:59`).toISOString(),
      dailyPrice,
      fourDayPrice,
      isPublished: true,
      days: serviceDays,
    });
    setEditingWeekId('');
  };
  const editWeek = (week: any) => {
    setEditingWeekId(week.id);
    setWeekName(week.name);
    setStart(week.startsAt.slice(0, 10));
    setEnd(week.endsAt.slice(0, 10));
    setDailyPrice(week.dailyPrice);
    setFourDayPrice(week.fourDayPrice);
    setDays(
      week.days
        .filter((day: any) => day.hasService)
        .map((day: any) => day.date.slice(0, 10))
        .join(', ')
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const saveDestination = () => {
    if (!weekId || !groupName || !destination.trim()) {
      setMessage('Elegí semana, grupo y destino.');
      return;
    }
    return post({
      action: 'destination',
      weekId,
      serviceDayId: serviceDayId || undefined,
      groupName,
      destination,
    });
  };

  const passengersByWeek = new Map<string, any>();
  for (const week of data.weeks) {
    for (const day of week.days ?? []) {
      for (const trip of day.trips ?? []) {
        const child = trip.reservation.child;
        const key = `${week.id}:${child.id}`;
        if (!passengersByWeek.has(key))
          passengersByWeek.set(key, { week, child, days: new Map() });
        const passenger = passengersByWeek.get(key);
        if (!passenger.days.has(day.id))
          passenger.days.set(day.id, { ...day, trips: [] });
        passenger.days.get(day.id).trips.push(trip);
      }
    }
  }
  const normalizedSearch = passengerSearch.trim().toLocaleLowerCase('es');
  const visiblePassengers = Array.from(passengersByWeek.values())
    .filter((passenger: any) =>
      `${passenger.child.name} ${passenger.child.lastName}`
        .toLocaleLowerCase('es')
        .includes(normalizedSearch)
    )
    .sort((a: any, b: any) =>
      `${a.child.lastName} ${a.child.name}`.localeCompare(
        `${b.child.lastName} ${b.child.name}`,
        'es'
      )
    );

  const outstandingFor = (trips: any[]) =>
    trips.reduce(
      (total, trip) =>
        total +
        Math.max(
          0,
          (trip.price ?? 0) -
            (trip.paymentParts ?? []).reduce(
              (sum: number, part: any) => sum + part.amount,
              0
            )
        ),
      0
    );

  const payForChild = async (
    childId: string,
    weekId: string,
    method: 'MERCADO_PAGO_IN_PERSON' | 'EFT',
    serviceDayId?: string
  ) => {
    await post({
      action: 'paymentForChild',
      childId,
      weekId,
      method,
      serviceDayId,
    });
  };

  const closeTrip = async (serviceDayId: string) => {
    const response = await post({ action: 'closeTrip', serviceDayId });
    if (response.ok)
      setMessage(
        'Viaje cerrado. La lista quedó registrada para el equipo docente.'
      );
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">Gestión de transporte</h1>
      {message && (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      )}
      {data.permissions?.manageSchedule && (
        <section className="mt-8 rounded-xl border p-5">
          <h2 className="text-xl font-semibold">Programar semana</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <input
              className="rounded border p-2"
              placeholder="Nombre de la semana"
              value={weekName}
              onChange={(e) => setWeekName(e.target.value)}
            />
            <label className="text-sm">
              Desde (lunes)
              <input
                type="date"
                className="block w-full rounded border p-2"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Hasta (jueves)
              <input
                type="date"
                className="block w-full rounded border p-2"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Días con servicio (fechas de lunes a jueves, separadas por coma)
              <input
                className="mt-1 w-full rounded border p-2"
                placeholder="2027-01-04, 2027-01-05, 2027-01-06, 2027-01-07"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>
            <label className="text-sm">
              Precio por día
              <input
                className="mt-1 block rounded border p-2"
                type="number"
                min="0"
                value={dailyPrice}
                onChange={(e) => setDailyPrice(Number(e.target.value))}
              />
            </label>
            <label className="text-sm">
              Precio semanal (lunes a jueves)
              <input
                className="mt-1 block rounded border p-2"
                type="number"
                min="0"
                value={fourDayPrice}
                onChange={(e) => setFourDayPrice(Number(e.target.value))}
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Valores iniciales: $8.000 por día y $25.000 por la semana completa.
            Cada semana se programa de lunes a jueves y la salida es a las 9:00.
            La flota de trafics de 15 o 19 asientos se calcula según las
            inscripciones.
          </p>
          <Button className="mt-4" onClick={saveWeek}>
            {editingWeekId ? 'Guardar cambios' : 'Guardar y publicar semana'}
          </Button>
        </section>
      )}
      {data.permissions?.manageDestinations && (
        <section className="mt-6 rounded-xl border p-5">
          <h2 className="text-xl font-semibold">Destino por grupo</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-4">
            <select
              className="rounded border p-2"
              value={weekId}
              onChange={(e) => {
                setWeekId(e.target.value);
                setServiceDayId('');
              }}
            >
              <option value="">Semana</option>
              {data.weeks.map((week: any) => (
                <option key={week.id} value={week.id}>
                  {week.name}
                </option>
              ))}
            </select>
            <select
              className="rounded border p-2"
              value={serviceDayId}
              onChange={(e) => setServiceDayId(e.target.value)}
            >
              <option value="">Toda la semana</option>
              {(data.weeks.find((week: any) => week.id === weekId)?.days ?? [])
                .filter((day: any) => day.hasService)
                .map((day: any) => (
                  <option key={day.id} value={day.id}>
                    {day.date.slice(0, 10)}
                  </option>
                ))}
            </select>
            <select
              className="rounded border p-2"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            >
              <option value="">Grupo</option>
              {CYCLE_2027_GROUPS.map((group) => (
                <option key={group.name} value={group.name}>
                  {group.label}
                </option>
              ))}
            </select>
            <input
              className="rounded border p-2"
              placeholder="Destino para esa fecha"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </div>
          <Button className="mt-3" onClick={saveDestination}>
            Guardar destino
          </Button>
        </section>
      )}
      {(data.permissions?.manageAttendance ||
        data.permissions?.managePayments) && (
        <section className="mt-8 rounded-xl border p-5">
          <h2 className="text-xl font-semibold">Asistencia y pagos</h2>
          <label className="mt-3 block max-w-xl text-sm font-medium">
            Buscar chica/o
            <input
              className="mt-1 w-full rounded border p-2"
              placeholder="Escribí el nombre o apellido"
              value={passengerSearch}
              onChange={(event) => setPassengerSearch(event.target.value)}
            />
          </label>
          <div className="mt-4 space-y-3">
            {visiblePassengers.map((passenger: any) => {
              const child = passenger.child;
              const groupName = child.cycle2027Group ?? child.transportGroup;
              const days = Array.from(passenger.days.values()).sort(
                (a: any, b: any) =>
                  new Date(a.date).getTime() - new Date(b.date).getTime()
              );
              const weekOutstanding = outstandingFor(
                days.flatMap((day: any) => day.trips)
              );
              return (
                <details
                  key={`${passenger.week.id}:${child.id}`}
                  className="rounded-lg border p-3"
                >
                  <summary className="cursor-pointer font-semibold">
                    {child.name} {child.lastName}
                    {groupName ? ` · ${getCycle2027GroupLabel(groupName)}` : ''}
                    {' · '}
                    {days.length} {days.length === 1 ? 'día' : 'días'} ·{' '}
                    {passenger.week.name}
                  </summary>
                  <div className="mt-3 space-y-3">
                    {days.map((day: any) => {
                      const due = outstandingFor(day.trips);
                      const paid = day.trips.reduce(
                        (sum: number, trip: any) =>
                          sum +
                          (trip.paymentParts ?? []).reduce(
                            (partsTotal: number, part: any) =>
                              partsTotal + part.amount,
                            0
                          ),
                        0
                      );
                      const methods = Array.from(
                        new Set(
                          day.trips.flatMap((trip: any) =>
                            (trip.paymentParts ?? []).map((part: any) =>
                              part.payment.method === 'MERCADO_PAGO_IN_PERSON'
                                ? 'MP'
                                : part.payment.method === 'EFT'
                                  ? 'EFT'
                                  : 'efectivo'
                            )
                          )
                        )
                      ).join(' · ');
                      const destination =
                        day.destinations?.find(
                          (item: any) => item.groupName === groupName
                        )?.destination ??
                        passenger.week.destinations?.find(
                          (item: any) => item.groupName === groupName
                        )?.destination;
                      return (
                        <div
                          key={day.id}
                          className="rounded-md bg-muted/40 p-3"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="font-semibold">
                              {day.date.slice(0, 10)}
                              {destination ? ` · ${destination}` : ''}
                            </h3>
                            {data.permissions?.managePayments && (
                              <span className="text-xs text-muted-foreground">
                                {due
                                  ? `Pendiente $${due.toLocaleString('es-AR')}${paid ? ` · pagó $${paid.toLocaleString('es-AR')}${methods ? ` (${methods})` : ''}` : ''}`
                                  : `Pagó $${paid.toLocaleString('es-AR')}${methods ? ` · ${methods}` : ''}`}
                              </span>
                            )}
                          </div>
                          {(['OUTBOUND', 'RETURN'] as const).map(
                            (direction) => {
                              const trip = day.trips.find(
                                (item: any) => item.direction === direction
                              );
                              if (!trip) return null;
                              return (
                                <div
                                  key={trip.id}
                                  className="mt-2 rounded border bg-background p-2"
                                >
                                  <p className="font-medium">
                                    {child.name} {child.lastName} ·{' '}
                                    {direction === 'OUTBOUND'
                                      ? 'Ida'
                                      : 'Vuelta'}
                                  </p>
                                  {data.permissions?.manageAttendance && (
                                    <label className="mt-1 flex items-center gap-2 text-sm">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(trip.boardedAt)}
                                        disabled={savingAction === 'attendance'}
                                        onChange={(event) =>
                                          post({
                                            action: 'attendance',
                                            legId: trip.id,
                                            boarded: event.target.checked,
                                          })
                                        }
                                      />
                                      Subió
                                    </label>
                                  )}
                                </div>
                              );
                            }
                          )}
                          {data.permissions?.managePayments && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button
                                className="px-3 py-1.5"
                                disabled={!due || Boolean(savingAction)}
                                onClick={() =>
                                  payForChild(
                                    child.id,
                                    passenger.week.id,
                                    'MERCADO_PAGO_IN_PERSON',
                                    day.id
                                  )
                                }
                              >
                                Pago día MP · ${due.toLocaleString('es-AR')}
                              </Button>
                              <Button
                                className="px-3 py-1.5"
                                variant="outline"
                                disabled={!due || Boolean(savingAction)}
                                onClick={() =>
                                  payForChild(
                                    child.id,
                                    passenger.week.id,
                                    'EFT',
                                    day.id
                                  )
                                }
                              >
                                Pago día EFT · ${due.toLocaleString('es-AR')}
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {data.permissions?.managePayments && (
                      <div className="rounded-md border p-3">
                        <p className="text-sm font-medium">
                          Semana: ${weekOutstanding.toLocaleString('es-AR')}{' '}
                          pendientes
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button
                            className="px-3 py-1.5"
                            disabled={!weekOutstanding || Boolean(savingAction)}
                            onClick={() =>
                              payForChild(
                                child.id,
                                passenger.week.id,
                                'MERCADO_PAGO_IN_PERSON'
                              )
                            }
                          >
                            Pago semana MP · $
                            {weekOutstanding.toLocaleString('es-AR')}
                          </Button>
                          <Button
                            className="px-3 py-1.5"
                            variant="outline"
                            disabled={!weekOutstanding || Boolean(savingAction)}
                            onClick={() =>
                              payForChild(child.id, passenger.week.id, 'EFT')
                            }
                          >
                            Pago semana EFT · $
                            {weekOutstanding.toLocaleString('es-AR')}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
            {normalizedSearch && visiblePassengers.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No encontramos una inscripción con ese nombre.
              </p>
            )}
          </div>
        </section>
      )}
      {data.permissions?.manageAttendance &&
        data.weeks.map((week: any) => (
          <section
            key={`close-${week.id}`}
            className="mt-6 rounded-xl border p-5"
          >
            <h2 className="text-xl font-semibold">
              Cierre de viaje · {week.name}
            </h2>
            <div className="mt-3 space-y-3">
              {week.days.map((day: any) => {
                const closure = day.closedTrip;
                const outboundCount = day.trips.filter(
                  (trip: any) => trip.direction === 'OUTBOUND'
                ).length;
                const fleet = getTransportFleetPlan(outboundCount);
                const fleetLabel = fleet.vans.length
                  ? fleet.vans
                      .map((seats) => `1 trafic de ${seats}`)
                      .join(' + ')
                  : 'sin trafics asignadas todavía';
                return (
                  <details key={day.id} className="rounded-lg border p-3">
                    <summary className="cursor-pointer font-medium">
                      {day.date.slice(0, 10)} · {outboundCount} anotados ·{' '}
                      {fleetLabel} ·{' '}
                      {closure ? 'viaje cerrado' : 'pendiente de cierre'}
                    </summary>
                    <div className="mt-3 space-y-3">
                      {closure?.groups?.length ? (
                        closure.groups.map((group: any) => (
                          <div
                            key={group.groupName}
                            className="rounded-md bg-muted/40 p-3"
                          >
                            <h3 className="font-semibold">
                              {getCycle2027GroupLabel(group.groupName)} ·{' '}
                              {group.destination}
                            </h3>
                            <ul className="mt-1 list-inside list-disc text-sm">
                              {group.participants.map((participant: any) => (
                                <li key={participant.childId}>
                                  {participant.name} (
                                  {participant.directions
                                    .map((direction: string) =>
                                      direction === 'OUTBOUND'
                                        ? 'ida'
                                        : 'vuelta'
                                    )
                                    .join(' y ')}
                                  )
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Todavía no hay pasajeros marcados como “Subió”.
                        </p>
                      )}
                      <Button
                        disabled={Boolean(savingAction)}
                        onClick={() => closeTrip(day.id)}
                      >
                        {closure ? 'Actualizar cierre' : 'Cerrar viaje'}
                      </Button>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        ))}
    </main>
  );
}
