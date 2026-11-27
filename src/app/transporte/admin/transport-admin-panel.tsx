'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export default function TransportAdminPanel() {
  const [data, setData] = useState<any>({ weeks: [] });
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
      .then((response) => response.json())
      .then(setData)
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
      days: days
        .split(',')
        .map((date) => date.trim())
        .filter(Boolean),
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
  const saveDestination = () =>
    post({
      action: 'destination',
      weekId,
      serviceDayId: serviceDayId || undefined,
      groupName,
      destination,
    });

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">Administración de transporte</h1>
      {message && (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      )}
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
            Desde
            <input
              type="date"
              className="block w-full rounded border p-2"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label className="text-sm">
            Hasta
            <input
              type="date"
              className="block w-full rounded border p-2"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
          <label className="text-sm">
            Días con servicio (YYYY-MM-DD, separados por coma)
            <input
              className="mt-1 w-full rounded border p-2"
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
            Precio por cuatro días consecutivos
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
          Valores iniciales: $8.000 por día y $25.000 por cuatro días
          consecutivos. El API valida ambos precios y permite actualizarlos.
        </p>
        <Button className="mt-4" onClick={saveWeek}>
          {editingWeekId ? 'Guardar cambios' : 'Guardar y publicar semana'}
        </Button>
      </section>
      <section className="mt-6 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Destino por grupo</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <select
            className="rounded border p-2"
            value={weekId}
            onChange={(e) => setWeekId(e.target.value)}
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
            {data.weeks.flatMap((week: any) =>
              week.days.map((day: any) => (
                <option key={day.id} value={day.id}>
                  {week.name} · {day.date.slice(0, 10)}
                </option>
              ))
            )}
          </select>
          <input
            className="rounded border p-2"
            placeholder="Grupo (ej. Lanin)"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
          />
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
      {data.weeks.map((week: any) => (
        <section key={week.id} className="mt-8 rounded-xl border p-5">
          <h2 className="text-xl font-semibold">
            {week.name} · capacidad {week.capacity} · $
            {week.dailyPrice.toLocaleString('es-AR')} / día · $
            {week.fourDayPrice.toLocaleString('es-AR')} / cuatro días
          </h2>
          <Button
            variant="outline"
            className="mt-2"
            onClick={() => editWeek(week)}
          >
            Editar semana
          </Button>
          {week.days.map((day: any) => (
            <div key={day.id} className="mt-5 border-t pt-4">
              <h3 className="font-semibold">
                {day.date.slice(0, 10)} · capacidad{' '}
                {day.capacity ?? week.capacity} pasajeros por tramo
              </h3>
              {day.destinations.map((item: any) => (
                <p key={item.id} className="text-xs text-muted-foreground">
                  {item.groupName}: {item.destination}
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
                        const paymentMethods = Array.from(
                          new Set(
                            trip.paymentParts.map(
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
                            <span>
                              {trip.reservation.child.name}{' '}
                              {trip.reservation.child.lastName} ·{' '}
                              {trip.reservation.user.phone ??
                                trip.reservation.user.email}{' '}
                              · ${trip.price.toLocaleString('es-AR')} ·{' '}
                              {trip.paymentParts.reduce(
                                (sum: number, part: any) => sum + part.amount,
                                0
                              )
                                ? `pagó $${trip.paymentParts.reduce((sum: number, part: any) => sum + part.amount, 0).toLocaleString('es-AR')}${paymentMethods ? ` · ${paymentMethods}` : ''}`
                                : 'pendiente'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Seleccionados:{' '}
                  {payment.legIds.split(',').filter((id) => id.trim()).length}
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
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
