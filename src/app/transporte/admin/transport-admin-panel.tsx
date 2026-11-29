'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  CYCLE_2027_GROUPS,
  getCycle2027GroupLabel,
} from '@/lib/cycle-2027-groups';

export default function TransportAdminPanel() {
  const [data, setData] = useState<any>({ weeks: [], permissions: {} });
  const [message, setMessage] = useState('');
  const [capacity, setCapacity] = useState<15 | 19>(15);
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
  const [payment, setPayment] = useState({
    legIds: '',
    amount: '',
    method: 'CASH',
  });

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
    const response = await fetch('/api/transporte/admin', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setMessage(
      response.ok ? 'Cambios guardados.' : 'No se pudieron guardar los cambios.'
    );
    if (response.ok) await refresh();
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
      capacity,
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
    setCapacity(week.capacity);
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
              Capacidad
              <select
                className="mt-1 block rounded border p-2"
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value) as 15 | 19)}
              >
                <option value={15}>15 lugares</option>
                <option value={19}>19 lugares</option>
              </select>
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
        data.permissions?.managePayments) &&
        data.weeks.map((week: any) => (
          <section key={week.id} className="mt-8 rounded-xl border p-5">
            <h2 className="text-xl font-semibold">
              {week.name}
              {week.capacity ? ` · capacidad ${week.capacity}` : ''}
            </h2>
            {data.permissions?.manageSchedule && (
              <>
                <p className="mt-1 text-sm text-muted-foreground">
                  ${week.dailyPrice.toLocaleString('es-AR')} por día · $
                  {week.fourDayPrice.toLocaleString('es-AR')} por semana (lun. a
                  jue.)
                </p>
                <Button
                  variant="outline"
                  className="mt-2"
                  onClick={() => editWeek(week)}
                >
                  Editar semana
                </Button>
              </>
            )}
            {week.days.map((day: any) => (
              <div key={day.id} className="mt-5 border-t pt-4">
                <h3 className="font-semibold">
                  {day.date.slice(0, 10)} · capacidad{' '}
                  {day.capacity ?? week.capacity} pasajeros por tramo
                </h3>
                {day.destinations.map((item: any) => (
                  <p key={item.id} className="text-xs text-muted-foreground">
                    {getCycle2027GroupLabel(item.groupName)}: {item.destination}
                  </p>
                ))}
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  {(['OUTBOUND', 'RETURN'] as const).map((direction) => {
                    const trips = day.trips.filter(
                      (trip: any) => trip.direction === direction
                    );
                    const cap = day.capacity ?? week.capacity;
                    return (
                      <div key={direction} className="rounded bg-muted/40 p-3">
                        <p className="font-medium">
                          {direction === 'OUTBOUND' ? 'Ida' : 'Vuelta'} ·{' '}
                          {trips.length}/{cap}
                          {trips.length > cap
                            ? ` · ${Math.ceil(trips.length / cap)} trafics necesarias`
                            : ''}
                        </p>
                        {trips.map((trip: any) => {
                          const selectedIds = payment.legIds
                            .split(',')
                            .map((id) => id.trim())
                            .filter(Boolean);
                          const paymentParts = trip.paymentParts ?? [];
                          const paymentMethods = Array.from(
                            new Set(
                              paymentParts.map(
                                (part: any) => part.payment.method as string
                              )
                            )
                          )
                            .map((method) =>
                              method === 'CASH'
                                ? 'efectivo'
                                : 'Mercado Pago presencial'
                            )
                            .join(', ');
                          return (
                            <div
                              key={trip.id}
                              className="mt-2 flex flex-wrap items-center gap-2 text-sm"
                            >
                              {data.permissions?.manageAttendance && (
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(trip.boardedAt)}
                                    onChange={(e) =>
                                      post({
                                        action: 'attendance',
                                        legId: trip.id,
                                        boarded: e.target.checked,
                                      })
                                    }
                                  />
                                  Subió
                                </label>
                              )}
                              {data.permissions?.managePayments && (
                                <label className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.includes(trip.id)}
                                    onChange={(e) =>
                                      setPayment({
                                        ...payment,
                                        legIds: (e.target.checked
                                          ? [...selectedIds, trip.id]
                                          : selectedIds.filter(
                                              (id) => id !== trip.id
                                            )
                                        ).join(', '),
                                      })
                                    }
                                  />
                                  Incluir pago
                                </label>
                              )}
                              <span>
                                {trip.reservation.child.name}{' '}
                                {trip.reservation.child.lastName}
                                {(trip.reservation.child.cycle2027Group ??
                                  trip.reservation.child.transportGroup) &&
                                  ` · ${getCycle2027GroupLabel(trip.reservation.child.cycle2027Group ?? trip.reservation.child.transportGroup)}`}
                                {trip.reservation.user
                                  ? ` · ${trip.reservation.user.phone ?? trip.reservation.user.email}`
                                  : ''}
                                {data.permissions?.managePayments && (
                                  <>
                                    {' '}
                                    · ${trip.price.toLocaleString(
                                      'es-AR'
                                    )} ·{' '}
                                    {paymentParts.reduce(
                                      (sum: number, part: any) =>
                                        sum + part.amount,
                                      0
                                    )
                                      ? `pagó $${paymentParts.reduce((sum: number, part: any) => sum + part.amount, 0).toLocaleString('es-AR')}${paymentMethods ? ` · ${paymentMethods}` : ''}`
                                      : 'pendiente'}
                                  </>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
                {data.permissions?.managePayments && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      Seleccionados:{' '}
                      {
                        payment.legIds.split(',').filter((id) => id.trim())
                          .length
                      }
                    </span>
                    <input
                      className="w-32 rounded border p-2 text-sm"
                      type="number"
                      min="1"
                      placeholder="Importe"
                      value={payment.amount}
                      onChange={(e) =>
                        setPayment({ ...payment, amount: e.target.value })
                      }
                    />
                    <select
                      className="rounded border p-2 text-sm"
                      value={payment.method}
                      onChange={(e) =>
                        setPayment({ ...payment, method: e.target.value })
                      }
                    >
                      <option value="CASH">Efectivo</option>
                      <option value="MERCADO_PAGO_IN_PERSON">
                        Mercado Pago presencial
                      </option>
                    </select>
                    <Button
                      onClick={() =>
                        post({
                          action: 'payment',
                          legIds: payment.legIds
                            .split(',')
                            .map((id) => id.trim())
                            .filter(Boolean),
                          amount: Number(payment.amount),
                          method: payment.method,
                        })
                      }
                    >
                      Registrar pago
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
    </main>
  );
}
