'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { priceSelectedDays } from '@/lib/transport/pricing';
import Cycle2027GroupField from '@/components/cycle-2027-group-field';
import {
  getCycle2027GroupLabel,
  suggestCycle2027Group,
} from '@/lib/cycle-2027-groups';

type Child = {
  id: string;
  name: string;
  lastName: string | null;
  transportGroup: string | null;
  cycle2027Group?: string | null;
  cycle2027GroupManual?: boolean;
  birthDate?: string | null;
};
type ServiceDay = {
  id: string;
  weekId: string;
  weekName: string;
  date: string;
  dailyPrice: number | null;
  fourDayPrice: number;
  hasService: boolean;
  departureHour: number;
  reservationDeadline: string;
  reservationOpen: boolean;
  destinations: Array<{ groupName: string; destination: string }>;
};

export default function TransportBooking() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [children, setChildren] = useState<Child[]>([]);
  const [days, setDays] = useState<ServiceDay[]>([]);
  const [selected, setSelected] = useState<Record<string, Set<string>>>({});
  const [excludedChildIds, setExcludedChildIds] = useState<Set<string>>(
    new Set()
  );
  const [bookingStep, setBookingStep] = useState<1 | 2 | 3>(1);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showChildForm, setShowChildForm] = useState(false);
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [editingContact, setEditingContact] = useState(false);
  const [savedPhone, setSavedPhone] = useState('');
  const [account, setAccount] = useState({
    name: '',
    email: '',
    phone: '',
  });
  const [newChild, setNewChild] = useState({
    name: '',
    lastName: '',
    birthDate: '',
    group: '',
    groupConfirmed: false,
  });
  const [groups, setGroups] = useState<Record<string, string>>({});
  const [groupConfirmations, setGroupConfirmations] = useState<
    Record<string, boolean>
  >({});

  const refresh = async () => {
    const [familyRes, scheduleRes] = await Promise.all([
      fetch('/api/transporte/children'),
      fetch('/api/transporte/schedule'),
    ]);
    if (familyRes.ok) {
      const data = await familyRes.json();
      setChildren(data.children);
      if (data.adult)
        setAccount((current) => ({
          ...current,
          name: data.adult.name ?? '',
          email: data.adult.email ?? '',
          phone: data.adult.phone ?? '',
        }));
      if (data.adult) {
        const phone = data.adult.phone ?? '';
        setSavedPhone(phone);
        setEditingContact(phone.trim().length < 6);
      }
    }
    if (scheduleRes.ok) {
      const data = await scheduleRes.json();
      setDays(
        data.weeks.flatMap((week: any) =>
          week.days.map((day: any) => {
            const weekly = (week.destinations ?? []).filter(
              (item: any) => !item.serviceDayId
            );
            const specificGroups = new Set(
              day.destinations.map((item: any) => item.groupName)
            );
            return {
              ...day,
              weekName: week.name,
              date: day.date.slice(0, 10),
              dailyPrice: day.dailyPrice ?? week.dailyPrice,
              fourDayPrice: week.fourDayPrice,
              destinations: [
                ...weekly.filter(
                  (item: any) => !specificGroups.has(item.groupName)
                ),
                ...day.destinations,
              ],
            };
          })
        )
      );
    }
  };

  useEffect(() => {
    if (status === 'authenticated') void refresh();
  }, [status]);

  const addChild = async (event: FormEvent) => {
    event.preventDefault();
    const response = await fetch('/api/transporte/children', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newChild),
    });
    if (response.status === 409) {
      setMessage(
        'Ya hay un chico con esos datos en la cuenta. Elegilo de la lista para evitar duplicarlo.'
      );
      return;
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setMessage(
        data.error === 'group_confirmation_required'
          ? 'Confirmá el grupo elegido antes de guardar los datos.'
          : 'No pudimos guardar al chico.'
      );
      return;
    }
    setNewChild({
      name: '',
      lastName: '',
      birthDate: '',
      group: '',
      groupConfirmed: false,
    });
    setShowChildForm(false);
    setMessage('');
    await refresh();
  };

  const saveChildGroup = async (child: Child) => {
    const response = await fetch(`/api/transporte/children/${child.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        group:
          groups[child.id] ??
          child.cycle2027Group ??
          child.transportGroup ??
          suggestCycle2027Group(child.birthDate) ??
          '',
        confirmation: groupConfirmations[child.id] ?? false,
      }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      setMessage(
        data.error === 'group_confirmation_required'
          ? 'Confirmá el grupo elegido para guardar la excepción.'
          : 'No pudimos guardar el grupo.'
      );
      return;
    }
    setGroups((current) => {
      const next = { ...current };
      delete next[child.id];
      return next;
    });
    setGroupConfirmations((current) => {
      const next = { ...current };
      delete next[child.id];
      return next;
    });
    setMessage('Grupo actualizado.');
    setEditingChildId(null);
    await refresh();
  };

  const savePhone = async () => {
    const response = await fetch('/api/transporte/contact', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: account.phone }),
    });
    if (response.ok) {
      setSavedPhone(account.phone);
      setEditingContact(false);
      setMessage('Teléfono de contacto guardado.');
    } else {
      setMessage('Ingresá un teléfono de contacto válido.');
    }
  };

  const setTripDirections = (
    childId: string,
    dayId: string,
    directions: string[]
  ) => {
    const key = `${childId}:${dayId}`;
    setSelected((current) => {
      const next = { ...current };
      if (directions.length) next[key] = new Set(directions);
      else delete next[key];
      return next;
    });
  };

  const participatingChildren = children.filter(
    (child) => !excludedChildIds.has(child.id)
  );

  const toggleChildParticipation = (childId: string) => {
    setExcludedChildIds((current) => {
      const next = new Set(current);
      if (next.has(childId)) next.delete(childId);
      else next.add(childId);
      return next;
    });
  };

  const toggleWholeWeek = (childId: string, weekId: string) => {
    const weekDays = days.filter((day) => day.weekId === weekId);
    if (weekDays.length !== 4 || weekDays.some((day) => !day.reservationOpen)) {
      setMessage(
        'La semana completa solo se puede reservar si los cuatro días siguen abiertos.'
      );
      return;
    }
    const isSelected = weekDays.every(
      (day) => selected[`${childId}:${day.id}`]?.size === 2
    );
    setSelected((current) => {
      const next = { ...current };
      for (const day of weekDays) {
        const key = `${childId}:${day.id}`;
        if (isSelected) delete next[key];
        else next[key] = new Set(['OUTBOUND', 'RETURN']);
      }
      return next;
    });
    setMessage('');
  };

  const save = async () => {
    const participatingIds = new Set(
      participatingChildren.map((child) => child.id)
    );
    const legs = Object.entries(selected).flatMap(([key, directions]) => {
      const [childId, serviceDayId] = key.split(':');
      if (!participatingIds.has(childId)) return [];
      return Array.from(directions).map((direction) => ({
        childId,
        serviceDayId,
        direction,
      }));
    });
    if (!account.phone || account.phone.trim().length < 6) {
      setMessage('Guardá un teléfono de contacto válido antes de reservar.');
      return;
    }
    if (!legs.length) {
      setMessage('Elegí al menos un día y un tramo.');
      return;
    }
    setLoading(true);
    setMessage('');
    const response = await fetch('/api/transporte/reservations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ legs }),
    });
    const data = await response.json().catch(() => ({}));
    setMessage(
      response.ok
        ? 'La reserva quedó guardada. Ya aparece en Mis reservas.'
        : data.error === 'child_group_required'
          ? 'Elegí uno de los grupos del ciclo 2027 para cada chico antes de reservar.'
          : data.error === 'capacity_full'
            ? 'Ese tramo ya completó su capacidad.'
            : data.error === 'leg_exists'
              ? 'Ese tramo ya está reservado para este chico.'
              : data.error === 'reservation_closed'
                ? 'El plazo para reservar ese día ya cerró.'
                : data.error === 'service_unavailable'
                  ? 'Ese día ya no tiene un servicio disponible.'
                  : data.error === 'reservation_temporarily_unavailable'
                    ? 'El sistema tardó demasiado en guardar. Esperá unos segundos y volvé a confirmar.'
                    : 'No se pudo confirmar. Revisá los datos y volvé a intentar.'
    );
    if (response.ok) {
      setSelected({});
      setBookingStep(1);
    }
    setLoading(false);
  };

  const participatingIds = new Set(
    participatingChildren.map((child) => child.id)
  );
  const selectedLegs = Object.entries(selected).flatMap(([key, directions]) => {
    const [childId, serviceDayId] = key.split(':');
    if (!participatingIds.has(childId)) return [];
    return Array.from(directions).map((direction) => ({
      childId,
      serviceDayId,
      direction,
    }));
  });
  const estimatedTotal = participatingChildren.reduce((total, child) => {
    const chosen = days.filter(
      (day) => selected[`${child.id}:${day.id}`]?.size
    );
    const directionCounts = new Map(
      chosen.map((day) => [
        day.id,
        selected[`${child.id}:${day.id}`]?.size ?? 0,
      ])
    );
    return (
      total +
      priceSelectedDays(
        chosen.map((day) => ({
          id: day.id,
          date: day.date,
          dailyPrice: day.dailyPrice ?? 8000,
          fourDayPrice: day.fourDayPrice,
          periodId: day.weekId,
        })),
        directionCounts
      ).reduce((sum, item) => sum + item.price, 0)
    );
  }, 0);

  const serviceWeeks = Array.from(new Set(days.map((day) => day.weekId))).map(
    (weekId) => ({
      id: weekId,
      name: days.find((day) => day.weekId === weekId)?.weekName ?? 'Semana',
      days: days.filter((day) => day.weekId === weekId),
    })
  );

  if (status === 'loading')
    return <p className="mx-auto max-w-3xl px-4 py-12">Cargando…</p>;
  if (!session)
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-3xl font-bold">Transporte de verano</h1>
        <p className="mt-3 text-muted-foreground">
          Ingresá con tu cuenta Hualas para reservar. Si todavía no tenés una,
          podés crearla con tu correo y usarla también en la página del club.
        </p>
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div className="rounded-xl border p-5">
            <h2 className="text-xl font-semibold">
              ¿Todavía no tenés cuenta Hualas?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Registrate con tu correo. Al terminar, volvés directamente al
              transporte.
            </p>
            <Link
              className="mt-4 inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
              href="/register?returnTo=%2Ftransporte"
            >
              Crear cuenta con email
            </Link>
          </div>
          <div className="rounded-xl border p-5">
            <h2 className="text-xl font-semibold">Ya tenés cuenta Hualas</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Ingresá con tu cuenta actual. Si no recordás la clave, podés
              recuperarla.
            </p>
            <Button
              className="mt-4 w-full"
              onClick={() => router.push('/login?returnTo=%2Ftransporte')}
            >
              Iniciar sesión
            </Button>
            <Link
              className="mt-3 block text-sm underline"
              href="/forgot-password"
            >
              Recuperar contraseña
            </Link>
          </div>
        </div>
        {message && (
          <p role="status" className="mt-4 text-sm">
            {message}
          </p>
        )}
      </main>
    );

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Transporte de verano</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            $8.000 por día · $25.000 por semana completa (pago único por
            hija/o).
          </p>
        </div>
        <Link href="/transporte/mis-reservas" className="text-sm underline">
          Mis reservas
        </Link>
      </div>

      <nav
        aria-label="Pasos de reserva"
        className="mt-6 grid grid-cols-3 gap-2"
      >
        {[
          ['1', 'Viajeras/os'],
          ['2', 'Elegí los días'],
          ['3', 'Confirmá'],
        ].map(([number, label], index) => {
          const targetStep = (index + 1) as 1 | 2 | 3;
          const unavailable =
            (targetStep === 2 && !participatingChildren.length) ||
            (targetStep === 3 && !selectedLegs.length);
          return (
            <button
              key={number}
              type="button"
              aria-current={bookingStep === targetStep ? 'step' : undefined}
              aria-label={`Paso ${number}: ${label}`}
              disabled={unavailable}
              onClick={() => setBookingStep(targetStep)}
              className={`min-h-11 rounded-lg border px-2 py-2 text-center text-sm transition-colors ${
                bookingStep === targetStep
                  ? 'border-primary bg-primary/10 font-semibold'
                  : 'text-muted-foreground hover:bg-muted'
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <span className="mr-1">{number}.</span>
              {label}
            </button>
          );
        })}
      </nav>

      {bookingStep === 1 && (
        <>
          <section className="mt-5 rounded-xl border p-5">
            <h2 className="text-xl font-semibold">¿Quiénes viajan?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Elegí las hijas o los hijos que vas a inscribir esta semana.
            </p>
            {children.length ? (
              <ul className="mt-3 space-y-2">
                {children.map((child) => (
                  <li key={child.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {child.name} {child.lastName} ·{' '}
                          {getCycle2027GroupLabel(
                            child.cycle2027Group ??
                              child.transportGroup ??
                              suggestCycle2027Group(child.birthDate) ??
                              ''
                          ) || 'Grupo pendiente'}
                        </p>
                        <Button
                          className="mt-1 h-auto p-0 text-sm underline"
                          variant="ghost"
                          onClick={() =>
                            setEditingChildId(
                              editingChildId === child.id ? null : child.id
                            )
                          }
                        >
                          {editingChildId === child.id
                            ? 'Cerrar edición'
                            : 'Editar info'}
                        </Button>
                      </div>
                      <button
                        type="button"
                        aria-pressed={!excludedChildIds.has(child.id)}
                        onClick={() => toggleChildParticipation(child.id)}
                        className={`rounded-md border px-4 py-2 text-sm font-medium ${!excludedChildIds.has(child.id) ? 'border-primary bg-primary/10' : 'bg-background'}`}
                      >
                        {!excludedChildIds.has(child.id)
                          ? '✓ Viaja'
                          : 'No viaja'}
                      </button>
                    </div>
                    {editingChildId === child.id && (
                      <div className="mt-3 grid gap-2 sm:max-w-xl">
                        <Cycle2027GroupField
                          birthDate={child.birthDate?.slice(0, 10) ?? ''}
                          value={
                            groups[child.id] ??
                            child.cycle2027Group ??
                            child.transportGroup ??
                            suggestCycle2027Group(child.birthDate)
                          }
                          manual={child.cycle2027GroupManual ?? false}
                          onChange={(group, _manual, confirmed) => {
                            setGroups((current) => ({
                              ...current,
                              [child.id]: group ?? '',
                            }));
                            setGroupConfirmations((current) => ({
                              ...current,
                              [child.id]: confirmed,
                            }));
                          }}
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            disabled={
                              !(
                                groups[child.id] ??
                                child.cycle2027Group ??
                                child.transportGroup ??
                                suggestCycle2027Group(child.birthDate)
                              )
                            }
                            onClick={() => saveChildGroup(child)}
                          >
                            Guardar info
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setEditingChildId(null);
                              setGroups((current) => {
                                const next = { ...current };
                                delete next[child.id];
                                return next;
                              });
                              setGroupConfirmations((current) => {
                                const next = { ...current };
                                delete next[child.id];
                                return next;
                              });
                            }}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                Todavía no hay hijas/os cargados en esta cuenta.
              </p>
            )}
            {showChildForm ? (
              <form
                onSubmit={addChild}
                className="mt-4 grid gap-2 sm:grid-cols-2"
              >
                <input
                  className="rounded border p-2"
                  placeholder="Nombre"
                  value={newChild.name}
                  onChange={(e) =>
                    setNewChild({ ...newChild, name: e.target.value })
                  }
                  required
                />
                <input
                  className="rounded border p-2"
                  placeholder="Apellido"
                  value={newChild.lastName}
                  onChange={(e) =>
                    setNewChild({ ...newChild, lastName: e.target.value })
                  }
                  required
                />
                <label className="grid gap-1 text-sm sm:col-span-2">
                  Fecha de nacimiento
                  <input
                    className="rounded border p-2"
                    type="date"
                    value={newChild.birthDate}
                    onChange={(event) =>
                      setNewChild({
                        ...newChild,
                        birthDate: event.target.value,
                        group: '',
                        groupConfirmed: false,
                      })
                    }
                    required
                  />
                  <span className="text-xs text-muted-foreground">
                    Se usa para sugerir el grupo del ciclo 2027.
                  </span>
                </label>
                <div className="sm:col-span-2">
                  <Cycle2027GroupField
                    birthDate={newChild.birthDate}
                    value={newChild.group || null}
                    manual={newChild.groupConfirmed}
                    onChange={(group, _manual, confirmed) =>
                      setNewChild((current) => ({
                        ...current,
                        group: group ?? '',
                        groupConfirmed: confirmed,
                      }))
                    }
                  />
                </div>
                <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row">
                  <Button disabled={!newChild.birthDate || !newChild.group}>
                    Guardar hija/o
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowChildForm(false);
                      setMessage('');
                    }}
                  >
                    Cancelar
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                className="mt-4"
                variant="outline"
                onClick={() => setShowChildForm(true)}
              >
                Agregar hija/o
              </Button>
            )}
          </section>
          <div className="mt-5 flex justify-end">
            <Button
              disabled={!participatingChildren.length || !days.length}
              onClick={() => {
                setMessage('');
                setBookingStep(2);
              }}
            >
              Siguiente · elegir días
            </Button>
          </div>
        </>
      )}

      {bookingStep === 2 && (
        <section className="mt-6">
          <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">Elegí tus días</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Tocá un día para reservarlo para todas/os. Después podés ajustar
                cada hija/o.
              </p>
            </div>
            <Button variant="outline" onClick={() => setBookingStep(1)}>
              Editar viajeras/os
            </Button>
          </header>
          <a
            className="mb-4 inline-flex max-w-full items-start gap-2 rounded-lg border p-3 text-sm underline"
            href="https://www.google.com/maps/place/Eco+Taxi/@-40.157485,-71.3546432,329m/data=!3m1!1e3!4m10!1m2!2m1!1sPlaza+San+Mart%C3%ADn,+a+mitad+de+cuadra+sobre+Avenida+San+Mart%C3%ADn,+frente+a+los+taxis,+San+Mart%C3%ADn+de+los+Andes!3m6!1s0x96110f762ef34d39:0x22d6dbeb290da75d!8m2!3d-40.1572206!4d-71.3523552!15sCmxQbGF6YSBTYW4gTWFydMOtbiwgYSBtaXRhZCBkZSBjdWFkcmEgc29icmUgQXZlbmlkYSBTYW4gTWFydMOtbiwgZnJlbnRlIGEgbG9zIHRheGlzLCBTYW4gTWFydMOtbiBkZSBsb3MgQW5kZXNaayJpcGxhemEgc2FuIG1hcnTDrW4gYSBtaXRhZCBkZSBjdWFkcmEgc29icmUgYXZlbmlkYSBzYW4gbWFydMOtbiBmcmVudGUgYSBsb3MgdGF4aXMgc2FuIG1hcnTDrW4gZGUgbG9zIGFuZGVzkgEWdHJhbnNwb3J0YXRpb25fc2VydmljZZoBI0NoWkRTVWhOTUc5blMwVkpRMEZuU1VRNWFuVjFibUZSRUFF4AEA-gEECAAQOg!16s%2Fg%2F11h4dg0f2_?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D"
            target="_blank"
            rel="noreferrer"
          >
            <span aria-hidden="true">📍</span>
            <span>
              <strong>Punto de encuentro</strong>
              <br />
              Plaza San Martín, a mitad de cuadra sobre Av. San Martín, frente a
              los taxis.
            </span>
          </a>
          <p className="mb-4 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            ⏰ Podés reservar hasta las 19:00 del día anterior.
          </p>
          {serviceWeeks.map((week) => {
            const weekOpen =
              week.days.length === 4 &&
              week.days.every((day) => day.reservationOpen);
            const weekSelected =
              participatingChildren.length > 0 &&
              participatingChildren.every(
                (child) =>
                  week.days.length === 4 &&
                  week.days.every(
                    (day) => selected[`${child.id}:${day.id}`]?.size === 2
                  )
              );
            return (
              <section
                key={week.id}
                className="mb-5 rounded-xl border p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-semibold">{week.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      $8.000 por día · $25.000 si reserva los cuatro días (pago
                      único).
                    </p>
                  </div>
                  <Button
                    disabled={!weekOpen}
                    variant={weekSelected ? 'primary' : 'outline'}
                    onClick={() => {
                      const shouldRemove = weekSelected;
                      setSelected((current) => {
                        const next = { ...current };
                        for (const child of participatingChildren)
                          for (const day of week.days) {
                            const key = `${child.id}:${day.id}`;
                            if (shouldRemove) delete next[key];
                            else next[key] = new Set(['OUTBOUND', 'RETURN']);
                          }
                        return next;
                      });
                    }}
                  >
                    {weekSelected
                      ? 'Quitar semana completa'
                      : 'Toda la semana para todas/os'}
                  </Button>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {week.days.map((day) => {
                    const dayLabel = new Date(
                      `${day.date}T12:00:00`
                    ).toLocaleDateString('es-AR', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    });
                    const groupsForDay = Array.from(
                      new Set(
                        participatingChildren
                          .map(
                            (child) =>
                              child.cycle2027Group ??
                              child.transportGroup ??
                              suggestCycle2027Group(child.birthDate)
                          )
                          .filter((group): group is string => Boolean(group))
                      )
                    );
                    const selectedChildrenCount = participatingChildren.filter(
                      (child) => selected[`${child.id}:${day.id}`]?.size
                    ).length;
                    const allChildrenSelected =
                      participatingChildren.length > 0 &&
                      selectedChildrenCount === participatingChildren.length;
                    return (
                      <article
                        key={day.id}
                        className={`rounded-xl border bg-card p-4 shadow-sm transition-colors ${selectedChildrenCount ? 'border-primary bg-primary/5' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            aria-pressed={allChildrenSelected}
                            aria-label={
                              allChildrenSelected
                                ? `Quitar reserva del ${dayLabel} para todas/os`
                                : `Reservar el ${dayLabel} para todas/os`
                            }
                            disabled={!day.reservationOpen}
                            onClick={() => {
                              const shouldRemove = allChildrenSelected;
                              setSelected((current) => {
                                const next = { ...current };
                                for (const child of participatingChildren) {
                                  const key = `${child.id}:${day.id}`;
                                  if (shouldRemove) delete next[key];
                                  else if (!next[key]?.size)
                                    next[key] = new Set(['OUTBOUND', 'RETURN']);
                                }
                                return next;
                              });
                            }}
                            className={`flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left transition-colors ${allChildrenSelected ? 'text-primary' : 'hover:bg-muted'} disabled:cursor-not-allowed disabled:opacity-50`}
                          >
                            <span
                              aria-hidden="true"
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-lg font-bold ${allChildrenSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}
                            >
                              {allChildrenSelected ? '✓' : '+'}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-lg font-bold capitalize">
                                {dayLabel}
                              </span>
                              <span className="mt-1 block text-sm font-medium text-foreground">
                                Sale 9:00 · vuelve 13:45
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {selectedChildrenCount ===
                                  participatingChildren.length &&
                                selectedChildrenCount > 0
                                  ? 'Día reservado para todas/os'
                                  : selectedChildrenCount > 0
                                    ? `${selectedChildrenCount} de ${participatingChildren.length} viajan · tocar para completar`
                                    : 'Tocar para reservar el día'}
                              </span>
                            </span>
                          </button>
                          <details className="relative shrink-0">
                            <summary
                              aria-label={`Ver actividad y destino de ${dayLabel}`}
                              className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-full border text-lg font-bold"
                            >
                              !
                            </summary>
                            <div className="absolute right-0 z-10 mt-2 w-64 rounded-lg border bg-background p-3 shadow-lg">
                              <p className="mb-2 font-semibold">
                                Actividad y destino
                              </p>
                              {groupsForDay.map((group) => {
                                const destination = day.destinations.find(
                                  (item) => item.groupName === group
                                );
                                return (
                                  <div key={group} className="mb-2 last:mb-0">
                                    <p className="font-bold">
                                      {getCycle2027GroupLabel(group)}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                      {destination?.destination ??
                                        'Lugar a confirmar'}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </details>
                        </div>
                        {!day.reservationOpen && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Este día ya cerró.
                          </p>
                        )}
                        <div className="mt-4 flex flex-wrap gap-2">
                          {participatingChildren.map((child) => {
                            const directions =
                              selected[`${child.id}:${day.id}`];
                            return (
                              <button
                                key={child.id}
                                type="button"
                                aria-pressed={Boolean(directions?.size)}
                                disabled={!day.reservationOpen}
                                onClick={() =>
                                  setTripDirections(
                                    child.id,
                                    day.id,
                                    directions?.size
                                      ? []
                                      : ['OUTBOUND', 'RETURN']
                                  )
                                }
                                className={`min-h-10 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${directions?.size ? 'border-primary bg-primary/10 text-foreground' : 'bg-background hover:bg-muted'} disabled:cursor-not-allowed disabled:opacity-50`}
                              >
                                {directions?.size
                                  ? `✓ ${child.name} ${child.lastName ?? ''}`
                                  : `□ ${child.name} ${child.lastName ?? ''}`}
                              </button>
                            );
                          })}
                        </div>
                        {participatingChildren
                          .filter(
                            (child) => selected[`${child.id}:${day.id}`]?.size
                          )
                          .map((child) => {
                            const directions =
                              selected[`${child.id}:${day.id}`];
                            const tripValue =
                              directions?.size === 2
                                ? 'both'
                                : directions?.has('OUTBOUND')
                                  ? 'outbound'
                                  : 'return';
                            return (
                              <label
                                key={child.id}
                                className="mt-3 flex items-center justify-between gap-3 text-sm"
                              >
                                <span>{child.name} · tramo</span>
                                <select
                                  aria-label={`Tramo de ${child.name} el ${dayLabel}`}
                                  className="max-w-44 rounded-md border bg-background p-2"
                                  value={tripValue}
                                  onChange={(event) =>
                                    setTripDirections(
                                      child.id,
                                      day.id,
                                      event.target.value === 'both'
                                        ? ['OUTBOUND', 'RETURN']
                                        : [
                                            event.target.value === 'outbound'
                                              ? 'OUTBOUND'
                                              : 'RETURN',
                                          ]
                                    )
                                  }
                                >
                                  <option value="both">Ida y vuelta</option>
                                  <option value="outbound">Solo ida</option>
                                  <option value="return">Solo vuelta</option>
                                </select>
                              </label>
                            );
                          })}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
          <div className="mt-5 flex flex-wrap justify-between gap-2">
            <Button variant="outline" onClick={() => setBookingStep(1)}>
              Atrás
            </Button>
            <Button
              disabled={!selectedLegs.length}
              onClick={() => {
                setMessage('');
                setBookingStep(3);
              }}
            >
              Siguiente · revisar reserva
            </Button>
          </div>
        </section>
      )}

      {bookingStep === 3 && (
        <section className="mt-6 rounded-xl border p-5">
          <h2 className="text-2xl font-bold">Revisá tu reserva</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Confirmá quién viaja cada día antes de guardar.
          </p>
          <div className="mt-4 space-y-3">
            {participatingChildren
              .filter((child) =>
                days.some((day) => selected[`${child.id}:${day.id}`]?.size)
              )
              .map((child) => {
                const chosen = days.filter(
                  (day) => selected[`${child.id}:${day.id}`]?.size
                );
                const directionCounts = new Map(
                  chosen.map((day) => [
                    day.id,
                    selected[`${child.id}:${day.id}`]?.size ?? 0,
                  ])
                );
                const childTotal = priceSelectedDays(
                  chosen.map((day) => ({
                    id: day.id,
                    date: day.date,
                    dailyPrice: day.dailyPrice ?? 8000,
                    fourDayPrice: day.fourDayPrice,
                    periodId: day.weekId,
                  })),
                  directionCounts
                ).reduce((sum, item) => sum + item.price, 0);
                return (
                  <article key={child.id} className="rounded-lg border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">
                        {child.name} {child.lastName} ·{' '}
                        {getCycle2027GroupLabel(
                          child.cycle2027Group ?? child.transportGroup ?? ''
                        )}
                      </p>
                      <p className="font-semibold">
                        ${childTotal.toLocaleString('es-AR')}
                      </p>
                    </div>
                    <ul className="mt-2 space-y-1 text-sm">
                      {chosen.map((day) => {
                        const directions = selected[`${child.id}:${day.id}`];
                        const directionLabel =
                          directions?.size === 2
                            ? 'Ida y vuelta'
                            : directions?.has('OUTBOUND')
                              ? 'Solo ida'
                              : 'Solo vuelta';
                        return (
                          <li key={day.id}>
                            {new Date(
                              `${day.date}T12:00:00`
                            ).toLocaleDateString('es-AR', {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'long',
                            })}{' '}
                            · {directionLabel}
                          </li>
                        );
                      })}
                    </ul>
                  </article>
                );
              })}
          </div>
          <div className="mt-4 rounded-lg bg-muted/50 p-4">
            <p className="text-lg font-bold">
              Total estimado: ${estimatedTotal.toLocaleString('es-AR')}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              $8.000 por hija/o por día, ida, vuelta o ambos. Los cuatro días
              cuestan $25.000 por hija/o, en un único pago. El pago se hace en
              el lugar.
            </p>
            <div className="mt-4 border-t pt-4">
              <h3 className="font-semibold">Adulto responsable</h3>
              {editingContact ? (
                <div className="mt-2 grid gap-2 sm:max-w-xl sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                  <input
                    className="w-full min-w-0 rounded border p-2"
                    type="tel"
                    aria-label="Teléfono de contacto"
                    placeholder="Teléfono de contacto"
                    value={account.phone}
                    onChange={(event) =>
                      setAccount({ ...account, phone: event.target.value })
                    }
                  />
                  <Button className="w-full sm:w-auto" onClick={savePhone}>
                    Guardar teléfono
                  </Button>
                  {savedPhone && (
                    <Button
                      className="w-full sm:w-auto"
                      variant="outline"
                      onClick={() => {
                        setAccount({ ...account, phone: savedPhone });
                        setEditingContact(false);
                      }}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted-foreground">
                    {account.name || 'Adulto responsable'} · Teléfono:{' '}
                    {savedPhone}
                  </p>
                  <Button
                    variant="outline"
                    onClick={() => setEditingContact(true)}
                  >
                    Editar info
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap justify-between gap-2">
            <Button variant="outline" onClick={() => setBookingStep(2)}>
              Atrás · editar días
            </Button>
            {(account.phone.trim().length < 6 ||
              savedPhone.trim() !== account.phone.trim()) && (
              <p className="self-center text-sm text-muted-foreground">
                Guardá un teléfono válido para confirmar.
              </p>
            )}
            <Button
              disabled={
                loading ||
                !selectedLegs.length ||
                account.phone.trim().length < 6 ||
                savedPhone.trim() !== account.phone.trim()
              }
              onClick={save}
            >
              {loading ? 'Guardando…' : 'Confirmar viajes'}
            </Button>
          </div>
        </section>
      )}
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
      <p className="mt-8 text-xs text-muted-foreground">
        El pago se registra presencialmente con efectivo o Mercado Pago. No se
        realizan pagos en línea.
      </p>
    </main>
  );
}
