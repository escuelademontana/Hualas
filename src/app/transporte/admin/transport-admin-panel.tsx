'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import TransportAdminGrants from '@/app/admin/transport-admins/transport-admin-grants';
import {
  CYCLE_2027_GROUPS,
  getCycle2027GroupLabel,
  normalizeCycle2027GroupName,
} from '@/lib/cycle-2027-groups';
import { getTransportFleetPlan } from '@/lib/transport/fleet';
import { getFullWeekChildIds } from '@/lib/transport/pricing';

const getFamilyId = (trip: any) =>
  trip.reservation.userId ??
  trip.reservation.user?.id ??
  trip.reservation.child.id;

function groupTripsByFamily(trips: any[]) {
  const families = new Map<string, any>();
  for (const trip of trips) {
    const familyId = getFamilyId(trip);
    if (!families.has(familyId))
      families.set(familyId, {
        id: familyId,
        name: trip.reservation.user?.name ?? '',
        trips: [],
      });
    families.get(familyId).trips.push(trip);
  }
  return Array.from(families.values());
}

function groupTripsByTransportGroup(trips: any[]) {
  const groups = new Map<string, any>();
  for (const trip of trips) {
    const groupName = normalizeCycle2027GroupName(
      trip.reservation.child.cycle2027Group ??
        trip.reservation.child.transportGroup
    );
    const key = groupName ?? 'Sin grupo';
    if (!groups.has(key)) groups.set(key, { groupName: key, trips: [] });
    groups.get(key).trips.push(trip);
  }
  return Array.from(groups.values());
}

function formatTransportServiceDay(date: string | Date) {
  const dateValue = new Date(date);
  const parts = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).formatToParts(dateValue);
  const weekday = parts.find((part) => part.type === 'weekday')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const capitalizedWeekday =
    weekday.charAt(0).toLocaleUpperCase('es-AR') + weekday.slice(1);
  return `${capitalizedWeekday} · ${day} de ${month}`;
}

export default function TransportAdminPanel() {
  const [data, setData] = useState<any>({ weeks: [], permissions: {} });
  const [activeTab, setActiveTab] = useState<'gestion' | 'permisos'>('gestion');
  const [message, setMessage] = useState('');
  const [weekName, setWeekName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [days, setDays] = useState('');
  const [groupName, setGroupName] = useState('');
  const [destination, setDestination] = useState('');
  const [weekId, setWeekId] = useState('');
  const [editingWeekId, setEditingWeekId] = useState('');
  const [serviceDayId, setServiceDayId] = useState('');
  const [operationDayId, setOperationDayId] = useState('');
  const [savingAction, setSavingAction] = useState('');
  const [paymentCycleBusy, setPaymentCycleBusy] = useState(false);
  const [weeklyPaymentPickerFamilyId, setWeeklyPaymentPickerFamilyId] =
    useState('');

  const refresh = () =>
    fetch('/api/transporte/admin')
      .then(async (response) => {
        if (!response.ok) throw new Error('panel_unavailable');
        return response.json();
      })
      .then((result) => {
        const weeks = Array.isArray(result.weeks) ? result.weeks : [];
        setData({
          weeks,
          permissions: result.permissions ?? {},
          isAdmin: result.isAdmin === true,
        });
        setOperationDayId((current) => {
          const serviceDays = weeks.flatMap((week: any) =>
            week.days.filter((day: any) => day.hasService)
          );
          return serviceDays.some((day: any) => day.id === current)
            ? current
            : (serviceDays[0]?.id ?? '');
        });
        if (result.isAdmin !== true) setActiveTab('gestion');
      })
      .catch(() => setMessage('No pudimos cargar el panel.'));
  useEffect(() => {
    void refresh();
    if (new URLSearchParams(window.location.search).get('tab') === 'permisos')
      setActiveTab('permisos');
  }, []);
  const post = async (body: unknown, method = 'POST') => {
    setSavingAction((body as { action?: string })?.action ?? 'saving');
    try {
      const response = await fetch('/api/transporte/admin', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      setMessage(
        response.ok
          ? 'Cambios guardados.'
          : result.error === 'fixed_fare_requires_full_payment'
            ? 'Hay un pago anterior incompleto. Deshacelo antes de registrar la tarifa completa.'
            : 'No se pudo guardar. Revisá los datos y probá otra vez.'
      );
      if (response.ok) await refresh();
      return { ok: response.ok, result };
    } catch {
      setMessage(
        'No pudimos confirmar el cambio. Revisá el estado antes de volver a tocar.'
      );
      await refresh();
      return { ok: false, result: {} };
    } finally {
      setSavingAction('');
    }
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
      dailyPrice: 8000,
      fourDayPrice: 25000,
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

  const paidFor = (trips: any[]) =>
    trips.reduce(
      (total, trip) =>
        total +
        (trip.paymentParts ?? []).reduce(
          (sum: number, part: any) => sum + part.amount,
          0
        ),
      0
    );

  const payForFamily = async (
    familyUserId: string,
    weekId: string,
    method: 'CASH' | 'EFT' | 'MERCADO_PAGO_IN_PERSON',
    serviceDayId?: string
  ) => {
    return post({
      action: 'paymentForFamily',
      familyUserId,
      weekId,
      method,
      serviceDayId,
    });
  };

  const undoPayment = async (paymentIdOrIds: string | string[]) => {
    return post(
      Array.isArray(paymentIdOrIds)
        ? { action: 'undoPayment', paymentIds: paymentIdOrIds }
        : { action: 'undoPayment', paymentId: paymentIdOrIds }
    );
  };

  const setFamilyPaymentState = async (
    familyUserId: string,
    weekId: string,
    nextState: 'DEBE' | 'MP' | 'EFT',
    activePaymentRecords: any[],
    serviceDayId?: string
  ) => {
    setPaymentCycleBusy(true);
    try {
      if (activePaymentRecords.length) {
        const undone = await undoPayment(
          activePaymentRecords.map((record) => record.payment.id)
        );
        if (!undone.ok) return undone;
      }
      if (nextState === 'DEBE') return { ok: true };
      const result = await payForFamily(
        familyUserId,
        weekId,
        nextState === 'MP' ? 'MERCADO_PAGO_IN_PERSON' : 'EFT',
        serviceDayId
      );
      if (!result?.ok && activePaymentRecords.length) {
        const previousMethods = new Set(
          activePaymentRecords.map((record) => record.payment.method)
        );
        if (previousMethods.size === 1) {
          const previousMethod = activePaymentRecords[0].payment.method;
          const restored = await payForFamily(
            familyUserId,
            weekId,
            previousMethod,
            serviceDayId
          );
          if (restored?.ok)
            setMessage(
              'No se cambió el medio de pago; conservamos el anterior.'
            );
        }
      }
      return result;
    } catch {
      setMessage(
        'No pudimos confirmar el cambio de pago. Revisá el estado antes de volver a tocar.'
      );
      await refresh();
      return { ok: false };
    } finally {
      setPaymentCycleBusy(false);
    }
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
      <nav
        className="mt-5 flex flex-wrap gap-2 border-b"
        aria-label="Secciones de administración de transporte"
      >
        <Button
          type="button"
          variant={activeTab === 'gestion' ? 'primary' : 'outline'}
          onClick={() => setActiveTab('gestion')}
        >
          Operación
        </Button>
        {data.isAdmin && (
          <Button
            type="button"
            variant={activeTab === 'permisos' ? 'primary' : 'outline'}
            onClick={() => setActiveTab('permisos')}
          >
            Permisos
          </Button>
        )}
      </nav>
      {data.isAdmin && (
        <Link
          href="/transporte/admin/informe"
          className="mt-3 inline-block text-sm font-medium underline"
          hidden={activeTab !== 'gestion'}
        >
          Ver informe de viajes y pagos
        </Link>
      )}
      {message && (
        <p
          role="status"
          className="mt-3 text-sm"
          hidden={activeTab !== 'gestion'}
        >
          {message}
        </p>
      )}
      {data.permissions?.manageSchedule && (
        <section
          className="mt-8 rounded-xl border p-5"
          hidden={activeTab !== 'gestion'}
        >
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
            <p className="self-end pb-2 text-sm">
              Valores fijos: $8.000 por día y $25.000 por semana completa (pago
              único por chica/o).
            </p>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Cada día cuesta $8.000 por chica/o, ida, vuelta o ida y vuelta. Los
            cuatro días cuestan $25.000 por chica/o y se cobran juntos en un
            único pago. Cada semana se programa de lunes a jueves y la salida es
            a las 9:00. La flota de trafics de 15 o 19 asientos se calcula según
            las inscripciones.
          </p>
          <Button className="mt-4" onClick={saveWeek}>
            {editingWeekId ? 'Guardar cambios' : 'Guardar y publicar semana'}
          </Button>
        </section>
      )}
      {data.permissions?.manageDestinations && (
        <section
          className="mt-6 rounded-xl border p-5"
          hidden={activeTab !== 'gestion'}
        >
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
        <section
          className="mt-8 rounded-xl border p-5"
          hidden={activeTab !== 'gestion'}
        >
          <h2 className="text-xl font-semibold">Asistencia y pagos</h2>
          <div className="mt-4">
            <label className="grid max-w-xl gap-1.5">
              <span className="text-sm font-medium">Elegí el día</span>
              <select
                className="min-h-11 rounded-lg border bg-background px-3 py-2"
                value={operationDayId}
                onChange={(event) => setOperationDayId(event.target.value)}
                aria-label="Día del viaje"
              >
                {data.weeks.flatMap((week: any) =>
                  week.days
                    .filter((day: any) => day.hasService)
                    .map((day: any) => (
                      <option key={day.id} value={day.id}>
                        {formatTransportServiceDay(day.date)}
                      </option>
                    ))
                )}
              </select>
            </label>
          </div>
          <div className="mt-4 space-y-5">
            {data.weeks.map((week: any) => {
              const selectedDayIndex = week.days.findIndex(
                (day: any) => day.id === operationDayId
              );
              return (
                <section
                  key={`operations-${week.id}`}
                  hidden={selectedDayIndex < 0}
                >
                  <div className="space-y-2">
                    {week.days.map((day: any) => {
                      if (day.id !== operationDayId) return null;
                      const families = groupTripsByFamily(day.trips ?? []);
                      const groups = groupTripsByTransportGroup(
                        day.trips ?? []
                      );
                      const paymentGroupByFamily = new Map<string, string>();
                      for (const trip of day.trips ?? []) {
                        const groupName =
                          normalizeCycle2027GroupName(
                            trip.reservation.child.cycle2027Group ??
                              trip.reservation.child.transportGroup
                          ) ?? 'Sin grupo';
                        const familyId = getFamilyId(trip);
                        if (!paymentGroupByFamily.has(familyId))
                          paymentGroupByFamily.set(familyId, groupName);
                      }
                      const enrolledCount = new Set(
                        (day.trips ?? []).map(
                          (trip: any) => trip.reservation.child.id
                        )
                      ).size;
                      const boardedCount = new Set(
                        (day.trips ?? [])
                          .filter((trip: any) => trip.boardedAt)
                          .map((trip: any) => trip.reservation.child.id)
                      ).size;
                      const outboundCount = (day.trips ?? []).filter(
                        (trip: any) => trip.direction === 'OUTBOUND'
                      ).length;
                      const fleet = getTransportFleetPlan(outboundCount);
                      const fleetLabel = fleet.vans.length
                        ? fleet.vans
                            .map((seats) => `1 trafic de ${seats}`)
                            .join(' + ')
                        : 'sin trafics asignadas todavía';
                      const closure = day.closedTrip;
                      return (
                        <div key={day.id} className="space-y-3">
                          <div className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
                            <span className="rounded-full border bg-background px-2.5 py-1 text-sm font-semibold">
                              {enrolledCount} inscriptos
                            </span>
                            {data.permissions?.manageAttendance && (
                              <span className="text-sm text-muted-foreground">
                                {boardedCount} subieron
                              </span>
                            )}
                            <span className="text-sm text-muted-foreground">
                              {fleetLabel}
                            </span>
                          </div>
                          <div className="space-y-3">
                            {groups.length ? (
                              groups.map((group: any) => {
                                const groupFamilies = groupTripsByFamily(
                                  group.trips
                                );
                                const groupChildCount = new Set(
                                  group.trips.map(
                                    (trip: any) => trip.reservation.child.id
                                  )
                                ).size;
                                const destination =
                                  day.destinations?.find(
                                    (item: any) =>
                                      normalizeCycle2027GroupName(
                                        item.groupName
                                      ) === group.groupName
                                  )?.destination ??
                                  week.destinations?.find(
                                    (item: any) =>
                                      normalizeCycle2027GroupName(
                                        item.groupName
                                      ) === group.groupName
                                  )?.destination ??
                                  'Lugar a confirmar';
                                return (
                                  <section
                                    key={group.groupName}
                                    className="overflow-hidden rounded-xl bg-muted/20"
                                  >
                                    <header className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-4 py-3">
                                      <div>
                                        <h3 className="font-semibold">
                                          {getCycle2027GroupLabel(
                                            group.groupName
                                          )}
                                        </h3>
                                        <p className="text-sm text-muted-foreground">
                                          {destination}
                                        </p>
                                      </div>
                                      <span className="rounded-full border bg-background px-2.5 py-1 text-sm font-medium">
                                        {groupChildCount} inscriptos
                                      </span>
                                    </header>
                                    <div className="divide-y divide-border px-3">
                                      {groupFamilies.map((groupFamily: any) => {
                                        const family =
                                          families.find(
                                            (item: any) =>
                                              item.id === groupFamily.id
                                          ) ?? groupFamily;
                                        const familyPaymentGroup =
                                          paymentGroupByFamily.get(family.id) ??
                                          group.groupName;
                                        const showFamilyPayments =
                                          familyPaymentGroup ===
                                          group.groupName;
                                        const familyWeekTrips =
                                          week.days.flatMap((serviceDay: any) =>
                                            (serviceDay.trips ?? []).filter(
                                              (trip: any) =>
                                                getFamilyId(trip) === family.id
                                            )
                                          );
                                        const fullWeekChildIds =
                                          getFullWeekChildIds(
                                            week.days
                                              .filter(
                                                (serviceDay: any) =>
                                                  serviceDay.hasService
                                              )
                                              .map(
                                                (serviceDay: any) =>
                                                  serviceDay.id
                                              ),
                                            familyWeekTrips.map(
                                              (trip: any) => ({
                                                childId:
                                                  trip.reservation.child.id,
                                                serviceDayId: trip.serviceDayId,
                                              })
                                            )
                                          );
                                        const dailyFamilyTrips =
                                          family.trips.filter(
                                            (trip: any) =>
                                              !fullWeekChildIds.has(
                                                trip.reservation.child.id
                                              )
                                          );
                                        const weeklyFamilyTrips =
                                          familyWeekTrips.filter((trip: any) =>
                                            fullWeekChildIds.has(
                                              trip.reservation.child.id
                                            )
                                          );
                                        const dailyDueChildCount = Array.from(
                                          new Set(
                                            dailyFamilyTrips.map(
                                              (trip: any) =>
                                                trip.reservation.child.id
                                            )
                                          )
                                        ).filter((childId) => {
                                          const childTrips =
                                            dailyFamilyTrips.filter(
                                              (trip: any) =>
                                                trip.reservation.child.id ===
                                                childId
                                            );
                                          return paidFor(childTrips) < 8000;
                                        }).length;
                                        const weeklyDueChildCount = Array.from(
                                          fullWeekChildIds
                                        ).filter((childId) => {
                                          const childTrips =
                                            weeklyFamilyTrips.filter(
                                              (trip: any) =>
                                                trip.reservation.child.id ===
                                                childId
                                            );
                                          return paidFor(childTrips) < 25000;
                                        }).length;
                                        const dueToday =
                                          dailyDueChildCount * 8000;
                                        const dueWeek =
                                          weeklyDueChildCount * 25000;
                                        const paymentRecords = new Map<
                                          string,
                                          {
                                            payment: any;
                                            days: Set<string>;
                                            familyIds: Set<string>;
                                          }
                                        >();
                                        for (const serviceDay of week.days) {
                                          for (const trip of serviceDay.trips ??
                                            []) {
                                            if (getFamilyId(trip) !== family.id)
                                              continue;
                                            for (const part of trip.paymentParts ??
                                              []) {
                                              const payment = part.payment;
                                              const record = paymentRecords.get(
                                                payment.id
                                              ) ?? {
                                                payment,
                                                days: new Set<string>(),
                                                familyIds: new Set<string>(),
                                              };
                                              record.days.add(serviceDay.id);
                                              record.familyIds.add(
                                                getFamilyId(trip)
                                              );
                                              paymentRecords.set(
                                                payment.id,
                                                record
                                              );
                                            }
                                          }
                                        }
                                        const familyPaymentEntries = Array.from(
                                          paymentRecords.values()
                                        );
                                        const dailyPaymentRecords =
                                          familyPaymentEntries.filter(
                                            (record: any) =>
                                              record.days.size === 1 &&
                                              record.days.has(day.id)
                                          );
                                        const weeklyPaymentRecords =
                                          familyPaymentEntries.filter(
                                            (record: any) =>
                                              record.days.size > 1
                                          );
                                        const getPaidMethod = (
                                          records: any[]
                                        ) => {
                                          const methods = new Set(
                                            records.map(
                                              (record) => record.payment.method
                                            )
                                          );
                                          if (methods.size > 1) return 'MIXTO';
                                          if (
                                            methods.has(
                                              'MERCADO_PAGO_IN_PERSON'
                                            )
                                          )
                                            return 'MP';
                                          if (methods.has('EFT')) return 'EFT';
                                          return methods.has('CASH')
                                            ? 'EFECTIVO'
                                            : 'NONE';
                                        };
                                        const dailyPaymentStatus = dueToday
                                          ? 'DEBE'
                                          : getPaidMethod(dailyPaymentRecords);
                                        const weeklyPaymentStatus = dueWeek
                                          ? 'DEBE'
                                          : getPaidMethod(weeklyPaymentRecords);
                                        const childrenById = new Map<
                                          string,
                                          any[]
                                        >();
                                        for (const trip of groupFamily.trips) {
                                          const child = trip.reservation.child;
                                          const childTrips =
                                            childrenById.get(child.id) ?? [];
                                          childTrips.push(trip);
                                          childrenById.set(
                                            child.id,
                                            childTrips
                                          );
                                        }
                                        const familyChildren = Array.from(
                                          childrenById.entries()
                                        );
                                        return (
                                          <article
                                            key={family.id}
                                            className="py-2"
                                          >
                                            <div className="space-y-2">
                                              {familyChildren.map(
                                                ([childId, trips]) => {
                                                  const child =
                                                    trips[0].reservation.child;
                                                  const outboundTrip =
                                                    trips.find(
                                                      (trip: any) =>
                                                        trip.direction ===
                                                        'OUTBOUND'
                                                    );
                                                  const returnTrip = trips.find(
                                                    (trip: any) =>
                                                      trip.direction ===
                                                      'RETURN'
                                                  );
                                                  const outboundBoarded =
                                                    Boolean(
                                                      outboundTrip?.boardedAt
                                                    );
                                                  const returnBoarded = Boolean(
                                                    returnTrip?.boardedAt
                                                  );
                                                  const hasBoarded =
                                                    outboundBoarded ||
                                                    returnBoarded;
                                                  const isFullyBoarded =
                                                    (!outboundTrip ||
                                                      outboundBoarded) &&
                                                    (!returnTrip ||
                                                      returnBoarded);
                                                  const attendanceLabel =
                                                    outboundTrip && returnTrip
                                                      ? isFullyBoarded
                                                        ? 'Ida y vuelta'
                                                        : outboundBoarded
                                                          ? 'Ida ✓ · falta vuelta'
                                                          : returnBoarded
                                                            ? 'Vuelta ✓ · falta ida'
                                                            : 'Marcar ida'
                                                      : outboundTrip
                                                        ? outboundBoarded
                                                          ? 'Ida ✓'
                                                          : 'Marcar ida'
                                                        : returnBoarded
                                                          ? 'Vuelta ✓'
                                                          : 'Marcar vuelta';
                                                  return (
                                                    <div
                                                      key={childId}
                                                      className="py-2"
                                                    >
                                                      <p className="font-medium">
                                                        {child.name}{' '}
                                                        {child.lastName}
                                                      </p>
                                                      <div className="mt-2 flex flex-wrap gap-2">
                                                        {data.permissions
                                                          ?.manageAttendance && (
                                                          <Button
                                                            type="button"
                                                            variant={
                                                              hasBoarded
                                                                ? 'primary'
                                                                : 'outline'
                                                            }
                                                            className="min-h-9 px-2.5 text-xs"
                                                            aria-label={
                                                              isFullyBoarded
                                                                ? `Desmarcar asistencia de ${child.name} ${child.lastName}`
                                                                : `Marcar ${attendanceLabel.toLowerCase()} para ${child.name} ${child.lastName}`
                                                            }
                                                            aria-pressed={
                                                              hasBoarded
                                                            }
                                                            disabled={Boolean(
                                                              savingAction
                                                            )}
                                                            onClick={() => {
                                                              const legsToUpdate =
                                                                !hasBoarded
                                                                  ? outboundTrip
                                                                    ? [
                                                                        outboundTrip,
                                                                      ]
                                                                    : returnTrip
                                                                      ? [
                                                                          returnTrip,
                                                                        ]
                                                                      : []
                                                                  : isFullyBoarded
                                                                    ? trips.filter(
                                                                        (
                                                                          trip: any
                                                                        ) =>
                                                                          Boolean(
                                                                            trip.boardedAt
                                                                          )
                                                                      )
                                                                    : trips.filter(
                                                                        (
                                                                          trip: any
                                                                        ) =>
                                                                          !trip.boardedAt
                                                                      );
                                                              post({
                                                                action:
                                                                  'attendanceMany',
                                                                legIds:
                                                                  legsToUpdate.map(
                                                                    (
                                                                      trip: any
                                                                    ) => trip.id
                                                                  ),
                                                                boarded:
                                                                  !isFullyBoarded,
                                                              });
                                                            }}
                                                          >
                                                            {attendanceLabel}
                                                          </Button>
                                                        )}
                                                      </div>
                                                    </div>
                                                  );
                                                }
                                              )}
                                            </div>
                                            {data.permissions?.managePayments &&
                                              showFamilyPayments && (
                                                <div className="mt-2 flex flex-wrap gap-1.5 border-t py-2">
                                                  {dailyFamilyTrips.length >
                                                    0 &&
                                                    dailyPaymentStatus !==
                                                      'NONE' && (
                                                      <Button
                                                        type="button"
                                                        className="min-h-8 px-2.5 text-xs"
                                                        variant={
                                                          dailyPaymentStatus ===
                                                          'DEBE'
                                                            ? 'outline'
                                                            : 'primary'
                                                        }
                                                        aria-pressed={
                                                          dailyPaymentStatus !==
                                                          'DEBE'
                                                        }
                                                        disabled={Boolean(
                                                          savingAction ||
                                                          paymentCycleBusy
                                                        )}
                                                        onClick={() => {
                                                          const nextState =
                                                            dailyPaymentStatus ===
                                                            'DEBE'
                                                              ? 'MP'
                                                              : dailyPaymentStatus ===
                                                                  'MP'
                                                                ? 'EFT'
                                                                : 'DEBE';
                                                          void setFamilyPaymentState(
                                                            family.id,
                                                            week.id,
                                                            nextState,
                                                            dailyPaymentRecords,
                                                            day.id
                                                          );
                                                        }}
                                                      >
                                                        {dailyPaymentStatus ===
                                                        'DEBE'
                                                          ? 'DEBE'
                                                          : dailyPaymentStatus}
                                                      </Button>
                                                    )}
                                                  {weeklyFamilyTrips.length >
                                                    0 &&
                                                    weeklyPaymentStatus !==
                                                      'NONE' && (
                                                      <Button
                                                        type="button"
                                                        className="min-h-8 px-2.5 text-xs"
                                                        variant={
                                                          weeklyPaymentStatus ===
                                                          'DEBE'
                                                            ? 'outline'
                                                            : 'primary'
                                                        }
                                                        aria-pressed={
                                                          weeklyPaymentStatus !==
                                                          'DEBE'
                                                        }
                                                        disabled={Boolean(
                                                          savingAction ||
                                                          paymentCycleBusy
                                                        )}
                                                        onClick={() => {
                                                          if (
                                                            weeklyPaymentStatus ===
                                                            'DEBE'
                                                          ) {
                                                            setWeeklyPaymentPickerFamilyId(
                                                              family.id
                                                            );
                                                            return;
                                                          }
                                                          void setFamilyPaymentState(
                                                            family.id,
                                                            week.id,
                                                            'DEBE',
                                                            weeklyPaymentRecords
                                                          );
                                                        }}
                                                      >
                                                        {weeklyPaymentStatus ===
                                                        'DEBE'
                                                          ? 'Paga semana completa'
                                                          : weeklyPaymentStatus ===
                                                              'EFECTIVO'
                                                            ? '✓ Semana completa · efectivo'
                                                            : `✓ Semana completa · ${weeklyPaymentStatus}`}
                                                      </Button>
                                                    )}
                                                  {weeklyPaymentPickerFamilyId ===
                                                    family.id && (
                                                    <>
                                                      <Button
                                                        type="button"
                                                        variant="outline"
                                                        className="min-h-8 px-2 text-xs"
                                                        disabled={Boolean(
                                                          savingAction ||
                                                          paymentCycleBusy
                                                        )}
                                                        onClick={async () => {
                                                          const result =
                                                            await setFamilyPaymentState(
                                                              family.id,
                                                              week.id,
                                                              'MP',
                                                              weeklyPaymentRecords
                                                            );
                                                          if (result?.ok)
                                                            setWeeklyPaymentPickerFamilyId(
                                                              ''
                                                            );
                                                        }}
                                                      >
                                                        MP
                                                      </Button>
                                                      <Button
                                                        type="button"
                                                        variant="outline"
                                                        className="min-h-8 px-2 text-xs"
                                                        disabled={Boolean(
                                                          savingAction ||
                                                          paymentCycleBusy
                                                        )}
                                                        onClick={async () => {
                                                          const result =
                                                            await setFamilyPaymentState(
                                                              family.id,
                                                              week.id,
                                                              'EFT',
                                                              weeklyPaymentRecords
                                                            );
                                                          if (result?.ok)
                                                            setWeeklyPaymentPickerFamilyId(
                                                              ''
                                                            );
                                                        }}
                                                      >
                                                        EFT
                                                      </Button>
                                                    </>
                                                  )}
                                                </div>
                                              )}
                                          </article>
                                        );
                                      })}
                                    </div>
                                  </section>
                                );
                              })
                            ) : (
                              <p className="text-sm text-muted-foreground">
                                No hay pasajeros inscriptos para este día.
                              </p>
                            )}
                            {data.permissions?.manageAttendance && (
                              <details
                                className="rounded-xl border p-3"
                                open={!closure}
                              >
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                                  <span>
                                    {closure
                                      ? `Cierre guardado · ${(closure.groups ?? []).reduce((count: number, group: any) => count + group.participants.length, 0)} viajaron`
                                      : 'Cierre del viaje · pendiente'}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="text-muted-foreground"
                                  >
                                    ⌄
                                  </span>
                                </summary>
                                {closure?.groups?.length ? (
                                  <div className="mt-3 space-y-2">
                                    {closure.groups.map((group: any) => (
                                      <div
                                        key={group.groupName}
                                        className="rounded-md bg-muted/40 p-3"
                                      >
                                        <h5 className="font-medium">
                                          {getCycle2027GroupLabel(
                                            group.groupName
                                          )}
                                          {' · '}
                                          {group.destination}
                                        </h5>
                                        <ul className="mt-1 list-inside list-disc text-sm">
                                          {group.participants.map(
                                            (participant: any) => (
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
                                            )
                                          )}
                                        </ul>
                                      </div>
                                    ))}
                                  </div>
                                ) : closure ? (
                                  <p className="mt-2 text-sm text-muted-foreground">
                                    El cierre se guardó sin pasajeros.
                                  </p>
                                ) : (
                                  <p className="mt-1 text-sm text-muted-foreground">
                                    Todavía no hay pasajeros marcados como
                                    “Subió”.
                                  </p>
                                )}
                                <Button
                                  className="mt-3 min-h-11 px-4"
                                  disabled={Boolean(savingAction)}
                                  onClick={() => closeTrip(day.id)}
                                >
                                  {closure
                                    ? 'Actualizar cierre'
                                    : 'Cerrar viaje'}
                                </Button>
                              </details>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </section>
      )}
      {activeTab === 'permisos' && data.isAdmin && (
        <section className="mt-6">
          <h2 className="text-2xl font-semibold">
            Permisos del equipo de transporte
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Asigná a cada profesor solo las tareas que necesita. Estos permisos
            no agregan capacidades generales de administración.
          </p>
          <TransportAdminGrants />
        </section>
      )}
    </main>
  );
}
